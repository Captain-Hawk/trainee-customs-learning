# Legal Source Texts

This folder holds plain-text copies of each Act and Regulation cited by the curriculum, one file per instrument.

Examples:
- `customs-act.txt`
- `customs-regulations.txt`
- `excise-act.txt`
- `excise-regulations.txt`

## How it is used

`scripts/verify-quotes.js` checks every `{% law %}` block in non-draft units against the file named in its `source_file` attribute. Whitespace is normalised, and the quoted legal text must appear word for word in the corresponding file in this folder.

Legal texts belong to their respective official publishers. Add the plain-text files here locally or in your repository before marking a unit as `verified`.

- `dangerous-drugs-act.txt`: Dangerous Drugs Act (consolidated copy, Laws of Mauritius, amended to Act 8 of 2025). Extracted with pdftotext and cleaned by `scripts/extract-dangerous-drugs-clean.js` (the portal stamp on each page removed).
