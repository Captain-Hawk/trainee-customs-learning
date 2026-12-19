const fs = require("fs");
const path = require("path");

const ROOT = process.cwd();
const TEXT_DIR = path.join(ROOT, "sources/text");
const COVERAGE_CSV = path.join(ROOT, "content/coverage-map.csv");
const OUT_PATH = path.join(ROOT, "content/glossary.json");

const DEF_SOURCES = [
  { instrument: "Customs Act", section: "s.2", file: "customs-act.txt", instSlug: "customs-act" },
  { instrument: "Customs Regulations", section: "reg.2", file: "customs-regulations.txt", instSlug: "customs-regulations" },
  { instrument: "Excise Act", section: "s.2", file: "excise-act.txt", instSlug: "excise-act" },
  { instrument: "Excise Regulations", section: "reg.2", file: "excise-regulations.txt", instSlug: "excise-regulations" }
];

function slugify(str) {
  return String(str || "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

function parseCsvLine(line) {
  const cols = [];
  let cur = "";
  let inQ = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQ && line[i + 1] === '"') { cur += '"'; i++; }
      else inQ = !inQ;
    } else if (ch === "," && !inQ) {
      cols.push(cur.trim()); cur = "";
    } else cur += ch;
  }
  cols.push(cur.trim());
  return cols;
}

function getSectionRange(rows, instrument, section) {
  const instRows = rows
    .filter((r) => r.instrument === instrument && r.body_line)
    .map((r) => ({ ...r, bl: parseInt(r.body_line, 10) }))
    .sort((a, b) => a.bl - b.bl);

  const idx = instRows.findIndex((r) => r.section === section);
  if (idx === -1) return null;
  const start = instRows[idx].bl;
  const end = idx + 1 < instRows.length ? instRows[idx + 1].bl - 1 : start + 400;
  return { start, end, unitId: instRows[idx].unit_id };
}

function buildForms(term) {
  const t = term.trim();
  const forms = new Set([t]);
  const lower = t.toLowerCase();
  if (!lower.endsWith("s")) {
    if (lower.endsWith("y") && !/[aeiou]y$/.test(lower)) {
      forms.add(t.slice(0, -1) + "ies");
    } else if (/(?:s|x|z|ch|sh)$/.test(lower)) {
      forms.add(t + "es");
    } else {
      forms.add(t + "s");
    }
  } else if (lower.endsWith("ies")) {
    forms.add(t.slice(0, -3) + "y");
  } else if (lower.length > 3) {
    forms.add(t.slice(0, -1));
  }
  return [...forms];
}

function extractDefinitions(lines, start, end, meta, unitId) {
  const slice = lines
    .slice(start - 1, end)
    .filter((line) => !/^\s*\d+(?:\s+\d+)*\s*$/.test(line))
    .map((line) => line.replace(/ ,/g, ",").trim())
    .filter(Boolean);

  // Match lines starting with an opening quote (“ " ' ‘) followed by term and closing quote (” " ' ’)
  const defStartRe = /^[“"'‘]\s*([^”"'’]+?)\s*[”"'’]\s*(.*)$/;
  const defs = [];
  let current = null;

  for (const line of slice) {
    const m = line.match(defStartRe);
    if (m && /^(?:means|includes|has the same meaning|shall|refers|—|–|-|,|\()/i.test(m[2].trim())) {
      if (current) defs.push(current);
      const term = m[1].trim();
      current = {
        id: `def-${meta.instSlug}-${slugify(term)}`,
        term,
        letter: (term[0] || "#").toUpperCase(),
        instrument: meta.instrument,
        section: meta.section,
        unitId,
        rawLines: [line]
      };
    } else if (current) {
      // Stop if we hit a new subsection like "(2) ..." that is not part of a definition
      if (/^\(2\)/.test(line)) {
        defs.push(current);
        current = null;
        continue;
      }
      current.rawLines.push(line);
    }
  }
  if (current) defs.push(current);

  // Deduplicate IDs within same instrument if any
  const seenIds = new Map();
  return defs.map((d) => {
    let id = d.id;
    const count = seenIds.get(id) || 0;
    seenIds.set(id, count + 1);
    if (count > 0) id = `${id}-${count + 1}`;
    const definition = d.rawLines.join(" ").replace(/ ,/g, ",").replace(/\s+/g, " ").trim();
    return {
      id,
      term: d.term,
      forms: buildForms(d.term),
      letter: /[A-Z]/.test(d.letter) ? d.letter : "#",
      instrument: d.instrument,
      section: d.section,
      unitId: d.unitId,
      definition
    };
  });
}

function main() {
  const csvLines = fs.readFileSync(COVERAGE_CSV, "utf8").split(/\r?\n/).filter(Boolean).slice(1);
  const rows = csvLines.map((l) => {
    const c = parseCsvLine(l);
    return { instrument: c[0], section: c[1], body_line: c[4], unit_id: c[5] };
  });

  const allEntries = [];
  const counts = {};

  for (const src of DEF_SOURCES) {
    const range = getSectionRange(rows, src.instrument, src.section);
    if (!range) {
      console.error(`Missing coverage-map row for ${src.instrument} ${src.section}`);
      process.exit(1);
    }
    const lines = fs.readFileSync(path.join(TEXT_DIR, src.file), "utf8").split(/\r?\n/);
    const entries = extractDefinitions(lines, range.start, range.end, src, range.unitId);
    counts[src.instrument] = entries.length;
    allEntries.push(...entries);
  }

  // Sort alphabetically by term, then instrument
  allEntries.sort((a, b) => {
    const t = a.term.toLowerCase().localeCompare(b.term.toLowerCase());
    if (t !== 0) return t;
    return a.instrument.localeCompare(b.instrument);
  });

  fs.writeFileSync(OUT_PATH, JSON.stringify(allEntries, null, 2) + "\n", "utf8");
  console.log("Built content/glossary.json:", counts, "Total:", allEntries.length);
}

main();
