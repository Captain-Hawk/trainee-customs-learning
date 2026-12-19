const fs = require("fs");
const path = require("path");
const matter = require("gray-matter");

const ROOT = process.cwd();
const UNITS_DIR = path.join(ROOT, "content/units");
const DIST_UNITS_DIR = fs.existsSync(path.join(ROOT, "dist/units"))
  ? path.join(ROOT, "dist/units")
  : path.join(ROOT, "_site/units");

function walkMarkdown(dir) {
  const out = [];
  if (!fs.existsSync(dir)) return out;
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, e.name);
    if (e.isDirectory()) out.push(...walkMarkdown(full));
    else if (e.isFile() && e.name.endsWith(".md")) out.push(full);
  }
  return out;
}

function decodeHtml(str) {
  return String(str || "")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'");
}

function isDefinitionSection(act, section, cleanedLines) {
  const a = String(act || "").trim();
  const s = String(section || "").trim();
  if (
    (a === "Customs Act" && s === "s.2") ||
    (a === "Customs Regulations" && s === "reg.2") ||
    (a === "Excise Act" && s === "s.2") ||
    (a === "Excise Regulations" && s === "reg.2")
  ) {
    return true;
  }
  let hits = 0;
  for (const l of cleanedLines) {
    if (/^[“"'‘][^”"'’]+[”"'’]\s*(?:means|includes|has the same meaning)\b/i.test(l)) hits++;
  }
  return hits >= 2;
}

function classifyMarker(marker, lastLevel2) {
  const inner = marker.slice(1, -1);
  if (/^\d+[A-Z]*$/i.test(inner)) return 1;
  if (/^[A-Z]{1,2}$/.test(inner)) return 4;
  if (/^[ivxlcdm]+$/.test(inner)) {
    if (inner === "i" && lastLevel2 === "h") return 2;
    if (inner === "v" && lastLevel2 === "u") return 2;
    if (inner === "x" && lastLevel2 === "w") return 2;
    return 3;
  }
  if (/^[a-z]+$/.test(inner)) return 2;
  return 1;
}

function analyzeLawBlock(rawContent, act, section) {
  const cleanedLines = String(rawContent || "")
    .split(/\r?\n/)
    .filter((line) => !/^\s*\d+(?:\s+\d+)*\s*$/.test(line))
    .map((line) => line.replace(/ ,/g, ",").trim())
    .filter((line) => line.length > 0);

  if (cleanedLines.length === 0 || isDefinitionSection(act, section, cleanedLines)) {
    return { isLong: false, subs: [] };
  }

  let idx = 0;
  const titleLines = [];
  while (idx < cleanedLines.length && !/^\([0-9a-zA-Z]+\)/.test(cleanedLines[idx])) {
    titleLines.push(cleanedLines[idx]);
    idx++;
    if (titleLines.length === 1 && idx < cleanedLines.length && !/^\([0-9a-zA-Z]+\)/.test(cleanedLines[idx])) {
      break;
    }
  }
  const bodyLines = cleanedLines.slice(idx);
  const expanded = [];
  for (const l of bodyLines) {
    for (const p of l.split(/(?<=\])\s+(?=\([0-9a-zA-Z]+\)\s)/)) expanded.push(p.trim());
  }

  const blocks = [];
  let lastLevel2 = "";
  let currentLevel = 0;
  for (const line of expanded) {
    const m = line.match(/^(\([0-9a-zA-Z]+\))\s+(.*)$/);
    if (m) {
      const marker = m[1];
      const text = m[2];
      const level = classifyMarker(marker, lastLevel2);
      if (level === 2) lastLevel2 = marker.slice(1, -1);
      currentLevel = level;
      blocks.push({ marker, text, level });
    } else if (blocks.length > 0) {
      if (/^provided that\b/i.test(line)) {
        blocks.push({ marker: "", text: line, level: Math.max(0, currentLevel - 1) });
      } else {
        blocks[blocks.length - 1].text += (blocks[blocks.length - 1].text ? " " : "") + line;
      }
    } else {
      blocks.push({ marker: "", text: line, level: 0 });
    }
  }

  const level1Blocks = blocks.filter((b) => b.level === 1 && b.marker);
  const totalWords = cleanedLines.join(" ").split(/\s+/).filter(Boolean).length;
  const isLong = level1Blocks.length >= 3 && totalWords > 250;
  const subs = level1Blocks.map((b) => {
    const cleanText = b.text.replace(/ ,/g, ",").trim();
    const words = cleanText.split(/\s+/).filter(Boolean);
    const preview = words.length > 12 ? words.slice(0, 12).join(" ") + "…" : words.join(" ");
    return { marker: b.marker, preview };
  });
  return { isLong, subs };
}

