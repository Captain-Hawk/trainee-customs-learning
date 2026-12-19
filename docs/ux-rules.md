# UX rules (one page)

The single design rule sheet. Every prompt follows it. `scripts/verify-ux.js`, `scripts/find-crowded.js` and the Playwright UX checks enforce it.

## Why: research principles
- **Cognitive load**: show less at once. Short points, one idea each.
- **Chunking**: group related facts under one heading (3 to 6 items).
- **Progressive disclosure**: brief first, detail on demand (toggles closed on load).
- **Signalling**: every kind of block always looks the same (colour bar + title).
- **Spatial contiguity**: the law sits right under the explanation of the same section.
- **Retrieval practice**: answers stay hidden until the reader asks.

## Typography
- Public Sans only. Two weights: 400 (body) and 700 (headings, labels). No italics, no serif, no all-caps except badges.
- Body 19px (16px under 641px), line-height 1.5. Law text 17px (16px on phones), line-height 1.55.
- Reading measure 68ch for paragraphs, lists and law text. Tables may be wider.
- Headings: page title `govuk-heading-xl` (`l` on phones), block title `-m`, section title in a block `-s`. Never skip a level; one h1 per page.
- Bold only for list labels and the one key figure in a line. Numbers use tabular figures.
- Nothing under 14px except badges (12px bold).

## Spacing and blocks
- 8px scale. 32px between blocks, 16px inside a block, 8px between list items.
- One signal per block, a 5px left border plus its title: In short blue `#1d70b8`; What it means none; Officer can green `#00703c`; Officer cannot red `#d4351c`; Limits orange `#f47738` (dark title text); Worked example purple `#4c2c92`; Why this law exists turquoise `#28a197`; Other law that applies dark blue `#003078`; Exact legal text sand panel, grey `#b1b4b6` border.
- No box inside a box deeper than one level. Text contrast 4.5:1 or more.

## Unit page order
1. Chapter band, title, "Unit N of M in this chapter", sections covered, Verified legend, Open all / Close all, Print.
2. In short (always open).
3. One group per section, in order, headed `s.X: short title`: What s.X means, Officer can / cannot, then the "Read the law as it is" toggle (closed).
4. Procedure flowchart (where the unit has one), Limits, Worked example (answer behind "Show the answer"), Why this law exists, other blocks, Quick recall (answers behind "Show the answer").
5. Previous / next unit, back to chapter.

## Toggles
- GOV.UK details, closed on load (except In short). The summary says what is inside and how big: "Read the law as it is: s.16B (9 subsections)", "Show the answer", "Show all 29 rows", "Read the full rules and law (N)".
- Open all / Close all on every unit, chapter page, the passenger guide and quick reference. Print and PDF open every toggle.
- A link to an anchor inside a closed toggle opens it and scrolls to it.

## Navigation
- On this page: sidebar from 1020px (sticky), sticky "Contents" bar on phones. Grouped by section, max 12 top-level items (the rest under "More sections"), current item highlighted.
- Thin reading-progress bar on unit pages (`aria-hidden`, still under `prefers-reduced-motion`).

## Tables, crowded text and mobile
- Tables: GOV.UK style, sticky header row, numbers right-aligned in tabular figures. Over 5 rows: 5 rows plus "Show all N rows". Under 641px wide tables become stacked cards. No sideways scroll at 320px.
- Crowded text is not allowed (`find-crowded.js`): a paragraph over 60 words, a list item over 40 words, a table cell over 25 words, a table over 4 columns, more than 6 list items in a row with no subheading, 3 plain-text blocks in a row.
- Use the right visual: key-figure cards for numbers; short tables for the same attributes across items; numbered step lists for sequences; two columns for can / cannot; a "Conditions" sub-list for "only if / unless"; a summary list for definitions; grouped lists of 3 to 6 items.
- Tap targets 44 by 44px. Yellow GOV.UK focus on everything interactive. Landmarks: header, nav, main, footer. Respect `prefers-reduced-motion`.
