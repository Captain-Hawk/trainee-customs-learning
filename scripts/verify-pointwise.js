const fs = require("fs");
const path = require("path");
const matter = require("gray-matter");

const ROOT = process.cwd();
const BEFORE_PATH = path.join(ROOT, "audit", "pointwise-before.json");
const IN_SHORT_97739F7_PATH = path.join(ROOT, "audit", "in-short-97739f7.json");

if (!fs.existsSync(BEFORE_PATH)) {
  console.error("FAIL [verify-pointwise] Missing audit/pointwise-before.json");
  process.exit(1);
}
if (!fs.existsSync(IN_SHORT_97739F7_PATH)) {
  console.error("FAIL [verify-pointwise] Missing audit/in-short-97739f7.json");
  process.exit(1);
}

const before = JSON.parse(fs.readFileSync(BEFORE_PATH, "utf8"));
const inShort97739f7 = JSON.parse(fs.readFileSync(IN_SHORT_97739F7_PATH, "utf8"));

const BANNED_LABELS = new Set([
  "core principle",
  "regime",
  "movement",
  "records and entries",
  "duty and value",
  "applying the law",
  "legal outcome",
  "statutory duty",
  "statutory aim",
  "detail",
  "details",
  "rule",
  "basis",
  "purpose",
  "note",
  "info",
  "point",
  "fact",
]);

const DOCUMENTS_ALLOWED_RE = /\b(?:documents?|manifests?|entr(?:y|ies)|records?|permits?|licen[cs]es?|invoices?|certificates?|bills?|warrants?|forms?)\b/i;

const STOP_WORDS = new Set([
  "about", "above", "after", "again", "against", "their", "there", "these",
  "those", "through", "under", "until", "where", "which", "while", "within",
  "without", "would", "could", "should", "shall", "being", "having", "other",
  "every", "before", "between", "during", "first", "second", "third", "fourth",
  "fifth", "sixth", "seventh", "eighth", "ninth", "tenth", "section", "sections",
  "regulation", "regulations", "schedule", "customs", "mauritius", "director",
  "general", "unless", "whether", "either", "neither", "whereby", "thereof",
  "herein", "hereto", "subject", "pursuant", "accordance", "respect", "relation",
]);

const SECTION_CITE_RE = /\b(s\.\s*\d+[A-Za-z]*(?:\([^)]*\))*|reg\.\s*\d+[A-Za-z]*(?:\([^)]*\))*|item\s+[A-Z]\d+[A-Za-z0-9]*|(?:First|Second|Third|Fourth|Fifth|Sixth|Seventh|Eighth|Ninth|Tenth|Eleventh|Twelfth|Thirteenth|Fourteenth|Fifteenth)\s+Schedule)\b/gi;

function norm(s) {
  return String(s || "").replace(/\s+/g, " ").toLowerCase();
}

function normalizeSectionBase(ref) {
  return String(ref || "")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/^(s\.|reg\.)\s+/i, "$1")
    .replace(/\([^)]*\)/g, "")
    .toLowerCase();
}

function extractFacts(text) {
  const facts = new Set();
  const s = String(text || "");
  const refMatches = s.match(/\b(?:s\.\s*\d+[A-Za-z0-9()]*|reg\.\s*\d+[A-Za-z0-9()]*|item\s+[A-Z]\d+[A-Za-z0-9()]*|(?:First|Second|Third|Fourth|Fifth|Sixth|Seventh|Eighth|Ninth|Tenth|Eleventh|Twelfth|Thirteenth|Fourteenth|Fifteenth)\s+Schedule)\b/gi) || [];
  for (const m of refMatches) facts.add(m.replace(/\s+/g, " ").toLowerCase());

  const figMatches = s.match(/(?:\bRs\.?\s*[\d,]+(?:\.\d+)?|\b[\d,]+(?:\.\d+)?\s*rupees?\b|\d+(?:\.\d+)?\s*%|\b\d+(?:,\d+)*\s*(?:working\s+)?(?:days?|months?|years?|hours?|litres?|grammes?|kg|g)\b)/gi) || [];
  for (const m of figMatches) facts.add(m.replace(/\s+/g, " ").toLowerCase());

  return [...facts];
}

function hasUnmatchedBrackets(text) {
  let depth = 0;
  for (const ch of String(text || "")) {
    if (ch === "(") depth++;
    else if (ch === ")") {
      depth--;
      if (depth < 0) return true;
    }
  }
  return depth !== 0;
}

