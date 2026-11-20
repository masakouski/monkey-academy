import Stripe from 'stripe';
import { getSecret } from '../shared/ssm.js';

// One Stripe client per execution environment (cold start). We cache the Promise so
// concurrent first calls share one SSM read; a failure is not cached (next call retries).
let pending: Promise<Stripe> | undefined;

/**
 * Returns the cached Stripe client, creating it on first use from the secret key
 * stored in SSM under `paramName` (the env var holds the name, never the key).
 */
export function getStripe(paramName: string): Promise<Stripe> {
  if (!pending) {
    const created = getSecret(paramName).then(
      (key) =>
        new Stripe(key, {
          // SDK default is 80s — far beyond the Lambda timeout. Fail fast instead
          // and let the SDK retry once (it sends idempotency keys on retries).
          // Budget: 2 × 5s + backoff < 15s Lambda timeout (infra/index.ts).
          timeout: 5_000,
          maxNetworkRetries: 1,
        }),
    );
    pending = created;
    created.catch(() => {
      if (pending === created) pending = undefined;
    });
  }
  return pending;
}

/** Test helper: drops the cached client. */
export function __resetStripeClient(): void {
  pending = undefined;
}
