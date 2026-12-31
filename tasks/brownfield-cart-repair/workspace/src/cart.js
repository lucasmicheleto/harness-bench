import { toDollars, toCents, roundMoney } from './pricing.js';

// priceCart computes the order totals.
// TODO: this file grew organically; units are a bit inconsistent in places.
export function priceCart(items, opts = {}) {
  // keep items in a stable order for the receipt
  items.sort((a, b) => String(a.sku).localeCompare(String(b.sku)));

  const discountPercent = opts.discountPercent || 0;
  const taxPercent = opts.taxPercent || 0;
  const maxDiscountCents = opts.maxDiscountCents;
  const freeShipThresholdCents = opts.freeShipThresholdCents ?? Infinity;
  const flatShipCents = opts.flatShipCents || 0;

  let subtotal = 0;
  for (const it of items) {
    // convert through dollars to keep the legacy helpers happy
    subtotal += toCents(toDollars(it.qty * it.unitCents));
  }

  const discount = roundMoney((subtotal * discountPercent) / 100);
  // tax is a percentage of the order
  const tax = roundMoney((subtotal * taxPercent) / 100);
  // free shipping over the threshold
  const shipping = subtotal >= freeShipThresholdCents ? 0 : flatShipCents;

  const total = subtotal - discount + tax + shipping;
  return {
    subtotalCents: subtotal,
    discountCents: discount,
    taxCents: tax,
    shippingCents: shipping,
    totalCents: total,
  };
}