function endsIncompleteSentence(text) {
  let s = String(text || "").trim().replace(/[.!?;:]+\s*$/, "").trim();
  const trailingCiteRe = /\s*\((?:[^()]*\b(?:s\.|ss\.|reg\.|regs\.|item\s+[A-Z]\d+|Schedule|section|regulation)\b[^()]*)\)\s*$/i;
  while (trailingCiteRe.test(s)) {
    s = s.replace(trailingCiteRe, "").trim().replace(/[.!?;:]+\s*$/, "").trim();
  }
  return /(?:\b(?:or|and)|[,(])$/i.test(s);
}

function extractContentWords(text) {
  const cleaned = String(text || "").replace(SECTION_CITE_RE, " ");
  const words = cleaned.match(/[A-Za-z]{5,}/g) || [];
  const out = new Set();
  for (const w of words) {
    const low = w.toLowerCase();
    if (!STOP_WORDS.has(low)) out.add(low);
  }
  return [...out];
}

function extractWhatMeansText(content) {
  const parts = [];
  const re = /^###\s+What\b[^\r\n]*\bmeans\b[^\r\n]*\r?\n([\s\S]*?)(?=^#{2,3}\s+|\{%|(?![\s\S]))/gim;
  let m;
  while ((m = re.exec(content)) !== null) {
    parts.push(m[1]);
  }
  return parts.join("\n");
}

function parseUnitMetadata(md) {
  const parsed = matter(md);
  const d = parsed.data || {};
  const isMethodGuide = Boolean(d.method_guide);

  const frontMatterSections = new Set();
  const rawSections = Array.isArray(d.sections) ? d.sections : [];
  for (const sec of rawSections) {
    const matches = String(sec || "").match(SECTION_CITE_RE) || [];
    for (const m of matches) {
      frontMatterSections.add(normalizeSectionBase(m));
    }
  }

  const lawBySection = new Map();
  const lawRe = /\{%\s*law\s+"([^"]*)"\s*,\s*"([^"]*)"\s*,\s*"([^"]*)"\s*%\}([\s\S]*?)\{%\s*endlaw\s*%\}/gi;
  let lm;
  while ((lm = lawRe.exec(parsed.content)) !== null) {
    const secKey = normalizeSectionBase(lm[2]);
    const lawText = norm(lm[4]);
    const prev = lawBySection.get(secKey);
    lawBySection.set(secKey, prev ? `${prev} ${lawText}` : lawText);
  }

  return { parsed, isMethodGuide, frontMatterSections, lawBySection };
}

const errors = [];
let blocksChecked = 0;
let factsVerified = 0;
let inShort97739f7FactsCompared = 0;
let totalLines = 0;
let bulletLines = 0;

