const fs = require("fs");
const path = require("path");

const ROOT = process.cwd();
const DIST = path.join(ROOT, "dist");
const GROUPS = JSON.parse(fs.readFileSync(path.join(ROOT, "src/_data/groups.json"), "utf8"));

function main() {
  if (!fs.existsSync(DIST)) {
    console.error("FAIL [verify-study-buttons] dist/ directory not found.");
    process.exit(1);
  }

  let failures = 0;
  let chaptersChecked = 0;
  let buttonsChecked = 0;
  let unitsChecked = 0;
  const fail = (msg) => {
    console.error(`FAIL [verify-study-buttons] ${msg}`);
    failures++;
  };

  // 1. Check index.html welcome text
  const indexHtml = fs.readFileSync(path.join(DIST, "index.html"), "utf8");
  const posTitle = indexHtml.indexOf("Customs Legislation Repository");
  const posH1 = indexHtml.indexOf("What do you want to learn today?");
  if (posTitle === -1 || posH1 === -1 || posTitle > posH1) {
    fail("index.html must contain \"Customs Legislation Repository\" before \"What do you want to learn today?\"");
  }
  const p1 = "This reference is built on how the brain learns best. Each unit is a small step, so it doesn't overload you (cognitive load). Worked examples apply the law to everyday situations, words come with flowcharts (dual coding), and short questions help you recall what you learned (retrieval practice).";
  const p2 = "It follows the goods, from the moment they arrive in Mauritius through every procedure that applies, and everything that can happen in between, such as warehousing, drawback, seizure and appeal.";
  if (!indexHtml.includes(p1)) fail("index.html missing first welcome paragraph verbatim");
  if (!indexHtml.includes(p2)) fail("index.html missing second welcome paragraph verbatim");

  // 2. Check every chapter page
  for (const g of GROUPS) {
    const chPath = path.join(DIST, "chapters", g.slug, "index.html");
    if (!fs.existsSync(chPath)) continue;
    chaptersChecked++;
    const html = fs.readFileSync(chPath, "utf8");

    const cards = [...html.matchAll(/<div class="alc-chapter-unit-card\b[^>]*>([\s\S]*?)<\/div>\s*<\/div>/gi)];
    const btns = [...html.matchAll(/<a\b[^>]*class="[^"]*\balc-study-button\b[^"]*"[^>]*href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/gi)];

    if (btns.length !== cards.length) {
      fail(`chapter ${g.slug}: ${btns.length} .alc-study-button links != ${cards.length} unit cards`);
    }

    for (const c of cards) {
      if (/\balc-study-button\b/.test(c[0])) {
        fail(`chapter ${g.slug}: .alc-study-button found inside .alc-chapter-unit-card`);
      }
      if (/>\s*Start\s*</i.test(c[0])) {
        fail(`chapter ${g.slug}: old "Start" link still present inside unit card`);
      }
    }

    for (const b of btns) {
      buttonsChecked++;
      const href = b[1];
      const text = b[2].replace(/<[^>]+>/g, "").trim();
      if (text !== "Study this unit") {
        fail(`chapter ${g.slug}: button text is "${text}", expected "Study this unit"`);
      }
      const m = href.match(/\/units\/([^/"]+)\/?$/);
      if (!m || !fs.existsSync(path.join(DIST, "units", m[1], "index.html"))) {
        fail(`chapter ${g.slug}: button href "${href}" does not point to an existing unit page`);
      }
    }
  }

  // 3. Check every unit page has two .govuk-back-link elements pointing to its chapter (or "/" for group m)
  const unitsDir = path.join(DIST, "units");
  for (const d of fs.readdirSync(unitsDir, { withFileTypes: true })) {
    if (!d.isDirectory()) continue;
    const uPath = path.join(unitsDir, d.name, "index.html");
    if (!fs.existsSync(uPath)) continue;
    unitsChecked++;
    const html = fs.readFileSync(uPath, "utf8");
    const groupMatch = html.match(/data-unit-group="([^"]+)"/);
    const groupSlug = groupMatch ? groupMatch[1] : "";
    const g = GROUPS.find((x) => x.slug === groupSlug);
    const backLinks = [...html.matchAll(/<a\b[^>]*class="[^"]*\bgovuk-back-link\b[^"]*"[^>]*href="([^"]+)"[^>]*>/gi)];
    if (backLinks.length !== 2) {
      fail(`unit ${d.name}: found ${backLinks.length} .govuk-back-link elements (expected 2)`);
      continue;
    }
    for (const bl of backLinks) {
      const href = bl[1];
      if (!g || g.letter === "m") {
        if (!href.endsWith("/")) fail(`unit ${d.name}: group m back link "${href}" should point to home`);
      } else {
        if (!href.includes(`/chapters/${g.slug}/`)) {
          fail(`unit ${d.name}: back link "${href}" does not point to /chapters/${g.slug}/`);
        }
      }
    }
  }

  if (failures > 0) {
    console.error(`verify-study-buttons failed with ${failures} error(s).`);
    process.exit(1);
  }
  console.log(
    `verify-study-buttons passed (${chaptersChecked} chapters, ${buttonsChecked} Study this unit buttons, ${unitsChecked} units with 2 back links each, welcome text verified).`
  );
}

main();
