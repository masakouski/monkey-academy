import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { LOADING_DURATION_MS } from '../features/loading/LoadingPage';
import { useQuiz } from '../features/quiz/store';
import { loadOnboarding } from '../shared/api/onboarding';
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
    fireEvent.change(nameInput, { target: { value: 'banana' } });
    expect(nameInput.value).toBe('Banana'); // first letter capitalised while typing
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

    // empathy info screen (pictogram): no progress bar, Back still there, Next always enabled
    await expectStep("You're not alone", null);
    expect(screen.getByText('7 in 10')).toBeTruthy();
    expect(screen.getByRole('img').getAttribute('aria-label')).toBe(
      '7 of 10 monkey owners deal with the same chaos. Illustrative data. Monkey Academy is a demo app.',
    );
    expect(screen.getAllByTestId('pictogram-head').filter((h) => h.hasAttribute('data-filled'))).toHaveLength(7);
    expect(screen.getByRole('button', { name: /back/i })).toBeTruthy();
    expect(next().disabled).toBe(false);
    fireEvent.click(next());

    // 7. goals — Back goes to the info screen and keeps answers
    await expectStep('What should we work on first?', 7);
    fireEvent.click(screen.getByRole('button', { name: /back/i }));
    await expectStep("You're not alone", null);
    fireEvent.click(next());
    await expectStep('What should we work on first?', 7);
    fireEvent.click(screen.getByRole('checkbox', { name: /come when called/i }));
    fireEvent.click(next());

    // 8. daily time
    await expectStep('How much time can you train each day?', 8);
    fireEvent.click(screen.getByRole('radio', { name: /10 minutes/i }));
    fireEvent.click(next());

    // "+15%" mood chart after daily time
    await expectStep('Monkeys on a plan are happier', null);
    expect(screen.getByText('+15%')).toBeTruthy();
    expect(screen.getByRole('img').getAttribute('aria-label')).toMatch(/With Monkey Academy.*Without a plan/);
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
    useQuiz.setState({ answers: COMPLETE_ANSWERS, step: 10 });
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
    // three plans in billing order; the highlighted one is preselected and badged
    const radios = screen.getAllByRole('radio') as HTMLInputElement[];
    expect(radios.map((r) => r.value)).toEqual([
      'fixture-plan-monthly',
      'fixture-plan-quarterly',
      'fixture-plan-yearly',
    ]);
    const quarterly = radios[1];
    expect(quarterly.checked).toBe(true);
    expect(quarterly.closest('label')?.textContent).toContain('Most popular');
    expect(quarterly.closest('label')?.textContent).toContain('$8.33 / month');
    expect(screen.queryByText(/gift applied/)).toBeNull();
    expect(screen.getByText("Banana's plan: a female capuchin, 3 goals")).toBeTruthy();

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Start my plan' }));
    });
    expect((await screen.findByRole('alert')).textContent).toMatch(/not available/i);

    const [url, init] = fetchFn.mock.calls[0] as [string, RequestInit];
    expect(url).toBe('https://checkout.test/');
    expect(JSON.parse(init.body as string)).toEqual({
      priceId: 'price_fixture_quarterly',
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
    expect(useQuiz.getState().step).toBe(10);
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

  it('quiz header: 3 columns [Back][bar][counter], equal fixed side widths, Back reserved on step 1', async () => {
    render(<App />);
    await screen.findByRole('heading', { name: "Who's enrolling at the academy?" });
    const cells = () => [...screen.getByTestId('quiz-header').children] as HTMLElement[];

    // step 1: Back is in the DOM (keeps its column) but invisible and out of the tab order
    expect(cells()).toHaveLength(3);
    const hiddenBack = cells()[0].querySelector('button')!;
    expect(hiddenBack.getAttribute('aria-hidden')).toBe('true');
    expect(hiddenBack.tabIndex).toBe(-1);
    expect(cells()[1].querySelector('[role="progressbar"]')).toBeTruthy();
    expect(cells()[1].textContent).toBe(''); // counter is not inside the bar column
    expect(cells()[2].textContent).toBe('1/9');

    // step 5: Back visible, bar centred, counter on the right
    act(() => useQuiz.setState({ answers: COMPLETE_ANSWERS, step: 4 }));
    await expectStep('How would you describe Banana?', 5);
    expect(cells()[0].querySelector('button')?.getAttribute('aria-hidden')).toBeNull();
    expect(cells()[2].textContent).toBe('5/9');

    // info step: bar and counter columns stay (empty), so Back doesn't move
    act(() => useQuiz.setState({ step: 6 }));
    await expectStep("You're not alone", null);
    expect(cells()).toHaveLength(3);
    expect(cells()[1].childElementCount).toBe(0);
    expect(cells()[2].childElementCount).toBe(0);
    // Equal side widths are CSS (jsdom has no layout): measured in the 375px browser check instead.
  });

  it('/success → "Download the app" → /app (demo end) → Start over resets and goes to /', async () => {
    goTo('/success');
    render(<App />);
    await screen.findByRole('heading', { name: 'Welcome to Monkey Academy!' });
    fireEvent.click(screen.getByRole('button', { name: 'Download the app' }));

    const title = await screen.findByRole('heading', { name: 'Thanks for trying the demo!' });
    expect(window.location.pathname).toBe('/app');
    await waitFor(() => expect(document.activeElement).toBe(title));
    expect(screen.getByText(/demo of a possible onboarding funnel/)).toBeTruthy();
    expect(screen.getByText(/one-time code/).tagName).toBe('P'); // second line → its own paragraph
    for (const name of [/App Store.*demo/i, /Google Play.*demo/i]) {
      expect((screen.getByRole('button', { name }) as HTMLButtonElement).disabled).toBe(true);
    }

    // a quiz in progress (e.g. started in another tab) is cleared by Start over
    act(() => useQuiz.setState({ step: 4, answers: COMPLETE_ANSWERS, giftTier: 15 }));
    fireEvent.click(screen.getByRole('button', { name: 'Start over' }));
    await screen.findByRole('heading', { name: "Who's enrolling at the academy?" });
    expect(window.location.pathname).toBe('/');
    expect(useQuiz.getState()).toMatchObject({ step: 0, answers: {}, giftTier: null });
  });

  it('/gift redirects to the first unfinished step when the quiz is incomplete', async () => {
    useQuiz.setState({ answers: COMPLETE_ANSWERS, email: '' });
    goTo('/gift');
    render(<App />);
    await screen.findByRole('heading', { name: "Where should we send Banana's plan?" });
    expect(window.location.pathname).toBe('/');
    expect(useQuiz.getState().giftTier).toBeNull();
  });

  it('/loading → /gift (open with the keyboard-capable button) → /paywall with the discount → checkout', async () => {
    vi.stubEnv('VITE_CHECKOUT_URL', 'https://checkout.test/');
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response(JSON.stringify({ error: 'internal' }), { status: 500 })),
    );
    useQuiz.setState({ answers: COMPLETE_ANSWERS, email: 'kim@example.com' });
    await loadOnboarding(); // content cached, so the pages render synchronously under fake timers
    goTo('/loading');
    vi.useFakeTimers();
    try {
      render(<App />);
      screen.getByRole('heading', { name: 'Building a plan for your monkey…' });
      act(() => vi.advanceTimersByTime(LOADING_DURATION_MS));
    } finally {
      vi.useRealTimers();
    }

    const giftTitle = await screen.findByRole('heading', { name: 'A little gift before your plan' });
    expect(window.location.pathname).toBe('/gift');
    await waitFor(() => expect(document.activeElement).toBe(giftTitle));
    const live = document.querySelector('[aria-live="polite"]')!;
    expect(live.textContent).toBe('');

    // three native <button>s (Enter/Space activate them in every browser); every box holds 15%
    expect(screen.getByText('Pick a box')).toBeTruthy();
    const boxes = screen.getAllByRole('button', { name: /^Gift box \d of 3$/ });
    expect(boxes).toHaveLength(3);
    const box = boxes[0];
    box.focus();
    fireEvent.click(box); // detail 0, as from the keyboard

    expect(screen.queryAllByRole('button', { name: /^Gift box/ })).toHaveLength(0);
    const picked = document.querySelector('[data-picked]')!;
    expect(picked.querySelector('[data-testid="gift-box"]')!.getAttribute('data-state')).toBe('opening');
    expect(picked.querySelector('[data-testid="gift-coupon"]')!.textContent).toBe('\u221215%');

    expect(live.textContent).toContain('You unlocked 15% off your first payment');
    expect(useQuiz.getState().giftTier).toBe(15);
    const cta = screen.getByRole('button', { name: 'Claim my discount' });
    await waitFor(() => expect(document.activeElement).toBe(cta));
    fireEvent.click(cta);

    await screen.findByRole('heading', { name: "Your monkey's training plan is ready" });
    expect(screen.getByText(/−15% gift applied/)).toBeTruthy();
    const quarterly = (screen.getAllByRole('radio') as HTMLInputElement[])[1].closest('label')!;
    expect(quarterly.querySelector('s')?.textContent).toContain('$24.99');
    expect(quarterly.textContent).toContain('$21.24');
    expect(quarterly.textContent).toContain('then $24.99 every 3 months');

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Start my plan' }));
    });
    const [, init] = vi.mocked(fetch).mock.calls[0] as unknown as [string, RequestInit];
    expect(JSON.parse(init.body as string)).toMatchObject({ priceId: 'price_fixture_quarterly', giftTier: 15 });
  });

  it('revisiting /gift shows the opened box with the same tier, never a re-pick', async () => {
    useQuiz.setState({ answers: COMPLETE_ANSWERS, email: 'kim@example.com', giftTier: 20 });
    goTo('/gift');
    render(<App />);
    await screen.findByRole('heading', { name: 'You unlocked 20% off your first payment' });
    expect(screen.queryAllByRole('button', { name: /^Gift box/ })).toHaveLength(0);
    const picked = document.querySelector('[data-picked]')!;
    expect(picked.querySelector('[data-testid="gift-box"]')!.getAttribute('data-state')).toBe('open');
    expect(picked.querySelector('[data-testid="gift-coupon"]')!.textContent).toBe('\u221220%');
    expect(screen.queryByTestId('confetti')).toBeNull();
    expect(useQuiz.getState().giftTier).toBe(20);
  });
});
