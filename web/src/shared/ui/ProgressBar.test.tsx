import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { ProgressBar } from './ProgressBar';

afterEach(cleanup);

function widths() {
  const bar = screen.getByRole('progressbar');
  const part = (name: string) => (bar.querySelector(`[data-part="${name}"]`) as HTMLElement).style.width;
  return { done: part('done'), current: part('current') };
}

describe('ProgressBar', () => {
  it('first step: nothing solid, 1/9 semi-transparent', () => {
    render(<ProgressBar current={1} total={9} />);
    expect(widths()).toEqual({ done: '0%', current: `${(1 / 9) * 100}%` });
  });

  it('middle step: completed steps solid, the current one semi-transparent', () => {
    render(<ProgressBar current={5} total={9} />);
    expect(widths()).toEqual({ done: `${(4 / 9) * 100}%`, current: `${(5 / 9) * 100}%` });
  });

  it('last step: 8/9 solid, the last part still semi-transparent until Next', () => {
    render(<ProgressBar current={9} total={9} />);
    expect(widths()).toEqual({ done: `${(8 / 9) * 100}%`, current: '100%' });
  });

  it('exposes progress to assistive tech and shows the counter', () => {
    render(<ProgressBar current={3} total={9} />);
    const bar = screen.getByRole('progressbar', { name: 'Quiz progress' });
    expect(bar.getAttribute('aria-valuenow')).toBe('3');
    expect(bar.getAttribute('aria-valuemin')).toBe('1');
    expect(bar.getAttribute('aria-valuemax')).toBe('9');
    expect(bar.getAttribute('aria-valuetext')).toBe('Step 3 of 9');
    expect(screen.getByText('3/9')).toBeTruthy();
  });
});
