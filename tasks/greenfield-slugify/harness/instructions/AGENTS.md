# slugify-kit

- Implement in `src/slugify.js` (ESM, no external dependencies) exporting `slugify` as a named export.
- Run `npm test` before finishing and add tests in `test/slugify.test.js` with `node:test` and `node:assert/strict`, covering the README examples and edge cases.
- Do not change `README.md` or add dependencies to `package.json`.
- Points that commonly fail:
  - non-string input (null, undefined, number, object, array) must throw `TypeError`;
  - `options.separator` (default `"-"`) can be a special character (`.`, `+`, `$`) - do not use it unescaped in a regex;
  - `options.maxLength` truncates after normalizing and removes any leftover trailing separator;
  - sequences of non-alphanumeric characters become a single separator.
- Before finishing, check all README examples manually or via a test.
- Environment: Windows with PowerShell shell; prefer read/write/glob; in the shell use PowerShell commands (e.g. Get-ChildItem, Get-Content) and avoid ls/find/head/cat. Use paths relative to the current workspace; do not use absolute /workspace.
