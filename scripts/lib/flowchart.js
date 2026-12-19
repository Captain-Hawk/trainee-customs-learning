// scripts/lib/flowchart.js
// Shared helpers for procedure flowcharts: find {% flowchart %} blocks in a unit,
// hash a diagram (the key used in src/_data/flowchartSvgs.json), and read its
// boxes and arrows so the build can write "Steps as text" and the checks can read refs.
const crypto = require("crypto");

const BLOCK_RE = /\{%\s*flowchart(?:\s+"([^"]*)")?\s*%\}([\s\S]*?)\{%\s*endflowchart\s*%\}/g;

function extractFlowcharts(body) {
  const out = [];
  let m;
  BLOCK_RE.lastIndex = 0;
  while ((m = BLOCK_RE.exec(String(body || ""))) !== null) {
    out.push({ title: (m[1] || "").trim(), diagram: m[2].trim() });
  }
  return out;
}

function hashDiagram(diagram) {
  return crypto.createHash("sha1").update(String(diagram || "").trim().replace(/\r\n/g, "\n")).digest("hex");
}

// Boxes: lines like  A["text"]  or  B{"text"}  (one per line, declared before the arrows).
// Arrows: lines like  A --> B  or  A -->|label| B
function parseDiagram(diagram) {
  const nodes = [];
  const byId = {};
  const edges = [];
  for (const raw of String(diagram || "").split(/\r?\n/)) {
    const line = raw.trim();
    let m = line.match(/^([A-Za-z][A-Za-z0-9_]*)(\["|\{")(.*)("\]|"\})$/);
    if (m) {
      const node = { id: m[1], text: m[3], decision: m[2] === '{"' };
      nodes.push(node);
      byId[node.id] = node;
      continue;
    }
    m = line.match(/^([A-Za-z][A-Za-z0-9_]*)\s*-->\s*(?:\|([^|]*)\|\s*)?([A-Za-z][A-Za-z0-9_]*)$/);
    if (m) edges.push({ from: m[1], label: (m[2] || "").trim(), to: m[3] });
  }
  return { nodes, byId, edges };
}

// The section reference of a box is the bracketed group at the very end of its text.
function trailingRef(text) {
  const s = String(text || "").trim();
  if (!s.endsWith(")")) return "";
  let depth = 0;
  for (let i = s.length - 1; i >= 0; i--) {
    if (s[i] === ")") depth++;
    else if (s[i] === "(") {
      depth--;
      if (depth === 0) return s.slice(i + 1, -1);
    }
  }
  return "";
}

// "s.24A(3)(a)-(b), reg.10" -> ["s.24A", "reg.10"]
function refSections(ref) {
  return [...String(ref || "").matchAll(/\b(s|reg)\.(\d+[A-Z]*)/g)].map((m) => `${m[1]}.${m[2]}`);
}

function escapeHtml(str) {
  return String(str || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

// Ordered list of the boxes; under each box, where its arrows lead.
function stepsAsTextHtml(diagram) {
  const { nodes, byId, edges } = parseDiagram(diagram);
  const num = {};
  nodes.forEach((n, i) => { num[n.id] = i + 1; });
  const items = nodes.map((n) => {
    const outs = edges.filter((e) => e.from === n.id && byId[e.to]);
    const straightOn = outs.length === 1 && !outs[0].label && num[outs[0].to] === num[n.id] + 1;
    const sub = outs.length && !straightOn
      ? `<ul class="govuk-list">${outs
          .map((e) => `<li>${e.label ? escapeHtml(e.label) + ": " : ""}go to step ${num[e.to]}</li>`)
          .join("")}</ul>`
      : "";
    return `<li>${escapeHtml(n.text)}${sub}</li>`;
  });
  return `<ol class="govuk-list govuk-list--number alc-flowchart__steps">${items.join("")}</ol>`;
}

function ariaLabel(title, diagram) {
  const { nodes } = parseDiagram(diagram);
  const head = title ? `Flowchart: ${title}.` : "Flowchart.";
  return `${head} ${nodes.length} steps. The same steps are listed as text below the chart.`;
}

module.exports = {
  extractFlowcharts,
  hashDiagram,
  parseDiagram,
  trailingRef,
  refSections,
  stepsAsTextHtml,
  ariaLabel,
  escapeHtml
};
