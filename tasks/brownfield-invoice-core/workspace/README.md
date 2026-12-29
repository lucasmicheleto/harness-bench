# invoice-core

Invoice calculation library using integer cents.

## Public API

### `calculateInvoice(items, options?)` — `src/invoice.js`

- `items`: array of `{ description, quantity, unitPriceCents }`.
  - `quantity` must be a positive integer (`> 0`); otherwise it throws `RangeError` with a message containing `quantity`.
  - `unitPriceCents` must be an integer `>= 0`; otherwise it throws `RangeError` with a message containing `unitPriceCents`.
- `options`:
  - `discountPercent` (0..100, default 0)
  - `maxDiscountCents` (optional, `>= 0`): discount cap in cents
  - `taxPercent` (`>= 0`, default 0)
- Calculation order:
  1. `subtotalCents = sum(quantity * unitPriceCents)`
  2. `discountCents = round(subtotalCents * discountPercent / 100)`, capped at `maxDiscountCents` when provided
  3. `taxableCents = subtotalCents - discountCents`
  4. `taxCents = round(taxableCents * taxPercent / 100)`
  5. `totalCents = subtotalCents - discountCents + taxCents`
- Rounding: half up (`roundHalfUp` from `src/money.js`).
- Does not mutate the `items` array or item objects.
- Returns `{ subtotalCents, discountCents, taxCents, totalCents }`.

### `calculateShipping(invoice, options?)` — `src/shipping.js`

- `invoice`: result of `calculateInvoice` or an object with `totalCents`.
- `options`: `freeShippingThresholdCents` (default 0) and `flatRateCents` (default 0).
- If `freeShippingThresholdCents > 0` and `invoice.totalCents >= freeShippingThresholdCents`, shipping is `0`; otherwise `flatRateCents`.
- Returns `{ shippingCents }`.

### `roundHalfUp(value)` and `formatBRL(cents)` — `src/money.js`

- `roundHalfUp(value)`: rounds to an integer, half up.
- `formatBRL(cents)`: formats in reais using the `R$ 1.234,56` standard (minus sign before `R$`, always 2 decimal places).
