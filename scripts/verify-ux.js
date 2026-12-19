// Static UX checks on dist/ and the stylesheet (see docs/ux-rules.md).
const fs = require("fs");
const path = require("path");
const DIST = path.join(process.cwd(), "dist");
const errors = [];
const fail = (m) => errors.push(m);

if (!fs.existsSync(path.join(process.cwd(), "docs/ux-rules.md"))) fail("docs/ux-rules.md is missing");

function walk(d, out = []) {
  for (const e of fs.readdirSync(d, { withFileTypes: true })) {
    const f = path.join(d, e.name);
    if (e.isDirectory()) walk(f, out); else if (f.endsWith(".html")) out.push(f);
  }
  return out;
}
let pages = 0, units = 0, toggles = 0;
for (const file of walk(DIST)) {
  const rel = path.relative(DIST, file).replace(/\\/g, "/");
  if (rel.startsWith("print/") || rel.startsWith("content/")) continue;
  const html = fs.readFileSync(file, "utf8");
  pages++;
  // one h1, no skipped heading level
  const heads = [...html.replace(/<script[\s\S]*?<\/script>/g, "").matchAll(/<h([1-6])\b/g)].map((m) => +m[1]);
  const h1s = heads.filter((h) => h === 1).length;
  if (h1s !== 1) fail(`${rel}: ${h1s} h1 elements (expected 1)`);
  for (let i = 1; i < heads.length; i++) if (heads[i] > heads[i - 1] + 1) { fail(`${rel}: heading level skipped (h${heads[i - 1]} then h${heads[i]})`); break; }
  // no tiny inline font sizes
  for (const m of html.matchAll(/style="[^"]*font-size:\s*(\d+(?:\.\d+)?)px/g)) if (+m[1] < 14) fail(`${rel}: inline font-size ${m[1]}px is below 14px`);
  // every details closed on load, summaries say what is inside
  for (const m of html.matchAll(/<details\b([^>]*)>\s*<summary[^>]*>([\s\S]*?)<\/summary>/g)) {
    toggles++;
    if (/\bopen\b/.test(m[1]) && !/data-conv-cat\b/.test(m[1])) fail(`${rel}: a details element is open on load`); // Prompt 19C: conventions categories are open on desktop by design
    const s = m[2].replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
    if (/alc-law-details/.test(m[1]) && !/^Read the law as it is(: .+)?$/.test(s)) fail(`${rel}: law toggle summary "${s}"`);
    if (/alc-answer-details/.test(m[1]) && s !== "Show the answer") fail(`${rel}: answer toggle summary "${s}"`);
    if (/alc-guide-details/.test(m[1]) && !/^Read the full rules and law \(\d+\)$/.test(s)) fail(`${rel}: guide toggle summary "${s}"`);
    if (/alc-fold-details/.test(m[1]) && !/^Show the full table \(\d+ rows\)$/.test(s)) fail(`${rel}: table toggle summary "${s}"`);
  }
  // unit page block order
  if (/^units\/[^/]+\/index\.html$/.test(rel)) {
    units++;
    const at = (re) => { const m = html.match(re); return m ? m.index : -1; };
    const seq = [
      ["in-short", at(/<section[^>]*id="in-short"/)],
      ["section groups", at(/<section[^>]*class="alc-sec-group"/)],
      ["limits", at(/<section[^>]*id="limits"/)],
      ["worked example", at(/<section[^>]*id="floor-case"/)],
      ["why", at(/<section[^>]*id="why-this-law-exists"/)],
      ["quick recall", at(/<section[^>]*id="quick-recall"/)]
    ].filter((x) => x[1] >= 0);
    for (let i = 1; i < seq.length; i++) if (seq[i][1] < seq[i - 1][1]) fail(`${rel}: ${seq[i][0]} appears before ${seq[i - 1][0]}`);
    if (!html.includes('id="in-short"')) fail(`${rel}: no In short`);
    for (const m of html.matchAll(/<section[^>]*id="law-([^"]+)"/g)) {
      const slug = m[1];
      const g = html.indexOf(`id="sec-${slug}"`), mean = html.indexOf(`id="meaning-${slug}"`), law = m.index;
      if (g < 0 || g > law) { fail(`${rel}: law block ${slug} is outside its section group`); continue; }
      if (mean >= 0 && mean > law) fail(`${rel}: law toggle ${slug} sits above its meaning`);
      const between = html.slice(Math.max(mean, g), law);
      if (/<section[^>]*id="sec-/.test(between.slice(10)) || /<section[^>]*id="law-/.test(between.slice(10))) fail(`${rel}: law toggle ${slug} is not right after its meaning`);
    }
  }
}
// stylesheet source: no italics, no uppercase text style outside badges
const scss = fs.readFileSync(path.join(process.cwd(), "src/styles/main.scss"), "utf8");
if (/font-style:\s*italic/.test(scss)) fail("main.scss uses italic text");
const badgeRule = /badge|tag/;
scss.split(/\n(?=[.#a-z@&\[])/).forEach((blk) => {
  if (/text-transform:\s*uppercase/.test(blk) && !badgeRule.test(blk.split("{")[0])) fail(`main.scss uses uppercase outside badges: ${blk.split("{")[0].trim().slice(0, 60)}`);
});
// passenger guide: no table inside topic toggles, brief card at most 6 lines, exactly one unit link per topic
const guide = fs.readFileSync(path.join(DIST, "chapters/passengers-and-crew/index.html"), "utf8");
const topics = [...guide.matchAll(/<div class="alc-guide-topic"[\s\S]*?(?=<div class="alc-guide-topic"|<p class="govuk-body govuk-!-margin-top-4">)/g)].map((m) => m[0]);
if (topics.length < 9) fail(`passenger guide: ${topics.length} topics (expected 9)`);
for (const t of topics) {
  const id = (t.match(/data-guide-topic="([^"]+)"/) || [, "?"])[1];
  if (/<table\b/.test(t)) fail(`passenger guide topic ${id}: contains a table`);
  const brief = (t.match(/data-guide-brief[\s\S]*?<\/div>/) || [""])[0];
  const lines = (brief.match(/<li\b/g) || []).length;
  if (!lines || lines > 6) fail(`passenger guide topic ${id}: brief card has ${lines} lines`);
  const links = (t.match(/href="[^"]*\/units\/[^"]+"/g) || []).length;
  if (links !== 1) fail(`passenger guide topic ${id}: ${links} unit links (expected exactly 1)`);
}
if (errors.length) {
  console.error(`FAIL [verify-ux] ${errors.length} error(s):`);
  [...new Set(errors)].slice(0, 40).forEach((e) => console.error("  - " + e));
  process.exit(1);
}
console.log(`verify-ux passed: ${pages} pages, ${units} unit pages in reading order, ${toggles} toggles closed on load, headings, passenger guide.`);
