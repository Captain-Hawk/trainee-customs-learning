const fs = require("fs");
const path = require("path");
const matter = require("gray-matter");

const ROOT = process.cwd();
const DATA_DIR = path.join(ROOT, "content/quick-reference");
const UNITS_DIR = path.join(ROOT, "content/units");
const GROUPS_PATH = path.join(ROOT, "src/_data/groups.json");

const ABBR = {
  CA: "Customs Act",
  CR: "Customs Regulations",
  EA: "Excise Act",
  ER: "Excise Regulations",
  FA: "Freeport Act"
};

function getInstrument(ref) {
  const m = String(ref || "").trim().match(/\s(CA|CR|EA|ER|FA)$/);
  return m ? ABBR[m[1]] : "";
}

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
  const readJson = (f) => JSON.parse(fs.readFileSync(path.join(DATA_DIR, f), "utf8"));
  const unitIndex = loadUnitIndex();

  const enrich = (row) => {
    const info = row.unit ? unitIndex.get(row.unit) || {} : {};
    return {
      ...row,
      instrument: getInstrument(row.ref),
      unitTitle: info.unitTitle || "",
      chapterTitle: info.chapterTitle || ""
    };
  };

  const s156Raw = readJson("s156.json");
  const s156Info = s156Raw.unit ? unitIndex.get(s156Raw.unit) || {} : {};
  const s156 = {
    ...s156Raw,
    instrument: getInstrument(s156Raw.ref),
    unitTitle: s156Info.unitTitle || "",
    chapterTitle: s156Info.chapterTitle || ""
  };

  return {
    s156,
    timeLimits: readJson("time-limits.json").map(enrich),
    penalties: readJson("penalties.json").map(enrich),
    seizures: readJson("seizures.json").map(enrich),
    checkedAgainst:
      "MRA copies of the Customs Act, Customs Regulations, Excise Act and Excise Regulations dated 1 October 2026, and the Freeport Act dated 1 September 2026"
  };
};
