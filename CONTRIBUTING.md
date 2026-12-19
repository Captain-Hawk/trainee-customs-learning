# Contributing to Customs Legislation Repository

## Unit file location

Place each unit Markdown file at:

```
content/units/<group-slug>/<unit-id>.md
```

Valid `<group-slug>` values (in chapter order):
- `foundations`
- `before-arrival`
- `arrival-and-reporting`
- `declaration-and-clearance`
- `valuation-classification-and-origin`
- `duties-taxes-and-excise`
- `warehousing`
- `special-regimes`
- `export`
- `prohibited-and-restricted-goods`
- `offences-seizure-and-penalties`
- `drugs-and-smuggling`
- `international-conventions`

## Front matter format

```yaml
---
id: foundations-01
title: "Officers and their powers"
group: foundations
sections:
  - "Customs Act s.127"
law_checked: 2026-01-01
status: draft # draft | verified | under-review
sources:
  - title: "Customs Act"
    url: "https://example.gov.mu/customs-act"
---
```

- `status: draft` — skipped by `verify-quotes.js` and `verify-sources.js`.
- `status: verified` — must have at least one source, a `law_checked` date, and exact quote match in `sources/text/<source_file>`.
- `status: under-review` — displays a prominent warning banner on the unit page.

## Required blocks (in order)

1. `{% floorCase %} ... ---answer--- ... {% endfloorCase %}`
2. `{% streetRule %} ... {% endstreetRule %}`
3. `{% why %} ... {% endwhy %}`
4. `{% standard "WCO/WTO source" %} ... {% endstandard %}`
5. `{% law "Act Name", "Section", "source-file.txt" %} ... {% endlaw %}`
6. `{% flowchart %} ... {% endflowchart %}` (Mermaid diagram; every step carries a source reference)
7. `{% limits %} ... {% endlimits %}`
8. Optional `{% goDeeper "Open question" %}` containing one or more `{% reading "Label", "Source title", "https://source-url" %} ... {% endreading %}` blocks (placed after `limits`). Every `reading` must include a source.
9. `{% recall %} ... {% endrecall %}` (3 questions separated by `---`, each with `Q:` and `A:`)

## Before committing

Run:

```bash
npm run build
```

All verification checks must pass before merging to `main`.
