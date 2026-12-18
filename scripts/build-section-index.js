const fs = require("fs");
const path = require("path");

const ROOT = process.cwd();
const TEXT_DIR = path.join(ROOT, "sources/text");
const COVERAGE_CSV = path.join(ROOT, "content/coverage-map.csv");
const NEEDS_REVIEW_MD = path.join(ROOT, "sources/needs-review.md");

const INSTRUMENT_NAMES = {
  "customs-act.txt": "Customs Act",
  "customs-regulations.txt": "Customs Regulations",
  "excise-act.txt": "Excise Act",
  "excise-regulations.txt": "Excise Regulations"
};

function csvEscape(val) {
  const str = String(val || "");
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

function parseNumberValue(secStr) {
  const m = String(secStr).match(/(\d+)/);
  return m ? parseInt(m[1], 10) : -1;
}

function indexFile(fileName, content) {
  const instrument = INSTRUMENT_NAMES[fileName] || path.basename(fileName, ".txt");
  const isReg = /regulations/i.test(fileName);
  const prefix = isReg ? "reg." : "s.";
  const lines = content.split(/\r?\n/);

  const entries = [];
  const needsReview = [];
  const repealed = [];
  const seenSections = new Set();

  // Patterns for Mauritius Acts & Regulations
  const partRe = /^(PART\s+[IVXLCDM]+[A-Z]?)\s*(?:[—–-]\s*(.*))?$/i;
  const scheduleRe = /^((?:FIRST|SECOND|THIRD|FOURTH|FIFTH|SIXTH|SEVENTH|EIGHTH|NINTH|TENTH|\d+(?:ST|ND|RD|TH))?\s*SCHEDULE(?:\s+[A-Z0-9]+)?)\s*(?:[—–-]\s*(.*))?$/i;
  const numberedHeadingRe = /^(\d+[A-Z]{0,3})\.\s+([A-Z][^\n]{1,140})$/;
  const uncertainHeadingRe = /^(?:PART\b|SCHEDULE\b|\d+[A-Z]{0,3}\s*[.—–-])/i;

  for (let i = 0; i < lines.length; i++) {
    const lineNum = i + 1;
    const raw = lines[i].trim();
    if (!raw) continue;

    // 1. Part heading
    const pm = raw.match(partRe);
    if (pm && raw === raw.toUpperCase()) {
      const partId = pm[1].replace(/\s+/g, " ").trim();
      let title = (pm[2] || "").trim();
      if (!title && i + 1 < lines.length) {
        const nextLine = lines[i + 1].trim();
        if (nextLine && nextLine === nextLine.toUpperCase() && !numberedHeadingRe.test(nextLine)) {
          title = nextLine;
        }
      }
      entries.push({ instrument, section: partId, title, unit_id: "" });
      continue;
    }

    // 2. Schedule heading
    const sm = raw.match(scheduleRe);
    if (sm && raw === raw.toUpperCase() && raw.length < 100) {
      const schedId = sm[1].replace(/\s+/g, " ").trim();
      const title = (sm[2] || "").trim();
      entries.push({ instrument, section: schedId, title, unit_id: "" });
      continue;
    }

    // 3. Section or Regulation heading: e.g. "12A. Power to examine goods" or "15. —" (repealed)
    const nm = raw.match(numberedHeadingRe);
    if (nm) {
      const num = nm[1];
      const rest = nm[2].trim();
      // Skip obvious body sentences (too long or ending with period and containing many words)
      if (rest.length > 120) {
        continue;
      }
      const secKey = `${prefix}${num}`;
      if (!seenSections.has(secKey)) {
        seenSections.add(secKey);
        entries.push({ instrument, section: secKey, title: rest, unit_id: "" });
        if (/repealed/i.test(rest)) {
          repealed.push(`${secKey} (${rest})`);
        }
      }
      continue;
    }

    // 4. Repealed marker like "14. — [Repealed ...]" or "14. [Repealed]"
    const repRe = /^(\d+[A-Z]{0,3})\.\s*(?:[—–-]\s*)?\[?\s*Repealed[^\]]*\]?/i;
    const rm = raw.match(repRe);
    if (rm) {
      const secKey = `${prefix}${rm[1]}`;
      if (!seenSections.has(secKey)) {
        seenSections.add(secKey);
        entries.push({ instrument, section: secKey, title: raw.slice(rm[1].length + 1).trim(), unit_id: "" });
        repealed.push(`${secKey} (${raw})`);
      }
      continue;
    }

    // 5. Uncertain heading-like lines
    if (uncertainHeadingRe.test(raw) && raw.length < 90 && !/^\(\d+\)/.test(raw)) {
      needsReview.push({ file: fileName, lineNum, raw });
    }
  }

  const numbered = entries.filter((e) => e.section.startsWith(prefix));
  let highest = "None";
  let maxVal = -1;
  for (const e of numbered) {
    const val = parseNumberValue(e.section);
    if (val >= maxVal) {
      maxVal = val;
      highest = e.section;
    }
  }

  return {
    instrument,
    entries,
    needsReview,
    repealed,
    sectionCount: numbered.length,
    highest
  };
}

function main() {
  if (!fs.existsSync(TEXT_DIR)) {
    console.log("No sources/text/ directory found.");
    return;
  }

  const txtFiles = fs
    .readdirSync(TEXT_DIR)
    .filter((f) => f.toLowerCase().endsWith(".txt"))
    .sort();

  if (txtFiles.length === 0) {
    console.log("No .txt files found in sources/text/. Existing content/coverage-map.csv left unchanged.");
    return;
  }

  const allEntries = [];
  const allNeedsReview = [];

  for (const file of txtFiles) {
    const content = fs.readFileSync(path.join(TEXT_DIR, file), "utf8");
    const result = indexFile(file, content);
    allEntries.push(...result.entries);
    allNeedsReview.push(...result.needsReview);

    console.log(
      `${result.instrument}: ${result.sectionCount} sections/regulations found | Highest: ${result.highest} | Repealed: ${result.repealed.length}`
    );
    if (result.repealed.length > 0) {
      console.log(`  Repealed: ${result.repealed.join("; ")}`);
    }
  }

  // Write coverage-map.csv
  const csvLines = ["instrument,section,title,unit_id"];
  for (const row of allEntries) {
    csvLines.push(
      [row.instrument, row.section, row.title, row.unit_id].map(csvEscape).join(",")
    );
  }
  fs.writeFileSync(COVERAGE_CSV, csvLines.join("\n") + "\n", "utf8");
  console.log(`Wrote ${allEntries.length} rows to content/coverage-map.csv`);

  // Write sources/needs-review.md
  const reviewLines = [
    "# Headings Needing Manual Review",
    "",
    "Headings that `scripts/build-section-index.js` could not parse with certainty are listed below with their file, line number, and raw text.",
    ""
  ];
  if (allNeedsReview.length === 0) {
    reviewLines.push("No uncertain headings were found.");
  } else {
    for (const item of allNeedsReview) {
      reviewLines.push(`- **${item.file}** (line ${item.lineNum}): \`${item.raw}\``);
    }
  }
  fs.writeFileSync(NEEDS_REVIEW_MD, reviewLines.join("\n") + "\n", "utf8");
  console.log(`Wrote ${allNeedsReview.length} item(s) to sources/needs-review.md`);
}

main();
