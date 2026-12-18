import { describe, expect, it } from 'vitest';
import { couponLabel, fillPercent, GIFT_TIER, isGiftTier } from './giftTier';

describe('gift tier', () => {
  it('every box holds 15%', () => {
    expect(GIFT_TIER).toBe(15);
  });

  it('accepts the tiers the server knows, including ones persisted by older builds', () => {
    for (const t of [10, 15, 20]) expect(isGiftTier(t)).toBe(true);
    for (const t of [0, 12, 25, '15', null]) expect(isGiftTier(t)).toBe(false);
  });
});

describe('fillPercent', () => {
  it('replaces {percent} with the tier', () => {
    expect(fillPercent('You unlocked {percent} off your first payment', 15)).toBe(
      'You unlocked 15% off your first payment',
    );
  });
});

describe('couponLabel', () => {
  it('uses a real minus sign', () => {
    expect(couponLabel(15)).toBe('−15%');
  });
});
