const fs = require("fs");
const path = require("path");
const matter = require("gray-matter");

const ROOT = process.cwd();
const UNITS_DIR = path.join(ROOT, "content/units");
const COVERAGE_CSV = path.join(ROOT, "content/coverage-map.csv");
const STRICT = process.env.STRICT_COVERAGE === "true" || process.env.STRICT_COVERAGE === "1";

function walkMarkdown(dir) {
  const results = [];
  if (!fs.existsSync(dir)) return results;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) results.push(...walkMarkdown(full));
    else if (entry.isFile() && entry.name.endsWith(".md")) results.push(full);
  }
  return results;
}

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
    console.error("FAIL [verify-coverage] Missing content/coverage-map.csv");
    process.exit(1);
  }

  const unitIds = new Set();
  for (const file of walkMarkdown(UNITS_DIR)) {
    const parsed = matter(fs.readFileSync(file, "utf8"));
    if (parsed.data && parsed.data.id) {
      unitIds.add(String(parsed.data.id).trim());
    }
  }

  const lines = fs
    .readFileSync(COVERAGE_CSV, "utf8")
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  if (lines.length < 2) {
    console.error("FAIL [verify-coverage] coverage-map.csv has no data rows.");
    process.exit(1);
  }

  const header = parseCsvLine(lines[0]).map((h) => h.toLowerCase());
  const instrumentCol = header.indexOf("instrument");
  const unitIdCol = header.indexOf("unit_id");
  if (unitIdCol === -1) {
    console.error('FAIL [verify-coverage] coverage-map.csv must include a "unit_id" column.');
    process.exit(1);
  }

  let failures = 0;
  const unmappedByInstrument = new Map();

  for (let i = 1; i < lines.length; i++) {
    const cols = parseCsvLine(lines[i]);
    const instrument = instrumentCol !== -1 ? cols[instrumentCol] || "(unknown)" : "(unknown)";
    const unitId = (cols[unitIdCol] || "").trim();
    const rowNum = i + 1;

    if (!unitId) {
      unmappedByInstrument.set(instrument, (unmappedByInstrument.get(instrument) || 0) + 1);
      if (STRICT) {
        console.error(`FAIL [verify-coverage] Row ${rowNum}: empty unit_id.`);
        failures++;
      }
    } else if (unitId !== "heading" && !unitIds.has(unitId)) {
      console.error(`FAIL [verify-coverage] Row ${rowNum}: unit_id "${unitId}" does not exist.`);
      failures++;
    }
  }

  if (unmappedByInstrument.size > 0 && !STRICT) {
    console.warn("WARNING [verify-coverage] Unmapped sections (set STRICT_COVERAGE=true to fail):");
    for (const [inst, count] of unmappedByInstrument.entries()) {
      console.warn(`  - ${inst}: ${count} unmapped`);
    }
  }

  if (failures > 0) {
    console.error(`verify-coverage failed with ${failures} error(s).`);
    process.exit(1);
  }

  console.log(`verify-coverage passed (${lines.length - 1} row(s) checked, strict=${STRICT}).`);
}

main();
