import type { Core } from '@strapi/strapi';

import { EMAIL_COPY, INFO_SCREENS, QUESTIONS } from './seed';

/**
 * Funnel v2 content upgrade for a DB seeded with v1 content (4 questions ordered 1–4, no slugs).
 * Runs on every start with SEED=true, after seed(); idempotent: a second run changes nothing.
 * Plans are never read or written here (they hold the real Stripe price IDs).
 *
 * Draft & Publish (v5): every change is written to the draft and then published, but only for documents
 * that already had a published version (or that we create here), so nothing an editor kept as draft goes live.
 */
const V1_ORDER_TO_V2: Record<number, { slug: string; order: number; v1Title: string }> = {
  1: { slug: 'species', order: 10, v1Title: 'Who is your monkey?' },
  2: { slug: 'age', order: 40, v1Title: 'How old is your monkey?' },
  3: { slug: 'problems', order: 60, v1Title: 'What drives you bananas?' },
  4: { slug: 'goals', order: 70, v1Title: 'What should your monkey learn?' },
};

/** The v2 seed title for a slug, used only when the current title is still the untouched v1 seed text. */
const v2TitleFor = (slug: string) => QUESTIONS.find((q) => q.slug === slug)?.title;

type Doc = Record<string, any>;

const upgradeQuestionSlugs = async (strapi: Core.Strapi) => {
  const questions = strapi.documents('api::question.question');
  const [drafts, published] = await Promise.all([
    questions.findMany({ status: 'draft' }),
    questions.findMany({ status: 'published' }),
  ]);

  const publishedById = new Map<string, Doc>(published.map((q: Doc) => [q.documentId, q]));
  const usedSlugs = new Set<string>(drafts.map((q: Doc) => q.slug).filter(Boolean));

  for (const draft of drafts as Doc[]) {
    const live = publishedById.get(draft.documentId);
    const draftNeedsSlug = !draft.slug;
    const liveNeedsSlug = Boolean(live) && !live!.slug;
    if (!draftNeedsSlug && !liveNeedsSlug) continue;

    if (draftNeedsSlug) {
      const target = V1_ORDER_TO_V2[draft.order];
      if (!target) {
        strapi.log.warn(
          `[upgrade-v2] question ${draft.documentId} (order ${draft.order}) has no slug and no v1 mapping, skipping`,
        );
        continue;
      }
      if (usedSlugs.has(target.slug)) {
        strapi.log.warn(
          `[upgrade-v2] question ${draft.documentId}: slug "${target.slug}" is already taken, skipping`,
        );
        continue;
      }
      // Titles an editor changed are kept; only the untouched v1 seed titles move to the {name} versions.
      const newTitle = draft.title === target.v1Title ? v2TitleFor(target.slug) : undefined;
      const data = { slug: target.slug, order: target.order, ...(newTitle ? { title: newTitle } : {}) };
      await questions.update({ documentId: draft.documentId, data: data as any });
      usedSlugs.add(target.slug);
      strapi.log.info(
        `[upgrade-v2] question ${draft.documentId}: order ${draft.order} -> ${target.order}, slug "${target.slug}"`,
      );
    }

    if (live) {
      await questions.publish({ documentId: draft.documentId });
      strapi.log.info(`[upgrade-v2] question ${draft.documentId}: published`);
    }
  }
};

const createMissingQuestions = async (strapi: Core.Strapi) => {
  const questions = strapi.documents('api::question.question');
  const drafts = await questions.findMany({ status: 'draft', fields: ['slug'] });
  const existing = new Set<string>(drafts.map((q: Doc) => q.slug).filter(Boolean));

  for (const q of QUESTIONS) {
    if (existing.has(q.slug)) continue;
    await questions.create({ data: q as any, status: 'published' });
    strapi.log.info(`[upgrade-v2] created and published question "${q.slug}" (order ${q.order})`);
  }
};

const createInfoScreens = async (strapi: Core.Strapi) => {
  const infoScreens = strapi.documents('api::info-screen.info-screen');
  if ((await infoScreens.count({})) > 0) return;

  for (const i of INFO_SCREENS) {
    await infoScreens.create({ data: i, status: 'published' });
    strapi.log.info(`[upgrade-v2] created and published info screen (order ${i.order})`);
  }
};

const fillEmailCopy = async (strapi: Core.Strapi) => {
  const copy = strapi.documents('api::onboarding-copy.onboarding-copy');
  const [draft, live] = await Promise.all([
    copy.findFirst({ status: 'draft' }),
    copy.findFirst({ status: 'published' }),
  ]);
  if (!draft) return; // no copy at all: nothing to upgrade (seed creates it complete)

  const draftNeedsEmail = draft.emailStepOrder == null;
  const liveNeedsEmail = Boolean(live) && live!.emailStepOrder == null;
  if (!draftNeedsEmail && !liveNeedsEmail) return;

  if (draftNeedsEmail) {
    await copy.update({ documentId: draft.documentId, data: EMAIL_COPY as any });
    strapi.log.info('[upgrade-v2] onboarding copy: email step fields filled');
  }
  if (live) {
    await copy.publish({ documentId: draft.documentId });
    strapi.log.info('[upgrade-v2] onboarding copy: published');
  }
};

export const upgradeV2 = async (strapi: Core.Strapi) => {
  await upgradeQuestionSlugs(strapi);
  await createMissingQuestions(strapi);
  await createInfoScreens(strapi);
  await fillEmailCopy(strapi);
  strapi.log.info('[upgrade-v2] done');
};
