const fs = require("fs");
const path = require("path");

const ROOT = process.cwd();
const BEFORE_PATH = path.join(ROOT, "audit", "pointwise-before.json");

if (!fs.existsSync(BEFORE_PATH)) {
  console.error("FAIL [verify-pointwise] Missing audit/pointwise-before.json");
  process.exit(1);
}

const before = JSON.parse(fs.readFileSync(BEFORE_PATH, "utf8"));

const BANNED_LABELS = new Set([
  "detail", "details", "rule", "basis", "purpose", "note", "info", "point", "fact", "answer"
]);

function extractFacts(text) {
  const facts = new Set();
  const s = String(text || "");
  const refMatches = s.match(/\b(?:s\.\s*\d+[A-Za-z0-9()]*|reg\.\s*\d+[A-Za-z0-9()]*|item\s+[A-Z]\d+[A-Za-z0-9()]*|(?:First|Second|Third|Fourth|Fifth|Sixth|Seventh|Eighth|Ninth)\s+Schedule)\b/gi) || [];
  for (const m of refMatches) facts.add(m.replace(/\s+/g, " ").toLowerCase());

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
  const mdNorm = norm(md);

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

    // 1. Check every fact from before is preserved (in block, or anywhere in unit if streetRule overflowed to What it means)
    const facts = extractFacts(kinds[kind]);
    for (const f of facts) {
      factsVerified++;
      const target = kind === "streetRule" || kind === "why" ? mdNorm : afterNorm;
      if (!target.includes(f)) {
        errors.push(`${rel} [${kind}]: missing fact "${f}"`);
      }
    }

    // 2. Check list-item ratio, banned labels, label repetition, and word limits
    const lines = afterText.split(/\r?\n/).map((l) => l.trim()).filter((l) => l && !/^---answer---$/i.test(l));
    for (let li = 0; li < lines.length; li++) {
      const line = lines[li];
      totalLines++;
      if (/^-\s+/.test(line)) {
        bulletLines++;
        const lm = line.match(/^-\s+\*\*([^*]+?):\*\*\s*(.*)$/);
        if (lm) {
          const label = lm[1].trim();
          const body = lm[2].trim();
          const labelLow = label.toLowerCase();
          if (BANNED_LABELS.has(labelLow)) {
            errors.push(`${rel} [${kind}]: banned label "${label}"`);
          }
          if (labelLow === "situation" && !(kind === "floorCase" && li === 0)) {
            errors.push(`${rel} [${kind}]: "Situation" label only allowed on first scenario line`);
          }
          if (body.toLowerCase().startsWith(labelLow + " ")) {
            errors.push(`${rel} [${kind}]: line repeats its own label "${label}"`);
          }
        }
        if (kind === "streetRule") {
          const bodyText = line.replace(/^-\s+/, "").replace(/^\*\*[^*]+:\*\*\s*/, "").trim();
          const wc = bodyText.split(/\s+/).filter(Boolean).length;
          if (wc > 28) {
            errors.push(`${rel} [streetRule]: In short point too long (${wc} words)`);
          }
        }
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
