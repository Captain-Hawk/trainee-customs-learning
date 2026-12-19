// Checks the "Learn the method" units (front matter method_guide: true):
// 1. every {% official %} quote matches its downloaded source text exactly (spacing ignored);
// 2. every 8-digit HS code and every "heading NN.NN" they cite exists in the MRA tariff text;
// 3. each unit has the full unit layout.
const fs = require("fs");
const path = require("path");
const matter = require("gray-matter");

const ROOT = process.cwd();
const UNITS_DIR = path.join(ROOT, "content/units");
const BASE = path.join(ROOT, "sources/international");

function walk(dir) {
  const out = [];
  if (!fs.existsSync(dir)) return out;
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, e.name);
    if (e.isDirectory()) out.push(...walk(full));
    else if (e.name.endsWith(".md")) out.push(full);
  }
  return out;
}

function squash(s) {
  return String(s || "")
    .normalize("NFKC")
    .replace(/\u00ad/g, "")
    .replace(/[\u2018\u2019\u201a\u2032]/g, "'")
    .replace(/[\u201c\u201d\u201e\u2033]/g, '"')
    .replace(/[\u2010-\u2015\u2212]/g, "-")
    .replace(/\[page \d+\]/g, "")
    .replace(/^\s*-\s*\d+\s*-\s*$/gm, "")
    .replace(/\s+/g, "");
}

function block(body, name) {
  const m = body.match(new RegExp(`\\{%\\s*${name}(?:\\s[^%]*)?%\\}([\\s\\S]*?)\\{%\\s*end${name}\\s*%\\}`, "i"));
  return m ? m[1].trim() : null;
}

function main() {
  const manifest = JSON.parse(fs.readFileSync(path.join(BASE, "manifest.json"), "utf8"));
  const texts = new Map();
  for (const s of manifest.sources) {
    const p = path.join(BASE, "text", `${s.id}.txt`);
    if (fs.existsSync(p)) texts.set(s.id, squash(fs.readFileSync(p, "utf8")));
  }
  let failures = 0;
  let quotes = 0;
  let codes = 0;
  let units = 0;
  const fail = (msg) => {
    console.error(`FAIL [verify-official] ${msg}`);
    failures++;
  };

  for (const file of walk(UNITS_DIR)) {
    const parsed = matter(fs.readFileSync(file, "utf8"));
    const d = parsed.data || {};
    if (!d.method_guide) continue;
    units++;
    const id = d.id || path.basename(file, ".md");
    const body = parsed.content;

    for (const name of ["floorCase", "streetRule", "why", "flowchart", "limits", "recall"]) {
      if (!block(body, name)) fail(`${id}: missing {% ${name} %} block.`);
    }
    const fc = block(body, "floorCase") || "";
    const [scenario, answer] = fc.split(/\n\s*---answer---\s*\n/);
    if (!answer) fail(`${id}: floorCase has no ---answer--- part.`);
    if ((scenario || "").split(/\s+/).filter(Boolean).length < 40) fail(`${id}: floorCase scenario under 40 words.`);
    const rec = block(body, "recall") || "";
    const qCount = (rec.match(/^Q:/gm) || []).length;
    if (qCount !== 3) fail(`${id}: recall has ${qCount} questions (expected 3).`);
    if (!/^You can:/m.test(body) || !/^You cannot:/m.test(body)) fail(`${id}: missing "You can:" or "You cannot:".`);
    if (!d.sources || !d.sources.length) fail(`${id}: empty sources list.`);

    const re = /\{%\s*official\s+([^%]*?)%\}([\s\S]*?)\{%\s*endofficial\s*%\}/g;
    let m;
    while ((m = re.exec(body)) !== null) {
      quotes++;
      const args = [...m[1].matchAll(/"([^"]*)"/g)].map((x) => x[1]);
      const provision = args[1] || "?";
      const sourceId = args[2] || "";
      const quote = m[2].trim();
      if (!manifest.sources.find((s) => s.id === sourceId)) {
        fail(`${id} | ${provision}: source id "${sourceId}" is not in sources/international/manifest.json.`);
        continue;
      }
      if (/COPY-FROM-SOURCE/.test(quote)) {
        fail(`${id} | ${provision}: still holds a COPY-FROM-SOURCE marker.`);
        continue;
      }
      const text = texts.get(sourceId);
      if (!text) {
        fail(`${id} | ${provision}: sources/international/text/${sourceId}.txt is missing (run node scripts/fetch-international.js).`);
        continue;
      }
      if (!quote || !text.includes(squash(quote))) {
        fail(`${id} | ${provision}: quote not found word for word in ${sourceId}.`);
      }
    }

    const tariff = texts.get("mra-tariff");
    const plain = body.replace(/<svg[\s\S]*?<\/svg>/g, " ");
    const citedCaseTexts = (d.sources || [])
      .map((s) => manifest.sources.find((ms) => ms.url === s.url))
      .filter((ms) => ms && ms.id && ms.id.startsWith("mra-case-"))
      .map((ms) => texts.get(ms.id))
      .filter(Boolean);

    const found = new Set([
      ...[...plain.matchAll(/\b\d{4}\.\d{2}\.\d{2}\b/g)].map((x) => x[0]),
      ...[...plain.matchAll(/\bheadings?\s+(\d{2}\.\d{2})\b/gi)].map((x) => x[1]),
      ...[...plain.matchAll(/\((?:heading\s+)?(\d{2}\.\d{2})\)/gi)].map((x) => x[1])
    ]);
    for (const code of found) {
      codes++;
      if (!tariff) {
        fail(`${id}: cannot check code ${code}, mra-tariff text missing.`);
        continue;
      }
      if (tariff.includes(code)) continue;
      const inCitedCase = citedCaseTexts.some((ct) => ct.includes(code));
      let pairedWithCurrent = false;
      if (inCitedCase) {
        for (const line of plain.split(/\r?\n/)) {
          if (!line.includes(code)) continue;
          const chunks = line.trim().startsWith("|")
            ? line.split("|")
            : line.split(/(?<=[.!?])\s+/);
          for (let ci = 0; ci < chunks.length; ci++) {
            if (!chunks[ci].includes(code)) continue;
            const windowText = line.trim().startsWith("|")
              ? chunks[ci]
              : [chunks[ci], chunks[ci + 1] || ""].join(" ");
            const otherCodes = [...windowText.matchAll(/\b\d{4}\.\d{2}\.\d{2}\b/g)].map((x) => x[0]);
            if (otherCodes.some((oc) => oc !== code && tariff.includes(oc))) {
              pairedWithCurrent = true;
              break;
            }
          }
          if (pairedWithCurrent) break;
        }
      }
      if (!pairedWithCurrent) fail(`${id}: code ${code} not found in the MRA tariff text.`);
    }
  }

  if (units === 0) fail("no unit with method_guide: true found.");
  if (failures) {
    console.error(`verify-official failed with ${failures} error(s).`);
    process.exit(1);
  }
  console.log(`verify-official passed (${units} method unit(s), ${quotes} official quote(s), ${codes} HS code(s) checked).`);
}

main();
