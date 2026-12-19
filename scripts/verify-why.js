const fs = require("fs");
const path = require("path");
const matter = require("gray-matter");

const ROOT = process.cwd();
const UNITS_DIR = path.join(ROOT, "content/units");

function walk(dir) {
  const out = [];
  if (!fs.existsSync(dir)) return out;
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const f = path.join(dir, e.name);
    if (e.isDirectory()) out.push(...walk(f));
    else if (e.name.endsWith(".md")) out.push(f);
  }
  return out;
}

function norm(s) {
  return String(s || "")
    .split(/\r?\n/)
    .filter((l) => !/^\s*\d+(?:\s+\d+)*\s*$/.test(l))
    .join(" ")
    .replace(/-\s+/g, "-")
    .replace(/ ,/g, ",")
    .replace(/\s+/g, " ")
    .trim();
}

function main() {
  let failures = 0;
  let unitsChecked = 0;
  let quotesChecked = 0;
  const fail = (msg) => {
    console.error(`FAIL [verify-why] ${msg}`);
    failures++;
  };

  for (const file of walk(UNITS_DIR)) {
    const raw = fs.readFileSync(file, "utf8");
    const parsed = matter(raw);
    const d = parsed.data || {};
    if (d.status === "draft" || d.group === "international-conventions" || d.method_guide) continue;
    const unitId = d.id || path.basename(file, ".md");
    unitsChecked++;

    const wm = parsed.content.match(/\{%\s*why\s*%\}([\s\S]*?)\{%\s*endwhy\s*%\}/i);
    if (!wm) continue;
    const whyText = wm[1].trim();

    // Map section key (e.g. "16d", "s.16d", "reg.10") -> normalised law text
    const lawByNum = new Map();
    const lawRe = /\{%\s*law\s+"([^"]*)"\s*,\s*"([^"]*)"\s*,\s*"([^"]*)"\s*%\}([\s\S]*?)\{%\s*endlaw\s*%\}/gi;
    let lm;
    while ((lm = lawRe.exec(parsed.content)) !== null) {
      const sec = lm[2].trim();
      const n = norm(lm[4]);
      lawByNum.set(sec.toLowerCase(), n);
      lawByNum.set(sec.replace(/^(?:s\.|reg\.)/i, "").toLowerCase(), n);
    }

    const sentences = whyText.split(/(?<=[.!?])\s+/).map((s) => s.trim()).filter(Boolean);
    for (const sent of sentences) {
      // 1. Check quoted string after "states that"
      const qm = sent.match(/^(Section|Regulation)\s+(\d+[A-Z]*)(?:\([^)]*\))*\s+states that[^"]*"([^"]+)"/i);
      if (qm) {
        quotesChecked++;
        const prefix = qm[1].toLowerCase() === "regulation" ? "reg." : "s.";
        const num = qm[2].toLowerCase();
        const quote = norm(qm[3]);
        const src = lawByNum.get(`${prefix}${num}`) || lawByNum.get(num);
        if (!src) {
          fail(`${unitId}: "${qm[1]} ${qm[2]}" in {% why %} not found in unit's {% law %} blocks`);
        } else if (!src.includes(quote)) {
          fail(`${unitId}: quoted string "${quote.slice(0, 60)}" not found verbatim in ${prefix}${num}`);
        }
      }

      // 2. Check every section named in a "does not state" sentence exists in the unit's {% law %} blocks
      if (/do(?:es)? not state (?:its|their|the) purpose/i.test(sent)) {
        const refs = [...sent.matchAll(/\b((?:s\.|reg\.)\d+[A-Z]*)\b/gi)].map((x) => x[1].toLowerCase());
        for (const r of refs) {
          if (!lawByNum.has(r)) {
            fail(`${unitId}: "${r}" named in "does not state" sentence is not in unit's {% law %} blocks`);
          }
        }
      }
    }
  }

  if (failures > 0) {
    console.error(`verify-why failed with ${failures} error(s).`);
    process.exit(1);
  }
  console.log(`verify-why passed (${unitsChecked} units checked, ${quotesChecked} quoted purpose/duty statements verified verbatim).`);
}

main();
