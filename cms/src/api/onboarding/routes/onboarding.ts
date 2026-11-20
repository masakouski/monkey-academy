/**
 * Custom route: GET /api/onboarding
 * Aggregates published questions, plans and copy for the web funnel in one request.
 */
export default {
  routes: [
    {
      method: 'GET',
      path: '/onboarding',
      handler: 'onboarding.find',
      config: {
        auth: false,
        policies: [],
        middlewares: [],
      },
    },
  ],
};
