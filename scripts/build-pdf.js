const fs = require("fs");
const path = require("path");
const matter = require("gray-matter");
const QRCode = require("qrcode");
const { PDFDocument } = require("pdf-lib");
const { chromium } = require("playwright");

const ROOT = process.cwd();
const GROUPS_PATH = path.join(ROOT, "src/_data/groups.json");
const UNITS_DIR = path.join(ROOT, "content/units");
const OUTPUT_PATH = path.join(ROOT, "dist/print/aditees-learning-corner.pdf");
const SITE_URL = (process.env.SITE_URL || "https://captain-hawk.github.io/trainee-customs-learning").replace(/\/$/, "");

function escapeHtml(str) {
  return String(str || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function formatDate(val) {
  if (!val) return "Not checked";
  if (val instanceof Date) return val.toISOString().slice(0, 10);
  return String(val).slice(0, 10);
}

function walkMarkdown(dir) {
  const results = [];
  if (!fs.existsSync(dir)) return results;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...walkMarkdown(full));
    } else if (entry.isFile() && entry.name.endsWith(".md")) {
      results.push(full);
    }
  }
  return results;
}

function extractBlock(body, name) {
  const re = new RegExp(`\\{%\\s*${name}(?:\\s+([^%]*))?%\\}([\\s\\S]*?)\\{%\\s*end${name}\\s*%\\}`, "i");
  const m = body.match(re);
  if (!m) return { args: "", content: "" };
  return { args: (m[1] || "").trim(), content: (m[2] || "").trim() };
}

function parseRecall(content) {
  return String(content || "")
    .split(/\n\s*---\s*\n/)
    .map((raw) => raw.trim())
    .filter(Boolean)
    .map((item) => {
      const qMatch = item.match(/Q:\s*([\s\S]*?)(?=\nA:|$)/i);
      const aMatch = item.match(/A:\s*([\s\S]*)$/i);
      return {
        q: qMatch ? qMatch[1].trim() : item,
        a: aMatch ? aMatch[1].trim() : ""
      };
    });
}

function parseLawArgs(argStr) {
  const matches = [...String(argStr || "").matchAll(/"([^"]*)"/g)].map((m) => m[1]);
  return {
    act: matches[0] || "",
    section: matches[1] || "",
    sourceFile: matches[2] || ""
  };
}

function paragraphs(text) {
  return String(text || "")
    .trim()
    .split(/\n\s*\n/)
    .map((p) => `<p>${escapeHtml(p.trim()).replace(/\n/g, "<br>")}</p>`)
    .join("\n");
}

const PUBLIC_SANS_WOFF2 = path.join(
  ROOT,
  "node_modules/@fontsource-variable/public-sans/files/public-sans-latin-wght-normal.woff2"
);
const SOURCE_SERIF_WOFF2 = path.join(
  ROOT,
  "node_modules/@fontsource-variable/source-serif-4/files/source-serif-4-latin-wght-normal.woff2"
);

function fontFaceCss() {
  const psB64 = fs.existsSync(PUBLIC_SANS_WOFF2)
    ? fs.readFileSync(PUBLIC_SANS_WOFF2).toString("base64")
    : "";
  const ssB64 = fs.existsSync(SOURCE_SERIF_WOFF2)
    ? fs.readFileSync(SOURCE_SERIF_WOFF2).toString("base64")
    : "";
  return `
  ${psB64 ? `@font-face { font-family: "Public Sans Variable"; font-weight: 100 900; src: url("data:font/woff2;base64,${psB64}") format("woff2"); }` : ""}
  ${ssB64 ? `@font-face { font-family: "Source Serif 4 Variable"; font-weight: 200 900; src: url("data:font/woff2;base64,${ssB64}") format("woff2"); }` : ""}
  `;
}

const CHAPTER_COLOURS = {
  a: { bg: "#1d70b8", fg: "#ffffff", tint: "#e8f1f8" },
  b: { bg: "#28a197", fg: "#0b0c0c", tint: "#e9f6f5" },
  c: { bg: "#00703c", fg: "#ffffff", tint: "#e6f1ec" },
  d: { bg: "#4c2c92", fg: "#ffffff", tint: "#edeaf4" },
  e: { bg: "#f47738", fg: "#0b0c0c", tint: "#fef1eb" },
  f: { bg: "#5694ca", fg: "#0b0c0c", tint: "#eef4fa" },
  g: { bg: "#d53880", fg: "#0b0c0c", tint: "#fbebf2" },
  h: { bg: "#ffdd00", fg: "#0b0c0c", tint: "#fffce6" },
  i: { bg: "#912b88", fg: "#ffffff", tint: "#f4eaf3" },
  j: { bg: "#d4351c", fg: "#ffffff", tint: "#fbebe8" },
  k: { bg: "#003078", fg: "#ffffff", tint: "#e6eaf2" },
  l: { bg: "#0b0c0c", fg: "#ffffff", tint: "#e7e7e7" }
};

