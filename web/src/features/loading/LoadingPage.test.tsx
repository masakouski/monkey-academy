import { act, cleanup, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CHECKLIST_ITEMS, checklistDoneAt } from './checklist';
import { LoadingChecklist } from './LoadingChecklist';
import { LOADING_DURATION_MS, LoadingPage } from './LoadingPage';
import { hasLottieAsset, resetLottieAssetCheck } from './lottieAsset';
import { SWING_CYCLE_MS, SwingingMonkey } from './SwingingMonkey';

const respond = (status: number, contentType: string) =>
  vi.fn().mockResolvedValue(new Response(null, { status, headers: { 'Content-Type': contentType } }));

beforeEach(() => resetLottieAssetCheck());
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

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

describe('LoadingChecklist', () => {
  const states = () => screen.getAllByRole('listitem').map((li) => li.getAttribute('data-state'));
  const icons = () =>
    screen.getAllByRole('listitem').map((li) => (li.querySelector('svg') ? 'check' : 'spinner'));

  it('spreads the checks over the loading time, last one before the page moves on', () => {
    expect(CHECKLIST_ITEMS.map((_, i) => checklistDoneAt(i, CHECKLIST_ITEMS.length, 4000))).toEqual([
      1000, 2000, 3000,
    ]);
  });

  it('spins the current item, then turns each into a check, one after another', () => {
    vi.useFakeTimers();
    render(<LoadingChecklist durationMs={4000} />);
    expect(states()).toEqual(['active', 'pending', 'pending']);
    expect(icons()).toEqual(['spinner', 'spinner', 'spinner']);

    act(() => vi.advanceTimersByTime(999));
    expect(states()).toEqual(['active', 'pending', 'pending']);
    act(() => vi.advanceTimersByTime(1));
    expect(states()).toEqual(['done', 'active', 'pending']);
    expect(icons()).toEqual(['check', 'spinner', 'spinner']);
    act(() => vi.advanceTimersByTime(1000));
    expect(states()).toEqual(['done', 'done', 'active']);
    act(() => vi.advanceTimersByTime(1000));
    expect(states()).toEqual(['done', 'done', 'done']);
    expect(icons()).toEqual(['check', 'check', 'check']);
  });

  it('keeps icons away from screen readers and is not a live region', () => {
    render(<LoadingChecklist durationMs={4000} />);
    const list = screen.getByRole('list');
    expect(list.getAttribute('aria-live')).toBeNull();
    for (const li of screen.getAllByRole('listitem')) {
      expect(li.firstElementChild?.getAttribute('aria-hidden')).toBe('true');
    }
    expect(screen.getAllByRole('listitem').map((li) => li.textContent)).toEqual(CHECKLIST_ITEMS);
  });
});

describe('LoadingPage navigation', () => {
  it('moves on to /gift after LOADING_DURATION_MS', async () => {
    vi.stubGlobal('fetch', respond(404, 'text/plain'));
    vi.useFakeTimers();
    render(
      <MemoryRouter initialEntries={['/loading']}>
        <Routes>
          <Route path="/loading" element={<LoadingPage />} />
          <Route path="/gift" element={<p>gift page</p>} />
        </Routes>
      </MemoryRouter>,
    );
    act(() => vi.advanceTimersByTime(LOADING_DURATION_MS - 1));
    expect(screen.queryByText('gift page')).toBeNull();
    act(() => vi.advanceTimersByTime(1));
    expect(screen.getByText('gift page')).toBeTruthy();
  });
});
