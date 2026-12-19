// Checks the International conventions look-up chapter (group m).
// Usage: node scripts/verify-conventions.js            (data and source files)
//        node scripts/verify-conventions.js --built    (also the built site in dist/)
//        node scripts/verify-conventions.js --pdf      (also dist/print/international-conventions.pdf)
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");

const ROOT = process.cwd();
const BUILT = process.argv.includes("--built") || process.argv.includes("--pdf");
const PDF = process.argv.includes("--pdf");
const DATA = path.join(ROOT, "src/_data/conventions.json");
const DIST = path.join(ROOT, "dist");
const NC = "Not confirmed";
const EXPECTED_SHA = "9f74b4c71af52bcbd72127c5b3e671fca4805faf871cdd59e98fae0351d4b1f7";
const EXPECTED_IDS = ["wco","hs","revised-kyoto","arusha","safe-framework","istanbul","ata","nairobi","wto","wto-tfa","afcfta","single-1961","protocol-1972","psychotropic-1971","vienna-1988","untoc","trafficking-persons","smuggling-migrants","uncac","firearms-protocol","att","cwc","iaea-safeguards","basel","rotterdam","stockholm","minamata","vienna-ozone","montreal","kigali","cites","cbd","cartagena","nagoya","ippc","fctc","illicit-tobacco","psma"];
const REQUIRED = ["id","category","kind","short","name","covers","covers_short","joined","joined_source","joined_record","law","law_short","counter","text_url","checked"];
const KEYS = ["id","category","kind","short","name","covers","covers_short","joined","mu_notes","joined_source","joined_record","law","law_short","law_source","counter","text_url","checked"];
const DATE_RE = /\b\d{1,2} (January|February|March|April|May|June|July|August|September|October|November|December) \d{4}\b/;
const PLACEHOLDER_RE = /PLACEHOLDER|\bTODO\b|\bTBC\b|lorem ipsum/i;

let failures = 0;
function fail(msg) { failures++; console.error("FAIL [verify-conventions] " + msg); }
function isHttps(u) { return typeof u === "string" && /^https:\/\/[^\s]+$/.test(u); }

if (!fs.existsSync(DATA)) {
  fail("src/_data/conventions.json is missing.");
} else {
  let list = null;
  try { list = JSON.parse(fs.readFileSync(DATA, "utf8")); } catch (e) { fail("conventions.json is not valid JSON: " + e.message); }
  if (list) {
    if (!Array.isArray(list)) fail("conventions.json must be an array.");
    else {
      const sha = crypto.createHash("sha256").update(JSON.stringify(list.map((c) => { if (!c || typeof c !== "object" || !("review" in c)) return c; const { review, ...rest } = c; return rest; })), "utf8").digest("hex");
      if (sha !== EXPECTED_SHA) fail("conventions.json content differs from the checked data (sha256 " + sha + "). Copy Parts 2 and 3 again exactly; never edit the data.");
      const ids = list.map((c) => c && c.id);
      if (ids.length !== EXPECTED_IDS.length) fail("expected " + EXPECTED_IDS.length + " conventions, found " + ids.length + ".");
      EXPECTED_IDS.forEach((id, i) => { if (ids[i] !== id) fail("position " + (i + 1) + ": expected id " + id + ", found " + ids[i] + "."); });
      if (new Set(ids).size !== ids.length) fail("duplicate ids in conventions.json.");
      for (const c of list) {
        const id = (c && c.id) || "(no id)";
        const keys = Object.keys(c || {}).filter((k) => k !== "review"); // review is added only by the law watch
        if (keys.join(",") !== KEYS.join(",")) fail(id + ": keys must be exactly " + KEYS.join(", ") + ".");
        for (const k of REQUIRED) if (!c[k] || !String(c[k]).trim()) fail(id + ": field " + k + " is empty.");
        for (const k of KEYS) if (PLACEHOLDER_RE.test(String(c[k] || ""))) fail(id + ": field " + k + " has placeholder text.");
        if (!isHttps(c.joined_source)) fail(id + ": joined_source must be an https URL (every date needs its record).");
        if (!isHttps(c.text_url)) fail(id + ": text_url (official text) must be an https URL.");
        if (!["convention", "declaration", "framework"].includes(c.kind)) fail(id + ": kind must be convention, declaration or framework.");
        if (c.kind === "convention" && !DATE_RE.test(c.joined)) fail(id + ": joined has no full date.");
        if (c.kind !== "convention" && !/\b(\d{1,2} )?(January|February|March|April|May|June|July|August|September|October|November|December) \d{4}\b/.test(c.covers)) fail(id + ": a declaration or framework needs its adoption date in covers.");
        if (c.kind !== "convention" && !/^Not ratified/.test(c.joined)) fail(id + ": a declaration or framework must say Not ratified in joined.");
        if ((c.law === NC) !== (c.law_short === NC)) fail(id + ": law and law_short disagree on Not confirmed.");
        if (c.law === NC && c.law_source) fail(id + ": law is Not confirmed but law_source is set.");
        if (c.law !== NC && !isHttps(c.law_source)) fail(id + ": a confirmed law needs an https law_source.");
        if (!/^\d{4}-\d{2}-\d{2}$/.test(c.checked)) fail(id + ": checked must be YYYY-MM-DD.");
      }
    }
  }
}

