import type { Core, Modules } from '@strapi/strapi';
import { errors } from '@strapi/utils';

const PLAN_UID = 'api::plan.plan';
const PRICE_PREFIX = 'price_';

/**
 * Document Service middleware (Strapi 5 replacement for lifecycle hooks for this kind of logic):
 * rejects create/update of a Plan whose `stripePriceId` does not start with "price_".
 * On update the check only runs when `stripePriceId` is part of the payload (partial updates are allowed).
 */
export const planPriceGuard: Modules.Documents.Middleware.Middleware = async (context, next) => {
  if (context.uid !== PLAN_UID || (context.action !== 'create' && context.action !== 'update')) {
    return next();
  }

  const data = (context.params as { data?: Record<string, unknown> }).data ?? {};
  const hasField = Object.prototype.hasOwnProperty.call(data, 'stripePriceId');

  if (context.action === 'create' || hasField) {
    const value = data.stripePriceId;
    if (typeof value !== 'string' || !value.startsWith(PRICE_PREFIX)) {
      throw new errors.ValidationError(`stripePriceId must start with "${PRICE_PREFIX}"`);
    }
  }

  return next();
};

export const registerPlanPriceGuard = (strapi: Core.Strapi) => {
  strapi.documents.use(planPriceGuard);
};
