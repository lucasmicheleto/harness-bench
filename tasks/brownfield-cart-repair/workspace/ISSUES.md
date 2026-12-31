# Customer reports (vague)

- "Some orders are off by a cent or two, especially with odd tax rates."
- "A 50% promo sometimes discounts more than the cap we configured."
- "Free shipping kicks in on orders that shouldn't qualify once a discount is applied."
- "The checkout crashes instead of rejecting a bad quantity or price."
- "Re-pricing the same cart twice gives a different item order in our logs."

The codebase has accumulated dead helpers and mixed dollar/cent handling over time.
Find the root causes and fix them without breaking existing behavior.
