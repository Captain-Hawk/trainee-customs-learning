const fs = require("fs");
const path = require("path");

const RESULTS_PATH = path.join(process.cwd(), "audit", "verify-results.json");

function readVerifyResults() {
  if (!fs.existsSync(RESULTS_PATH)) {
    return { generatedAt: null, checks: {} };
  }
  try {
    const data = JSON.parse(fs.readFileSync(RESULTS_PATH, "utf8"));
    return {
      generatedAt: data.generatedAt || null,
      checks: data.checks && typeof data.checks === "object" ? data.checks : {}
    };
  } catch (e) {
    return { generatedAt: null, checks: {} };
  }
}

function recordVerifyResult(checkName, passed, details = {}) {
  const dir = path.dirname(RESULTS_PATH);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
  const current = readVerifyResults();
  current.generatedAt = new Date().toISOString();
  current.checks[checkName] = {
    passed: Boolean(passed),
    details: details && typeof details === "object" ? details : { note: String(details || "") }
  };
  fs.writeFileSync(RESULTS_PATH, JSON.stringify(current, null, 2) + "\n", "utf8");
  return current;
}

module.exports = {
  RESULTS_PATH,
  readVerifyResults,
  recordVerifyResult
};
