const fs = require("fs");
const path = require("path");
const matter = require("gray-matter");

const ROOT = process.cwd();
const UNITS_DIR = path.join(ROOT, "content/units");
const SOURCES_TEXT_DIR = path.join(ROOT, "sources/text");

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

function normaliseWhitespace(str) {
  return String(str || "")
    .split(/\r?\n/)
    .filter((line) => !/^\s*\d+(?:\s+\d+)*\s*$/.test(line))
    .join("\n")
    .replace(/ ,/g, ",")
    .replace(/\s+/g, " ")
    .trim();
}

function findFirstDifferingWord(quoteNorm, sourceNorm) {
  const qWords = quoteNorm.split(" ").filter(Boolean);
  const sWords = sourceNorm.split(" ").filter(Boolean);
  if (!qWords.length) return "(empty quote)";

  // Find the longest prefix of qWords that appears anywhere in sWords
  let bestMatchLen = 0;
  for (let i = 0; i < sWords.length; i++) {
    if (sWords[i] !== qWords[0]) continue;
    let len = 0;
    while (len < qWords.length && i + len < sWords.length && sWords[i + len] === qWords[len]) {
      len++;
    }
    if (len > bestMatchLen) bestMatchLen = len;
    if (bestMatchLen === qWords.length) break;
  }

  return qWords[bestMatchLen] || qWords[0];
}

function main() {
  const files = walkMarkdown(UNITS_DIR);
  let failures = 0;
  let checkedBlocks = 0;

  for (const file of files) {
    const raw = fs.readFileSync(file, "utf8");
    const parsed = matter(raw);
    const data = parsed.data || {};
    const unitId = data.id || path.basename(file, ".md");

    if (data.status === "draft") {
      continue;
    }

    const lawRegex = /\{%\s*law\s+([^%]*?)%\}([\s\S]*?)\{%\s*endlaw\s*%\}/gi;
    let match;
    while ((match = lawRegex.exec(parsed.content)) !== null) {
      checkedBlocks++;
      const args = [...match[1].matchAll(/"([^"]*)"/g)].map((m) => m[1]);
      const act = args[0] || "";
      const section = args[1] || "(unknown section)";
      const sourceFile = args[2] || "";
      const quoteNorm = normaliseWhitespace(match[2]);

      if (!sourceFile) {
        console.error(`FAIL [verify-quotes] Unit: ${unitId} | Section: ${section} | Missing source_file attribute.`);
        failures++;
        continue;
      }

      const sourcePath = path.join(SOURCES_TEXT_DIR, sourceFile);
      if (!fs.existsSync(sourcePath)) {
        console.error(`FAIL [verify-quotes] Unit: ${unitId} | Section: ${section} | Source file not found: sources/text/${sourceFile}`);
        failures++;
        continue;
      }

      const sourceNorm = normaliseWhitespace(fs.readFileSync(sourcePath, "utf8"));
      if (!quoteNorm || !sourceNorm.includes(quoteNorm)) {
        const firstDiff = findFirstDifferingWord(quoteNorm, sourceNorm);
        console.error(
          `FAIL [verify-quotes] Unit: ${unitId} | Section: ${act ? act + " " : ""}${section} | First differing word: "${firstDiff}"`
        );
        failures++;
      }
    }
  }

  if (failures > 0) {
    console.error(`verify-quotes failed with ${failures} error(s).`);
    process.exit(1);
  }

  console.log(`verify-quotes passed (${checkedBlocks} non-draft law block(s) checked).`);
}

main();
