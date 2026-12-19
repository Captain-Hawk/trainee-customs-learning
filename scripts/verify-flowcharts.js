// scripts/verify-flowcharts.js
// Fails the build if a procedure flowchart is missing, unchecked or not drawn:
//  - a placeholder is left in any flowchart block;
//  - a box in a law unit has no section in brackets at the end, or cites a section
//    that is not in that unit's front matter "sections";
//  - a law unit chart has more than 8 boxes, or an arrow points to a box that does not exist;
//  - the list of units with flowcharts differs from EXPECTED below;
//  - a chart has no pre-rendered SVG in src/_data/flowchartSvgs.json (run npm run build:flowcharts);
//  - with --built: a unit page in dist/ lacks its inline SVG charts or still has <pre class="mermaid">.
// "Learn the method" units (front matter method_guide: true) keep their own charts; for them
// only the placeholder, SVG and built-page checks apply.
const fs = require("fs");
const path = require("path");
const matter = require("gray-matter");
const { extractFlowcharts, hashDiagram, parseDiagram, trailingRef, refSections } = require("./lib/flowchart.js");

const ROOT = process.cwd();
const UNITS_DIR = path.join(ROOT, "content/units");
const SVG_JSON = path.join(ROOT, "src/_data/flowchartSvgs.json");
const DIST = path.join(ROOT, "dist");
const BUILT = process.argv.includes("--built");
const MAX_BOXES = 8;
const METHOD_CHARTS = 7;

// unit id -> number of procedure flowcharts (law units only)
const EXPECTED = {
  "arrival-and-reporting-02": 1,
  "arrival-and-reporting-03": 1,
  "arrival-and-reporting-06": 1,
  "arrival-and-reporting-07": 1,
  "arrival-and-reporting-09": 1,
  "declaration-and-clearance-04": 1,
  "duties-taxes-and-excise-02": 2,
  "valuation-classification-and-origin-02": 1,
  "export-01": 1,
  "export-02": 1,
  "export-08": 1,
  "offences-seizure-and-penalties-01": 1,
  "offences-seizure-and-penalties-02": 1,
  "offences-seizure-and-penalties-03": 1,
  "offences-seizure-and-penalties-04": 1,
  "offences-seizure-and-penalties-07": 1,
  "prohibited-and-restricted-goods-02": 2,
  "prohibited-and-restricted-goods-03": 2,
  "warehousing-01": 1,
  "warehousing-03": 1,
  "special-regimes-01": 2,
  "special-regimes-07": 1,
  "duties-taxes-and-excise-06": 1,
  "duties-taxes-and-excise-11": 1,
  "duties-taxes-and-excise-12": 1,
  "duties-taxes-and-excise-14": 2,
  "foundations-records-and-computers": 1,
  "drugs-and-smuggling-02": 1
};

function walk(dir) {
  const out = [];
  if (!fs.existsSync(dir)) return out;
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, e.name);
    if (e.isDirectory()) out.push(...walk(full));
    else if (e.isFile() && e.name.endsWith(".md")) out.push(full);
  }
  return out;
}

let failures = 0;
function fail(msg) {
  console.error(`FAIL [verify-flowcharts] ${msg}`);
  failures++;
}

const svgs = fs.existsSync(SVG_JSON) ? JSON.parse(fs.readFileSync(SVG_JSON, "utf8")) : null;
if (!svgs) fail("src/_data/flowchartSvgs.json not found. Run npm run build:flowcharts.");

const found = {};
let methodCharts = 0;
let lawCharts = 0;
let boxes = 0;

for (const file of walk(UNITS_DIR)) {
  const parsed = matter(fs.readFileSync(file, "utf8"));
  const d = parsed.data || {};
  const id = d.id || path.basename(file, ".md");
  const charts = extractFlowcharts(parsed.content);
  if (!charts.length) continue;
  const isMethod = d.method_guide === true;
  const sections = (d.sections || []).map((s) => String(s).trim());
  const sectionKeys = new Set(sections.map((s) => s.split(" ").pop()));

  charts.forEach((c, i) => {
    const label = `${id} chart ${i + 1}${c.title ? ` "${c.title}"` : ""}`;
    if (/PLACEHOLDER/i.test(c.diagram) || /PLACEHOLDER/i.test(c.title)) fail(`${label}: placeholder text left in the chart.`);
    if (svgs && !svgs[hashDiagram(c.diagram)]) fail(`${label}: no pre-rendered SVG. Run npm run build:flowcharts.`);
    if (isMethod) { methodCharts++; return; }
    lawCharts++;
    if (!c.title) fail(`${label}: law unit charts need a title.`);
    const { nodes, byId, edges } = parseDiagram(c.diagram);
    if (!nodes.length) fail(`${label}: no boxes found.`);
    if (nodes.length > MAX_BOXES) fail(`${label}: ${nodes.length} boxes (max ${MAX_BOXES}). Split the chart.`);
    for (const e of edges) {
      if (!byId[e.from] || !byId[e.to]) fail(`${label}: arrow ${e.from} -> ${e.to} points to a box that does not exist.`);
    }
    for (const n of nodes) {
      boxes++;
      const refs = refSections(trailingRef(n.text));
      if (!refs.length) {
        fail(`${label} box ${n.id}: no section in brackets at the end: "${n.text}"`);
        continue;
      }
      for (const r of refs) {
        if (!sectionKeys.has(r)) fail(`${label} box ${n.id}: cites ${r}, which is not in this unit's sections (${sections.join(", ")}).`);
      }
    }
  });
  if (!isMethod) found[id] = charts.length;
}

for (const [id, n] of Object.entries(EXPECTED)) {
  if (!found[id]) fail(`${id}: expected ${n} flowchart(s), found none.`);
  else if (found[id] !== n) fail(`${id}: expected ${n} flowchart(s), found ${found[id]}.`);
}
for (const id of Object.keys(found)) {
  if (!(id in EXPECTED)) fail(`${id}: has a flowchart but is not in the approved list.`);
}
if (methodCharts !== METHOD_CHARTS) fail(`expected ${METHOD_CHARTS} charts in Learn the method units, found ${methodCharts}.`);

if (BUILT) {
  const all = { ...EXPECTED };
  for (const [id, n] of Object.entries(all)) {
    const page = path.join(DIST, "units", id, "index.html");
    if (!fs.existsSync(page)) { fail(`${id}: built page ${path.relative(ROOT, page)} not found.`); continue; }
    const html = fs.readFileSync(page, "utf8");
    const blocks = (html.match(/class="alc-block alc-block--flowchart"/g) || []).length;
    const inline = (html.match(/<svg[^>]*class="[^"]*alc-flowchart__svg/g) || []).length;
    if (blocks < n) fail(`${id}: built page has ${blocks} flowchart block(s), expected ${n}.`);
    if (inline < n) fail(`${id}: built page has ${inline} inline SVG chart(s), expected ${n}.`);
    if (/<pre class="mermaid"/.test(html)) fail(`${id}: built page still has <pre class="mermaid">.`);
  }
}

if (failures) {
  console.error(`verify-flowcharts failed with ${failures} error(s).`);
  process.exit(1);
}
console.log(`verify-flowcharts passed (${lawCharts} law charts in ${Object.keys(found).length} units, ${boxes} boxes checked, ${methodCharts} Learn the method charts${BUILT ? ", built pages checked" : ""}).`);
