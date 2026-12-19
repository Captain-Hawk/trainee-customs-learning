const fs = require("fs");
const path = require("path");
const matter = require("gray-matter");

const ROOT = process.cwd();
const UNITS_DIR = path.join(ROOT, "content/units");
const OTHER_CSV = path.join(ROOT, "audit/other-enactments.csv");

const APPROVED_ACTS = [
  "Dangerous Drugs Act",
  "Consumer Protection (Price and Supplies Control) Act",
  "Control of Imports Regulations 2017",
  "Consumer Protection Act"
];

function walk(dir) {
  let out = [];
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) out = out.concat(walk(p));
    else if (e.name.endsWith(".md")) out.push(p);
  }
  return out.sort();
}

const otherCsvUnits = new Set();
if (fs.existsSync(OTHER_CSV)) {
  const lines = fs.readFileSync(OTHER_CSV, "utf8").split(/\r?\n/).slice(1).filter(Boolean);
  for (const l of lines) {
    const m = l.match(/^"([^"]+)"/);
    if (m) otherCsvUnits.add(m[1]);
  }
}

const errors = [];
let answerLinesChecked = 0;
let otherLawChecked = 0;

for (const file of walk(UNITS_DIR)) {
  const raw = fs.readFileSync(file, "utf8");
  const parsed = matter(raw);
  const d = parsed.data || {};
  if (d.status === "draft" || d.group === "international-conventions") continue;
  const unitId = d.id || path.basename(file, ".md");

  // 1. Check floorCase answer sentences cite a provision
  const fm = raw.match(/\{%\s*floorCase\s*%\}([\s\S]*?)\{%\s*endfloorCase\s*%\}/i);
  if (fm) {
    const parts = fm[1].split(/\n\s*---answer---\s*\n/i);
    if (parts[1]) {
      const lines = parts[1].split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
      const citeRe = /\b(?:s\.\s*\d+[A-Za-z0-9()]*|reg\.\s*\d+[A-Za-z0-9()]*|item\s+[A-Z]\d+[A-Za-z0-9()]*|(?:First|Second|Third|Fourth|Fifth|Sixth|Seventh|Eighth|Ninth|Tenth)\s+Schedule|GIR\s*\d|Article\s+\d|HS\s+2022|Note\s+\d|MRA(?:'s\s+published)?\s+case|MRA\s+Integrated\s+Tariff|Handbook)\b/i;
      for (const l of lines) {
        answerLinesChecked++;
        if (!citeRe.test(l)) {
          errors.push(`${unitId}: worked example answer line missing citation: "${l.slice(0, 80)}"`);
        }
      }
    }
  }

  // 2. Check every "Other law that applies:" point
  const otherMatches = raw.match(/Other law that applies:[^\n]+/gi) || [];
  for (const om of otherMatches) {
    otherLawChecked++;
    if (!otherCsvUnits.has(unitId)) {
      errors.push(`${unitId}: "Other law that applies:" missing from audit/other-enactments.csv`);
    }
    const hasApproved = APPROVED_ACTS.some((a) => om.includes(a));
    if (!hasApproved) {
      errors.push(`${unitId}: "Other law that applies:" names unapproved Act: "${om.slice(0, 80)}"`);
    }
  }
}

if (errors.length > 0) {
  console.error(`FAIL [verify-examples] ${errors.length} error(s):`);
  for (const e of errors.slice(0, 20)) console.error("  - " + e);
  process.exit(1);
}

console.log(`verify-examples passed: ${answerLinesChecked} worked-example answer lines and ${otherLawChecked} other-law points verified.`);
