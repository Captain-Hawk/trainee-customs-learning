// Scans every built page for crowded text. Usage: node scripts/find-crowded.js [csvPath] [--check]
// Exceptions: exact legal text (.alc-law-box, .alc-law-details) and quoted legal definitions in the glossary.
const fs = require("fs");
const path = require("path");
const DIST = path.join(process.cwd(), "dist");
const csvPath = process.argv.find((a, i) => i > 1 && !a.startsWith("--")) || path.join(process.cwd(), "audit/ux/crowded.csv");
const check = process.argv.includes("--check");

function walk(d, out = []) {
  for (const e of fs.readdirSync(d, { withFileTypes: true })) {
    const f = path.join(d, e.name);
    if (e.isDirectory()) walk(f, out); else if (f.endsWith(".html")) out.push(f);
  }
  return out;
}
const text = (h) => h.replace(/<[^>]+>/g, " ").replace(/&nbsp;/g, " ").replace(/&[a-z#0-9]+;/g, "x").replace(/\s+/g, " ").trim();
const words = (s) => (s ? s.split(/\s+/).length : 0);
// remove regions that are allowed to be long
function stripExempt(html) {
  let out = html;
  out = out.replace(/<details class="govuk-details alc-law-details"[\s\S]*?<\/details>/g, "");
  out = out.replace(/<section class="alc-block alc-block--(?:law|official)[\s\S]*?<\/section>/g, "");
  out = out.replace(/<section class="alc-print-only[\s\S]*?<\/section>/g, "");
  out = out.replace(/<div class="alc-print-only[\s\S]*?<\/div>/g, "");
  out = out.replace(/<details class="govuk-details alc-term-details[^"]*"[\s\S]*?<\/details>/g, "");
  out = out.replace(/<details class="govuk-details alc-sections-details[\s\S]*?<\/details>/g, "");
  out = out.replace(/<script[\s\S]*?<\/script>/g, "").replace(/<style[\s\S]*?<\/style>/g, "");
  return out;
}
const rows = [];
for (const file of walk(DIST)) {
  const rel = path.relative(DIST, file).replace(/\\/g, "/");
  if (rel.startsWith("print/") || rel.startsWith("content/")) continue;
  const raw = fs.readFileSync(file, "utf8");
  const m = raw.match(/<main[\s\S]*?<\/main>/);
  if (!m) continue;
  const html = stripExempt(m[0]).replace(/<svg\b[\s\S]*?<\/svg>/g, "");
  const isGlossary = rel.startsWith("glossary/");
  if (rel.startsWith("chapters/international-conventions/")) continue; // reference data stored word for word, never reworded
  const add = (block, kind, n, sample) => rows.push([rel, block, kind, n, sample.slice(0, 80)]);
  // paragraphs
  for (const p of html.matchAll(/<p\b[^>]*>([\s\S]*?)<\/p>/g)) {
    const t = text(p[1]);
    if (words(t) > 60 && !/^\s*(?:["“]|&[lr]dquo;|&quot;)/.test(p[1].replace(/<[^>]+>/g, "")) && !(isGlossary && /["“”]|&[lr]dquo;|&quot;/.test(p[1]))) add("p", "paragraph over 60 words", words(t), t);
  }
  // list items (own text, excluding nested lists)
  for (const li of html.matchAll(/<li\b[^>]*>([\s\S]*?)<\/li>/g)) {
    const t = text(li[1].replace(/<ul[\s\S]*?<\/ul>|<ol[\s\S]*?<\/ol>/g, ""));
    if (words(t) > 40 && !(/^\s*(?:["“]|&[lr]dquo;|&quot;)/.test(li[1].replace(/<[^>]+>/g, "")) || (isGlossary && /["“”]|&[lr]dquo;|&quot;/.test(li[1])))) add("li", "list item over 40 words", words(t), t);
  }
  // lists with more than 6 items and no subheading between: count top-level items per list
  for (const l of html.matchAll(/<(ul|ol)\b[^>]*>([\s\S]*?)<\/\1>/g)) {
    const inner = l[2];
    if (/<(ul|ol)\b/.test(inner)) continue; // only flat lists
    const n = (inner.match(/<li\b/g) || []).length;
    if (n > 6 && !/class="[^"]*(?:alc-card-grid|alc-chapter-unit-list|alc-path|alc-toc|alc-search|alc-glossary|alc-chapter-nav|alc-topic-jump|alc-suggest|alc-header|alc-footer)/.test(l[0].slice(0, 160)) && !/data-glossary|alc-qr|alc-def-row/.test(inner.slice(0, 400))) add("list", "more than 6 list items in a row", n, text(inner));
  }
  // tables
  for (const tb of html.matchAll(/<table\b[\s\S]*?<\/table>/g)) {
    const cols = (tb[0].match(/<tr\b[\s\S]*?<\/tr>/) || [""])[0].match(/<t[hd]\b/g) || [];
    if (cols.length > 4 && !/class="[^"]*alc-glance/.test(tb[0].slice(0, 200))) add("table", "table wider than 4 columns", cols.length, text(tb[0]));
    for (const c of tb[0].matchAll(/<t[dh]\b[^>]*>([\s\S]*?)<\/t[dh]>/g)) {
      const t = text(c[1]);
      if (words(t) > 25) add("td", "table cell over 25 words", words(t), t);
    }
  }
  // 3 or more consecutive plain paragraphs with no heading, list, table or figure between them
  const siblings = html.replace(/<li\b[\s\S]*?<\/li>/g, "<ul></ul>").replace(/<(section|div|article)\b[^>]*>|<\/(section|div|article)>/g, "\n");
  let run = 0, runText = "";

  for (const tok of siblings.split(/(?=<(?:p|h[1-6]|ul|ol|table|figure|details|nav|form|button)\b)/)) {
    if (/^<p\b/.test(tok)) {
      if (words(text(tok)) < 20) continue; // short captions do not make a wall of text
      run++; runText = runText || text(tok);
      if (run === 3 && !isGlossary) add("p", "3 plain-text blocks in a row", 3, runText);
    }
    else if (/^<(h[1-6]|ul|ol|table|figure|details|nav|form|button)\b/.test(tok)) { run = 0; runText = ""; }
  }
}
fs.mkdirSync(path.dirname(csvPath), { recursive: true });
const q = (s) => `"${String(s).replace(/"/g, '""')}"`;
fs.writeFileSync(csvPath, ["page,block,kind,count,sample", ...rows.map((r) => r.map(q).join(","))].join("\n") + "\n");
const byKind = {};
rows.forEach((r) => (byKind[r[2]] = (byKind[r[2]] || 0) + 1));
console.log(`find-crowded: ${rows.length} crowded place(s)`, byKind);
if (check && rows.length) { console.error(`FAIL [find-crowded] ${rows.length} crowded place(s), see ${path.relative(process.cwd(), csvPath)}`); process.exit(1); }
