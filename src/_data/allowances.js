const fs = require("fs");
const path = require("path");
const matter = require("gray-matter");

const ROOT = process.cwd();
const DIR = path.join(ROOT, "content/allowances");
const UNITS_DIR = path.join(ROOT, "content/units");
const GROUPS_PATH = path.join(ROOT, "src/_data/groups.json");

const TOPIC_LIST = [
  { id: "channels", heading: "Declaring and the channels" },
  { id: "alcohol-tobacco", heading: "Alcohol and tobacco" },
  { id: "value", heading: "Value of other goods" },
  { id: "personal-effects", heading: "Personal effects and tourists" },
  { id: "rodrigues", heading: "Coming from Rodrigues" },
  { id: "residents", heading: "New residents and returning citizens" },
  { id: "currency", heading: "Currency and high-value goods" },
  { id: "departing", heading: "Leaving Mauritius" },
  { id: "crew", heading: "Ship and aircraft crew" }
];

function loadUnitIndex() {
  const groups = JSON.parse(fs.readFileSync(GROUPS_PATH, "utf8"));
  const groupTitleBySlug = new Map(groups.map((g) => [g.slug, g.title]));
  const units = new Map();
  (function walk(dir) {
    if (!fs.existsSync(dir)) return;
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, e.name);
      if (e.isDirectory()) walk(full);
      else if (e.isFile() && e.name.endsWith(".md")) {
        const parsed = matter(fs.readFileSync(full, "utf8"));
        const d = parsed.data || {};
        const id = d.id || e.name.replace(/\.md$/, "");
        units.set(id, {
          unitTitle: d.title || id,
          chapterTitle: groupTitleBySlug.get(d.group) || ""
        });
      }
    }
  })(UNITS_DIR);
  return units;
}

module.exports = function () {
  const rowsRaw = JSON.parse(fs.readFileSync(path.join(DIR, "allowances.json"), "utf8"));
  const change = JSON.parse(fs.readFileSync(path.join(DIR, "change.json"), "utf8"));
  const unitIndex = loadUnitIndex();

  const rows = rowsRaw.map((r) => {
    const info = r.unit ? unitIndex.get(r.unit) || {} : {};
    return {
      ...r,
      unitTitle: info.unitTitle || "",
      chapterTitle: info.chapterTitle || ""
    };
  });

  const topics = TOPIC_LIST.map((t) => ({
    ...t,
    rows: rows.filter((r) => r.topic === t.id)
  }));

  return { rows, change, topics };
};
