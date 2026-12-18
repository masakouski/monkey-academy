/**
 * Discount tiers (percent off the first payment) the checkout Lambda maps to Stripe coupons.
 * The funnel always grants GIFT_TIER: whichever box is picked, it holds 15%. 10 and 20 stay valid so a
 * tier persisted by an earlier build (weighted roll) still works.
 */
export const GIFT_TIERS = [10, 15, 20] as const;

export type GiftTier = (typeof GIFT_TIERS)[number];

/** What every box contains. */
export const GIFT_TIER: GiftTier = 15;

/** How many boxes the user picks from. */
export const GIFT_BOX_COUNT = 3;

export const isGiftTier = (value: unknown): value is GiftTier => GIFT_TIERS.some((t) => t === value);

/** "You unlocked {percent} off…" → "You unlocked 15% off…". */
export const fillPercent = (text: string, tier: GiftTier): string => text.replace(/\{percent\}/g, `${tier}%`);

/** Coupon text drawn on the box: "−15%" (U+2212 minus, like the paywall badge). */
export const couponLabel = (tier: GiftTier): string => `−${tier}%`;
