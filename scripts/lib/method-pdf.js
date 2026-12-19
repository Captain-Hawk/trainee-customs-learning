// Print body for "Learn the method" units (front matter method_guide: true).
// Takes the built unit page from dist/, keeps the teaching content, tables and pictures,
// and drops screen-only parts, the flowchart (shown online) and the recall block
// (build-pdf prints the recall questions and the answer key itself).
const fs = require("fs");
const path = require("path");

async function methodBodyHtml(page, unitId) {
  const file = path.join(process.cwd(), "dist/units", unitId, "index.html");
  if (!fs.existsSync(file)) return "";
  await page.goto("file:///" + file.replace(/\\/g, "/").replace(/^\/+/, ""), { waitUntil: "domcontentloaded" });
  return page.evaluate(() => {
    const art = document.querySelector("article.alc-unit");
    if (!art) return "";
    const clone = art.cloneNode(true);
    clone
      .querySelectorAll(".alc-no-print, nav, .govuk-pagination, .govuk-breadcrumbs, #procedure-flowchart, #quick-recall, script, button")
      .forEach((n) => n.remove());
    clone.querySelectorAll("h1").forEach((n) => n.remove());
    return clone.innerHTML;
  });
}

module.exports = { methodBodyHtml };
