const { EleventyHtmlBasePlugin } = require("@11ty/eleventy");

function escapeHtml(str) {
  return String(str || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function formatDate(val) {
  if (!val) return "Not checked";
  if (val instanceof Date) {
    return val.toISOString().slice(0, 10);
  }
  return String(val).slice(0, 10);
}

function paragraphs(text) {
  return String(text || "")
    .trim()
    .split(/\n\s*\n/)
    .map((p) => `<p class="govuk-body">${p.trim().replace(/\n/g, "<br>")}</p>`)
    .join("\n");
}

module.exports = function (eleventyConfig) {
  const pathPrefix = process.env.ELEVENTY_PATH_PREFIX || "/";

  eleventyConfig.addPlugin(EleventyHtmlBasePlugin);

  eleventyConfig.addPassthroughCopy({ "src/assets": "assets" });
  eleventyConfig.addPassthroughCopy({
    "node_modules/govuk-frontend/dist/govuk/govuk-frontend.min.js": "assets/govuk-frontend.min.js"
  });
  eleventyConfig.addPassthroughCopy({
    "node_modules/@fontsource-variable/public-sans/files/public-sans-latin-wght-normal.woff2": "assets/fonts/public-sans-latin-wght-normal.woff2",
    "node_modules/@fontsource-variable/public-sans/files/public-sans-latin-wght-italic.woff2": "assets/fonts/public-sans-latin-wght-italic.woff2",
    "node_modules/@fontsource-variable/source-serif-4/files/source-serif-4-latin-wght-normal.woff2": "assets/fonts/source-serif-4-latin-wght-normal.woff2",
    "node_modules/@fontsource-variable/source-serif-4/files/source-serif-4-latin-wght-italic.woff2": "assets/fonts/source-serif-4-latin-wght-italic.woff2"
  });

  eleventyConfig.addFilter("formatDate", formatDate);

  eleventyConfig.addFilter("unitsByGroup", function (units, groupSlug) {
    return (units || [])
      .filter((u) => u.data && u.data.group === groupSlug)
      .sort((a, b) => String(a.data.id || "").localeCompare(String(b.data.id || "")));
  });

  eleventyConfig.addFilter("findGroup", function (groups, slug) {
    return (groups || []).find((g) => g.slug === slug) || null;
  });

  // 1. floorCase
  eleventyConfig.addPairedShortcode("floorCase", function (content) {
    const parts = String(content || "").split(/\n\s*---answer---\s*\n/i);
    const scenario = (parts[0] || "").trim();
    const answer = (parts[1] || "[PLACEHOLDER: Model answer]").trim();
    const unitId = (this.ctx && this.ctx.id) || "unit";
    const panelId = `floor-answer-${unitId}`;

    return `
<section class="alc-block alc-block--floor-case" aria-labelledby="heading-floor-case">
  <h2 id="heading-floor-case" class="govuk-heading-m alc-block__heading">1. Floor case</h2>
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
<section class="alc-block alc-block--street-rule" aria-labelledby="heading-street-rule">
  <h2 id="heading-street-rule" class="govuk-heading-m alc-block__heading">2. Street rule</h2>
  <div class="alc-street-rule">
    ${paragraphs(content)}
  </div>
</section>`;
  });

  // 3. why
  eleventyConfig.addPairedShortcode("why", function (content) {
    return `
<section class="alc-block alc-block--why" aria-labelledby="heading-why">
  <h2 id="heading-why" class="govuk-heading-m alc-block__heading">3. Why this law exists</h2>
  ${paragraphs(content)}
</section>`;
  });

  // 4. standard
  eleventyConfig.addPairedShortcode("standard", function (content, source) {
    const sourceHtml = source
      ? `<p class="govuk-body-s"><strong>Source:</strong> ${escapeHtml(source)}</p>`
      : "";
    return `
<section class="alc-block alc-block--standard" aria-labelledby="heading-standard">
  <h2 id="heading-standard" class="govuk-heading-m alc-block__heading">4. International standard</h2>
  ${paragraphs(content)}
  ${sourceHtml}
</section>`;
  });

  // 5. law
  eleventyConfig.addPairedShortcode("law", function (content, act, section, sourceFile) {
    const cleaned = String(content || "")
      .split(/\r?\n/)
      .filter((line) => !/^\s*\d+(?:\s+\d+)*\s*$/.test(line))
      .join("\n")
      .replace(/ ,/g, ",")
      .trim();
    return `
<section class="alc-block alc-block--law" aria-labelledby="heading-law">
  <h2 id="heading-law" class="govuk-heading-m alc-block__heading">5. Exact legal text</h2>
  <div class="govuk-inset-text" data-act="${escapeHtml(act)}" data-section="${escapeHtml(section)}" data-source-file="${escapeHtml(sourceFile)}">
    <p class="alc-law-meta">
      ${escapeHtml(act)} &mdash; ${escapeHtml(section)} &middot; Law checked against MRA copy dated 1 October 2026
    </p>
    <div class="govuk-body alc-law-text">${escapeHtml(cleaned)}</div>
  </div>
</section>`;
  });

  // 6. flowchart
  eleventyConfig.addPairedShortcode("flowchart", function (content) {
    const diagram = String(content || "").trim();
    return `
<section class="alc-block alc-block--flowchart" aria-labelledby="heading-flowchart">
  <h2 id="heading-flowchart" class="govuk-heading-m alc-block__heading">6. Procedure flowchart</h2>
  <div class="alc-flowchart">
    <pre class="mermaid">${escapeHtml(diagram)}</pre>
  </div>
</section>`;
  });

  // 7. limits
  eleventyConfig.addPairedShortcode("limits", function (content) {
    return `
<section class="alc-block alc-block--limits" aria-labelledby="heading-limits">
  <h2 id="heading-limits" class="govuk-heading-m alc-block__heading">7. Officer powers and limits</h2>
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
<section class="alc-block alc-block--recall" aria-labelledby="heading-recall">
  <h2 id="heading-recall" class="govuk-heading-m alc-block__heading">8. Quick recall</h2>
  <p class="govuk-body alc-no-print">Test your understanding. Tap "Show answer" to check each response.</p>
  ${rendered}
</section>`;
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
