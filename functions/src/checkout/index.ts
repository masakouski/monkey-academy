import { json, methodOf, type FunctionUrlEvent, type FunctionUrlResult } from '../shared/http.js';
import { log } from '../shared/log.js';
// Wired for wave 2 (Stripe): `await getSecret(stripeSecretParam())` returns the Stripe key.
import { getSecret } from '../shared/ssm.js';

/** Env var holds the SSM parameter *name*, never the key itself. */
function stripeSecretParam(): string {
  const name = process.env.STRIPE_SECRET_PARAM;
  if (!name) throw new Error('STRIPE_SECRET_PARAM is not set');
  return name;
}

// Exported so wave 2 can use it; referenced here to keep the wiring type-checked.
export const loadStripeKey = (): Promise<string> => getSecret(stripeSecretParam());

export async function handler(event: FunctionUrlEvent): Promise<FunctionUrlResult> {
  const method = methodOf(event);

  if (method !== 'POST') {
    log('warn', 'checkout.method_not_allowed', { method });
    return json(405, { error: 'method_not_allowed' }, { allow: 'POST' });
  }

  // TODO(wave 2): validate CheckoutRequest + priceId allow-list, then
  //   const stripeKey = await loadStripeKey();
  //   create a Stripe Checkout Session and return { url }.
  log('info', 'checkout.stub', { requestId: event.requestContext.requestId });
  return json(200, { ok: true });
}
