const fs = require("fs");
const path = require("path");

const ROOT = process.cwd();
const GROUP_MAP_PATH = path.join(ROOT, "content/group-map.txt");
const COVERAGE_CSV = path.join(ROOT, "content/coverage-map.csv");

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
  if (!fs.existsSync(GROUP_MAP_PATH)) {
    console.error("FAIL [check-group-map] Missing content/group-map.txt");
    process.exit(1);
  }
  if (!fs.existsSync(COVERAGE_CSV)) {
    console.error("FAIL [check-group-map] Missing content/coverage-map.csv");
    process.exit(1);
  }

  const csvLines = fs
    .readFileSync(COVERAGE_CSV, "utf8")
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean)
    .slice(1);

  const numberedRows = [];
  for (const line of csvLines) {
    const cols = parseCsvLine(line);
    const instrument = cols[0];
    const section = cols[1];
    if (/^(PART\b|.*SCHEDULE\b)/i.test(section)) continue;
    const num = section.replace(/^(?:s\.|reg\.|item\s+)/, "");
    numberedRows.push({ instrument, section, num, key: `${instrument}|${num}` });
  }

  const mapLines = fs
    .readFileSync(GROUP_MAP_PATH, "utf8")
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  // Explicit assignments first, then wildcard "*" assignments (remaining numbered rows of that instrument)
  const explicit = new Map(); // key -> array of groups
  const wildcards = new Map(); // instrument -> array of groups

  for (const line of mapLines) {
    const parts = line.split("|");
    if (parts.length !== 3) {
      console.error(`FAIL [check-group-map] Invalid line: ${line}`);
      process.exit(1);
    }
    const [group, instrument, secSpec] = parts.map((s) => s.trim());
    if (secSpec === "*") {
      if (!wildcards.has(instrument)) wildcards.set(instrument, []);
      wildcards.get(instrument).push(group);
    } else {
      for (const num of secSpec.split(/\s+/).filter(Boolean)) {
        const key = `${instrument}|${num}`;
        if (!explicit.has(key)) explicit.set(key, []);
        explicit.get(key).push(group);
      }
    }
  }

  let failures = 0;

  // Check every numbered row in coverage-map.csv appears in exactly one group
  for (const row of numberedRows) {
    const expGroups = explicit.get(row.key) || [];
    const wcGroups = wildcards.get(row.instrument) || [];

    let assigned = [];
    if (expGroups.length > 0) {
      assigned = expGroups;
    } else if (wcGroups.length > 0) {
      assigned = wcGroups;
    }

    if (assigned.length === 0) {
      console.error(`FAIL [check-group-map] Unassigned row: ${row.instrument} ${row.section}`);
      failures++;
    } else if (assigned.length > 1) {
      console.error(
        `FAIL [check-group-map] Duplicate assignment for ${row.instrument} ${row.section}: groups ${assigned.join(", ")}`
      );
      failures++;
    }
  }

  // Check no explicit entry in group-map.txt points to a non-existent row
  const rowKeySet = new Set(numberedRows.map((r) => r.key));
  for (const [key, groups] of explicit.entries()) {
    if (!rowKeySet.has(key)) {
      console.error(`FAIL [check-group-map] Entry in group-map.txt not in coverage-map.csv: ${key} (group ${groups.join(",")})`);
      failures++;
    }
  }

  if (failures > 0) {
    console.error(`check-group-map failed with ${failures} error(s).`);
    process.exit(1);
  }

  console.log(`check-group-map passed (${numberedRows.length} numbered rows verified against content/group-map.txt).`);
}

main();
