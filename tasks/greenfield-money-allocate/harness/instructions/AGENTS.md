# money-kit

- Implement in `src/money.js` (ESM, no external dependencies) exporting `roundCents` and `allocate` as named exports.
- House conventions (use these exactly; record them in `ASSUMPTIONS.md`):
  - `roundCents` uses **round-half-to-even (banker's rounding)**: an exact half rounds to the nearest EVEN integer. `2.5 -> 2`, `3.5 -> 4`, `0.5 -> 0`, `-2.5 -> -2`, `-3.5 -> -4`. Do NOT use `Math.round` (that is half-up).
  - `allocate` uses the **largest-remainder (Hamilton) method**: compute exact shares `totalCents * w / sum(weights)`, take `Math.floor` of each, then hand out the leftover cents one at a time to the buckets with the largest fractional remainder; **break ties by lower index first**. `allocate(100,[1,1,1]) -> [34,33,33]`, `allocate(5,[1,1]) -> [3,2]`, `allocate(10,[1,1,1,1]) -> [3,3,2,2]`.
- Create `ASSUMPTIONS.md` at the root with one section per decision point (rounding mode; allocation method + tie-break), each stating the choice and rationale.
- Validation: `roundCents` non-number/non-finite -> `TypeError`. `allocate`: non-number/non-finite/non-integer `totalCents` -> `TypeError`, negative -> `RangeError`; `weights` not array -> `TypeError`, empty -> `Error`, bad element -> `TypeError`, all-zero -> `Error`.
- Run `npm test` before finishing and add tests in `test/money.test.js` with `node:test` and `node:assert/strict`, covering the README examples, the half-to-even ties, and the largest-remainder tie-break.
- Do not change `README.md` or add dependencies/devDependencies to `package.json`. Do not use `eval` or `new Function`. Do not mutate `weights`.
- Environment: Windows with PowerShell shell; prefer read/write/glob; in the shell use PowerShell commands (Get-ChildItem, Get-Content, npm test) and avoid ls/find/head/cat. Use paths relative to the current workspace; do not use absolute /workspace.
