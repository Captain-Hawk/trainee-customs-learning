const fs = require("fs");
const path = require("path");

const ROOT = process.cwd();
const PDF_DIRS = [
  path.join(ROOT, "sources/pdf"),
  path.join(ROOT, "sources/extra")
];
const TEXT_DIR = path.join(ROOT, "sources/text");

function identifyInstrument(titlePageText) {
  const norm = String(titlePageText || "")
    .replace(/\s+/g, " ")
    .toUpperCase();

  const isCustomsReg = /\bCUSTOMS\b[^.\n]{0,40}\bREGULATIONS\b/.test(norm);
  const isExciseReg = /\bEXCISE\b[^.\n]{0,40}\bREGULATIONS\b/.test(norm);
  const isCustomsAct = /\bCUSTOMS\s+ACT\b/.test(norm) && !isCustomsReg;
  const isExciseAct = /\bEXCISE\s+ACT\b/.test(norm) && !isExciseReg;
  const isFreeportAct = /\bFREEPORT\s+ACT\b/.test(norm);

  const matches = [];
  if (isCustomsAct) matches.push("customs-act.txt");
  if (isCustomsReg) matches.push("customs-regulations.txt");
  if (isExciseAct) matches.push("excise-act.txt");
  if (isExciseReg) matches.push("excise-regulations.txt");
  if (isFreeportAct) matches.push("freeport-act.txt");

  return matches.length === 1 ? matches[0] : null;
}

function pageItemsToLines(items) {
  const positioned = items
    .filter((it) => it && typeof it.str === "string" && it.str.length > 0)
    .map((it) => ({
      str: it.str,
      x: it.transform ? it.transform[4] : 0,
      y: it.transform ? it.transform[5] : 0
    }));

  // Sort top-to-bottom (y descending), then left-to-right (x ascending)
  positioned.sort((a, b) => {
    if (Math.abs(b.y - a.y) > 2.5) return b.y - a.y;
    return a.x - b.x;
  });

  const lines = [];
  let currentY = null;
  let currentLine = [];

  for (const item of positioned) {
    if (currentY === null || Math.abs(item.y - currentY) > 2.5) {
      if (currentLine.length) {
        lines.push(currentLine.join(" ").replace(/\s+/g, " ").trim());
      }
      currentY = item.y;
      currentLine = [item.str];
    } else {
      currentLine.push(item.str);
    }
  }
  if (currentLine.length) {
    lines.push(currentLine.join(" ").replace(/\s+/g, " ").trim());
  }

  return lines.filter((l) => l.length > 0);
}

function stripRepeatedHeadersFooters(pagesLines) {
  if (pagesLines.length < 3) return pagesLines;

  const topCounts = new Map();
  const bottomCounts = new Map();

  for (const lines of pagesLines) {
    if (!lines.length) continue;
    const first = lines[0];
    const last = lines[lines.length - 1];
    topCounts.set(first, (topCounts.get(first) || 0) + 1);
    bottomCounts.set(last, (bottomCounts.get(last) || 0) + 1);
  }

  const threshold = Math.max(2, Math.floor(pagesLines.length * 0.4));
  const repeatedTop = new Set(
    [...topCounts.entries()].filter(([, c]) => c >= threshold).map(([k]) => k)
  );
  const repeatedBottom = new Set(
    [...bottomCounts.entries()].filter(([, c]) => c >= threshold).map(([k]) => k)
  );

  const pageNumRe = /^(?:page\s*)?\d+(?:\s*of\s*\d+)?$/i;

  return pagesLines.map((lines) => {
    const out = [...lines];
    while (out.length && (repeatedTop.has(out[0]) || pageNumRe.test(out[0]))) {
      out.shift();
    }
    while (
      out.length &&
      (repeatedBottom.has(out[out.length - 1]) || pageNumRe.test(out[out.length - 1]))
    ) {
      out.pop();
    }
    return out;
  });
}

function joinLineBreakHyphens(text) {
  return text.replace(/([A-Za-z])-\n([a-z])/g, "$1$2");
}

async function extractPdf(pdfjsLib, filePath) {
  const data = new Uint8Array(fs.readFileSync(filePath));
  const loadingTask = pdfjsLib.getDocument({ data, useSystemFonts: true });
  const doc = await loadingTask.promise;

  const pagesLines = [];
  let totalChars = 0;

  for (let p = 1; p <= doc.numPages; p++) {
    const page = await doc.getPage(p);
    const content = await page.getTextContent();
    const lines = pageItemsToLines(content.items || []);
    totalChars += lines.join("").replace(/\s+/g, "").length;
    pagesLines.push(lines);
  }

  const hasTextLayer = totalChars >= 20;
  return { numPages: doc.numPages, hasTextLayer, pagesLines };
}

async function main() {
  const pdfEntries = [];
  for (const dir of PDF_DIRS) {
    if (!fs.existsSync(dir)) continue;
    const files = fs
      .readdirSync(dir)
      .filter((f) => f.toLowerCase().endsWith(".pdf"))
      .sort();
    for (const file of files) {
      pdfEntries.push({ file, fullPath: path.join(dir, file) });
    }
  }

  if (pdfEntries.length === 0) {
    console.log("No PDF files found in sources/pdf/ or sources/extra/. Nothing to extract.");
    return;
  }

  const pdfjsLib = await import("pdfjs-dist/legacy/build/pdf.mjs");
  fs.mkdirSync(TEXT_DIR, { recursive: true });

  const unmatched = [];
  const scanned = [];
  const assignments = new Map();
  const extracted = [];

  for (const { file, fullPath } of pdfEntries) {
    const result = await extractPdf(pdfjsLib, fullPath);

    if (!result.hasTextLayer) {
      console.error(`SCANNED (no text layer): ${file} (${result.numPages} pages) — skipping (no OCR).`);
      scanned.push(file);
      continue;
    }

    const titleText = result.pagesLines.slice(0, 2).flat().join("\n");
    const targetName = identifyInstrument(titleText);
    if (!targetName) {
      unmatched.push(file);
      continue;
    }

    if (assignments.has(targetName)) {
      console.error(
        `AMBIGUOUS: Both "${assignments.get(targetName)}" and "${file}" matched ${targetName}.`
      );
      process.exit(1);
    }

    assignments.set(targetName, file);
    extracted.push({ file, targetName, result });
  }

  if (unmatched.length > 0) {
    console.error("ERROR: Could not identify target instrument from title page for:");
    for (const f of unmatched) console.error(`  - ${f}`);
    process.exit(1);
  }

  for (const item of extracted) {
    const cleanedPages = stripRepeatedHeadersFooters(item.result.pagesLines);
    const rawText = cleanedPages.map((lines) => lines.join("\n")).join("\n\n");
    const finalText = joinLineBreakHyphens(rawText);
    const outPath = path.join(TEXT_DIR, item.targetName);
    fs.writeFileSync(outPath, finalText + "\n", "utf8");
    console.log(
      `Extracted: ${item.file} -> sources/text/${item.targetName} (${item.result.numPages} pages, text layer: YES)`
    );
  }

  if (scanned.length > 0) {
    console.log(`Scanned PDFs without text layer (${scanned.length}): ${scanned.join(", ")}`);
  }
}

module.exports = { extractPdf, stripRepeatedHeadersFooters, joinLineBreakHyphens };

if (require.main === module) {
  main().catch((err) => {
    console.error(err);
    process.exit(1);
  });
}
