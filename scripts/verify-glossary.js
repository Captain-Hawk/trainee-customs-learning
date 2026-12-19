const fs = require("fs");
const path = require("path");

const ROOT = process.cwd();
const GLOSSARY_PATH = path.join(ROOT, "content/glossary.json");
const COVERAGE_CSV = path.join(ROOT, "content/coverage-map.csv");
const TEXT_DIR = path.join(ROOT, "sources/text");
const DIST_UNITS = path.join(ROOT, "dist/units");
const DIST_SEARCH = path.join(ROOT, "dist/search-index.json");

const INST_FILES = {
  "Customs Act": { file: "customs-act.txt", section: "s.2" },
  "Customs Regulations": { file: "customs-regulations.txt", section: "reg.2" },
  "Excise Act": { file: "excise-act.txt", section: "s.2" },
  "Excise Regulations": { file: "excise-regulations.txt", section: "reg.2" }
};

const EXTRA_INST = { "Dangerous Drugs Act": { file: "dangerous-drugs-act.txt" } }; // Prompt 19B: verified verbatim, not part of the quoted-line count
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

function getSectionRange(rows, instrument, section) {
  const instRows = rows
    .filter((r) => r.instrument === instrument && r.body_line)
    .map((r) => ({ ...r, bl: parseInt(r.body_line, 10) }))
    .sort((a, b) => a.bl - b.bl);
  const idx = instRows.findIndex((r) => r.section === section);
  if (idx === -1) return null;
  const start = instRows[idx].bl;
  const end = idx + 1 < instRows.length ? instRows[idx + 1].bl - 1 : start + 400;
  return { start, end };
}

function normText(str) {
  return String(str || "")
    .split(/\r?\n/)
    .filter((line) => !/^\s*\d+(?:\s+\d+)*\s*$/.test(line))
    .join(" ")
    .replace(/ ,/g, ",")
    .replace(/\s+/g, " ")
    .trim();
}

