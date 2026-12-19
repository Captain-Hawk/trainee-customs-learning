const fs = require("fs");
const path = require("path");
const matter = require("gray-matter");

const ROOT = process.cwd();
const UNITS_DIR = path.join(ROOT, "content/units");
const SOURCES_TEXT_DIR = path.join(ROOT, "sources/text");

const sourceCache = new Map();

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

function getSourceNorm(sourceFile) {
  if (!sourceFile) return null;
  if (sourceCache.has(sourceFile)) return sourceCache.get(sourceFile);
  const full = path.join(SOURCES_TEXT_DIR, sourceFile);
  if (!fs.existsSync(full)) {
    sourceCache.set(sourceFile, null);
    return null;
  }
  const n = norm(fs.readFileSync(full, "utf8"));
  sourceCache.set(sourceFile, n);
  return n;
}

function parseWhyLine(rawLine) {
  const trimmed = String(rawLine || "").trim().replace(/^[-*]\s+/, "");
  const lm = trimmed.match(/^\*\*([^*]+?):\*\*\s*(.*)$/);
  if (lm) {
    return { label: lm[1].trim(), body: lm[2].trim() };
  }
  return { label: "", body: trimmed };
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

    // Parse each line into optional bold label (`**...:** `) and body text
    const whyLines = wm[1]
      .split(/\r?\n/)
      .map(parseWhyLine)
      .filter((x) => x.body.length > 0);

    // Map section key (e.g. "16d", "s.16d", "reg.10") -> { sourceFile, lawNorm }
    const lawByNum = new Map();
    const unitSourceFiles = new Set();
    const allLawNorms = [];
    const lawRe = /\{%\s*law\s+"([^"]*)"\s*,\s*"([^"]*)"\s*,\s*"([^"]*)"\s*%\}([\s\S]*?)\{%\s*endlaw\s*%\}/gi;
    let lm;
    while ((lm = lawRe.exec(parsed.content)) !== null) {
      const sec = lm[2].trim();
      const sourceFile = lm[3].trim();
      const n = norm(lm[4]);
      const entry = { sec, sourceFile, lawNorm: n };
      lawByNum.set(sec.toLowerCase(), entry);
      lawByNum.set(sec.replace(/^(?:s\.|reg\.)/i, "").toLowerCase(), entry);
      if (sourceFile) unitSourceFiles.add(sourceFile);
      allLawNorms.push(n);
    }

    let unitQuotesFound = 0;
    let unitQuotesVerified = 0;

    for (const { label, body: line } of whyLines) {
      // Extract all quoted phrases in this line (straight or curly double quotes)
      const quotes = [...line.matchAll(/["“]([^"”]+)["”]/g)].map((m) => m[1]);
      unitQuotesFound += quotes.length;

      if (quotes.length > 0) {
        // Check if the line or its bold label cites a specific Section or Regulation
        const citeRe = /\b(Section|Regulation|s\.|reg\.)\s*(\d+[A-Z]*)\b/i;
        const citeMatch = line.match(citeRe) || label.match(citeRe);
        if (citeMatch) {
          const rawPrefix = citeMatch[1].toLowerCase();
          const prefix = rawPrefix.startsWith("reg") ? "reg." : "s.";
          const num = citeMatch[2].toLowerCase();
          const entry = lawByNum.get(`${prefix}${num}`) || lawByNum.get(num);

          for (const rawQuote of quotes) {
            const quote = norm(rawQuote);
            if (!entry) {
              fail(`${unitId}: "${citeMatch[1]} ${citeMatch[2]}" in {% why %} not found in unit's {% law %} blocks`);
              continue;
            }
            const srcNorm = getSourceNorm(entry.sourceFile);
            if (!srcNorm) {
              fail(`${unitId}: source file "sources/text/${entry.sourceFile}" not found for ${prefix}${num}`);
              continue;
            }
            if (!entry.lawNorm.includes(quote) || !srcNorm.includes(quote)) {
              fail(`${unitId}: quoted string "${quote.slice(0, 70)}" not found verbatim in ${prefix}${num} (sources/text/${entry.sourceFile})`);
              continue;
            }
            unitQuotesVerified++;
            quotesChecked++;
          }
        } else {
          // No specific section/regulation cited (e.g. Schedule-level quote): verify against unit's sources/text/*.txt
          for (const rawQuote of quotes) {
            const quote = norm(rawQuote);
            let matched = false;
            for (const sf of unitSourceFiles) {
              const srcNorm = getSourceNorm(sf);
              if (srcNorm && srcNorm.includes(quote)) {
                matched = true;
                break;
              }
            }
            if (!matched) {
              fail(`${unitId}: uncited quoted string "${quote.slice(0, 70)}" not found verbatim in unit's sources/text/*.txt`);
              continue;
            }
            unitQuotesVerified++;
            quotesChecked++;
          }
        }
      }

      // Check every section named in a "does not state" sentence exists in the unit's {% law %} blocks
      if (/do(?:es)? not state (?:its|their|the) purpose/i.test(line)) {
        const combined = `${label} ${line}`;
        const refs = [...combined.matchAll(/\b((?:s\.|reg\.)\d+[A-Z]*)\b/gi)].map((x) => x[1].toLowerCase());
        for (const r of refs) {
          if (!lawByNum.has(r)) {
            fail(`${unitId}: "${r}" named in "does not state" sentence is not in unit's {% law %} blocks`);
          }
        }
      }
    }

    if (unitQuotesVerified !== unitQuotesFound) {
      fail(`${unitId}: {% why %} box has ${unitQuotesFound - unitQuotesVerified} unchecked quote(s)`);
    }
  }

  if (failures > 0) {
    console.error(`verify-why failed with ${failures} error(s).`);
    process.exit(1);
  }
  console.log(`verify-why passed: ${quotesChecked} quoted purpose/duty statements verified (${unitsChecked} units checked).`);
}

main();
