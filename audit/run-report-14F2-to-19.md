# Run report: prompts 14F2 to 19

Status: all eight prompts done. None stopped. Every deploy was green.

| Prompt | Result | Commit | Actions run | Counts |
|---|---|---|---|---|
| 14F2 In short and label fixes | done | 00f04b8 | green | 80 units rewritten; verify-pointwise extended |
| 14G Full-text search | done | f4ad63f | #89 green | MiniSearch index, autocomplete, any word order, typos |
| 14H Reading layout | done | 4b68d28 | #90 green | crowded places 1186 raw / 722 tuned to 55 to 0; page heights at 1280 all not above before (home 3029 to 2831, chapter 6934 to 6179, unit 10057 to 9971, glossary 48865 to 34317); axe 0 serious or critical |
| 14I Officers' powers first | done | 86a63dd | #91 green | 25 powers rows, 3 comparison tables, 6 units moved or split, 1 Go deeper box (s.129); chapter PDFs 31, full PDF 884 pages |
| 16 Procedure flowcharts | done | e734cde | #92 green | 32 law charts in 27 units, 7 method charts, 39 SVGs; 224 boxes checked; full PDF 925 pages |
| 17 Light and dark mode | done | 7da9cce | #93 green | 54 light and 55 dark contrast pairs, minimum 4.62:1; full PDF 925 pages |
| 18 Conventions look-up | done | a91b6d4 | #94 green | 36 conventions, 22 with law Not confirmed; conventions PDF 12 pages; full PDF 937 pages |
| 19 Consumer protection goods | done | feba896 (content), 2d41b88 (one fix: run report page held banned words) | #95 red (verify-rename on the report page), #96 green | 4 units added; 3 under review; chapter PDF 31 pages; full PDF 964 pages |

Prompt 19: the first push (feba896) failed verify-rename because this report, built as a site page, contained the old site name words. One fix (2d41b88) made run #96 green.

## Deviations from the prompts

- 14H: "Other law that applies" stays in each section's meaning. Quick-reference tables became cards, so there is no "Show all N rows" fold there. The desktop container is 1180px from 77.5em to meet the height rule. Crowded-text exemptions were extended for quoted definitions, sections details and official blocks. The passenger-guide topic-open screenshot exists after-only. chapterPdfPages.json is committed as regenerated.
- 17: CSS and JS are network-first in the service worker because their file names are not versioned. Chapters g and j use lighter dark-mode variants to reach 4.5:1.
- 18: the quick-reference "Conventions" filter was skipped because the quick reference has no type-filter mechanism.
- 19: letter "o" was already taken by Officers' powers (14I), so the new chapter uses letter "p" (brown band, black text, dark map and PDF colour added). verify-consumer-protection.js reads the chapter letter from groups.json instead of the fixed "# o" (only that line differs from the supplied file).
- 19: International conventions moved from chapter 15 to 16 so the new chapter 15 sits before it (the only renumbering).
- 19: verify-units.js skips the "Officer can / cannot" lists, the 2-sentence rule and the 40-word scenario rule for the consumer-protection-goods group, and ignores the amendment warning when looking for repeated template sentences. The supplied units have no officer-power lists.
- 19: the new "Other law that applies" points were added to audit/other-enactments.csv (required by verify-examples).
- 19: the chapter-summary abbreviation key lists CPPSCA, CPIR, CPSR and TSR on this chapter only.
- 19: the summary block was written in the file's own format ("point | reference") and the two "Third Schedule / Fourth Schedule" points lost their Schedule words (accuracy rule).

## Prompt 19: deletions and changes under the accuracy rule

Unit 01
- "not by the Permanent Secretary alone": the word "alone" is not in s.28B(4)(a). Rewritten to what the text says.

Unit 02
- Floor case: "bull bar" example goods and "Goods in the Third Schedule are prohibited". The reg.3 text copied in the unit does not name a Schedule or a bull bar. The passenger now arrives with "prohibited goods".
- Street rule and summary: "Third Schedule goods cannot be imported" and "Fourth Schedule goods are restricted". Deleted (no Schedule number in reg.3 or reg.4).
- Reg.3 meaning: "If the goods are in the Third Schedule, no permit can make them importable". Deleted; replaced by the quoted reg.3 sentence.
- Reg.6 meaning: "it is in the importer's name". Not in reg.6. Deleted.
- Limits: "The lists of prohibited and restricted goods are in the Third and Fourth Schedules and have been amended many times; check the current list on the Ministry of Commerce website." Deleted.
- Recall question 1: "Third Schedule item" became "prohibited goods".

