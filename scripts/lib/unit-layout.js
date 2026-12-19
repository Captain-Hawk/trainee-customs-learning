// Re-orders the blocks of a built unit page into the reading order of docs/ux-rules.md:
// section groups (meaning, then the law toggle), Limits, Worked example, Why, other blocks, Quick recall.
// Only whole blocks are moved; no block text is changed.
const BLOCK_RE = /<section class="(alc-block alc-block--[\w-]+|alc-meaning)"[^>]*\bid="([^"]+)"[^>]*>[\s\S]*?<\/section>/g;
const START = '<div class="alc-unit-content alc-reading-measure">';

function lawTitle(lawHtml, sectionLabel) {
  const m = lawHtml.match(/alc-law-box__title">([\s\S]*?)<\/p>/);
  let t = m ? m[1].replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim() : "";
  t = t.replace(/^\d+[A-Za-z]*\.\s*/, "").replace(/^(?:regulation|reg\.)\s*\d+[A-Za-z]*[.:]?\s*/i, "");
  if (t.length > 70) t = t.slice(0, 67).replace(/\s+\S*$/, "") + "…";
  return t ? `${sectionLabel}: ${t}` : sectionLabel;
}

function reorderUnit(html) {
  const a = html.indexOf(START);
  if (a < 0) return html;
  const from = a + START.length;
  const navAt = html.indexOf('<nav class="govuk-pagination', from);
  const endHint = html.indexOf('<p class="govuk-!-margin-top-6 alc-no-print">', from);
  const to = navAt > 0 ? navAt : endHint > 0 ? endHint : -1;
  if (to < 0) return html;
  const region = html.slice(from, to);
  const chunks = [];
  let rest = region.replace(BLOCK_RE, (m, kind, id) => { chunks.push({ kind, id, html: m }); return "\u0000"; });
  if (!chunks.length) return html;

  const laws = chunks.filter((c) => c.kind === "alc-block alc-block--law");
  const meanings = new Map(chunks.filter((c) => c.kind === "alc-meaning").map((c) => [c.id.replace(/^meaning-/, ""), c]));
  const used = new Set();
  const groups = [];
  const label = (id) => id.replace(/^(s|reg|item)-/, "$1.").replace(/-/g, ".");
  for (const law of laws) {
    const slug = law.id.replace(/^law-/, "");
    const mean = meanings.get(slug);
    if (mean) used.add(mean.id);
    const secLabel = (law.html.match(/data-section="([^"]+)"/) || [, label(slug)])[1];
    const lawInner = law.html
      .replace(/<h2 id="(heading-law-[^"]+)" class="govuk-heading-m alc-block__heading">/, '<h3 id="$1" class="govuk-heading-s alc-block__heading">')
      .replace(/<\/h2>\s*<details class="govuk-details alc-law-details">/, "</h3>\n  <details class=\"govuk-details alc-law-details\">");
    groups.push({ slug, secLabel, title: lawTitle(law.html, secLabel), mean, law: lawInner });
  }
  for (const [slug, m] of meanings) {
    if (used.has(m.id)) continue;
    groups.push({ slug, secLabel: label(slug), title: label(slug), mean: m, law: "" });
  }
  const byKind = (k) => chunks.filter((c) => c.kind === `alc-block alc-block--${k}`);
  const known = new Set(["law", "limits", "floor-case", "why", "recall"]);
  const others = chunks.filter((c) => c.kind.startsWith("alc-block alc-block--") && !known.has(c.kind.replace("alc-block alc-block--", "")));

  const groupHtml = groups.map((g) =>
    `<section class="alc-sec-group" id="sec-${g.slug}" aria-labelledby="sec-title-${g.slug}">\n<h2 class="govuk-heading-m alc-sec-group__title" id="sec-title-${g.slug}">${g.title}</h2>\n${g.mean ? g.mean.html : ""}\n${g.law}\n</section>`
  ).join("\n");
  const order = []
    .concat(groupHtml ? [groupHtml] : [])
    .concat(others.filter((c) => c.kind.endsWith("flowchart")).map((c) => c.html))
    .concat(byKind("limits").map((c) => c.html))
    .concat(byKind("floor-case").map((c) => c.html))
    .concat(byKind("why").map((c) => c.html))
    .concat(others.filter((c) => !c.kind.endsWith("flowchart")).map((c) => c.html))
    .concat(byKind("recall").map((c) => c.html));
  const tail = rest.replace(/\u0000/g, "").trim();
  let out = html.slice(0, from) + "\n" + order.join("\n") + (tail ? "\n" + tail : "") + "\n" + html.slice(to);

  // On this page: grouped by section, max 12 top-level items, the rest fold under "More sections".
  const link = (href, text) => `<a class="govuk-link alc-toc-link" href="#${href}">${text}</a>`;
  const fixedAfter = [];
  if (byKind("limits").length) fixedAfter.push(["limits", "Limits"]);
  if (byKind("floor-case").length) fixedAfter.push(["floor-case", "Worked example"]);
  if (byKind("why").length) fixedAfter.push(["why-this-law-exists", "Why this law exists"]);
  if (others.length) fixedAfter.push([others[0].id, others[0].kind.endsWith("flowchart") ? "Procedure flowchart" : "Other law that applies"]);
  if (byKind("recall").length) fixedAfter.push(["quick-recall", "Quick recall"]);
  const room = Math.max(1, 12 - 1 - fixedAfter.length);
  const item = (g) => `<li>${link("sec-" + g.slug, g.title.length > 48 ? g.title.slice(0, 45).replace(/\s+\S*$/, "") + "…" : g.title)}<ul class="govuk-list alc-toc-sub">${g.mean ? `<li>${link("meaning-" + g.slug, "Meaning")}</li>` : ""}${g.law ? `<li>${link("law-" + g.slug, "Law")}</li>` : ""}</ul></li>`;
  const shown = groups.length > room ? groups.slice(0, room - 1) : groups;
  const folded = groups.length > room ? groups.slice(room - 1) : [];
  const tocInner = `<li>${link("in-short", "In short")}</li>` + shown.map(item).join("") +
    (folded.length ? `<li><details class="alc-toc-more"><summary>More sections (${folded.length})</summary><ul class="govuk-list">${folded.map(item).join("")}</ul></details></li>` : "") +
    fixedAfter.map(([id, label]) => `<li>${link(id, label)}</li>`).join("");
  out = out.replace(/<ul class="govuk-list alc-toc-list" data-alc-toc>[\s\S]*?<\/ul>/, `<ul class="govuk-list alc-toc-list" data-alc-toc>${tocInner}</ul>`);
  out = out.replace(/<ul class="govuk-list alc-toc-list">\s*<li><a class="govuk-link" href="#in-short">[\s\S]*?<\/ul>/, `<ul class="govuk-list alc-toc-list">${tocInner.replace(/ alc-toc-link/g, "")}</ul>`);
  return out;
}
module.exports = { reorderUnit };