const unitDir = path.join(ROOT, "content/units/international-conventions");
if (fs.existsSync(path.join(unitDir, "international-conventions-01.md"))) fail("the placeholder unit content/units/international-conventions/international-conventions-01.md still exists.");
if (fs.existsSync(unitDir)) {
  for (const f of fs.readdirSync(unitDir)) {
    const p = path.join(unitDir, f);
    if (fs.statSync(p).isFile() && PLACEHOLDER_RE.test(fs.readFileSync(p, "utf8"))) fail("placeholder text in content/units/international-conventions/" + f + ".");
  }
}
const tpl = path.join(ROOT, "src/_includes/conventions-reference.njk");
if (!fs.existsSync(tpl)) fail("src/_includes/conventions-reference.njk is missing.");
else if (PLACEHOLDER_RE.test(fs.readFileSync(tpl, "utf8"))) fail("placeholder text in src/_includes/conventions-reference.njk.");

if (BUILT) {
  let list = [];
  try { list = JSON.parse(fs.readFileSync(DATA, "utf8")); } catch (e) { /* reported above */ }
  const page = path.join(DIST, "chapters/international-conventions/index.html");
  if (!fs.existsSync(page)) fail("built page dist/chapters/international-conventions/index.html not found.");
  else {
    const html = fs.readFileSync(page, "utf8");
    if (PLACEHOLDER_RE.test(html)) fail("built conventions page has placeholder text.");
    const rows = (html.match(/data-convention-row="/g) || []).length;
    const cards = (html.match(/data-convention-card="/g) || []).length;
    if (rows !== list.length) fail("built page has " + rows + " table rows, expected " + list.length + ".");
    if (cards !== list.length) fail("built page has " + cards + " cards, expected " + list.length + ".");
    const ncData = list.filter((c) => c.law === NC).length;
    const ncCards = (html.match(/data-law-unconfirmed="true"/g) || []).length;
    if (ncCards !== ncData) fail("built page marks " + ncCards + " cards as law not confirmed, expected " + ncData + ".");
    const amp = (u) => u.replace(/&/g, "&amp;");
    for (const c of list) {
      if (!html.includes('id="conv-' + c.id + '"')) fail(c.id + ": card anchor id conv-" + c.id + " missing on the built page.");
      if (!html.includes('href="' + amp(c.text_url) + '"') && !html.includes('href="' + c.text_url + '"')) fail(c.id + ": official text link missing on its card.");
      if (!html.includes('href="' + amp(c.joined_source) + '"') && !html.includes('href="' + c.joined_source + '"')) fail(c.id + ": status record link missing on its card.");
      if (c.law_source && !html.includes('href="' + amp(c.law_source) + '"') && !html.includes('href="' + c.law_source + '"')) fail(c.id + ": law source link missing on its card.");
    }
    if (!html.includes("WCO declaration") || !html.includes("WCO framework")) fail("built page lacks the WCO declaration / WCO framework tags.");
    if (!/href="[^"]*\/print\/international-conventions\.pdf"/.test(html)) fail("built page has no link to /print/international-conventions.pdf.");
  }
  const idx = path.join(DIST, "search-index.json");
  if (!fs.existsSync(idx)) fail("dist/search-index.json not found.");
  else {
    let items = [];
    try { const parsed = JSON.parse(fs.readFileSync(idx, "utf8")); items = Array.isArray(parsed) ? parsed : parsed.docs; } catch (e) { fail("dist/search-index.json is not valid JSON: " + e.message); }
    const conv = items.filter((i) => i && i.type === "Convention");
    if (conv.length !== list.length) fail("search index has " + conv.length + " Convention entries, expected " + list.length + ".");
    for (const i of conv) if (!/\/chapters\/international-conventions\/#conv-/.test(i.url || "")) fail("search entry " + i.id + " does not link to its card.");
    if (items.some((i) => i && i.type === "Unit" && i.group === "international-conventions")) fail("search index still lists a unit in group international-conventions.");
  }
  const home = path.join(DIST, "index.html");
  if (fs.existsSync(home) && !/href="[^"]*\/chapters\/international-conventions\/"/.test(fs.readFileSync(home, "utf8"))) fail("home page has no link to the conventions look-up page.");
}

if (PDF) {
  const pdf = path.join(DIST, "print/international-conventions.pdf");
  if (!fs.existsSync(pdf)) fail("dist/print/international-conventions.pdf not found.");
  else if (fs.statSync(pdf).size < 20000) fail("dist/print/international-conventions.pdf looks empty (" + fs.statSync(pdf).size + " bytes).");
}

if (failures) { console.error("verify-conventions failed with " + failures + " error(s)."); process.exit(1); }
console.log("verify-conventions passed (" + EXPECTED_IDS.length + " conventions" + (BUILT ? ", built page checked" : "") + (PDF ? ", PDF checked" : "") + ").");
