import type { Core } from '@strapi/strapi';

/**
 * Public role actions needed by the web app / REST checks.
 * Single types only expose `find` (there is no `findOne` action for them).
 */
const PUBLIC_ACTIONS = [
  'api::question.question.find',
  'api::question.question.findOne',
  'api::plan.plan.find',
  'api::plan.plan.findOne',
  'api::info-screen.info-screen.find',
  'api::info-screen.info-screen.findOne',
  'api::onboarding-copy.onboarding-copy.find',
];

/** Idempotently grants the Public role read access to onboarding content. */
export const grantPublicPermissions = async (strapi: Core.Strapi) => {
  const publicRole = await strapi.db
    .query('plugin::users-permissions.role')
    .findOne({ where: { type: 'public' } });

  if (!publicRole) {
    strapi.log.warn('[permissions] Public role not found, skipping');
    return;
  }

  const permissionQuery = strapi.db.query('plugin::users-permissions.permission');

  for (const action of PUBLIC_ACTIONS) {
    const existing = await permissionQuery.findOne({
      where: { action, role: { id: publicRole.id } },
    });
    if (!existing) {
      await permissionQuery.create({ data: { action, role: publicRole.id } });
      strapi.log.info(`[permissions] granted Public ${action}`);
    }
  }
};
