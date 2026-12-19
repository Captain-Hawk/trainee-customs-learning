const fs = require("fs");
const path = require("path");

const ROOT = process.cwd();
const GLOSSARY_PATH = path.join(ROOT, "content/glossary.json");
const TEXT_DIR = path.join(ROOT, "sources/text");
const DIST_UNITS = path.join(ROOT, "dist/units");
const DIST_SEARCH = path.join(ROOT, "dist/search-index.json");

const INST_FILES = {
  "Customs Act": "customs-act.txt",
  "Customs Regulations": "customs-regulations.txt",
  "Excise Act": "excise-act.txt",
  "Excise Regulations": "excise-regulations.txt"
};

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
  for (const [inst, file] of Object.entries(INST_FILES)) {
    sourceCache[inst] = normText(fs.readFileSync(path.join(TEXT_DIR, file), "utf8"));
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
    `verify-glossary passed (${glossary.length} definitions [${instCounts.join(", ")}] verified verbatim, ${termLinkCount} unit term links verified, ${defRowTotal} rendered definition rows).`
  );
}

main();
