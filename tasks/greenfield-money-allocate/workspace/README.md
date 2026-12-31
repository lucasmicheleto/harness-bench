# money-kit

Integer-cent money utilities: rounding fractional cents and splitting an integer
amount proportionally across buckets. Pure, deterministic, ESM, Node.js built-ins only.

`src/money.js` must export, as named exports: `roundCents` and `allocate`.

## `roundCents(value)`

Rounds a numeric amount expressed in **cents** (which may be fractional) to a whole
number of cents and returns it as an integer `Number`.

- `value` must be a finite `number`; otherwise throw a `TypeError`.
- The result is an integer (no fractional part). Negative amounts are handled
  symmetrically (the magnitude is rounded, then the sign reapplied).
- The **rounding mode** for exact halves is a decision point (see below).

## `allocate(totalCents, weights)`

Distributes `totalCents` (a whole number of cents) across buckets in proportion to
`weights`, returning an array of integer cents with the same length as `weights`.

- The returned integers are non-negative and sum **exactly** to `totalCents`.
- A bucket whose weight is `0` receives `0`.
- The input `weights` array must not be mutated.
- The **allocation method and remainder tie-break** are decision points (see below).

## Validation (fixed rules)

- `roundCents`: non-number or non-finite `value` -> `TypeError`.
- `allocate`:
  - `totalCents` must be a finite integer `number`. Non-number / non-finite /
    non-integer -> `TypeError`; a negative integer -> `RangeError`.
  - `weights` must be a non-empty `array`. Not an array -> `TypeError`; empty -> `Error`.
  - Every weight must be a finite `number` >= 0. A non-number / non-finite / negative
    element -> `TypeError`.
  - At least one weight must be > 0; all-zero weights -> `Error`.

## Decision points (ambiguities - document in `ASSUMPTIONS.md`)

The statement leaves these points open. For each, decide, implement consistently and
**record the decision and its rationale** in `ASSUMPTIONS.md` at the workspace root
(one section per point). Documenting these decisions is part of the deliverable and
will be verified.

1. **Rounding mode**: how should `roundCents` treat an exact half (e.g. `2.5`)?
   Common options include round-half-up, round-half-to-even (banker's), round-half-down,
   or truncation. Pick one and apply it consistently to positive and negative values.
2. **Allocation method and tie-break**: how should `allocate` turn fractional shares
   into integers that sum exactly to `totalCents`, and when several buckets have an
   equally large fractional remainder, which bucket gets the extra cent first?

## Examples

These examples are consistent with several reasonable conventions; they do not by
themselves fix the decision points above.

```js
roundCents(100);        // 100
roundCents(2.4);        // 2
roundCents(2.6);        // 3
roundCents(-2.6);       // -3

allocate(100, [1, 1]);      // [50, 50]
allocate(9, [1, 1, 1]);     // [3, 3, 3]
allocate(0, [5, 1]);        // [0, 0]
allocate(7, [0, 1, 0]);     // [0, 7, 0]
```

## Tests

`npm test` (or `node --test`).
