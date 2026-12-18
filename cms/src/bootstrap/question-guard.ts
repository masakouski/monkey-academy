import type { Core, Modules } from '@strapi/strapi';
import { errors } from '@strapi/utils';

const QUESTION_UID = 'api::question.question';

/** Stable answer key, see docs/contracts.md (QuestionStep.slug). */
export const SLUG_PATTERN = /^[a-z][a-zA-Z0-9]{0,31}$/;

const has = (data: Record<string, unknown>, key: string) =>
  Object.prototype.hasOwnProperty.call(data, key);

/**
 * Document Service middleware: rejects create/update of a Question when
 * - `slug` does not match SLUG_PATTERN (always checked on create, on update only when `slug` is in the payload);
 * - a `text` question has options. On a partial update the missing half (kind or options) is read from the
 *   current draft, so switching an existing question with options to `text` is rejected too.
 */
export const createQuestionGuard =
  (strapi: Core.Strapi): Modules.Documents.Middleware.Middleware =>
  async (context, next) => {
    if (
      context.uid !== QUESTION_UID ||
      (context.action !== 'create' && context.action !== 'update')
    ) {
      return next();
    }

    const params = context.params as { data?: Record<string, unknown>; documentId?: string };
    const data = params.data ?? {};

    if (context.action === 'create' || has(data, 'slug')) {
      const slug = data.slug;
      if (typeof slug !== 'string' || !SLUG_PATTERN.test(slug)) {
        throw new errors.ValidationError(
          'slug must match /^[a-z][a-zA-Z0-9]{0,31}$/ (e.g. "dailyTime")',
        );
      }
    }

    const touchesKindOrOptions = has(data, 'kind') || has(data, 'options');
    if (touchesKindOrOptions) {
      let kind = data.kind;
      let options = data.options;

      if (context.action === 'update' && params.documentId && (!has(data, 'kind') || !has(data, 'options'))) {
        const current = await strapi.documents(QUESTION_UID).findOne({
          documentId: params.documentId,
          populate: ['options'],
        });
        if (!has(data, 'kind')) kind = current?.kind;
        if (!has(data, 'options')) options = current?.options;
      }

      if (kind === 'text' && Array.isArray(options) && options.length > 0) {
        throw new errors.ValidationError('a "text" question must not have options');
      }
    }

    return next();
  };

export const registerQuestionGuard = (strapi: Core.Strapi) => {
  strapi.documents.use(createQuestionGuard(strapi));
};
