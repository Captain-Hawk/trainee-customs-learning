const fs = require("fs");
const path = require("path");

const ROOT = process.cwd();
const EXPECTED_FOOTER = "Customs Legislation Repository. Developed by Koogen Vencatasawmy.";
const TEXT_EXTS = new Set([
  ".njk", ".html", ".js", ".json", ".md", ".txt", ".svg",
  ".webmanifest", ".css", ".scss", ".csv", ".xml"
]);

function walkTextFiles(dir) {
  const out = [];
  if (!fs.existsSync(dir)) return out;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      out.push(...walkTextFiles(full));
    } else if (entry.isFile() && TEXT_EXTS.has(path.extname(entry.name).toLowerCase())) {
      out.push(full);
    }
  }
  return out;
}

function main() {
  let failures = 0;
  let filesScanned = 0;
  const fail = (msg) => {
    console.error(`FAIL [verify-rename] ${msg}`);
    failures++;
  };

  const dirsToScan = [
    path.join(ROOT, "src"),
    path.join(ROOT, "content")
  ];
  const distDir = path.join(ROOT, "dist");
  const hasDist = fs.existsSync(distDir);
  if (hasDist) dirsToScan.push(distDir);

  for (const dir of dirsToScan) {
    for (const file of walkTextFiles(dir)) {
      filesScanned++;
      const rel = path.relative(ROOT, file);
      const text = fs.readFileSync(file, "utf8");
      if (/\baditee\b/i.test(text) || /aditee's/i.test(text) || /aditees-learning-corner/i.test(text)) {
        fail(`${rel}: contains "Aditee"`);
      }
      if (/learning corner/i.test(text)) {
        fail(`${rel}: contains "Learning Corner"`);
      }
    }
  }

  // Check site title / header / footer in base.njk (and dist/index.html if built)
  const basePath = path.join(ROOT, "src/_includes/base.njk");
  const baseHtml = fs.readFileSync(basePath, "utf8");
  if (!baseHtml.includes(EXPECTED_FOOTER)) {
    fail(`src/_includes/base.njk: missing exact footer "${EXPECTED_FOOTER}"`);
  }
  for (const tag of ["title", "header", "footer"]) {
    const m = baseHtml.match(new RegExp(`<${tag}\\b[^>]*>[\\s\\S]*?<\\/${tag}>`, "i"));
    if (m && /curriculum/i.test(m[0])) {
      fail(`src/_includes/base.njk: <${tag}> still contains "curriculum"`);
    }
  }

  if (hasDist) {
    const distIndexPath = path.join(distDir, "index.html");
    if (fs.existsSync(distIndexPath)) {
      const distIndex = fs.readFileSync(distIndexPath, "utf8");
      if (!distIndex.includes(EXPECTED_FOOTER)) {
        fail(`dist/index.html: missing exact footer "${EXPECTED_FOOTER}"`);
      }
      for (const tag of ["title", "header", "footer"]) {
        const m = distIndex.match(new RegExp(`<${tag}\\b[^>]*>[\\s\\S]*?<\\/${tag}>`, "i"));
        if (m && /curriculum/i.test(m[0])) {
          fail(`dist/index.html: <${tag}> still contains "curriculum"`);
        }
      }
    }
  }

  if (failures > 0) {
    console.error(`verify-rename failed with ${failures} error(s).`);
    process.exit(1);
  }

  console.log(
    `verify-rename passed: ${filesScanned} files scanned (${hasDist ? "src, content, dist" : "src, content"}), footer exact match verified.`
  );
}

main();
