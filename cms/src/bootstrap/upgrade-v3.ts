import type { Core } from '@strapi/strapi';

import { EMPATHY_SCREEN, GIFT_AND_DEMO_COPY, QUARTER_PLAN } from './seed';

/**
 * Wave 8 content upgrade for a DB at the funnel v2 state (2 plans month/year, "+15%" info screen at order 65).
 * Runs on every start with SEED=true, after upgrade-v2; idempotent: a second run changes nothing.
 *
 * - info screens: set `visual` where missing (moodChart), move the moodChart screen from 65 (v2) or 75 (first wave-8 build) to 85,
 *   after the daily-time question (only if still at one of those orders),
 *   add the empathy (pictogram) screen if no pictogram screen exists;
 * - plans: fill empty `priceAmount`/`currency` from `priceLabel`; create the 3-month plan (stripePriceId from
 *   env UPGRADE_QUARTER_PRICE_ID, skipped with a warning when unset) and make it the only highlighted plan.
 *   An existing plan's stripePriceId, name, label and features are never written;
 * - onboarding copy: fill empty gift / demo-end fields; replace a superseded seed default (exact match only,
 *   so an editor's own text is kept).
 *
 * Draft & Publish (v5): changes go to the draft, then the document is published only if it already had a
 * published version (or we create it here), so nothing an editor kept as draft goes live.
 */
type Doc = Record<string, any>;

const LOG = '[upgrade-v3]';
const OLD_MOOD_CHART_ORDERS = [65, 75];
const NEW_MOOD_CHART_ORDER = 85;

/** Seed defaults that a later build replaced: the three-box picker made "Tap to open" wrong. */
const SUPERSEDED_COPY: Record<string, string> = { giftTapLabel: 'Tap to open' };

const isEmpty = (v: unknown) => v == null || (typeof v === 'string' && v.trim() === '');

/** Reads drafts and published versions of a collection, the published ones keyed by documentId. */
const loadBoth = async (strapi: Core.Strapi, uid: 'api::info-screen.info-screen' | 'api::plan.plan') => {
  const docs = strapi.documents(uid);
  const [drafts, published] = await Promise.all([
    docs.findMany({ status: 'draft' }),
    docs.findMany({ status: 'published' }),
  ]);
  return {
    drafts: drafts as Doc[],
    liveById: new Map<string, Doc>((published as Doc[]).map((d) => [d.documentId, d])),
  };
};

// ---------- info screens ----------

const upgradeInfoScreens = async (strapi: Core.Strapi) => {
  const infoScreens = strapi.documents('api::info-screen.info-screen');
  const { drafts, liveById } = await loadBoth(strapi, 'api::info-screen.info-screen');

  // Only pre-wave-8 screens lack `visual`, and they were all mood charts.
  const visualOf = (d: Doc) => d.visual ?? 'moodChart';
  const needsMove = (d: Doc) => visualOf(d) === 'moodChart' && OLD_MOOD_CHART_ORDERS.includes(d.order);

  for (const draft of drafts) {
    const live = liveById.get(draft.documentId);
    const data: Doc = {};
    if (draft.visual == null) data.visual = 'moodChart';
    if (needsMove(draft)) data.order = NEW_MOOD_CHART_ORDER;
    const liveNeeds = Boolean(live) && (live!.visual == null || needsMove(live!));
    if (Object.keys(data).length === 0 && !liveNeeds) continue;

    if (Object.keys(data).length > 0) {
      await infoScreens.update({ documentId: draft.documentId, data: data as any });
      strapi.log.info(`${LOG} info screen ${draft.documentId}: ${JSON.stringify(data)}`);
    }
    if (live) {
      await infoScreens.publish({ documentId: draft.documentId });
      strapi.log.info(`${LOG} info screen ${draft.documentId}: published`);
    }
  }

  const hasPictogram = drafts.some((d) => d.visual === 'pictogram');
  if (!hasPictogram) {
    await infoScreens.create({ data: EMPATHY_SCREEN as any, status: 'published' });
    strapi.log.info(`${LOG} created and published the empathy info screen (order ${EMPATHY_SCREEN.order})`);
  }
};

// ---------- plans ----------

const CURRENCY_BY_SYMBOL: Record<string, string> = { $: 'usd', '€': 'eur', '£': 'gbp' };

/** "$9.99" -> { amount: 999, currency: 'usd' }; null when the label is not a plain symbol + price. */
export const parsePriceLabel = (label: unknown): { amount: number; currency: string } | null => {
  if (typeof label !== 'string') return null;
  const m = /^\s*([$€£])\s*(\d{1,7})(?:\.(\d{1,2}))?\s*$/.exec(label);
  if (!m) return null;
  const cents = m[3] ? Number(m[3].padEnd(2, '0')) : 0;
  return { amount: Number(m[2]) * 100 + cents, currency: CURRENCY_BY_SYMBOL[m[1]] };
};

/**
 * Publishing copies the whole draft over the live version. For plans we only do that when the draft and the
 * live version agree on everything the paywall and checkout use, so an editor's unpublished change
 * (e.g. a new stripePriceId) is never pushed live by the upgrade.
 */
const PLAN_KEYS_THAT_MUST_MATCH = ['name', 'priceLabel', 'period', 'stripePriceId', 'features'] as const;
const draftMatchesLive = (draft: Doc, live: Doc) =>
  PLAN_KEYS_THAT_MUST_MATCH.every((k) => JSON.stringify(draft[k] ?? null) === JSON.stringify(live[k] ?? null));

