const fs = require("fs");
const path = require("path");

module.exports = function () {
  const p = path.join(process.cwd(), "content/glossary.json");
  if (!fs.existsSync(p)) return [];
  return JSON.parse(fs.readFileSync(p, "utf8"));
};
