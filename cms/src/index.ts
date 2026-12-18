import type { Core } from '@strapi/strapi';

import { grantPublicPermissions } from './bootstrap/permissions';
import { registerPlanPriceGuard } from './bootstrap/plan-price-guard';
import { registerQuestionGuard } from './bootstrap/question-guard';
import { seed } from './bootstrap/seed';
import { upgradeV2 } from './bootstrap/upgrade-v2';
import { upgradeV3 } from './bootstrap/upgrade-v3';

export default {
  /**
   * Runs before the app is initialized: register Document Service middlewares here.
   */
  register({ strapi }: { strapi: Core.Strapi }) {
    registerPlanPriceGuard(strapi);
    registerQuestionGuard(strapi);
  },

  /**
   * Runs before the app starts: grant Public read permissions and (only with SEED=true)
   * seed an empty DB, then bring an existing DB up to date (v1 -> v2 funnel, then wave 8: empathy screen,
   * 3-month plan, gift copy; UPGRADE_QUARTER_PRICE_ID names the real Stripe price of the new plan).
   */
  async bootstrap({ strapi }: { strapi: Core.Strapi }) {
    await grantPublicPermissions(strapi);
    if (process.env.SEED === 'true') {
      await seed(strapi);
      await upgradeV2(strapi);
      await upgradeV3(strapi);
    }
  },
};
