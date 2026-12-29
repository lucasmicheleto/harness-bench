import { roundHalfUp } from './money.js';

export function calculateInvoice(items, options = {}) {
  const { discountPercent = 0, taxPercent = 0 } = options;
  let subtotalCents = 0;
  for (const item of items) {
    subtotalCents += item.quantity * item.unitPriceCents;
  }
  const discountCents = roundHalfUp((subtotalCents * discountPercent) / 100);
  const taxCents = roundHalfUp((subtotalCents * taxPercent) / 100);
  const totalCents = subtotalCents - discountCents + taxCents;
  return { subtotalCents, discountCents, taxCents, totalCents };
}
