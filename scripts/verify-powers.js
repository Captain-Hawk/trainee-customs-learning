// Checks the "Powers at a glance" table, the comparison tables and the place-word quotes
// in the Officers' powers chapter against the law text in the unit files and the glossary.
const fs = require("fs");
const path = require("path");
const matter = require("gray-matter");

const ROOT = path.join(__dirname, "..");
const data = JSON.parse(fs.readFileSync(path.join(ROOT, "src/_data/powers.json"), "utf8"));
const glossary = JSON.parse(fs.readFileSync(path.join(ROOT, "content/glossary.json"), "utf8"));
const NS = "Not stated";
const errors = [];

function walk(dir, out = []) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) walk(p, out);
    else if (e.name.endsWith(".md")) out.push(p);
  }
  return out;
}
const units = new Map();
for (const f of walk(path.join(ROOT, "content/units"))) {
  const { data: fm, content } = matter(fs.readFileSync(f, "utf8"));
  if (fm.id) units.set(fm.id, { fm, content });
}
const lawRe = /\{%\s*law\s+"[^"]*",\s*"([^"]+)",\s*"[^"]*"\s*%\}([\s\S]*?)\{%\s*endlaw\s*%\}/gi;
function lawOf(unitId, section) {
  const u = units.get(unitId);
  if (!u) return null;
  let m, out = null;
  lawRe.lastIndex = 0;
  while ((m = lawRe.exec(u.content)) !== null) if (m[1].trim().toLowerCase() === section.toLowerCase()) out = (out || "") + " " + m[2];
  return out;
}
const words = (t) => String(t).toLowerCase().replace(/[^a-z0-9\s]/g, " ").split(/\s+/).filter(Boolean);
function checkCell(cell, lawWords, where) {
  if (cell === NS) return;
  const cleaned = cell.replace(/\([^)]*Go deeper[^)]*\)/g, " ").replace(/\(s\.[^)]*\)/g, " ");
  for (const w of words(cleaned)) {
    if (w.length < 4 || /^\d+$/.test(w)) continue;
    const stem = w.length > 5 ? w.slice(0, 5) : w;
    if (!lawWords.some((l) => l.startsWith(stem))) errors.push(`${where}: word "${w}" is not in the section text`);
  }
}
const baseSec = (s) => s.replace(/\(.*$/, "");

// 1. glance rows
const seen = new Set();
for (const row of data.rows) {
  const where = `row ${row.ref}`;
  const sec = baseSec(row.section);
  seen.add(sec);
  const u = units.get(row.unit);
  if (!u) { errors.push(`${where}: unit ${row.unit} not found`); continue; }
  if (u.fm.group !== "officers-powers" && !/131A|142A/.test(sec)) errors.push(`${where}: unit ${row.unit} is not in the officers-powers chapter`);
  if (!(u.fm.sections || []).some((s) => s.endsWith(" " + sec))) errors.push(`${where}: ${sec} is not a section of ${row.unit}`);
  const law = lawOf(row.unit, sec);
  if (!law) { errors.push(`${where}: no law block for ${sec} in ${row.unit}`); continue; }
  const lw = words(law);
  for (const col of ["who", "where", "condition", "limit"]) {
    if (!row[col]) errors.push(`${where}: empty ${col} cell (use "${NS}")`);
    else {
      checkCell(row[col], lw, `${where} ${col}`);
      if (row[col].split(/\s+/).length > 25) errors.push(`${where} ${col}: cell longer than 25 words`);
    }
  }
}
// every section of every unit in the chapter has a row (s.150 is explained on the chapter page)
for (const [id, u] of units) {
  if (u.fm.group !== "officers-powers") continue;
  for (const s of u.fm.sections || []) {
    const sec = s.replace(/^.* (s\.[0-9A-Z]+)$/, "$1");
    if (sec === "s.150") continue;
    if (!seen.has(sec)) errors.push(`section ${sec} of ${id} has no row in Powers at a glance`);
  }
}
// 2. comparisons
for (const c of data.comparisons) {
  const lawA = lawOf(c.unitA, c.a), lawB = lawOf(c.unitB, c.b);
  if (!lawA || !lawB) { errors.push(`comparison ${c.id}: law text for ${c.a} or ${c.b} not found`); continue; }
  const wa = words(lawA), wb = words(lawB);
  for (const r of c.rows) {
    checkCell(r.a, wa, `comparison ${c.id} ${r.label} (${c.a})`);
    checkCell(r.b, wb, `comparison ${c.id} ${r.label} (${c.b})`);
  }
}
// 3. place words quoted from the glossary
const squash = (t) => String(t).toLowerCase().replace(/[^a-z0-9]/g, "");
for (const p of data.places) {
  const g = glossary.find((d) => d.id === p.gid);
  if (!g) { errors.push(`place "${p.term}": glossary entry ${p.gid} not found`); continue; }
  if (!squash(g.definition).includes(squash(p.quote))) errors.push(`place "${p.term}": quote is not in the glossary definition`);
}
if (errors.length) {
  console.error(`FAIL [verify-powers] ${errors.length} problem(s):`);
  for (const e of errors) console.error("  - " + e);
  process.exit(1);
}
console.log(`verify-powers passed: ${data.rows.length} rows, ${data.comparisons.length} comparisons, ${data.places.length} place words.`);
