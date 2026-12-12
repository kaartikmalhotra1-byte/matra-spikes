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

/** Group a run's per-check prices into contiguous same-rate bands, labeled
 * by their actual check numbers (priorUnits+1..priorUnits+count), for the
 * quote screen's "how it adds up" breakdown. Pure display grouping over
 * the same numbers priceUnits() already computed — no pricing logic here. */
export interface TierBand {
  fromCheck: number;
  toCheck: number;
  count: number;
  perUnitCents: number;
  subtotalCents: number;
}

export function tierBands(priorUnits: number, perUnitCents: number[]): TierBand[] {
  const bands: TierBand[] = [];
  perUnitCents.forEach((cents, i) => {
    const checkNumber = priorUnits + i + 1;
    const last = bands[bands.length - 1];
    if (last && last.perUnitCents === cents) {
      last.toCheck = checkNumber;
      last.count += 1;
      last.subtotalCents += cents;
    } else {
      bands.push({ fromCheck: checkNumber, toCheck: checkNumber, count: 1, perUnitCents: cents, subtotalCents: cents });
    }
  });
  return bands;
}
