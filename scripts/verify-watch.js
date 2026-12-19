// Prompt 20: checks the law watch.
//  1. every file in sources/ that a unit uses has a watch.json entry with a URL (or an honest "no URL recorded" flag) and a matching sha256;
//  2. every unit listed in watch.json exists;
//  3. a dry run of check-law-changes.js on a local copy with one sentence changed flags exactly the units quoting that section,
//     adds the change panel, leaves the teaching text byte-identical, and changes nothing when nothing differs.
const fs = require("fs");
const os = require("os");
const path = require("path");
const crypto = require("crypto");
const { execFileSync } = require("child_process");
const matter = require("gray-matter");

const ROOT = process.cwd();
const errors = [];
const sha = (f) => crypto.createHash("sha256").update(fs.readFileSync(f)).digest("hex");
function walk(d) {
  return fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(path.join(d, e.name)) : e.name.endsWith(".md") ? [path.join(d, e.name)] : []));
}

// 1 and 2
const watch = JSON.parse(fs.readFileSync(path.join(ROOT, "sources/watch.json"), "utf8"));
const unitIds = new Set();
const used = new Set();
for (const f of walk(path.join(ROOT, "content/units"))) {
  const d = matter(fs.readFileSync(f, "utf8")).data || {};
  if (d.id) unitIds.add(d.id);
  for (const s of d.sources || []) if (s && typeof s.url === "string" && s.url.startsWith("sources/") && fs.existsSync(path.join(ROOT, s.url))) used.add(s.url);
}
for (const f of used) {
  const e = watch.find((x) => x.file === f);
  if (!e) { errors.push(`${f}: used by a unit but has no entry in sources/watch.json`); continue; }
  if (!e.url && !e.no_url_recorded) errors.push(`${f}: watch entry has no URL and is not marked no_url_recorded`);
  if (e.sha256 !== sha(path.join(ROOT, f))) errors.push(`${f}: sha256 in watch.json does not match the file`);
}
for (const e of watch) {
  if (!e.name) errors.push("a watch entry has no name");
  for (const u of e.units || []) if (!unitIds.has(u)) errors.push(`${e.name}: unit ${u} does not exist`);
  if (e.file && fs.existsSync(path.join(ROOT, e.file)) && e.sha256 !== sha(path.join(ROOT, e.file))) errors.push(`${e.name}: sha256 does not match ${e.file}`);
}
const noUrl = watch.filter((e) => !e.url).map((e) => e.name);

// 3. dry run in a temp folder
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "watch-test-"));
try {
  const W = (rel, txt) => { const f = path.join(tmp, rel); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, txt); return f; };
  const OLD = "1. Short title\nThis Act may be cited as the Test Act.\n2. Interpretation\nA widget means a thing that is made of wood.\n3. Offence\nA person who sells a widget commits an offence.\n";
  const NEW = OLD.replace("made of wood", "made of wood or steel");
  W("sources/text/test-act.txt", OLD);
  const unit = (id, sec, extra) => `---\nid: ${id}\ntitle: "T ${id}"\ngroup: x\nsections:\n  - "Test Act ${sec}"\nstatus: verified\n---\n\nTeaching text for ${id}.\n\n{% law "Test Act", "${sec}", "test-act.txt" %}\n${extra}\n{% endlaw %}\n\nMore teaching text.\n`;
  const units = { "t-01": unit("t-01", "s.2", "2. Interpretation\nA widget means a thing that is made of wood."), "t-02": unit("t-02", "s.2", "2. Interpretation\nA widget means a thing that is made of wood."), "t-03": unit("t-03", "s.3", "3. Offence\nA person who sells a widget commits an offence.") };
  for (const [id, txt] of Object.entries(units)) W(`content/units/x/${id}.md`, txt);
  const url = "https://example.invalid/test-act.txt";
  const entry = { name: "Test Act", url, file: "sources/text/test-act.txt", sha256: crypto.createHash("sha256").update(OLD).digest("hex"), instrument: "Test Act", prefix: "s.", units: ["t-01", "t-02", "t-03"] };
  W("sources/watch.json", JSON.stringify([entry]));
  const same = W("local/same.txt", OLD), changed = W("local/changed.txt", NEW);
  const run = (file) => execFileSync(process.execPath, [path.join(ROOT, "scripts/check-law-changes.js")], { cwd: tmp, env: { ...process.env, LAW_WATCH_LOCAL: JSON.stringify({ [url]: file }), LAW_WATCH_DATE: "2030-01-02" } }).toString();
  const snapshot = () => Object.keys(units).map((id) => fs.readFileSync(path.join(tmp, `content/units/x/${id}.md`), "utf8"));
  const before = snapshot();
  // no change: nothing is touched
  run(same);
  const rep0 = JSON.parse(fs.readFileSync(path.join(tmp, "law-watch-report.json"), "utf8"));
  if (rep0.changes.length) errors.push("dry run: a run with nothing different reported a change");
  if (snapshot().join("\0") !== before.join("\0")) errors.push("dry run: a run with nothing different changed a unit file");
  if (fs.existsSync(path.join(tmp, "docs/law-updates"))) errors.push("dry run: a run with nothing different wrote a law-updates page");
  // one sentence changed
  run(changed);
  const rep = JSON.parse(fs.readFileSync(path.join(tmp, "law-watch-report.json"), "utf8"));
  const after = snapshot();
  const flagged = rep.changes[0] ? rep.changes[0].units.join(",") : "";
  if (flagged !== "t-01,t-02") errors.push(`dry run: flagged units were "${flagged}", expected "t-01,t-02"`);
  if (!after[2] || after[2] !== before[2]) errors.push("dry run: the unit quoting an unchanged section was modified");
  for (const i of [0, 1]) {
    if (!/status: under-review/.test(after[i])) errors.push(`dry run: unit ${i + 1} is not under-review`);
    if (!after[i].includes("The law has changed") || !after[i].includes("made of wood or steel")) errors.push(`dry run: unit ${i + 1} has no change panel with the new text`);
    const stripped = after[i].replace(/\n<!-- law-changed:begin[\s\S]*?<!-- law-changed:end -->\n/, "").replace("status: under-review", "status: verified");
    if (stripped !== before[i]) errors.push(`dry run: unit ${i + 1} teaching or law text is not byte-identical outside the panel and status`);
  }
  if (!fs.existsSync(path.join(tmp, "docs/law-updates/2030-01-02.md"))) errors.push("dry run: no docs/law-updates page was written");
  // running again on the same new copy does nothing more
  const snap2 = snapshot();
  run(changed);
  const rep2 = JSON.parse(fs.readFileSync(path.join(tmp, "law-watch-report.json"), "utf8"));
  if (rep2.changes.length || snapshot().join("\0") !== snap2.join("\0")) errors.push("dry run: a second run on the same new copy changed something");
} catch (e) {
  errors.push("dry run crashed: " + (e.stderr ? e.stderr.toString() : e.message));
} finally {
  fs.rmSync(tmp, { recursive: true, force: true });
}

if (errors.length) { console.error(`FAIL [verify-watch] ${errors.length} error(s):`); errors.slice(0, 20).forEach((e) => console.error("  - " + e)); process.exit(1); }
console.log(`verify-watch passed: ${watch.length} sources watched, ${used.size} unit source files matched, dry run flags only the units that quote the changed section. Without a recorded URL: ${noUrl.length}.`);