const PRINT_STYLES = `
  ${fontFaceCss()}
  body {
    font-family: "Public Sans Variable", "Public Sans", Arial, sans-serif;
    color: #0b0c0c;
    font-size: 11pt;
    line-height: 1.45;
    margin: 0;
  }
  h1 { font-size: 20pt; font-weight: 800; margin: 0 0 8px 0; }
  h2 { font-size: 13pt; font-weight: 650; margin: 18px 0 6px 0; border-bottom: 1px solid #b1b4b6; padding-bottom: 3px; }
  h3 { font-size: 11.5pt; font-weight: 600; margin: 12px 0 4px 0; }
  p { margin: 0 0 8px 0; font-weight: 400; }
  .unit-header { display: flex; justify-content: space-between; align-items: flex-start; gap: 16px; border-bottom: 4px solid #1d70b8; padding-bottom: 10px; margin-bottom: 14px; }
  .chapter-tag { display: inline-block; padding: 3px 8px; font-size: 9pt; font-weight: 700; text-transform: uppercase; letter-spacing: 0.04em; margin-bottom: 6px; }
  .qr-box { text-align: center; font-size: 8pt; color: #505a5f; flex-shrink: 0; }
  .qr-box svg { width: 84px; height: 84px; display: block; margin: 0 auto 4px auto; }
  .meta { font-size: 9.5pt; color: #505a5f; }
  .warning { border: 3px solid #ffdd00; background: #fffce6; padding: 10px 12px; margin-bottom: 12px; font-weight: 700; }
  .floor-panel { background: #f3f2f1; padding: 10px 12px; margin: 8px 0; }
  .street-rule { background: #e8f1f8; border-left: 5px solid #1d70b8; padding: 10px 12px; font-weight: 600; }
  .inset { border-left: 6px solid #b1b4b6; padding: 8px 12px; margin: 8px 0; }
  .law-text { white-space: pre-wrap; font-family: "Source Serif 4 Variable", Georgia, serif; font-weight: 400; line-height: 1.6; }
  .limits-panel { padding: 10px 12px; margin: 8px 0; }
  .flowchart-box { border: 1px solid #b1b4b6; padding: 10px; background: #f8f8f8; font-family: monospace; font-size: 9pt; white-space: pre-wrap; }
  .go-deeper-box { border: 2px solid #0b0c0c; padding: 10px 14px; margin: 14px 0; }
  .go-deeper-box h2 { margin-top: 0; border-bottom: 1px solid #0b0c0c; }
  .reading-item { margin-top: 10px; padding-top: 8px; border-top: 1px solid #b1b4b6; }
  .reading-item:first-of-type { margin-top: 6px; padding-top: 0; border-top: none; }
  .page-break { page-break-before: always; break-before: page; }
  .recall-q { margin-bottom: 8px; }
`;

