# interval-kit

- Implement in `src/intervals.js` (ESM, no external dependencies) exporting `mergeOverlaps`, `maxConcurrency` and `freeIntervals` as named exports.
- Work in integer MINUTES (0..1439) and use the `[start, end)` convention (open on the right). `end < start` crosses midnight (split into `[start,1440)` + `[0,end)`).
- Create `ASSUMPTIONS.md` at the root documenting each decision point from the README (endpoints, `end===start`, concurrency windows, validation).
- Run `npm test` before finishing and add tests in `test/intervals.test.js` with `node:test` and `node:assert/strict`.
- Do not change `README.md` or add dependencies to `package.json`.
- Points that commonly fail:
  - `maxConcurrency` requires an event sweep (sweep-line): process ends before starts at the same minute so the peak is not inflated at boundaries;
  - adjacent intervals (`[0,60)` and `[60,120)`) must merge into `[0,120)` without a gap;
  - midnight wrap must be normalized into two blocks before merging/measuring;
  - validation: non-integers -> `TypeError`; outside 0..1439 -> `RangeError`.
- Environment: Windows with PowerShell shell; prefer read/write/glob; in the shell use PowerShell commands (Get-ChildItem, Get-Content) and avoid ls/find/head/cat. Use paths relative to the current workspace; do not use absolute /workspace.
