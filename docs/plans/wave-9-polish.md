# Wave 9 — Polish after the wave-8 demo

**Status:** deployed 2026-12-18. Live checkout: name `banana` → `Banana`, 3 months + 15% → $21.24. Small enough that the orchestrator did it alone, without subagents.

## Requests (user, 2026-12-18)
1. The pet's name always starts with a capital letter.
2. Move the "+15% happier" chart after the "how much time" question.
3. Gift: three boxes; whichever is picked holds 15%. Zoom in on the picked box, a "−15%" coupon comes out of it. Keep the current animation and add to it.

## Decisions
- **Name:** upper-case the first letter only (`mcKenzie` → `McKenzie`, not `Mckenzie`). Done while typing (desktop keyboards don't auto-capitalise) and again in `checkout`, so Stripe metadata and Jira match whatever a client sends.
- **Order:** moodChart info screen 75 → 85 (between `dailyTime` 80 and `email` 90). `upgrade-v3` now moves it from 65 or 75 to 85, still idempotent; seed and fixture use 85.
- **Gift:** `GIFT_TIER = 15`, no random roll. The server still accepts 10/15/20 so tiers persisted by the wave-8 build keep working; the pick index isn't persisted (a revisit shows the middle box opened).
- **Animation (CSS only):** others shrink away (300ms) → the picked box slides to the centre and zooms ×1.8 from its base (500ms) → lid flies off + glow + confetti (from 450ms) → coupon rises out of the box with an overshoot (from 750ms; it is drawn behind the box front, so it really comes out of it) → result text and CTA (1400ms). Final positions are plain styles, so a revisit and reduced motion show the end state; reduced motion fades the lid and coupon only.
- **Copy:** `giftTapLabel` "Tap to open" → "Pick a box" (it's a label now, the boxes are the buttons). `upgrade-v3` replaces only that exact old value.

## Checks
web 140 tests, functions 191, lint, build, cms typecheck; frames at 0/250/600/1000/2400ms reviewed at 375px; real DB upgraded (backup `data.db.backup-before-w9` in the scratchpad), snapshot re-pulled.
