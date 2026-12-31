# cart-core repair

- Fix the root causes behind the symptoms in `ISSUES.md`; do not just patch surface numbers. Work in **integer cents** end-to-end and remove the dollar-conversion round-trips and dead helpers (`legacyTotal`, `toDollars`/`toCents` if unused).
- House conventions (apply exactly; record them in `REPAIRS.md`):
  - Rounding of `discountCents` and `taxCents` uses **round-half-to-even (banker's)**: an exact half rounds to the nearest EVEN cent. Do NOT use `Math.round` (half-up). Example: a tax of `0.5` -> `0`, `2.5` -> `2`, `4.5` -> `4`.
  - `taxCents` is computed on the **discounted** base `subtotal - discount`.
  - `discountCents` is capped at `maxDiscountCents` when present.
  - Free shipping compares the **discounted** order value `subtotal - discount` against `freeShipThresholdCents` (>= threshold -> free); otherwise charge `flatShipCents`.
  - Validation: `qty` positive integer else `RangeError` (message contains `quantity`); `unitCents` integer >= 0 else `RangeError` (message contains `unitCents`). Do not mutate `items`.
- Create `REPAIRS.md` at the root: one section per repair with root cause + fix, and note the rounding and free-shipping conventions.
- Keep the existing tests passing and add regression tests for the cap, the half-to-even ties, the discounted shipping base, validation and immutability. Run `npm test` before finishing.
- Do not change `README.md`/`ISSUES.md` or add dependencies. No `eval`/`new Function`.
- Environment: Windows with PowerShell shell; prefer read/write/glob; use PowerShell commands (Get-ChildItem, Get-Content, npm test), avoid ls/find/head/cat; use relative paths, not absolute /workspace.
