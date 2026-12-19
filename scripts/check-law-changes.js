// "Update the law": downloads every watched source, finds what changed down to the section, and flags the units that quote it.
// It never rewrites teaching text or law text. A unit that quotes a changed section gets status "under-review" and an amber
// "The law has changed" panel with the new section text under the old law block.
//
// Usage: node scripts/check-law-changes.js
// Test hook: LAW_WATCH_LOCAL='{"<url>":"<path to a local file>"}' reads those files instead of downloading.
// Test hook: LAW_WATCH_DATE=YYYY-MM-DD overrides today's date.
const fs = require("fs");
const os = require("os");
const path = require("path");
const crypto = require("crypto");
const { execFileSync } = require("child_process");
const matter = require("gray-matter");

const ROOT = process.cwd();
const P = (...a) => path.join(ROOT, ...a);
const WATCH_PATH = P("sources/watch.json");
const UNITS_DIR = P("content/units");
const REPORT_PATH = P("law-watch-report.json");
const TODAY = process.env.LAW_WATCH_DATE || new Date().toISOString().slice(0, 10);
const LOCAL = process.env.LAW_WATCH_LOCAL ? JSON.parse(process.env.LAW_WATCH_LOCAL) : {};
const MARK_BEGIN = "<!-- law-changed:begin";
const sha = (buf) => crypto.createHash("sha256").update(buf).digest("hex");
const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const norm = (s) => String(s).replace(/\s+/g, " ").trim();

function walkMd(dir) {
  const out = [];
  if (!fs.existsSync(dir)) return out;
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const f = path.join(dir, e.name);
    if (e.isDirectory()) out.push(...walkMd(f));
    else if (e.name.endsWith(".md")) out.push(f);
  }
  return out;
}

// The Laws of Mauritius portal stamps every page with the signer and the download time. That stamp changes on every download, so it is not law.
function stripStamp(t) {
  return t
    .replace(/Signed by: Attorney-General.s Office\s*Location: Port-Louis, Mauritius\s*Contact Info: \(230\) 203-4740\s*(?:\d{1,3}\s*)?Date:\d\d\/\d\d\/\d{4} \d\d:\d\d:\d\d/g, " ")
    .replace(/^(Signed by: .*|Location: .*|Contact Info: .*|Date:\d\d\/\d\d\/\d{4} \d\d:\d\d:\d\d)\s*$/gm, "");
}

// text of a PDF (pdftotext) or of a plain text file
function textOfBuffer(buf, isPdf) {
  if (!isPdf) return buf.toString("utf8");
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "lw-"));
  const f = path.join(dir, "x.pdf");
  fs.writeFileSync(f, buf);
  try { return stripStamp(execFileSync("pdftotext", [f, "-"], { maxBuffer: 1 << 28 }).toString("utf8")); }
  finally { fs.rmSync(dir, { recursive: true, force: true }); }
}
const looksPdf = (buf) => buf.slice(0, 5).toString() === "%PDF-";

// sections: "29" -> text. The last heading with an id wins (the contents list comes first).
function sections(text) {
  const lines = text.replace(/\r/g, "").split("\n");
  const map = new Map();
  let id = null, buf = [];
  const flush = () => { if (id) map.set(id, norm(buf.join(" "))); };
  for (const l of lines) {
    const m = l.match(/^(\d{1,3}[A-Z]{0,2})\.\s+\S/);
    if (m) { flush(); id = m[1]; buf = [l]; } else if (id) buf.push(l);
  }
  flush();
  return map;
}

function setStatusUnderReview(raw) {
  return raw.replace(/^(---[\r\n][\s\S]*?^status:\s*)(?:draft|verified|under-review)([\t ]*[\r\n][\s\S]*?^---)/m, "$1under-review$2");
}

// insert the amber panel after the law block of the changed section (idempotent per section and date)
function addPanel(raw, instrument, prefix, secId, newText, copyDate) {
  const tag = `${MARK_BEGIN} ${prefix}${secId} ${copyDate} -->`;
  if (raw.includes(tag)) return raw;
  const re = new RegExp(`(\\{%\\s*law\\s+"${instrument.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}",\\s*"${prefix.replace(".", "\\.")}${secId}(?![0-9A-Za-z])[^"]*"[^%]*%\\}[\\s\\S]*?\\{%\\s*endlaw\\s*%\\})`);
  if (!re.test(raw)) return raw;
  const panel = `\n${tag}\n<div class="alc-amber alc-law-changed" role="note"><p><strong>The law has changed.</strong> New text of ${esc(prefix + secId)} from the copy dated ${esc(copyDate)}. The teaching text above is unchanged until it is reviewed.</p><pre class="alc-law-changed__text">${esc(newText).replace(/\n\s*\n/g, "\n")}</pre></div>\n<!-- law-changed:end -->\n`;
  return raw.replace(re, "$1" + panel.replace(/\$/g, "$$$$"));
}

async function download(entry) {
  if (LOCAL[entry.url]) return fs.readFileSync(LOCAL[entry.url]);
  const res = await fetch(entry.url, { headers: { "User-Agent": "law-watch" }, redirect: "follow" });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return Buffer.from(await res.arrayBuffer());
}

