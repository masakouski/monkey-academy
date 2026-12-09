# web — Monkey Academy onboarding funnel

Vite + React + TypeScript. Zustand (`persist`), CSS Modules + design tokens, React Router, Lottie via `@lottiefiles/dotlottie-react` (lazy-loaded).

Flow: `/` quiz → `/loading` → `/paywall` → Stripe Checkout → `/success`.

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

Fetches `/api/onboarding`, validates it (`scripts/content-check.mjs`: required fields, real `price_` IDs and not the seed's `price_REPLACE_*`, at most one highlighted plan) and writes `src/content/onboarding.snapshot.json`. Nothing is written if validation fails. Commit the file; Vercel rebuilds on push. Keep `onboarding.json` as is: the tests depend on it.

## Deploy (Vercel)

`vercel.json` sets the Vite build and an SPA rewrite to `index.html`, so `/success?session_id=…` works after the Stripe redirect. Vercel project: Root Directory `web`, env `VITE_CONTENT_SOURCE=snapshot` and `VITE_CHECKOUT_URL=<checkoutUrl>`. Then add the domain in `infra/`: `allowedOrigins` and `webUrl` (see `infra/README.md`).

## Structure

```
src/
  app/            router (App.tsx) + flow integration test
  features/
    quiz/         store.ts (Zustand), QuizPage, QuestionStep
    loading/      LoadingPage, MonkeyAnimation (lazy chunk), MonkeyFallback
    paywall/      PaywallPage, PlanOption, summary.ts (pure helpers)
    success/      SuccessPage (resets the store on mount)
  shared/
    api/          types.ts, onboarding.ts + useOnboarding.ts, checkout.ts
    ui/           Screen, Button, ProgressBar, StatusMessage, usePrefersReducedMotion
  styles/         tokens.css (design tokens), global.css
  content/        onboarding.json (test/dev fixture), onboarding.snapshot.json (pulled from Strapi)
scripts/          pull-content.mjs (content:pull), content-check.mjs (+ test)
```

## Lottie animation — placeholder

The loading screen loads **`public/monkey.lottie`**, which is **not committed yet**. Drop an original
(or properly licensed) `.lottie` file at that path. Until then the player fails to load and the screen
shows a CSS-only swinging-monkey fallback, so the flow still works.

The renderer WASM is bundled from `@lottiefiles/dotlottie-web` (pinned to the version
`dotlottie-react` uses) via `setWasmUrl`, so nothing is fetched from a CDN at runtime.
With `prefers-reduced-motion: reduce` the animation is not autoplayed.
