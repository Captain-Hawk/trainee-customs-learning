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

function fixStraySpaces(term, actWordSet) {
  const words = term.split(/\s+/);
  if (words.length < 2) return term;
  const out = [];
  let i = 0;
  while (i < words.length) {
    if (i + 1 < words.length) {
      const joined = (words[i] + words[i + 1]).toLowerCase();
      if (actWordSet.has(joined) && (!actWordSet.has(words[i].toLowerCase()) || words[i].length <= 2)) {
        out.push(words[i] + words[i + 1]);
        i += 2;
        continue;
      }
    }
    out.push(words[i]);
    i++;
  }
  return out.join(" ");
}

function buildForms(term, actWordSet) {
  const t = term.trim();
  const norm = fixStraySpaces(t, actWordSet);
  const forms = new Set([t, norm]);
  for (const base of [t, norm]) {
    const lower = base.toLowerCase();
    if (!lower.endsWith("s")) {
      if (lower.endsWith("y") && !/[aeiou]y$/.test(lower)) {
        forms.add(base.slice(0, -1) + "ies");
      } else if (/(?:s|x|z|ch|sh)$/.test(lower)) {
        forms.add(base + "es");
      } else {
        forms.add(base + "s");
      }
    } else if (lower.endsWith("ies")) {
      forms.add(base.slice(0, -3) + "y");
    } else if (lower.length > 3) {
      forms.add(base.slice(0, -1));
    }
  }
  return [...forms];
}

function isDefinitionCue(rest, nextLine) {
  const r = String(rest || "").trim();
  if (/^(?:means|includes|include|has the same meaning|shall|refers|—|–|-|,|\(|in relation|in respect)/i.test(r)) {
    return true;
  }
  if (r === "" && nextLine) {
    return /^(?:\(a\)|means|includes|include|has the same meaning|—|–|-)/i.test(nextLine.trim());
  }
  return false;
}

function extractDefinitions(lines, start, end, meta, unitId, actWordSet) {
  const rawSlice = lines
    .slice(start - 1, end)
    .filter((line) => !/^\s*\d+(?:\s+\d+)*\s*$/.test(line))
    .map((line) => line.replace(/ ,/g, ",").trim())
    .filter(Boolean);

  const slice = [];
  for (const line of rawSlice) {
    const parts = line.split(/(?<=;)\s+(?=[“"'‘])/);
    for (const p of parts) {
      if (p.trim()) slice.push(p.trim());
    }
  }

  const pairedRe = /^[“"'‘]\s*([^”"'’]+?)\s*[”"'’]\s+and\s+[“"'‘]\s*([^”"'’]+?)\s*[”"'’]\s*[-–—,]?\s*(.*)$/i;
  const singleRe = /^[“"'‘]\s*([^”"'’]+?)\s*[”"'’]\s*([-–—,]?)\s*(.*)$/;

  const defs = [];
  let current = null;

  for (let i = 0; i < slice.length; i++) {
    const line = slice[i];
    const nextLine = i + 1 < slice.length ? slice[i + 1] : "";

    const pm = line.match(pairedRe);
    const sm = !pm ? line.match(singleRe) : null;

    if (pm) {
      if (current) defs.push(current);
      current = {
        terms: [pm[1].trim(), pm[2].trim()],
        rawLines: [line]
      };
    } else if (sm) {
      if (current) defs.push(current);
      current = {
        terms: [sm[1].trim()],
        rawLines: [line]
      };
    } else if (current) {
      if (/^\(2\)/.test(line)) {
        defs.push(current);
        current = null;
        continue;
      }
      current.rawLines.push(line);
    }
  }
  if (current) defs.push(current);

  const seenIds = new Map();
  const out = [];
  for (const d of defs) {
    const definition = d.rawLines.join(" ").replace(/ ,/g, ",").replace(/\s+/g, " ").trim();
    for (const term of d.terms) {
      const normTerm = fixStraySpaces(term, actWordSet);
      let id = `def-${meta.instSlug}-${slugify(normTerm)}`;
      const count = seenIds.get(id) || 0;
      seenIds.set(id, count + 1);
      if (count > 0) id = `${id}-${count + 1}`;
      const letter = (normTerm[0] || "#").toUpperCase();
      out.push({
        id,
        term,
        forms: buildForms(term, actWordSet),
        letter: /[A-Z]/.test(letter) ? letter : "#",
        instrument: meta.instrument,
        section: meta.section,
        unitId,
        definition
      });
    }
  }
  return out;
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
    const rawFile = fs.readFileSync(path.join(TEXT_DIR, src.file), "utf8");
    const actWordSet = new Set((rawFile.toLowerCase().match(/[a-z]{3,}/g) || []));
    const lines = rawFile.split(/\r?\n/);
    const entries = extractDefinitions(lines, range.start, range.end, src, range.unitId, actWordSet);
    counts[src.instrument] = entries.length;
    allEntries.push(...entries);
  }

  allEntries.sort((a, b) => {
    const t = a.term.toLowerCase().localeCompare(b.term.toLowerCase());
    if (t !== 0) return t;
    return a.instrument.localeCompare(b.instrument);
  });

  fs.writeFileSync(OUT_PATH, JSON.stringify(allEntries, null, 2) + "\n", "utf8");
  console.log("Built content/glossary.json:", counts, "Total:", allEntries.length);
}

main();
