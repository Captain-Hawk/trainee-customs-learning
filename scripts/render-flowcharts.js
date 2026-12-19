// scripts/render-flowcharts.js
// Draws every {% flowchart %} block in the unit files as an SVG at build time, so the charts
// show without any CDN, work offline in the PWA and print in the PDFs.
// Output: src/_data/flowchartSvgs.json  { "<sha1 of diagram>": "<svg ...>...</svg>" }
// Usage: node scripts/render-flowcharts.js [--force]
const fs = require("fs");
const path = require("path");
const matter = require("gray-matter");
const { chromium } = require("playwright");
const { extractFlowcharts, hashDiagram } = require("./lib/flowchart.js");

const ROOT = process.cwd();
// Read-only: unit files are never written by this script (verify-units checks that).
const UNITS_DIR = path.join(ROOT, "content", "units");
const OUT = path.join(ROOT, "src/_data/flowchartSvgs.json");
const MERMAID_JS = require.resolve("mermaid/dist/mermaid.min.js");
const FONT = path.join(ROOT, "node_modules/@fontsource-variable/public-sans/files/public-sans-latin-wght-normal.woff2");
const FORCE = process.argv.includes("--force");

const FONT_STACK = '"Public Sans Variable", "Public Sans", Arial, sans-serif';
const CONFIG = {
  startOnLoad: false,
  securityLevel: "strict",
  theme: "base",
  fontFamily: FONT_STACK,
  themeVariables: {
    fontFamily: FONT_STACK,
    fontSize: "16px",
    primaryColor: "#ffffff",
    primaryTextColor: "#0b0c0c",
    primaryBorderColor: "#1d70b8",
    secondaryColor: "#f3f2f1",
    tertiaryColor: "#ffffff",
    lineColor: "#0b0c0c",
    textColor: "#0b0c0c",
    edgeLabelBackground: "#fcfaf5"
  },
  flowchart: {
    htmlLabels: true,
    curve: "basis",
    useMaxWidth: true,
    nodeSpacing: 28,
    rankSpacing: 36,
    padding: 12,
    wrappingWidth: 230
  }
};

function walk(dir) {
  const out = [];
  if (!fs.existsSync(dir)) return out;
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, e.name);
    if (e.isDirectory()) out.push(...walk(full));
    else if (e.isFile() && e.name.endsWith(".md")) out.push(full);
  }
  return out;
}

function addSvgClass(svg) {
  return svg.replace(/^<svg\b([^>]*)>/, (whole, attrs) => {
    if (/\sclass="/.test(attrs)) return `<svg${attrs.replace(/\sclass="([^"]*)"/, ' class="$1 alc-flowchart__svg"')}>`;
    return `<svg class="alc-flowchart__svg"${attrs}>`;
  });
}

async function main() {
  const wanted = {};
  for (const file of walk(UNITS_DIR)) {
    const id = path.basename(file, ".md");
    for (const c of extractFlowcharts(matter(fs.readFileSync(file, "utf8")).content)) {
      wanted[hashDiagram(c.diagram)] = { diagram: c.diagram, where: id };
    }
  }
  const old = !FORCE && fs.existsSync(OUT) ? JSON.parse(fs.readFileSync(OUT, "utf8")) : {};
  const result = {};
  const todo = [];
  for (const [hash, item] of Object.entries(wanted)) {
    if (old[hash]) result[hash] = old[hash];
    else todo.push([hash, item]);
  }

  if (todo.length) {
    const fontCss = fs.existsSync(FONT)
      ? `@font-face { font-family: "Public Sans Variable"; font-weight: 100 900; src: url("data:font/woff2;base64,${fs
          .readFileSync(FONT)
          .toString("base64")}") format("woff2"); }`
      : "";
    const browser = await chromium.launch();
    const page = await browser.newPage({ viewport: { width: 900, height: 1200 } });
    await page.setContent(
      `<!doctype html><html><head><style>${fontCss} body { font-family: ${FONT_STACK}; font-size: 16px; }</style></head><body><span style="font-family:'Public Sans Variable'">Aa</span></body></html>`
    );
    await page.addScriptTag({ path: MERMAID_JS });
    await page.evaluate(async (cfg) => {
      await document.fonts.ready;
      window.mermaid.initialize(cfg);
    }, CONFIG);
    for (const [hash, item] of todo) {
      try {
        const svg = await page.evaluate(
          async ({ id, code }) => (await window.mermaid.render(id, code)).svg,
          { id: `fc-${hash.slice(0, 10)}`, code: item.diagram }
        );
        if (!/^<svg\b/.test(svg)) throw new Error("render did not return an <svg>");
        result[hash] = addSvgClass(svg);
      } catch (err) {
        await browser.close();
        console.error(`FAIL [render-flowcharts] ${item.where}: ${err.message}`);
        process.exit(1);
      }
    }
    await browser.close();
  }

  const sorted = {};
  for (const k of Object.keys(result).sort()) sorted[k] = result[k];
  fs.mkdirSync(path.dirname(OUT), { recursive: true });
  fs.writeFileSync(OUT, JSON.stringify(sorted, null, 1) + "\n");
  console.log(
    `render-flowcharts: ${Object.keys(sorted).length} chart(s), ${todo.length} drawn now, ${Object.keys(old).length - (Object.keys(sorted).length - todo.length)} stale removed.`
  );
}

main();
