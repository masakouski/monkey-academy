import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import fixture from '../../content/onboarding.json';
import type { InfoStep as InfoStepContent, OnboardingResponse } from '../../shared/api/types';
import { InfoStep } from './InfoStep';
import { clampFilled, pictogramLabel } from './infoVisual';
import { Pictogram } from './Pictogram';

afterEach(cleanup);

const infoSteps = (fixture as OnboardingResponse).steps.filter((s): s is InfoStepContent => s.type === 'info');
const empathy = infoSteps.find((s) => s.visual === 'pictogram')!;
const chart = infoSteps.find((s) => s.visual === 'moodChart')!;

const filledHeads = () =>
  screen.getAllByTestId('pictogram-head').filter((h) => h.hasAttribute('data-filled')).length;

describe('Pictogram', () => {
  it.each([0, 3, 7, 10])('draws 10 heads with %i filled', (n) => {
    render(<Pictogram filled={n} ariaLabel="x" footnote="f" />);
    expect(screen.getAllByTestId('pictogram-head')).toHaveLength(10);
    expect(filledHeads()).toBe(n);
  });

  it('clamps bad CMS values', () => {
    expect(clampFilled(null)).toBe(0);
    expect(clampFilled(-2)).toBe(0);
    expect(clampFilled(14)).toBe(10);
    expect(clampFilled(6.6)).toBe(7);
    expect(clampFilled(Number.NaN)).toBe(0);
  });

  it('is one image for assistive tech, with the stat in words and the footnote', () => {
    render(<InfoStep step={empathy} title={empathy.title} />);
    const img = screen.getByRole('img');
    expect(img.tagName).toBe('FIGURE');
    expect(img.getAttribute('aria-label')).toBe(pictogramLabel(empathy));
    expect(pictogramLabel(empathy)).toBe(
      '7 of 10 monkey owners deal with the same chaos. Illustrative data. Monkey Academy is a demo app.',
    );
    expect(filledHeads()).toBe(7);
    expect(screen.queryByText('With Monkey Academy')).toBeNull();
  });
});

describe('InfoStep visual', () => {
  it('moodChart shows the chart with its legend', () => {
    render(<InfoStep step={chart} title={chart.title} />);
    expect(screen.queryAllByTestId('pictogram-head')).toHaveLength(0);
    expect(screen.getByText('With Monkey Academy')).toBeTruthy();
    expect(screen.getByText('Without a plan')).toBeTruthy();
  });

  it('hides empty legend labels (and the whole legend when both are empty)', () => {
    const { container, rerender } = render(<InfoStep step={{ ...chart, baselineLabel: '' }} title="t" />);
    expect(container.querySelectorAll('li')).toHaveLength(1);
    rerender(<InfoStep step={{ ...chart, baselineLabel: '', withPlanLabel: '' }} title="t" />);
    expect(container.querySelector('ul')).toBeNull();
  });

  it('falls back to the chart for content without `visual`', () => {
    const legacy = { ...chart, visual: undefined } as unknown as InfoStepContent;
    render(<InfoStep step={legacy} title="t" />);
    expect(screen.getByText('With Monkey Academy')).toBeTruthy();
  });
});
