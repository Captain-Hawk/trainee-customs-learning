// Fails the build if any chapter summary line lacks a valid section reference,
// cites a section that is not in content/coverage-map.csv or is repealed, or uses hedging words.
const fs = require("fs");
const path = require("path");
const { parseSummaries } = require("../src/_data/summaries.js");

const ROOT = process.cwd();
const INSTRUMENTS = { CA: "Customs Act", CR: "Customs Regulations", EA: "Excise Act", ER: "Excise Regulations", FA: "Freeport Act", CTA: "Customs Tariff Act", CPPSCA: "Consumer Protection (Price and Supplies Control) Act", CPIR: "Consumer Protection (Control of Imports) Regulations 2017", CPSR: "Consumer Protection (Safety Requirements) Regulations 2019", TSR: "Toys (Safety) Regulations 2021", DDA: "Dangerous Drugs Act" };
const REF = /^(s|reg)\.(\d+[A-Z]*)((?:\([0-9A-Za-z]+\))*)\s(CA|CR|EA|ER|FA|CPPSCA|CPIR|CPSR|TSR|DDA)$/;
const CTA_REF = /^item\s+(E\d+[A-Z]?)(?:\([0-9A-Za-z]+\))*\s+CTA$/;
const HEDGE = /\b(may|might|possibly|probably|perhaps|unclear|arguably|likely|seems?)\b/i;

function readCoverage() {
  const text = fs.readFileSync(path.join(ROOT, "content/coverage-map.csv"), "utf8").replace(/^\uFEFF/, "");
  const map = new Map();
  text.split(/\r?\n/).slice(1).forEach((line) => {
    const cells = (line.match(/("([^"]|"")*"|[^,]*)(,|$)/g) || []).map((c) => c.replace(/,$/, "").replace(/^"|"$/g, "").replace(/""/g, '"'));
    if (cells.length >= 4) map.set(`${cells[0]}|${cells[1]}`, cells[3]);
  });
  return map;
}

const coverage = readCoverage();
const groups = JSON.parse(fs.readFileSync(path.join(ROOT, "src/_data/groups.json"), "utf8"));
const summaries = parseSummaries(path.join(ROOT, "content/summaries.txt"));
const errors = [];
let count = 0;

for (const g of groups) {
  if (g.letter === "m") continue; // conventions are reference only, no summary
  if (!summaries[g.letter]) errors.push(`chapter ${g.letter} (${g.title}) has no summary`);
}

for (const [letter, chapter] of Object.entries(summaries)) {
  for (const topic of chapter.topics) {
    if (!topic.points.length) errors.push(`line ? chapter ${letter}: topic "${topic.heading}" has no points`);
    for (const p of topic.points) {
      count++;
      const where = `line ${p.line} (chapter ${letter})`;
      if (!p.text) errors.push(`${where}: empty point`);
      if (HEDGE.test(p.text)) errors.push(`${where}: hedging word "${p.text.match(HEDGE)[0]}"`);
      if (/\((s|reg)\.\d/.test(p.text)) errors.push(`${where}: section reference inside the text; put it after " | "`);
      const refs = p.ref.split("; ").filter(Boolean);
      if (!refs.length) errors.push(`${where}: no section reference`);
      for (const ref of refs) {
        const cm = ref.match(CTA_REF);
        if (cm) {
          const status = coverage.get(`Customs Tariff Act|item ${cm[1]}`);
          if (status === undefined) errors.push(`${where}: "${ref}" is not in content/coverage-map.csv`);
          else if (status !== "in force") errors.push(`${where}: "${ref}" is ${status}`);
          continue;
        }
        const m = ref.match(REF);
        if (!m) { errors.push(`${where}: badly formed reference "${ref}"`); continue; }
        const [, prefix, num, , abbr] = m;
        if ((prefix === "s") !== ["CA", "EA", "FA", "CPPSCA", "DDA"].includes(abbr)) errors.push(`${where}: "${ref}" uses the wrong prefix for ${abbr}`);
        const status = coverage.get(`${INSTRUMENTS[abbr]}|${prefix}.${num}`);
        if (status === undefined) errors.push(`${where}: "${ref}" is not in content/coverage-map.csv`);
        else if (status !== "in force") errors.push(`${where}: "${ref}" is ${status}`);
      }
    }
  }
}

if (errors.length) {
  console.error(`verify-summaries FAILED (${errors.length} problem(s)):`);
  errors.forEach((e) => console.error(`  - ${e}`));
  process.exit(1);
}
console.log(`verify-summaries passed (${count} summary line(s) checked).`);
