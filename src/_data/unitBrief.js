// First In short point of each unit, plain text, for the chapter page cards.
const fs = require("fs");
const path = require("path");
const matter = require("gray-matter");
module.exports = function () {
  const out = {};
  (function walk(d) {
    for (const e of fs.readdirSync(d, { withFileTypes: true })) {
      const f = path.join(d, e.name);
      if (e.isDirectory()) walk(f);
      else if (f.endsWith(".md")) {
        const m = matter(fs.readFileSync(f, "utf8"));
        const sr = m.content.match(/\{%\s*streetRule\s*%\}([\s\S]*?)\{%\s*endstreetRule\s*%\}/);
        if (!sr || !m.data.id) continue;
        const first = sr[1].split(/\r?\n/).map((l) => l.trim()).find((l) => /^-\s+/.test(l));
        if (first) {
          const w = first.replace(/^-\s+/, "").replace(/\*\*([^*]+)\*\*/g, "$1").replace(/\s*\((?:s|reg|item)\.?[^)]*\)\.?$/i, "").split(/\s+/);
          out[m.data.id] = w.slice(0, 14).join(" ") + (w.length > 14 ? "…" : "");
        }
      }
    }
  })(path.join(process.cwd(), "content/units"));
  return out;
};
