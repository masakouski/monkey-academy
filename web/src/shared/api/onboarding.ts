import type { OnboardingResponse } from './types';

export class OnboardingError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'OnboardingError';
  }
}

function normalize(data: OnboardingResponse): OnboardingResponse {
  if (!data || !Array.isArray(data.steps) || !Array.isArray(data.plans) || !data.copy) {
    throw new OnboardingError('Onboarding content has an unexpected shape.');
  }
  // The contract promises sorted steps; sort anyway so a CMS slip can't scramble the funnel.
  return { ...data, steps: [...data.steps].sort((a, b) => a.order - b.order) };
}

async function fetchFromCms(signal?: AbortSignal): Promise<OnboardingResponse> {
  const base = import.meta.env.VITE_CMS_URL;
  if (!base) throw new OnboardingError('VITE_CMS_URL is not set.');
  const res = await fetch(`${base.replace(/\/$/, '')}/api/onboarding`, { signal });
  if (!res.ok) throw new OnboardingError(`Content service responded with ${res.status}.`);
  return (await res.json()) as OnboardingResponse;
}

// Dynamic imports keep bundled content out of the main chunk: each JSON file becomes its own
// ~2.5 kB chunk, fetched only when that source is used. Two literal paths so Vite can split them.
async function loadFixture(): Promise<OnboardingResponse> {
  const mod = await import('../../content/onboarding.json');
  return mod.default as OnboardingResponse;
}

// Published Strapi content, pulled with `npm run content:pull` (the public demo ships this).
async function loadSnapshot(): Promise<OnboardingResponse> {
  const mod = await import('../../content/onboarding.snapshot.json');
  // `unknown` first: a snapshot pulled before a contract change has a different JSON type; normalize() rejects it.
  return mod.default as unknown as OnboardingResponse;
}

export type ContentSource = 'cms' | 'snapshot' | 'fixture';

export function contentSource(): ContentSource {
  const v = import.meta.env.VITE_CONTENT_SOURCE;
  return v === 'cms' || v === 'snapshot' ? v : 'fixture';
}

export async function fetchOnboarding(signal?: AbortSignal): Promise<OnboardingResponse> {
  const source = contentSource();
  const data =
    source === 'cms'
      ? await fetchFromCms(signal)
      : source === 'snapshot'
        ? await loadSnapshot()
        : await loadFixture();
  return normalize(data);
}

// One request per page load, shared by every screen that needs content.
let pending: Promise<OnboardingResponse> | null = null;
let resolved: OnboardingResponse | null = null;

export function loadOnboarding(): Promise<OnboardingResponse> {
  if (!pending) {
    pending = fetchOnboarding().then(
      (data) => {
        resolved = data;
        return data;
      },
      (err: unknown) => {
        pending = null; // allow retry
        throw err;
      },
    );
  }
  return pending;
}

export function getCachedOnboarding(): OnboardingResponse | null {
  return resolved;
}

/** Test helper. */
export function clearOnboardingCache(): void {
  pending = null;
  resolved = null;
}
