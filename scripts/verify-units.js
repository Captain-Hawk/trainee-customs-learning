const fs = require("fs");
const path = require("path");
const matter = require("gray-matter");

const ROOT = process.cwd();
const UNITS_DIR = path.join(ROOT, "content/units");
const COVERAGE_CSV = path.join(ROOT, "content/coverage-map.csv");
const SCRIPTS_DIR = path.join(ROOT, "scripts");

const BANNED_RECALL_PHRASES = [
  "subject heading",
  "which statutory provision",
  "what applies if a question",
  "not answered by the quoted text"
];

const FIXED_ALLOWED_SENTENCES = new Set([
  "the law is silent on this",
  "the act does not state its purpose"
]);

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

function countWords(str) {
  return String(str || "")
    .trim()
    .split(/\s+/)
    .filter(Boolean).length;
}

function normaliseSentence(s) {
  return String(s || "")
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function main() {
  let failures = 0;

  // 1. Ensure no file in scripts/ writes teaching content into content/units/
  for (const file of fs.readdirSync(SCRIPTS_DIR)) {
    if (!file.endsWith(".js") || file === "verify-units.js" || file === "build-pdf.js" || file === "check-law-changes.js") continue;
    const code = fs.readFileSync(path.join(SCRIPTS_DIR, file), "utf8");
    if (/content\/units|content\\units/i.test(code) && /writeFile/i.test(code)) {
      console.error(`FAIL [verify-units] Script scripts/${file} appears to write into content/units/.`);
      failures++;
    }
  }

  // Load coverage-map.csv in-force numbered rows
  const csvLines = fs
    .readFileSync(COVERAGE_CSV, "utf8")
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean)
    .slice(1);

  const inForceByUnit = new Map();
  for (const line of csvLines) {
    const cols = parseCsvLine(line);
    const [instrument, section, title, status, bodyLine, unitId] = cols;
    if (!unitId || unitId === "heading") continue;
    if (/^(PART\b|.*SCHEDULE\b)/i.test(section)) continue;
    if (status === "repealed") continue;
    if (!inForceByUnit.has(unitId)) inForceByUnit.set(unitId, []);
    inForceByUnit.get(unitId).push({ instrument, section });
  }

  // Load all non-draft units (skip group m / draft units)
  const unitFiles = walkMarkdown(UNITS_DIR);
  const unitMap = new Map();
  const sentenceUnits = new Map(); // normalised sentence -> Set of unitIds

  for (const file of unitFiles) {
    const parsed = matter(fs.readFileSync(file, "utf8"));
    const data = parsed.data || {};
    const unitId = data.id || path.basename(file, ".md");
    if (data.status === "draft" || data.group === "international-conventions") continue;

    unitMap.set(unitId, { file, data, content: parsed.content });
    const body = parsed.content;

    const inForceSecs = inForceByUnit.get(unitId) || [];
    if (inForceSecs.length === 0) {
      // Repealed-only unit: skip teaching checks
      continue;
    }

    // 2. Check every in-force section has "### What s.<n> means" (or reg.<n>) with >= 2 sentences + Officer can/cannot
    for (const secObj of inForceSecs) {
      const secEsc = secObj.section.replace(/\./g, "\\.");
      const headingRe = new RegExp(`^###\\s+What\\s+${secEsc}\\s+means\\s*$`, "im");
      const hMatch = body.match(headingRe);
      if (!hMatch) {
        console.error(`FAIL [verify-units] Unit ${unitId}: missing heading "### What ${secObj.section} means".`);
        failures++;
        continue;
      }

      // Slice text after heading until next heading / shortcode
      const after = body.slice(hMatch.index + hMatch[0].length);
      const nextBoundary = after.search(/\n(?:###|\{%)/);
      const sectionBlock = (nextBoundary === -1 ? after : after.slice(0, nextBoundary)).trim();

      const canIdx = sectionBlock.search(/Officer can:/i);
      const cannotIdx = sectionBlock.search(/Officer cannot:/i);
      if (canIdx === -1 || cannotIdx === -1) {
        console.error(`FAIL [verify-units] Unit ${unitId}: missing "Officer can:" or "Officer cannot:" under ${secObj.section}.`);
        failures++;
      }

      const explanationText = (canIdx === -1 ? sectionBlock : sectionBlock.slice(0, canIdx)).trim();
      const sentences = explanationText
        .split(/(?<=[.!?])\s+/)
        .map((s) => s.trim())
        .filter((s) => s.length > 0);
      if (sentences.length < 2) {
        console.error(
          `FAIL [verify-units] Unit ${unitId}: "### What ${secObj.section} means" has fewer than 2 sentences (${sentences.length}).`
        );
        failures++;
      }
    }

    // 3. floorCase >= 40 words and cites at least one subsection in brackets e.g. (1)
    const fcMatch = body.match(/\{%\s*floorCase\s*%\}([\s\S]*?)\{%\s*endfloorCase\s*%\}/i);
    if (!fcMatch) {
      console.error(`FAIL [verify-units] Unit ${unitId}: missing floorCase block.`);
      failures++;
    } else {
      const fcParts = fcMatch[1].split(/\n\s*---answer---\s*\n/i);
      const scenario = (fcParts[0] || "").trim();
      const answer = (fcParts[1] || "").trim();
      if (countWords(scenario) < 40) {
        console.error(
          `FAIL [verify-units] Unit ${unitId}: floorCase scenario has ${countWords(scenario)} words (minimum 40).`
        );
        failures++;
      }
      if (!/\([0-9a-zA-Z]+\)/.test(answer)) {
        console.error(
          `FAIL [verify-units] Unit ${unitId}: floorCase answer does not cite a subsection in brackets.`
        );
        failures++;
      }
    }

    // 4. Recall banned phrases
    const recMatch = body.match(/\{%\s*recall\s*%\}([\s\S]*?)\{%\s*endrecall\s*%\}/i);
    if (!recMatch) {
      console.error(`FAIL [verify-units] Unit ${unitId}: missing recall block.`);
      failures++;
    } else {
      const recLower = recMatch[1].toLowerCase();
      for (const phrase of BANNED_RECALL_PHRASES) {
        if (recLower.includes(phrase)) {
          console.error(`FAIL [verify-units] Unit ${unitId}: recall contains banned phrase "${phrase}".`);
          failures++;
        }
      }
    }

    // 5. Template detector: sentences >= 8 words outside {% law %} blocks
    const withoutLaw = body.replace(/\{%\s*law[\s\S]*?\{%\s*endlaw\s*%\}/gi, " ");
    const plain = withoutLaw
      .replace(/\{%[^%]*%\}/g, " ")
      .replace(/^###.*$/gm, " ")
      .replace(/---answer---/gi, " ");
    const sents = plain.split(/(?<=[.!?])\s+|\n+/);
    for (const s of sents) {
      const norm = normaliseSentence(s);
      if (!norm) continue;
      if (FIXED_ALLOWED_SENTENCES.has(norm)) continue;
      if (countWords(norm) < 8) continue;
      if (!sentenceUnits.has(norm)) sentenceUnits.set(norm, new Set());
      sentenceUnits.get(norm).add(unitId);
    }
  }

  for (const [sent, units] of sentenceUnits.entries()) {
    if (units.size > 2) {
      console.error(
        `FAIL [verify-units] Template sentence repeated in ${units.size} units (${[...units].slice(0, 5).join(", ")}): "${sent}"`
      );
      failures++;
    }
  }

  if (failures > 0) {
    console.error(`verify-units failed with ${failures} error(s).`);
    process.exit(1);
  }

  console.log(`verify-units passed (${unitMap.size} verified unit(s) audited).`);
}

main();
