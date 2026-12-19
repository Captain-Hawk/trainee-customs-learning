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
  "the act does not state its purpose",
  "the regulations do not state their purpose",
  "this section states no express limit",
  "the law is silent here on whether another provision does",
  "the law is silent on whether another provision does",
  "other law that applies consumer protection price and supplies control act and its control of imports regulations 2017",
  "other law that applies dangerous drugs act",
  "customs enforces it at the border so far as it relates to import and export s 125 and s 126 ca",
  "where the customs act is silent apply the dangerous drugs act"
]);

const LIMIT_TRIGGERS = [
  "shall not",
  "no person shall",
  "not exceed",
  "exceed",
  "not later than",
  "only",
  "unless",
  "except",
  "without",
  "subject to"
];

const TYPE_B_FORBIDDEN_IF_IN_LAW = [
  "unless",
  "without",
  "except",
  "only",
  "exceed",
  "not later than"
];

function hasTimeOrAmount(str) {
  return /\b\d[\d,]*(?:\.\d+)?\s*(?:days?|months?|years?|hours?|minutes?|rupees?|rs\.?|per\s*cent|%)\b/i.test(
    String(str || "")
  );
}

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

const DRUGS_FIXED = /drugs are prohibited goods not dutiable goods|customs enforces the dangerous drugs act at the border|border powers for drugs|powers naming customs officers|name customs officers s 30 sets the penalty|see drugs at the border|the offence and penalties for drugs/;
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
    if (!file.endsWith(".js") || file === "verify-units.js" || file === "build-pdf.js" || file === "build-search-index.js" || file === "check-law-changes.js" || file === "seed-watch.js" || file === "verify-watch.js") continue;
    const code = fs.readFileSync(path.join(SCRIPTS_DIR, file), "utf8");
    if (/content\/units|content\\units/i.test(code) && /writeFile/i.test(code)) {
      console.error(`FAIL [verify-units] Script scripts/${file} appears to write into content/units/.`);
      failures++;
    }
  }

  // Load coverage-map.csv in-force numbered rows + all valid section keys
  const csvLines = fs
    .readFileSync(COVERAGE_CSV, "utf8")
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean)
    .slice(1);

  const inForceByUnit = new Map();
  const validSections = new Set();
  for (const line of csvLines) {
    const cols = parseCsvLine(line);
    const [instrument, section, title, status, bodyLine, unitId] = cols;
    if (section && !/^(PART\b|.*SCHEDULE\b)/i.test(section)) {
      validSections.add(section.toLowerCase());
    }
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
      // Repealed-only unit: still check url: "" in front matter
      const rawFile = fs.readFileSync(file, "utf8");
      if (/^\s*url:\s*""\s*$/m.test(rawFile)) {
        console.error(`FAIL [verify-units] Unit ${unitId}: front matter contains empty url: "".`);
        failures++;
      }
      continue;
    }

    // Check no url: "" left in front matter
    const rawFile = fs.readFileSync(file, "utf8");
    if (/^\s*url:\s*""\s*$/m.test(rawFile)) {
      console.error(`FAIL [verify-units] Unit ${unitId}: front matter contains empty url: "".`);
      failures++;
    }

    // Check {% why %} does not contain "states its purpose: for the purpose" or "states their purpose: for the purpose"
    const whyMatch = body.match(/\{%\s*why\s*%\}([\s\S]*?)\{%\s*endwhy\s*%\}/i);
    if (whyMatch) {
      const whyLower = whyMatch[1].toLowerCase();
      if (
        whyLower.includes("states its purpose: for the purpose") ||
        whyLower.includes("states their purpose: for the purpose")
      ) {
        console.error(`FAIL [verify-units] Unit ${unitId}: {% why %} treats a cross-reference ("for the purpose...") as a purpose.`);
        failures++;
      }
    }

    // Extract {% law %} blocks by section for trigger matching
    const lawTextBySec = new Map();
    const lawRe = /\{%\s*law\s+"[^"]*",\s*"([^"]+)",\s*"[^"]*"\s*%\}([\s\S]*?)\{%\s*endlaw\s*%\}/gi;
    let lm;
    while ((lm = lawRe.exec(body)) !== null) {
      lawTextBySec.set(lm[1].trim().toLowerCase(), lm[2].toLowerCase());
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
      // Prompt 19: the consumer protection chapter teaches regulations on goods, not officer powers; its units have no Officer can / cannot lists
      if (parsed.data.group === "consumer-protection-goods") continue;
      if (canIdx === -1 || cannotIdx === -1) {
        console.error(`FAIL [verify-units] Unit ${unitId}: missing "Officer can:" or "Officer cannot:" under ${secObj.section}.`);
        failures++;
      } else {
        // Check any "See s.X:" or "See reg.X:" pointers under Officer can:
        const seeRe = /See\s+((?:s\.|reg\.)[0-9]+[A-Z]{0,2}):/gi;
        let sm;
        while ((sm = seeRe.exec(sectionBlock)) !== null) {
          const ref = sm[1].toLowerCase();
          if (!validSections.has(ref)) {
            console.error(
              `FAIL [verify-units] Unit ${unitId} (${secObj.section}): Pointer "See ${sm[1]}:" not found in coverage-map.csv.`
            );
            failures++;
          }
        }

        // Validate every bullet under "Officer cannot:"
        const cannotPart = sectionBlock.slice(cannotIdx);
        const bullets = cannotPart
          .split(/\r?\n/)
          .map((l) => l.trim())
          .filter((l) => l.startsWith("- "));

        for (const b of bullets) {
          const text = b.slice(2).trim();
          const bLower = text.toLowerCase();

          // PROMPT 9B: fail on "gives no power" or "whether another provision"
          if (bLower.includes("gives no power") || bLower.includes("whether another provision")) {
            console.error(
              `FAIL [verify-units] Unit ${unitId} (${secObj.section}): Officer cannot bullet still uses doubt phrasing: "${text}"`
            );
            failures++;
            continue;
          }

          // Check banned mechanical phrases
          if (
            bLower.includes("does not give a power to rely") ||
            bLower.includes("does not give a power to exercise")
          ) {
            console.error(
              `FAIL [verify-units] Unit ${unitId} (${secObj.section}): Officer cannot bullet contains mechanical phrase: "${text}"`
            );
            failures++;
            continue;
          }
          const underMatches = bLower.match(/under this section/g);
          if (underMatches && underMatches.length >= 2) {
            console.error(
              `FAIL [verify-units] Unit ${unitId} (${secObj.section}): Officer cannot bullet repeats "under this section": "${text}"`
            );
            failures++;
            continue;
          }

          if (text === "This section states no express limit.") continue;
        }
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
      if (countWords(scenario) < 40 && parsed.data.group !== "consumer-protection-goods") {
        console.error(
          `FAIL [verify-units] Unit ${unitId}: floorCase scenario has ${countWords(scenario)} words (minimum 40).`
        );
        failures++;
      }
      if (!/\([0-9a-zA-Z]+\)|\(item\s+E\d+[A-Z]?\)/i.test(answer)) {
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
    const withoutLaw = body
      .replace(/\{%\s*law[\s\S]*?\{%\s*endlaw\s*%\}/gi, " ")
      .replace(/<div class="govuk-warning-text">[\s\S]*?<\/div>/gi, " ");
    const plain = withoutLaw
      .replace(/\{%[^%]*%\}/g, " ")
      .replace(/^###.*$/gm, " ")
      .replace(/---answer---/gi, " ");
    const sents = plain.split(/(?<=[.!?])\s+|\n+/);
    for (const s of sents) {
      const norm = normaliseSentence(s);
      if (!norm) continue;
      if (FIXED_ALLOWED_SENTENCES.has(norm)) continue;
      // Prompt 19B: fixed drug-chapter lines that must read the same in every drug unit
      if (DRUGS_FIXED.test(norm)) continue;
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
