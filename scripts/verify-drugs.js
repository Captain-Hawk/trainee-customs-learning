// Prompt 19B: checks for the drugs chapter.
//  - no duty-based or value-based penalty is stated for drugs;
//  - the only practice lines are the three labelled lines;
//  - every drug unit's In short carries the prohibited-goods line;
//  - prints how many Dangerous Drugs Act provisions are quoted.
const fs = require("fs");
const path = require("path");
const matter = require("gray-matter");
const ROOT = process.cwd();
const UNITS = path.join(ROOT, "content/units");
const errors = [];
const LABEL = "MRA Customs practice";
const ALLOWED = [
  "Hand over to the Police Anti Drug and Smuggling Unit (ADSU).",
  "In practice, controlled delivery of drugs is usually carried out by the Police",
  "All drug offences are prosecuted under the Dangerous Drugs Act by ADSU, not under the Customs Act"
];
const PROH = "Drugs are prohibited goods, not dutiable goods: no duty, value or value-based fine applies.";
function walk(d) {
  return fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(path.join(d, e.name)) : e.name.endsWith(".md") ? [path.join(d, e.name)] : []));
}
const DUTY_PEN = /(3 times|three times|times the (?:amount of )?duty|value of the goods|value-based|duty-based|ad valorem)/i;
const NEG = /\b(not|no|never|without)\b/i;
let quoted = 0;
const provisions = new Set();
function scan(text, where) {
  const sents = text.replace(/\{%\s*law[\s\S]*?\{%\s*endlaw\s*%\}/gi, " ").split(/(?<=[.!?])\s+|\n+/);
  for (const s of sents) {
    if (/\b(dangerous drugs?|narcotic|drugs?)\b/i.test(s) && DUTY_PEN.test(s) && !NEG.test(s) && !/Food and Drugs/i.test(s)) errors.push(`${where}: duty- or value-based penalty near drugs: "${s.trim().slice(0, 100)}"`);
    if (s.includes(LABEL) && !ALLOWED.some((a) => s.includes(a)) && !/Practice lines|labelled|are not law/.test(s)) errors.push(`${where}: unapproved practice line: "${s.trim().slice(0, 100)}"`);
  }
}
for (const f of walk(UNITS)) {
  const raw = fs.readFileSync(f, "utf8");
  const d = matter(raw).data;
  const where = d.id || path.basename(f);
  for (const m of raw.matchAll(/\{%\s*law\s+"Dangerous Drugs Act",\s*"([^"]+)"/g)) { quoted++; provisions.add(m[1]); }
  const drugsChapter = d.group === "drugs-and-smuggling";
  if (drugsChapter || /dangerous drugs?/i.test(raw)) scan(raw, where);
  if (drugsChapter && d.id !== "drugs-and-smuggling-01") {
    const rule = (raw.match(/\{%\s*streetRule\s*%\}([\s\S]*?)\{%\s*endstreetRule\s*%\}/) || [, ""])[1];
    if (!rule.includes(PROH)) errors.push(`${where}: In short is missing the prohibited-goods line`);
  } else if (d.id === "drugs-and-smuggling-01") {
    const rule = (raw.match(/\{%\s*streetRule\s*%\}([\s\S]*?)\{%\s*endstreetRule\s*%\}/) || [, ""])[1];
    if (!rule.includes(PROH)) errors.push(`${where}: In short is missing the prohibited-goods line`);
  }
}
const sm = fs.readFileSync(path.join(ROOT, "content/summaries.txt"), "utf8");
scan(sm, "summaries.txt");
const cp = fs.readFileSync(path.join(ROOT, "src/chapter-pages.njk"), "utf8");
scan(cp.replace(/<[^>]+>/g, " "), "chapter-pages.njk");
if (errors.length) { console.error(`FAIL [verify-drugs] ${errors.length} error(s):`); errors.slice(0, 20).forEach((e) => console.error("  - " + e)); process.exit(1); }
console.log(`verify-drugs passed: ${quoted} Dangerous Drugs Act provisions quoted (${provisions.size} distinct sections).`);
