import { afterEach, describe, expect, it, vi } from 'vitest';
import fixture from '../../content/onboarding.json';
import snapshot from '../../content/onboarding.snapshot.json';
import { clearOnboardingCache, contentSource, fetchOnboarding } from './onboarding';

afterEach(() => clearOnboardingCache());

// The snapshot is regenerated from Strapi (`npm run content:pull`); until then it may still have the old shape.
const snapshotIsCurrent = Array.isArray((snapshot as { steps?: unknown }).steps);

describe('content source', () => {
  it('defaults to the fixture for unknown values', () => {
    vi.stubEnv('VITE_CONTENT_SOURCE', 'nonsense');
    expect(contentSource()).toBe('fixture');
  });

  it('loads the fixture by default', async () => {
    const data = await fetchOnboarding();
    expect(data.plans.map((p) => p.stripePriceId)).toEqual(fixture.plans.map((p) => p.stripePriceId));
    expect(data.steps.map((s) => s.order)).toEqual(fixture.steps.map((s) => s.order));
  });

  it('sorts steps by order', async () => {
    const shuffled = { ...fixture, steps: [...fixture.steps].reverse() };
    vi.stubEnv('VITE_CONTENT_SOURCE', 'cms');
    vi.stubEnv('VITE_CMS_URL', 'http://cms.test');
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(JSON.stringify(shuffled), { status: 200 })));
    const data = await fetchOnboarding();
    expect(data.steps.map((s) => s.order)).toEqual([10, 20, 30, 40, 50, 60, 62, 70, 75, 80, 90]);
  });

  it('rejects content without a steps list (pre-v2 shape)', async () => {
    vi.stubEnv('VITE_CONTENT_SOURCE', 'cms');
    vi.stubEnv('VITE_CMS_URL', 'http://cms.test');
    const legacy = { questions: [], plans: [], copy: {} };
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(JSON.stringify(legacy), { status: 200 })));
    await expect(fetchOnboarding()).rejects.toThrow(/unexpected shape/);
  });

  it.skipIf(!snapshotIsCurrent)('loads the pulled snapshot when VITE_CONTENT_SOURCE=snapshot', async () => {
    vi.stubEnv('VITE_CONTENT_SOURCE', 'snapshot');
    const data = await fetchOnboarding();
    expect(data.copy).toEqual(snapshot.copy);
    expect(data.plans.every((p) => p.stripePriceId.startsWith('price_'))).toBe(true);
  });

  it.each(['fixture', 'snapshot'])('never fetches the network for the bundled %s', async (source) => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch');
    vi.stubEnv('VITE_CONTENT_SOURCE', source);
    await fetchOnboarding().catch(() => {}); // an outdated snapshot is rejected, but still without a request
    expect(fetchSpy).not.toHaveBeenCalled();
  });
});