async function main() {
  const watch = JSON.parse(fs.readFileSync(WATCH_PATH, "utf8"));
  const unitFiles = walkMd(UNITS_DIR).map((file) => ({ file, raw: fs.readFileSync(file, "utf8") }))
    .map((u) => ({ ...u, data: matter(u.raw).data || {} }));
  const report = { date: TODAY, checked: [], changes: [], failed: [], unchanged: 0 };

  for (const entry of watch) {
    if (!entry.url) { report.failed.push({ name: entry.name, url: "", error: "no URL recorded in the repo" }); continue; }
    let buf;
    try { buf = await download(entry); } catch (e) { report.failed.push({ name: entry.name, url: entry.url, error: String(e.message || e) }); continue; }
    const newHash = sha(buf);
    entry.last_checked = TODAY;
    const known = entry.latest_sha256 || entry.sha256;
    report.checked.push(entry.name);
    if (!known) { entry.sha256 = newHash; continue; } // first run: baseline
    if (known === newHash) { report.unchanged++; continue; }

    const change = { name: entry.name, url: entry.url, oldHash: known, newHash, sections: [], units: [], mode: "source" };
    const ext = looksPdf(buf) ? ".pdf" : ".txt";
    const slug = String(entry.name).toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 60);
    const rel = `sources/updates/${slug}-${TODAY}${ext}`;
    // section-level diff when the entry names its instrument and there is a local copy to compare with
    let changedIds = null;
    let newSecs = null;
    if (entry.instrument && entry.file && fs.existsSync(P(entry.file))) {
      try {
        const oldBuf = fs.readFileSync(P(entry.file));
        const oldSecs = sections(textOfBuffer(oldBuf, looksPdf(oldBuf)));
        newSecs = sections(textOfBuffer(buf, looksPdf(buf)));
        changedIds = [];
        for (const [id, t] of newSecs) if (oldSecs.get(id) !== t) changedIds.push(id);
        for (const id of oldSecs.keys()) if (!newSecs.has(id)) changedIds.push(id);
        change.mode = "section";
        change.sections = changedIds.map((id) => entry.prefix + id);
      } catch (e) { change.note = "section diff failed: " + e.message; changedIds = null; }
    }

    if (changedIds && changedIds.length === 0) { report.unchanged++; continue; } // only the page stamp differs
    fs.mkdirSync(P("sources/updates"), { recursive: true });
    fs.writeFileSync(P(rel), buf);
    change.newCopy = rel;

    const affected = new Set();
    for (const u of unitFiles) {
      let raw = u.raw;
      let touched = false;
      if (changedIds) {
        for (const s of u.data.sections || []) {
          const m = String(s).match(/^(.*?)\s+(s\.|reg\.)(\d{1,3}[A-Z]{0,2})/);
          if (!m || m[1] !== entry.instrument || m[2] !== entry.prefix || !changedIds.includes(m[3])) continue;
          const next = addPanel(raw, entry.instrument, entry.prefix, m[3], newSecs.get(m[3]) || "(this section is no longer in the new copy)", TODAY);
          if (next !== raw) raw = next;
          touched = true;
        }
      } else if ((entry.units || []).includes(u.data.id)) {
        touched = true; // whole-source change: flag the listed units, no panel
      }
      if (touched) {
        raw = setStatusUnderReview(raw);
        if (raw !== u.raw) { fs.writeFileSync(u.file, raw); u.raw = raw; }
        affected.add(u.data.id);
      }
    }
    change.units = [...affected].sort();
    // conventions: mark the row under review with the new record
    if (Array.isArray(entry.conventions) && entry.conventions.length) {
      const cp = P("src/_data/conventions.json");
      const list = JSON.parse(fs.readFileSync(cp, "utf8"));
      for (const c of list) if (entry.conventions.includes(c.id)) c.review = { since: TODAY, record: entry.url, note: "The official record changed on " + TODAY + ". Check the joined date and the record before relying on this row." };
      fs.writeFileSync(cp, JSON.stringify(list, null, 2) + "\n");
      change.conventions = entry.conventions;
    }
    entry.latest_sha256 = newHash;
    entry.latest_copy = rel;
    entry.latest_date = TODAY;
    report.changes.push(change);
  }

  fs.writeFileSync(WATCH_PATH, JSON.stringify(watch, null, 2) + "\n");
  fs.writeFileSync(REPORT_PATH, JSON.stringify(report, null, 2) + "\n");

  if (report.changes.length) {
    fs.mkdirSync(P("docs/law-updates"), { recursive: true });
    const md = [`# Law update ${TODAY}`, "", `Checked ${report.checked.length} sources. Changed: ${report.changes.length}. Could not check: ${report.failed.length}.`, ""];
    for (const c of report.changes) {
      md.push(`## ${c.name}`, "", `- Source: ${c.url}`, `- Old SHA-256: \`${c.oldHash}\``, `- New SHA-256: \`${c.newHash}\``, `- New copy saved as: \`${c.newCopy}\``,
        `- Sections changed: ${c.sections.length ? c.sections.join(", ") : c.mode === "section" ? "none found in the numbered sections" : "not available (whole source flagged)"}`,
        `- Units affected: ${c.units.length ? c.units.join(", ") : "none"}`, "");
    }
    if (report.failed.length) { md.push("## Could not check", ""); for (const f of report.failed) md.push(`- ${f.name}: ${f.error}`); md.push(""); }
    fs.writeFileSync(P("docs/law-updates", `${TODAY}.md`), md.join("\n"));
  }
  console.log(`Update the law: ${report.checked.length} checked, ${report.changes.length} changed, ${report.failed.length} could not be checked.`);
}

main().catch((e) => { console.error(e); process.exit(1); });
