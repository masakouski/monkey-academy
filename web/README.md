# web — Monkey Academy onboarding funnel

Vite + React + TypeScript. Zustand (`persist`), CSS Modules + design tokens, React Router, Lottie via `@lottiefiles/dotlottie-react` (lazy-loaded).

Flow: `/` funnel steps → `/loading` → `/paywall` → Stripe Checkout → `/success`.

The funnel is one ordered `steps` list from the CMS (`docs/contracts.md`): `question` (single / multi / text), `info` (stat + illustrative chart, not counted in the progress bar) and one `email` step. Answers are keyed by question **slug**; titles may contain `{name}` (the monkey's name, fallback "your monkey"). The store (`features/quiz/store.ts`, persist version 2) also keeps the email, the opt-in marketing consent (default off) and a browser-generated `funnelUserId` (UUID, sent as Stripe's `client_reference_id`). `/success` clears everything except the `funnelUserId`. The email is never logged or put in a URL.

## Run

```bash
cp .env.example .env.local   # optional; defaults to the local fixture
npm install
npm run dev                  # http://localhost:5173
npm run build                # tsc -b && vite build
npm run lint                 # oxlint
npm test                     # vitest run
```

## Env (`VITE_*` is bundled into the client — never put secrets here)

| Var | Meaning |
| --- | --- |
| `VITE_CONTENT_SOURCE` | `fixture` (default) reads `src/content/onboarding.json` (test/dev content); `snapshot` reads `src/content/onboarding.snapshot.json` (published Strapi content, used by the demo); `cms` reads `${VITE_CMS_URL}/api/onboarding` live |
| `VITE_CMS_URL` | Strapi base URL, e.g. `http://localhost:1337` |
| `VITE_CHECKOUT_URL` | `checkout` Lambda Function URL. Empty = the paywall shows "Checkout not configured." |

Shapes follow `../docs/contracts.md`; `src/shared/api/types.ts` mirrors it.

## Content snapshot (what the demo ships)

```sh
npm run content:pull                          # Strapi at http://localhost:1337
CMS_URL=https://cms.example npm run content:pull
```

Fetches `/api/onboarding`, validates it (`scripts/content-check.mjs`: step shapes and slugs, exactly one email step, at least one question, real `price_` IDs and not the seed's `price_REPLACE_*`, at most one highlighted plan) and writes `src/content/onboarding.snapshot.json`. Nothing is written if validation fails. Commit the file; Vercel rebuilds on push. Keep `onboarding.json` as is: the tests depend on it.

## Deploy (Vercel)

`vercel.json` sets the Vite build and an SPA rewrite to `index.html`, so `/success?session_id=…` works after the Stripe redirect. Vercel project: Root Directory `web`, env `VITE_CONTENT_SOURCE=snapshot` and `VITE_CHECKOUT_URL=<checkoutUrl>`. Then add the domain in `infra/`: `allowedOrigins` and `webUrl` (see `infra/README.md`).

## Structure

```
src/
  app/            router (App.tsx) + flow integration test
  features/
    quiz/         store.ts (Zustand), steps.ts + validation.ts (pure rules), QuizPage (step engine),
                  QuestionStep, TextQuestionStep, InfoStep + MoodChart (SVG), EmailStep
    loading/      LoadingPage, SwingingMonkey (SVG + CSS), MonkeyAnimation (lazy Lottie chunk), lottieAsset
    paywall/      PaywallPage, PlanOption, summary.ts (pure helpers)
    success/      SuccessPage (resets the store on mount)
  shared/
    api/          types.ts, onboarding.ts + useOnboarding.ts, checkout.ts
    ui/           Screen, Button, ProgressBar, StatusMessage, usePrefersReducedMotion
  styles/         tokens.css (design tokens), global.css
  content/        onboarding.json (test/dev fixture), onboarding.snapshot.json (pulled from Strapi)
scripts/          pull-content.mjs (content:pull), content-check.mjs (+ test)
```

## Loading animation

The default is **`SwingingMonkey`**: an original SVG scene animated with CSS keyframes only (a monkey swings
from vine to vine and wraps around; one loop = `LOADING_DURATION_MS`, 4 s). With `prefers-reduced-motion: reduce`
it is a still frame.

Optional Lottie: drop an original or licensed file at **`public/monkey.lottie`**. The loading page first checks
that the file exists (a `HEAD` request that ignores the SPA's `index.html` fallback); only then is the
`MonkeyAnimation` chunk (Lottie runtime + WASM) loaded, with the SVG scene shown until the file has loaded and
again if it fails. Without the file the Lottie chunk is never downloaded.

The renderer WASM is bundled from `@lottiefiles/dotlottie-web` (pinned to the version
`dotlottie-react` uses) via `setWasmUrl`, so nothing is fetched from a CDN at runtime.
With `prefers-reduced-motion: reduce` the animation is not autoplayed.
