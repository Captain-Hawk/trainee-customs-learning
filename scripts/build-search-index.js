// Builds dist/search-index.json (documents for MiniSearch) from the built site and the data files. Run after eleventy.
const fs = require("fs");
const path = require("path");
const matter = require("gray-matter");
const core = require("../src/assets/search-core.js");

const ROOT = process.cwd();
const DIST = path.join(ROOT, "dist");
const MAX_BYTES = 3 * 1024 * 1024;

function decode(s) {
  return s.replace(/&nbsp;/g, " ").replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"').replace(/&#39;|&apos;|&#x27;/g, "'").replace(/&ldquo;|&rdquo;/g, '"').replace(/&lsquo;|&rsquo;/g, "'")
    .replace(/&middot;/g, "·").replace(/&#(\d+);/g, (m, n) => String.fromCharCode(+n));
}
function strip(html) {
  return decode(String(html)
    .replace(/<script[\s\S]*?<\/script>/gi, " ").replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<button[\s\S]*?<\/button>/gi, " ")
    .replace(/<[^>]+>/g, " ")).replace(/\s+/g, " ").trim();
}
function refsOf(...parts) {
  const toks = new Set();
  for (const p of parts) core.tokenize(p).forEach((t) => { if (/^(s|reg)\d+[a-z]{0,2}$/.test(t) || /^\d+[a-z]{0,2}$/.test(t) || /^[a-z]\d+$/.test(t)) toks.add(t); });
  return [...toks].join(" ");
}

const groups = JSON.parse(fs.readFileSync(path.join(ROOT, "src/_data/groups.json"), "utf8"));
const groupBySlug = new Map(groups.map((g) => [g.slug, g]));
const groupByLetter = new Map(groups.map((g) => [g.letter, g]));
const docs = [];
let n = 0;
const add = (d) => docs.push({ id: String(++n), heading: "", chapter: "", refs: "", text: "", law: "", label: "", ...d });

// ---- Units
const MARK = /<(?:section|div)\b[^>]*\bid="(in-short|floor-case|why-this-law-exists|limits|quick-recall|law-[^"]+|meaning-[^"]+|official-[^"]+)"/g;
const unitFiles = [];
(function walk(d) { for (const e of fs.readdirSync(d, { withFileTypes: true })) { const f = path.join(d, e.name); e.isDirectory() ? walk(f) : f.endsWith(".md") && unitFiles.push(f); } })(path.join(ROOT, "content/units"));
for (const f of unitFiles) {
  const fm = matter(fs.readFileSync(f, "utf8")).data;
  if (!fm.id) continue;
  const page = path.join(DIST, "units", fm.id, "index.html");
  if (!fs.existsSync(page)) continue;
  const html = fs.readFileSync(page, "utf8");
  const main = (html.match(/<main[\s\S]*<\/main>/) || [html])[0];
  const g = groupBySlug.get(fm.group);
  const chapter = g ? g.title : fm.group;
  const url = `units/${fm.id}/`;
  const sections = (fm.sections || []).join(", ");
  const headings = [...main.matchAll(/<h[23][^>]*>([\s\S]*?)<\/h[23]>/g)].map((m) => strip(m[1])).filter(Boolean);
  const marks = [...main.matchAll(MARK)].map((m) => ({ id: m[1], at: m.index }));
  const segs = marks.map((m, i) => ({ id: m.id, text: strip(main.slice(m.at, i + 1 < marks.length ? marks[i + 1].at : main.length)) }));
  const inShort = segs.find((s) => s.id === "in-short");
  add({ kind: "Unit", group: "Units", title: fm.title, heading: headings.join(" | "), chapter, refs: refsOf(sections, fm.title), url,
    text: `${chapter}. ${sections}. ${inShort ? inShort.text : ""}`, label: sections });
  for (const s of segs) {
    let kind, label;
    if (s.id === "in-short") continue;
    else if (s.id === "floor-case") { kind = "Example"; label = "Worked example"; }
    else if (s.id === "why-this-law-exists") { kind = "Why"; label = "Why this law exists"; }
    else if (s.id === "limits") { kind = "Limits"; label = "Limits"; }
    else if (s.id === "quick-recall") { kind = "Recall"; label = "Quick recall"; }
    else if (s.id.startsWith("meaning-")) { kind = "Meaning"; label = "What " + (s.text.match(/^What (.*?) means/) || [, s.id.slice(8).replace(/-/g, ".")])[1] + " means"; }
    else { kind = "Law"; label = "Exact legal text: " + (s.text.match(/Exact legal text: (.*?)(?: Verified| Under review|\s{2}|$)/) || [, s.id])[1].split(" ").slice(0, 3).join(" "); }
    const isLaw = kind === "Law";
    add({ kind, group: "Units", title: `${fm.title}: ${label}`, chapter, refs: refsOf(label, s.text.slice(0, 200)), url: `${url}#${s.id}`,
      text: isLaw ? "" : s.text, law: isLaw ? s.text : "", label });
  }
}

