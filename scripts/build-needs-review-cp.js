#!/usr/bin/env node
// Builds sources/needs-review-consumer-protection.md from the amending notices in sources/extra/consumer-protection/ (Prompt 19, STEP 3)
'use strict';
const fs = require('fs'), path = require('path');
const ROOT = path.resolve(__dirname, '..');
const DIR = path.join(ROOT, 'sources/extra/consumer-protection');
const LIST = fs.readFileSync(path.join(ROOT, 'sources/extra/consumer-protection/notices.tsv'), 'utf8').trim().split(/\r?\n/).map((l) => l.split('\t'));
const TAUGHT = {
  CPIR: ['3', '4', '5', '6', '7', '8', '9', '10'],
  CPSR: ['5', '6', '7'],
  TSR: ['3', '8'],
};
const rows = []; const hits = {};
for (const [file, parent, label] of LIST) {
  const txtp = path.join(DIR, file.replace(/\.pdf$/i, '.txt'));
  const pdfp = path.join(DIR, file);
  let regs = []; let scheds = []; let note = '';
  if (!fs.existsSync(pdfp)) { rows.push([label, parent, 'not downloaded', 'no']); continue; }
  const t = fs.existsSync(txtp) ? fs.readFileSync(txtp, 'utf8').replace(/\s+/g, ' ') : '';
  if (t.length < 200) { rows.push([label, parent, 'text not readable (scanned PDF); amended regulations unknown', 'yes (no text layer)']); (hits[parent] = hits[parent] || {}).__scan = (hits[parent].__scan || []).concat(label); continue; }
  for (const m of t.matchAll(/[Rr]egulations? (\d+[A-Z]?)(?:\s*\(\d+\))?(?:\s*(?:,|and|to)\s*(\d+[A-Z]?))*/g)) regs.push(m[1]);
  for (const m of t.matchAll(/\b(First|Second|Third|Fourth|Fifth|Sixth|Seventh|Eighth)?\s*Schedule\b/g)) scheds.push((m[1] ? m[1] + ' ' : '') + 'Schedule');
  regs = [...new Set(regs)].filter((r) => !/^\d{4}$/.test(r)); scheds = [...new Set(scheds)];
  const said = [...t.matchAll(/(?:[Rr]egulation \d+[A-Z]?|[Ss]chedule|[Rr]egulations)[^.;]{0,40}?(?:is|are) (?:amended|revoked|repealed|replaced)/g)].map((m) => m[0]);
  rows.push([label, parent, (regs.length ? 'regulation ' + regs.join(', ') : 'no regulation number named') + '; ' + (scheds.length ? scheds.join(', ') : 'no Schedule named') + (said.length ? ' (as written: ' + [...new Set(said)].join(' / ') + ')' : ''), 'yes']);
  for (const r of regs) { (hits[parent] = hits[parent] || {})[r] = (hits[parent][r] || []).concat(label); }
}
let md = '# Consumer protection amendments to check (Prompt 19)\n\nThe four units quote each regulation as first made (or the Act as downloaded on 2026-12-19). Amendments are flagged here, never applied.\n\n';
md += '| GN | Parent | Regulations and Schedules named in the notice (as written) | Downloaded |\n|---|---|---|---|\n';
for (const r of rows) md += '| ' + r.join(' | ') + ' |\n';
md += '\n## Taught regulations that appear in the table\n\nA regulation is listed when a notice names it, so a notice that only refers to it is listed too (this errs on the side of flagging).\n\n';
const flagged = {};
for (const [parent, regs] of Object.entries(TAUGHT)) {
  for (const r of regs) {
    const l = (hits[parent] || {})[r] || [];
    if (l.length) { md += '- reg.' + r + ' ' + parent + ': ' + [...new Set(l)].join('; ') + '\n'; flagged[parent] = true; }
  }
  const sc = (hits[parent] || {}).__scan || [];
  if (sc.length) { md += '- ' + parent + ': notices with no readable text, so any taught regulation may be amended: ' + sc.join('; ') + '\n'; flagged[parent] = true; }
}
md += '\n## Not applied\n\nCPPSCA (Act 12 of 1998) was downloaded as the consolidated copy with amendments to Act 11 of 2024; its amendment footnotes are inside the quoted text.\n';
fs.writeFileSync(path.join(ROOT, 'sources/needs-review-consumer-protection.md'), md);
console.log(JSON.stringify(flagged));
