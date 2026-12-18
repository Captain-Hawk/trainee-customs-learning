const fs = require("fs");
const path = require("path");

const ROOT = process.cwd();
const COVERAGE_CSV = path.join(ROOT, "content/coverage-map.csv");
const GAPS_MD = path.join(ROOT, "sources/gaps.md");
const NEEDS_REVIEW_MD = path.join(ROOT, "sources/needs-review.md");

function parseCsvLine(line) {
  const cols = [];
  let cur = "";
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        cur += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === "," && !inQuotes) {
      cols.push(cur.trim());
      cur = "";
    } else {
      cur += ch;
    }
  }
  cols.push(cur.trim());
  return cols;
}

function main() {
  if (!fs.existsSync(COVERAGE_CSV)) {
    console.error("Missing content/coverage-map.csv");
    process.exit(1);
  }

  const lines = fs
    .readFileSync(COVERAGE_CSV, "utf8")
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  const byInstrument = new Map();

  for (let i = 1; i < lines.length; i++) {
    const cols = parseCsvLine(lines[i]);
    const instrument = cols[0];
    const section = cols[1];
    if (!instrument || !section) continue;

    if (!byInstrument.has(instrument)) {
      byInstrument.set(instrument, { wholeNumbers: new Set(), maxWhole: 0, prefix: "" });
    }
    const info = byInstrument.get(instrument);

    // Only count exact whole numbers (e.g. "s.12" or "reg.12", NOT "s.12A")
    const m = section.match(/^(s\.|reg\.)(\d+)$/);
    if (m) {
      info.prefix = m[1];
      const n = parseInt(m[2], 10);
      info.wholeNumbers.add(n);
      if (n > info.maxWhole) info.maxWhole = n;
    } else {
      const mLetter = section.match(/^(s\.|reg\.)(\d+)[A-Z]+$/);
      if (mLetter) {
        info.prefix = mLetter[1];
        const n = parseInt(mLetter[2], 10);
        if (n > info.maxWhole) info.maxWhole = n;
      }
    }
  }

  const gapLines = ["# Numbering Gaps", ""];
  const reviewGapLines = ["", "## Numbering gaps", ""];
  let totalGaps = 0;

  for (const [instrument, info] of byInstrument.entries()) {
    const missing = [];
    for (let n = 1; n <= info.maxWhole; n++) {
      if (!info.wholeNumbers.has(n)) {
        missing.push(`${info.prefix}${n}`);
      }
    }
    totalGaps += missing.length;
    if (missing.length === 0) {
      gapLines.push(`- **${instrument}** (1–${info.maxWhole}): None.`);
      reviewGapLines.push(`- **${instrument}**: None.`);
    } else {
      gapLines.push(`- **${instrument}** (1–${info.maxWhole}): ${missing.join(", ")}`);
      reviewGapLines.push(`- **${instrument}**: ${missing.join(", ")}`);
    }
  }

  fs.writeFileSync(GAPS_MD, gapLines.join("\n") + "\n", "utf8");

  if (fs.existsSync(NEEDS_REVIEW_MD)) {
    const existing = fs.readFileSync(NEEDS_REVIEW_MD, "utf8").trimEnd();
    fs.writeFileSync(NEEDS_REVIEW_MD, existing + "\n" + reviewGapLines.join("\n") + "\n", "utf8");
  }

  console.log(`check-gaps complete: ${totalGaps} gap(s) written to sources/gaps.md and sources/needs-review.md`);
}

main();