// ---- Glossary
const gl = require("../src/_data/glossary.js");
for (const e of (typeof gl === "function" ? gl() : gl)) {
  add({ kind: "Definition", group: "Definitions", title: e.term, heading: (e.forms || []).join(" "), chapter: e.instrument,
    refs: refsOf(e.section), url: `glossary/#${e.id}`, text: `${e.definition} (${e.instrument}, ${e.section})`, label: `${e.instrument}, ${e.section}` });
}

// ---- Passenger guide: allowances and counter steps
const al = require("../src/_data/allowances.js")();
const topicHead = new Map(al.topics.map((t) => [t.id, t.heading]));
for (const r of al.rows) {
  add({ kind: "Allowance", group: "Allowances", title: `${topicHead.get(r.topic) || r.topic}: ${r.figure}`, heading: `Passenger allowance: ${topicHead.get(r.topic) || ""}`,
    chapter: "Passengers and crew", refs: refsOf(r.ref, r.section), url: `chapters/passengers-and-crew/#topic-${r.topic}`,
    text: `${r.rule}. ${r.ref}`, label: r.section ? "item " + r.section : "" });
}
add({ kind: "Allowance", group: "Allowances", title: "What can a passenger bring? Passenger and crew allowances", heading: "Passenger allowances guide: airport arrival hall, green and red channel, duty-free allowance, traveller",
  chapter: "Passengers and crew", refs: refsOf("item E8 item E9 item E10 item E96"), url: "chapters/passengers-and-crew/#guide",
  text: "Allowances, channels, currency and crew. What a passenger or traveller arriving at the airport or seaport can bring into Mauritius, and what to declare.", label: "Passenger guide" });
add({ kind: "Unit", group: "Units", title: "Drugs and smuggling: Dangerous Drugs Act and Customs Act", heading: "Drugs chapter: dangerous drug, cannabis, heroin, cocaine, precursor, body concealment, drugs concealed inside the body, controlled delivery, smuggling, ADSU, seizure of drugs, Dangerous Drugs Act",
  chapter: "Drugs and smuggling", refs: "", url: "chapters/drugs-and-smuggling/",
  text: "The legal framework for drugs at the border: the Dangerous Drugs Act is the main law and the Customs Act gives the border powers. Dangerous drug, cannabis, heroin, body concealment, controlled delivery, precursor.", label: "Chapter" });
add({ kind: "Unit", group: "Units", title: "Consumer protection goods: banned goods, import permits, safety certificates, toys", heading: "Consumer protection goods chapter: prohibited goods, restricted goods, import permit, certificate of conformity, toys, safety requirements",
  chapter: "Consumer protection goods", refs: "", url: "chapters/consumer-protection-goods/",
  text: "Goods banned or needing a permit or safety certificate under the consumer protection laws, who clears them, and what happens without clearance.", label: "Chapter" });
const guidePage = path.join(DIST, "chapters/passengers-and-crew/index.html");
if (fs.existsSync(guidePage)) {
  const gh = fs.readFileSync(guidePage, "utf8");
  const card = gh.match(/alc-counter-card[\s\S]*?<\/div>/);
  if (card) [...card[0].matchAll(/<li[^>]*>([\s\S]*?)<\/li>/g)].forEach((m, i) => {
    const t = strip(m[1]);
    add({ kind: "Allowance", group: "Allowances", title: "At the counter: " + t.slice(0, 70), heading: "Passenger allowance: how to decide at the counter",
      chapter: "Passengers and crew", refs: refsOf(t), url: "chapters/passengers-and-crew/#guide", text: t, label: "At the counter" });
  });
}

