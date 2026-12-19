const path = require("path");
const { chromium } = require("playwright");
const { start } = require("./lib/serve-dist");
(async () => {
  const { server, base } = await start();
  const browser = await chromium.launch();
  for (const [w, tag] of [[1280, "desktop"], [390, "phone"]]) {
    const page = await browser.newPage({ viewport: { width: w, height: 900 } });
    for (const [url, name] of [["chapters/consumer-protection-goods/", "consumer-protection-chapter"], ["units/consumer-protection-goods-02/", "consumer-protection-goods-02"]]) {
      await page.goto(base + url); await page.waitForLoadState("load");
      await page.screenshot({ path: path.join("screenshots", `${name}-${tag}.png`), fullPage: true });
      const ov = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1);
      console.log(name, tag, "overflow:", ov);
    }
  }
  await browser.close(); server.close();
})();
