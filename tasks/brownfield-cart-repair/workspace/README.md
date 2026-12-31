# cart-core

Pricing for a shopping cart. All money is handled in **integer cents**.

## API

`src/cart.js` exports `priceCart(items, opts)` returning
`{ subtotalCents, discountCents, taxCents, shippingCents, totalCents }` (all integer cents).

- `items`: array of `{ sku, qty, unitCents }`.
  - `qty` must be a positive integer (`> 0`); otherwise throw `RangeError` whose message contains `quantity`.
  - `unitCents` must be an integer `>= 0`; otherwise throw `RangeError` whose message contains `unitCents`.
  - `items` must not be mutated (order and contents preserved).
- `opts` (all optional):
  - `discountPercent` (default 0): percentage discount on the subtotal.
  - `maxDiscountCents`: cap on the discount in cents (no cap if absent).
  - `taxPercent` (default 0): sales tax percentage applied to the **discounted** amount (`subtotal - discount`).
  - `freeShipThresholdCents` (default: never free): order value that qualifies for free shipping.
  - `flatShipCents` (default 0): shipping charged when free shipping does not apply.

## Totals

- `subtotalCents` = sum of `qty * unitCents`.
- `discountCents` = `subtotal * discountPercent / 100`, rounded to cents, then capped at `maxDiscountCents` when present.
- `taxCents` = `(subtotal - discount) * taxPercent / 100`, rounded to the nearest cent.
- `shippingCents` = `0` when the order qualifies for free shipping, else `flatShipCents`.
- `totalCents` = `subtotal - discount + tax + shipping`.

The exact rounding rule for halves and the precise free-shipping comparison are part of
the intended contract; see the repair playbook for the house conventions.

## Tests

`npm test` (or `node --test`).
