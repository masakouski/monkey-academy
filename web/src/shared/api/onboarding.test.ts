import { afterEach, describe, expect, it, vi } from 'vitest';
import fixture from '../../content/onboarding.json';
import snapshot from '../../content/onboarding.snapshot.json';
import { clearOnboardingCache, contentSource, fetchOnboarding } from './onboarding';

afterEach(() => clearOnboardingCache());

describe('content source', () => {
  it('defaults to the fixture for unknown values', () => {
    vi.stubEnv('VITE_CONTENT_SOURCE', 'nonsense');
    expect(contentSource()).toBe('fixture');
  });

  it('loads the fixture by default', async () => {
    const data = await fetchOnboarding();
    expect(data.plans.map((p) => p.stripePriceId)).toEqual(fixture.plans.map((p) => p.stripePriceId));
  });

  it('loads the pulled snapshot when VITE_CONTENT_SOURCE=snapshot', async () => {
    vi.stubEnv('VITE_CONTENT_SOURCE', 'snapshot');
    const data = await fetchOnboarding();
    expect(data.copy).toEqual(snapshot.copy);
    expect(data.plans.every((p) => p.stripePriceId.startsWith('price_'))).toBe(true);
  });

  it('never fetches the network for bundled sources', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch');
    vi.stubEnv('VITE_CONTENT_SOURCE', 'snapshot');
    await fetchOnboarding();
    expect(fetchSpy).not.toHaveBeenCalled();
  });
});
