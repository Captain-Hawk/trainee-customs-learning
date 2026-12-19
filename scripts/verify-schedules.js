const fs = require("fs");
const path = require("path");
const matter = require("gray-matter");

const ROOT = process.cwd();
const COVERAGE_CSV = path.join(ROOT, "content/coverage-map.csv");
const UNITS_DIR = path.join(ROOT, "content/units");
const TEXT_DIR = path.join(ROOT, "sources/text");

const INST_FILES = {
  "Customs Act": "customs-act.txt",
  "Customs Regulations": "customs-regulations.txt",
  "Excise Act": "excise-act.txt",
  "Excise Regulations": "excise-regulations.txt",
  "Freeport Act": "freeport-act.txt"
};

function parseCsvLine(line) {
  const cols = [];
  let cur = "";
  let inQ = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQ && line[i + 1] === '"') { cur += '"'; i++; }
      else inQ = !inQ;
    } else if (ch === "," && !inQ) {
      cols.push(cur.trim()); cur = "";
    } else cur += ch;
  }
  cols.push(cur.trim());
  return cols;
}

function getUnitFiles(dir) {
  const out = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...getUnitFiles(full));
    else if (entry.name.endsWith(".md")) out.push(full);
  }
  return out;
}

function countSentences(text) {
  const beforeCan = text.split(/Officer can:/i)[0] || text;
  const clean = beforeCan
    .replace(/\|[^\n]+\|/g, " ")
    .replace(/^\s*[-*]\s+/gm, "")
    .replace(/\s+/g, " ")
    .trim();
  if (!clean) return 0;
  const parts = clean.split(/[.!?]+(?:\s|$)/).map((s) => s.trim()).filter((s) => s.length > 5);
  return parts.length;
}

