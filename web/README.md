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
| `VITE_CONTENT_SOURCE` | `fixture` (default) reads `src/content/onboarding.json`; `cms` reads `${VITE_CMS_URL}/api/onboarding` |
| `VITE_CMS_URL` | Strapi base URL, e.g. `http://localhost:1337` |
| `VITE_CHECKOUT_URL` | `checkout` Lambda Function URL. Empty = the paywall shows "Checkout not configured." |

Shapes follow `../docs/contracts.md`; `src/shared/api/types.ts` mirrors it.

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
  content/        onboarding.json (contract-shaped fixture)
```

## Lottie animation — placeholder

The loading screen loads **`public/monkey.lottie`**, which is **not committed yet**. Drop an original
(or properly licensed) `.lottie` file at that path. Until then the player fails to load and the screen
shows a CSS-only swinging-monkey fallback, so the flow still works.

The renderer WASM is bundled from `@lottiefiles/dotlottie-web` (pinned to the version
`dotlottie-react` uses) via `setWasmUrl`, so nothing is fetched from a CDN at runtime.
With `prefers-reduced-motion: reduce` the animation is not autoplayed.
