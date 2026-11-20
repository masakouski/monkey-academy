# Plan W1-B — Frontend quiz & paywall (`web/`)

**Spec:** `monkey-academy.md` Step 2. **Contract:** `docs/contracts.md`. Read `CLAUDE.md` first.
**Scope:** only files inside `web/`. Do not touch other folders, do not git commit. Strapi is being built in parallel — work against a fixture.

## Tasks
1. Scaffold: `npm create vite@latest web -- --template react-ts`, install. Add `zustand`, `@lottiefiles/dotlottie-react`, `react-router-dom`, dev: `vitest`, `@testing-library/react`, `jsdom`.
2. Structure: `src/features/quiz`, `src/features/paywall`, `src/features/success`, `src/features/loading`, `src/shared/api`, `src/shared/ui`, `src/styles/tokens.css` (colors, spacing, radii, font sizes as CSS vars). CSS Modules (`*.module.css`) everywhere, no CSS frameworks.
3. Data: `shared/api/types.ts` = contract types verbatim. `shared/api/onboarding.ts` loads from `${VITE_CMS_URL}/api/onboarding` when `VITE_CONTENT_SOURCE=cms`, otherwise from `src/content/onboarding.json` (fixture you create, contract-shaped, same seed content idea: species/age/problems/goals, 2 plans). Plain `fetch` + a small `useOnboarding` hook with loading/error states (no TanStack Query).
4. Zustand store `features/quiz/store.ts`: `step`, `answers: Record<string,string[]>`, `selectedPlanId`; actions `answer`, `next`, `back`, `reset`, `selectPlan`; `persist` middleware; components subscribe via selectors only.
5. Routes: `/` quiz, `/loading`, `/paywall`, `/success`.
6. Quiz screens generated from data: progress bar, Back button; `single` = radio group, `multi` = checkbox group (native inputs, proper labels/fieldset/legend); Next disabled until answered; on step change move focus to the question heading.
7. Loading screen: "Building a plan for your monkey…" using `DotLottieReact`, lazy-loaded via `React.lazy`; animation file path `public/monkey.lottie` (add a placeholder note in README if no file — do NOT download random assets); respect `prefers-reduced-motion` (no autoplay); auto-advance to paywall after ~3s.
8. Paywall: plans from data, `highlighted` plan visually emphasised and preselected, answers summary under CTA ("Plan for a capuchin, 3 goals"), CTA button calls a stub `startCheckout(priceId, answers)` in `shared/api/checkout.ts` that POSTs to `VITE_CHECKOUT_URL` per contract, disables button while pending, shows readable error. If `VITE_CHECKOUT_URL` is unset, show an error "Checkout not configured".
9. Success screen: thank-you text, calls `reset()` on mount.
10. Mobile-first, 375px baseline, centered max-width column on desktop. Original, playful but clean look.
11. `web/.env.example`: `VITE_CMS_URL=http://localhost:1337`, `VITE_CHECKOUT_URL=`, `VITE_CONTENT_SOURCE=fixture`.
12. Vitest: store tests (`next`/`back`/`reset`/`answer`) in `features/quiz/store.test.ts`.

## Done when
- `npm run build`, `npm run lint`, `npx vitest run` all pass.
- `npm run dev` serves and the full flow works with the fixture (verify at least by build + tests; describe manual check if you can't run a browser).

## Report back
Files created, commands + output, deviations, open questions (design choices you made).
