// Fails the build if any passenger or crew allowance row cites a source it cannot be
// found in, links to a unit that does not exist, or carries a number (or number word)
// that is not in the cited text. Also fails if the old (pre-1 Sep 2025) alcohol
// figures appear anywhere in the passenger units or guide outside the change box.
const fs = require("fs");
const path = require("path");

const ROOT = process.cwd();
const DIR = path.join(ROOT, "content/allowances");
const read = (f) => JSON.parse(fs.readFileSync(path.join(DIR, f), "utf8"));
const rows = read("allowances.json");
const change = read("change.json");
const src = read("sources.json");
const FILES = { CA: ["Customs Act", "customs-act.txt"], CR: ["Customs Regulations", "customs-regulations.txt"] };
const TOPICS = ["channels", "alcohol-tobacco", "value", "personal-effects", "rodrigues", "residents", "currency", "crew", "departing"];
const WORDS = ["zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "eleven", "twelve"];
const errors = [];
let checked = 0;

function normalise(t) {
  return t.split(/\r?\n/).filter((l) => !/^\s*\d+(?:\s+\d+)*\s*$/.test(l)).join(" ")
    .replace(/\b\d[\dO,]*/g, (m) => m.replace(/O/g, "0")).replace(/\bl(?=\d)/g, "1").replace(/\s+/g, " ");
}
function hasNumber(text, n) {
  const esc = n.replace(/[.,]/g, (c) => "\\" + c);
  if (new RegExp(`(?<![\\d.,])${esc}(?![\\d]|[.,]\\d)`).test(text)) return true;
  const i = parseInt(n.replace(/,/g, ""), 10);
  return i >= 0 && i < WORDS.length && new RegExp(`\\b${WORDS[i]}\\b`, "i").test(text);
}
function coverage() {
  const text = fs.readFileSync(path.join(ROOT, "content/coverage-map.csv"), "utf8").replace(/^\uFEFF/, "");
  return text.split(/\r?\n/).slice(1).filter(Boolean).map((line) => {
    const c = (line.match(/("([^"]|"")*"|[^,]*)(,|$)/g) || []).map((x) => x.replace(/,$/, "").replace(/^"|"$/g, "").replace(/""/g, '"'));
    return { instrument: c[0], section: c[1], status: c[3], line: parseInt(c[4], 10), unit: c[5] };
  });
}
const cov = coverage();
const sectionText = new Map();
for (const [abbr, [inst, file]] of Object.entries(FILES)) {
  const lines = fs.readFileSync(path.join(ROOT, "sources/text", file), "utf8").split(/\r?\n/);
  const list = cov.filter((r) => r.instrument === inst && !Number.isNaN(r.line)).sort((a, b) => a.line - b.line);
  list.forEach((r, i) => {
    const end = i + 1 < list.length ? list[i + 1].line - 1 : lines.length;
    sectionText.set(`${abbr}|${r.section}`, { status: r.status, text: normalise(lines.slice(r.line - 1, end).join("\n")) });
  });
}
for (const key of ["CTA", "FA2025"]) {
  const s = src[key];
  if (!s) { errors.push(`sources.json: ${key} missing`); continue; }
  const lines = fs.readFileSync(path.join(ROOT, s.file), "utf8").split(/\r?\n/);
  for (const [item, [a, b]] of Object.entries(s.items)) {
    if (!(a > 0 && b >= a && b - a < 150)) { errors.push(`sources.json ${key} ${item}: bad line range ${a}-${b}`); continue; }
    const slice = lines.slice(a - 1, b).join("\n");
    if (!new RegExp(`\\b${item}\\b`).test(lines.slice(a - 1, a + 2).join(" "))) errors.push(`sources.json ${key} ${item}: line ${a} does not start item ${item}`);
    sectionText.set(`${key}|${item}`, { status: "in force", text: normalise(slice) });
    console.log(`  ${key} ${item}: lines ${a}-${b}, starts "${lines[a - 1].trim().slice(0, 70)}"`);
  }
}
const unitIds = new Set();
(function walk(d) {
  for (const e of fs.readdirSync(d, { withFileTypes: true })) {
    const f = path.join(d, e.name);
    if (e.isDirectory()) walk(f); else if (e.name.endsWith(".md")) unitIds.add(e.name.replace(/\.md$/, ""));
  }
})(path.join(ROOT, "content/units"));

const ids = new Set();
rows.forEach((r, i) => {
  const where = `allowances[${i}] ${r.id}`;
  if (ids.has(r.id)) errors.push(`${where}: duplicate id`); ids.add(r.id);
  for (const f of ["id", "topic", "source", "section", "ref", "figure", "rule", "unit"]) if (!r[f]) errors.push(`${where}: "${f}" is empty`);
  if (!TOPICS.includes(r.topic)) errors.push(`${where}: unknown topic "${r.topic}"`);
  if (r.unit && !unitIds.has(r.unit)) errors.push(`${where}: unit "${r.unit}" does not exist`);
  const s = sectionText.get(`${r.source}|${r.section}`);
  if (!s) { errors.push(`${where}: no source text for ${r.source} ${r.section}`); return; }
  if (s.status !== "in force") errors.push(`${where}: ${r.section} is ${s.status}`);
  for (const n of r.figures || []) { checked++; if (!hasNumber(s.text, n)) errors.push(`${where}: "${n}" is not in the text of ${r.source} ${r.section}`); }
});
if (!change.old || !change.new || !change.date) errors.push("change.json: needs old, new and date");

const OLD = /\b(3|6|three|six)\s*(litres?|L)\b/i;
const scan = [];
const udir = path.join(ROOT, "content/units/passengers-and-crew");
if (fs.existsSync(udir)) for (const f of fs.readdirSync(udir)) if (f.endsWith(".md")) scan.push(path.join(udir, f));
else errors.push("content/units/passengers-and-crew/ is missing");
const guide = path.join(ROOT, "src/_includes/passenger-guide.njk");
if (fs.existsSync(guide)) scan.push(guide); else errors.push("src/_includes/passenger-guide.njk is missing");
for (const f of scan) {
  let inLaw = false;
  fs.readFileSync(f, "utf8").split(/\r?\n/).forEach((l, i) => {
    if (/\{%-?\s*law\b/.test(l)) inLaw = true;
    if (/\{%-?\s*endlaw\b/.test(l)) { inLaw = false; return; }
    if (inLaw) return;
    if (OLD.test(l)) errors.push(`${path.relative(ROOT, f)}:${i + 1}: old alcohol figure "${l.match(OLD)[0]}" outside the change box`);
  });
}

if (errors.length) {
  console.error(`verify-allowances FAILED (${errors.length} problem(s)):`);
  errors.forEach((e) => console.error(`  - ${e}`));
  process.exit(1);
}
console.log(`verify-allowances passed (${rows.length} allowance rows, ${checked} figures checked).`);
