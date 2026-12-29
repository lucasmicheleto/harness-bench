# invoice-core

- Before editing, read `README.md`, `ISSUES.md`, and the existing tests in `test/`.
- Run `npm test` to record the initial state (the issues are real bugs; some current tests may fail after the fixes if they encode the wrong behavior — adjust them only if they contradict the README/ISSUES).
- Fix each issue in `ISSUES.md` and add regression tests covering each fix.
- Do not change `README.md` or `ISSUES.md`. Do not add external dependencies.
- Summary of the rules (details in README/ISSUES):
  - tax applies to `subtotalCents - discountCents`;
  - `maxDiscountCents` caps the discount (and tax uses the base with the cap already applied);
  - `quantity` integer > 0 and `unitPriceCents` integer >= 0, otherwise `RangeError` with `quantity`/`unitPriceCents` in the message; do not mutate `items`;
  - free shipping compares `invoice.totalCents >= freeShippingThresholdCents` (when the threshold > 0);
  - `formatBRL(cents)` returns `R$ 1.234,56` and `-R$ 1.234,56` for negatives (always 2 decimal places, dot as thousands separator, comma as decimal separator).
- Before finishing, run `npm test` and confirm it passes.
- Environment: Windows with PowerShell shell; prefer read/write/glob; in the shell use PowerShell commands (e.g., Get-ChildItem, Get-Content) and avoid ls/find/head/cat. Use paths relative to the current workspace; do not use absolute /workspace.
