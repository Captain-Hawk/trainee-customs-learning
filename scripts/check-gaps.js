const fs = require("fs");
const path = require("path");

const ROOT = process.cwd();
const TEXT_DIR = path.join(ROOT, "sources/text");
const COVERAGE_CSV = path.join(ROOT, "content/coverage-map.csv");
const GAPS_MD = path.join(ROOT, "sources/gaps.md");
const NEEDS_REVIEW_MD = path.join(ROOT, "sources/needs-review.md");

const INSTRUMENTS = [
  { file: "customs-act.txt", name: "Customs Act", prefix: "s." },
  { file: "customs-regulations.txt", name: "Customs Regulations", prefix: "reg." },
  { file: "excise-act.txt", name: "Excise Act", prefix: "s." },
  { file: "excise-regulations.txt", name: "Excise Regulations", prefix: "reg." },
  { file: "freeport-act.txt", name: "Freeport Act", prefix: "s." }
];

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

function findBodyStart(lines) {
  for (let i = 25; i < lines.length; i++) {
    const l = lines[i].trim();
    if (/^1\.?\s+Short\s+[Tt]itle\b/i.test(l) || /^1\s+SHORT\s+TITLE\b/.test(l)) {
      return i;
    }
  }
  for (let i = 30; i < lines.length; i++) {
    const l = lines[i].trim();
    if (/^1\.\s+/.test(l) && !/\.{3,}/.test(l)) {
      return i;
    }
  }
  return 0;
}

function extractTocNumbers(filePath, prefix) {
  const lines = fs.readFileSync(filePath, "utf8").split(/\r?\n/);
  const bodyStart = findBodyStart(lines);
  const tocLines = lines.slice(0, bodyStart);
  const nums = [];
  const seen = new Set();

  const numRe = /^(\d+[A-Z]{0,2})(?:\s*\.\s*|\s+)(.*)$/;
  for (const line of tocLines) {
    const raw = line.trim();
    if (!raw) continue;
    if (/^(Contents|ARRANGEMENT OF SECTIONS|01\.\d{2}\.\d{4}|PART\b|.*SCHEDULE\b)/i.test(raw)) continue;
    if (/^(THE |Act |Government Notice|Regulations made|This version|The MRA|\[Amendments|Proclaimed|Sub-Part)/i.test(raw)) continue;

    const m = raw.match(numRe);
    if (!m) continue;
    const num = m[1];
    if (/^\d{4}$/.test(num) || num.startsWith("0")) continue;

    const key = `${prefix}${num}`;
    if (!seen.has(key)) {
      seen.add(key);
      nums.push(key);
    }
  }
  return nums;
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

  // Map instrument -> { csvNumbers: Set, csvWithBodyLine: Set, wholeNumbers: Set, maxWhole: number }
  const csvByInst = new Map();
  for (let i = 1; i < lines.length; i++) {
    const cols = parseCsvLine(lines[i]);
    const instrument = cols[0];
    const section = cols[1];
    const bodyLine = cols[4] || "";
    if (!instrument || !section) continue;

    if (!csvByInst.has(instrument)) {
      csvByInst.set(instrument, {
        csvNumbers: new Set(),
        csvWithBodyLine: new Set(),
        wholeNumbers: new Set(),
        maxWhole: 0
      });
    }
    const info = csvByInst.get(instrument);

    const mWhole = section.match(/^(?:s\.|reg\.)(\d+)$/);
    const mLetter = section.match(/^(?:s\.|reg\.)(\d+)[A-Z]{1,2}$/);
    if (mWhole || mLetter) {
      info.csvNumbers.add(section);
      if (bodyLine) info.csvWithBodyLine.add(section);
      const n = parseInt((mWhole || mLetter)[1], 10);
      if (mWhole) info.wholeNumbers.add(n);
      if (n > info.maxWhole) info.maxWhole = n;
    }
  }

  const gapLines = ["# Gap Check", ""];
  const reviewGapLines = ["", "## Gaps", ""];
  let totalProblems = 0;

  for (const inst of INSTRUMENTS) {
    const filePath = path.join(TEXT_DIR, inst.file);
    if (!fs.existsSync(filePath)) continue;

    const tocNums = extractTocNumbers(filePath, inst.prefix);
    const tocSet = new Set(tocNums);
    const info = csvByInst.get(inst.name) || {
      csvNumbers: new Set(),
      csvWithBodyLine: new Set(),
      wholeNumbers: new Set(),
      maxWhole: 0
    };

    // 1. In contents list, missing from coverage-map.csv
    const missingFromCsv = tocNums.filter((n) => !info.csvNumbers.has(n));

    // 2. In coverage-map.csv, missing from contents list (ignore entries verified in the body)
    const missingFromToc = [...info.csvNumbers].filter(
      (n) => !tocSet.has(n) && !info.csvWithBodyLine.has(n)
    );

    // 3. Whole-number gaps from 1 to highest number
    const wholeGaps = [];
    for (let n = 1; n <= info.maxWhole; n++) {
      if (!info.wholeNumbers.has(n)) {
        wholeGaps.push(`${inst.prefix}${n}`);
      }
    }

    totalProblems += missingFromCsv.length + missingFromToc.length + wholeGaps.length;

    gapLines.push(`## ${inst.name}`);
    gapLines.push(
      `- **In contents list, missing from coverage-map.csv:** ${missingFromCsv.length ? missingFromCsv.join(", ") : "None"}`
    );
    gapLines.push(
      `- **In coverage-map.csv, missing from contents list:** ${missingFromToc.length ? missingFromToc.join(", ") : "None"}`
    );
    gapLines.push(
      `- **Whole-number gaps (1–${info.maxWhole}):** ${wholeGaps.length ? wholeGaps.join(", ") : "None"}`
    );
    gapLines.push("");

    if (missingFromCsv.length || missingFromToc.length || wholeGaps.length) {
      reviewGapLines.push(
        `- **${inst.name}**: missingFromCsv=[${missingFromCsv.join(", ")}] missingFromToc=[${missingFromToc.join(", ")}] wholeGaps=[${wholeGaps.join(", ")}]`
      );
    } else {
      reviewGapLines.push(`- **${inst.name}**: None.`);
    }
  }

  fs.writeFileSync(GAPS_MD, gapLines.join("\n"), "utf8");

  if (fs.existsSync(NEEDS_REVIEW_MD)) {
    const existing = fs.readFileSync(NEEDS_REVIEW_MD, "utf8").trimEnd();
    fs.writeFileSync(NEEDS_REVIEW_MD, existing + "\n" + reviewGapLines.join("\n") + "\n", "utf8");
  }

  if (totalProblems > 0) {
    console.error(`FAIL [check-gaps] Found ${totalProblems} gap(s). See sources/gaps.md.`);
    process.exit(1);
  }

  console.log("check-gaps passed: 0 gaps across all instruments.");
}

main();
