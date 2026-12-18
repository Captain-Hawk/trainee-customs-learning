const fs = require("fs");
const path = require("path");
const { EleventyHtmlBasePlugin } = require("@11ty/eleventy");

function escapeHtml(str) {
  return String(str || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function slugifyId(str) {
  return String(str || "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

function formatDate(val) {
  if (!val) return "Not checked";
  if (val instanceof Date) return val.toISOString().slice(0, 10);
  return String(val).slice(0, 10);
}

function paragraphs(text) {
  return String(text || "")
    .trim()
    .split(/\n\s*\n/)
    .map((p) => `<p class="govuk-body">${p.trim().replace(/\n/g, "<br>")}</p>`)
    .join("\n");
}

function loadSectionToUnitMap() {
  const csvPath = path.join(process.cwd(), "content/coverage-map.csv");
  const map = new Map();
  if (!fs.existsSync(csvPath)) return map;
  const lines = fs.readFileSync(csvPath, "utf8").split(/\r?\n/).filter(Boolean).slice(1);
  for (const line of lines) {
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
    const [inst, sec, , , , unitId] = cols;
    if (sec && unitId && unitId !== "heading") {
      // Store both exact "s.151" and instrument-qualified key
      if (!map.has(sec.toLowerCase())) map.set(sec.toLowerCase(), unitId);
      map.set(`${inst.toLowerCase()}|${sec.toLowerCase()}`, unitId);
    }
  }
  return map;
}

const ROMAN_RE = /^(?:i|ii|iii|iv|v|vi|vii|viii|ix|x|xi|xii|xiii|xiv|xv)$/i;

function classifyMarker(marker, lastLevel2) {
  const inner = marker.slice(1, -1);
  if (/^\d+[A-Z]*$/.test(inner)) return 1;
  if (/^[A-Z]{1,2}$/.test(inner)) return 4;
  if (/^[a-z]{1,4}$/.test(inner)) {
    if (inner === "i" && lastLevel2 === "h") return 2;
    if (ROMAN_RE.test(inner) && (inner.length > 1 || inner === "i" || inner === "v" || inner === "x")) {
      if (inner === "v" && lastLevel2 === "u") return 2;
      if (inner === "x" && lastLevel2 === "w") return 2;
      return 3;
    }
    return 2;
  }
  return 1;
}

function renderStructuredLaw(rawContent) {
  const cleanedLines = String(rawContent || "")
    .split(/\r?\n/)
    .filter((line) => !/^\s*\d+(?:\s+\d+)*\s*$/.test(line))
    .map((line) => line.replace(/ ,/g, ",").trim())
    .filter((line) => line.length > 0);

  if (cleanedLines.length === 0) return "";

  // First line(s) up to the first "(" marker = section title
  const titleLines = [];
  let idx = 0;
  while (idx < cleanedLines.length && !/^\([0-9a-zA-Z]+\)/.test(cleanedLines[idx])) {
    titleLines.push(cleanedLines[idx]);
    idx++;
    // If first line is a heading and next line doesn't start with "(" but is body text (no numbered subsections)
    if (titleLines.length === 1 && idx < cleanedLines.length && !/^\([0-9a-zA-Z]+\)/.test(cleanedLines[idx])) {
      break;
    }
  }

  const titleHtml = titleLines.length
    ? `<p class="alc-law-box__title">${escapeHtml(titleLines.join(" "))}</p>`
    : "";

  const bodyLines = cleanedLines.slice(idx);
  if (bodyLines.length === 0) return titleHtml;

  // Split mid-line right after "]" if followed by a marker
  const expanded = [];
  for (const l of bodyLines) {
    const parts = l.split(/(?<=\])\s+(?=\([0-9a-zA-Z]+\)\s)/);
    for (const p of parts) expanded.push(p.trim());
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
        const parentLevel = Math.max(0, currentLevel - 1);
        blocks.push({ marker: "", text: line, level: parentLevel });
      } else {
        blocks[blocks.length - 1].text += (blocks[blocks.length - 1].text ? " " : "") + line;
      }
    } else {
      blocks.push({ marker: "", text: line, level: 0 });
    }
  }

  const rowsHtml = blocks
    .map((b) => {
      const cleanText = b.text.replace(/ ,/g, ",");
      if (!b.marker) {
        return `<p class="alc-law-row alc-law-row--cont alc-law-level-${b.level}">${escapeHtml(cleanText)}</p>`;
      }
      return `<div class="alc-law-row alc-law-level-${b.level}"><span class="alc-law-row__marker">${escapeHtml(b.marker)}</span><span class="alc-law-row__text">${escapeHtml(cleanText)}</span></div>`;
    })
    .join("\n");

  return `${titleHtml}\n<div class="alc-law-body">${rowsHtml}</div>`;
}

module.exports = function (eleventyConfig) {
  const pathPrefix = process.env.ELEVENTY_PATH_PREFIX || "/";
  const sectionToUnit = loadSectionToUnitMap();

  eleventyConfig.addPlugin(EleventyHtmlBasePlugin);

  eleventyConfig.addPassthroughCopy({ "src/assets": "assets" });
  eleventyConfig.addPassthroughCopy({
    "node_modules/govuk-frontend/dist/govuk/govuk-frontend.min.js": "assets/govuk-frontend.min.js"
  });
  eleventyConfig.addPassthroughCopy({
    "node_modules/@fontsource-variable/public-sans/files/public-sans-latin-wght-normal.woff2": "assets/fonts/public-sans-latin-wght-normal.woff2",
    "node_modules/@fontsource-variable/public-sans/files/public-sans-latin-wght-italic.woff2": "assets/fonts/public-sans-latin-wght-italic.woff2"
  });

  eleventyConfig.addFilter("formatDate", formatDate);
  eleventyConfig.addFilter("slugifyId", slugifyId);

  eleventyConfig.addFilter("unitsByGroup", function (units, groupSlug) {
    return (units || [])
      .filter((u) => u.data && u.data.group === groupSlug)
      .sort((a, b) => String(a.data.id || "").localeCompare(String(b.data.id || "")));
  });

  eleventyConfig.addFilter("findGroup", function (groups, slug) {
    return (groups || []).find((g) => g.slug === slug) || null;
  });

  eleventyConfig.addCollection("orderedUnits", function (collectionApi) {
    const groups = JSON.parse(
      fs.readFileSync(path.join(process.cwd(), "src/_data/groups.json"), "utf8")
    ).filter((g) => g.letter !== "m");
    const allUnits = collectionApi.getFilteredByTag("unit");
    const ordered = [];
    for (const g of groups) {
      const gu = allUnits
        .filter((u) => u.data && u.data.group === g.slug)
        .sort((a, b) => String(a.data.id || "").localeCompare(String(b.data.id || "")));
      ordered.push(...gu);
    }
    return ordered;
  });

  eleventyConfig.addFilter("prevUnit", function (orderedUnits, currentId) {
    const idx = (orderedUnits || []).findIndex((u) => u.data && u.data.id === currentId);
    return idx > 0 ? orderedUnits[idx - 1] : null;
  });

  eleventyConfig.addFilter("nextUnit", function (orderedUnits, currentId) {
    const idx = (orderedUnits || []).findIndex((u) => u.data && u.data.id === currentId);
    return idx >= 0 && idx + 1 < orderedUnits.length ? orderedUnits[idx + 1] : null;
  });

  // 1. floorCase
  eleventyConfig.addPairedShortcode("floorCase", function (content) {
    const parts = String(content || "").split(/\n\s*---answer---\s*\n/i);
    const scenario = (parts[0] || "").trim();
    const answer = (parts[1] || "[PLACEHOLDER: Model answer]").trim();
    const unitId = (this.ctx && this.ctx.id) || "unit";
    const panelId = `floor-answer-${unitId}`;

    return `
<section class="alc-block alc-block--floor-case" id="floor-case" aria-labelledby="heading-floor-case">
  <h2 id="heading-floor-case" class="govuk-heading-m alc-block__heading">Floor case</h2>
  <div class="alc-floor-scenario">
    ${paragraphs(scenario)}
    <p class="govuk-body govuk-!-font-weight-bold">What would you do?</p>
  </div>
  <div class="alc-no-print">
    <button type="button" class="govuk-button govuk-button--secondary" data-reveal-toggle aria-expanded="false" aria-controls="${escapeHtml(panelId)}">
      Show answer
    </button>
    <div id="${escapeHtml(panelId)}" class="alc-reveal-panel" hidden>
      <h3 class="govuk-heading-s">Suggested response</h3>
      ${paragraphs(answer)}
    </div>
  </div>
  <div class="alc-print-only alc-floor-answer-print">
    <h3 class="govuk-heading-s">Floor case — Suggested response</h3>
    ${paragraphs(answer)}
  </div>
</section>`;
  });

  // 2. streetRule
  eleventyConfig.addPairedShortcode("streetRule", function (content) {
    return `
<section class="alc-block alc-block--street-rule" id="street-rule" aria-labelledby="heading-street-rule">
  <h2 id="heading-street-rule" class="govuk-heading-m alc-block__heading">Street rule</h2>
  <div class="alc-street-rule">
    ${paragraphs(content)}
  </div>
</section>`;
  });

  // 3. why
  eleventyConfig.addPairedShortcode("why", function (content) {
    return `
<section class="alc-block alc-block--why" id="why-this-law-exists" aria-labelledby="heading-why">
  <h2 id="heading-why" class="govuk-heading-m alc-block__heading">Why this law exists</h2>
  ${paragraphs(content)}
</section>`;
  });

  // 4. standard
  eleventyConfig.addPairedShortcode("standard", function (content, source) {
    const sourceHtml = source
      ? `<p class="govuk-body-s"><strong>Source:</strong> ${escapeHtml(source)}</p>`
      : "";
    return `
<section class="alc-block alc-block--standard" id="international-standard" aria-labelledby="heading-standard">
  <h2 id="heading-standard" class="govuk-heading-m alc-block__heading">International standard</h2>
  ${paragraphs(content)}
  ${sourceHtml}
</section>`;
  });

  // 5. law
  eleventyConfig.addPairedShortcode("law", function (content, act, section, sourceFile) {
    const secSlug = slugifyId(section);
    const structured = renderStructuredLaw(content);
    return `
<section class="alc-block alc-block--law" id="law-${escapeHtml(secSlug)}" aria-labelledby="heading-law-${escapeHtml(secSlug)}">
  <h2 id="heading-law-${escapeHtml(secSlug)}" class="govuk-heading-m alc-block__heading">Exact legal text: ${escapeHtml(section)}</h2>
  <div class="alc-law-box" data-act="${escapeHtml(act)}" data-section="${escapeHtml(section)}" data-source-file="${escapeHtml(sourceFile)}">
    ${structured}
  </div>
  <p class="alc-law-source">
    ${escapeHtml(act)}, ${escapeHtml(section)}. Checked against the MRA copy dated 1 October 2026.
  </p>
</section>`;
  });

  // 6. flowchart
  eleventyConfig.addPairedShortcode("flowchart", function (content) {
    const diagram = String(content || "").trim();
    return `
<section class="alc-block alc-block--flowchart" id="procedure-flowchart" aria-labelledby="heading-flowchart">
  <h2 id="heading-flowchart" class="govuk-heading-m alc-block__heading">Procedure flowchart</h2>
  <div class="alc-flowchart">
    <pre class="mermaid">${escapeHtml(diagram)}</pre>
  </div>
</section>`;
  });

  // 7. limits
  eleventyConfig.addPairedShortcode("limits", function (content) {
    return `
<section class="alc-block alc-block--limits" id="limits" aria-labelledby="heading-limits">
  <h2 id="heading-limits" class="govuk-heading-m alc-block__heading">Limits</h2>
  ${paragraphs(content)}
</section>`;
  });

  // 7b. goDeeper + reading
  eleventyConfig.addPairedShortcode("goDeeper", function (content, question) {
    const qHtml = question
      ? `<p class="govuk-body govuk-!-font-weight-bold">${escapeHtml(question)}</p>`
      : "";
    return `
<section class="alc-block alc-block--go-deeper" aria-label="Go deeper">
  <details class="govuk-details alc-no-print">
    <summary class="govuk-details__summary">
      <span class="govuk-details__summary-text">Go deeper: this point is not settled</span>
    </summary>
    <div class="govuk-details__text">
      ${qHtml}
      ${content}
    </div>
  </details>
  <div class="alc-print-only alc-go-deeper-print">
    <h2 class="govuk-heading-s">Go deeper: not settled</h2>
    ${qHtml}
    ${content}
  </div>
</section>`;
  });

  eleventyConfig.addPairedShortcode("reading", function (content, label, sourceTitle, sourceUrl) {
    const title = String(sourceTitle || "").trim();
    const url = String(sourceUrl || "").trim();
    const sourceHtml = url
      ? `<p class="govuk-body-s alc-reading__source"><strong>Source:</strong> <a class="govuk-link" href="${escapeHtml(url)}" rel="noopener noreferrer">${escapeHtml(title || url)}</a><span class="alc-print-only"> (${escapeHtml(url)})</span></p>`
      : title
      ? `<p class="govuk-body-s alc-reading__source"><strong>Source:</strong> ${escapeHtml(title)}</p>`
      : "";

    return `
<div class="alc-reading">
  ${label ? `<h3 class="govuk-heading-s govuk-!-margin-bottom-1">${escapeHtml(label)}</h3>` : ""}
  ${paragraphs(content)}
  ${sourceHtml}
</div>`;
  });

  // 8. recall
  eleventyConfig.addPairedShortcode("recall", function (content) {
    const unitId = (this.ctx && this.ctx.id) || "unit";
    const items = String(content || "")
      .trim()
      .split(/\n\s*---\s*\n/)
      .map((raw) => raw.trim())
      .filter(Boolean);

    const rendered = items
      .map((item, idx) => {
        const qMatch = item.match(/Q:\s*([\s\S]*?)(?=\nA:|$)/i);
        const aMatch = item.match(/A:\s*([\s\S]*)$/i);
        const q = qMatch ? qMatch[1].trim() : item;
        const a = aMatch ? aMatch[1].trim() : "[PLACEHOLDER: Answer]";
        const ansId = `recall-${unitId}-${idx + 1}`;

        return `
  <div class="alc-recall-item" data-recall-item="${idx + 1}">
    <p class="govuk-body alc-recall-item__q">Question ${idx + 1}: ${escapeHtml(q)}</p>
    <div class="alc-no-print">
      <button type="button" class="govuk-button govuk-button--secondary" data-reveal-toggle data-recall-unit="${escapeHtml(unitId)}" data-recall-index="${idx + 1}" aria-expanded="false" aria-controls="${escapeHtml(ansId)}">
        Show answer
      </button>
      <div id="${escapeHtml(ansId)}" class="alc-reveal-panel" hidden>
        ${paragraphs(a)}
      </div>
    </div>
  </div>`;
      })
      .join("\n");

    return `
<section class="alc-block alc-block--recall" id="quick-recall" aria-labelledby="heading-recall">
  <h2 id="heading-recall" class="govuk-heading-m alc-block__heading">Quick recall</h2>
  <p class="govuk-body alc-no-print">Test your understanding. Tap "Show answer" to check each response.</p>
  ${rendered}
</section>`;
  });

  // Transform: wrap "What s.X means" in section.alc-meaning, convert Officer can/cannot tags, link "See s.X:" pointers
  eleventyConfig.addTransform("meaningPanels", function (content) {
    if (!this.page.outputPath || !this.page.outputPath.endsWith(".html")) return content;
    if (!this.page.outputPath.includes(`${path.sep}units${path.sep}`)) return content;

    const prefix = pathPrefix.replace(/\/?$/, "/");

    let out = content.replace(
      /(<h3>What\s+((?:s\.|reg\.)[^\s<]+)\s+means<\/h3>[\s\S]*?)(?=<section\s+class="alc-block|<\/div>\s*<nav\s+class="govuk-pagination")/gi,
      (match, block, secName) => {
        const slug = slugifyId(secName);
        let inner = block
          .replace(
            /^<h3>(What\s+[^<]+means)<\/h3>/i,
            `<h3 class="alc-meaning__heading">$1</h3>`
          )
          .replace(
            /<p>Officer can:<\/p>/gi,
            `<p class="alc-meaning__tag-row"><strong class="govuk-tag govuk-tag--green alc-tag-can">&#10003; Officer can</strong></p>`
          )
          .replace(
            /<p>Officer cannot:<\/p>/gi,
            `<p class="alc-meaning__tag-row"><strong class="govuk-tag govuk-tag--red alc-tag-cannot">&#10007; Officer cannot</strong></p>`
          )
          .replace(
            /See\s+((?:s\.|reg\.)[0-9]+[A-Z]{0,2}):/gi,
            (m, ref) => {
              const targetUnit = sectionToUnit.get(ref.toLowerCase());
              if (targetUnit) {
                return `<a class="govuk-link" href="${prefix}units/${targetUnit}/">See ${ref}</a>:`;
              }
              return m;
            }
          );
        return `<section class="alc-meaning" id="meaning-${slug}">\n${inner}\n</section>\n`;
      }
    );

    return out;
  });

  return {
    pathPrefix,
    markdownTemplateEngine: "njk",
    htmlTemplateEngine: "njk",
    dir: {
      input: ".",
      includes: "src/_includes",
      data: "src/_data",
      output: "dist"
    }
  };
};