const publishPlan = async (strapi: Core.Strapi, draft: Doc, live: Doc | undefined) => {
  if (!live) return;
  if (!draftMatchesLive(draft, live)) {
    strapi.log.warn(
      `${LOG} plan ${draft.documentId}: draft has unpublished edits, not publishing it (publish it in the admin)`,
    );
    return;
  }
  try {
    await strapi.documents('api::plan.plan').publish({ documentId: draft.documentId });
    strapi.log.info(`${LOG} plan ${draft.documentId}: published`);
  } catch (err) {
    strapi.log.warn(`${LOG} plan ${draft.documentId}: publish failed (${(err as Error).message})`);
  }
};

const fillPlanAmounts = async (strapi: Core.Strapi) => {
  const plans = strapi.documents('api::plan.plan');
  const { drafts, liveById } = await loadBoth(strapi, 'api::plan.plan');
  const lacksAmount = (p: Doc) => p.priceAmount == null || isEmpty(p.currency);

  for (const draft of drafts) {
    const live = liveById.get(draft.documentId);
    const liveNeeds = Boolean(live) && lacksAmount(live!);
    if (!lacksAmount(draft) && !liveNeeds) continue;

    if (lacksAmount(draft)) {
      const parsed = parsePriceLabel(draft.priceLabel);
      if (!parsed) {
        strapi.log.warn(
          `${LOG} plan ${draft.documentId}: cannot parse priceLabel ${JSON.stringify(draft.priceLabel)}, set priceAmount/currency by hand`,
        );
        continue;
      }
      const data: Doc = {};
      if (draft.priceAmount == null) data.priceAmount = parsed.amount;
      if (isEmpty(draft.currency)) data.currency = parsed.currency;
      // Partial update: stripePriceId is not in the payload, so the price guard does not run and nothing else changes.
      await plans.update({ documentId: draft.documentId, data: data as any });
      strapi.log.info(`${LOG} plan ${draft.documentId}: ${JSON.stringify(data)}`);
      Object.assign(draft, data);
    }
    await publishPlan(strapi, draft, live);
  }
};

const createQuarterPlan = async (strapi: Core.Strapi) => {
  const plans = strapi.documents('api::plan.plan');
  const { drafts, liveById } = await loadBoth(strapi, 'api::plan.plan');
  if (drafts.some((p) => p.period === 'quarter')) return;

  const priceId = process.env.UPGRADE_QUARTER_PRICE_ID?.trim();
  if (!priceId) {
    strapi.log.warn(
      `${LOG} no quarter plan and UPGRADE_QUARTER_PRICE_ID is not set: skipping the 3-month plan (highlighted flags unchanged)`,
    );
    return;
  }
  if (!priceId.startsWith('price_')) {
    strapi.log.warn(`${LOG} UPGRADE_QUARTER_PRICE_ID must start with "price_": skipping the 3-month plan`);
    return;
  }

  await plans.create({ data: { ...QUARTER_PLAN, stripePriceId: priceId, highlighted: true } as any, status: 'published' });
  strapi.log.info(`${LOG} created and published the quarter plan (highlighted)`);

  // The new plan is the only "Most popular" one; only the highlighted flag of the others is written.
  for (const draft of drafts) {
    const live = liveById.get(draft.documentId);
    const draftHighlighted = Boolean(draft.highlighted);
    const liveHighlighted = Boolean(live?.highlighted);
    if (!draftHighlighted && !liveHighlighted) continue;
    if (draftHighlighted) {
      await plans.update({ documentId: draft.documentId, data: { highlighted: false } as any });
      strapi.log.info(`${LOG} plan ${draft.documentId}: highlighted -> false`);
      draft.highlighted = false;
    }
    await publishPlan(strapi, draft, live);
  }
};

// ---------- onboarding copy ----------

const fillGiftAndDemoCopy = async (strapi: Core.Strapi) => {
  const copy = strapi.documents('api::onboarding-copy.onboarding-copy');
  const [draft, live] = await Promise.all([
    copy.findFirst({ status: 'draft' }),
    copy.findFirst({ status: 'published' }),
  ]);
  if (!draft) return; // no copy at all: nothing to upgrade (seed creates it complete)

  const keys = Object.keys(GIFT_AND_DEMO_COPY) as (keyof typeof GIFT_AND_DEMO_COPY)[];
  const stale = (doc: Doc, k: string) => isEmpty(doc[k]) || doc[k] === SUPERSEDED_COPY[k];
  const missingInDraft = keys.filter((k) => stale(draft as Doc, k));
  const liveNeeds = Boolean(live) && keys.some((k) => stale(live as Doc, k));
  if (missingInDraft.length === 0 && !liveNeeds) return;

  if (missingInDraft.length > 0) {
    const data = Object.fromEntries(missingInDraft.map((k) => [k, GIFT_AND_DEMO_COPY[k]]));
    await copy.update({ documentId: draft.documentId, data: data as any });
    strapi.log.info(`${LOG} onboarding copy: filled ${missingInDraft.join(', ')}`);
  }
  if (live) {
    await copy.publish({ documentId: draft.documentId });
    strapi.log.info(`${LOG} onboarding copy: published`);
  }
};

export const upgradeV3 = async (strapi: Core.Strapi) => {
  await upgradeInfoScreens(strapi);
  await fillPlanAmounts(strapi);
  await createQuarterPlan(strapi);
  await fillGiftAndDemoCopy(strapi);
  strapi.log.info(`${LOG} done`);
};
