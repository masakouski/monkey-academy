/** Discount tiers (percent off the first payment) and their odds. The server maps a tier to a coupon. */
export const GIFT_TIERS = [
  { tier: 10, weight: 50 },
  { tier: 15, weight: 35 },
  { tier: 20, weight: 15 },
] as const;

export type GiftTier = (typeof GIFT_TIERS)[number]['tier'];

export const isGiftTier = (value: unknown): value is GiftTier => GIFT_TIERS.some((t) => t.tier === value);

/**
 * Weighted pick: random() in [0, 1) → 10 (50%), 15 (35%), 20 (15%).
 * `random` is injectable for tests. Called once per funnel; the result is persisted in the quiz store.
 */
export function pickGiftTier(random: () => number = Math.random): GiftTier {
  const total = GIFT_TIERS.reduce((sum, t) => sum + t.weight, 0);
  let roll = random() * total;
  for (const { tier, weight } of GIFT_TIERS) {
    if (roll < weight) return tier;
    roll -= weight;
  }
  return GIFT_TIERS[GIFT_TIERS.length - 1].tier;
}

/** "You unlocked {percent} off…" → "You unlocked 15% off…". */
export const fillPercent = (text: string, tier: GiftTier): string => text.replace(/\{percent\}/g, `${tier}%`);
