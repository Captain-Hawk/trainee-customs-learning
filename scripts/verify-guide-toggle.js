const fs = require("fs");
const path = require("path");

const DIST = path.join(process.cwd(), "dist");
const errors = [];

// 1. Check passenger guide on /chapters/passengers-and-crew/index.html
const guidePath = path.join(DIST, "chapters", "passengers-and-crew", "index.html");
if (!fs.existsSync(guidePath)) {
  console.error("FAIL [verify-guide-toggle] Built passenger chapter page not found.");
  process.exit(1);
}
const guideHtml = fs.readFileSync(guidePath, "utf8");
if (!guideHtml.includes("alc-topic-jump-list")) errors.push("passenger-guide: missing topic jump list");
if (!guideHtml.includes("data-guide-toggle-all")) errors.push("passenger-guide: missing Open all button");
const guideDetails = guideHtml.match(/<details\b[^>]*class="[^"]*alc-guide-details[^"]*"[^>]*>/gi) || [];
if (guideDetails.length < 5) errors.push(`passenger-guide: expected >=5 alc-guide-details, found ${guideDetails.length}`);
for (const tag of guideDetails) {
  if (/\bopen\b/i.test(tag)) errors.push("passenger-guide: alc-guide-details must be closed by default");
}

// 2. Check all built unit pages
const unitsDir = path.join(DIST, "units");
if (!fs.existsSync(unitsDir)) {
  console.error("FAIL [verify-guide-toggle] Built units directory not found.");
  process.exit(1);
}
const unitDirs = fs.readdirSync(unitsDir, { withFileTypes: true }).filter((d) => d.isDirectory());
let unitCount = 0;
let inShortCount = 0;
let foldCount = 0;

for (const d of unitDirs) {
  const htmlPath = path.join(unitsDir, d.name, "index.html");
  if (!fs.existsSync(htmlPath)) continue;
  unitCount++;
  const html = fs.readFileSync(htmlPath, "utf8");
  if (!html.includes("data-unit-toggle-all")) errors.push(`${d.name}: missing data-unit-toggle-all button`);
  if (!html.includes("data-alc-toc")) errors.push(`${d.name}: missing On this page toc`);
  if (html.includes('id="in-short"')) inShortCount++;

  const folds = html.match(/<details\b[^>]*class="[^"]*alc-fold-details[^"]*"[^>]*>/gi) || [];
  foldCount += folds.length;
  for (const tag of folds) {
    if (/\bopen\b/i.test(tag)) errors.push(`${d.name}: alc-fold-details must be closed by default`);
  }
}

if (errors.length > 0) {
  console.error(`FAIL [verify-guide-toggle] ${errors.length} error(s):`);
  for (const e of errors.slice(0, 20)) console.error("  - " + e);
  process.exit(1);
}

console.log(`verify-guide-toggle passed: ${guideDetails.length} guide toggles closed, ${unitCount} units checked (${inShortCount} In short cards, ${foldCount} folded tables).`);
