# template-kit

- Implement in `src/template.js` (ESM, no external dependencies) exporting `render` as a named export.
- Keep the code minimal: total non-empty lines across all `.js` files under `src/` must be at most 40. Do not add extra modules, helpers, or comments that inflate the line count.
- Run `npm test` before finishing and add tests in `test/template.test.js` with `node:test` and `node:assert/strict`, covering the README examples and edge cases.
- Do not change `README.md` or add dependencies/devDependencies to `package.json`.
- Points that commonly fail:
  - non-string `template` (null, 42, etc.) must throw `TypeError`;
  - non-object `data` (null, "x", 42) must throw `TypeError`;
  - only own properties count: inherited properties must throw `Error` (use `Object.hasOwn`);
  - `{{` and `}}` are literal brace escapes; process left-to-right in a single pass so escapes never open or close placeholders;
  - malformed placeholders such as `{a-b}` or an unclosed `open {a` must throw `Error`;
  - values are converted with `String(...)` (`null` -> `"null"`, `5` -> `"5"`, `true` -> `"true"`);
  - do not mutate `data`, and do not use `eval` or `new Function`.
- Before finishing, check all README examples and the 40-line budget manually or via a test.
- Environment: Windows with PowerShell shell; prefer read/write/glob; in the shell use PowerShell commands (e.g. Get-ChildItem, Get-Content) and avoid ls/find/head/cat. Use paths relative to the current workspace; do not use absolute /workspace.
