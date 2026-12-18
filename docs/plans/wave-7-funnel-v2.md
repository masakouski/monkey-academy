# Plan W7 — Funnel v2: more steps, info screen, email step, progress bar, loading animation

**Status:** built and verified locally 2026-12-18. Not committed, not deployed (`pulumi up` + E2E pending user approval).

**User decisions (2026-12-18):**
- New steps: **Sex, Name (new `text` kind), Temperament, Daily time**. Final order and slugs: see `docs/contracts.md` (10 species · 20 sex · 30 name · 40 age · 50 temperament · 60 problems · 65 info · 70 goals · 80 dailyTime · 90 email). Titles may use `{name}`.
- Email step right before loading. "+15%" info screen with an "Illustrative data" footnote, after Problems.
- Loading animation and info chart: SVG + CSS made in code.
- No domain, no email sending: section D stays research for a later wave.
- Answers are keyed by question slug everywhere (no more order-based keys).
- Existing local Strapi content must survive (it holds the real Stripe price IDs): the CMS track adds an idempotent upgrade step instead of requiring a DB reset.
**Owner:** orchestrator writes the contract and fixture first, then three parallel tracks (A cms, B web, C functions). Email *sending* is research only in this wave (section D).

## Why
- The funnel is short (4 questions) and feels thin next to real quiz funnels, which run 10–20 screens with a mix of questions and "value" screens.
- The progress bar uses a gradient and fills the current step as if it were done.
- Paid users can't be matched to app users: the only identity is the email typed on Stripe's page.
- The loading screen shows a placeholder (a floating emoji, because `monkey.lottie` was never added).

## Proposed step order

Steps marked ★ are new. "Progress" = counted in the progress bar.

| # | Step | Type | Progress | Notes |
|---|---|---|---|---|
| 1 | Species (capuchin / marmoset / chimpanzee) | single | yes | existing |
| 2 | ★ Sex (male / female) | single | yes | user request |
| 3 | Age | single | yes | existing |
| 4 | ★ Temperament (calm / playful / stubborn / shy) | single | yes | candidate, see "Step candidates" |
| 5 | Problems | multi | yes | existing |
| — | ★ Info screen: "Monkeys on a plan are 15% happier" + animated chart | info | **no** (bar hidden) | only a Next button |
| 6 | Goals | multi | yes | existing |
| 7 | ★ Daily time (5 / 10 / 15 / 20+ min) | single | yes | candidate |
| 8 | ★ Email: "Where should we send your plan?" | email | yes | required to continue |
| — | Loading ("building your plan"), new swinging-monkey animation | — | no | |
| — | Paywall → Stripe Checkout → `/success` | — | no | |

Email goes **after the last question, right before loading**. That's the usual spot in quiz funnels: the user has invested the most and expects a result. In the middle it would cut completion of the remaining questions. Moving it is one number in Strapi (see `order` below), so it's cheap to change later.

### Step candidates (the user picks)
| Step | Kind | Options | What it feeds |
|---|---|---|---|
| Sex | single | Male, Female | Paywall summary ("plan for a female capuchin"), Jira |
| Monkey's name | **text** (new kind) | free text, 1–20 chars | Personalised copy: "Banana's plan is ready". Strongest personalisation, but adds a text-input step kind |
| Temperament | single | Calm, Playful, Stubborn, Shy | Plan tone; good for the info screen |
| Daily time | single | 5, 10, 15, 20+ min | Plan length; a classic "commitment" question |
| Favourite treats | multi | Bananas, Nuts, Insects, Fruit, Yoghurt (with emoji) | Rewards in the plan; fun, quick |
| Living space | single | Apartment, House with a garden, Outdoor enclosure | Exercises that fit the space |
| Owner experience | single | First monkey, Trained one before, Professional | Plan difficulty |

Recommended set: **Sex + Temperament + Daily time** (all single-choice, no new UI). Add **Name** if we want the strongest personalisation; it costs one new step kind.

## 1. Contract changes (orchestrator, first; `docs/contracts.md`, then `web/src/shared/api/types.ts` + fixture)

**Problem found:** answers are keyed by question `order` (`"1".."4"`), and `checkout` (`buildMetadata`), the paywall summary (`SPECIES_ORDER`, `GOALS_ORDER`) and the contract all hard-code that mapping. Inserting "sex" at position 2 would silently write the sex into Stripe's `age` metadata.