function main() {
  const csvLines = fs.readFileSync(COVERAGE_CSV, "utf8").split(/\r?\n/).filter(Boolean);
  const header = parseCsvLine(csvLines[0]);
  const rows = csvLines.slice(1).map((line) => {
    const cols = parseCsvLine(line);
    const obj = {};
    header.forEach((h, i) => { obj[h] = cols[i] || ""; });
    return obj;
  });

  const unitMap = new Map();
  for (const file of getUnitFiles(UNITS_DIR)) {
    const raw = fs.readFileSync(file, "utf8");
    const parsed = matter(raw);
    if (parsed.data && parsed.data.id) {
      unitMap.set(parsed.data.id, { file, data: parsed.data, content: parsed.content });
    }
  }

  const schedRows = rows.filter((r) => /SCHEDULE$/i.test(r.section));
  let failures = 0;

  // Build schedule text ranges per instrument+schedule
  const sourceLines = {};
  for (const [inst, file] of Object.entries(INST_FILES)) {
    sourceLines[inst] = fs.readFileSync(path.join(TEXT_DIR, file), "utf8").split(/\r?\n/);
  }

  const schedRanges = new Map();
  for (const inst of Object.keys(INST_FILES)) {
    const instScheds = schedRows
      .filter((r) => r.instrument === inst && r.body_line)
      .sort((a, b) => parseInt(a.body_line, 10) - parseInt(b.body_line, 10));
    const lines = sourceLines[inst];
    for (let i = 0; i < instScheds.length; i++) {
      const start = parseInt(instScheds[i].body_line, 10);
      const end = i + 1 < instScheds.length ? parseInt(instScheds[i + 1].body_line, 10) - 1 : lines.length;
      const key = `${inst} ${instScheds[i].section}`;
      schedRanges.set(key, lines.slice(start - 1, end).join("\n"));
    }
  }

  // 1. Check every SCHEDULE row in coverage-map.csv has a valid unit_id
  const schedUnitIds = new Set();
  for (const r of schedRows) {
    const uid = (r.unit_id || "").trim();
    if (!uid || uid === "heading") {
      console.error(`FAIL [verify-schedules] ${r.instrument} ${r.section}: unit_id is "${uid}"`);
      failures++;
      continue;
    }
    if (!unitMap.has(uid)) {
      console.error(`FAIL [verify-schedules] ${r.instrument} ${r.section}: unit_id "${uid}" does not exist`);
      failures++;
      continue;
    }
    schedUnitIds.add(uid);
  }

  // Also include any other unit whose sections list contains a SCHEDULE (e.g. Part IA split units)
  for (const [uid, u] of unitMap.entries()) {
    const secs = Array.isArray(u.data.sections) ? u.data.sections : [];
    if (secs.some((s) => /SCHEDULE$/i.test(s))) {
      schedUnitIds.add(uid);
    }
  }

  // 2. Check each schedule unit's structure and table numbers
  for (const uid of schedUnitIds) {
    const u = unitMap.get(uid);
    const body = u.content;
    const secs = (Array.isArray(u.data.sections) ? u.data.sections : []).filter((s) => /SCHEDULE$/i.test(s));

    if (!/{%\s*floorCase\s*%}/.test(body)) {
      console.error(`FAIL [verify-schedules] ${uid}: missing floorCase block`);
      failures++;
    }
    if (!/{%\s*recall\s*%}/.test(body)) {
      console.error(`FAIL [verify-schedules] ${uid}: missing recall block`);
      failures++;
    }

    // Combined source text for all schedules in this unit
    const combinedSrc = secs.map((s) => schedRanges.get(s) || "").join("\n");
    const combinedSrcNorm = combinedSrc.replace(/,/g, "");

    for (const secFull of secs) {
      const m = secFull.match(/^(.+?)\s+([A-Z]+\s+SCHEDULE)$/);
      const schedName = m ? m[2] : secFull;

      // Check law box exists for this schedule
      const lawRe = new RegExp(`\\{%\\s*law\\s+["'][^"']+["']\\s*,\\s*["']${schedName.replace(/\s+/g, "\\s+")}["']`, "i");
      if (!lawRe.test(body)) {
        console.error(`FAIL [verify-schedules] ${uid} (${secFull}): missing {% law %} box for ${schedName}`);
        failures++;
      }

      // Check "### What <Schedule> means" heading
      const headingRe = new RegExp(`###\\s+What\\s+${schedName.replace(/\s+/g, "\\s+")}\\s+means`, "i");
      const hm = body.match(headingRe);
      if (!hm) {
        console.error(`FAIL [verify-schedules] ${uid} (${secFull}): missing "### What ${schedName} means" heading`);
        failures++;
      } else {
        const after = body.slice(hm.index + hm[0].length);
        const nextSectionIdx = after.search(/\n(?:\{%\s*law\b|\{%\s*limits\b|\{%\s*recall\b|###\s+What\b)/);
        const chunk = nextSectionIdx === -1 ? after : after.slice(0, nextSectionIdx);

        if (countSentences(chunk) < 2) {
          console.error(`FAIL [verify-schedules] ${uid} (${secFull}): "### What ${schedName} means" has fewer than 2 sentences`);
          failures++;
        }
        if (!/Officer can:/i.test(chunk)) {
          console.error(`FAIL [verify-schedules] ${uid} (${secFull}): missing "Officer can:"`);
          failures++;
        }
        if (!/Officer cannot:/i.test(chunk)) {
          console.error(`FAIL [verify-schedules] ${uid} (${secFull}): missing "Officer cannot:"`);
          failures++;
        }
      }
    }

    // Check every number (digits, with decimals or %) in markdown tables appears in the Schedule's source text
    const tableLines = body.split(/\r?\n/).filter((ln) => /^\s*\|.+\|\s*$/.test(ln) && !/^\s*\|[\s:-]+\|\s*$/.test(ln));
    for (const tline of tableLines) {
      const nums = tline.match(/\b\d+(?:,\d{3})*(?:\.\d+)?%?/g) || [];
      for (const num of nums) {
        const bare = num.replace(/,/g, "").replace(/%$/, "");
        if (!combinedSrcNorm.includes(bare)) {
          console.error(`FAIL [verify-schedules] ${uid} (${secs.join(", ")}): table number "${num}" not found in Schedule source text`);
          failures++;
        }
      }
    }
  }

  if (failures > 0) {
    console.error(`verify-schedules failed with ${failures} error(s).`);
    process.exit(1);
  }

  console.log(`verify-schedules passed (${schedRows.length} Schedule row(s) mapped across ${schedUnitIds.size} unit(s)).`);
}

main();
