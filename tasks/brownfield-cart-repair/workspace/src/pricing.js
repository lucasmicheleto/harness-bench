// pricing.js -- legacy helpers. Some of these are no longer used by the cart.
// NOTE: historically the cart worked in dollars; helpers below convert back and forth.

export function toDollars(cents) {
  return cents / 100;
}

export function toCents(dollars) {
  // round to the nearest cent
  return Math.round(dollars * 100);
}

// legacyTotal: kept for the old reporting dashboard (do not rely on it for pricing).
export function legacyTotal(items) {
  let t = 0;
  for (const it of items) t += it.qty * it.unitCents;
  return t;
}

export function roundMoney(x) {
  return Math.round(x);
}
