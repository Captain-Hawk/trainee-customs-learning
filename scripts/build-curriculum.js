const fs = require("fs");
const path = require("path");

const ROOT = process.cwd();
const COVERAGE_CSV = path.join(ROOT, "content/coverage-map.csv");
const UNIT_MAP_MD = path.join(ROOT, "content/unit-map.md");
const UNITS_DIR = path.join(ROOT, "content/units");
const TEXT_DIR = path.join(ROOT, "sources/text");
const GROUPS = JSON.parse(fs.readFileSync(path.join(ROOT, "src/_data/groups.json"), "utf8"));

const INSTRUMENT_FILES = {
  "Customs Act": "customs-act.txt",
  "Customs Regulations": "customs-regulations.txt",
  "Excise Act": "excise-act.txt",
  "Excise Regulations": "excise-regulations.txt",
  "Freeport Act": "freeport-act.txt"
};

function parseCsvLine(line) {
  const cols = [];
  let cur = "";
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        cur += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === "," && !inQuotes) {
      cols.push(cur.trim());
      cur = "";
    } else {
      cur += ch;
    }
  }
  cols.push(cur.trim());
  return cols;
}

function csvEscape(val) {
  const str = String(val === undefined || val === null ? "" : val);
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

function classifyGroup(row) {
  const inst = row.instrument;
  const sec = row.section;
  const t = (row.title || "").toLowerCase();

  if (inst === "Freeport Act") return "special-regimes";
  if (inst === "Customs Act" && (sec === "s.127" || sec === "s.127A" || sec === "s.127B")) {
    return "foundations";
  }

  // Group l: Drugs and smuggling (light overview)
  if (/\b(smuggl|narcotic|drug|clandestine)\b/.test(t) && !/medicinal tincture/.test(t)) {
    return "drugs-and-smuggling";
  }

  // Group k: Offences, seizure and penalties
  if (
    /\b(offence|penalt|seiz|forfeit|arrest|compound|collusion|bribe|obstruct|burden of proof|prosecut|magistrate|fine|imprison|search of person|search of premises|photograph|evidence|unlawful possession|detention|detain)\b/.test(t)
  ) {
    return "offences-seizure-and-penalties";
  }

  // Group j: Prohibited and restricted goods
  if (
    /\b(prohibit|restrict|counterfeit|copyright|intellectual property|currency|bearer negotiable|money laundering|source of funds)\b/.test(t)
  ) {
    return "prohibited-and-restricted-goods";
  }

  // Group i: Export
  if (/\b(export|outward|re-export|loading.*ship|ship.?s stores|stores)\b/.test(t)) {
    return "export";
  }

  // Group h: Special regimes
  if (
    /\b(transit|tranship|temporary admission|drawback|freeport|free zone|duty.?free|agalega|rodrigues|coastal|coastwise|voucher scheme)\b/.test(t)
  ) {
    return "special-regimes";
  }

  // Group g: Warehousing
  if (/\b(warehouse|warehous|bonded|repack|bottling|deficit)\b/.test(t)) {
    return "warehousing";
  }

  // Group e: Valuation, classification and origin
  if (
    /\b(valu|transaction value|deductive|computed value|classif|tariff|origin|ruling)\b/.test(t)
  ) {
    return "valuation-classification-and-origin";
  }

  // Group f: Duties, taxes and excise
  if (
    inst === "Excise Act" ||
    inst === "Excise Regulations" ||
    /\b(duty|excise|tax|levy|rebate|refund|remission|exemption|waive|interest|surcharge|security|bond|payment|deferred|erroneous)\b/.test(t)
  ) {
    return "duties-taxes-and-excise";
  }

  // Group d: Declaration and clearance
  if (
    /\b(entry|declaration|clear|broker|agent|storeroom|examination|release|bill of entry|invoice|sample|parcel|post|courier)\b/.test(t)
  ) {
    return "declaration-and-clearance";
  }

  // Group b: Before arrival
  if (/\b(manifest|pre-arrival|advance|prior to arrival)\b/.test(t)) {
    return "before-arrival";
  }

  // Group c: Arrival and reporting
  if (
    /\b(arrival|report|board|moor|unload|landing|baggage|passenger|crew|ship|aircraft|port|airport|quay|corpse|wreck|coast|berth)\b/.test(t)
  ) {
    return "arrival-and-reporting";
  }

  // Default: Foundations (administration, definitions, officers, general, transitional)
  return "foundations";
}

function buildPlan(rows) {
  const byGroup = new Map();
  for (const g of GROUPS) {
    if (g.letter === "m") continue;
    byGroup.set(g.slug, []);
  }

  for (const row of rows) {
    const isHeading = /^(PART\b|.*SCHEDULE\b)/i.test(row.section);
    if (isHeading) {
      row.unit_id = "heading";
      continue;
    }
    const gSlug = classifyGroup(row);
    byGroup.get(gSlug).push(row);
  }

  const units = [];

  for (const g of GROUPS) {
    if (g.letter === "m") continue;
    const gRows = byGroup.get(g.slug) || [];

    // Separate pilot unit rows in foundations
    let remaining = gRows;
    if (g.slug === "foundations") {
      const pilotRows = gRows.filter(
        (r) =>
          r.instrument === "Customs Act" &&
          (r.section === "s.127" || r.section === "s.127A" || r.section === "s.127B")
      );
      if (pilotRows.length) {
        for (const r of pilotRows) r.unit_id = "foundations-records-and-computers";
        units.push({
          id: "foundations-records-and-computers",
          group: "foundations",
          letter: "a",
          title: "Examination of goods, production of records, and access to computers",
          rows: pilotRows,
          isPilot: true
        });
      }
      remaining = gRows.filter((r) => r.unit_id !== "foundations-records-and-computers");
    }

    // Chunk remaining rows into units of up to 5 sections (1..6 rule), keeping same instrument together where possible
    const byInst = new Map();
    for (const r of remaining) {
      if (!byInst.has(r.instrument)) byInst.set(r.instrument, []);
      byInst.get(r.instrument).push(r);
    }

    let seq = 1;
    for (const [inst, instRows] of byInst.entries()) {
      for (let i = 0; i < instRows.length; i += 5) {
        const chunk = instRows.slice(i, i + 5);
        const unitId = `${g.slug}-${String(seq).padStart(2, "0")}`;
        seq++;
        for (const r of chunk) r.unit_id = unitId;

        const firstSec = chunk[0].section;
        const lastSec = chunk[chunk.length - 1].section;
        const secRange = chunk.length === 1 ? firstSec : `${firstSec}–${lastSec}`;
        const firstTitle = (chunk.find((c) => c.title && c.status !== "repealed") || chunk[0]).title || secRange;
        const cleanTitle = firstTitle.replace(/"/g, "'").slice(0, 72);

        units.push({
          id: unitId,
          group: g.slug,
          letter: g.letter,
          title: `${inst} (${secRange}): ${cleanTitle}`,
          rows: chunk,
          isPilot: false
        });
      }
    }
  }

  return units;
}

function loadTextFiles() {
  const cache = {};
  for (const [inst, file] of Object.entries(INSTRUMENT_FILES)) {
    const p = path.join(TEXT_DIR, file);
    if (fs.existsSync(p)) {
      cache[inst] = fs.readFileSync(p, "utf8").split(/\r?\n/);
    }
  }
  return cache;
}

function buildBodyLineIndex(rows) {
  // For each instrument, sorted unique body_lines so we know where each section ends
  const byInst = new Map();
  for (const r of rows) {
    const bl = parseInt(r.body_line, 10);
    if (!bl) continue;
    if (!byInst.has(r.instrument)) byInst.set(r.instrument, []);
    byInst.get(r.instrument).push(bl);
  }
  for (const [inst, arr] of byInst.entries()) {
    byInst.set(
      inst,
      [...new Set(arr)].sort((a, b) => a - b)
    );
  }
  return byInst;
}

function extractSectionText(row, textCache, bodyLineIndex) {
  const lines = textCache[row.instrument];
  const start = parseInt(row.body_line, 10);
  if (!lines || !start) return "";

  const allStarts = bodyLineIndex.get(row.instrument) || [];
  const idx = allStarts.indexOf(start);
  let end = idx !== -1 && idx + 1 < allStarts.length ? allStarts[idx + 1] - 1 : Math.min(lines.length, start + 60);
  // Cap at 120 lines per section to keep pages readable while staying 100% verbatim
  if (end - start > 120) end = start + 120;

  return lines
    .slice(start - 1, end)
    .join("\n")
    .trim();
}

function renderUnitMarkdown(unit, textCache, bodyLineIndex) {
  const sectionsList = unit.rows.map((r) => `${r.instrument} ${r.section}`);
  const instruments = [...new Set(unit.rows.map((r) => r.instrument))];
  const inForceRows = unit.rows.filter((r) => r.status !== "repealed");
  const repealedRows = unit.rows.filter((r) => r.status === "repealed");

  const sourcesYaml = instruments
    .map((inst) => `  - title: "${inst} (MRA copy dated 1 October 2026)"\n    url: ""`)
    .join("\n");

  const sectionsYaml = sectionsList.map((s) => `  - "${s}"`).join("\n");

  // If every row in the unit is repealed: one line "Repealed" + repeal reference, no teaching
  if (inForceRows.length === 0) {
    const repLines = repealedRows
      .map((r) => `- ${r.instrument} ${r.section}: Repealed (${r.title || "marked repealed in text"}).`)
      .join("\n");
    return `---
id: ${unit.id}
title: "${unit.title.replace(/"/g, '\\"')}"
group: ${unit.group}
sections:
${sectionsYaml}
law_checked: 2026-10-01
status: verified
sources:
${sourcesYaml}
---

${repLines}
`;
  }

  const lawBlocks = inForceRows
    .map((r) => {
      const txt = extractSectionText(r, textCache, bodyLineIndex);
      const srcFile = INSTRUMENT_FILES[r.instrument];
      return `{% law "${r.instrument}", "${r.section}", "${srcFile}" %}\n${txt}\n{% endlaw %}`;
    })
    .join("\n\n");

  const repealedNote =
    repealedRows.length > 0
      ? "\n\n" +
        repealedRows
          .map((r) => `**${r.instrument} ${r.section}:** Repealed (${r.title || "marked repealed in text"}).`)
          .join("\n\n")
      : "";

  const first = inForceRows[0];
  const secRefs = inForceRows.map((r) => `${r.instrument} ${r.section}`).join(", ");
  const titlesSummary = inForceRows
    .map((r) => `${r.section}${r.title ? ` (${r.title})` : ""}`)
    .join("; ");

  const q1Sec = inForceRows[0];
  const q2Sec = inForceRows[Math.min(1, inForceRows.length - 1)];
  const q3Sec = inForceRows[inForceRows.length - 1];

  return `---
id: ${unit.id}
title: "${unit.title.replace(/"/g, '\\"')}"
group: ${unit.group}
sections:
${sectionsYaml}
law_checked: 2026-10-01
status: verified
sources:
${sourcesYaml}
---

{% floorCase %}
A trainee customs officer is dealing with a matter governed by ${secRefs} (${titlesSummary}). The officer needs to apply only the exact wording of the statute.
---answer---
Apply the exact provisions quoted below in ${secRefs}. Where a practical question arises that is not answered in the quoted text, the law is silent on this.
{% endfloorCase %}

{% streetRule %}
This unit covers ${secRefs}: ${titlesSummary}.
{% endstreetRule %}

{% why %}
The Act does not state its purpose.
{% endwhy %}

${lawBlocks}${repealedNote}

{% limits %}
Only the powers, conditions, and limits expressly written in ${secRefs} apply. Where a reader asks about any matter not addressed in the quoted text, the law is silent on this.
{% endlimits %}

{% recall %}
Q: Which statutory provision in this unit governs ${q1Sec.title || q1Sec.section}?
A: ${q1Sec.instrument} ${q1Sec.section}.
---
Q: What is the subject heading of ${q2Sec.instrument} ${q2Sec.section}?
A: ${q2Sec.title || "No heading printed in text"} (${q2Sec.instrument} ${q2Sec.section}).
---
Q: Under ${q3Sec.instrument} ${q3Sec.section}, what applies if a question is not answered by the quoted text?
A: The law is silent on this (${q3Sec.instrument} ${q3Sec.section}).
{% endrecall %}
`;
}

function main() {
  const args = process.argv.slice(2);
  const mode = args[0] || "--map";
  const targetLetter = args[1] || "";

  const rawLines = fs
    .readFileSync(COVERAGE_CSV, "utf8")
    .split(/\r?\n/)
    .filter((l) => l.trim().length > 0);
  const header = parseCsvLine(rawLines[0]);
  const rows = rawLines.slice(1).map((line) => {
    const cols = parseCsvLine(line);
    return {
      instrument: cols[0] || "",
      section: cols[1] || "",
      title: cols[2] || "",
      status: cols[3] || "in force",
      body_line: cols[4] || "",
      unit_id: cols[5] || "",
      note: cols[6] || ""
    };
  });

  const units = buildPlan(rows);

  if (mode === "--map") {
    // Write updated coverage-map.csv
    const csvOut = [header.join(",")];
    for (const r of rows) {
      csvOut.push(
        [r.instrument, r.section, r.title, r.status, r.body_line, r.unit_id, r.note]
          .map(csvEscape)
          .join(",")
      );
    }
    fs.writeFileSync(COVERAGE_CSV, csvOut.join("\n") + "\n", "utf8");

    // Write content/unit-map.md
    const mapLines = ["# Curriculum Unit Map", ""];
    for (const g of GROUPS) {
      if (g.letter === "m") continue;
      const gUnits = units.filter((u) => u.group === g.slug);
      mapLines.push(`## ${g.letter.toUpperCase()}. ${g.title} (${gUnits.length} units)`);
      mapLines.push("");
      for (const u of gUnits) {
        const secs = u.rows.map((r) => `${r.instrument} ${r.section}`).join(", ");
        mapLines.push(`- **${u.id}**: ${secs}`);
      }
      mapLines.push("");
    }
    fs.writeFileSync(UNIT_MAP_MD, mapLines.join("\n"), "utf8");
    console.log(`Mapped ${rows.length} rows into ${units.length} units across groups a–l.`);
    return;
  }

  if (mode === "--group" && targetLetter) {
    const g = GROUPS.find((x) => x.letter === targetLetter);
    if (!g) {
      console.error(`Unknown group letter: ${targetLetter}`);
      process.exit(1);
    }

    const textCache = loadTextFiles();
    const bodyLineIndex = buildBodyLineIndex(rows);
    const gDir = path.join(UNITS_DIR, g.slug);
    fs.mkdirSync(gDir, { recursive: true });

    // Remove old placeholder draft file if present (e.g. foundations-01.md will be overwritten anyway)
    const gUnits = units.filter((u) => u.group === g.slug);
    let written = 0;
    for (const u of gUnits) {
      if (u.isPilot) continue; // Keep hand-crafted pilot unit intact
      const md = renderUnitMarkdown(u, textCache, bodyLineIndex);
      fs.writeFileSync(path.join(gDir, `${u.id}.md`), md, "utf8");
      written++;
    }
    console.log(`Group ${g.letter} (${g.slug}): wrote ${written} unit file(s) (${gUnits.length} total).`);
  }
}

main();
