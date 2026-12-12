// Graduated pricing — spec/BUILD_SPEC.md section 2. Always price from
// prior_units, never hard-code a flat rate: the in-app statement must match
// the Stripe invoice line-for-line.
const TIERS = [
  { upTo: 500, cents: 20 },
  { upTo: 5000, cents: 12 },
  { upTo: Infinity, cents: 8 },
] as const;

function rateAt(unitIndex1Based: number): number {
  const tier = TIERS.find((t) => unitIndex1Based <= t.upTo);
  return tier ? tier.cents : TIERS[TIERS.length - 1].cents;
}

/** Price `count` units starting right after `priorUnits` already billed this period. */
export function priceUnits(priorUnits: number, count: number): { totalCents: number; perUnitCents: number[] } {
  const perUnitCents: number[] = [];
  for (let i = 0; i < count; i += 1) {
    perUnitCents.push(rateAt(priorUnits + i + 1));
  }
  return { totalCents: perUnitCents.reduce((a, b) => a + b, 0), perUnitCents };
}

export function formatUsd(cents: number): string {
  return `$${(cents / 100).toFixed(2)}`;
}
