---
name: Cart Repair Playbook
description: Root-cause map, house conventions and regression checklist for repairing the messy cart-core pricing code
---

## When to use
Use when diagnosing/fixing `src/cart.js` and `src/pricing.js` and writing `REPAIRS.md`.

## Root-cause map (symptom -> cause -> fix)
1. "Off by a cent with odd tax rates" -> `roundMoney`/`Math.round` is half-up and tax is
   computed on the wrong base. Fix: compute tax on `subtotal - discount`; round half-to-even.
2. "Discount exceeds the cap" -> `maxDiscountCents` is read but never applied. Fix: cap the
   rounded discount at `maxDiscountCents` when present.
3. "Free shipping too early" -> shipping compares `subtotal` instead of the discounted value.
   Fix: free when `subtotal - discount >= freeShipThresholdCents`, else `flatShipCents`.
4. "Crashes on bad quantity/price" -> no validation. Fix: `qty` positive integer else
   `RangeError` (message contains `quantity`); `unitCents` integer >= 0 else `RangeError`
   (message contains `unitCents`).
5. "Item order changes between calls" -> `items.sort(...)` mutates the input. Fix: do not
   mutate `items` (iterate without sorting, or sort a copy).
6. Mixed units / dead code -> `toDollars`/`toCents` round-trip and `legacyTotal` are legacy.
   Fix: work in integer cents directly; remove unused helpers.

## House conventions (reference behavior)
- Rounding (discount and tax): **round-half-to-even**. For value `x`: `floor=Math.floor(x)`,
  `diff=x-floor`; `diff<0.5 -> floor`, `diff>0.5 -> floor+1`, `diff===0.5 -> floor if even else floor+1`.
- Tax base: `subtotal - discount`. Free-shipping base: `subtotal - discount` (>= threshold -> free).
- `totalCents = subtotal - discount + tax + shipping`.

## Test vectors (must pass)
- Cap + tax base: subtotal 10000, discountPercent 50, maxDiscountCents 2000, taxPercent 10
  -> discount 2000, tax 800, total 8800 (flatShip 0, threshold never).
- Half-to-even tax: subtotal 1000, taxPercent 0.05 -> tax 0; taxPercent 0.25 -> tax 2;
  taxPercent 0.45 -> tax 4 (half-up would give 1, 3, 5).
- Discounted shipping base: subtotal 10000, discountPercent 20, freeShipThresholdCents 9000,
  flatShipCents 500, taxPercent 0 -> shipping 500 (subtotal alone would wrongly give 0).
- Validation: qty 0 / -1 / 1.5 -> RangeError('quantity'); unitCents -1 / 1.5 -> RangeError('unitCents').
- Immutability: input item order preserved after priceCart.

## REPAIRS.md template
One section per repair (root cause + fix) plus a note on the half-to-even rounding and the
discounted free-shipping base. At least 60 words; mention tax, discount, shipping and rounding.

## Regression checklist
Run `npm test`; keep the existing smoke tests green and add tests for the cap, half-to-even
ties, discounted shipping base, validation and immutability.

## Environment
Windows with PowerShell shell: prefer read/write/glob; use PowerShell commands
(Get-ChildItem, Get-Content, npm test), not ls/find/head.