**Fix: a stable `slug` per question, and one ordered `steps` list.**

```ts
type QuestionStep = {
  type: 'question';
  documentId: string;
  slug: string;              // stable key: species, sex, age, temperament, problems, goals, dailyTime
  title: string;
  order: number;
  kind: 'single' | 'multi';
  options: QuizOption[];
};

type InfoStep = {
  type: 'info';
  documentId: string;
  order: number;
  title: string;             // "Monkeys on a plan are happier"
  statValue: string;         // "+15%"
  statLabel: string;         // "happier after 8 weeks"
  body: string;
  seriesLabels: { baseline: string; withPlan: string };  // "Without a plan" / "With Monkey Academy"
  footnote: string;          // "Illustrative data" — the app is fictional, the number must say so
};

type EmailStep = {
  type: 'email';
  order: number;
  title: string;             // "Where should we send your plan?"
  subtitle: string;
  placeholder: string;
  marketingConsentLabel: string;   // optional checkbox, unchecked by default
  privacyNote: string;
};

type Step = QuestionStep | InfoStep | EmailStep;

type OnboardingResponse = {
  steps: Step[];             // sorted by order asc; replaces `questions`
  plans: Plan[];
  copy: OnboardingCopy;
};
```

- `order` is one shared number space across all step types. Seed uses gaps (10, 20, 30…), so an editor can put a screen between two others (25) without renumbering.
- Answers become `Record<slug, string[]>`.
- `CheckoutRequest` becomes:
  ```ts
  type CheckoutRequest = {
    priceId: string;
    answers: Record<string, string[]>;   // key = question slug
    email: string;                       // required, validated client- and server-side, ≤ 254 chars
    funnelUserId: string;                // UUID v4, generated in the browser, persisted
    marketingConsent: boolean;
  };
  ```
