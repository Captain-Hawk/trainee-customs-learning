const fs = require("fs");
const path = require("path");
const matter = require("gray-matter");
const QRCode = require("qrcode");
const { PDFDocument } = require("pdf-lib");
const { chromium } = require("playwright");
const { summaryBodyHtml } = require("./lib/summary-pdf.js");
const { methodBodyHtml } = require("./lib/method-pdf.js");
const { quickRefPdfHtml } = require("./lib/quickref-pdf.js");
const { extractFlowcharts, hashDiagram } = require("./lib/flowchart.js");

const ROOT = process.cwd();
const GROUPS_PATH = path.join(ROOT, "src/_data/groups.json");
const CHAPTER_PAGES_JSON = path.join(ROOT, "src/_data/chapterPdfPages.json");
const UNITS_DIR = path.join(ROOT, "content/units");
const FLOWCHART_SVGS = JSON.parse(fs.readFileSync(path.join(ROOT, "src/_data/flowchartSvgs.json"), "utf8"));
const PRINT_DIR = path.join(ROOT, "dist/print");
const OUTPUT_PATH = path.join(PRINT_DIR, "customs-legislation-repository.pdf");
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
    if (entry.isDirectory()) results.push(...walkMarkdown(full));
    else if (entry.isFile() && entry.name.endsWith(".md")) results.push(full);
  }
  return results;
}

function extractBlock(body, name) {
  const re = new RegExp(`\\{%\\s*${name}(?:\\s+([^%]*))?%\\}([\\s\\S]*?)\\{%\\s*end${name}\\s*%\\}`, "i");
  const m = body.match(re);
  if (!m) return { args: "", content: "" };
  return { args: (m[1] || "").trim(), content: (m[2] || "").trim() };
}

