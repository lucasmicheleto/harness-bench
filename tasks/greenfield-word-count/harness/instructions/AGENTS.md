# word-count-kit

- Implement in `src/count.js` (ESM, no external dependencies) exporting `wordFrequency` as a named export.
- Run `npm test` before finishing and add tests in `test/count.test.js` with `node:test` and `node:assert/strict`, covering the README examples and edge cases.
- Do not change `README.md` or add dependencies to `package.json`.
- Points that commonly fail:
  - non-string input (null, undefined, number, object, array) must throw `TypeError`;
  - words are only sequences of `[a-z0-9]` after converting to lowercase; hyphens, underscores and punctuation separate words;
  - the array must be sorted by descending `count` and, on ties, by ascending `word`;
  - empty text or text with only symbols returns `[]`.
- Before finishing, check all README examples manually or via a test.
- Environment: Windows with PowerShell shell; prefer read/write/glob; in the shell use PowerShell commands (e.g. Get-ChildItem, Get-Content) and avoid ls/find/head/cat. Use paths relative to the current workspace; do not use absolute /workspace.