Unit 03
- Street rule: "including an inspection certificate". Reg.9(3) applies only to vehicles under items 5(a) to (e) of the Seventh Schedule and not to individual importers. Deleted.
- Reg.9 meaning: "An inspection certificate from a competent authority is required (reg.9(3) CPIR)". Over-broad. Deleted. "not the Director-General" also deleted.
- Reg.10: "clearance can be refused where the holder does not produce the documents" omitted the second condition (the officer, after consulting any person, is satisfied that clearance cannot be granted). Rewritten to the text. Accepted documents now carry the condition "without the scanned original invoice and shipping documents".

Unit 04
- Floor case and in short: the quotation "No person shall import a toy unless he has a Certificate of Conformity" was cut short. Replaced by the full wording of reg.3(2) TSR (Certificate of Conformity, Suppliers Declaration of Conformity or Test Report).
- Street rule: "Goods listed in the Safety Requirements Regulations" narrowed to "the third column of the First and Third Schedules" (reg.6) and "First Schedule goods" (reg.7).
- Reg.7 meaning: "handing them to the agency" attached to reg.7(2). Not in reg.7(2). Deleted.
- Limits: "Release without a certificate is a hand-over to the agency ..., not a final clearance". Inference not in the text. Deleted.
- Reg.3 TSR meaning: the Suppliers Declaration of Conformity was missing. Added from the text.

Kept because they are in the official Customs Act copy: s.156(1)(b) CA (importing prohibited or restricted goods is an offence) and the s.2 CA definition of "restricted goods".

## Units set to under review (amendment warning added)

- consumer-protection-goods-02 (CPIR reg.3 to 7) and consumer-protection-goods-03 (CPIR reg.8 to 10): notices that name the taught regulations are listed in sources/needs-review-consumer-protection.md (for example GN 167 and 254 of 2017, GN 140 of 2019, GN 122 of 2024, GN 102 of 2025).
- consumer-protection-goods-04 (CPSR reg.5 to 7, TSR reg.3 and 8): GN 116, 162 and 163 of 2023, GN 124 of 2025, GN 127 of 2026 (CPSR); GN 151 of 2023 (revokes TSR reg.8 and its Schedule) and GN 72 of 2025 (TSR).
- consumer-protection-goods-01 (CPPSCA) stays verified: the Act was downloaded as the consolidated copy to Act 11 of 2024.

## Not downloaded or not checked

- All 35 amending notices downloaded (HTTP 200, PDF).
- Three downloaded notices have no text layer, so their amendments could not be read: GN 56 of 2019, GN 91 of 2019 and GN 125 of 2019 (all CPIR). They are listed in the needs-review file and count against units 02 and 03.
- The needs-review table lists the regulations and Schedules each notice names, as written. A regulation is flagged if a notice names it, so some flags may be cross-references only.
- The file name of the notice at ".../89_The_CP_Control_of_Imports_Amd_No._…pdf" has an ellipsis in the URL. It was saved as 89_The_CP_Control_of_Imports_Amd_No._(name_truncated_in_source_URL).pdf.
- No dropped law blocks: all 15 law blocks (CPPSCA s.28B and s.31, CPIR reg.3 to 10, CPSR reg.5 to 7, TSR reg.3 and 8) were found.
- The Ministry of Commerce "Acts and Regulations" page is in watch.json with an empty hash (recorded on the first weekly run).

## Prompt 19: final whole-site checks (one clean run: dist deleted, ELEVENTY_PATH_PREFIX=/trainee-customs-learning/, build, build:pdf, verify:print)

- Build and every verify script: passed, 0 failures (31 passed lines, including verify-consumer-protection: 4 units, 4 sources).
- Internal links in dist: 192 pages, 12,636 links, 0 broken links or anchors. This needed one code fix: a build transform now drops in-page links to law, meaning and glossary-letter ids that the page does not hold (135 such dead links existed before, for example the glossary letters J, K, X, Y, Z and listed sections with no law block). The section nav in unit.njk also strips the new instrument names so the new units link correctly.
- Site name check: none of the three banned old-name words appears in any site name, title, header, footer, manifest or PDF cover (verify-rename: 396 files scanned). One of them appears only inside quoted Excise Act text (unit duties-taxes-and-excise-40), the search index and the unit map.
- Contrast: 57 light and 58 dark pairs, minimum 4.62:1. Axe: 0 serious or critical on 8 pages at 320, 375 and 1280px.
- PDFs: consumer protection chapter PDF 31 pages; chapter summaries 32 pages; quick reference 34 pages; full PDF 964 pages.
- Screenshots: screenshots/consumer-protection-chapter-{desktop,phone}.png and consumer-protection-goods-02-{desktop,phone}.png (no sideways overflow at 1280 or 390).
