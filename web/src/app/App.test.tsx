import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useQuiz } from '../features/quiz/store';
import { App } from './App';

function goTo(path: string) {
  window.history.pushState({}, '', path);
}

describe('onboarding flow (fixture content)', () => {
  beforeEach(() => {
    useQuiz.getState().reset();
    localStorage.clear();
    goTo('/');
  });
  afterEach(cleanup);

  it('walks the quiz with radio/checkbox groups and moves focus to each question', async () => {
    render(<App />);

    const q1 = await screen.findByRole('heading', { name: "Who's enrolling at the academy?" });
    const next = () => screen.getByRole('button', { name: /next|see my plan/i });
    expect((next() as HTMLButtonElement).disabled).toBe(true);

    fireEvent.click(screen.getByRole('radio', { name: /capuchin/i }));
    expect((next() as HTMLButtonElement).disabled).toBe(false);
    fireEvent.click(next());

    const q2 = await screen.findByRole('heading', { name: 'How old is your monkey?' });
    expect(document.activeElement).toBe(q2);
    expect(q1.isConnected).toBe(false);
    fireEvent.click(screen.getByRole('radio', { name: /adult/i }));
    fireEvent.click(next());

    await screen.findByRole('heading', { name: 'What causes chaos at home?' });
    fireEvent.click(screen.getByRole('checkbox', { name: /fruit bowl/i }));
    fireEvent.click(screen.getByRole('checkbox', { name: /nibbles/i }));
    fireEvent.click(next());

    await screen.findByRole('heading', { name: 'What should we work on first?' });
    fireEvent.click(screen.getByRole('button', { name: /back/i }));
    await screen.findByRole('heading', { name: 'What causes chaos at home?' });
    expect((screen.getByRole('checkbox', { name: /nibbles/i }) as HTMLInputElement).checked).toBe(true);

    expect(useQuiz.getState().answers).toEqual({
      '1': ['capuchin'],
      '2': ['adult'],
      '3': ['steals-food', 'nibbles'],
    });
  });

  it('paywall preselects the highlighted plan, summarises answers and reports missing checkout config', async () => {
    vi.stubEnv('VITE_CHECKOUT_URL', '');
    useQuiz.setState({
      answers: { '1': ['capuchin'], '2': ['adult'], '3': ['nibbles'], '4': ['recall', 'tricks', 'tidy-up'] },
    });
    goTo('/paywall');
    render(<App />);

    await screen.findByRole('heading', { name: "Your monkey's training plan is ready" });
    expect((screen.getByRole('radio', { name: /yearly/i }) as HTMLInputElement).checked).toBe(true);
    expect(screen.getByText('Plan for a capuchin, 3 goals')).toBeTruthy();

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Start my plan' }));
    });
    expect((await screen.findByRole('alert')).textContent).toContain('Checkout not configured');
  });

  it('paywall redirects to the quiz when answers are incomplete', async () => {
    goTo('/paywall');
    render(<App />);
    await screen.findByRole('heading', { name: "Who's enrolling at the academy?" });
    expect(window.location.pathname).toBe('/');
  });

  it('success screen resets the store', async () => {
    useQuiz.setState({ step: 3, answers: { '1': ['marmoset'] }, selectedPlanId: 'x' });
    goTo('/success');
    render(<App />);
    await screen.findByRole('heading', { name: 'Welcome to Monkey Academy!' });
    await waitFor(() => expect(useQuiz.getState()).toMatchObject({ step: 0, answers: {}, selectedPlanId: null }));
  });
});
