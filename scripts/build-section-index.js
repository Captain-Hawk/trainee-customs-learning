const fs = require("fs");
const path = require("path");

const ROOT = process.cwd();
const TEXT_DIR = path.join(ROOT, "sources/text");
const COVERAGE_CSV = path.join(ROOT, "content/coverage-map.csv");
const NEEDS_REVIEW_MD = path.join(ROOT, "sources/needs-review.md");

const INSTRUMENTS = [
  { file: "customs-act.txt", name: "Customs Act", prefix: "s." },
  { file: "customs-regulations.txt", name: "Customs Regulations", prefix: "reg." },
  { file: "excise-act.txt", name: "Excise Act", prefix: "s." },
  { file: "excise-regulations.txt", name: "Excise Regulations", prefix: "reg." },
  { file: "freeport-act.txt", name: "Freeport Act", prefix: "s." }
];

function csvEscape(val) {
  const str = String(val === undefined || val === null ? "" : val);
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

function cleanTocTitle(raw) {
  let s = String(raw || "").trim();
  // Strip dot leaders and trailing page numbers (e.g. "Title ...... 12" or "Title 12")
  s = s.replace(/\.{2,}\s*\d*\s*$/g, "").trim();
  s = s.replace(/\s+\d+\s*$/g, "").trim();
  // Strip trailing standalone dot left over from "Short Title."
  s = s.replace(/\.+$/, "").trim();
  return s;
}

function isRepealedText(text) {
  return /\b(repealed|revoked|deleted)\b/i.test(String(text || ""));
}

function normaliseForCompare(text) {
  return String(text || "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

function findBodyStart(lines) {
  // Body starts at the second occurrence of "1. Short title" / "1 SHORT TITLE" (after line 25)
  for (let i = 25; i < lines.length; i++) {
    const l = lines[i].trim();
    if (/^1\.?\s+Short\s+[Tt]itle\b/i.test(l) || /^1\s+SHORT\s+TITLE\b/.test(l)) {
      return i; // 0-based index
    }
  }
  // Fallback for Excise Regulations: look for "1." after Contents (after line 30)
  for (let i = 30; i < lines.length; i++) {
    const l = lines[i].trim();
    if (/^1\.\s+/.test(l) && !/\.{3,}/.test(l)) {
      return i;
    }
  }
  return 0;
}

function findFirstScheduleLine(lines, bodyStart) {
  const schedStartRe = /^(?:SCHEDULES|(?:FIRST|SECOND|THIRD|FOURTH|FIFTH|SIXTH|SEVENTH|EIGHTH|NINTH|TENTH|ELEVENTH|TWELFTH)\s+SCHEDULE)\b/;
  for (let i = bodyStart + 1; i < lines.length; i++) {
    const l = lines[i].trim();
    if (schedStartRe.test(l) && l.length < 80) {
      return i; // 0-based index
    }
    if (/^First\s+Schedule\b/.test(l) && l.length < 40 && !/[;,]/.test(l)) {
      return i;
    }
  }
  return lines.length;
}

function findSchedulesInBody(lines, firstScheduleLine) {
  const schedules = [];
  const seen = new Set();
  const schedRe = /^((?:FIRST|SECOND|THIRD|FOURTH|FIFTH|SIXTH|SEVENTH|EIGHTH|NINTH|TENTH)\s+SCHEDULE)\*?\s*(?:[—–-]\s*(.*))?$/;
  for (let i = firstScheduleLine; i < lines.length; i++) {
    const l = lines[i].trim();
    if (l.length > 90) continue;
    const m = l.match(schedRe);
    if (m) {
      const id = m[1].replace(/\s+/g, " ").trim();
      if (!seen.has(id)) {
        seen.add(id);
        let title = (m[2] || "").trim();
        if (!title && i + 1 < lines.length) {
          const next = lines[i + 1].trim();
          if (next && next.length < 90 && !/^\(/.test(next) && !/^PART\b/.test(next)) {
            title = next;
          }
        }
        schedules.push({
          section: id,
          title,
          status: isRepealedText(l + " " + title) ? "repealed" : "in force",
          body_line: i + 1
        });
      }
    }
  }
  return schedules;
}

function parseTocEntries(lines, bodyStart, prefix) {
  const tocLines = lines.slice(0, bodyStart);
  const entries = [];
  const seenNumbers = new Set();

  const partRe = /^(PART\s+[IVXLCDM]+[A-Z]?)\s*(?:[—–-]\s*(.*))?$/i;
  const schedRe = /^((?:FIRST|SECOND|THIRD|FOURTH|FIFTH|SIXTH|SEVENTH|EIGHTH|NINTH|TENTH)\s+SCHEDULE)\b/i;
  // Section/regulation in TOC: "12A. Heading", "16AA. Heading", "18C Transaction...", "35A.Sale..."
  const numRe = /^(\d+[A-Z]{0,2})(?:\s*\.\s*|\s+)(.*)$/;

  for (let i = 0; i < tocLines.length; i++) {
    const raw = tocLines[i].trim();
    if (!raw) continue;
    if (/^(Contents|ARRANGEMENT OF SECTIONS|01\.\d{2}\.\d{4})/i.test(raw)) continue;
    if (/^(THE |Act |Government Notice|Regulations made|This version|The MRA|\[Amendments|Proclaimed|Sub-Part)/i.test(raw)) continue;

    // PART heading
    const pm = raw.match(partRe);
    if (pm && /^PART\s+[IVXLCDM]/i.test(raw)) {
      const partId = pm[1].toUpperCase().replace(/\s+/g, " ");
      let title = cleanTocTitle(pm[2] || "");
      // Handle wrapped PART titles (e.g. Excise Regulations PART VI)
      let j = i + 1;
      while (j < tocLines.length && !/\.{2,}\s*\d+\s*$/.test(raw) && !/\s+\d+\s*$/.test(raw)) {
        const nxt = tocLines[j].trim();
        if (!nxt || partRe.test(nxt) || numRe.test(nxt) || schedRe.test(nxt)) break;
        title = cleanTocTitle(`${title} ${nxt}`);
        i = j;
        if (/\.{2,}\s*\d+\s*$/.test(nxt) || /\s+\d+\s*$/.test(nxt)) break;
        j++;
      }
      entries.push({ kind: "part", section: partId, title, status: isRepealedText(title) ? "repealed" : "in force" });
      continue;
    }

    // SCHEDULE in TOC
    const sm = raw.match(schedRe);
    if (sm && raw === raw.toUpperCase().replace(/\d+$/, "").trim() || (sm && /\.{2,}|\s+\d+$/.test(raw))) {
      // We will record schedules from body with their body_line
      continue;
    }

    // Numbered section/regulation
    const nm = raw.match(numRe);
    if (nm) {
      const num = nm[1];
      // Skip 4-digit years (e.g. "1988", "1989") or leading-zero dates ("01")
      if (/^\d{4}$/.test(num) || num.startsWith("0")) continue;
      let rest = nm[2].trim();
      // If rest is empty or doesn't end with page number in dot-leader TOC, check if next line is continuation
      if (!rest && i + 1 < tocLines.length) {
        const nxt = tocLines[i + 1].trim();
        if (nxt && !numRe.test(nxt) && !partRe.test(nxt)) {
          rest = nxt;
          i++;
        }
      }
      const title = cleanTocTitle(rest);
      const secKey = `${prefix}${num}`;
      if (!seenNumbers.has(secKey)) {
        seenNumbers.add(secKey);
        entries.push({
          kind: "numbered",
          num,
          section: secKey,
          title,
          status: isRepealedText(title) ? "repealed" : "in force"
        });
      }
    }
  }

  return entries;
}

function findAllNumbersInBody(lines, bodyStart, firstScheduleLine, num) {
  const matches = [];
  // Pattern 1: "35A.Sale of goods", "14B . Interest", "164.", "15. Payment under protest"
  // Exclude decimal numbers like "15.00" (dot immediately followed by a digit)
  const dotRe = new RegExp(`^${num}\\s*\\.(?:\\s*(.*))?$`);
  // Pattern 2: "54 Erroneous claim", "1 SHORT TITLE" (space + uppercase letter)
  const spaceRe = new RegExp(`^${num}\\s+([A-Z].*)$`);

  for (let i = bodyStart; i < firstScheduleLine; i++) {
    const raw = lines[i].trim();
    if (!raw) continue;

    let m = raw.match(dotRe);
    if (m) {
      const afterDot = raw.slice(raw.indexOf(".") + 1);
      if (/^\d/.test(afterDot)) continue; // skip decimals like 15.00
      const rest = (m[1] || "").trim();
      const nextLine = i + 1 < firstScheduleLine ? lines[i + 1].trim() : "";
      const isRep = isRepealedText(rest) || /^\(?\[?\s*(?:repealed|revoked|deleted)\b/i.test(nextLine);
      matches.push({ lineNum: i + 1, rest, raw, isRepealed: isRep });
      continue;
    }

    m = raw.match(spaceRe);
    if (m) {
      const rest = m[1].trim();
      // Skip date lines like "15 October 2006, ..."
      if (/^(?:January|February|March|April|May|June|July|August|September|October|November|December)\b/i.test(rest)) {
        continue;
      }
      const nextLine = i + 1 < firstScheduleLine ? lines[i + 1].trim() : "";
      const isRep = isRepealedText(rest) || /^\(?\[?\s*(?:repealed|revoked|deleted)\b/i.test(nextLine);
      matches.push({ lineNum: i + 1, rest, raw, isRepealed: isRep });
    }
  }
  return matches;
}

function parseExciseRegulationsBody(lines, bodyStart, firstScheduleLine) {
  const entries = [];
  const seen = new Set();
  const partRe = /^(PART\s+[IVXLCDM]+[A-Z]?)\s*(?:[—–-]\s*(.*))?$/;
  // In Excise Regulations body, regulations appear as "1. Short title" or "18. ..." or "18." followed by heading/text
  const regRe = /^(\d+[A-Z]{0,3})\.\s*(.*)$/;

  for (let i = bodyStart; i < firstScheduleLine; i++) {
    const raw = lines[i].trim();
    if (!raw) continue;

    const pm = raw.match(partRe);
    if (pm) {
      const partId = pm[1].replace(/\s+/g, " ").trim();
      let title = (pm[2] || "").trim();
      if (!title && i + 1 < firstScheduleLine) {
        const nxt = lines[i + 1].trim();
        if (nxt && nxt === nxt.toUpperCase() && !regRe.test(nxt)) {
          title = nxt;
        }
      }
      entries.push({
        section: partId,
        title,
        status: isRepealedText(title) ? "repealed" : "in force",
        body_line: i + 1
      });
      continue;
    }

    const rm = raw.match(regRe);
    if (rm) {
      const num = rm[1];
      if (num.length >= 4 || num.startsWith("0")) continue;
      const secKey = `reg.${num}`;
      if (seen.has(secKey)) continue;
      seen.add(secKey);

      let title = rm[2].trim();
      // If the previous non-empty line is a short heading (not ending in period/semicolon, not a PART, not starting with "(")
      // or if title starts with "(1)" then the heading may be on the line above!
      if (title.startsWith("(1)") || !title) {
        for (let k = i - 1; k >= Math.max(bodyStart, i - 2); k--) {
          const prev = lines[k].trim();
          if (
            prev &&
            prev.length < 90 &&
            !/[.;:]$/.test(prev) &&
            !/^PART\b/.test(prev) &&
            !/^\(/.test(prev) &&
            !/^\d+\./.test(prev)
          ) {
            title = prev;
            break;
          }
        }
      }

      entries.push({
        section: secKey,
        title,
        status: isRepealedText(title + " " + rm[2]) ? "repealed" : "in force",
        body_line: i + 1
      });
    }
  }

  return entries;
}

function main() {
  const allRows = [];
  const notFoundInBody = [];
  const headingDisagreements = [];

  for (const inst of INSTRUMENTS) {
    const filePath = path.join(TEXT_DIR, inst.file);
    if (!fs.existsSync(filePath)) {
      console.warn(`Skipping missing text file: ${inst.file}`);
      continue;
    }

    const lines = fs.readFileSync(filePath, "utf8").split(/\r?\n/);
    const bodyStart = findBodyStart(lines);
    const firstScheduleLine = findFirstScheduleLine(lines, bodyStart);
    const schedules = findSchedulesInBody(lines, firstScheduleLine);

    const tocEntries = parseTocEntries(lines, bodyStart, inst.prefix);
    const numberedToc = tocEntries.filter((e) => e.kind === "numbered");

    let instRows = [];

    if (numberedToc.length > 0) {
      for (const entry of tocEntries) {
        if (entry.kind === "part") {
          instRows.push({
            instrument: inst.name,
            section: entry.section,
            title: entry.title,
            status: entry.status,
            body_line: "",
            unit_id: ""
          });
          continue;
        }

        const matches = findAllNumbersInBody(lines, bodyStart, firstScheduleLine, entry.num);
        if (matches.length === 0) {
          notFoundInBody.push(
            `- **${inst.name} ${entry.section}** ("${entry.title}"): in contents list, not found in body (lines ${bodyStart + 1}–${firstScheduleLine}).`
          );
          instRows.push({
            instrument: inst.name,
            section: entry.section,
            title: entry.title,
            status: entry.status,
            body_line: "",
            unit_id: "",
            note: ""
          });
        } else {
          let found = null;
          let note = "";

          if (matches.length === 1) {
            found = matches[0];
          } else {
            const repealedMatches = matches.filter((m) => m.isRepealed);
            const inForceMatches = matches.filter((m) => !m.isRepealed);

            if (repealedMatches.length > 0 && inForceMatches.length > 0) {
              // Keep the one in force and record the repealed heading in note
              const tocNorm = normaliseForCompare(entry.title);
              found =
                inForceMatches.find((m) =>
                  normaliseForCompare(m.rest).startsWith(tocNorm.slice(0, Math.min(18, tocNorm.length)))
                ) || inForceMatches[0];

              if (inst.name === "Excise Act" && entry.section === "s.54") {
                note =
                  "Body also prints an earlier s.54 Powers of minister, repealed by Finance Act 15 of 2006 w.e.f 10 January 2007";
              } else {
                note = `Body also prints an earlier ${entry.section} ${repealedMatches[0].rest}`;
              }
            } else if (repealedMatches.length === 0) {
              // Neither is marked repealed: list both in needs-review.md and do not pick
              const desc = matches.map((m) => `line ${m.lineNum} ("${m.raw}")`).join(" and ");
              headingDisagreements.push(
                `- **${inst.name} ${entry.section}** (duplicate in body, neither marked repealed): ${desc}`
              );
              instRows.push({
                instrument: inst.name,
                section: entry.section,
                title: entry.title,
                status: entry.status,
                body_line: "",
                unit_id: "",
                note: ""
              });
              continue;
            } else {
              found = matches[0];
            }
          }

          // Check heading disagreement only if body line has a short heading
          const bodyRest = found.rest;
          if (
            bodyRest &&
            bodyRest.length <= 100 &&
            !/^\(1\)/.test(bodyRest) &&
            !/^\[?(?:repealed|revoked|deleted)/i.test(bodyRest) &&
            !isRepealedText(entry.title)
          ) {
            const tocNorm = normaliseForCompare(entry.title);
            const bodyNorm = normaliseForCompare(bodyRest);
            if (
              tocNorm &&
              bodyNorm &&
              !bodyNorm.startsWith(tocNorm.slice(0, Math.min(18, tocNorm.length))) &&
              !tocNorm.startsWith(bodyNorm.slice(0, Math.min(18, bodyNorm.length)))
            ) {
              headingDisagreements.push(
                `- **${inst.name} ${entry.section}** (body line ${found.lineNum}): contents="${entry.title}" vs body="${bodyRest}"`
              );
            }
          }

          instRows.push({
            instrument: inst.name,
            section: entry.section,
            title: entry.title,
            status: entry.status,
            body_line: found.lineNum,
            unit_id: "",
            note
          });
        }
      }

      // Also capture any lettered section/regulation present in the body but omitted from the printed contents list (e.g. Excise Act s.52B)
      const existingSecs = new Set(instRows.map((r) => r.section));
      const bodyLetterRe = /^(\d+[A-Z]{1,2})(?:\s*\.\s*|\s+)([A-Z][A-Za-z].{4,120})$/;
      for (let i = bodyStart; i < firstScheduleLine; i++) {
        const raw = lines[i].trim();
        const bm = raw.match(bodyLetterRe);
        if (!bm) continue;
        const num = bm[1];
        const title = bm[2].trim();
        if (/^(?:January|February|March|April|May|June|July|August|September|October|November|December)\b/i.test(title)) {
          continue;
        }
        const secKey = `${inst.prefix}${num}`;
        if (!existingSecs.has(secKey)) {
          existingSecs.add(secKey);
          instRows.push({
            instrument: inst.name,
            section: secKey,
            title,
            status: isRepealedText(title) ? "repealed" : "in force",
            body_line: i + 1,
            unit_id: "",
            note: ""
          });
        }
      }
    } else {
      // Excise Regulations has only PARTs in Contents; parse body regulations directly
      const bodyEntries = parseExciseRegulationsBody(lines, bodyStart, firstScheduleLine);
      instRows = bodyEntries.map((e) => ({
        instrument: inst.name,
        section: e.section,
        title: e.title,
        status: e.status,
        body_line: e.body_line,
        unit_id: ""
      }));
    }

    // Append schedules
    for (const s of schedules) {
      instRows.push({
        instrument: inst.name,
        section: s.section,
        title: s.title,
        status: s.status,
        body_line: s.body_line,
        unit_id: ""
      });
    }

    allRows.push(...instRows);

    const numbered = instRows.filter((r) => r.section.startsWith(inst.prefix));
    const repealedCount = numbered.filter((r) => r.status === "repealed").length;
    const inForceCount = numbered.filter((r) => r.status === "in force").length;
    let highest = "None";
    let maxVal = -1;
    for (const r of numbered) {
      const m = r.section.match(/(\d+)/);
      const val = m ? parseInt(m[1], 10) : -1;
      if (val >= maxVal) {
        maxVal = val;
        highest = r.section;
      }
    }

    console.log(
      `${inst.name}: ${instRows.length} total rows (${numbered.length} numbered) | Highest: ${highest} | In force: ${inForceCount} | Repealed: ${repealedCount}`
    );
  }

  // Write coverage-map.csv
  const csvLines = ["instrument,section,title,status,body_line,unit_id,note"];
  for (const r of allRows) {
    csvLines.push(
      [r.instrument, r.section, r.title, r.status, r.body_line, r.unit_id, r.note || ""].map(csvEscape).join(",")
    );
  }
  fs.writeFileSync(COVERAGE_CSV, csvLines.join("\n") + "\n", "utf8");
  console.log(`Wrote ${allRows.length} rows to content/coverage-map.csv`);

  // Write needs-review.md (Part C items; Part D check-gaps.js will append gaps)
  const reviewLines = [
    "# Needs Review",
    "",
    "## Master-list entries not found in body",
    ""
  ];
  if (notFoundInBody.length === 0) {
    reviewLines.push("None.");
  } else {
    reviewLines.push(...notFoundInBody);
  }

  reviewLines.push("", "## Heading disagreements (contents list vs body)", "");
  if (headingDisagreements.length === 0) {
    reviewLines.push("None.");
  } else {
    reviewLines.push(...headingDisagreements);
  }

  fs.writeFileSync(NEEDS_REVIEW_MD, reviewLines.join("\n") + "\n", "utf8");
  console.log(
    `Wrote needs-review.md (${notFoundInBody.length} not found in body, ${headingDisagreements.length} heading disagreements)`
  );
}

main();
