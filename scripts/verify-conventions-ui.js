// Prompt 19C: Playwright checks for the conventions tiles, the new entries, and dark-mode contrast of search and tiles.
const { chromium } = require("playwright");
const { start } = require("./lib/serve-dist");

function lum(rgb) {
  const [r, g, b] = rgb.map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
const ratio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
// colour of the element and the first non-transparent background above it
const probe = (sel) => `(() => {
  const el = document.querySelector(${JSON.stringify(sel)}); if (!el) return null;
  const parse = (s) => { const m = s.match(/rgba?\\(([^)]+)\\)/); if (!m) return null; const p = m[1].split(/[ ,\\/]+/).filter(Boolean).map(Number); return { c: p.slice(0, 3), a: p.length > 3 ? p[3] : 1 }; };
  let bg = null, n = el; while (n) { const v = parse(getComputedStyle(n).backgroundColor); if (v && v.a > 0.5) { bg = v.c; break; } n = n.parentElement; }
  const fg = parse(getComputedStyle(el).color);
  return { bg: bg || [255, 255, 255], fg: fg ? fg.c : [0, 0, 0] };
})()`;

(async () => {
  const { server, base } = await start();
  const errors = [];
  const browser = await chromium.launch();
  const conv = base + "chapters/international-conventions/";
  try {
    // phone: everything closed at load
    let ctx = await browser.newContext({ viewport: { width: 390, height: 800 } });
    let page = await ctx.newPage();
    await page.goto(conv);
    const phone = await page.evaluate(() => ({
      tiles: document.querySelectorAll("details.alc-conv-tile").length,
      openTiles: document.querySelectorAll("details.alc-conv-tile[open]").length,
      openCats: document.querySelectorAll("details.alc-conv-cat[open]").length,
      scrollW: document.documentElement.scrollWidth
    }));
    if (phone.tiles < 38) errors.push(`expected at least 38 tiles, found ${phone.tiles}`);
    if (phone.openTiles !== 0) errors.push(`390px: ${phone.openTiles} tiles open at load`);
    if (phone.openCats !== 0) errors.push(`390px: ${phone.openCats} categories open at load`);
    if (phone.scrollW > 391) errors.push(`390px: page scrolls sideways (${phone.scrollW}px)`);
    await page.click("details.alc-conv-cat > summary");
    await page.click("details.alc-conv-cat[open] details.alc-conv-tile > summary");
    if (!(await page.isVisible("details.alc-conv-tile[open] a[href^='https']"))) errors.push("390px: opening a tile does not show its Sources link");
    await ctx.close();

    // desktop: 3 per row, hash opens a tile, filter
    ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
    page = await ctx.newPage();
    await page.goto(conv);
    const tops = await page.$$eval("details.alc-conv-cat:first-of-type .alc-conv-tile", (els) => els.slice(0, 4).map((e) => Math.round(e.getBoundingClientRect().top)));
    if (!(tops[0] === tops[1] && tops[1] === tops[2] && tops[3] > tops[2])) errors.push(`1280px: tiles not 3 per row (tops ${tops.join(",")})`);
    if ((await page.$$("details.alc-conv-cat:not([open])")).length) errors.push("1280px: a category is closed at load");
    for (const id of ["arusha", "safe-framework"]) {
      await page.goto(conv + "#conv-" + id);
      await page.waitForTimeout(200);
      if (!(await page.$eval("#conv-" + id, (e) => e.open))) errors.push(`#conv-${id} did not open its tile`);
    }
    await page.goto(conv);
    await page.fill("[data-convention-filter]", "Arusha");
    const shown = await page.$$eval("details.alc-conv-tile:not([hidden])", (els) => els.map((e) => e.id));
    if (shown.join() !== "conv-arusha") errors.push(`filter "Arusha" shows ${shown.join(", ") || "nothing"}`);
    await ctx.close();

    // dark mode: search suggestions, results, tiles, a unit page
    ctx = await browser.newContext({ viewport: { width: 1280, height: 900 }, colorScheme: "dark" });
    page = await ctx.newPage();
    await page.goto(base);
    if ((await page.evaluate(() => document.documentElement.dataset.theme)) !== "dark") await page.click("[data-theme-toggle]");
    const check = async (label, sel) => {
      const r = await page.evaluate(probe(sel));
      if (!r) { errors.push(`dark: ${label} (${sel}) not found`); return; }
      if (lum(r.bg) >= 0.2) errors.push(`dark: ${label} background is light (luminance ${lum(r.bg).toFixed(2)})`);
      if (ratio(r.fg, r.bg) < 4.5) errors.push(`dark: ${label} contrast ${ratio(r.fg, r.bg).toFixed(2)}:1`);
    };
    await page.fill("#alc-header-search-input", "smuggling");
    await page.waitForSelector(".alc-suggest__option", { timeout: 5000 }).catch(() => errors.push("dark: no suggestion list for smuggling in the header search"));
    await check("header suggestion list", ".alc-suggest");
    await check("header suggestion option", ".alc-suggest__option");
    await page.fill("#alc-search-input", "smuggling");
    await page.press("#alc-search-input", "Enter");
    await page.waitForTimeout(500);
    await check("search page box", "#alc-search-input");
    await check("search results", ".alc-search-group");
    await page.goto(conv);
    await page.click("details.alc-conv-cat > summary").catch(() => {});
    await check("conventions tile", "details.alc-conv-tile");
    await check("conventions tile title", ".alc-conv-tile__title");
    await page.goto(base + "units/drugs-and-smuggling-01/");
    await check("unit page text", "main .govuk-body, main li");
    await check("unit page law box", ".alc-law-box");
    await ctx.close();
  } finally {
    await browser.close();
    server.close();
  }
  if (errors.length) { console.error("FAIL [verify-conventions-ui]\n  - " + errors.join("\n  - ")); process.exit(1); }
  console.log("verify-conventions-ui passed: tiles closed on phones, 3 per row at 1280px, hash links open tiles, filter works, dark search and tiles readable.");
})();
