const fs = require("fs");
const path = require("path");
const matter = require("gray-matter");

const ROOT = process.cwd();
const UNITS_DIR = path.join(ROOT, "content/units");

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

function main() {
  const files = walkMarkdown(UNITS_DIR);
  let failures = 0;
  let verifiedCount = 0;

  for (const file of files) {
    const parsed = matter(fs.readFileSync(file, "utf8"));
    const data = parsed.data || {};
    const unitId = data.id || path.basename(file, ".md");

    if (data.status !== "verified") {
      continue;
    }

    verifiedCount++;
    const sources = Array.isArray(data.sources) ? data.sources : [];
    const validSources = sources.filter(
      (s) => s && (String(s.title || "").trim() || String(s.url || "").trim())
    );

    if (validSources.length === 0) {
      console.error(`FAIL [verify-sources] Verified unit "${unitId}" has an empty sources list.`);
      failures++;
    }

    if (!data.law_checked || String(data.law_checked).trim() === "") {
      console.error(`FAIL [verify-sources] Verified unit "${unitId}" is missing a law_checked date.`);
      failures++;
    }
  }

  if (failures > 0) {
    console.error(`verify-sources failed with ${failures} error(s).`);
    process.exit(1);
  }

  console.log(`verify-sources passed (${verifiedCount} verified unit(s) checked).`);
}

main();
