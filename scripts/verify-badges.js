const fs = require("fs");
const path = require("path");
const { readVerifyResults, RESULTS_PATH } = require("./lib/verify-results");

const DIST_DIR = path.join(process.cwd(), "dist");

function walkHtml(dir, out = []) {
  if (!fs.existsSync(dir)) return out;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      walkHtml(full, out);
    } else if (entry.isFile() && entry.name.endsWith(".html")) {
      out.push(full);
    }
  }
  return out;
}

function main() {
  const errors = [];

  if (!fs.existsSync(RESULTS_PATH)) {
    console.error(`verify-badges failed: missing ${RESULTS_PATH}`);
    process.exit(1);
  }

  const results = readVerifyResults();
  const checks = results.checks || {};
  const checkNames = Object.keys(checks);
  if (checkNames.length === 0) {
    errors.push("audit/verify-results.json has no recorded checks.");
  }

  if (!fs.existsSync(DIST_DIR)) {
    console.error(`verify-badges failed: missing ${DIST_DIR}. Run build first.`);
    process.exit(1);
  }

  const htmlFiles = walkHtml(DIST_DIR);
  let totalVerified = 0;
  let totalUnderReview = 0;

  for (const file of htmlFiles) {
    const rel = path.relative(DIST_DIR, file).replace(/\\/g, "/");
    const html = fs.readFileSync(file, "utf8");

    const verifiedMatches = html.match(/class="alc-verified-badge"/g) || [];
    const underReviewMatches = html.match(/class="alc-under-review-badge"/g) || [];
    const vCount = verifiedMatches.length;
    const uCount = underReviewMatches.length;

    totalVerified += vCount;
    totalUnderReview += uCount;

    // Check unit pages for status compliance
    if (/^units\/.+\/index\.html$/i.test(rel)) {
      const statusM = html.match(/data-unit-status="([^"]*)"/i);
      const status = statusM ? statusM[1] : "";

      if (status !== "verified" && vCount > 0) {
        errors.push(`${rel}: found ${vCount} .alc-verified-badge(s) on unit with status="${status}"`);
      }
      if (status === "under-review" && vCount > 0) {
        errors.push(`${rel}: found ${vCount} .alc-verified-badge(s) on under-review unit`);
      }
    }

    // Check that any verified badge on a page has matching passed checks in audit/verify-results.json
    if (vCount > 0) {
      let requiredCheck = "verify-law-quotes";
      if (/^glossary\//i.test(rel)) requiredCheck = "verify-glossary";
      else if (/^quick-reference\//i.test(rel)) requiredCheck = "verify-quick-reference";
      else if (/^chapters\/arrivals/i.test(rel) || /passenger/i.test(rel)) requiredCheck = "verify-passenger-guide";

      const rec = checks[requiredCheck];
      if (!rec || rec.passed !== true) {
        errors.push(`${rel}: has ${vCount} .alc-verified-badge(s) but check "${requiredCheck}" is not passed in audit/verify-results.json`);
      }
    }
  }

  if (totalVerified === 0) {
    errors.push("No .alc-verified-badge elements found in dist/.");
  }

  if (errors.length > 0) {
    console.error("verify-badges failed:");
    for (const err of errors) console.error(" - " + err);
    process.exit(1);
  }

  console.log(`verify-badges passed: ${totalVerified} verified ticks, ${totalUnderReview} under-review badges checked.`);
}

main();
