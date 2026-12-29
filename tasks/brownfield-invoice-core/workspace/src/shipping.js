export function calculateShipping(invoice, options = {}) {
  const { freeShippingThresholdCents = 0, flatRateCents = 0 } = options;
  if (freeShippingThresholdCents > 0 && invoice.subtotalCents >= freeShippingThresholdCents) {
    return { shippingCents: 0 };
  }
  return { shippingCents: flatRateCents };
}