function main() {
  if (!fs.existsSync(GLOSSARY_PATH)) {
    console.error("FAIL [verify-glossary] Missing content/glossary.json");
    process.exit(1);
  }

  const glossary = JSON.parse(fs.readFileSync(GLOSSARY_PATH, "utf8"));
  const idSet = new Set(glossary.map((g) => g.id));
  let failures = 0;

  // 1. Every definition in glossary.json matches sources/text verbatim (whitespace collapsed)
  const sourceCache = {};
  const rawLinesCache = {};
  for (const [inst, meta] of Object.entries(INST_FILES)) {
    const raw = fs.readFileSync(path.join(TEXT_DIR, meta.file), "utf8");
    rawLinesCache[inst] = raw.split(/\r?\n/);
    sourceCache[inst] = normText(raw);
  }

  for (const [inst, meta] of Object.entries(EXTRA_INST)) {
    sourceCache[inst] = normText(fs.readFileSync(path.join(TEXT_DIR, meta.file), "utf8"));
  }

  // 1b. Count every line in the four definition sections starting with a quoted term; fail if any is missing
  const csvLines = fs.readFileSync(COVERAGE_CSV, "utf8").split(/\r?\n/).filter(Boolean);
  const csvHeader = parseCsvLine(csvLines[0]);
  const csvRows = csvLines.slice(1).map((line) => {
    const cols = parseCsvLine(line);
    const obj = {};
    csvHeader.forEach((h, i) => { obj[h] = cols[i] || ""; });
    return obj;
  });

  let sourceQuotedLines = 0;
  for (const [inst, meta] of Object.entries(INST_FILES)) {
    const range = getSectionRange(csvRows, inst, meta.section);
    if (!range) {
      console.error(`FAIL [verify-glossary] Could not find ${inst} ${meta.section} in coverage-map.csv`);
      failures++;
      continue;
    }
    const instTerms = new Set(
      glossary.filter((g) => g.instrument === inst).map((g) => g.term.toLowerCase())
    );
    const slice = rawLinesCache[inst]
      .slice(range.start - 1, range.end)
      .filter((line) => !/^\s*\d+(?:\s+\d+)*\s*$/.test(line))
      .map((line) => line.replace(/ ,/g, ",").trim())
      .filter(Boolean);

    for (const line of slice) {
      const m = line.match(/^[“"'‘]\s*([^”"'’]+?)\s*[”"'’](.*)$/);
      if (!m) continue;
      const term = m[1].trim();
      sourceQuotedLines++;
      if (!instTerms.has(term.toLowerCase())) {
        console.error(`FAIL [verify-glossary] Missing glossary entry for ${inst} ${meta.section}: "${term}" (line: ${line.slice(0, 80)})`);
        failures++;
      }
    }
  }

  for (const entry of glossary) {
    const src = sourceCache[entry.instrument];
    if (!src) {
      console.error(`FAIL [verify-glossary] Unknown instrument "${entry.instrument}" for ${entry.id}`);
      failures++;
      continue;
    }
    const defNorm = normText(entry.definition);
    if (!src.includes(defNorm)) {
      console.error(`FAIL [verify-glossary] Definition mismatch in sources/text for ${entry.id} ("${entry.term}")`);
      failures++;
    }

    // Fail if definition text contains another quoted term after "; " followed by means/includes/has the same meaning
    const afterSemi = defNorm.split(/;\s+/);
    for (let k = 1; k < afterSemi.length; k++) {
      if (/^[“"'‘][^”"'’]+[”"'’]\s+(?:means|includes|has the same meaning)\b/i.test(afterSemi[k])) {
        console.error(
          `FAIL [verify-glossary] Merged definition detected inside ${entry.id} ("${entry.term}"): "${afterSemi[k].slice(0, 80)}"`
        );
        failures++;
      }
    }
  }

  // 2. Check all 4 instruments have entries and print count per instrument
  const instCounts = [];
  for (const inst of Object.keys(INST_FILES)) {
    const cnt = glossary.filter((g) => g.instrument === inst).length;
    instCounts.push(`${inst}: ${cnt}`);
    if (cnt === 0) {
      console.error(`FAIL [verify-glossary] No glossary entries found for ${inst}`);
      failures++;
    }
  }

  // 3. Check term links in dist/units/ point to existing glossary entries + count total links
  let termLinkCount = 0;
  let defRowTotal = 0;
  if (fs.existsSync(DIST_UNITS)) {
    for (const dir of fs.readdirSync(DIST_UNITS, { withFileTypes: true })) {
      if (!dir.isDirectory()) continue;
      const htmlPath = path.join(DIST_UNITS, dir.name, "index.html");
      if (!fs.existsSync(htmlPath)) continue;
      const html = fs.readFileSync(htmlPath, "utf8");

      for (const m of html.matchAll(/href="[^"]*\/glossary\/#([^"]+)"/g)) {
        termLinkCount++;
        if (!idSet.has(m[1])) {
          console.error(`FAIL [verify-glossary] Unit ${dir.name} links to unknown glossary id #${m[1]}`);
          failures++;
        }
      }

      const defRows = html.match(/class="alc-def-row"/g);
      if (defRows) defRowTotal += defRows.length;
    }
  }

  // 4. Check searching each term in dist/search-index.json returns a Definition entry first
  if (fs.existsSync(DIST_SEARCH)) {
    const searchIdx = JSON.parse(fs.readFileSync(DIST_SEARCH, "utf8"));
    const defItems = searchIdx.filter((x) => x.type === "Definition");
    if (defItems.length !== glossary.length) {
      console.error(
        `FAIL [verify-glossary] search-index.json has ${defItems.length} Definition entries, expected ${glossary.length}`
      );
      failures++;
    }
    // Check required search queries return a Definition entry first
    const requiredQueries = ["prohibited goods", "dutiable goods", "agent", "container", "vehicle"];
    for (const rq of requiredQueries) {
      const hit = defItems.find(
        (d) =>
          d.term.toLowerCase() === rq ||
          (d.forms || []).some((f) => f.toLowerCase() === rq)
      );
      if (!hit) {
        console.error(`FAIL [verify-glossary] Required search "${rq}" did not return a Definition entry.`);
        failures++;
      }
    }
    for (const entry of glossary) {
      const q = entry.term.toLowerCase();
      const hit = defItems.find(
        (d) =>
          d.term.toLowerCase() === q ||
          (d.forms || []).some((f) => f.toLowerCase() === q)
      );
      if (!hit) {
        console.error(`FAIL [verify-glossary] Search for "${entry.term}" did not return a Definition entry.`);
        failures++;
      }
    }
  }

  if (failures > 0) {
    console.error(`verify-glossary failed with ${failures} error(s).`);
    process.exit(1);
  }

  console.log(
    `verify-glossary passed (${glossary.length} definitions [${instCounts.join(", ")}] verified verbatim, ${sourceQuotedLines} quoted-term lines checked, ${termLinkCount} unit term links verified, ${defRowTotal} rendered definition rows).`
  );
}

main();
