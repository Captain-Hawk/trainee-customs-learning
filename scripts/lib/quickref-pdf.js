const fs = require("fs");
const path = require("path");

function esc(s) {
  return String(s || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function quickRefPdfHtml() {
  const dir = path.join(process.cwd(), "content/quick-reference");
  const read = (f) => JSON.parse(fs.readFileSync(path.join(dir, f), "utf8"));
  const s156 = read("s156.json");
  const timeLimits = read("time-limits.json");
  const penalties = read("penalties.json");
  const seizures = read("seizures.json");

  const checkedAgainst =
    "MRA copies of the Customs Act, Customs Regulations, Excise Act and Excise Regulations dated 1 October 2026, and the Freeport Act dated 1 September 2026";

  const changeHtml = (c) =>
    c ? `<div style="margin-top:4px;font-size:8.5pt;color:#505a5f;"><strong>Changed in 2026:</strong> ${esc(c)}</div>` : "";

  const s156Html = `
    <div style="background:#fcfaf5;border:1px solid #ddd6c8;border-left:5px solid #d4351c;padding:12px 14px;margin:12px 0;break-inside:avoid;">
      <p style="margin:0 0 4px 0;font-size:8.5pt;font-weight:700;text-transform:uppercase;color:#942514;">The main offence section Customs uses</p>
      <h2 style="margin:0 0 8px 0;border:0;padding:0;">${esc(s156.title)}</h2>
      <p><strong>${esc(s156.offence_intro)}</strong></p>
      <ul>${s156.limbs.map((l) => `<li>${esc(l.text)} (${esc(l.ref)})</li>`).join("")}</ul>
      <p><strong>shall commit an offence.</strong></p>
      <h3>Penalty on conviction</h3>
      <table style="width:100%;border-collapse:collapse;font-size:9.5pt;margin-bottom:8px;">
        <thead><tr><th style="text-align:left;border-bottom:2px solid #0b0c0c;padding:4px 6px;">When</th><th style="text-align:left;border-bottom:2px solid #0b0c0c;padding:4px 6px;">Penalty</th><th style="text-align:left;border-bottom:2px solid #0b0c0c;padding:4px 6px;">Law</th></tr></thead>
        <tbody>${s156.penalties.map((p) => `<tr><td style="border-bottom:1px solid #ddd6c8;padding:4px 6px;">${esc(p.when)}</td><td style="border-bottom:1px solid #ddd6c8;padding:4px 6px;">${esc(p.penalty)}</td><td style="border-bottom:1px solid #ddd6c8;padding:4px 6px;">${esc(p.ref)}</td></tr>`).join("")}</tbody>
      </table>
      <div style="border-left:4px solid #505a5f;padding:6px 10px;margin:8px 0;font-size:9.5pt;">
        <strong>Changed by the Finance Act 2026:</strong> ${esc(s156.change)}
      </div>
      <h3>Read with</h3>
      <ul style="font-size:9.5pt;">${s156.read_with.map((r) => `<li>${esc(r.text)} <strong>(${esc(r.ref)})</strong></li>`).join("")}</ul>
    </div>`;

  const tblStyle = `width:100%;border-collapse:collapse;font-size:9pt;margin-bottom:16px;`;
  const thStyle = `text-align:left;border-bottom:2px solid #0b0c0c;padding:5px 6px;background:#f7f3ea;`;
  const tdStyle = `border-bottom:1px solid #ddd6c8;padding:5px 6px;vertical-align:top;`;

  const tlHtml = `
    <h2 style="page-break-before:always;">Time limits (${timeLimits.length})</h2>
    <table style="${tblStyle}">
      <thead style="display:table-header-group;"><tr><th style="${thStyle}width:16%;">Time limit</th><th style="${thStyle}">Rule</th><th style="${thStyle}width:18%;">Law</th></tr></thead>
      <tbody>${timeLimits.map((r) => `<tr style="break-inside:avoid;"><td style="${tdStyle}"><strong>${esc(r.figure)}</strong></td><td style="${tdStyle}">${esc(r.rule)}</td><td style="${tdStyle}">${esc(r.ref)}${changeHtml(r.change)}</td></tr>`).join("")}</tbody>
    </table>`;

  const penHtml = `
    <h2 style="page-break-before:always;">Fines, penalties and interest (${penalties.length})</h2>
    <table style="${tblStyle}">
      <thead style="display:table-header-group;"><tr><th style="${thStyle}width:42%;">Offence or failure</th><th style="${thStyle}">Fine, penalty or interest</th><th style="${thStyle}width:16%;">Law</th></tr></thead>
      <tbody>${penalties.map((r) => `<tr style="break-inside:avoid;"><td style="${tdStyle}">${esc(r.offence)}</td><td style="${tdStyle}">${esc(r.penalty)}</td><td style="${tdStyle}">${esc(r.ref)}${changeHtml(r.change)}</td></tr>`).join("")}</tbody>
    </table>`;

  const seizHtml = `
    <h2 style="page-break-before:always;">Seizure and forfeiture (${seizures.length})</h2>
    <table style="${tblStyle}">
      <thead style="display:table-header-group;"><tr><th style="${thStyle}width:16%;">Who acts</th><th style="${thStyle}width:24%;">What</th><th style="${thStyle}width:18%;">When</th><th style="${thStyle}">What happens next</th><th style="${thStyle}width:14%;">Law</th></tr></thead>
      <tbody>${seizures.map((r) => `<tr style="break-inside:avoid;"><td style="${tdStyle}">${esc(r.who)}</td><td style="${tdStyle}">${esc(r.what)}</td><td style="${tdStyle}">${esc(r.when)}</td><td style="${tdStyle}">${esc(r.next)}</td><td style="${tdStyle}">${esc(r.ref)}${changeHtml(r.change)}</td></tr>`).join("")}</tbody>
    </table>`;

  const allowRows = JSON.parse(fs.readFileSync(path.join(process.cwd(), "content/allowances/allowances.json"), "utf8"));
  const allowHtml = `
    <h2 style="page-break-before:always;">Passenger and crew allowances (${allowRows.length})</h2>
    <table style="${tblStyle}">
      <thead style="display:table-header-group;"><tr><th style="${thStyle}width:22%;">Allowance</th><th style="${thStyle}">Rule</th><th style="${thStyle}width:22%;">Law</th></tr></thead>
      <tbody>${allowRows.map((r) => `<tr style="break-inside:avoid;"><td style="${tdStyle}"><strong>${esc(r.figure)}</strong></td><td style="${tdStyle}">${esc(r.rule)}</td><td style="${tdStyle}">${esc(r.ref)}</td></tr>`).join("")}</tbody>
    </table>`;

  return `
    <h1>Quick reference &middot; Time limits, fines and seizures</h1>
    <p class="meta">Checked against ${esc(checkedAgainst)}.</p>
    <p class="meta">CA Customs Act &middot; CR Customs Regulations &middot; EA Excise Act &middot; ER Excise Regulations &middot; FA Freeport Act</p>
    ${s156Html}
    ${tlHtml}
    ${penHtml}
    ${seizHtml}
    ${allowHtml}
  `;
}

module.exports = { quickRefPdfHtml };
