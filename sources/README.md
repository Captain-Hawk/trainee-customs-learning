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