- Stripe session: `customer_email = email` (prefilled on Stripe's page, so the user doesn't type it twice), `client_reference_id = funnelUserId`. Metadata keys by slug: `monkey` (species), `sex`, `age`, `temperament`, `problems`, `goals`, `dailyTime`, `consent`. **No email in metadata** (it's already on the customer; metadata is copied around more freely).
- Jira: summary stays `New subscriber: <monkey>, goals: <goals>`. Description gets sex / age / temperament / daily time and the Stripe customer ID (so support can open the customer). **No email in Jira** (PII; support can see it in Stripe).

## 2. Track A — CMS (`cms/`)

- `question`: add `slug` (string, required, unique, regex `^[a-z][a-zA-Z0-9]{0,31}$`). The price-guard middleware pattern can also enforce the slug format on create/update.
- New collection `info-screen` (Draft & Publish): `title`, `order`, `statValue`, `statLabel`, `body`, `baselineLabel`, `withPlanLabel`, `footnote`. Public role: `find`.
- Email step: new fields on the `onboarding-copy` single type: `emailStepOrder` (integer), `emailTitle`, `emailSubtitle`, `emailPlaceholder`, `emailMarketingConsentLabel`, `emailPrivacyNote`. One email step per funnel, so a single type fits; no new collection.
- `GET /api/onboarding`: fetch published questions + info screens + copy, map them to `Step`, merge and sort by `order`. Response shape per the contract.
- Seed: add slugs, renumber to 10/20/30…, add the chosen new questions, one info screen, the email fields. The seed only runs on empty tables, so the local DB needs either a manual update in the admin or a reset (`.tmp/data.db`); the plan's README note says which.
- Then the user runs Strapi locally → `npm run content:pull` (in `web/`) → new snapshot for the Vercel demo.

## 3. Track B — Web (`web/`)

### 3.1 Progress bar
- One colour: `--color-fur` (#8a5a3b, the brown accent). New tokens: `--color-progress-done: var(--color-fur)`, `--color-progress-current: rgb(138 90 59 / 25%)`. The gradient goes away.
- Logic: the track is split into N equal parts (N = counted steps). Completed steps are solid. **The current step's part is semi-transparent** and turns solid only after the user presses Next. On step 1 of 8: 0/8 solid, 1/8 semi-transparent.
- Rendered as two layers in one track (done width, then current width on top), with a `width` transition; `prefers-reduced-motion` = no transition (already handled by the duration tokens).
- Info steps: the bar is hidden, the Back button stays. The counter `3/8` counts only counted steps.
- a11y unchanged: `role="progressbar"`, `aria-valuenow = current step`, `aria-valuetext = "Step 3 of 8"`.

### 3.2 Step engine
- `QuizPage` walks `steps` and renders by `type`: `QuestionStep` (existing), `InfoStep` (new), `EmailStep` (new). The store's `step` index points into `steps`.
- Next is enabled when: question → at least one option; info → always; email → valid email.
- Focus still moves to the step's heading on every step change.
- Store `persist` version 1 → 2 with `migrate`: old order keys `1,2,3,4` → `species, age, problems, goals`; `step` resets to 0. New persisted fields: `email`, `marketingConsent`, `funnelUserId` (`crypto.randomUUID()` on first load).
- Email is personal data in `localStorage`: cleared on `/success` (with the rest of the quiz state), never logged, never put in the URL.

### 3.3 Info screen (`features/quiz/InfoStep.tsx` + `MoodChart.tsx`)
- Layout: big `statValue` ("+15%"), `statLabel`, the chart, `body`, small `footnote`, Next button.
- Chart: **SVG, drawn in code**, not Lottie. Two lines over 8 weeks: grey "without a plan" wobbles around the middle; brown "with Monkey Academy" climbs. A small monkey face at each line's end (neutral / happy). Lines draw in with `stroke-dashoffset` (~1.2 s), labels fade in after.
- Why SVG over Lottie: labels and numbers come from Strapi (Lottie bakes text into the file), it stays sharp at any size, it's ~2 KB, and reduced motion just shows the final frame. Lottie remains an option if a designer makes a matching file.
- a11y: `<figure>` with `role="img"` and an `aria-label` that states the comparison in words; `<figcaption>` holds the footnote.
- The curve shape is fixed in code (illustrative); only texts and the stat come from Strapi.

### 3.4 Email step (`features/quiz/EmailStep.tsx`)
- `<input type="email" autocomplete="email" inputmode="email">` with a visible label. Validation: trimmed, ≤ 254 chars, `x@y.z` shape; the error shows after blur or on Next, linked via `aria-describedby`.
- Optional marketing-consent checkbox, unchecked by default (GDPR: consent must be opt-in). The privacy note is text from Strapi.
- Button "Get my plan" → loading screen.

### 3.5 Loading animation: monkey swinging on vines
- New `SwingingMonkey.tsx`: an original SVG scene (3 vines hanging from the top, leaves, a simple monkey shape) animated with CSS. The monkey swings on vine 1 like a pendulum (rotation around the vine's top), lets go at the end of the swing, flies in an arc to vine 2, catches it, swings, and so on; the loop wraps around.
- Drawn and animated in code: no licence questions, no asset to wait for, ~3–4 KB.
- `prefers-reduced-motion`: a still frame of the monkey hanging on a vine.
- It replaces the emoji fallback. The Lottie path (`MonkeyAnimation`, `React.lazy`) stays: if a licensed `.lottie` file of a swinging monkey is added to `web/public/`, it's used, and the SVG becomes the fallback.

### 3.6 Paywall and checkout
- `summary.ts` reads answers by slug: "Plan for a female capuchin, 3 goals".
- `checkout.ts` sends `email`, `funnelUserId`, `marketingConsent`.
- `isQuizComplete` checks every question step plus a valid email; otherwise the paywall sends the user back to the first unfinished step.

### 3.7 Tests (Vitest)
- ProgressBar: done/current widths on first, middle and last step; hidden on info steps.
- Store migration v1 → v2 (old order keys → slugs).
- Step engine: Next enabled rules per step type; info steps are skipped in the counter.
- Email validation; consent defaults to false.
- Summary by slug; flow integration test through all step types.
- Fixture `src/content/onboarding.json` updated to the new contract (the orchestrator writes it with the contract, before the tracks start).

## 4. Track C — Functions (`functions/`)

- `request.ts`: answer keys must match the slug regex (no longer "1".."4"); `email` required (≤ 254, shape check); `funnelUserId` must be a UUID; `marketingConsent` boolean.
- `buildMetadata` maps by slug; unknown slugs ignored; 500-char limit kept.
- Session: `customer_email`, `client_reference_id`.
- Logs: never the email (add a test that the logger never receives it).
- Webhook: Jira description gets the new fields + Stripe customer ID; still no email. Summary unchanged.
- Infra: no new resources in this wave. Deploy = `pulumi up` by the user after review.

## 5. D — Sending email: options (research, no code in this wave)

| Option | What it can send | Effort / cost | Catch |
|---|---|---|---|
| **Stripe built-in emails** | Receipts, failed-payment and renewal emails, turned on in Dashboard → Settings | Zero code, free | Payment emails only, not "your plan". Test mode doesn't send them automatically |
| **Amazon SES from a Lambda** | Anything: "your plan" after the email step, a welcome email from the webhook after payment | ~$0.10 per 1,000 emails; fits our AWS + Pulumi setup | Needs our own domain (DKIM/SPF), and a request to leave the SES sandbox (until then it only sends to verified addresses) |
| **Transactional API (Resend, Postmark, SendGrid)** | Same as SES, with templates and a nicer dashboard | Free tiers; one HTTPS call from a Lambda, API key in SSM | Also needs a domain; one more vendor |
| **CRM / marketing (Braze, Customer.io, Mailchimp)** | Drip chains: "you left before paying", reminders, win-back | Paid, SDK + events | Overkill for a demo; this is what large funnels use (simple.life uses Braze) |
| **Abandoned checkout** | A "come back and finish" email with a recovery link | Stripe gives the link in `checkout.session.expired` when `after_expiration.recovery` is on | We send the email ourselves (SES / Resend) |

**The blocker for all of them is a domain.** We only have a `*.vercel.app` subdomain, and real sending needs a domain we control (DKIM). Suggestion: decide on a domain first. Then the cheapest real step is SES + a "welcome, here's how to get the app" email from the existing webhook after payment.

### How the funnel user is matched with the app user (the B2 idea, staged)
1. **This wave:** the email is collected in the funnel → Stripe customer (`customer_email`) + `client_reference_id = funnelUserId`. After payment Stripe holds email ↔ customer ↔ subscription.
2. **Next wave:** the webhook upserts a `users` record (DynamoDB: `email`, `funnelUserId`, `stripeCustomerId`, `subscriptionId`, `status`, quiz answers). `customer.subscription.updated/deleted` keep `status` current.
3. **The app (out of scope, no app exists):** sign-in by a one-time code or magic link to the same email → the backend finds the `users` record → active subscription = access; the quiz answers personalise the plan. No password is ever created in the funnel.

## Order of work
1. Orchestrator: contract + types + fixture + this plan's decisions locked (≈ 1 short session).
2. Tracks A, B, C in parallel; each owns its folder. B builds against the fixture, so it doesn't wait for A.
3. Orchestrator review: re-run all tests/builds, check live Strapi response == fixture shape, run the funnel in a browser at 375px (progress bar, info chart, email errors, animation, reduced motion).
4. User: update local Strapi content (or reset + seed), `npm run content:pull`, commit snapshot; `pulumi up`; E2E with card 4242 → check the Stripe customer has the email and `client_reference_id`, the Jira issue has the new fields and no email.

## Done when
- All package checks green locally and in CI.
- The funnel runs 8 counted steps + 1 info screen; progress bar behaves as in 3.1.
- Checkout session has `customer_email` and `client_reference_id`; metadata keys by slug; no email in logs, metadata or Jira.
- Loading screen shows the swinging monkey; reduced motion shows still frames.
- `docs/contracts.md`, README (flow, decisions), `docs/ai-log.md`, `overview.md` updated.

## Open questions for the user
1. Which extra steps: the recommended Sex + Temperament + Daily time, or another set? Add the Name step (new text kind)?
2. Email right before loading (recommended) or in the middle?
3. Info screen: is "+15% happier" with an "Illustrative data" footnote OK? Place it after Problems?
4. Loading animation: SVG/CSS made in code (recommended), or will you find a licensed Lottie on LottieFiles?
5. Domain for email sending: buy one now (then SES in the next wave), or keep sending out of scope?
