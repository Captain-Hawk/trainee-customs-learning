const fs = require("fs");
const path = require("path");
const { PDFDocument } = require("pdf-lib");

const ROOT = process.cwd();
const DIST = path.join(ROOT, "dist");
const GROUPS = JSON.parse(fs.readFileSync(path.join(ROOT, "src/_data/groups.json"), "utf8")).filter(
  (g) => g.letter !== "m"
);

async function main() {
  if (!fs.existsSync(path.join(DIST, "units"))) {
    console.log("verify-nav: dist/units not built yet (run after eleventy).");
    return;
  }

  let failures = 0;

  // 1. Every chapter page exists and collect unit links per chapter
  const unitChapterCount = new Map();
  for (const g of GROUPS) {
    const chPath = path.join(DIST, "chapters", g.slug, "index.html");
    if (!fs.existsSync(chPath)) {
      console.error(`FAIL [verify-nav] Missing chapter page: /chapters/${g.slug}/`);
      failures++;
      continue;
    }
    const html = fs.readFileSync(chPath, "utf8");
    const links = [...html.matchAll(/href="[^"]*\/units\/([^/"]+)\/"/g)].map((m) => m[1]);
    for (const uid of new Set(links)) {
      unitChapterCount.set(uid, (unitChapterCount.get(uid) || 0) + 1);
    }
  }

  // 2. Check all 118 units
  const unitDirs = fs
    .readdirSync(path.join(DIST, "units"), { withFileTypes: true })
    .filter((d) => d.isDirectory() && !d.name.startsWith("international-conventions"))
    .map((d) => d.name);

  let prevCount = 0;
  let nextCount = 0;

  for (const uid of unitDirs) {
    const c = unitChapterCount.get(uid) || 0;
    if (c !== 1) {
      console.error(`FAIL [verify-nav] Unit ${uid} appears on ${c} chapter pages (expected 1).`);
      failures++;
    }

    const uPath = path.join(DIST, "units", uid, "index.html");
    const html = fs.readFileSync(uPath, "utf8");

    // Check all "See s.X" / unit links resolve
    for (const m of html.matchAll(/href="[^"]*\/units\/([^/"]+)\/"/g)) {
      const target = m[1];
      if (!fs.existsSync(path.join(DIST, "units", target, "index.html"))) {
        console.error(`FAIL [verify-nav] Unit ${uid} has broken link to /units/${target}/`);
        failures++;
      }
    }

    if (html.includes('rel="prev"')) prevCount++;
    if (html.includes('rel="next"')) nextCount++;
  }

  if (prevCount !== unitDirs.length - 1 || nextCount !== unitDirs.length - 1) {
    console.error(
      `FAIL [verify-nav] Pagination chain incomplete: ${unitDirs.length} units, ${prevCount} prev links, ${nextCount} next links.`
    );
    failures++;
  }

  // 3. Check all 12 chapter PDFs exist and open cleanly (when dist/print exists)
  let pdfsChecked = 0;
  if (fs.existsSync(path.join(DIST, "print"))) {
    for (const g of GROUPS) {
      const pdfFile = path.join(DIST, "print", `chapter-${g.chapterNumber}-${g.slug}.pdf`);
      if (!fs.existsSync(pdfFile)) {
        console.error(`FAIL [verify-nav] Missing chapter PDF: ${pdfFile}`);
        failures++;
        continue;
      }
      try {
        const doc = await PDFDocument.load(fs.readFileSync(pdfFile));
        if (doc.getPageCount() < 1) {
          console.error(`FAIL [verify-nav] Chapter PDF has 0 pages: ${pdfFile}`);
          failures++;
        } else {
          pdfsChecked++;
        }
      } catch (e) {
        console.error(`FAIL [verify-nav] Chapter PDF failed to open: ${pdfFile} (${e.message})`);
        failures++;
      }
    }
  }

  if (failures > 0) {
    console.error(`verify-nav failed with ${failures} error(s).`);
    process.exit(1);
  }

  console.log(
    `verify-nav passed (${GROUPS.length} chapters, ${unitDirs.length} units, ${prevCount}/${nextCount} pagination links, ${pdfsChecked} chapter PDFs verified).`
  );
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
