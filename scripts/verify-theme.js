// Playwright checks for light and dark mode: the switch, remembered choice, device setting, print stays light,
// axe contrast in dark on key pages, and the network-first service worker showing new text after a rebuild.
const fs = require("fs");
const path = require("path");
const { chromium } = require("playwright");
const AxeBuilder = require("@axe-core/playwright").default || require("@axe-core/playwright");
const { start, PREFIX } = require("./lib/serve-dist");

const PAGES = ["", "chapters/officers-powers/", "units/before-arrival-01/", "units/offences-seizure-and-penalties-04/", "units/passengers-and-crew-01/", "glossary/", "quick-reference/", "chapters/passengers-and-crew/"];
(async () => {
  const { server, base } = await start();
  const errors = [];
  const browser = await chromium.launch();
  const theme = (p) => p.evaluate(() => document.documentElement.dataset.theme);
  try {
    // 1. the switch changes the theme; 2. the choice survives a reload
    let ctx = await browser.newContext({ viewport: { width: 1280, height: 900 }, colorScheme: "light" });
    let page = await ctx.newPage();
    await page.goto(base);
    if ((await theme(page)) !== "light") errors.push("with a light device and nothing saved the page should open light");
    await page.click("[data-theme-toggle]");
    if ((await theme(page)) !== "dark") errors.push("the switch did not change to dark");
    if ((await page.getAttribute("[data-theme-toggle]", "aria-pressed")) !== "true") errors.push("aria-pressed should be true in dark");
    if (!/Light mode/.test(await page.textContent("[data-theme-toggle]"))) errors.push("label should read Light mode in dark");
    await page.reload();
    if ((await theme(page)) !== "dark") errors.push("the choice did not survive a reload");
    // 4. a dark page prints light (print media)
    await page.emulateMedia({ media: "print" });
    const printBg = await page.evaluate(() => getComputedStyle(document.body).backgroundColor);
    const printColor = await page.evaluate(() => getComputedStyle(document.querySelector("h1")).color);
    if (!/^rgb\((?:0|1[0-9]|2[0-9]), /.test(printColor) || /^rgb\((?:2[0-4][0-9]|1[0-9][0-9]),/.test(printBg)) errors.push(`print of a dark page is not light (background ${printBg}, heading ${printColor})`);
        const pdf = await page.pdf({ format: "A4" });
    if (pdf.length < 1000) errors.push("page.pdf() of a dark page produced nothing");
    await page.emulateMedia({ media: "screen" });
    // dark axe on key pages
    for (const u of PAGES) {
      await page.goto(base + u);
            const res = await new AxeBuilder({ page }).withRules(["color-contrast"]).analyze();
      for (const v of res.violations) errors.push(`dark ${u || "home"}: ${v.id} on ${v.nodes.length} node(s): ${v.nodes[0].html.slice(0, 120)}`);
    }
    await ctx.close();
    // 3. nothing saved and the device says dark: opens dark
    ctx = await browser.newContext({ colorScheme: "dark" });
    page = await ctx.newPage();
    await page.goto(base);
    if ((await theme(page)) !== "dark") errors.push("with a dark device and nothing saved the page should open dark");
    await ctx.close();
    // 7b. network-first: changed text shows after a reload
    ctx = await browser.newContext({ serviceWorkers: "allow" });
    page = await ctx.newPage();
    await page.goto(base);
    await page.waitForTimeout(3000);
    await page.reload();
    const file = path.join(process.cwd(), "dist/glossary/index.html");
    const original = fs.readFileSync(file, "utf8");
    try {
      fs.writeFileSync(file, original.replace("</main>", "<p id=\"alc-sw-probe\">new deploy text</p></main>"));
      await page.goto(base + "glossary/");
      await page.goto(base + "glossary/");
      if (!(await page.locator("#alc-sw-probe").count())) errors.push("after a rebuild a reload still shows the old page (service worker is not network-first)");
    } finally {
      fs.writeFileSync(file, original);
    }
    await ctx.close();
  } catch (e) {
    errors.push("browser test crashed: " + e.message.split("\n")[0]);
  }
  await browser.close();
  server.close();
  if (errors.length) {
    console.error(`FAIL [verify-theme] ${errors.length} problem(s):`);
    for (const e of errors) console.error("  - " + e);
    process.exit(1);
  }
  console.log("verify-theme passed: switch, remembered choice, device setting, light print, dark contrast on " + PAGES.length + " pages, network-first service worker.");
})();
