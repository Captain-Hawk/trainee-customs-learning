// Extracts the four consumer protection sources (sources/pdf) and the amending notices
// (sources/extra/consumer-protection) to plain text, with the same cleaning as extract-text.js.
const fs = require("fs");
const path = require("path");
const { extractPdf, stripRepeatedHeadersFooters, joinLineBreakHyphens } = require("./extract-text.js");

const ROOT = process.cwd();
const MAIN = {
  "CPControlOfImportsRegs2017.pdf": "cp-control-of-imports-regs.txt",
  "CPPriceSuppliesControlAct.pdf": "cp-price-supplies-control-act.txt",
  "CPSafetyRequirementsRegs2019.pdf": "cp-safety-requirements-regs.txt",
  "ToysSafetyRegs2021.pdf": "toys-safety-regs.txt"
};
(async () => {
  const pdfjsLib = await import("pdfjs-dist/legacy/build/pdf.mjs");
  const jobs = [];
  for (const [pdf, txt] of Object.entries(MAIN)) jobs.push([path.join(ROOT, "sources/pdf", pdf), path.join(ROOT, "sources/text", txt)]);
  const extraDir = path.join(ROOT, "sources/extra/consumer-protection");
  if (fs.existsSync(extraDir)) {
    for (const f of fs.readdirSync(extraDir).filter((x) => x.toLowerCase().endsWith(".pdf"))) {
      jobs.push([path.join(extraDir, f), path.join(extraDir, f.replace(/\.pdf$/i, ".txt"))]);
    }
  }
  for (const [src, out] of jobs) {
    if (!fs.existsSync(src)) { console.error("missing " + src); continue; }
    const r = await extractPdf(pdfjsLib, src);
    if (!r.hasTextLayer) { console.error("SCANNED (no text layer): " + path.basename(src)); process.exitCode = 2; continue; }
    const text = joinLineBreakHyphens(stripRepeatedHeadersFooters(r.pagesLines).map((l) => l.join("\n")).join("\n\n"));
    fs.writeFileSync(out, text + "\n", "utf8");
    console.log(`Extracted ${path.basename(src)} -> ${path.relative(ROOT, out)} (${r.numPages} pages)`);
  }
})();