function main() {
  if (!fs.existsSync(DIST_UNITS_DIR)) {
    console.error("FAIL [verify-law-toggle] Built units directory not found.");
    process.exit(1);
  }

  let unitsChecked = 0;
  let lawBlocksFolded = 0;
  let longSectionsSplit = 0;
  let failures = 0;
  const fail = (msg) => {
    console.error(`FAIL [verify-law-toggle] ${msg}`);
    failures++;
  };

  for (const file of walkMarkdown(UNITS_DIR)) {
    const parsed = matter(fs.readFileSync(file, "utf8"));
    const d = parsed.data || {};
    if (d.status === "draft" || d.group === "international-conventions") continue;
    const unitId = d.id || path.basename(file, ".md");
    const htmlPath = path.join(DIST_UNITS_DIR, unitId, "index.html");
    if (!fs.existsSync(htmlPath)) {
      fail(`${unitId}: missing built HTML at ${htmlPath}`);
      continue;
    }
    unitsChecked++;

    const srcLawRe = /\{%\s*law\s+([^%]*?)%\}([\s\S]*?)\{%\s*endlaw\s*%\}/gi;
    const srcLaws = [];
    let sm;
    while ((sm = srcLawRe.exec(parsed.content)) !== null) {
      const args = [...sm[1].matchAll(/"([^"]*)"/g)].map((x) => x[1]);
      srcLaws.push({ act: args[0] || "", section: args[1] || "", raw: sm[2] });
    }

    const html = fs.readFileSync(htmlPath, "utf8");
    const detailsMatches = [...html.matchAll(/<details\b([^>]*)class="[^"]*\balc-law-details\b[^"]*"([^>]*)>([\s\S]*?)<\/details>\s*<\/section>/gi)];
    // Also count all opening tags with alc-law-details
    const openTags = [...html.matchAll(/<details\b[^>]*\balc-law-details\b[^>]*>/gi)];

    if (openTags.length !== srcLaws.length) {
      fail(`${unitId}: source has ${srcLaws.length} law block(s), built HTML has ${openTags.length} details.alc-law-details`);
      continue;
    }

    // Count all non-official alc-law-box divs
    const lawBoxTags = [...html.matchAll(/<div class="alc-law-box"[^>]*>/gi)];
    if (lawBoxTags.length !== srcLaws.length) {
      fail(`${unitId}: expected ${srcLaws.length} alc-law-box div(s), found ${lawBoxTags.length}`);
    }

    // Extract each section.alc-block--law (non-official)
    const lawSections = [...html.matchAll(/<section class="alc-block alc-block--law"[^>]*>([\s\S]*?)<\/section>/gi)];
    if (lawSections.length !== srcLaws.length) {
      fail(`${unitId}: expected ${srcLaws.length} law section(s), found ${lawSections.length}`);
      continue;
    }

    for (let i = 0; i < srcLaws.length; i++) {
      const secHtml = lawSections[i][1];
      const detOpen = secHtml.match(/<details\b([^>]*)>/i);
      if (!detOpen || !/\balc-law-details\b/.test(detOpen[1])) {
        fail(`${unitId} (${srcLaws[i].section}): missing details.alc-law-details wrapper`);
        continue;
      }
      if (/\bopen\b/i.test(detOpen[1])) {
        fail(`${unitId} (${srcLaws[i].section}): details.alc-law-details must not have "open" attribute`);
      }
      const sumMatch = secHtml.match(/<summary class="govuk-details__summary">\s*<span class="govuk-details__summary-text">([\s\S]*?)<\/span>\s*<\/summary>/i);
      const sumText = sumMatch ? decodeHtml(sumMatch[1]).trim() : "";
      if (!/^Read the law as it is(: .*)?$/.test(sumText)) {
        fail(`${unitId} (${srcLaws[i].section}): summary text is "${sumText}", expected "Read the law as it is"`);
      }
      if (!/<details\b[^>]*alc-law-details[^>]*>[\s\S]*?<div class="alc-law-box"/i.test(secHtml)) {
        fail(`${unitId} (${srcLaws[i].section}): alc-law-box is not inside details.alc-law-details`);
      }
      lawBlocksFolded++;

      const analysis = analyzeLawBlock(srcLaws[i].raw, srcLaws[i].act, srcLaws[i].section);
      const subMatches = [...secHtml.matchAll(/<details class="alc-law-sub"([^>]*)>\s*<summary class="alc-law-sub__summary"><span class="alc-law-sub__marker">([^<]*)<\/span>\s*<span class="alc-law-sub__preview" aria-hidden="true">([\s\S]*?)<\/span>/gi)];

      if (analysis.isLong) {
        longSectionsSplit++;
        if (subMatches.length !== analysis.subs.length) {
          fail(`${unitId} (${srcLaws[i].section}): expected ${analysis.subs.length} .alc-law-sub, found ${subMatches.length}`);
        } else {
          for (let j = 0; j < analysis.subs.length; j++) {
            if (/\bopen\b/i.test(subMatches[j][1])) {
              fail(`${unitId} (${srcLaws[i].section}) ${analysis.subs[j].marker}: .alc-law-sub must not have "open" attribute`);
            }
            const gotPreview = decodeHtml(subMatches[j][3]).trim();
            if (gotPreview !== analysis.subs[j].preview) {
              fail(`${unitId} (${srcLaws[i].section}) ${analysis.subs[j].marker}: preview mismatch ("${gotPreview}" vs "${analysis.subs[j].preview}")`);
            }
          }
        }
      } else if (subMatches.length > 0) {
        fail(`${unitId} (${srcLaws[i].section}): short section should have 0 .alc-law-sub, found ${subMatches.length}`);
      }
    }
  }

  if (failures > 0) {
    console.error(`verify-law-toggle failed with ${failures} error(s).`);
    process.exit(1);
  }

  console.log(
    `verify-law-toggle passed (${unitsChecked} units checked, ${lawBlocksFolded} law blocks folded, ${longSectionsSplit} long sections split).`
  );
}

main();
