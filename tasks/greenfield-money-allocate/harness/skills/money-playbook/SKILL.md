---
name: Money Allocation Playbook
description: Step-by-step guide, exact conventions and test vectors for roundCents and allocate in money-kit
---

## When to use
Use when implementing or reviewing `src/money.js` and `ASSUMPTIONS.md`.

## House conventions (these are the reference behavior)
1. `roundCents(value)` = **round-half-to-even (banker's)**. For an exact half, round to
   the nearest EVEN integer; otherwise round to the nearest integer. Apply to the
   magnitude and reapply the sign so negatives are symmetric.
2. `allocate(totalCents, weights)` = **largest-remainder (Hamilton)** with tie-break by
   **lower index first**. Zero-weight buckets get 0; the result sums exactly to `totalCents`.

## Algorithm: roundCents
1. If `typeof value !== 'number'` or `!Number.isFinite(value)` throw `new TypeError(...)`.
2. `const floor = Math.floor(value); const diff = value - floor;`
3. If `diff < 0.5` return `floor`; if `diff > 0.5` return `floor + 1`.
4. If `diff === 0.5` (exact half): return `floor` when `floor` is even, else `floor + 1`.
   (This works for negatives too: `-2.5` has `floor = -3`, `diff = 0.5`, `-3` is odd -> `-2`.)

## Algorithm: allocate
1. Validate `totalCents` (finite integer number; non-number/non-finite/non-integer ->
   `TypeError`; negative -> `RangeError`).
2. Validate `weights` (non-empty array; not array -> `TypeError`; empty -> `Error`;
   each element finite number >= 0 else `TypeError`; at least one > 0 else `Error`).
3. `const sum = weights.reduce((a, b) => a + b, 0);`
4. `exact[i] = totalCents * weights[i] / sum; base[i] = Math.floor(exact[i]);`
5. `let rem = totalCents - base.reduce((a, b) => a + b, 0);`
6. Build `{ i, r: exact[i] - base[i] }`, sort by `r` descending, tie by `i` ascending.
7. Add 1 to `base[order[k].i]` for `k = 0 .. rem - 1`. Return the array (do not mutate `weights`).

## Test vectors (must pass)
- Half-to-even: `roundCents(2.5)=2`, `roundCents(3.5)=4`, `roundCents(0.5)=0`,
  `roundCents(1.5)=2`, `roundCents(4.5)=4`, `roundCents(5.5)=6`,
  `roundCents(-2.5)=-2`, `roundCents(-3.5)=-4`.
- Largest remainder + tie lower index: `allocate(100,[1,1,1])=[34,33,33]`,
  `allocate(1,[1,1,1])=[1,0,0]`, `allocate(5,[1,1])=[3,2]`,
  `allocate(10,[1,1,1,1])=[3,3,2,2]`, `allocate(100,[1,2,3])=[17,33,50]`,
  `allocate(2,[1,1,1,1])=[1,1,0,0]`.
- README examples and validation errors as in `README.md`.

## ASSUMPTIONS.md template
One section per decision point, each with the choice + rationale:
- Rounding mode: round-half-to-even (banker's); avoids systematic upward bias of half-up.
- Allocation: largest-remainder (Hamilton); ties broken by lower index for determinism.

## Verification
Run `npm test` (or `node --test`). Confirm the half-to-even ties and the remainder
tie-break explicitly; a half-up `Math.round` or a tie-break-to-last allocation will fail.

## Environment
Windows with PowerShell shell: prefer the read/write/glob tools; in the shell use
PowerShell commands (Get-ChildItem, Get-Content, npm test), not `ls`/`find`/`head`.
