import { describe, expect, it } from 'vitest';
import { fillPercent, GIFT_TIERS, isGiftTier, pickGiftTier } from './giftTier';

describe('pickGiftTier', () => {
  it('maps the roll onto weights 50 / 35 / 15', () => {
    expect(pickGiftTier(() => 0)).toBe(10);
    expect(pickGiftTier(() => 0.4999)).toBe(10);
    expect(pickGiftTier(() => 0.5)).toBe(15);
    expect(pickGiftTier(() => 0.8499)).toBe(15);
    expect(pickGiftTier(() => 0.85)).toBe(20);
    expect(pickGiftTier(() => 0.99999)).toBe(20);
  });

  it('matches the weights over an even spread of rolls', () => {
    const counts: Record<number, number> = { 10: 0, 15: 0, 20: 0 };
    for (let i = 0; i < 1000; i++) counts[pickGiftTier(() => i / 1000)]++;
    expect(counts).toEqual({ 10: 500, 15: 350, 20: 150 });
  });

  it('always returns a known tier, even for an out-of-range roll', () => {
    expect(pickGiftTier(() => 1)).toBe(20);
    for (let i = 0; i < 50; i++) expect(isGiftTier(pickGiftTier())).toBe(true);
  });

  it('weights add up to 100', () => {
    expect(GIFT_TIERS.reduce((s, t) => s + t.weight, 0)).toBe(100);
  });
});

describe('fillPercent', () => {
  it('replaces {percent} with the tier', () => {
    expect(fillPercent('You unlocked {percent} off your first payment', 15)).toBe(
      'You unlocked 15% off your first payment',
    );
  });
});
