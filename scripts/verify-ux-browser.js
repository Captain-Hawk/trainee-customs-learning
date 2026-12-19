// Browser UX checks (Playwright + axe): no sideways scroll, 44px tap targets, Open all, On this page opens law, axe.
const { chromium } = require("playwright");
const AxeBuilder = require("@axe-core/playwright").default || require("@axe-core/playwright");
const { start } = require("./lib/serve-dist");
const PAGES = [
  ["home", ""], ["chapter", "chapters/foundations/"], ["unit before-arrival-01", "units/before-arrival-01/"],
  ["unit passengers-and-crew-01", "units/passengers-and-crew-01/"], ["passenger guide", "chapters/passengers-and-crew/"],
  ["quick reference", "quick-reference/"], ["glossary", "glossary/"], ["search airport allowance", "?q=airport%20allowance"]
];
(async () => {
  const { server, base } = await start();
  const errors = [];
  const browser = await chromium.launch();
  let axeCount = 0, tapCount = 0;
  for (const w of [320, 375, 1280]) {
    const ctx = await browser.newContext({ viewport: { width: w, height: 800 } });
    const page = await ctx.newPage();
    for (const [name, url] of PAGES) {
      await page.goto(base + url);
      await page.waitForLoadState("load");
      if (/\?q=/.test(url)) await page.waitForSelector("#alc-search-results .alc-search__item", { timeout: 15000 });
      const tag = `${name} @${w}px`;
      const over = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      if (over > 1) errors.push(`${tag}: sideways scroll (${over}px wider than the screen)`);
      const small = await page.evaluate(() => {
        const out = [];
        document.querySelectorAll("button, summary, .alc-header__nav-link, input:not([type=hidden]), .govuk-pagination__link").forEach((el) => {
          const r = el.getBoundingClientRect();
          const cs = getComputedStyle(el);
          if (!r.width || !r.height || cs.visibility === "hidden" || cs.display === "none" || el.closest("[hidden]")) return;
          if (r.height < 43.5 || r.width < 43.5) out.push(`${el.tagName.toLowerCase()} "${(el.textContent || el.placeholder || "").trim().slice(0, 30)}" ${Math.round(r.width)}x${Math.round(r.height)}`);
        });
        return out;
      });
      tapCount++;
      if (small.length) errors.push(`${tag}: tap targets under 44px: ${[...new Set(small)].slice(0, 4).join("; ")}`);
      const res = await new AxeBuilder({ page }).analyze();
      axeCount++;
      const bad = res.violations.filter((v) => v.impact === "serious" || v.impact === "critical");
      for (const v of bad) errors.push(`${tag}: axe ${v.impact} ${v.id} (${v.nodes.length} nodes): ${v.nodes[0].target.join(" ")}`);
    }
    if (w !== 320) {
      // Open all opens every details on a unit page
      await page.goto(base + "units/before-arrival-01/");
      await page.click("[data-unit-toggle-all]");
      const closed = await page.evaluate(() => Array.from(document.querySelectorAll(".alc-unit-content details")).filter((d) => !d.open).length);
      if (closed) errors.push(`unit @${w}px: Open all left ${closed} toggles closed`);
      // On this page link to a law block opens it
      await page.goto(base + "units/before-arrival-01/");
      if (w < 1020) await page.click(".alc-mobile-contents summary");
      const sel = w < 1020 ? ".alc-mobile-contents a[href='#law-s-16b']" : "[data-alc-toc] a[href='#law-s-16b']";
      await page.click(sel);
      await page.waitForTimeout(300);
      const opened = await page.evaluate(() => { const d = document.querySelector("#law-s-16b details"); return !!(d && d.open); });
      if (!opened) errors.push(`unit @${w}px: On this page link did not open the law toggle`);
    }
    await ctx.close();
  }
  await browser.close();
  server.close();
  if (errors.length) { console.error(`FAIL [verify-ux-browser] ${errors.length} problem(s):\n  - ` + [...new Set(errors)].slice(0, 60).join("\n  - ")); process.exit(1); }
  console.log(`verify-ux-browser passed: ${PAGES.length} pages at 320, 375 and 1280px, ${tapCount} tap-target scans, ${axeCount} axe scans with 0 serious or critical violations, Open all and On this page links.`);
})();
