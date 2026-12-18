import { cleanup, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { LOADING_DURATION_MS, LoadingPage } from './LoadingPage';
import { hasLottieAsset, resetLottieAssetCheck } from './lottieAsset';
import { SWING_CYCLE_MS, SwingingMonkey } from './SwingingMonkey';

const respond = (status: number, contentType: string) =>
  vi.fn().mockResolvedValue(new Response(null, { status, headers: { 'Content-Type': contentType } }));

beforeEach(() => resetLottieAssetCheck());
afterEach(cleanup);

describe('hasLottieAsset', () => {
  it('is true for a real .lottie file', async () => {
    vi.stubGlobal('fetch', respond(200, 'application/zip'));
    await expect(hasLottieAsset()).resolves.toBe(true);
  });

  it('is false for the SPA fallback (index.html with 200)', async () => {
    vi.stubGlobal('fetch', respond(200, 'text/html; charset=utf-8'));
    await expect(hasLottieAsset()).resolves.toBe(false);
  });

  it('is false for 404 and network errors, and checks only once per page load', async () => {
    const fetchFn = respond(404, 'text/plain');
    vi.stubGlobal('fetch', fetchFn);
    await expect(hasLottieAsset()).resolves.toBe(false);
    await expect(hasLottieAsset()).resolves.toBe(false);
    expect(fetchFn).toHaveBeenCalledTimes(1);

    resetLottieAssetCheck();
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('offline')));
    await expect(hasLottieAsset()).resolves.toBe(false);
  });
});

describe('SwingingMonkey', () => {
  it('draws three vines, a hanging monkey per vine and the flying copies; decorative only', () => {
    render(<SwingingMonkey />);
    const svg = screen.getByTestId('swinging-monkey');
    expect(svg.getAttribute('aria-hidden')).toBe('true');
    expect(svg.querySelectorAll('[data-slot]')).toHaveLength(3);
    // 3 hanging + 3 flying + 1 ghost entering from the left
    expect(svg.querySelectorAll('use')).toHaveLength(7);
    expect(svg.style.getPropertyValue('--swing-cycle')).toBe(`${SWING_CYCLE_MS}ms`);
  });
});

describe('LoadingPage', () => {
  it('shows the SVG scene (no Lottie) when /monkey.lottie is missing, for one full swing cycle', async () => {
    vi.stubGlobal('fetch', respond(200, 'text/html'));
    render(
      <MemoryRouter>
        <LoadingPage />
      </MemoryRouter>,
    );
    await screen.findByRole('heading', { name: 'Building a plan for your monkey…' });
    await hasLottieAsset();
    expect(screen.getAllByTestId('swinging-monkey')).toHaveLength(1);
    expect(LOADING_DURATION_MS).toBe(SWING_CYCLE_MS);
  });
});
