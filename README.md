# Customs Legislation Repository

A static, offline-capable customs reference (Mauritius customs law, explained — organised so it works anywhere).

Built with [Eleventy (11ty)](https://www.11ty.dev/) and the `govuk-frontend` design system (styled with Public Sans from Google Fonts, without any crown logo or GDS Transport font). No server, no accounts, no database, and no tracking.

## Running locally

Prerequisites: Node.js LTS (v20+).

```bash
npm install
npm start
```

This compiles the CSS and starts a local Eleventy development server (typically at `http://localhost:8080`).

### Building the full site and printable PDF

```bash
npm run build
npm run build:pdf
```

The printable PDF is generated at `dist/print/customs-legislation-repository.pdf` using Playwright. If running `build:pdf` locally for the first time, install Chromium:

```bash
npx playwright install chromium
```

## Adding a unit

1. Create a Markdown file at `content/units/<group-slug>/<unit-id>.md`.
2. Add the required front matter (`id`, `title`, `group`, `sections`, `law_checked`, `status`, `sources`).
3. Include the 8 required content blocks in order using Eleventy shortcodes (`floorCase`, `streetRule`, `why`, `standard`, `law`, `flowchart`, `limits`, `recall`).
4. Add a row to `content/coverage-map.csv` mapping the statutory section to your new `unit_id`.
5. Run `npm run verify` to confirm all checks pass.

See [CONTRIBUTING.md](CONTRIBUTING.md) for the complete unit format and template.

## Verification checks

`npm run verify` (automatically run during `npm run build`) fails the build on any error:

- **`scripts/verify-quotes.js`** — For every `{% law %}` block in non-draft units, normalises whitespace and checks that the quoted legal text appears word for word in `sources/text/<source_file>`. Prints the unit, section, and first differing word on mismatch.
- **`scripts/verify-coverage.js`** — Checks `content/coverage-map.csv` to ensure every row has a non-empty `unit_id` that matches an existing unit.
- **`scripts/verify-sources.js`** — Checks every `verified` unit to ensure it has a non-empty `sources` list and a `law_checked` date.

## Law-change watch

A weekly GitHub Actions workflow (`.github/workflows/law-watch.yml`) checks each URL listed in `sources/watch.json`. On a change, it opens a GitHub issue naming the source and affected units, and opens a pull request setting those units' `status` to `under-review`. It never edits legal text or teaching text.

## Licence

Site code is licensed under the [MIT Licence](LICENSE). Legal texts belong to their respective official publishers.