for (const [rel, kinds] of Object.entries(before)) {
  const fullPath = path.join(ROOT, rel);
  if (!fs.existsSync(fullPath)) {
    errors.push(`${rel}: file missing`);
    continue;
  }
  const md = fs.readFileSync(fullPath, "utf8");
  const mdNorm = norm(md);
  const { isMethodGuide, frontMatterSections, lawBySection } = parseUnitMetadata(md);

  for (const kind of ["floorCase", "streetRule", "why", "limits"]) {
    if (typeof kinds[kind] !== "string") continue;
    const re = new RegExp(`\\{%\\s*${kind}\\s*%\\}([\\s\\S]*?)\\{%\\s*end${kind}\\s*%\\}`);
    const m = md.match(re);
    if (!m) {
      errors.push(`${rel} [${kind}]: block missing`);
      continue;
    }
    blocksChecked++;
    const afterText = m[1].trim();
    const afterNorm = norm(afterText);

    // 1. Check every fact from before is preserved (in block, or anywhere in unit if streetRule/why overflowed)
    const facts = extractFacts(kinds[kind]);
    for (const f of facts) {
      factsVerified++;
      const target = kind === "streetRule" || kind === "why" ? mdNorm : afterNorm;
      if (!target.includes(f)) {
        errors.push(`${rel} [${kind}]: missing fact "${f}"`);
      }
    }

    // 2. Check list-item ratio, banned labels, label repetition, word limits, and streetRule checks
    const rawLines = afterText.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
    let inFloorCaseAnswer = false;
    let nonSepIndex = 0;
    let streetRuleBulletCount = 0;

    for (const line of rawLines) {
      if (/^---answer---$/i.test(line)) {
        inFloorCaseAnswer = true;
        continue;
      }
      const li = nonSepIndex++;
      totalLines++;

      if (/^-\s+/.test(line)) {
        bulletLines++;
        const lm = line.match(/^-\s+\*\*([^*]+?):\*\*\s*(.*)$/);
        if (lm) {
          const label = lm[1].trim();
          const body = lm[2].trim();
          const labelLow = label.toLowerCase();

          if (BANNED_LABELS.has(labelLow)) {
            errors.push(`${rel} [${kind}]: banned label "${label}"`);
          }
          if (labelLow === "documents" && !DOCUMENTS_ALLOWED_RE.test(body)) {
            errors.push(`${rel} [${kind}]: banned label "Documents" (line does not mention a document/manifest/entry/record/permit/licence/invoice/certificate/bill/warrant/form)`);
          }
          if (labelLow === "situation" && !(kind === "floorCase" && li === 0)) {
            errors.push(`${rel} [${kind}]: "Situation" label only allowed on first line of floorCase`);
          }
          if (/^answer(?:\s+\d+)?$/i.test(labelLow) && !(kind === "floorCase" && inFloorCaseAnswer)) {
            errors.push(`${rel} [${kind}]: "${label}" label only allowed on floorCase answer lines`);
          }
          if (body.toLowerCase().startsWith(labelLow + " ")) {
            errors.push(`${rel} [${kind}]: line repeats its own label "${label}"`);
          }
        }

        if (kind === "streetRule") {
          streetRuleBulletCount++;
          const bodyText = line.replace(/^-\s+/, "").replace(/^\*\*[^*]+:\*\*\s*/, "").trim();
          const wc = bodyText.split(/\s+/).filter(Boolean).length;
          if (wc > 25) {
            errors.push(`${rel} [streetRule]: In short point too long (${wc} words)`);
          }
          if (hasUnmatchedBrackets(bodyText)) {
            errors.push(`${rel} [streetRule]: In short point has unmatched brackets: "${bodyText.slice(0, 80)}"`);
          }
          if (endsIncompleteSentence(bodyText)) {
            errors.push(`${rel} [streetRule]: In short point is not a full sentence: "${bodyText.slice(0, 80)}"`);
          }

          const cited = bodyText.match(SECTION_CITE_RE) || [];
          const contentWords = extractContentWords(bodyText);
          for (const rawCite of cited) {
            const baseRef = normalizeSectionBase(rawCite);
            if (!frontMatterSections.has(baseRef)) {
              errors.push(`${rel} [streetRule]: cited section "${rawCite}" not in unit front-matter sections`);
            }
            const lawText = lawBySection.get(baseRef);
            if (!lawText) {
              if (!isMethodGuide) {
                errors.push(`${rel} [streetRule]: cited section "${rawCite}" has no {% law %} block in unit`);
              }
            } else {
              const matchedWords = contentWords.filter((w) => lawText.includes(w));
              if (matchedWords.length < 2) {
                errors.push(`${rel} [streetRule]: cited section "${rawCite}" matched only ${matchedWords.length} content word(s) in {% law %} text for point "${bodyText.slice(0, 70)}"`);
              }
            }
          }
        }
      } else {
        const wc = line.split(/\s+/).filter(Boolean).length;
        if (!/^Explained:/i.test(line) && wc > 30) {
          errors.push(`${rel} [${kind}]: non-bullet paragraph > 30 words (${wc})`);
        }
      }
    }

    if (kind === "streetRule" && streetRuleBulletCount > 4) {
      errors.push(`${rel} [streetRule]: In short has ${streetRuleBulletCount} points (max 4)`);
    }
  }
}

// 3. Compare against audit/in-short-97739f7.json
for (const [rel, oldInShort] of Object.entries(inShort97739f7)) {
  const fullPath = path.join(ROOT, rel);
  if (!fs.existsSync(fullPath)) {
    errors.push(`${rel}: file missing (in-short-97739f7.json check)`);
    continue;
  }
  const md = fs.readFileSync(fullPath, "utf8");
  const srMatch = md.match(/\{%\s*streetRule\s*%\}([\s\S]*?)\{%\s*endstreetRule\s*%\}/);
  const currentStreetRule = srMatch ? srMatch[1] : "";
  const whatMeans = extractWhatMeansText(md);
  const allowedTarget = norm(`${currentStreetRule}\n${whatMeans}`);

  const oldFacts = extractFacts(oldInShort);
  for (const f of oldFacts) {
    inShort97739f7FactsCompared++;
    if (!allowedTarget.includes(f)) {
      errors.push(`${rel} [in-short-97739f7]: fact "${f}" missing from In short and What ... means`);
    }
  }
}

const ratio = totalLines > 0 ? bulletLines / totalLines : 1;
if (ratio < 0.9) {
  errors.push(`Bullet line ratio ${(ratio * 100).toFixed(1)}% is below 90% (${bulletLines}/${totalLines})`);
}

if (errors.length > 0) {
  console.error(`FAIL [verify-pointwise] ${errors.length} error(s):`);
  for (const e of errors) console.error("  - " + e);
  process.exit(1);
}

console.log(
  `verify-pointwise passed: ${blocksChecked} blocks checked, ${factsVerified} before-facts verified, ${inShort97739f7FactsCompared} 97739f7 In-short facts compared, ${(ratio * 100).toFixed(1)}% list items.`
);
