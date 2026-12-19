// Inner HTML of a chapter summary page for the PDF. No head or styles:
// the caller wraps it the same way build-pdf.js wraps its other pages.
const path = require("path");
const { parseSummaries } = require("../../src/_data/summaries.js");

const SUMMARIES = parseSummaries(path.join(process.cwd(), "content/summaries.txt"));

function esc(s) {
  return String(s || "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

function summaryBodyHtml(group, accent) {
  const s = SUMMARIES[group.letter];
  if (!s) return "";
  const topics = s.topics
    .map((t) => "<h2>" + esc(t.heading) + "</h2><ul>" +
      t.points.map((p) => "<li>" + esc(p.text) + " <strong>(" + esc(p.ref) + ")</strong></li>").join("") +
      "</ul>")
    .join("");
  return '<div class="chapter-summary" style="background:#FCFAF5;border:1px solid #DDD6C8;border-top:8px solid ' +
    (accent || "#1d70b8") + ';padding:12px 16px;color:#0b0c0c;">' +
    "<h1>Chapter summary: Section " + group.letter.toUpperCase() + ", " + esc(group.title) + "</h1>" +
    '<p class="meta">Each point ends with the section it comes from, checked against the law as at 1 October 2026. ' +
    "CA Customs Act, CR Customs Regulations, EA Excise Act, ER Excise Regulations, FA Freeport Act" + (group.letter === "p" ? ", CPPSCA Consumer Protection (Price and Supplies Control) Act, CPIR Control of Imports Regulations 2017, CPSR Safety Requirements Regulations 2019, TSR Toys (Safety) Regulations 2021" : "") + (group.letter === "l" ? ", DDA Dangerous Drugs Act" : "") + ".</p>" +
    topics + "</div>";
}

module.exports = { summaryBodyHtml, SUMMARIES };
