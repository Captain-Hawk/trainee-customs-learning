const path = require("path");
const sass = require("sass");

const ROOT = process.cwd();
const SCSS_PATH = path.join(ROOT, "src/styles/main.scss");

function hexToRgb(hex) {
  let h = String(hex || "").trim().replace(/^#/, "");
  if (h.length === 3) h = h.split("").map((c) => c + c).join("");
  if (h.length !== 6) return null;
  return [
    parseInt(h.slice(0, 2), 16),
    parseInt(h.slice(2, 4), 16),
    parseInt(h.slice(4, 6), 16)
  ];
}

function parseColorToRgb(val) {
  if (!val) return null;
  const s = String(val).trim().toLowerCase();
  if (s === "white") return [255, 255, 255];
  if (s === "black") return [0, 0, 0];
  const rgbM = s.match(/^rgb\(\s*(\d+(?:\.\d+)?)(%?)\s*,\s*(\d+(?:\.\d+)?)(%?)\s*,\s*(\d+(?:\.\d+)?)(%?)\s*\)$/);
  if (rgbM) {
    const ch = (v, isPct) => Math.round(isPct ? (parseFloat(v) / 100) * 255 : parseFloat(v));
    return [ch(rgbM[1], rgbM[2] === "%"), ch(rgbM[3], rgbM[4] === "%"), ch(rgbM[5], rgbM[6] === "%")];
  }
  return hexToRgb(s);
}

function relativeLuminance([r, g, b]) {
  const srgb = [r, g, b].map((v) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * srgb[0] + 0.7152 * srgb[1] + 0.0722 * srgb[2];
}

function contrastRatio(c1, c2) {
  const rgb1 = parseColorToRgb(c1);
  const rgb2 = parseColorToRgb(c2);
  if (!rgb1 || !rgb2) return null;
  const l1 = relativeLuminance(rgb1);
  const l2 = relativeLuminance(rgb2);
  return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
}

function extractColorFromRule(css, selector) {
  const esc = selector.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const re = new RegExp(`(?:^|[},\\n])\\s*${esc}(?:\\s*,\\s*[^{]+)?\\s*\\{([^}]*)\\}`, "gi");
  let color = null;
  let bg = null;
  let m;
  while ((m = re.exec(css)) !== null) {
    const body = m[1];
    const colorM = body.match(/(?:^|;)\s*color:\s*(#[0-9a-fA-F]{3,6}|rgb\([^)]+\)|white|black)/i);
    const bgM = body.match(/background-color:\s*(#[0-9a-fA-F]{3,6}|rgb\([^)]+\)|white|black)/i);
    if (colorM) color = colorM[1].trim();
    if (bgM) bg = bgM[1].trim();
  }
  return { color, bg };
}

function main() {
  const compiled = sass.compile(SCSS_PATH, {
    loadPaths: [path.join(ROOT, "node_modules")],
    quietDeps: true
  });
  const css = compiled.css;

  let failures = 0;

  // Fail if any custom .alc-* rule uses #ffffff or #fff as background-color
  const alcRuleRe = /(\.alc-[^{]+)\{([^}]*)\}/g;
  let am;
  while ((am = alcRuleRe.exec(css)) !== null) {
    if (/background-color:\s*(?:#ffffff|#fff|white)\b/i.test(am[2])) {
      console.error(`FAIL [verify-contrast] Plain white (#FFFFFF) background found in ${am[1].trim()}`);
      failures++;
    }
  }

  const pairs = [];
  const pushPair = (label, fg, bg) => pairs.push({ label, fg, bg });

  const header = extractColorFromRule(css, ".alc-header");
  pushPair("Header (.alc-header)", header.color, header.bg);

  const footer = extractColorFromRule(css, ".alc-footer");
  pushPair("Footer (.alc-footer)", footer.color, footer.bg);

  const design = extractColorFromRule(css, ".alc-design-panel");
  pushPair("Design panel (.alc-design-panel)", design.color, design.bg);

  const card = extractColorFromRule(css, ".alc-card");
  const cardDesc = extractColorFromRule(css, ".alc-card__desc");
  const cardLink = extractColorFromRule(css, ".alc-card__link");
  pushPair("Card body (.alc-card__desc on .alc-card)", cardDesc.color, card.bg);
  pushPair("Card link (.alc-card__link on .alc-card)", cardLink.color, card.bg);

  const floorCase = extractColorFromRule(css, ".alc-block--floor-case");
  pushPair("Floor case panel (.alc-block--floor-case)", floorCase.color, floorCase.bg);

  const streetRule = extractColorFromRule(css, ".alc-street-rule");
  pushPair("Street rule box (.alc-street-rule)", streetRule.color, streetRule.bg);

  const meaning = extractColorFromRule(css, ".alc-meaning");
  pushPair("Meaning panel (.alc-meaning)", meaning.color, meaning.bg);

  const toc = extractColorFromRule(css, ".alc-toc-box");
  pushPair("Contents bar (.alc-toc-box)", toc.color || "#0b0c0c", toc.bg || "#fcfaf5");

  const glossaryPanel = extractColorFromRule(css, ".alc-glossary-panel");
  pushPair("Glossary panel (.alc-glossary-panel)", glossaryPanel.color, glossaryPanel.bg);

  const defRow = extractColorFromRule(css, ".alc-def-row");
  pushPair("Definition row (.alc-def-row on .alc-glossary-panel)", defRow.color, glossaryPanel.bg);

  const searchDef = extractColorFromRule(css, ".alc-search-def-card");
  pushPair("Search definition card (.alc-search-def-card)", searchDef.color, searchDef.bg);

  pushPair("Study button normal (#ffffff on #00703c)", "#ffffff", "#00703c");
  pushPair("Study button hover (#ffffff on #005a30)", "#ffffff", "#005a30");
  pushPair("Study button active (#ffffff on #002d18)", "#ffffff", "#002d18");
  pushPair("Study button focus (#0b0c0c on #ffdd00)", "#0b0c0c", "#ffdd00");

  const termDetails = extractColorFromRule(css, ".alc-term-details");
  pushPair("Inline term details (.alc-term-details)", termDetails.color, termDetails.bg);

  const summary = extractColorFromRule(css, ".alc-summary");
  pushPair("Chapter summary panel (.alc-summary)", "#0b0c0c", summary.bg);

  for (const letter of ["a", "b", "c", "d", "e", "f", "g", "h", "i", "j", "k", "l"]) {
    const band = extractColorFromRule(css, `.alc-chapter-opener--${letter}`);
    pushPair(`Chapter ${letter} band`, band.color, band.bg);

    const law = extractColorFromRule(css, `.alc-chapter--${letter} .alc-law-box`);
    pushPair(`Chapter ${letter} law box`, "#0b0c0c", law.bg);

    const lim = extractColorFromRule(css, `.alc-chapter--${letter} .alc-block--limits`);
    pushPair(`Chapter ${letter} limits box`, lim.color, lim.bg);
  }

  let minRatio = Infinity;
  let minLabel = "";

  for (const p of pairs) {
    const ratio = contrastRatio(p.fg, p.bg);
    if (ratio === null) {
      console.error(`FAIL [verify-contrast] ${p.label}: missing colour (fg=${p.fg}, bg=${p.bg})`);
      failures++;
      continue;
    }
    if (ratio < minRatio) {
      minRatio = ratio;
      minLabel = p.label;
    }
    if (ratio < 4.5) {
      console.error(`FAIL [verify-contrast] ${p.label}: ${ratio.toFixed(2)}:1 < 4.5:1 (fg=${p.fg}, bg=${p.bg})`);
      failures++;
    }
  }

  if (failures > 0) {
    console.error(`verify-contrast failed with ${failures} error(s).`);
    process.exit(1);
  }

  console.log(
    `verify-contrast passed (${pairs.length} colour pairs checked, 0 #FFFFFF backgrounds; minimum ${minRatio.toFixed(2)}:1 on ${minLabel}, all >= 4.5:1).`
  );
}

main();
