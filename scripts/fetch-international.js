// Downloads the official texts listed in sources/international/manifest.json,
// saves each PDF in sources/international/pdf/ and its text in sources/international/text/.
// Run by hand: node scripts/fetch-international.js   (add --force to download again)
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");

const ROOT = process.cwd();
const BASE = path.join(ROOT, "sources/international");
const MANIFEST = path.join(BASE, "manifest.json");
const PDF_DIR = path.join(BASE, "pdf");
const TEXT_DIR = path.join(BASE, "text");
const FORCE = process.argv.includes("--force");

async function pdfToText(pdfjsLib, buf) {
  const doc = await pdfjsLib.getDocument({ data: new Uint8Array(buf), useSystemFonts: true }).promise;
  const pages = [];
  for (let p = 1; p <= doc.numPages; p++) {
    const page = await doc.getPage(p);
    const tc = await page.getTextContent();
    const items = tc.items
      .filter((it) => it && typeof it.str === "string")
      .map((it) => ({ s: it.str, x: it.transform ? it.transform[4] : 0, y: it.transform ? it.transform[5] : 0 }));
    items.sort((a, b) => (Math.abs(b.y - a.y) > 2.5 ? b.y - a.y : a.x - b.x));
    const lines = [];
    let cur = [];
    let curY = null;
    for (const it of items) {
      if (curY === null || Math.abs(it.y - curY) <= 2.5) {
        cur.push(it.s);
        if (curY === null) curY = it.y;
      } else {
        lines.push(cur.join(" "));
        cur = [it.s];
        curY = it.y;
      }
    }
    if (cur.length) lines.push(cur.join(" "));
    pages.push(`[page ${p}]\n` + lines.join("\n"));
  }
  return pages.join("\n");
}

async function main() {
  const manifest = JSON.parse(fs.readFileSync(MANIFEST, "utf8"));
  fs.mkdirSync(PDF_DIR, { recursive: true });
  fs.mkdirSync(TEXT_DIR, { recursive: true });
  const pdfjsLib = await import("pdfjs-dist/legacy/build/pdf.mjs");
  let failures = 0;
  for (const src of manifest.sources) {
    const pdfPath = path.join(PDF_DIR, src.file);
    try {
      if (FORCE || !fs.existsSync(pdfPath)) {
        const res = await fetch(src.url, { redirect: "follow" });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const buf = Buffer.from(await res.arrayBuffer());
        if (buf.slice(0, 4).toString() !== "%PDF") throw new Error("download is not a PDF");
        fs.writeFileSync(pdfPath, buf);
        src.downloaded = new Date().toISOString().slice(0, 10);
      }
      const buf = fs.readFileSync(pdfPath);
      src.sha256 = crypto.createHash("sha256").update(buf).digest("hex");
      const text = await pdfToText(pdfjsLib, buf);
      fs.writeFileSync(path.join(TEXT_DIR, `${src.id}.txt`), text, "utf8");
      console.log(`OK ${src.id}: ${text.length} characters of text`);
    } catch (e) {
      console.error(`FAIL [fetch-international] ${src.id} (${src.url}): ${e.message}`);
      failures++;
    }
  }
  fs.writeFileSync(MANIFEST, JSON.stringify(manifest, null, 2) + "\n", "utf8");
  if (failures) process.exit(1);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
