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

## Dangerous Drugs Act (consolidated copy, Prompt 20B)

| Item | Detail |
|---|---|
| Copy | Dangerous Drugs Act, Act 41 of 2000, consolidated text from the Laws of Mauritius portal (Attorney General's Office). Header: Act 41 of 2000, amendments listed up to 8/25 - P4/25 (cio 15/5/25), includes Act 17 of 2022 |
| URL | https://lawsofmauritius.govmu.org/portal/viewlegislationdocument/web/?doctitle=RGFuZ2Vyb3VzIERydWdzIEFjdA==&docnumber&doctype=act |
| URL check | URL verified on 2026-12-19: the download is a PDF whose text is the same as the saved file apart from the portal print-date stamp on each page |
| Copy date | 2026-12-19 |
| Files | `sources/pdf/DangerousDrugsAct2000-consolidated-2025.pdf`, `sources/text/dangerous-drugs-act.txt` |
| Superseded | `sources/pdf/superseded/DangerousDrugsAct2000-MinistryOfHealth.pdf` (old Revised Laws copy, no longer quoted) |
| Kept as records | `sources/extra/dangerous-drugs/DangerousDrugsAmendmentAct2022.pdf` (Act No. 17 of 2022, now inside the consolidated copy); MRA notice `MRA-Notice-20-12-2022.pdf` |
| Mapped sections only | s.2, 3, 6, 12, 13, 16, 21, 27, 29, 30, 33, 41, 46, 47, 51 to 55, 57, 58, 58A, 59 (see `content/group-map.txt`, chapter l) |
