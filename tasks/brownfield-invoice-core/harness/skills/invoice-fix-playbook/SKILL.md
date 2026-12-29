---
name: Invoice Fix Playbook
description: Workflow to reproduce and fix invoice-core issues with regression tests and an edge-case checklist
---

## When to use
Use when fixing any issue in `brownfield-invoice-core`.

## Workflow
1. Run `npm test` and record the initial state.
2. For each issue in `ISSUES.md`, first write a test that reproduces the problem (it must fail).
3. Fix the minimal code in `src/invoice.js`, `src/shipping.js`, or `src/money.js`.
4. Run `npm test` again and confirm all tests pass.
5. Check that the old tests that were passing still pass.

## Edge-case checklist
- Tax: `subtotal 10000, discountPercent 10, taxPercent 10` -> discount 1000, tax 900, total 9900.
- Discount cap: `subtotal 10000, discountPercent 50, maxDiscountCents 2000, taxPercent 10` -> discount 2000, tax 800, total 8800; a cap larger than the discount changes nothing; `maxDiscountCents: 0` zeroes the discount.
- Half-up rounding: `taxableCents * taxPercent` ending in .5 rounds up.
- Validation: `quantity` 0, -1, 1.5, "2", NaN -> `RangeError` containing `quantity`; `unitPriceCents` -1, 1.5, "100", NaN -> `RangeError` containing `unitPriceCents`; `unitPriceCents: 0` is valid.
- Do not mutate: freeze `items` (`Object.freeze`) and/or compare with a copy before/after.
- Shipping: `invoice.totalCents >= threshold` -> 0; below -> flatRate; threshold 0 -> flatRate; total equal to threshold -> free shipping.
- `formatBRL`: `0` -> `R$ 0,00`; `5` -> `R$ 0,05`; `123456` -> `R$ 1.234,56`; `100000000` -> `R$ 1.000.000,00`; `-123456` -> `-R$ 1.234,56`; ensure whole cents.

## Verification
`npm test` (or `node --test`).