async function main() {
  const groups = JSON.parse(fs.readFileSync(GROUPS_PATH, "utf8"));
  const files = walkMarkdown(UNITS_DIR);
  const units = files.map((file) => {
    const raw = fs.readFileSync(file, "utf8");
    const parsed = matter(raw);
    return {
      file,
      data: parsed.data,
      body: parsed.content
    };
  });

  fs.mkdirSync(path.dirname(OUTPUT_PATH), { recursive: true });

  const browser = await chromium.launch();
  const page = await browser.newPage();
  const mergedPdf = await PDFDocument.create();

  async function appendHtml(html, footerText) {
    await page.setContent(html, { waitUntil: "load" });
    const pdfBuf = await page.pdf({
      format: "A4",
      printBackground: true,
      displayHeaderFooter: true,
      margin: { top: "16mm", bottom: "18mm", left: "16mm", right: "16mm" },
      headerTemplate: "<div></div>",
      footerTemplate: `<div style="width:100%;font-family:Arial,sans-serif;font-size:8pt;color:#505a5f;padding:0 16mm;display:flex;justify-content:space-between;">
        <span>${escapeHtml(footerText)}</span>
        <span>Page <span class="pageNumber"></span></span>
      </div>`
    });
    const doc = await PDFDocument.load(pdfBuf);
    const copied = await mergedPdf.copyPages(doc, doc.getPageIndices());
    copied.forEach((p) => mergedPdf.addPage(p));
  }

  // Cover page
  const tocItems = groups
    .map((g) => `<li><strong>${g.letter.toUpperCase()}. ${escapeHtml(g.title)}</strong> &mdash; ${escapeHtml(g.description)}</li>`)
    .join("");
  await appendHtml(
    `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><style>${PRINT_STYLES}</style></head><body>
      <h1>Aditee's Learning Corner</h1>
      <p class="meta">Customs curriculum for trainee customs officers &middot; Printable edition</p>
      <p>Online edition: ${escapeHtml(SITE_URL)}</p>
      <h2>Curriculum sections</h2>
      <ol style="list-style:none;padding-left:0;">${tocItems}</ol>
    </body></html>`,
    "Aditee's Learning Corner — Printable Edition"
  );

  for (const group of groups) {
    const groupUnits = units
      .filter((u) => u.data.group === group.slug)
      .sort((a, b) => String(a.data.id || "").localeCompare(String(b.data.id || "")));

    if (!groupUnits.length) continue;

    const groupAnswerKey = [];

    for (const unit of groupUnits) {
      const d = unit.data;
      const unitId = d.id || "unknown";
      const sectionsText = Array.isArray(d.sections) ? d.sections.join(", ") : "";
      const lawChecked = formatDate(d.law_checked);
      const onlineUrl = `${SITE_URL}/units/${unitId}/`;
      const qrSvg = await QRCode.toString(onlineUrl, { type: "svg", margin: 1, width: 96 });

      const floorRaw = extractBlock(unit.body, "floorCase").content;
      const floorParts = floorRaw.split(/\n\s*---answer---\s*\n/i);
      const floorScenario = (floorParts[0] || "").trim();
      const floorAnswer = (floorParts[1] || "[PLACEHOLDER: Suggested response]").trim();

      const streetRule = extractBlock(unit.body, "streetRule").content;
      const whyText = extractBlock(unit.body, "why").content;
      const stdBlock = extractBlock(unit.body, "standard");
      const stdSource = (stdBlock.args.match(/"([^"]*)"/) || [])[1] || "";
      const lawBlock = extractBlock(unit.body, "law");
      const lawMeta = parseLawArgs(lawBlock.args);
      const flowchartText = extractBlock(unit.body, "flowchart").content;
      const limitsText = extractBlock(unit.body, "limits").content;
      const goDeeperBlock = extractBlock(unit.body, "goDeeper");
      const goDeeperQuestion = (goDeeperBlock.args.match(/"([^"]*)"/) || [])[1] || "";
      let goDeeperHtml = "";
      if (goDeeperBlock.content) {
        const readings = [];
        const rRe = /\{%\s*reading(?:\s+([^%]*))?%\}([\s\S]*?)\{%\s*endreading\s*%\}/gi;
        let rm;
        while ((rm = rRe.exec(goDeeperBlock.content)) !== null) {
          const rArgs = [...String(rm[1] || "").matchAll(/"([^"]*)"/g)].map((m) => m[1]);
          const rLabel = rArgs[0] || "";
          const rTitle = rArgs[1] || "";
          const rUrl = rArgs[2] || "";
          const fullSrc = [rTitle, rUrl].filter(Boolean).join(" — ");
          readings.push(`<div class="reading-item">
            ${rLabel ? `<h3>${escapeHtml(rLabel)}</h3>` : ""}
            ${paragraphs(rm[2])}
            ${fullSrc ? `<p class="meta"><strong>Source:</strong> ${escapeHtml(fullSrc)}</p>` : ""}
          </div>`);
        }
        goDeeperHtml = `<div class="go-deeper-box">
          <h2>Go deeper: not settled</h2>
          ${goDeeperQuestion ? `<p><strong>${escapeHtml(goDeeperQuestion)}</strong></p>` : ""}
          ${readings.join("")}
        </div>`;
      }
      const recallItems = parseRecall(extractBlock(unit.body, "recall").content);

      groupAnswerKey.push({
        unitId,
        title: d.title || unitId,
        items: recallItems
      });

      const warningHtml =
        d.status === "under-review"
          ? `<div class="warning">The law in this unit has changed and is under review.</div>`
          : "";

      const recallQuestionsHtml = recallItems
        .map((item, idx) => `<p class="recall-q"><strong>Question ${idx + 1}:</strong> ${escapeHtml(item.q)}</p>`)
        .join("");

      const chCol = CHAPTER_COLOURS[group.letter] || { bg: "#1d70b8", fg: "#ffffff", tint: "#e8f1f8" };
      const unitHtml = `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><style>${PRINT_STYLES}</style></head><body>
        ${warningHtml}
        <div class="unit-header" style="border-bottom-color:${chCol.bg};">
          <div>
            <div class="chapter-tag" style="background:${chCol.bg};color:${chCol.fg};">${escapeHtml(group.title)}</div>
            <p class="meta">Section ${group.letter.toUpperCase()} &middot; Unit ${escapeHtml(unitId)}</p>
            <h1 style="border-left:5px solid ${chCol.bg};padding-left:10px;">${escapeHtml(d.title || unitId)}</h1>
            <p class="meta">Sections: ${escapeHtml(sectionsText)} &middot; Law checked against MRA copy dated 1 October 2026</p>
          </div>
          <div class="qr-box">
            ${qrSvg}
            <div>Online unit</div>
          </div>
        </div>

        <h2>1. Floor case</h2>
        <div class="floor-panel">
          ${paragraphs(floorScenario)}
          <p><strong>What would you do?</strong></p>
        </div>

        <div class="page-break">
          <h2>1. Floor case &mdash; Suggested response</h2>
          ${paragraphs(floorAnswer)}
        </div>

        <h2>2. Street rule</h2>
        <div class="street-rule">${paragraphs(streetRule)}</div>

        <h2>3. Why this law exists</h2>
        ${paragraphs(whyText)}

        <h2>4. International standard</h2>
        ${paragraphs(stdBlock.content)}
        ${stdSource ? `<p class="meta"><strong>Source:</strong> ${escapeHtml(stdSource)}</p>` : ""}

        <h2>5. Exact legal text</h2>
        <div class="inset">
          <p class="meta"><strong>${escapeHtml(lawMeta.act)} &mdash; ${escapeHtml(lawMeta.section)}</strong> &middot; Law checked against MRA copy dated 1 October 2026</p>
          <div class="law-text">${escapeHtml(
            String(lawBlock.content || "")
              .split(/\r?\n/)
              .filter((line) => !/^\s*\d+(?:\s+\d+)*\s*$/.test(line))
              .join("\n")
              .replace(/ ,/g, ",")
              .trim()
          )}</div>
        </div>

        <h2>6. Procedure flowchart</h2>
        <div class="flowchart-box">${escapeHtml(flowchartText)}</div>

        <h2>7. Officer powers and limits</h2>
        <div class="limits-panel" style="background:${chCol.tint};border-left:5px solid ${chCol.bg};">
          ${paragraphs(limitsText)}
        </div>

        ${goDeeperHtml}

        <h2>8. Quick recall</h2>
        <p class="meta">Answers appear in the Answer Key at the end of this section.</p>
        ${recallQuestionsHtml}
      </body></html>`;

      const footerText = `Unit: ${unitId} | Sections: ${sectionsText || "None"} | Law checked: ${lawChecked}`;
      await appendHtml(unitHtml, footerText);
    }

    // Group recall answer key
    const keyHtml = groupAnswerKey
      .map((entry) => {
        const answers = entry.items
          .map((item, idx) => `<p><strong>Q${idx + 1}:</strong> ${escapeHtml(item.a)}</p>`)
          .join("");
        return `<h3>${escapeHtml(entry.title)} (${escapeHtml(entry.unitId)})</h3>${answers}`;
      })
      .join("");

    await appendHtml(
      `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><style>${PRINT_STYLES}</style></head><body>
        <h1>Recall Answer Key &mdash; Section ${group.letter.toUpperCase()}: ${escapeHtml(group.title)}</h1>
        ${keyHtml}
      </body></html>`,
      `Answer Key — Section ${group.letter.toUpperCase()}: ${group.title}`
    );
  }

  await browser.close();
  const finalBytes = await mergedPdf.save();
  fs.writeFileSync(OUTPUT_PATH, finalBytes);
  console.log(`Built PDF: ${OUTPUT_PATH} (${mergedPdf.getPageCount()} pages)`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