function extractAllLawBlocks(body) {
  const re = /\{%\s*law\s+([^%]*?)%\}([\s\S]*?)\{%\s*endlaw\s*%\}/gi;
  const out = [];
  let m;
  while ((m = re.exec(body)) !== null) {
    const args = [...m[1].matchAll(/"([^"]*)"/g)].map((x) => x[1]);
    const cleaned = m[2]
      .split(/\r?\n/)
      .filter((line) => !/^\s*\d+(?:\s+\d+)*\s*$/.test(line))
      .join("\n")
      .replace(/ ,/g, ",")
      .trim();
    out.push({ act: args[0] || "", section: args[1] || "", content: cleaned });
  }
  return out;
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

function fontFaceCss() {
  const psB64 = fs.existsSync(PUBLIC_SANS_WOFF2)
    ? fs.readFileSync(PUBLIC_SANS_WOFF2).toString("base64")
    : "";
  return psB64
    ? `@font-face { font-family: "Public Sans Variable"; font-weight: 100 900; src: url("data:font/woff2;base64,${psB64}") format("woff2"); }`
    : "";
}

const CHAPTER_COLOURS = {
  a: { bg: "#1d70b8", fg: "#ffffff", tint: "#e8f1f8" },
  b: { bg: "#28a197", fg: "#0b0c0c", tint: "#e9f6f5" },
  c: { bg: "#00703c", fg: "#ffffff", tint: "#e6f1ec" },
  d: { bg: "#4c2c92", fg: "#ffffff", tint: "#edeaf4" },
  e: { bg: "#f47738", fg: "#0b0c0c", tint: "#fef1eb" },
  f: { bg: "#5694ca", fg: "#0b0c0c", tint: "#eef4fa" },
  g: { bg: "#d53880", tagBg: "#f7d7e6", fg: "#80224d", tint: "#fbebf2" },
  h: { bg: "#ffdd00", fg: "#0b0c0c", tint: "#fffce6" },
  i: { bg: "#912b88", fg: "#ffffff", tint: "#f4eaf3" },
  j: { bg: "#d4351c", fg: "#ffffff", tint: "#fbebe8" },
  k: { bg: "#003078", fg: "#ffffff", tint: "#e6eaf2" },
  l: { bg: "#0b0c0c", fg: "#ffffff", tint: "#e7e7e7" },
  o: { bg: "#505a5f", fg: "#ffffff", tint: "#eeefef" },
  p: { bg: "#b58840", fg: "#0b0c0c", tint: "#f6efe2" },
  n: { bg: "#00703c", fg: "#ffffff", tint: "#e6f4ee" }
};

const PRINT_STYLES = `
  .flowchart-box { break-inside: avoid; text-align: center; border: 1px solid #ddd6c8; background: #fcfaf5; padding: 8px; margin: 8px 0 12px 0; }
  .flowchart-box svg { max-width: 100%; max-height: 20cm; height: auto; }
  ${fontFaceCss()}
  body {
    font-family: "Public Sans Variable", "Public Sans", Arial, sans-serif;
    color: #0b0c0c;
    font-size: 11pt;
    line-height: 1.5;
    margin: 0;
  }
  h1 { font-size: 20pt; font-weight: 800; margin: 0 0 8px 0; }
  h2 { font-size: 13pt; font-weight: 650; margin: 16px 0 6px 0; border-bottom: 1px solid #ddd6c8; padding-bottom: 3px; }
  h3 { font-size: 11.5pt; font-weight: 600; margin: 12px 0 4px 0; }
  p { margin: 0 0 8px 0; font-weight: 400; }
  .opener-band { padding: 28px 24px; margin-bottom: 18px; }
  .opener-label { font-size: 12pt; font-weight: 600; margin: 0 0 6px 0; }
  .opener-title { font-size: 28pt; font-weight: 800; margin: 0 0 10px 0; line-height: 1.1; }
  .opener-lead { font-size: 14pt; font-weight: 400; margin: 0; }
  .unit-header { display: flex; justify-content: space-between; align-items: flex-start; gap: 16px; border-bottom: 4px solid #1d70b8; padding-bottom: 10px; margin-bottom: 14px; }
  .chapter-tag { display: inline-block; padding: 3px 8px; font-size: 9pt; font-weight: 700; text-transform: uppercase; margin-bottom: 6px; }
  .qr-box { text-align: center; font-size: 8pt; color: #505a5f; flex-shrink: 0; }
  .qr-box svg { width: 76px; height: 76px; display: block; margin: 0 auto 4px auto; }
  .meta { font-size: 9.5pt; color: #505a5f; }
  .design-panel { background: #fcfaf5; border: 1px solid #ddd6c8; border-left: 5px solid #1d70b8; padding: 14px 16px; margin: 14px 0; }
  .floor-panel { background: #fcfaf5; border: 1px solid #ddd6c8; padding: 10px 12px; margin: 8px 0; }
  .street-rule { background: #e8f1f8; border-left: 5px solid #1d70b8; padding: 10px 12px; font-weight: 600; }
  .law-box { padding: 14px 16px; margin: 8px 0; white-space: pre-wrap; line-height: 1.7; }
  .limits-panel { padding: 10px 12px; margin: 8px 0; }
  .page-break { page-break-before: always; break-before: page; }
  .recall-q { margin-bottom: 8px; }
`;

async function renderPdfBuffer(page, html, footerText) {
  await page.setContent(html, { waitUntil: "load" });
  return page.pdf({
    format: "A4",
    printBackground: true,
    displayHeaderFooter: true,
    margin: { top: "20mm", bottom: "20mm", left: "20mm", right: "20mm" },
    headerTemplate: "<div></div>",
    footerTemplate: `<div style="width:100%;font-family:Arial,sans-serif;font-size:8pt;color:#505a5f;padding:0 20mm;display:flex;justify-content:space-between;">
      <span>${escapeHtml(footerText)}</span>
      <span>Page <span class="pageNumber"></span></span>
    </div>`
  });
}

async function appendBuf(targetDoc, buf) {
  const doc = await PDFDocument.load(buf);
  const copied = await targetDoc.copyPages(doc, doc.getPageIndices());
  copied.forEach((p) => targetDoc.addPage(p));
}

async function main() {
  const groups = JSON.parse(fs.readFileSync(GROUPS_PATH, "utf8")).filter((g) => g.letter !== "m");
  const glossaryPath = path.join(ROOT, "content/glossary.json");
  const glossary = fs.existsSync(glossaryPath) ? JSON.parse(fs.readFileSync(glossaryPath, "utf8")) : [];
  const files = walkMarkdown(UNITS_DIR);
  const units = files.map((file) => {
    const parsed = matter(fs.readFileSync(file, "utf8"));
    return { file, data: parsed.data, body: parsed.content };
  });

  fs.mkdirSync(PRINT_DIR, { recursive: true });

  const browser = await chromium.launch();
  const page = await browser.newPage();
  const fullPdf = await PDFDocument.create();
  const chapterPageCounts = {};

  // 1. Full PDF Cover + Design panel
  const tocItems = groups
    .map((g) => `<li><strong>Chapter ${g.chapterNumber}: ${escapeHtml(g.title)}</strong> &mdash; ${escapeHtml(g.description)}</li>`)
    .join("") + "<li><strong>Reference: International conventions</strong> &mdash; look-up list, at the end of this document</li>";
  const coverBuf = await renderPdfBuffer(
    page,
    `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><style>${PRINT_STYLES}</style></head><body>
      <h1>Customs Legislation Repository</h1>
      <p class="meta">Mauritius customs law, explained &middot; Printable edition</p>
      <p>Online edition: ${escapeHtml(SITE_URL)}</p>
      <div class="design-panel">
        <h2>How each unit works</h2>
        <ul>
          <li>Floor case first: you see the law applied to a real situation before you read it (worked examples).</li>
          <li>Three recall questions at the end: recalling an answer fixes it in memory better than rereading (retrieval practice).</li>
          <li>Flowcharts beside the text: words and pictures together are easier to learn (dual coding).</li>
          <li>Short units, one idea per block, a colour per chapter: less to hold in your head at once (cognitive load).</li>
          <li>Officer can and cannot lists show what each section says, with links where another section gives the power.</li>
        </ul>
      </div>
      <h2>Chapters</h2>
      <ol style="list-style:none;padding-left:0;">${tocItems}</ol>
    </body></html>`,
    "Customs Legislation Repository — Printable Edition"
  );
  await appendBuf(fullPdf, coverBuf);

  // 2. Build each chapter PDF and append to full PDF
  for (const group of groups) {
    const groupUnits = units
      .filter((u) => u.data.group === group.slug)
      .sort((a, b) => (Number(a.data.order) || 1e6) - (Number(b.data.order) || 1e6) || String(a.data.id || "").localeCompare(String(b.data.id || "")));

    if (!groupUnits.length) continue;

    const chPdf = await PDFDocument.create();
    const chCol = CHAPTER_COLOURS[group.letter] || { bg: "#1d70b8", fg: "#ffffff", tint: "#e8f1f8" };
    const bandBg = chCol.tagBg || chCol.bg;

    // Chapter opener page
    const unitListHtml = groupUnits
      .map((u, idx) => `<li><strong>${idx + 1}. ${escapeHtml(u.data.title || u.data.id)}</strong><br><span class="meta">${escapeHtml((u.data.sections || []).join(", "))}</span></li>`)
      .join("");
    const openerBuf = await renderPdfBuffer(
      page,
      `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><style>${PRINT_STYLES}</style></head><body>
        <div class="opener-band" style="background:${bandBg};color:${chCol.fg};">
          <p class="opener-label">Chapter ${group.chapterNumber}</p>
          <h1 class="opener-title">${escapeHtml(group.title)}</h1>
          <p class="opener-lead">${escapeHtml(group.description)}</p>
        </div>
        <h2>Units in this chapter</h2>
        <ol style="list-style:none;padding-left:0;">${unitListHtml}</ol>
      </body></html>`,
      `Chapter ${group.chapterNumber}: ${group.title}`
    );
    await appendBuf(chPdf, openerBuf);
    await appendBuf(fullPdf, openerBuf);

    const groupAnswerKey = [];

    for (const unit of groupUnits) {
      const d = unit.data;
      const unitId = d.id || "unknown";
      const sectionsText = Array.isArray(d.sections) ? d.sections.join(", ") : "";
      const lawChecked = formatDate(d.law_checked);
      const onlineUrl = `${SITE_URL}/units/${unitId}/`;
      const qrSvg = await QRCode.toString(onlineUrl, { type: "svg", margin: 1, width: 76 });

      const floorRaw = extractBlock(unit.body, "floorCase").content;
      const floorParts = floorRaw.split(/\n\s*---answer---\s*\n/i);
      const floorScenario = (floorParts[0] || "").trim();
      const floorAnswer = (floorParts[1] || "").trim();

      const streetRule = extractBlock(unit.body, "streetRule").content;
      const whyText = extractBlock(unit.body, "why").content;
      const lawBlocks = extractAllLawBlocks(unit.body);
      const limitsText = extractBlock(unit.body, "limits").content;
      const recallItems = parseRecall(extractBlock(unit.body, "recall").content);

      groupAnswerKey.push({ unitId, title: d.title || unitId, items: recallItems });

      const lawHtml = lawBlocks
        .map(
          (lb) => `<h2>Exact legal text: ${escapeHtml(lb.section)}</h2>
          <div class="law-box" style="background:${chCol.tint};border-left:5px solid ${chCol.bg};">${escapeHtml(lb.content)}</div>
          <p class="meta">${escapeHtml(lb.act)}, ${escapeHtml(lb.section)}. Checked against ${lb.act === "Dangerous Drugs Act" ? "the consolidated copy (Laws of Mauritius, Attorney General's Office, amended to Act 8 of 2025)" : "the MRA copy dated 1 October 2026"}.</p>`
        )
        .join("") +
        extractFlowcharts(unit.body)
          .map((fc) => {
            const svg = FLOWCHART_SVGS[hashDiagram(fc.diagram)];
            if (!svg) throw new Error(`Flowchart not rendered: run npm run build:flowcharts (${fc.title || "untitled"})`);
            return `<h2>Procedure flowchart${fc.title ? ": " + escapeHtml(fc.title) : ""}</h2><div class="flowchart-box">${svg}</div>`;
          })
          .join("");

      const recallQuestionsHtml = recallItems
        .map((item, idx) => `<p class="recall-q"><strong>Question ${idx + 1}:</strong> ${escapeHtml(item.q)}</p>`)
        .join("");

      const bodySectionHtml = d.method_guide
        ? await methodBodyHtml(page, unitId)
        : `
        <h2>Floor case</h2>
        <div class="floor-panel">
          ${paragraphs(floorScenario)}
          <p><strong>What would you do?</strong></p>
        </div>

        <div class="page-break">
          <h2>Floor case &mdash; Suggested response</h2>
          ${paragraphs(floorAnswer)}
        </div>

        <h2>Street rule</h2>
        <div class="street-rule">${paragraphs(streetRule)}</div>

        <h2>Why this law exists</h2>
        ${paragraphs(whyText)}

        ${lawHtml}

        <h2>Limits</h2>
        <div class="limits-panel" style="background:${chCol.tint};border-left:5px solid ${chCol.bg};">
          ${paragraphs(limitsText)}
        </div>`;

      const unitHtml = `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><style>${PRINT_STYLES}</style></head><body>
        <div class="unit-header" style="border-bottom-color:${chCol.bg};">
          <div>
            <div class="chapter-tag" style="background:${bandBg};color:${chCol.fg};">Chapter ${group.chapterNumber}: ${escapeHtml(group.title)}</div>
            <h1 style="border-left:5px solid ${chCol.bg};padding-left:10px;">${escapeHtml(d.title || unitId)}</h1>
            <p class="meta">Sections: ${escapeHtml(sectionsText)} &middot; Law checked against MRA copy dated 1 October 2026</p>
          </div>
          <div class="qr-box">${qrSvg}<div>Online unit</div></div>
        </div>

        ${bodySectionHtml}

        <h2>Quick recall</h2>
        <p class="meta">Answers appear in the Answer Key at the end of this chapter.</p>
        ${recallQuestionsHtml}
      </body></html>`;

      const footerText = `${d.title || unitId} | ${sectionsText || unitId} | ${lawChecked}`;
      const unitBuf = await renderPdfBuffer(page, unitHtml, footerText);
      await appendBuf(chPdf, unitBuf);
      await appendBuf(fullPdf, unitBuf);
    }

    // Chapter summary page (after units, before answer key)
    const sumHtml = summaryBodyHtml(group, chCol.bg);
    if (sumHtml) {
      const sumBuf = await renderPdfBuffer(
        page,
        `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><style>${PRINT_STYLES}</style></head><body>${sumHtml}</body></html>`,
        `Chapter summary — Chapter ${group.chapterNumber}: ${group.title}`
      );
      await appendBuf(chPdf, sumBuf);
      await appendBuf(fullPdf, sumBuf);
    }

    // Chapter answer key
    const keyHtml = groupAnswerKey
      .map((entry) => {
        const answers = entry.items
          .map((item, idx) => `<p><strong>Q${idx + 1}:</strong> ${escapeHtml(item.a)}</p>`)
          .join("");
        return `<h3>${escapeHtml(entry.title)} (${escapeHtml(entry.unitId)})</h3>${answers}`;
      })
      .join("");
    const keyBuf = await renderPdfBuffer(
      page,
      `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><style>${PRINT_STYLES}</style></head><body>
        <h1>Recall Answer Key &mdash; Chapter ${group.chapterNumber}: ${escapeHtml(group.title)}</h1>
        ${keyHtml}
      </body></html>`,
      `Answer Key — Chapter ${group.chapterNumber}: ${group.title}`
    );
    await appendBuf(chPdf, keyBuf);
    await appendBuf(fullPdf, keyBuf);

    // Chapter glossary appendix (terms used in this chapter)
    const chapterTextLower = groupUnits.map((u) => u.body).join(" ").toLowerCase();
    const chTerms = glossary.filter(
      (g) => g.term.length >= 4 && chapterTextLower.includes(g.term.toLowerCase())
    );
    if (chTerms.length > 0) {
      const chGlossHtml = chTerms
        .map(
          (g) =>
            `<p><strong>${escapeHtml(g.term)}</strong> (${escapeHtml(g.instrument)}, ${escapeHtml(g.section)}): ${escapeHtml(g.definition)}</p>`
        )
        .join("");
      const chGlossBuf = await renderPdfBuffer(
        page,
        `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><style>${PRINT_STYLES}</style></head><body>
          <h1>Glossary Appendix &mdash; Chapter ${group.chapterNumber}: ${escapeHtml(group.title)}</h1>
          ${chGlossHtml}
        </body></html>`,
        `Glossary — Chapter ${group.chapterNumber}: ${group.title}`
      );
      await appendBuf(chPdf, chGlossBuf);
    }

    const chFile = `chapter-${group.chapterNumber}-${group.slug}.pdf`;
    fs.writeFileSync(path.join(PRINT_DIR, chFile), await chPdf.save());
    chapterPageCounts[group.slug] = {
      chapterNumber: group.chapterNumber,
      file: chFile,
      pages: chPdf.getPageCount()
    };
    console.log(`Built ${chFile} (${chPdf.getPageCount()} pages)`);
  }

  // 3. Design research page last in full PDF
  const designBuf = await renderPdfBuffer(
    page,
    `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><style>${PRINT_STYLES}</style></head><body>
      <h1>How this was designed</h1>
      <h2>Retrieval practice</h2>
      <p>Every unit ends with three recall questions, because recalling an answer strengthens memory more than rereading.</p>
      <p class="meta">Roediger, H. L., and Karpicke, J. D. (2006). Test-enhanced learning. Psychological Science, 17(3), 249-255.</p>
      <h2>Worked examples</h2>
      <p>Every unit opens with a floor case that applies the law to a real situation before the law itself.</p>
      <p class="meta">Atkinson, R. K., Derry, S. J., Renkl, A., and Wortham, D. (2000). Learning from examples. Review of Educational Research, 70(2), 181-214.</p>
      <h2>Dual coding</h2>
      <p>Procedures are shown as flowcharts beside the text, because words and pictures together are easier to learn from.</p>
      <p class="meta">Mayer, R. E. (2009). Multimedia Learning (2nd ed.). Cambridge University Press.</p>
      <h2>Cognitive load</h2>
      <p>Units are short, each block holds one idea, and each chapter has its own colour, so working memory is not overloaded.</p>
      <p class="meta">Sweller, J., van Merrienboer, J. J. G., and Paas, F. (1998). Cognitive architecture and instructional design. Educational Psychology Review, 10(3), 251-296.</p>
    </body></html>`,
    "How this was designed — Customs Legislation Repository"
  );
  await appendBuf(fullPdf, designBuf);

  // 3b. Summaries-only PDF (dist/print/chapter-summaries.pdf)
  const summariesPdf = await PDFDocument.create();
  const sumCoverBuf = await renderPdfBuffer(
    page,
    `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><style>${PRINT_STYLES}</style></head><body>
      <div class="opener-band" style="background:#1d70b8;color:#ffffff;">
        <p class="opener-label">Customs Legislation Repository</p>
        <h1 class="opener-title">Chapter summaries &middot; Customs Legislation Repository</h1>
        <p class="opener-lead">Key points of every chapter, checked against the law as at 1 October 2026.</p>
      </div>
    </body></html>`,
    "Chapter summaries — Customs Legislation Repository"
  );
  await appendBuf(summariesPdf, sumCoverBuf);
  for (const group of groups) {
    const chCol = CHAPTER_COLOURS[group.letter] || CHAPTER_COLOURS.a;
    const sHtml = summaryBodyHtml(group, chCol.bg);
    if (!sHtml) continue;
    const sBuf = await renderPdfBuffer(
      page,
      `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><style>${PRINT_STYLES}</style></head><body>${sHtml}</body></html>`,
      `Chapter summary — Chapter ${group.chapterNumber}: ${group.title}`
    );
    await appendBuf(summariesPdf, sBuf);
  }
  const sumPdfPath = path.join(PRINT_DIR, "chapter-summaries.pdf");
  fs.writeFileSync(sumPdfPath, await summariesPdf.save());
  console.log(`Built chapter-summaries.pdf (${summariesPdf.getPageCount()} pages)`);

  // 3c. Quick-reference PDF (dist/print/quick-reference.pdf) + append to full PDF before glossary
  const qrPdf = await PDFDocument.create();
  const qrBuf = await renderPdfBuffer(
    page,
    `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><style>${PRINT_STYLES}</style></head><body>${quickRefPdfHtml()}</body></html>`,
    "Quick reference — Customs Legislation Repository"
  );
  await appendBuf(qrPdf, qrBuf);
  const qrPdfPath = path.join(PRINT_DIR, "quick-reference.pdf");
  fs.writeFileSync(qrPdfPath, await qrPdf.save());
  console.log(`Built quick-reference.pdf (${qrPdf.getPageCount()} pages)`);
  await appendBuf(fullPdf, qrBuf);

  // 4. Full Glossary Appendix in full PDF
  if (glossary.length > 0) {
    const fullGlossHtml = glossary
      .map(
        (g) =>
          `<p><strong>${escapeHtml(g.term)}</strong> (${escapeHtml(g.instrument)}, ${escapeHtml(g.section)}): ${escapeHtml(g.definition)}</p>`
      )
      .join("");
    const fullGlossBuf = await renderPdfBuffer(
      page,
      `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><style>${PRINT_STYLES}</style></head><body>
        <h1>Glossary Appendix</h1>
        <p class="meta">Statutory definitions checked against MRA copies dated 1 October 2026.</p>
        ${fullGlossHtml}
      </body></html>`,
      "Glossary Appendix — Customs Legislation Repository"
    );
    await appendBuf(fullPdf, fullGlossBuf);
  }

  // International conventions reference (light print, from src/_data/conventions.json)
  {
    const conventions = JSON.parse(fs.readFileSync(path.join(ROOT, "src/_data/conventions.json"), "utf8"));
    const longDate = (d) => {
      const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(d || ""));
      const names = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
      return m ? `${Number(m[3])} ${names[Number(m[2]) - 1]} ${m[1]}` : String(d || "");
    };
    const cats = [];
    for (const c of conventions) {
      let g = cats.find((x) => x.name === c.category);
      if (!g) cats.push((g = { name: c.category, items: [] }));
      g.items.push(c);
    }
    const link = (label, url) => `<a href="${escapeHtml(url)}">${escapeHtml(label)}</a> (${escapeHtml(url)})`;
    const tableRows = cats
      .map(
        (g) =>
          `<tr><th colspan="4" style="text-align:left;background:#eeefef;">${escapeHtml(g.name)}</th></tr>` +
          g.items
            .map((c) => `<tr><td>${escapeHtml(c.short)}</td><td>${escapeHtml(c.covers_short)}</td><td>${escapeHtml(c.joined)}</td><td>${escapeHtml(c.law_short)}</td></tr>`)
            .join("")
      )
      .join("");
    const cardsHtml = cats
      .map(
        (g) =>
          `<h2>${escapeHtml(g.name)}</h2>` +
          g.items
            .map(
              (c) => `<div class="conv-card" style="break-inside:avoid;border:1px solid #ddd6c8;border-left:5px solid #505a5f;padding:8px 12px;margin:0 0 10px 0;">
              <h3 style="margin:0 0 2px 0;">${escapeHtml(c.short)}${c.kind === "declaration" ? " (WCO declaration)" : c.kind === "framework" ? " (WCO framework)" : ""}</h3><p class="meta">${escapeHtml(c.name)}</p>
              <p><strong>What it is:</strong> ${escapeHtml(c.covers)}</p>
              <p><strong>Mauritius joined:</strong> ${escapeHtml(c.joined)}${c.mu_notes ? "<br>" + escapeHtml(c.mu_notes) : ""}</p>
              <p><strong>Mauritian law:</strong> ${c.law === "Not confirmed" ? "Not confirmed. Mauritian implementing law: not confirmed." : escapeHtml(c.law) + (c.law_source ? " " + link("Read the law", c.law_source) : "")}</p>
              <p><strong>At the counter:</strong> ${escapeHtml(c.counter)}</p>
              <p><strong>Sources:</strong> ${link("Official text", c.text_url)}; ${link("Mauritius status record: " + c.joined_record, c.joined_source)}${c.law_source ? "; " + link("Law text", c.law_source) : ""}</p>
              <p class="meta">Checked ${escapeHtml(longDate(c.checked))}</p></div>`
            )
            .join("")
      )
      .join("");
    const convHtml = `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><style>${PRINT_STYLES} table{width:100%;border-collapse:collapse;font-size:9pt;} td,th{border-bottom:1px solid #ddd6c8;padding:3px 4px;vertical-align:top;}</style></head><body>
      <h1>International conventions (reference)</h1>
      <p>This is a look-up list, not a lesson. For each international convention Mauritius has joined that matters at the border, it shows what the convention covers, when Mauritius joined, the Mauritian law that gives it effect, and what it means at the counter. Dates come from each convention's official depositary or secretariat record, checked on 19 December 2026. Where no Mauritian law link could be confirmed, the card says so.</p>
      <h2>Summary of the ${conventions.length} entries</h2>
      <table><thead><tr><th>Convention</th><th>What it covers</th><th>Mauritius joined</th><th>Mauritian law</th></tr></thead><tbody>${tableRows}</tbody></table>
      ${cardsHtml}
      <h2>Not listed yet</h2>
      <p>These are left out until their official record is checked: the Treaty on the Non-Proliferation of Nuclear Weapons, the Biological Weapons Convention, the WCO Johannesburg Convention, the London, Copenhagen, Montreal and Beijing Amendments to the Montreal Protocol, the Basel Ban Amendment and plastic waste amendments, the SADC Protocol on Trade and the COMESA Treaty.</p>
    </body></html>`;
    const convBuf = await renderPdfBuffer(page, convHtml, "International conventions (reference) — Customs Legislation Repository");
    const convPdf = await PDFDocument.create();
    await appendBuf(convPdf, convBuf);
    fs.writeFileSync(path.join(PRINT_DIR, "international-conventions.pdf"), await convPdf.save());
    await appendBuf(fullPdf, convBuf);
    chapterPageCounts["international-conventions"] = { file: "international-conventions.pdf", pages: convPdf.getPageCount() };
    console.log(`Built international-conventions.pdf (${convPdf.getPageCount()} pages)`);
  }

  await browser.close();
  fs.writeFileSync(OUTPUT_PATH, await fullPdf.save());
  fs.writeFileSync(CHAPTER_PAGES_JSON, JSON.stringify(chapterPageCounts, null, 2) + "\n", "utf8");
  console.log(`Built PDF: ${OUTPUT_PATH} (${fullPdf.getPageCount()} pages)`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
