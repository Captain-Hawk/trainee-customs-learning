const fs = require("fs");
const path = require("path");

const ROOT = process.cwd();
const PRINT_DIR = path.join(ROOT, "dist/print");
const GROUPS_PATH = path.join(ROOT, "src/_data/groups.json");

async function extractPdfText(pdfjsLib, filePath) {
  const buf = fs.readFileSync(filePath);
  const doc = await pdfjsLib.getDocument({ data: new Uint8Array(buf), useSystemFonts: true }).promise;
  let text = "";
  for (let p = 1; p <= doc.numPages; p++) {
    const page = await doc.getPage(p);
    const tc = await page.getTextContent();
    text += tc.items.map((i) => i.str).join(" ") + "\n";
  }
  return { pages: doc.numPages, text };
}

async function main() {
  const pdfjsLib = await import("pdfjs-dist/legacy/build/pdf.mjs");
  const groups = JSON.parse(fs.readFileSync(GROUPS_PATH, "utf8")).filter((g) => g.letter !== "m");
  let failures = 0;
  const fail = (msg) => {
    console.error(`FAIL [verify-print] ${msg}`);
    failures++;
  };

  const sumPath = path.join(PRINT_DIR, "chapter-summaries.pdf");
  const qrPath = path.join(PRINT_DIR, "quick-reference.pdf");
  const fullPath = path.join(PRINT_DIR, "customs-legislation-repository.pdf");

  if (!fs.existsSync(sumPath)) fail("Missing dist/print/chapter-summaries.pdf");
  if (!fs.existsSync(qrPath)) fail("Missing dist/print/quick-reference.pdf");
  if (!fs.existsSync(fullPath)) fail("Missing dist/print/customs-legislation-repository.pdf");

  if (failures) process.exit(1);

  const sumRes = await extractPdfText(pdfjsLib, sumPath);
  if (!sumRes.text.includes("Chapter summary")) fail("chapter-summaries.pdf missing 'Chapter summary'");
  for (const g of groups) {
    if (!sumRes.text.includes(g.title)) fail(`chapter-summaries.pdf missing chapter title "${g.title}"`);
  }

  const qrRes = await extractPdfText(pdfjsLib, qrPath);
  for (const needle of ["Section 156", "Time limits", "Fines, penalties and interest", "Seizure and forfeiture", "Passenger and crew allowances"]) {
    if (!qrRes.text.includes(needle)) fail(`quick-reference.pdf missing "${needle}"`);
  }

  const fullRes = await extractPdfText(pdfjsLib, fullPath);
  if (!fullRes.text.includes("Quick reference")) fail("customs-legislation-repository.pdf missing 'Quick reference'");

  if (failures) {
    console.error(`verify-print failed with ${failures} error(s).`);
    process.exit(1);
  }
  console.log(
    `verify-print passed (chapter-summaries.pdf: ${sumRes.pages} pages, quick-reference.pdf: ${qrRes.pages} pages, customs-legislation-repository.pdf: ${fullRes.pages} pages).`
  );
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
