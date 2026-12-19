const fs = require("fs");
const path = require("path");
const matter = require("gray-matter");

const ROOT = process.cwd();
const UNITS_DIR = path.join(ROOT, "content/units");
const DIST_UNITS_DIR = path.join(ROOT, "dist/units");

function walkMarkdown(dir) {
  const results = [];
  if (!fs.existsSync(dir)) return results;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) results.push(...walkMarkdown(full));
    else if (entry.isFile() && entry.name.endsWith(".md")) results.push(full);
  }
  return results;
}

function decodeHtml(str) {
  return String(str || "")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'");
}

function normSource(str) {
  return String(str || "")
    .split(/\r?\n/)
    .filter((line) => !/^\s*\d+(?:\s+\d+)*\s*$/.test(line))
    .join(" ")
    .replace(/ ,/g, ",")
    .replace(/\s+/g, " ")
    .trim();
}

function normRendered(html) {
  const stripped = String(html || "")
    .replace(/<summary class="alc-law-sub__summary">[\s\S]*?<\/summary>/gi, " ")
    .replace(/<button[^>]*data-law-sub-toggle[^>]*>[\s\S]*?<\/button>/gi, " ");
  return decodeHtml(stripped.replace(/<[^>]+>/g, " "))
    .replace(/\s+/g, " ")
    .trim();
}

function main() {
  if (!fs.existsSync(DIST_UNITS_DIR)) {
    console.log("verify-law-render: dist/units not built yet (run after eleventy).");
    return;
  }

  let checked = 0;
  let failures = 0;

  for (const file of walkMarkdown(UNITS_DIR)) {
    const parsed = matter(fs.readFileSync(file, "utf8"));
    const data = parsed.data || {};
    if (data.status === "draft" || data.group === "international-conventions") continue;
    const unitId = data.id || path.basename(file, ".md");
    const htmlPath = path.join(DIST_UNITS_DIR, unitId, "index.html");
    if (!fs.existsSync(htmlPath)) {
      console.error(`FAIL [verify-law-render] Missing rendered HTML for ${unitId}`);
      failures++;
      continue;
    }

    const srcLawRe = /\{%\s*law\s+([^%]*?)%\}([\s\S]*?)\{%\s*endlaw\s*%\}/gi;
    const srcBlocks = [];
    let sm;
    while ((sm = srcLawRe.exec(parsed.content)) !== null) {
      const args = [...sm[1].matchAll(/"([^"]*)"/g)].map((x) => x[1]);
      srcBlocks.push({ section: args[1] || "", norm: normSource(sm[2]) });
    }

    const html = fs.readFileSync(htmlPath, "utf8");
    const renLawRe = /<div class="alc-law-box"[^>]*data-section="([^"]*)"[^>]*>([\s\S]*?)<\/div>\s*<p class="alc-law-source">/gi;
    const renBlocks = [];
    let rm;
    while ((rm = renLawRe.exec(html)) !== null) {
      renBlocks.push({ section: rm[1], norm: normRendered(rm[2]) });
    }

    if (srcBlocks.length !== renBlocks.length) {
      console.error(
        `FAIL [verify-law-render] ${unitId}: source has ${srcBlocks.length} law blocks, rendered has ${renBlocks.length}`
      );
      failures++;
      continue;
    }

    for (let i = 0; i < srcBlocks.length; i++) {
      checked++;
      if (srcBlocks[i].norm !== renBlocks[i].norm) {
        let pos = 0;
        while (pos < srcBlocks[i].norm.length && srcBlocks[i].norm[pos] === renBlocks[i].norm[pos]) pos++;
        console.error(
          `FAIL [verify-law-render] ${unitId} (${srcBlocks[i].section}): differs at pos ${pos}\n  SRC: ...${srcBlocks[i].norm.slice(Math.max(0, pos - 20), pos + 40)}...\n  REN: ...${renBlocks[i].norm.slice(Math.max(0, pos - 20), pos + 40)}...`
        );
        failures++;
      }
    }
  }

  if (failures > 0) {
    console.error(`verify-law-render failed with ${failures} error(s).`);
    process.exit(1);
  }

  console.log(`verify-law-render passed (${checked} rendered law block(s) matched source verbatim).`);
}

main();
