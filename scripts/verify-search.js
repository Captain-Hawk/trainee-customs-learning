// Loads dist/search-index.json with the same MiniSearch settings as the site and checks the required queries.
const fs = require("fs");
const path = require("path");
const MiniSearch = require("minisearch");
const core = require("../src/assets/search-core.js");

const file = path.join(process.cwd(), "dist", "search-index.json");
if (!fs.existsSync(file)) { console.error("FAIL [verify-search] dist/search-index.json missing. Run the build first."); process.exit(1); }
const idx = JSON.parse(fs.readFileSync(file, "utf8"));
const ms = new MiniSearch(core.miniOptions());
ms.addAll(idx.docs);

const isGuide = (r) => /passengers-and-crew/.test(r.url) && (r.group === "Allowances" || /passengers-and-crew-0/.test(r.url));
const tests = [
  ["airport", (r) => isGuide(r)],
  ["airport allowance", (r) => r.group === "Allowances"],
  ["allowance airport", (r) => r.group === "Allowances"],
  ["allow", (r) => r.group === "Allowances" || /allowance/i.test(r.title)],
  ["passeng", (r) => /passenger/i.test(r.title + r.url + r.chapter)],
  ["alcohol", (r) => r.group === "Allowances" && /alcohol|tobacco/i.test(r.title + r.heading)],
  ["booze", (r) => r.group === "Allowances" && /alcohol|tobacco/i.test(r.title + r.heading)],
  ["156", (r) => /156/.test(r.refs) && /(drugs-and-smuggling-01|quick-reference)/.test(r.url), (r) => /156a/.test(r.refs) && !/(^|\s)156(\s|$)/.test(r.refs)],
  ["seize vehicle", (r) => /seiz|forfeit/i.test(r.title + r.heading + r.text)],
  ["warehous", (r) => /warehousing/.test(r.url)],
  ["rodrigues", (r) => r.group === "Allowances" && /rodrigues/i.test(r.title + r.heading + r.text)],
  ["proper officer", (r) => r.kind === "Definition" && /proper officer/i.test(r.title)],
  ["cannabis", (r) => /drugs-and-smuggling/.test(r.url)],
  ["heroin", (r) => /drugs-and-smuggling/.test(r.url)],
  ["body concealment", (r) => /drugs-and-smuggling/.test(r.url)],
  ["controlled delivery", (r) => /drugs-and-smuggling-(01|02|09)|drugs-and-smuggling\/$/.test(r.url)],
  ["dangerous drug", (r) => /drugs-and-smuggling|glossary/.test(r.url)],
  ["precursor", (r) => /drugs-and-smuggling-05|glossary|drugs-and-smuggling\/$/.test(r.url)],
  ["Arusha", (r) => /#conv-arusha/.test(r.url)],
  ["integrity", (r) => /#conv-arusha/.test(r.url) || /integrity/i.test(r.title)],
  ["good governance", (r) => /#conv-arusha/.test(r.url)],
  ["SAFE Framework", (r) => /#conv-safe-framework/.test(r.url)],
  ["AEO", (r) => /#conv-safe-framework/.test(r.url)],
  ["Authorized Economic Operator", (r) => /#conv-safe-framework/.test(r.url)],
  ["allowence", (r) => r.group === "Allowances" || /allowance/i.test(r.title)]
];
let failed = 0;
const lines = [];
for (const [q, ok, bad] of tests) {
  const { results } = core.runSearch(ms, q, idx.synonyms);
  const top = results.slice(0, 3);
  const pass = top.some(ok) && !(bad && bad(top[0]));
  if (!pass) failed++;
  lines.push(`${pass ? "ok  " : "FAIL"} "${q}" -> ${top[0] ? top[0].title.slice(0, 70) + " [" + top[0].url + "]" : "(none)"}`);
}
// every word must match unless nothing matches all of them
const strict = core.runSearch(ms, "airport zzzzqq", idx.synonyms);
if (!strict.fallback && strict.results.length) { failed++; lines.push('FAIL "airport zzzzqq" should fall back to OR'); }
console.log(lines.join("\n"));
if (failed) { console.error(`FAIL [verify-search] ${failed} query check(s) failed`); process.exit(1); }
console.log(`verify-search passed: ${tests.length} queries checked over ${idx.docs.length} documents.`);
