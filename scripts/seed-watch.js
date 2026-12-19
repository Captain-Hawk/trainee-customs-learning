// Prompt 20: builds sources/watch.json from what the repo already records (never guesses a URL).
// Run once to seed, then check-law-changes.js keeps it up to date. Safe to run again: existing entries keep their hashes.
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
const matter = require("gray-matter");

const ROOT = process.cwd();
const P = (...a) => path.join(ROOT, ...a);
const TODAY = process.env.WATCH_TODAY || new Date().toISOString().slice(0, 10);
const sha = (f) => crypto.createHash("sha256").update(fs.readFileSync(f)).digest("hex");
const exists = (f) => fs.existsSync(P(f));

// units by instrument, from front matter "sections"
const unitsBy = new Map();
(function walk(d) {
  for (const e of fs.readdirSync(d, { withFileTypes: true })) {
    const full = path.join(d, e.name);
    if (e.isDirectory()) { walk(full); continue; }
    if (!e.name.endsWith(".md")) continue;
    const data = matter(fs.readFileSync(full, "utf8")).data || {};
    for (const s of data.sections || []) {
      const m = String(s).match(/^(.*?)\s+((?:s|reg|item)\.?\s*\S+)$/);
      const inst = m ? m[1] : String(s);
      if (!unitsBy.has(inst)) unitsBy.set(inst, new Set());
      unitsBy.get(inst).add(data.id);
    }
  }
})(P("content/units"));
const unitsOf = (inst) => [...(unitsBy.get(inst) || [])].sort();

const watchPath = P("sources/watch.json");
const list = JSON.parse(fs.readFileSync(watchPath, "utf8"));
const byUrl = new Map(list.filter((e) => e.url).map((e) => [e.url, e]));
const byName = new Map(list.map((e) => [e.name, e]));

function upsert(e) {
  const old = (e.url && byUrl.get(e.url)) || byName.get(e.name);
  if (old) {
    for (const [k, v] of Object.entries(e)) if (old[k] === undefined || old[k] === "" ) old[k] = v;
    if (e.file && exists(e.file)) { old.file = e.file; old.sha256 = sha(P(e.file)); old.copy_date = old.copy_date || e.copy_date; }
    if (e.instrument) { old.instrument = e.instrument; old.prefix = e.prefix; }
    if (e.units && e.units.length) old.units = [...new Set([...(old.units || []), ...e.units])].sort();
    return old;
  }
  list.push(e);
  if (e.url) byUrl.set(e.url, e);
  byName.set(e.name, e);
  return e;
}
const base = (name, url, file, extra = {}) => ({
  name, url: url || "", file: file || "", sha256: file && exists(file) ? sha(P(file)) : "", copy_date: file && exists(file) ? TODAY : "",
  last_checked: TODAY, units: [], ...(url ? {} : { no_url_recorded: true }), ...extra
});

