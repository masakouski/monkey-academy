import type { OnboardingResponse } from './types';

export class OnboardingError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'OnboardingError';
  }
}

function normalize(data: OnboardingResponse): OnboardingResponse {
  if (!data || !Array.isArray(data.questions) || !Array.isArray(data.plans) || !data.copy) {
    throw new OnboardingError('Onboarding content has an unexpected shape.');
  }
  // The contract promises sorted questions; sort anyway so a CMS slip can't scramble the quiz.
  return { ...data, questions: [...data.questions].sort((a, b) => a.order - b.order) };
}

async function fetchFromCms(signal?: AbortSignal): Promise<OnboardingResponse> {
  const base = import.meta.env.VITE_CMS_URL;
  if (!base) throw new OnboardingError('VITE_CMS_URL is not set.');
  const res = await fetch(`${base.replace(/\/$/, '')}/api/onboarding`, { signal });
  if (!res.ok) throw new OnboardingError(`Content service responded with ${res.status}.`);
  return (await res.json()) as OnboardingResponse;
}

async function loadFixture(): Promise<OnboardingResponse> {
  // Dynamic import keeps the fixture out of the main bundle when the CMS is the source.
  const mod = await import('../../content/onboarding.json');
  return mod.default as OnboardingResponse;
}

export async function fetchOnboarding(signal?: AbortSignal): Promise<OnboardingResponse> {
  const source = import.meta.env.VITE_CONTENT_SOURCE === 'cms' ? 'cms' : 'fixture';
  const data = source === 'cms' ? await fetchFromCms(signal) : await loadFixture();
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
