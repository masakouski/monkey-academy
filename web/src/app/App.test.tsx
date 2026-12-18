import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useQuiz } from '../features/quiz/store';
import { App } from './App';

function goTo(path: string) {
  window.history.pushState({}, '', path);
}

const next = () => screen.getByRole('button', { name: /^(next|see my plan|get my plan)$/i }) as HTMLButtonElement;
const progress = () => screen.queryByRole('progressbar', { name: 'Quiz progress' });

async function expectStep(title: string, current: number | null) {
  const heading = await screen.findByRole('heading', { name: title });
  await waitFor(() => expect(document.activeElement).toBe(heading));
  if (current === null) expect(progress()).toBeNull();
  else expect(progress()?.getAttribute('aria-valuenow')).toBe(String(current));
  return heading;
}

const COMPLETE_ANSWERS = {
  species: ['capuchin'],
  sex: ['female'],
  name: ['Banana'],
  age: ['adult'],
  temperament: ['calm'],
  problems: ['nibbles'],
  goals: ['recall', 'tricks', 'tidy-up'],
  dailyTime: ['10'],
};

describe('onboarding flow (fixture content)', () => {
  beforeEach(() => {
    useQuiz.getState().reset();
    localStorage.clear();
    goTo('/');
  });
  afterEach(cleanup);

  it('walks every step type to /loading, interpolating the name and moving focus each time', async () => {
    render(<App />);

    // 1. species (single)
    const q1 = await screen.findByRole('heading', { name: "Who's enrolling at the academy?" });
    expect(progress()?.getAttribute('aria-valuetext')).toBe('Step 1 of 9');
    expect(next().disabled).toBe(true);
    fireEvent.click(screen.getByRole('radio', { name: /capuchin/i }));
    expect(next().disabled).toBe(false);
    fireEvent.click(next());

    // 2. sex (single)
    await expectStep('Is your monkey a boy or a girl?', 2);
    expect(q1.isConnected).toBe(false);
    fireEvent.click(screen.getByRole('radio', { name: /girl/i }));
    fireEvent.click(next());

    // 3. name (text)
    await expectStep("What's your monkey's name?", 3);
    const nameInput = screen.getByRole('textbox', { name: 'Name' }) as HTMLInputElement;
    expect(nameInput.placeholder).toBe('e.g. Banana');
    expect(next().disabled).toBe(true);
    fireEvent.change(nameInput, { target: { value: '   ' } });
    expect(next().disabled).toBe(true);
    fireEvent.blur(nameInput);
    expect(screen.getByRole('alert').textContent).toMatch(/enter a name/i);
    fireEvent.change(nameInput, { target: { value: '  Banana ' } });
    expect(next().disabled).toBe(false);
    fireEvent.click(next());
    expect(useQuiz.getState().answers.name).toEqual(['Banana']);

    // 4–5. titles use the name
    await expectStep('How old is Banana?', 4);
    fireEvent.click(screen.getByRole('radio', { name: /adult/i }));
    fireEvent.click(next());
    await expectStep('How would you describe Banana?', 5);
    fireEvent.click(screen.getByRole('radio', { name: /calm/i }));
    fireEvent.click(next());

    // 6. problems (multi)
    await expectStep('What causes chaos at home?', 6);
    fireEvent.click(screen.getByRole('checkbox', { name: /fruit bowl/i }));
    fireEvent.click(screen.getByRole('checkbox', { name: /nibbles/i }));
    fireEvent.click(next());

    // info screen: no progress bar, Back still there, Next always enabled
    await expectStep('Monkeys on a plan are happier', null);
    expect(screen.getByText('+15%')).toBeTruthy();
    expect(screen.getByRole('img').getAttribute('aria-label')).toMatch(/With Monkey Academy.*Without a plan/);
    expect(screen.getByRole('button', { name: /back/i })).toBeTruthy();
    expect(next().disabled).toBe(false);
    fireEvent.click(next());

    // 7. goals — Back goes to the info screen and keeps answers
    await expectStep('What should we work on first?', 7);
    fireEvent.click(screen.getByRole('button', { name: /back/i }));
    await expectStep('Monkeys on a plan are happier', null);
    fireEvent.click(next());
    await expectStep('What should we work on first?', 7);
    fireEvent.click(screen.getByRole('checkbox', { name: /come when called/i }));
    fireEvent.click(next());

    // 8. daily time
    await expectStep('How much time can you train each day?', 8);
    fireEvent.click(screen.getByRole('radio', { name: /10 minutes/i }));
    fireEvent.click(next());

    // 9. email
    await expectStep("Where should we send Banana's plan?", 9);
    const emailInput = screen.getByRole('textbox', { name: 'Email' }) as HTMLInputElement;
    expect(emailInput.type).toBe('email');
    expect(emailInput.autocomplete).toBe('email');
    expect(emailInput.inputMode).toBe('email');
    const consent = screen.getByRole('checkbox', { name: /training tips/i }) as HTMLInputElement;
    expect(consent.checked).toBe(false);
    expect(next().textContent).toBe('Get my plan');
    expect(next().disabled).toBe(true);

    fireEvent.change(emailInput, { target: { value: 'kim@example' } });
    expect(screen.queryByRole('alert')).toBeNull(); // no error while typing
    fireEvent.blur(emailInput);
    const error = screen.getByRole('alert');
    expect(error.textContent).toMatch(/valid email/i);
    expect(emailInput.getAttribute('aria-describedby')).toContain(error.id);
    expect(emailInput.getAttribute('aria-invalid')).toBe('true');

    fireEvent.change(emailInput, { target: { value: ' kim@example.com ' } });
    expect(screen.queryByRole('alert')).toBeNull();
    expect(next().disabled).toBe(false);
    fireEvent.click(next());

    await screen.findByRole('heading', { name: 'Building a plan for your monkey…' });
    expect(window.location.pathname).toBe('/loading');
    expect(screen.getByTestId('swinging-monkey')).toBeTruthy();
    expect(window.location.href).not.toContain('kim');

    expect(useQuiz.getState()).toMatchObject({
      answers: {
        species: ['capuchin'],
        sex: ['female'],
        name: ['Banana'],
        age: ['adult'],
        temperament: ['calm'],
        problems: ['steals-food', 'nibbles'],
        goals: ['recall'],
        dailyTime: ['10'],
      },
      email: 'kim@example.com',
      marketingConsent: false,
    });
  });

  it('email step: Enter with an invalid email shows the error; the consent box opts in', async () => {
    useQuiz.setState({ answers: COMPLETE_ANSWERS, step: 9 });
    render(<App />);
    await screen.findByRole('heading', { name: "Where should we send Banana's plan?" });
    const emailInput = screen.getByRole('textbox', { name: 'Email' });

    fireEvent.change(emailInput, { target: { value: 'nope' } });
    fireEvent.submit(emailInput.closest('form')!);
    expect(screen.getByRole('alert').textContent).toMatch(/valid email/i);
    expect(document.activeElement).toBe(emailInput);
    expect(window.location.pathname).toBe('/');

    fireEvent.click(screen.getByRole('checkbox', { name: /training tips/i }));
    expect(useQuiz.getState().marketingConsent).toBe(true);

    fireEvent.change(emailInput, { target: { value: 'kim@example.com' } });
    fireEvent.submit(emailInput.closest('form')!);
    await screen.findByRole('heading', { name: 'Building a plan for your monkey…' });
  });

  it('paywall summarises by slug and sends email, funnelUserId and consent to checkout', async () => {
    vi.stubEnv('VITE_CHECKOUT_URL', 'https://checkout.test/');
    const fetchFn = vi
      .fn()
      .mockResolvedValue(new Response(JSON.stringify({ error: 'invalid_price' }), { status: 400 }));
    vi.stubGlobal('fetch', fetchFn);
    useQuiz.setState({ answers: COMPLETE_ANSWERS, email: 'kim@example.com', marketingConsent: true });
    goTo('/paywall');
    render(<App />);

    await screen.findByRole('heading', { name: "Your monkey's training plan is ready" });
    expect((screen.getByRole('radio', { name: /yearly/i }) as HTMLInputElement).checked).toBe(true);
    expect(screen.getByText("Banana's plan: a female capuchin, 3 goals")).toBeTruthy();

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Start my plan' }));
    });
    expect((await screen.findByRole('alert')).textContent).toMatch(/not available/i);

    const [url, init] = fetchFn.mock.calls[0] as [string, RequestInit];
    expect(url).toBe('https://checkout.test/');
    expect(JSON.parse(init.body as string)).toEqual({
      priceId: 'price_fixture_yearly',
      answers: COMPLETE_ANSWERS,
      email: 'kim@example.com',
      funnelUserId: useQuiz.getState().funnelUserId,
      marketingConsent: true,
    });
  });

  it('paywall reports missing checkout config', async () => {
    vi.stubEnv('VITE_CHECKOUT_URL', '');
    useQuiz.setState({ answers: COMPLETE_ANSWERS, email: 'kim@example.com' });
    goTo('/paywall');
    render(<App />);
    await screen.findByRole('heading', { name: "Your monkey's training plan is ready" });
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Start my plan' }));
    });
    expect((await screen.findByRole('alert')).textContent).toContain('Checkout not configured');
  });

  it('paywall sends the user back to the first unfinished step', async () => {
    useQuiz.setState({ answers: COMPLETE_ANSWERS, email: '' });
    goTo('/paywall');
    render(<App />);
    await screen.findByRole('heading', { name: "Where should we send Banana's plan?" });
    expect(window.location.pathname).toBe('/');
    expect(useQuiz.getState().step).toBe(9);
  });

  it('paywall with nothing answered starts at the first step', async () => {
    useQuiz.setState({ step: 5 });
    goTo('/paywall');
    render(<App />);
    await screen.findByRole('heading', { name: "Who's enrolling at the academy?" });
    expect(window.location.pathname).toBe('/');
    expect(useQuiz.getState().step).toBe(0);
  });

  it('success screen clears all quiz state, including the email', async () => {
    useQuiz.setState({
      step: 3,
      answers: { species: ['marmoset'] },
      email: 'kim@example.com',
      marketingConsent: true,
      selectedPlanId: 'x',
    });
    goTo('/success');
    render(<App />);
    await screen.findByRole('heading', { name: 'Welcome to Monkey Academy!' });
    await waitFor(() =>
      expect(useQuiz.getState()).toMatchObject({
        step: 0,
        answers: {},
        email: '',
        marketingConsent: false,
        selectedPlanId: null,
      }),
    );
    expect(localStorage.getItem('monkey-academy-quiz')).not.toContain('kim@example.com');
  });
});
