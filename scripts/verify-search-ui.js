// Drives the built site in a real browser: autocomplete, Enter, results, and home page search.
const http = require("http");
const fs = require("fs");
const path = require("path");
const { chromium } = require("playwright");

const DIST = path.join(process.cwd(), "dist");
const PREFIX = "/trainee-customs-learning/";
const TYPES = { ".html": "text/html", ".js": "text/javascript", ".json": "application/json", ".css": "text/css", ".svg": "image/svg+xml", ".woff2": "font/woff2", ".webmanifest": "application/manifest+json" };

const server = http.createServer((req, res) => {
  let p = decodeURIComponent(req.url.split("?")[0]);
  if (!p.startsWith(PREFIX)) { res.writeHead(404); return res.end(); }
  p = p.slice(PREFIX.length);
  let f = path.join(DIST, p);
  if (fs.existsSync(f) && fs.statSync(f).isDirectory()) f = path.join(f, "index.html");
  if (!fs.existsSync(f)) { res.writeHead(404); return res.end("not found"); }
  res.writeHead(200, { "Content-Type": TYPES[path.extname(f)] || "application/octet-stream" });
  fs.createReadStream(f).pipe(res);
});

(async () => {
  await new Promise((r) => server.listen(0, r));
  const base = `http://localhost:${server.address().port}${PREFIX}`;
  const errors = [];
  let browser;
  try {
    browser = await chromium.launch();
    const page = await browser.newPage();
    page.on("console", (m) => process.env.DBG && console.log("C", m.text()));
    page.on("pageerror", (e) => errors.push("page error: " + e.message));

    // 1. header box: type "allo", dropdown shows "allowance", Enter lands on results
    await page.goto(base + "glossary/");
    const hdr = page.locator("#alc-header-search-input");
    await hdr.click();
    await hdr.pressSequentially("allo", { delay: 40 });
    await page.waitForSelector(".alc-suggest:not([hidden]) [role=option]", { timeout: 15000 });
    const opts = await page.locator(".alc-suggest:not([hidden]) [role=option]").allTextContents();
    if (!opts.some((o) => /allowance/i.test(o))) errors.push(`autocomplete for "allo" gave: ${opts.join(" | ")}`);
    if ((await hdr.getAttribute("role")) !== "combobox" || (await hdr.getAttribute("aria-expanded")) !== "true") errors.push("header search is not an expanded combobox");
    await hdr.press("Enter");
    await page.waitForURL(/\?q=/, { timeout: 15000 });
    await page.waitForSelector("#alc-search-results .alc-search__item", { timeout: 15000 });
    const n = await page.locator("#alc-search-results .alc-search__item").count();
    if (!n) errors.push("no results after Enter on header search");

    // 2. home page: "airport allowance", first result lands on the guide
    await page.goto(base);
    const big = page.locator("#alc-search-input");
    await big.pressSequentially("airport allowance", { delay: 20 });
    await page.waitForSelector("#alc-search-results .alc-search__item a", { timeout: 15000 });
    const first = page.locator("#alc-search-results .alc-search__item a").first();
    const title = await first.textContent();
    await first.click();
    await page.waitForLoadState("load");
    if (!/passengers-and-crew/.test(page.url())) errors.push(`first result for "airport allowance" went to ${page.url()} (${title})`);
    if (!/#guide|#topic-/.test(page.url())) errors.push(`first result did not land on the guide anchor: ${page.url()}`);

    // 3. shared URL reloads the search
    await page.goto(base + "?q=seize%20vehicle");
    await page.waitForSelector("#alc-search-results .alc-search__item", { timeout: 15000 });
    if ((await page.inputValue("#alc-search-input")) !== "seize vehicle") errors.push("?q= did not fill the search box");
  } catch (e) {
    errors.push("browser test crashed: " + e.message);
  } finally {
    if (browser) await browser.close();
    server.close();
  }
  if (errors.length) { console.error("FAIL [verify-search-ui]\n  - " + errors.join("\n  - ")); process.exit(1); }
  console.log('verify-search-ui passed: "allo" dropdown, Enter to results, "airport allowance" first result lands on the guide, ?q= reloads.');
})();
