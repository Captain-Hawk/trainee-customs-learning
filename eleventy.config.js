const fs = require("fs");
const path = require("path");
const { EleventyHtmlBasePlugin } = require("@11ty/eleventy");
const { readVerifyResults } = require("./scripts/lib/verify-results");

function renderVerifiedBadge(passed, tooltipText, isUnderReview) {
  const tip = tooltipText || (passed && !isUnderReview ? "Checked against the law text and source shown" : "Under review");
  if (passed && !isUnderReview) {
    return `<span class="alc-verified-badge" title="${escapeHtml(tip)}" aria-label="Verified against the law"><span class="alc-verified-badge__tick" aria-hidden="true">&#10003;</span> Verified</span>`;
  }
  return `<span class="alc-under-review-badge" title="${escapeHtml(tip)}" aria-label="Under review">Under review</span>`;
}

function escapeHtml(str) {
  return String(str || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function slugifyId(str) {
  return String(str || "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

function formatDate(val) {
  if (!val) return "Not checked";
  if (val instanceof Date) return val.toISOString().slice(0, 10);
  return String(val).slice(0, 10);
}

function renderInlineBold(str) {
  return String(str || "").replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>");
}

// A bullet list; more than 6 items are grouped under small subheadings of up to 6 (docs/ux-rules.md)
function bulletList(items) {
  const li = (s) => `<li>${renderInlineBold(s)}</li>`;
  if (items.length <= 6) return `<ul class="govuk-list govuk-list--bullet">\n${items.map(li).join("\n")}\n</ul>`;
  const n = Math.ceil(items.length / 6);
  const size = Math.ceil(items.length / n);
  const out = [];
  for (let i = 0; i < items.length; i += size) {
    const part = items.slice(i, i + size);
    out.push(`<p class="govuk-body govuk-!-font-weight-bold govuk-!-margin-bottom-1 alc-list-group">Points ${i + 1} to ${i + part.length}</p>\n<ul class="govuk-list govuk-list--bullet">\n${part.map(li).join("\n")}\n</ul>`);
  }
  return out.join("\n");
}

function paragraphs(text) {
  const chunks = String(text || "")
    .trim()
    .split(/\n\s*\n/)
    .map((c) => c.trim())
    .filter(Boolean);

  return chunks
    .map((chunk) => {
      const lines = chunk.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
      const allBullets = lines.length > 0 && lines.every((l) => /^-\s+/.test(l));
      if (allBullets) {
        return bulletList(lines.map((l) => l.replace(/^-\s+/, "")));
      }
      // Handle mixed paragraph + bullet lines within one chunk
      const out = [];
      let curBullets = [];
      const flushBullets = () => {
        if (curBullets.length) {
          out.push(bulletList(curBullets));
          curBullets = [];
        }
      };
      for (const l of lines) {
        if (/^-\s+/.test(l)) {
          curBullets.push(l.replace(/^-\s+/, ""));
        } else {
          flushBullets();
          out.push(`<p class="govuk-body">${renderInlineBold(l)}</p>`);
        }
      }
      flushBullets();
      return out.join("\n");
    })
    .join("\n");
}

function loadSectionToUnitMap() {
  const csvPath = path.join(process.cwd(), "content/coverage-map.csv");
  const map = new Map();
  if (!fs.existsSync(csvPath)) return map;
  const lines = fs.readFileSync(csvPath, "utf8").split(/\r?\n/).filter(Boolean).slice(1);
  for (const line of lines) {
    const cols = [];
    let cur = "";
    let inQ = false;
    for (let i = 0; i < line.length; i++) {
      const ch = line[i];
      if (ch === '"') {
        if (inQ && line[i + 1] === '"') { cur += '"'; i++; }
        else inQ = !inQ;
      } else if (ch === "," && !inQ) {
        cols.push(cur.trim()); cur = "";
      } else cur += ch;
    }
    cols.push(cur.trim());
    const [inst, sec, , , , unitId] = cols;
    if (sec && unitId && unitId !== "heading") {
      // Store both exact "s.151" and instrument-qualified key
      if (!map.has(sec.toLowerCase())) map.set(sec.toLowerCase(), unitId);
      map.set(`${inst.toLowerCase()}|${sec.toLowerCase()}`, unitId);
    }
  }
  return map;
}

const ROMAN_RE = /^(?:i|ii|iii|iv|v|vi|vii|viii|ix|x|xi|xii|xiii|xiv|xv)$/i;

function classifyMarker(marker, lastLevel2) {
  const inner = marker.slice(1, -1);
  if (/^\d+[A-Z]*$/.test(inner)) return 1;
  if (/^[A-Z]{1,2}$/.test(inner)) return 4;
  if (/^[a-z]{1,4}$/.test(inner)) {
    if (inner === "i" && lastLevel2 === "h") return 2;
    if (ROMAN_RE.test(inner) && (inner.length > 1 || inner === "i" || inner === "v" || inner === "x")) {
      if (inner === "v" && lastLevel2 === "u") return 2;
      if (inner === "x" && lastLevel2 === "w") return 2;
      return 3;
    }
    return 2;
  }
  return 1;
}

const DEF_START_RE = /^([“"'‘]\s*([^”"'’]+?)\s*[”"'’][-,]?)\s*(.*)$/;

function isDefinitionSection(act, section, cleanedLines) {
  const a = String(act || "").toLowerCase();
  const s = String(section || "").toLowerCase();
  if (
    (a === "customs act" && s === "s.2") ||
    (a === "customs regulations" && s === "reg.2") ||
    (a === "excise act" && s === "s.2") ||
    (a === "excise regulations" && s === "reg.2")
  ) {
    return true;
  }
  let defCount = 0;
  for (const l of cleanedLines) {
    const m = l.match(DEF_START_RE);
    if (m && /^(?:means|includes|has the same meaning)\b/i.test(m[3].trim())) {
      defCount++;
    }
  }
  return defCount >= 2;
}

function renderDefinitionLaw(act, section, cleanedLines) {
  const instSlug = slugifyId(act);
  // Also split lines after "; " when followed by an opening quote of any style
  const splitLines = [];
  for (const l of cleanedLines) {
    const parts = l.split(/(?<=;)\s+(?=[“"'‘])/);
    for (const p of parts) {
      if (p.trim()) splitLines.push(p.trim());
    }
  }

  const preamble = [];
  const defs = [];
  const postamble = [];
  let current = null;
  let inPost = false;

  const defCueRe = /^(?:means|includes|include|has the same meaning|shall|refers|—|–|-|,|\(|in relation|in respect)/i;
  const pairedRe = /^([“"'‘]\s*([^”"'’]+?)\s*[”"'’]\s+and\s+[“"'‘]\s*([^”"'’]+?)\s*[”"'’][-,]?)\s*(.*)$/i;

  for (let li = 0; li < splitLines.length; li++) {
    const line = splitLines[li];
    const nextLine = li + 1 < splitLines.length ? splitLines[li + 1] : "";
    const pm = !inPost ? line.match(pairedRe) : null;
    const m = !inPost && !pm ? line.match(DEF_START_RE) : null;

    if (pm) {
      if (current) defs.push(current);
      current = {
        quotedTerm: pm[1],
        bareTerm: pm[2].trim(),
        letter: (pm[2].trim()[0] || "#").toUpperCase(),
        restLines: pm[4] ? [pm[4]] : []
      };
    } else if (m) {
      if (current) defs.push(current);
      const quotedTerm = m[1];
      const bareTerm = m[2].trim();
      const rest = m[3];
      current = {
        quotedTerm,
        bareTerm,
        letter: (bareTerm[0] || "#").toUpperCase(),
        restLines: rest ? [rest] : []
      };
    } else if (current) {
      if (/^\(2\)/.test(line)) {
        defs.push(current);
        current = null;
        inPost = true;
        postamble.push(line);
      } else {
        current.restLines.push(line);
      }
    } else if (inPost) {
      postamble.push(line);
    } else {
      preamble.push(line);
    }
  }
  if (current) defs.push(current);

  const letters = [...new Set(defs.map((d) => (/[A-Z]/.test(d.letter) ? d.letter : "#")))].sort();
  const seenIds = new Map();
  const seenLetterAnchor = new Set();

  const preHtml = preamble.length
    ? `<p class="alc-law-box__title">${escapeHtml(preamble.join(" ").replace(/ ,/g, ","))}</p>`
    : "";

  const defRowsHtml = defs
    .map((d) => {
      let id = `def-${instSlug}-${slugifyId(d.bareTerm)}`;
      const cnt = seenIds.get(id) || 0;
      seenIds.set(id, cnt + 1);
      if (cnt > 0) id = `${id}-${cnt + 1}`;

      const letterAttr = !seenLetterAnchor.has(d.letter)
        ? ` data-def-letter="${escapeHtml(d.letter)}"`
        : "";
      seenLetterAnchor.add(d.letter);

      // Format sub-items (a), (b), (i) inside restLines
      const blocks = [];
      let lastL2 = "";
      let curL = 0;
      for (const rl of d.restLines) {
        const bm = rl.match(/^(\([0-9a-zA-Z]+\))\s+(.*)$/);
        if (bm) {
          const level = classifyMarker(bm[1], lastL2);
          if (level === 2) lastL2 = bm[1].slice(1, -1);
          curL = level;
          blocks.push({ marker: bm[1], text: bm[2], level });
        } else if (blocks.length > 0) {
          if (/^provided that\b/i.test(rl)) {
            blocks.push({ marker: "", text: rl, level: Math.max(0, curL - 1) });
          } else {
            blocks[blocks.length - 1].text += " " + rl;
          }
        } else {
          blocks.push({ marker: "", text: rl, level: 0 });
        }
      }

      const bodyHtml = blocks
        .map((b) => {
          const ct = b.text.replace(/ ,/g, ",");
          if (!b.marker) {
            return `<p class="alc-law-row alc-law-row--cont alc-law-level-${b.level}">${escapeHtml(ct)}</p>`;
          }
          return `<div class="alc-law-row alc-law-level-${b.level}"><span class="alc-law-row__marker">${escapeHtml(b.marker)}</span><span class="alc-law-row__text">${escapeHtml(ct)}</span></div>`;
        })
        .join("\n");

      return `<div class="alc-def-row" id="${escapeHtml(id)}"${letterAttr}>
  <p class="alc-def-row__term">${escapeHtml(d.quotedTerm.replace(/ ,/g, ","))}</p>
  <div class="alc-def-row__body">${bodyHtml}</div>
</div>`;
    })
    .join("\n");

  const postHtml = postamble.length
    ? `<p class="alc-law-row alc-law-row--cont alc-law-level-0">${escapeHtml(postamble.join(" ").replace(/ ,/g, ","))}</p>`
    : "";

  const azHtml =
    letters.length > 0
      ? `<nav class="alc-law-az alc-no-print" aria-label="Jump to definition letter">
  ${letters
    .map((L) => {
      const firstDef = defs.find((d) => d.letter === L);
      const targetId = `def-${instSlug}-${slugifyId(firstDef.bareTerm)}`;
      return `<a class="govuk-link alc-law-az__link" href="#${escapeHtml(targetId)}">${escapeHtml(L)}</a>`;
    })
    .join(" ")}
</nav>`
      : "";

  return { azHtml, innerHtml: `${preHtml}\n${defRowsHtml}\n${postHtml}` };
}

function renderStructuredLaw(rawContent, act, section) {
  const cleanedLines = String(rawContent || "")
    .split(/\r?\n/)
    .filter((line) => !/^\s*\d+(?:\s+\d+)*\s*$/.test(line))
    .map((line) => line.replace(/ ,/g, ",").trim())
    .filter((line) => line.length > 0);

  if (cleanedLines.length === 0) return { azHtml: "", innerHtml: "" };

  if (isDefinitionSection(act, section, cleanedLines)) {
    return renderDefinitionLaw(act, section, cleanedLines);
  }

  // First line(s) up to the first "(" marker = section title
  const titleLines = [];
  let idx = 0;
  while (idx < cleanedLines.length && !/^\([0-9a-zA-Z]+\)/.test(cleanedLines[idx])) {
    titleLines.push(cleanedLines[idx]);
    idx++;
    if (titleLines.length === 1 && idx < cleanedLines.length && !/^\([0-9a-zA-Z]+\)/.test(cleanedLines[idx])) {
      break;
    }
  }

  const titleHtml = titleLines.length
    ? `<p class="alc-law-box__title">${escapeHtml(titleLines.join(" ").replace(/ ,/g, ","))}</p>`
    : "";

  const bodyLines = cleanedLines.slice(idx);
  if (bodyLines.length === 0) return { azHtml: "", innerHtml: titleHtml };

  const expanded = [];
  for (const l of bodyLines) {
    const parts = l.split(/(?<=\])\s+(?=\([0-9a-zA-Z]+\)\s)/);
    for (const p of parts) expanded.push(p.trim());
  }

  const blocks = [];
  let lastLevel2 = "";
  let currentLevel = 0;

  for (const line of expanded) {
    const m = line.match(/^(\([0-9a-zA-Z]+\))\s+(.*)$/);
    if (m) {
      const marker = m[1];
      const text = m[2];
      const level = classifyMarker(marker, lastLevel2);
      if (level === 2) lastLevel2 = marker.slice(1, -1);
      currentLevel = level;
      blocks.push({ marker, text, level });
    } else if (blocks.length > 0) {
      if (/^provided that\b/i.test(line)) {
        const parentLevel = Math.max(0, currentLevel - 1);
        blocks.push({ marker: "", text: line, level: parentLevel });
      } else {
        blocks[blocks.length - 1].text += (blocks[blocks.length - 1].text ? " " : "") + line;
      }
    } else {
      blocks.push({ marker: "", text: line, level: 0 });
    }
  }

  const renderRow = (b) => {
    const cleanText = b.text.replace(/ ,/g, ",");
    if (!b.marker) {
      return `<p class="alc-law-row alc-law-row--cont alc-law-level-${b.level}">${escapeHtml(cleanText)}</p>`;
    }
    return `<div class="alc-law-row alc-law-level-${b.level}"><span class="alc-law-row__marker">${escapeHtml(b.marker)}</span><span class="alc-law-row__text">${escapeHtml(cleanText)}</span></div>`;
  };

  const level1Count = blocks.filter((b) => b.level === 1 && b.marker).length;
  const totalWords = cleanedLines.join(" ").split(/\s+/).filter(Boolean).length;
  const isLong = level1Count >= 3 && totalWords > 250;

  let bodyHtml = "";
  if (isLong) {
    const preRows = [];
    const subs = [];
    let curSub = null;
    for (const b of blocks) {
      if (b.level === 1 && b.marker) {
        if (curSub) subs.push(curSub);
        curSub = { marker: b.marker, firstText: b.text.replace(/ ,/g, ","), rows: [b] };
      } else if (curSub) {
        curSub.rows.push(b);
      } else {
        preRows.push(b);
      }
    }
    if (curSub) subs.push(curSub);

    const preHtml = preRows.map(renderRow).join("\n");
    const toggleBtn = `<button type="button" class="alc-law-sub-toggle alc-no-print" data-law-sub-toggle>Open all subsections</button>`;
    const subsHtml = subs
      .map((s) => {
        const words = s.firstText.trim().split(/\s+/).filter(Boolean);
        const preview = words.length > 12 ? words.slice(0, 12).join(" ") + "…" : words.join(" ");
        return `<details class="alc-law-sub">
<summary class="alc-law-sub__summary"><span class="alc-law-sub__marker">${escapeHtml(s.marker)}</span> <span class="alc-law-sub__preview" aria-hidden="true">${escapeHtml(preview)}</span><span class="govuk-visually-hidden">Subsection ${escapeHtml(s.marker)}</span></summary>
${s.rows.map(renderRow).join("\n")}
</details>`;
      })
      .join("\n");

    bodyHtml = `<div class="alc-law-body">\n${preHtml ? preHtml + "\n" : ""}${toggleBtn}\n${subsHtml}\n</div>`;
  } else {
    bodyHtml = `<div class="alc-law-body">${blocks.map(renderRow).join("\n")}</div>`;
  }

  return { azHtml: "", innerHtml: `${titleHtml}\n${bodyHtml}` };
}

module.exports = function (eleventyConfig) {
  const pathPrefix = process.env.ELEVENTY_PATH_PREFIX || "/";
  const sectionToUnit = loadSectionToUnitMap();
  const verifyResults = readVerifyResults();
  const isCheckPassed = (checkName) => {
    const c = verifyResults.checks && verifyResults.checks[checkName];
    return Boolean(c && c.passed === true);
  };
  const allCoreChecksPassed = () => {
    const checks = verifyResults.checks || {};
    const keys = Object.keys(checks);
    return keys.length > 0 && keys.every((k) => checks[k] && checks[k].passed === true);
  };

  eleventyConfig.addGlobalData("verifyResults", verifyResults);
  eleventyConfig.addFilter("verifiedBadge", function (passed, tooltip, isUnderReview) {
    return renderVerifiedBadge(Boolean(passed), tooltip, Boolean(isUnderReview));
  });

  eleventyConfig.addPlugin(EleventyHtmlBasePlugin);

  eleventyConfig.addPassthroughCopy({ "src/assets": "assets" });
  eleventyConfig.addPassthroughCopy({
    "node_modules/govuk-frontend/dist/govuk/govuk-frontend.min.js": "assets/govuk-frontend.min.js"
  });
  eleventyConfig.addPassthroughCopy({
    "node_modules/@fontsource-variable/public-sans/files/public-sans-latin-wght-normal.woff2": "assets/fonts/public-sans-latin-wght-normal.woff2"
  });

  eleventyConfig.addFilter("formatDate", formatDate);
  eleventyConfig.addFilter("slugifyId", slugifyId);
  eleventyConfig.addFilter("urlHost", (u) => { try { return new URL(u).hostname; } catch (e) { return ""; } });
  eleventyConfig.addFilter("longDate", (d) => { const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(d || "")); if (!m) return String(d || ""); const names = ["January","February","March","April","May","June","July","August","September","October","November","December"]; return `${Number(m[3])} ${names[Number(m[2]) - 1]} ${m[1]}`; });
  eleventyConfig.addFilter("byCategory", (list) => { const out = []; for (const c of list || []) { let g = out.find((x) => x.name === c.category); if (!g) { g = { name: c.category, items: [] }; out.push(g); } g.items.push(c); } return out; });

  eleventyConfig.addFilter("unitsByGroup", function (units, groupSlug) {
    return (units || [])
      .filter((u) => u.data && u.data.group === groupSlug)
      .sort((a, b) => (Number(a.data.order) || 1e6) - (Number(b.data.order) || 1e6) || String(a.data.id || "").localeCompare(String(b.data.id || "")));
  });

  eleventyConfig.addFilter("methodUnits", function (units, wanted) {
    return (units || []).filter((u) => Boolean(u.data && u.data.method_guide) === Boolean(wanted));
  });

  eleventyConfig.addFilter("findGroup", function (groups, slug) {
    return (groups || []).find((g) => g.slug === slug) || null;
  });

  eleventyConfig.addCollection("orderedUnits", function (collectionApi) {
    const groups = JSON.parse(
      fs.readFileSync(path.join(process.cwd(), "src/_data/groups.json"), "utf8")
    ).filter((g) => g.letter !== "m");
    const allUnits = collectionApi.getFilteredByTag("unit");
    const ordered = [];
    for (const g of groups) {
      const gu = allUnits
        .filter((u) => u.data && u.data.group === g.slug)
        .sort((a, b) => (Number(a.data.order) || 1e6) - (Number(b.data.order) || 1e6) || String(a.data.id || "").localeCompare(String(b.data.id || "")));
      ordered.push(...gu);
    }
    return ordered;
  });

  eleventyConfig.addFilter("prevUnit", function (orderedUnits, currentId) {
    const idx = (orderedUnits || []).findIndex((u) => u.data && u.data.id === currentId);
    return idx > 0 ? orderedUnits[idx - 1] : null;
  });

  // Splits a long rule into 1 to 3 short points at "; " and sentence ends. Nothing is added or dropped.
  eleventyConfig.addFilter("rulePoints", function (rule, cap) {
    const max = cap || 3;
    let parts = String(rule || "").split(/;\s+|\.\s+(?=[A-Z])/).map((s) => s.trim().replace(/\.$/, "")).filter(Boolean);
    if (!cap && parts.length > 3) parts = [parts[0], parts[1], parts.slice(2).join("; ")];
    if (parts.length > max) parts = parts.slice(0, max - 1).concat(parts.slice(max - 1).join("; "));
    // any point still over 30 words: split at a comma near the middle (punctuation kept, no words changed)
    const out = [];
    for (const p of parts) {
      let rest = p;
      while (rest.split(/\s+/).length > 30) {
        const w = rest.split(/\s+/);
        let cut = -1;
        for (let i = Math.floor(w.length / 2); i < w.length - 4; i++) if (/,$/.test(w[i])) { cut = i; break; }
        if (cut < 0) for (let i = Math.floor(w.length / 2); i > 4; i--) if (/,$/.test(w[i])) { cut = i; break; }
        if (cut < 0) break;
        out.push(w.slice(0, cut + 1).join(" ").replace(/,$/, ""));
        rest = w.slice(cut + 1).join(" ");
      }
      out.push(rest);
    }
    return out;
  });
  // Groups of 3 to 6 points, named by the sections they cover, for topics with more than 6 points.
  eleventyConfig.addFilter("chunkPoints", function (points) {
    const list = points || [];
    if (list.length <= 6) return [{ label: "", points: list }];
    const n = Math.ceil(list.length / 6);
    const size = Math.ceil(list.length / n);
    const out = [];
    for (let i = 0; i < list.length; i += size) {
      const pts = list.slice(i, i + size);
      const a = pts[0].ref.split("; ")[0];
      const b = pts[pts.length - 1].ref.split("; ").slice(-1)[0];
      out.push({ label: a === b ? `Law: ${a}` : `Law: ${a} to ${b}`, points: pts });
    }
    return out;
  });
  // Groups a list of strings into chunks of up to 6 with a "Points a to b" label when there are more than 6.
  eleventyConfig.addFilter("groupPoints", function (items) {
    const list = items || [];
    if (list.length <= 6) return [{ label: "", items: list }];
    const n = Math.ceil(list.length / 6);
    const size = Math.ceil(list.length / n);
    const out = [];
    for (let i = 0; i < list.length; i += size) {
      const part = list.slice(i, i + size);
      out.push({ label: `Points ${i + 1} to ${i + part.length}`, items: part });
    }
    return out;
  });
  eleventyConfig.addFilter("unitIndex", function (list, currentId) {
    return (list || []).findIndex((u) => u.data && u.data.id === currentId) + 1;
  });
  eleventyConfig.addFilter("nextUnit", function (orderedUnits, currentId) {
    const idx = (orderedUnits || []).findIndex((u) => u.data && u.data.id === currentId);
    return idx >= 0 && idx + 1 < orderedUnits.length ? orderedUnits[idx + 1] : null;
  });

  // 1. floorCase
  eleventyConfig.addPairedShortcode("floorCase", function (content) {
    const parts = String(content || "").split(/\n\s*---answer---\s*\n/i);
    const scenario = (parts[0] || "").trim();
    const answer = (parts[1] || "[PLACEHOLDER: Model answer]").trim();
    const unitId = (this.ctx && this.ctx.id) || "unit";
    const status = (this.ctx && this.ctx.status) || "";
    const panelId = `floor-answer-${unitId}`;
    const badge = status === "verified"
      ? " " + renderVerifiedBadge(isCheckPassed("verify-law-quotes"), "Checked against the law text and MRA copy dated 1 October 2026", false)
      : "";

    return `
<section class="alc-block alc-block--floor-case" id="floor-case" aria-labelledby="heading-floor-case">
  <h2 id="heading-floor-case" class="govuk-heading-m alc-block__heading">Worked example${badge}</h2>
  <div class="alc-floor-scenario">
    ${paragraphs(scenario)}
    <p class="govuk-body govuk-!-font-weight-bold">What would you do?</p>
  </div>
  <div class="alc-no-print">
    <details class="govuk-details alc-answer-details" id="${escapeHtml(panelId)}">
      <summary class="govuk-details__summary"><span class="govuk-details__summary-text">Show the answer</span></summary>
      <div class="govuk-details__text">
        <h3 class="govuk-heading-s">Suggested response</h3>
        ${paragraphs(answer)}
      </div>
    </details>
  </div>
  <div class="alc-print-only alc-floor-answer-print">
    <h3 class="govuk-heading-s">Worked example — Suggested response</h3>
    ${paragraphs(answer)}
  </div>
</section>`;
  });

  // 2. streetRule
  eleventyConfig.addPairedShortcode("streetRule", function (content) {
    return `
<section class="alc-block alc-block--street-rule" id="street-rule" aria-labelledby="heading-street-rule">
  <h2 id="heading-street-rule" class="govuk-heading-m alc-block__heading">Street rule</h2>
  <div class="alc-street-rule">
    ${paragraphs(content)}
  </div>
</section>`;
  });

  // 3. why
  eleventyConfig.addPairedShortcode("why", function (content) {
    const status = (this.ctx && this.ctx.status) || "";
    const badge = status === "verified"
      ? " " + renderVerifiedBadge(isCheckPassed("verify-law-quotes"), "Checked against the law text and MRA copy dated 1 October 2026", false)
      : "";
    return `
<section class="alc-block alc-block--why" id="why-this-law-exists" aria-labelledby="heading-why">
  <h2 id="heading-why" class="govuk-heading-m alc-block__heading">Why this law exists${badge}</h2>
  ${paragraphs(content)}
</section>`;
  });

  // 4. standard
  eleventyConfig.addPairedShortcode("standard", function (content, source) {
    const sourceHtml = source
      ? `<p class="govuk-body-s"><strong>Source:</strong> ${escapeHtml(source)}</p>`
      : "";
    return `
<section class="alc-block alc-block--standard" id="international-standard" aria-labelledby="heading-standard">
  <h2 id="heading-standard" class="govuk-heading-m alc-block__heading">International standard</h2>
  ${paragraphs(content)}
  ${sourceHtml}
</section>`;
  });

  // 5. law
  eleventyConfig.addPairedShortcode("law", function (content, act, section, sourceFile) {
    const secSlug = slugifyId(section);
    const { azHtml, innerHtml } = renderStructuredLaw(content, act, section);
    const status = (this.ctx && this.ctx.status) || "";
    const badge = status === "verified"
      ? " " + renderVerifiedBadge(isCheckPassed("verify-law-quotes"), `Checked against ${act}, ${section}, ${act === "Dangerous Drugs Act" ? "consolidated copy amended to Act 8 of 2025" : "MRA copy dated 1 October 2026"}`, false)
      : "";
    const subCount = (innerHtml.match(/alc-law-row__marker">\(\d+[A-Za-z]*\)</g) || []).length;
    const lawSummary = `Read the law as it is: ${section}${subCount ? ` (${subCount} subsection${subCount === 1 ? "" : "s"})` : ""}`;
    return `
<section class="alc-block alc-block--law" id="law-${escapeHtml(secSlug)}" aria-labelledby="heading-law-${escapeHtml(secSlug)}">
  <h2 id="heading-law-${escapeHtml(secSlug)}" class="govuk-heading-m alc-block__heading">Exact legal text: ${escapeHtml(section)}${badge}</h2>
  <details class="govuk-details alc-law-details">
    <summary class="govuk-details__summary"><span class="govuk-details__summary-text">${escapeHtml(lawSummary)}</span></summary>
    <div class="govuk-details__text">
      ${azHtml}
      <div class="alc-law-box" data-act="${escapeHtml(act)}" data-section="${escapeHtml(section)}" data-source-file="${escapeHtml(sourceFile)}">
        ${innerHtml}
      </div>
      <p class="alc-law-source">
        ${escapeHtml(act)}, ${escapeHtml(section)}. Checked against ${act === "Dangerous Drugs Act" ? "the consolidated copy (Laws of Mauritius, Attorney General's Office, amended to Act 8 of 2025)" : "the MRA copy dated 1 October 2026"}.
      </p>
    </div>
  </details>
</section>`;
  });

  // 6. flowchart
  const flowchartLib = require("./scripts/lib/flowchart.js");
  const FLOWCHART_SVGS = path.join(__dirname, "src/_data/flowchartSvgs.json");
  let flowchartCache = { mtime: 0, data: {} };
  function flowchartSvgs() {
    const st = fs.existsSync(FLOWCHART_SVGS) ? fs.statSync(FLOWCHART_SVGS).mtimeMs : 0;
    if (st !== flowchartCache.mtime) {
      flowchartCache = { mtime: st, data: st ? JSON.parse(fs.readFileSync(FLOWCHART_SVGS, "utf8")) : {} };
    }
    return flowchartCache.data;
  }
  eleventyConfig.addPairedShortcode("flowchart", function (content, title) {
    const diagram = String(content || "").trim();
    const t = String(title || "").trim();
    const svg = flowchartSvgs()[flowchartLib.hashDiagram(diagram)];
    if (!svg) throw new Error(`Flowchart not rendered: run npm run build:flowcharts (${t || "untitled"})`);
    const slug = t ? "-" + slugifyId(t) : "";
    const oneLine = String(svg).replace(/\s*\n\s*/g, " ");
    return `<section class="alc-block alc-block--flowchart" id="procedure-flowchart${slug}" aria-labelledby="heading-flowchart${slug}">
<h2 id="heading-flowchart${slug}" class="govuk-heading-m alc-block__heading">Procedure flowchart${t ? ": " + escapeHtml(t) : ""}</h2>
<div class="alc-flowchart" role="img" aria-label="${escapeHtml(flowchartLib.ariaLabel(t, diagram))}">${oneLine}</div>
<details class="govuk-details alc-no-print alc-flowchart__text"><summary class="govuk-details__summary"><span class="govuk-details__summary-text">Steps as text</span></summary><div class="govuk-details__text">${flowchartLib.stepsAsTextHtml(diagram)}</div></details>
</section>`;
  });

  // 7. limits
  eleventyConfig.addPairedShortcode("limits", function (content) {
    return `
<section class="alc-block alc-block--limits" id="limits" aria-labelledby="heading-limits">
  <h2 id="heading-limits" class="govuk-heading-m alc-block__heading">Limits</h2>
  ${paragraphs(content)}
</section>`;
  });

  // 7b. goDeeper + reading
  eleventyConfig.addPairedShortcode("goDeeper", function (content, question) {
    const qHtml = question
      ? `<p class="govuk-body govuk-!-font-weight-bold">${escapeHtml(question)}</p>`
      : "";
    return `
<section class="alc-block alc-block--go-deeper" aria-label="Go deeper">
  <details class="govuk-details alc-no-print">
    <summary class="govuk-details__summary">
      <span class="govuk-details__summary-text">Go deeper: this point is not settled</span>
    </summary>
    <div class="govuk-details__text">
      ${qHtml}
      ${paragraphs(content)}
    </div>
  </details>
  <div class="alc-print-only alc-go-deeper-print">
    <h2 class="govuk-heading-s">Go deeper: not settled</h2>
    ${qHtml}
    ${paragraphs(content)}
  </div>
</section>`;
  });

  eleventyConfig.addPairedShortcode("reading", function (content, label, sourceTitle, sourceUrl) {
    const title = String(sourceTitle || "").trim();
    const url = String(sourceUrl || "").trim();
    const sourceHtml = url
      ? `<p class="govuk-body-s alc-reading__source"><strong>Source:</strong> <a class="govuk-link" href="${escapeHtml(url)}" rel="noopener noreferrer">${escapeHtml(title || url)}</a><span class="alc-print-only"> (${escapeHtml(url)})</span></p>`
      : title
      ? `<p class="govuk-body-s alc-reading__source"><strong>Source:</strong> ${escapeHtml(title)}</p>`
      : "";

    return `
<div class="alc-reading">
  ${label ? `<h3 class="govuk-heading-s govuk-!-margin-bottom-1">${escapeHtml(label)}</h3>` : ""}
  ${paragraphs(content)}
  ${sourceHtml}
</div>`;
  });

  // Learn the method: official texts (WTO, WCO via MRA tariff, MRA guides)
  const INTL_MANIFEST_PATH = path.join(process.cwd(), "sources/international/manifest.json");
  const intlSources = () => {
    try {
      return JSON.parse(fs.readFileSync(INTL_MANIFEST_PATH, "utf8")).sources || [];
    } catch (e) {
      return [];
    }
  };

  eleventyConfig.addPairedShortcode("official", function (content, title, provision, sourceId) {
    const src = intlSources().find((s) => s.id === sourceId) || {};
    const slug = slugifyId(`${sourceId}-${provision}`);
    const lines = String(content || "")
      .trim()
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean)
      .map((l) => `<p class="govuk-body">${escapeHtml(l)}</p>`)
      .join("\n    ");
    const link = src.url
      ? `<a class="govuk-link" href="${escapeHtml(src.url)}" rel="noopener noreferrer">${escapeHtml(src.title || sourceId)}</a><span class="alc-print-only"> (${escapeHtml(src.url)})</span>`
      : escapeHtml(src.title || sourceId);
    const date = src.downloaded ? `, downloaded ${escapeHtml(src.downloaded)}` : "";
    return `
<section class="alc-block alc-block--law alc-block--official" id="official-${escapeHtml(slug)}" aria-labelledby="heading-official-${escapeHtml(slug)}">
  <h2 id="heading-official-${escapeHtml(slug)}" class="govuk-heading-m alc-block__heading">Official text: ${escapeHtml(provision)}</h2>
  <div class="alc-law-box alc-official-box" data-official-source="${escapeHtml(sourceId)}">
    ${lines}
  </div>
  <p class="alc-law-source">${escapeHtml(title)}, ${escapeHtml(provision)}. Copied word for word from ${link}${date}.</p>
</section>`;
  });

  eleventyConfig.addPairedShortcode("visual", function (content, title) {
    return `
<figure class="alc-visual">
  <figcaption class="govuk-body-s govuk-!-font-weight-bold">${escapeHtml(title || "")}</figcaption>
  ${String(content || "").trim()}
</figure>`;
  });

  // 8. recall
  eleventyConfig.addPairedShortcode("recall", function (content) {
    const unitId = (this.ctx && this.ctx.id) || "unit";
    const items = String(content || "")
      .trim()
      .split(/\n\s*---\s*\n/)
      .map((raw) => raw.trim())
      .filter(Boolean);

    const rendered = items
      .map((item, idx) => {
        const qMatch = item.match(/Q:\s*([\s\S]*?)(?=\nA:|$)/i);
        const aMatch = item.match(/A:\s*([\s\S]*)$/i);
        const q = qMatch ? qMatch[1].trim() : item;
        const a = aMatch ? aMatch[1].trim() : "[PLACEHOLDER: Answer]";
        const ansId = `recall-${unitId}-${idx + 1}`;

        return `
  <div class="alc-recall-item" data-recall-item="${idx + 1}">
    <p class="govuk-body alc-recall-item__q">Question ${idx + 1}: ${escapeHtml(q)}</p>
    <div class="alc-no-print">
      <details class="govuk-details alc-answer-details" id="${escapeHtml(ansId)}" data-recall-unit="${escapeHtml(unitId)}" data-recall-index="${idx + 1}">
        <summary class="govuk-details__summary"><span class="govuk-details__summary-text">Show the answer</span></summary>
        <div class="govuk-details__text">${paragraphs(a)}</div>
      </details>
    </div>
  </div>`;
      })
      .join("\n");

    return `
<section class="alc-block alc-block--recall" id="quick-recall" aria-labelledby="heading-recall">
  <h2 id="heading-recall" class="govuk-heading-m alc-block__heading">Quick recall</h2>
  <p class="govuk-body alc-no-print">Test your understanding. Open "Show the answer" to check each response.</p>
  ${rendered}
</section>`;
  });

  // Transform: wrap "What s.X means" in section.alc-meaning, convert Officer can/cannot tags, link "See s.X:" pointers, add Section N of M & Back to top
  eleventyConfig.addTransform("meaningPanels", function (content) {
    if (!this.page.outputPath || !this.page.outputPath.endsWith(".html")) return content;
    if (!/[\\/]units[\\/]/.test(this.page.outputPath)) return content;

    const prefix = pathPrefix.replace(/\/?$/, "/");
    const statusMatch = content.match(/data-unit-status="([^"]*)"/i);
    const unitStatus = statusMatch ? statusMatch[1] : "";
    const isVerifiedUnit = unitStatus === "verified";
    const meaningBadge = isVerifiedUnit
      ? " " + renderVerifiedBadge(isCheckPassed("verify-meaning-panels"), "Checked against the law text and MRA copy dated 1 October 2026", false)
      : "";
    const otherLawBadge = isVerifiedUnit
      ? " " + renderVerifiedBadge(isCheckPassed("verify-cross-references"), "Checked against the law text and MRA copy dated 1 October 2026", false)
      : "";
    const meaningRe = /(<h3>What\s+((?:s\.|reg\.|item\s+)[^\s<]+)\s+means<\/h3>[\s\S]*?)(?=<section\s+class="alc-block|<\/div>\s*<nav\s+class="govuk-pagination")/gi;
    const allMatches = content.match(meaningRe) || [];
    const totalSections = allMatches.length;
    let secIdx = 0;

    let out = content.replace(
      meaningRe,
      (match, block, secName) => {
        secIdx++;
        const slug = slugifyId(secName);
        const progressHtml = totalSections > 0
          ? `<p class="alc-section-progress govuk-body-s govuk-!-margin-bottom-1">Section ${secIdx} of ${totalSections}</p>\n`
          : "";
        let inner = block
          .replace(
            /^<h3>(What\s+[^<]+means)<\/h3>/i,
            `${progressHtml}<h3 class="alc-meaning__heading">$1${meaningBadge}</h3>`
          )
          .replace(
            /(<p>(?:<strong>)?Other law that applies:(?:<\/strong>)?)/gi,
            `$1${otherLawBadge}`
          )
          .replace(
            /<p>Officer can:<\/p>/gi,
            `<p class="alc-meaning__tag-row"><strong class="govuk-tag govuk-tag--green alc-tag-can">&#10003; Officer can</strong></p>`
          )
          .replace(
            /<p>Officer cannot:<\/p>/gi,
            `<p class="alc-meaning__tag-row"><strong class="govuk-tag govuk-tag--red alc-tag-cannot">&#10007; Officer cannot</strong></p>`
          )
          .replace(
            /See\s+((?:s\.|reg\.)[0-9]+[A-Z]{0,2}):/gi,
            (m, ref) => {
              const targetUnit = sectionToUnit.get(ref.toLowerCase());
              if (targetUnit) {
                return `<a class="govuk-link" href="${prefix}units/${targetUnit}/">See ${ref}</a>:`;
              }
              return m;
            }
          );
        const backTop = `<p class="alc-back-to-top alc-no-print"><a class="govuk-link" href="#top">Back to top</a></p>`;
        return `<section class="alc-meaning" id="meaning-${slug}">\n${inner}\n${backTop}\n</section>\n`;
      }
    );

    return out;
  });

  // Transform: move streetRule into top "In short" card and fold long tables (>5 rows) or long prose (>150 words)
  eleventyConfig.addTransform("unitBriefAndFolds", function (content) {
    if (!this.page.outputPath || !this.page.outputPath.endsWith(".html")) return content;
    if (!/[\\/]units[\\/]/.test(this.page.outputPath)) return content;

    let out = content;

    // B1: Move streetRule block into #alc-in-short-slot
    const streetRe = /<section class="alc-block alc-block--street-rule"[^>]*>[\s\S]*?<div class="alc-street-rule">([\s\S]*?)<\/div>\s*<\/section>/i;
    const sm = out.match(streetRe);
    if (sm) {
      const innerStreet = sm[1].trim();
      const inShortCard = `<section class="alc-brief-card alc-in-short" id="in-short" aria-labelledby="heading-in-short">
  <h2 id="heading-in-short" class="govuk-heading-s govuk-!-margin-bottom-2">In short</h2>
  <div class="alc-in-short__body">${innerStreet}</div>
</section>`;
      out = out.replace(streetRe, "");
      out = out.replace('<div id="alc-in-short-slot"></div>', inShortCard);
    } else {
      out = out.replace('<div id="alc-in-short-slot"></div>', "");
    }

    // B4: Fold govuk-table with > 5 body rows inside unit content
    out = out.replace(/<table class="govuk-table"[^>]*>[\s\S]*?<\/table>/gi, (tableHtml) => {
      const tbodyM = tableHtml.match(/<tbody[^>]*>([\s\S]*?)<\/tbody>/i);
      if (!tbodyM) return tableHtml;
      const rows = tbodyM[1].match(/<tr\b[^>]*>[\s\S]*?<\/tr>/gi) || [];
      if (rows.length <= 5) return tableHtml;
      const firstCols = rows
        .map((r) => {
          const cellM = r.match(/<t[hd][^>]*>([\s\S]*?)<\/t[hd]>/i);
          return cellM ? cellM[1].replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim() : "";
        })
        .filter(Boolean);
      const briefText = firstCols.slice(0, 8).join(", ") + (firstCols.length > 8 ? ` (and ${firstCols.length - 8} more)` : "");
      return `<p class="govuk-body-s alc-fold-brief"><strong>Covers:</strong> ${escapeHtml(briefText)}</p>
<details class="govuk-details alc-fold-details">
  <summary class="govuk-details__summary"><span class="govuk-details__summary-text">Show the full table (${rows.length} rows)</span></summary>
  <div class="govuk-details__text">${tableHtml}</div>
</details>`;
    });

    return out;
  });

  // Transform: put unit blocks in reading order (section groups, limits, example, why, recall)
  eleventyConfig.addTransform("unitReadingOrder", function (content) {
    if (!this.page.outputPath || !this.page.outputPath.endsWith(".html")) return content;
    if (!/[\\/]units[\\/]/.test(this.page.outputPath)) return content;
    return require("./scripts/lib/unit-layout").reorderUnit(content);
  });

  // Transform (Prompt 19, final link check): drop in-page links to law, meaning and glossary-letter ids that the page does not contain
  // (a listed section with no law block, a glossary letter with no entries), so no page has a dead anchor.
  eleventyConfig.addTransform("dropDeadAnchors", function (content) {
    if (!this.page.outputPath || !this.page.outputPath.endsWith(".html")) return content;
    if (!/href="#(?:law|meaning|letter|why)-/.test(content)) return content;
    const ids = new Set([...content.matchAll(/\sid="([^"]+)"/g)].map((m) => m[1]));
    const dead = (id) => /^(?:law|meaning|letter|why)-/.test(id) && !ids.has(id);
    let out = content.replace(/<li(?:\s[^>]*)?>\s*<a\s[^>]*href="#([^"]+)"[^>]*>[^<]*<\/a>\s*<\/li>\s*/g, (all, id) => (dead(id) ? "" : all));
    out = out.replace(/<a\s[^>]*href="#([^"]+)"[^>]*>([\s\S]*?)<\/a>/g, (all, id, text) => (dead(id) ? text : all));
    return out;
  });

  // Transform: link first use of each defined term in teaching paragraphs (never inside law boxes, headings, or links)
  eleventyConfig.addTransform("linkDefinedTerms", function (content) {
    if (!this.page.outputPath || !this.page.outputPath.endsWith(".html")) return content;
    if (!/[\\/]units[\\/]/.test(this.page.outputPath)) return content;

    const glossaryPath = path.join(process.cwd(), "content/glossary.json");
    if (!fs.existsSync(glossaryPath)) return content;
    const glossary = JSON.parse(fs.readFileSync(glossaryPath, "utf8"));
    if (!glossary.length) return content;

    const prefix = pathPrefix.replace(/\/?$/, "/");

    // Determine primary instrument of this unit from its first data-act="..."
    const actM = content.match(/data-act="([^"]+)"/i);
    const primaryInst = actM ? actM[1] : "Customs Act";

    // Filter glossary to primary instrument (fallback to Customs Act if Freeport Act)
    let candidates = glossary.filter((g) => g.instrument === primaryInst);
    if (candidates.length === 0) {
      candidates = glossary.filter((g) => g.instrument === "Customs Act");
    }

    // Build term patterns sorted longest-first (skip 1-2 char terms to avoid noise)
    const patterns = [];
    for (const entry of candidates) {
      const forms = (entry.forms || [entry.term]).filter((f) => f.length >= 3);
      for (const f of forms) {
        patterns.push({ form: f, entry });
      }
    }
    patterns.sort((a, b) => b.form.length - a.form.length);

    const linkedIds = new Set();
    const usedEntries = [];

    // Protect law boxes, headings, and existing anchors by processing only <p ...>...</p> outside .alc-law-box
    // Split on law-box sections so we never touch them
    const segments = content.split(/(<section class="alc-block alc-block--law"[\s\S]*?<\/section>)/gi);

    const processed = segments.map((seg, idx) => {
      if (idx % 2 === 1) return seg; // Law box section: untouched!

      return seg.replace(/(<p(?:\s+class="govuk-body")?>)([\s\S]*?)(<\/p>)/gi, (full, openP, inner, closeP) => {
        // Skip paragraphs that are already inside tags/headings or contain no plain text
        if (/<h[1-6]|alc-meaning__tag-row|alc-law-source/i.test(openP)) return full;

        let updatedInner = inner;
        const matchedHere = [];

        // Split inner by HTML tags so we never match inside tag attributes or existing <a>...</a>
        let inAnchor = false;
        const tokens = updatedInner.split(/(<[^>]+>)/g);
        for (let t = 0; t < tokens.length; t++) {
          const tok = tokens[t];
          if (tok.startsWith("<")) {
            if (/^<a\b/i.test(tok)) inAnchor = true;
            else if (/^<\/a>/i.test(tok)) inAnchor = false;
            continue;
          }
          if (inAnchor || !tok.trim()) continue;

          let textPart = tok;
          for (const pat of patterns) {
            if (linkedIds.has(pat.entry.id)) continue;
            const esc = pat.form.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
            const re = new RegExp(`\\b(${esc})\\b`, "i");
            const m = textPart.match(re);
            if (m) {
              linkedIds.add(pat.entry.id);
              matchedHere.push(pat.entry);
              usedEntries.push(pat.entry);
              textPart = textPart.replace(
                re,
                `<a class="govuk-link alc-term-link" href="${prefix}glossary/#${escapeHtml(pat.entry.id)}">$1</a>`
              );
              break; // Never match a second pattern inside the newly inserted <a> tag
            }
          }
          tokens[t] = textPart;
        }

        if (matchedHere.length === 0) return full;

        const detailsHtml = matchedHere
          .map(
            (e) =>
              `<details class="govuk-details alc-term-details alc-no-print"><summary class="govuk-details__summary"><span class="govuk-details__summary-text">What &lsquo;${escapeHtml(e.term)}&rsquo; means in law</span></summary><div class="govuk-details__text"><p class="govuk-body">${escapeHtml(e.definition)}</p><p class="govuk-body-s govuk-!-margin-bottom-0">${escapeHtml(e.instrument)}, ${escapeHtml(e.section)}. Checked against the MRA copy dated 1 October 2026.</p></div></details>`
          )
          .join("\n");

        return `${openP}${tokens.join("")}${closeP}\n${detailsHtml}`;
      });
    });

    let finalHtml = processed.join("");

    // Append print-only footnotes at the bottom of .alc-unit-content
    if (usedEntries.length > 0) {
      const footItems = usedEntries
        .map(
          (e) =>
            `<li><strong>${escapeHtml(e.term)}</strong> (${escapeHtml(e.instrument)}, ${escapeHtml(e.section)}): ${escapeHtml(e.definition)}</li>`
        )
        .join("\n");
      const footnotesHtml = `\n<section class="alc-print-only alc-term-footnotes" aria-label="Definitions in this unit">
  <h2 class="govuk-heading-s">Definitions in this unit</h2>
  <ul class="govuk-list">${footItems}</ul>
</section>\n`;
      finalHtml = finalHtml.replace(
        /(<nav class="govuk-pagination)/,
        `${footnotesHtml}$1`
      );
    }

    return finalHtml;
  });

  return {
    pathPrefix,
    markdownTemplateEngine: "njk",
    htmlTemplateEngine: "njk",
    dir: {
      input: ".",
      includes: "src/_includes",
      data: "src/_data",
      output: "dist"
    }
  };
};