// ---- International conventions (look-up cards)
for (const c of require("../src/_data/conventions.json")) {
  add({ kind: "Convention", type: "Convention", group: "Conventions", title: c.short, heading: `${c.name} ${c.category} ${c.id}`, chapter: c.category, refs: "",
    url: `/chapters/international-conventions/#conv-${c.id}`, text: `${c.covers_short} ${c.law_short}`, label: `joined: ${c.joined} · law: ${c.law_short}`, law: c.law_short });
}

// ---- Quick reference
const qr = require("../src/_data/quickReference.js")();
const qrUrl = (ref) => `quick-reference/?q=${encodeURIComponent(ref)}`;
for (const r of qr.timeLimits) add({ kind: "Quick reference", group: "Quick reference", title: `Time limit: ${r.figure} (${r.ref})`, heading: "Time limits", chapter: r.chapterTitle || "",
  refs: refsOf(r.ref), url: qrUrl(r.ref), text: `${r.rule}. ${r.unitTitle || ""}`, label: r.ref });
for (const r of qr.penalties) add({ kind: "Quick reference", group: "Quick reference", title: `Penalty: ${r.penalty} (${r.ref})`, heading: "Fines, penalties and interest", chapter: r.chapterTitle || "",
  refs: refsOf(r.ref), url: qrUrl(r.ref), text: `${r.offence}. ${r.penalty}. ${r.unitTitle || ""}`, label: r.ref });
for (const r of qr.seizures) add({ kind: "Quick reference", group: "Quick reference", title: `Seizure and forfeiture (${r.ref})`, heading: "Seizure and forfeiture", chapter: r.chapterTitle || "",
  refs: refsOf(r.ref), url: qrUrl(r.ref), text: `${r.who}. ${r.what}. ${r.when}. ${r.next}`, label: r.ref });
add({ kind: "Quick reference", group: "Quick reference", title: qr.s156.title, heading: "Section 156", chapter: qr.s156.chapterTitle || "",
  refs: refsOf(qr.s156.ref, qr.s156.title), url: "quick-reference/#section-156",
  text: `${qr.s156.offence_intro || ""} ` + (qr.s156.limbs || []).map((l) => `${l.ref} ${l.text}`).join(". "), label: qr.s156.ref });

// ---- Chapter summaries
const sum = require("../src/_data/summaries.js");
const sums = typeof sum === "function" ? sum() : sum;
for (const [letter, ch] of Object.entries(sums)) {
  const g = groupByLetter.get(letter);
  if (!g || !ch.topics) continue;
  for (const t of ch.topics) add({ kind: "Summary", group: "Summaries", title: `${g.title} summary: ${t.heading}`, heading: t.heading, chapter: g.title,
    refs: refsOf(t.points.map((p) => p.ref).join(" ")), url: `chapters/${g.slug}/#summary-heading`,
    text: t.points.map((p) => `${p.text} (${p.ref})`).join(" "), label: "Chapter summary" });
}

// ---- Size check
let dropped = false;
let json = JSON.stringify({ docs });
if (Buffer.byteLength(json) > MAX_BYTES) {
  for (let i = docs.length - 1; i >= 0; i--) if (docs[i].kind === "Law") docs.splice(i, 1);
  dropped = true;
  json = JSON.stringify({ docs });
}
// ---- Synonyms usable on this site
const vocab = new Set();
docs.forEach((d) => core.tokenize([d.title, d.heading, d.text, d.law].join(" ")).forEach((t) => vocab.add(t)));
const synonyms = core.usableSynonyms(vocab);
const dropSyn = core.SYNONYMS.filter((g) => g.length > 1 && !synonyms.some((s) => s.triggers === g));
fs.writeFileSync(path.join(DIST, "search-index.json"), JSON.stringify({ docs, synonyms }));
fs.mkdirSync(path.join(DIST, "assets"), { recursive: true });
fs.copyFileSync(path.join(ROOT, "node_modules/minisearch/dist/umd/index.js"), path.join(DIST, "assets/minisearch.js"));
const bytes = fs.statSync(path.join(DIST, "search-index.json")).size;
console.log(`build-search-index: ${docs.length} documents, ${(bytes / 1048576).toFixed(2)} MB, law text ${dropped ? "DROPPED (over 3 MB)" : "kept"}; synonym groups kept ${synonyms.length}; targets missing from the text and not used: ${synonyms.map((s) => s.triggers.filter((x) => !s.targets.includes(x)).join(", ")).filter(Boolean).join("; ")}${dropSyn.length ? " (groups dropped: " + dropSyn.map((g) => g.join("/")).join("; ") + ")" : ""}`);
