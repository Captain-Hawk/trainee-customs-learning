const fs = require("fs");
const path = require("path");

const ROOT = process.cwd();
const BEFORE_PATH = path.join(ROOT, "audit", "pointwise-before.json");

if (!fs.existsSync(BEFORE_PATH)) {
  console.error("FAIL [verify-pointwise] Missing audit/pointwise-before.json");
  process.exit(1);
}

const before = JSON.parse(fs.readFileSync(BEFORE_PATH, "utf8"));

function extractFacts(text) {
  const facts = new Set();
  const s = String(text || "");
  // Section / regulation / item / Schedule refs
  const refMatches = s.match(/\b(?:s\.\s*\d+[A-Za-z0-9()]*|reg\.\s*\d+[A-Za-z0-9()]*|item\s+[A-Z]\d+[A-Za-z0-9()]*|(?:First|Second|Third|Fourth|Fifth|Sixth|Seventh|Eighth|Ninth)\s+Schedule)\b/gi) || [];
  for (const m of refMatches) facts.add(m.replace(/\s+/g, " ").toLowerCase());

  // Rs amounts, percentages, time figures (days, months, years)
  const figMatches = s.match(/(?:Rs\.?\s*[\d,]+(?:\.\d+)?|\d+(?:\.\d+)?\s*%|\b\d+(?:,\d+)*\s*(?:working\s+)?(?:days?|months?|years?|hours?|litres?|grammes?|kg|g)\b)/gi) || [];
  for (const m of figMatches) facts.add(m.replace(/\s+/g, " ").toLowerCase());

  return [...facts];
}

function norm(s) {
  return String(s || "").replace(/\s+/g, " ").toLowerCase();
}

const errors = [];
let blocksChecked = 0;
let factsVerified = 0;
let totalLines = 0;
let bulletLines = 0;

for (const [rel, kinds] of Object.entries(before)) {
  const fullPath = path.join(ROOT, rel);
  if (!fs.existsSync(fullPath)) {
    errors.push(`${rel}: file missing`);
    continue;
  }
  const md = fs.readFileSync(fullPath, "utf8");

  for (const kind of ["floorCase", "streetRule", "why", "limits"]) {
    if (typeof kinds[kind] !== "string") continue;
    const re = new RegExp(`\\{%\\s*${kind}\\s*%\\}([\\s\\S]*?)\\{%\\s*end${kind}\\s*%\\}`);
    const m = md.match(re);
    if (!m) {
      errors.push(`${rel} [${kind}]: block missing`);
      continue;
    }
    blocksChecked++;
    const afterText = m[1].trim();
    const afterNorm = norm(afterText);

    // 1. Check every fact from before is preserved
    const facts = extractFacts(kinds[kind]);
    for (const f of facts) {
      factsVerified++;
      if (!afterNorm.includes(f)) {
        errors.push(`${rel} [${kind}]: missing fact "${f}"`);
      }
    }

    // 2. Check list-item ratio & non-Explained paragraph word count
    const lines = afterText.split(/\r?\n/).map((l) => l.trim()).filter((l) => l && !/^---answer---$/i.test(l));
    for (const line of lines) {
      totalLines++;
      if (/^-\s+/.test(line)) {
        bulletLines++;
      } else {
        const wc = line.split(/\s+/).filter(Boolean).length;
        if (!/^Explained:/i.test(line) && wc > 30) {
          errors.push(`${rel} [${kind}]: non-bullet paragraph > 30 words (${wc})`);
        }
      }
    }
  }
}

const ratio = totalLines > 0 ? bulletLines / totalLines : 1;
if (ratio < 0.9) {
  errors.push(`Bullet line ratio ${(ratio * 100).toFixed(1)}% is below 90% (${bulletLines}/${totalLines})`);
}

if (errors.length > 0) {
  console.error(`FAIL [verify-pointwise] ${errors.length} error(s):`);
  for (const e of errors.slice(0, 20)) console.error("  - " + e);
  process.exit(1);
}

console.log(`verify-pointwise passed: ${blocksChecked} blocks checked, ${factsVerified} facts verified, ${(ratio * 100).toFixed(1)}% list items.`);
