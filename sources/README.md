# Law-Change Watch (`watch.json`)

The weekly GitHub Actions workflow (`.github/workflows/law-watch.yml`) reads `sources/watch.json`, downloads each listed URL, computes its SHA-256 hash, and compares it against the stored `sha256` value.

When a change is detected, the workflow:
1. Opens a GitHub Issue naming the changed source and every unit that cites it.
2. Opens a Pull Request that sets `status: under-review` in the front matter of those units (and updates the stored `sha256` in `watch.json`).
3. Never edits legal text or teaching text.

## Format

`watch.json` is a JSON array of objects:

```json
[
  {
    "name": "Customs Act (official gazette / portal)",
    "url": "https://example.gov.mu/customs-act.pdf",
    "sha256": "",
    "units": ["foundations-01", "arrival-and-reporting-01"]
  }
]
```

- `name`: Human-readable name of the legal source.
- `url`: Direct URL to monitor.
- `sha256`: Last known SHA-256 hex digest (leave empty `""` on first run to record the initial hash).
- `units`: Optional list of unit IDs to flag in addition to any unit whose front-matter `sources` list contains this `url`.

## Dangerous Drugs Act (partial source, Prompt 19B)

| Item | Detail |
|---|---|
| Copy | Revised Laws of Mauritius, Dangerous Drugs Act, Act 41 of 2000 (5 December 2001), Ministry of Health site |
| URL | https://health.govmu.org/health/wp-content/uploads/2023/03/DANGEROUS-DRUGS-ACT-2000-1.pdf |
| Copy date | 2026-12-19 |
| Files | `sources/pdf/DangerousDrugsAct2000.pdf`, `sources/text/dangerous-drugs-act.txt` |
| Amendment noted, not applied | `sources/extra/dangerous-drugs/DangerousDrugsAmendmentAct2022.pdf` (Act No. 17 of 2022); MRA notice `MRA-Notice-20-12-2022.pdf` |
| Mapped sections only | s.2, 3, 6, 12, 13, 16, 21, 27, 29, 30, 33, 41, 46, 47, 51 to 55, 57, 58, 59 (see `content/group-map.txt`, chapter l) |