// Acts and regulations in sources/pdf and sources/extra
upsert(base("Customs Act", "https://mra.mu/download/CustomsAct1988.pdf", "sources/pdf/CustomsAct1988.pdf", { instrument: "Customs Act", prefix: "s.", units: unitsOf("Customs Act") }));
upsert(base("Customs Regulations", "https://mra.mu/download/CustomsRegulations1989.pdf", "sources/pdf/CustomsRegulations1989.pdf", { instrument: "Customs Regulations", prefix: "reg.", units: unitsOf("Customs Regulations") }));
upsert(base("Excise Act", "", "sources/pdf/ExciseAct.pdf", { instrument: "Excise Act", prefix: "s.", units: unitsOf("Excise Act") }));
upsert(base("Excise Regulations", "", "sources/pdf/ExciseRegulations1994.pdf", { instrument: "Excise Regulations", prefix: "reg.", units: unitsOf("Excise Regulations") }));
upsert(base("Freeport Act 2004", "", "sources/extra/FreeportAct2004.pdf", { instrument: "Freeport Act", prefix: "s.", units: unitsOf("Freeport Act") }));
upsert(base("Finance Act 2025 (extract used for the Customs Tariff changes)", "", "sources/extra/FinanceAct2025.pdf", { units: [] }));
for (const e of list) {
  if (e.name.startsWith("Customs Tariff Act, First Schedule Part II")) { e.file = "sources/pdf/CTAPartIIExemptions.pdf"; e.sha256 = sha(P(e.file)); e.copy_date = e.copy_date || TODAY; e.last_checked = e.last_checked || TODAY; }
  const files = {
    "Consumer Protection (Control of Imports)": "sources/pdf/CPControlOfImportsRegs2017.pdf",
    "Consumer Protection (Price and Supplies Control)": "sources/pdf/CPPriceSuppliesControlAct.pdf",
    "Consumer Protection (Safety Requirements)": "sources/pdf/CPSafetyRequirementsRegs2019.pdf",
    "Toys (Safety)": "sources/pdf/ToysSafetyRegs2021.pdf"
  };
  for (const [k, f] of Object.entries(files)) if (e.name.startsWith(k)) { e.file = f; e.sha256 = sha(P(f)); e.copy_date = e.copy_date || TODAY; }
  if (e.name.startsWith("Dangerous Drugs")) { e.last_checked = e.last_checked || TODAY; }
}
const named = (n, inst, prefix) => { const e = list.find((x) => x.name.startsWith(n)); if (e) { e.instrument = inst; e.prefix = prefix; } };
named("Consumer Protection (Price and Supplies Control)", "Consumer Protection (Price and Supplies Control) Act", "s.");
named("Consumer Protection (Control of Imports)", "Consumer Protection (Control of Imports) Regulations 2017", "reg.");
named("Consumer Protection (Safety Requirements)", "Consumer Protection (Safety Requirements) Regulations 2019", "reg.");
named("Toys (Safety)", "Toys (Safety) Regulations 2021", "reg.");
named("Dangerous Drugs Act (Revised", "Dangerous Drugs Act", "s.");
// the 35 consumer protection amending notices: no URL recorded in the repo
upsert(base("Consumer Protection amending notices (35 Government Notices, saved in sources/extra/consumer-protection)", "", "", {
  units: ["consumer-protection-goods-02", "consumer-protection-goods-03", "consumer-protection-goods-04"], note: "Files only; no download URL is recorded in the repo."
}));
// MRA and WTO texts used by the Learn the method units
const man = JSON.parse(fs.readFileSync(P("sources/international/manifest.json"), "utf8"));
const methodUnits = [];
(function walk(d) { for (const e of fs.readdirSync(d, { withFileTypes: true })) { const f = path.join(d, e.name); if (e.isDirectory()) walk(f); else if (e.name.endsWith(".md") && matter(fs.readFileSync(f, "utf8")).data.method_guide) methodUnits.push(matter(fs.readFileSync(f, "utf8")).data.id); } })(P("content/units"));
for (const s of man.sources) {
  const e = upsert(base(s.title, s.url, "", { units: methodUnits.sort(), copy_date: s.downloaded || "", sha256: s.sha256 || "" }));
  e.local_copy_ignored_by_git = true;
}
upsert(base("MRA motor vehicles page", "https://www.mra.mu/index.php/customs1/motor-vehicles", "", { units: [] }));
// every convention's official record URLs
const conv = JSON.parse(fs.readFileSync(P("src/_data/conventions.json"), "utf8"));
for (const c of conv) {
  const add = (url, what) => { if (!url) return; const known = byUrl.get(url); if (known) { known.conventions = [...new Set([...(known.conventions || []), c.id])]; return; }
    const e = upsert(base(`Convention record: ${c.short} (${what})`, url, "", { conventions: [c.id], units: [] })); e.sha256 = ""; };
  add(c.text_url, "official text");
  add(c.joined_source, "Mauritius status record");
  add(c.law_source, "Mauritian law");
}
fs.writeFileSync(watchPath, JSON.stringify(list, null, 2) + "\n");
console.log(`watch.json: ${list.length} entries; without a recorded URL: ${list.filter((e) => !e.url).length}`);
for (const e of list.filter((x) => !x.url)) console.log("  no URL: " + e.name);
