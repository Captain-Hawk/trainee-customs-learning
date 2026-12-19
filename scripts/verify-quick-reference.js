// Fails the build if any quick-reference row cites a section that is not in
// content/coverage-map.csv or is not in force, links to a unit that does not exist,
// or carries a number (or number word) that does not appear in the cited section's
// text in sources/text. Also checks the section 156 panel against s.156 word for word.
const fs = require("fs");
const path = require("path");

const ROOT = process.cwd();
const DATA_DIR = path.join(ROOT, "content/quick-reference");
const FILES = {
  "Customs Act": "customs-act.txt",
  "Customs Regulations": "customs-regulations.txt",
  "Excise Act": "excise-act.txt",
  "Excise Regulations": "excise-regulations.txt",
  "Freeport Act": "freeport-act.txt"
};
const ABBR = { CA: "Customs Act", CR: "Customs Regulations", EA: "Excise Act", ER: "Excise Regulations", FA: "Freeport Act" };
const REF = /^(s|reg)\.(\d+[A-Z]*)((?:\([0-9A-Za-z]+\))*)\s(CA|CR|EA|ER|FA)$/;

function readCoverage() {
  const text = fs.readFileSync(path.join(ROOT, "content/coverage-map.csv"), "utf8").replace(/^\uFEFF/, "");
  return text.split(/\r?\n/).slice(1).filter(Boolean).map((line) => {
    const c = (line.match(/("([^"]|"")*"|[^,]*)(,|$)/g) || []).map((x) => x.replace(/,$/, "").replace(/^"|"$/g, "").replace(/""/g, '"'));
    return { instrument: c[0], section: c[1], status: c[3], line: parseInt(c[4], 10) };
  });
}

function hasNumber(text, n) {
  const esc = n.replace(/[.,]/g, (c) => "\\" + c);
  return new RegExp(`(?<![\\d.,])${esc}(?![\\d]|[.,]\\d)`).test(text);
}

function normalise(t) {
  return t
    .split(/\r?\n/)
    .filter((l) => !/^\s*\d+(?:\s+\d+)*\s*$/.test(l))
    .join(" ")
    .replace(/\b\d[\dO,]*/g, (m) => m.replace(/O/g, "0"))
    .replace(/\bl(?=\d)/g, "1")
    .replace(/\s+/g, " ");
}

const coverage = readCoverage();
const sectionText = new Map();
for (const [inst, file] of Object.entries(FILES)) {
  const lines = fs.readFileSync(path.join(ROOT, "sources/text", file), "utf8").split(/\r?\n/);
  const rows = coverage.filter((r) => r.instrument === inst && !Number.isNaN(r.line)).sort((a, b) => a.line - b.line);
  const last = rows[rows.length - 1].line;
  let foot = lines.length;
  for (let i = last; i < lines.length; i++) if (/^\s*w\.e\.f/.test(lines[i])) { foot = i; break; }
  rows.forEach((r, i) => {
    const end = i + 1 < rows.length ? rows[i + 1].line - 1 : foot;
    sectionText.set(`${inst}|${r.section}`, normalise(lines.slice(r.line - 1, end).join("\n")));
  });
}
const status = new Map(coverage.map((r) => [`${r.instrument}|${r.section}`, r.status]));
const unitIds = new Set();
(function walk(dir) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const f = path.join(dir, e.name);
    if (e.isDirectory()) walk(f);
    else if (e.name.endsWith(".md")) unitIds.add(e.name.replace(/\.md$/, ""));
  }
})(path.join(ROOT, "content/units"));

const readData = (f) => JSON.parse(fs.readFileSync(path.join(DATA_DIR, f), "utf8"));
const data = {
  s156: readData("s156.json"),
  time_limits: readData("time-limits.json"),
  penalties: readData("penalties.json"),
  seizures: readData("seizures.json")
};
const errors = [];
let checked = 0;

function textFor(ref, override, where) {
  const m = ref.match(REF);
  if (!m) { errors.push(`${where}: badly formed reference "${ref}"`); return null; }
  const [, prefix, num, , abbr] = m;
  if ((prefix === "s") !== ["CA", "EA", "FA"].includes(abbr)) errors.push(`${where}: "${ref}" uses the wrong prefix`);
  const inst = ABBR[abbr];
  const key = `${inst}|${override || `${prefix}.${num}`}`;
  const st = status.get(key);
  if (st === undefined) { errors.push(`${where}: "${ref}" is not in content/coverage-map.csv`); return null; }
  if (st !== "in force") errors.push(`${where}: "${ref}" is ${st}`);
  return sectionText.get(key) || null;
}

function checkFigures(row, where) {
  const text = textFor(row.ref, row.text_section, where);
  if (row.unit && !unitIds.has(row.unit)) errors.push(`${where}: unit "${row.unit}" does not exist`);
  if (!text) return;
  for (const f of row.figures || []) {
    checked++;
    const ok = /^\d/.test(f) ? hasNumber(text, f) : new RegExp(`\\b${f}\\b`, "i").test(text);
    if (!ok) errors.push(`${where}: "${f}" does not appear in the text of ${row.ref}`);
  }
}

const tables = { time_limits: ["figure", "rule"], penalties: ["offence", "penalty"], seizures: ["who", "what", "when", "next"] };
for (const [name, fields] of Object.entries(tables)) {
  const list = data[name] || [];
  if (!list.length) errors.push(`${name} is empty`);
  list.forEach((row, i) => {
    const where = `${name}[${i}] ${row.ref}`;
    for (const f of fields) if (!row[f]) errors.push(`${where}: "${f}" is empty`);
    checkFigures(row, where);
  });
}

const p = data.s156;
const s156 = textFor("s.156 CA", null, "s156 panel");
if (!p || !s156) errors.push("s156 panel missing");
else {
  for (const l of p.limbs) if (!s156.includes(l.verbatim)) errors.push(`s156 panel: limb ${l.ref} not word for word in s.156`);
  for (const pen of p.penalties) for (const n of (pen.when + " " + pen.penalty).match(/\d[\d,]*/g) || []) { checked++; if (!hasNumber(s156, n)) errors.push(`s156 panel: ${pen.ref} number ${n} not in s.156`); }
  for (const r of p.read_with) {
    const t = textFor(r.ref, null, `s156 read_with ${r.ref}`);
    const body = r.text.replace(/\b(?:s|reg)\.\s?\d+[A-Z]*(?:\([^)]*\))*/g, "");
    for (const n of body.match(/\d[\d,]*/g) || []) { checked++; if (t && !hasNumber(t, n)) errors.push(`s156 read_with ${r.ref}: ${n} not in its text`); }
  }
}

if (errors.length) {
  console.error(`verify-quick-reference FAILED (${errors.length} problem(s)):`);
  errors.forEach((e) => console.error(`  - ${e}`));
  process.exit(1);
}
console.log(`verify-quick-reference passed (${data.time_limits.length} time limits, ${data.penalties.length} penalties, ${data.seizures.length} seizure rows, ${checked} figures checked).`);
