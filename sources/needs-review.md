# Needs Review

## Master-list entries not found in body

None.

## Heading disagreements (contents list vs body)

None.

## Gaps

- **Customs Act**: None.
- **Customs Regulations**: None.
- **Excise Act**: None.
- **Excise Regulations**: None.
- **Freeport Act**: None.


## Schedule text extraction items
- **Excise Act FIRST SCHEDULE, Part IA, Sub-Part A, Item 8** (`sources/text/excise-act.txt` lines 6215–6235): Extracted text interleaves `10%`, `5%`, and `5%` across sub-items (i), (ii), and (iii); rate cell omitted in `duties-taxes-and-excise-37.md` pending verification against `sources/pdf/ExciseAct1994.pdf`.
- **Customs Regulations FIFTH SCHEDULE** (`sources/text/customs-regulations.txt` lines 2001–2005): Text copy contains only the heading, `(regulation 28 (2))`, `G.N 113/89 & D.O 40/89`, a divider line, and footnote numbers with no body text; verify against `sources/pdf/CustomsRegulations1989.pdf`.

## Dangerous Drugs Act (added in Prompt 19B)

- **Source copy:** `sources/pdf/DangerousDrugsAct2000.pdf` is the Revised Laws of Mauritius copy (Act 41 of 2000, Issue 4 pages) on the Ministry of Health site, downloaded 2026-12-19. The copy has no consolidation date. Text is in `sources/text/dangerous-drugs-act.txt` (extracted with pdftotext, then cleaned by `scripts/extract-dangerous-drugs-clean.js`; the pdf.js extractor garbled spacing in this copy).
- **Dangerous Drugs (Amendment) Act 2022 (Act No. 17 of 2022):** noted, not applied. It amends s.2, s.8, s.29, s.30, s.34, s.35, s.41, s.42, s.54, s.55, s.58, s.59 and adds s.57A, s.58A, Part IIA (medicinal cannabis) and Part IIIA. The MRA notice of 20 December 2022 says only sections 1, 2, 3(a) and (b) (for "medicinal cannabis"), 4, 5, 6, 7, 8, 22, 23, 24 and 26 were deemed in operation on 7 December 2022 (Proclamation No. 34 of 2022); the other sections enter into force on proclamation, and no proclamation for them has been confirmed. Every Dangerous Drugs Act unit (drugs-and-smuggling-02 to 09) is therefore "under-review".
- **Section numbers:** the prompt expected s.52 (post), s.55 (controlled delivery), s.58 and s.59; the official copy has the same numbers. The prompt expected the s.30 penalty for import and export; the official copy has it in s.30(1)(b) with the penalty in s.30(1)(i) and (ii).
- **First Schedule:** the source text runs the Part I and Part II lists together, so the Part of each drug cannot be read from the text copy. Unit drugs-and-smuggling-03 quotes the schedule as extracted and says so.
- **Dangerous Drugs Regulations:** no officially published copy was downloaded, so none is used.
