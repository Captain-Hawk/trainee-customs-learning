#!/usr/bin/env node
// verify-consumer-protection.js (Prompt 19)
'use strict';
const fs = require('fs');
const path = require('path');
const ROOT = path.resolve(__dirname, '..');
const errs = [];
const fail = (m) => errs.push(m);
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');
const exists = (p) => fs.existsSync(path.join(ROOT, p));
const norm = (t) => t.replace(/\s+/g, ' ').trim();

const SOURCES = {
  'cp-control-of-imports-regs.txt': ['Control of Imports', '160'],
  'cp-price-supplies-control-act.txt': ['Price and Supplies Control', '28B'],
  'cp-safety-requirements-regs.txt': ['Safety Requirements', '142'],
  'toys-safety-regs.txt': ['Toys', '262'],
};
const srcText = {};
for (const [f, must] of Object.entries(SOURCES)) {
  const p = 'sources/text/' + f;
  if (!exists(p)) { fail('missing source text ' + p); continue; }
  const t = read(p);
  if (t.length < 500) fail('source text too short: ' + p);
  for (const m of must) if (!t.includes(m)) fail(p + ' does not contain "' + m + '"');
  srcText[f] = norm(t);
}

const DIR = 'content/units/consumer-protection-goods';
const ids = [1, 2, 3, 4].map((n) => 'consumer-protection-goods-0' + n);
for (const id of ids) {
  const p = DIR + '/' + id + '.md';
  if (!exists(p)) { fail('missing unit ' + p); continue; }
  const u = read(p);
  if (!/^group:\s*consumer-protection-goods\s*$/m.test(u)) fail(id + ': group must be consumer-protection-goods');
  if (u.includes('COPY HERE')) fail(id + ': law block still has COPY HERE');
  if (u.includes('DOWNLOAD-DATE')) fail(id + ': DOWNLOAD-DATE not replaced');
  const st = (u.match(/^status:\s*(\S+)/m) || [])[1];
  if (!['verified', 'under-review'].includes(st)) fail(id + ': status must be verified or under-review');
  if (st === 'under-review' && !/quotes the regulation as first made/.test(u)) fail(id + ': under-review unit needs the amendment warning');
  const re = /\{%\s*law\s+"([^"]+)",\s*"([^"]+)",\s*"([^"]+)"\s*%\}([\s\S]*?)\{%\s*endlaw\s*%\}/g;
  let m; let lawAll = ''; let blocks = 0;
  while ((m = re.exec(u))) {
    blocks++;
    const [, , sec, file, body] = m;
    const b = norm(body);
    if (b.length < 20) { fail(id + ' ' + sec + ': law block empty'); continue; }
    if (!srcText[file]) { fail(id + ' ' + sec + ': unknown source ' + file); continue; }
    if (!srcText[file].includes(b)) fail(id + ' ' + sec + ': law text is not an exact copy from ' + file);
    lawAll += ' ' + b;
  }
  if (blocks === 0) fail(id + ': no law blocks');
  // every figure taught outside the law blocks must appear in this unit's law text
  const teach = u.replace(re, ' ').replace(/^---[\s\S]*?\n---/, ' ');
  const figs = teach.match(/\b\d{1,3}(?:,\d{3})+\b|\b\d+\s+(?:rupees|months|years|toys)\b/g) || [];
  for (const f of new Set(figs)) {
    const num = f.match(/[\d,]+/)[0];
    if (!lawAll.includes(num)) fail(id + ': figure "' + f + '" is not in its law text');
  }
}

if (!exists('sources/needs-review-consumer-protection.md')) fail('missing sources/needs-review-consumer-protection.md');
else {
  const n = read('sources/needs-review-consumer-protection.md');
  for (const a of ['CPIR', 'CPSR', 'TSR']) if (!n.includes(a)) fail('needs-review file does not mention ' + a);
}
const groups = read('src/_data/groups.json');
if (!/"slug":\s*"consumer-protection-goods"/.test(groups)) fail('groups.json: chapter consumer-protection-goods missing');
// letter o was already taken by Officers' powers (Prompt 14I), so the chapter letter is read from groups.json
const cpGroup = JSON.parse(groups).find((g) => g.slug === 'consumer-protection-goods');
const cpLetter = cpGroup ? cpGroup.letter : 'o';
if (!new RegExp('^# ' + cpLetter + '\\s*$', 'm').test(read('content/summaries.txt'))) fail('summaries.txt: "# ' + cpLetter + '" missing');
const watch = read('sources/watch.json');
for (const f of ['GN%20160%20of%202017', 'Price%20and%20Supplies', 'Safety%20Requirements%20Regulations%202019', 'GN%20262%20of%202021', 'Acts-and-Regulations.aspx']) {
  if (!watch.includes(f)) fail('watch.json: no entry matching ' + f);
}

if (errs.length) { console.error('verify-consumer-protection FAILED'); errs.forEach((e) => console.error(' - ' + e)); process.exit(1); }
console.log('verify-consumer-protection OK (4 units, 4 sources)');
