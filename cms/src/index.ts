import type { Core } from '@strapi/strapi';

import { grantPublicPermissions } from './bootstrap/permissions';
import { registerPlanPriceGuard } from './bootstrap/plan-price-guard';
import { seed } from './bootstrap/seed';

export default {
  /**
   * Runs before the app is initialized: register Document Service middlewares here.
   */
  register({ strapi }: { strapi: Core.Strapi }) {
    registerPlanPriceGuard(strapi);
  },

  /**
   * Runs before the app starts: grant Public read permissions and (optionally) seed content.
   */
  async bootstrap({ strapi }: { strapi: Core.Strapi }) {
    await grantPublicPermissions(strapi);
    await seed(strapi);
  },
};
