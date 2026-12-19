// Usage: node scripts/ux-measure.js before|after  -> audit/ux/<name>/*.jpg and audit/ux/<name>.json (page heights, toggles closed)
const fs = require("fs");
const path = require("path");
const { chromium } = require("playwright");
const { start } = require("./lib/serve-dist");
const name = process.argv[2] || "after";
const PAGES = [
  ["home", ""], ["chapter", "chapters/foundations/"], ["unit-before-arrival-01", "units/before-arrival-01/"],
  ["unit-passengers-and-crew-01", "units/passengers-and-crew-01/"], ["passenger-guide", "chapters/passengers-and-crew/"],
  ["quick-reference", "quick-reference/"], ["glossary", "glossary/"], ["search-airport-allowance", "?q=airport%20allowance"]
];
(async () => {
  const { server, base } = await start();
  const out = path.join(process.cwd(), "audit/ux", name);
  fs.mkdirSync(out, { recursive: true });
  const heights = {};
  const browser = await chromium.launch();
  for (const [w, label] of [[1280, "1280"], [375, "375"]]) {
    const page = await browser.newPage({ viewport: { width: w, height: 900 } });
    for (const [id, url] of PAGES) {
      await page.goto(base + url);
      await page.waitForLoadState("load");
      if (/\?q=/.test(url)) await page.waitForSelector("#alc-search-results .alc-search__item", { timeout: 15000 }).catch(() => {});
      const h = await page.evaluate(() => document.documentElement.scrollHeight);
      heights[`${id}@${label}`] = h;
      const file = path.join(out, `${id}-${label}.jpg`);
      try {
        await page.screenshot({ path: file, fullPage: true, type: "jpeg", quality: 35 });
      } catch (e) {
        await page.screenshot({ path: file, type: "jpeg", quality: 35, fullPage: true, clip: { x: 0, y: 0, width: w, height: Math.min(h, 12000) } });
      }
    }
    await page.close();
  }
  await browser.close();
  server.close();
  fs.writeFileSync(path.join(process.cwd(), "audit/ux", name + ".json"), JSON.stringify(heights, null, 2));
  console.log(heights);
})();
