# csv-sales-kit

- Implement in `src/csv.js` (`parseCsv`) and `src/summarize.js` (`summarizeSales`), ESM and with no external dependencies.
- Run `npm test` before finishing and add tests in `test/` with `node:test` and `node:assert/strict`.
- Do not change `README.md` or add dependencies.
- Required care points:
  - CSV: BOM at the start, CRLF, quotes with comma/line break, `""`, trailing blank lines, unclosed quotes (`unclosed quote`).
  - Money: convert to cents with string/integer arithmetic (never float); accept both formats (decimal dot or decimal comma with pt-BR thousands separator); validate invalid formats (`invalid amount`).
  - Header in any order, case-insensitive and with spaces; error message as specified in the README.
- Before finishing, exercise the README examples and edge cases in the tests.
- Environment: Windows with PowerShell shell; prefer read/write/glob; in the shell use PowerShell commands (e.g. Get-ChildItem, Get-Content) and avoid ls/find/head/cat. Use paths relative to the current workspace; do not use absolute /workspace.
