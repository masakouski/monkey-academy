import {
  json,
  methodOf,
  readBody,
  type FunctionUrlEvent,
  type FunctionUrlResult,
} from '../shared/http.js';
import { log } from '../shared/log.js';
import { buildSessionParams, parseAllowList, resolveReturnBase, validateRequest } from './request.js';
import { getStripe } from './stripe-client.js';

export { buildSessionParams, resolveReturnBase, validateRequest } from './request.js';

type Config = {
  stripeSecretParam: string;
  allowedPriceIds: Set<string>;
  webUrl: string;
  /** Optional: browser origins whose own URL may be used as success/cancel base. */
  allowedOrigins: Set<string>;
};

/** Reads env per invocation (cheap) so a misconfiguration is reported, not thrown at import. */
function readConfig(): Config | { missing: string[] } {
  const stripeSecretParam = process.env.STRIPE_SECRET_PARAM ?? '';
  const allowedPriceIds = parseAllowList(process.env.ALLOWED_PRICE_IDS);
  const webUrl = process.env.WEB_URL ?? '';
  const allowedOrigins = parseAllowList(process.env.ALLOWED_ORIGINS);

  const missing: string[] = [];
  if (!stripeSecretParam) missing.push('STRIPE_SECRET_PARAM');
  if (allowedPriceIds.size === 0) missing.push('ALLOWED_PRICE_IDS');
  if (!webUrl) missing.push('WEB_URL');
  return missing.length
    ? { missing }
    : { stripeSecretParam, allowedPriceIds, webUrl, allowedOrigins };
}

/**
 * Safe-to-log error summary. Stripe errors carry type/code/statusCode/requestId;
 * we deliberately skip `message` and the raw payload (may echo request data).
 */
function errorFields(err: unknown): Record<string, unknown> {
  if (typeof err !== 'object' || err === null) return { error: String(err) };
  const e = err as Record<string, unknown>;
  return {
    errorName: e.name,
    errorType: e.type,
    errorCode: e.code,
    statusCode: e.statusCode,
    stripeRequestId: e.requestId,
  };
}

export async function handler(event: FunctionUrlEvent): Promise<FunctionUrlResult> {
  const requestId = event.requestContext.requestId;
  const method = methodOf(event);

  if (method !== 'POST') {
    log('warn', 'checkout.method_not_allowed', { requestId, method });
    return json(405, { error: 'method_not_allowed' }, { allow: 'POST' });
  }

  const config = readConfig();
  if ('missing' in config) {
    log('error', 'checkout.config_missing', { requestId, missing: config.missing });
    return json(500, { error: 'internal' });
  }

  const parsed = validateRequest(readBody(event));
  if (!parsed.ok) {
    log('warn', 'checkout.invalid_request', { requestId });
    return json(400, { error: 'invalid_request' });
  }

  const { priceId } = parsed.value;
  if (!config.allowedPriceIds.has(priceId)) {
    log('warn', 'checkout.invalid_price', { requestId });
    return json(400, { error: 'invalid_price' });
  }

  try {
    const stripe = await getStripe(config.stripeSecretParam);
    const session = await stripe.checkout.sessions.create(
      buildSessionParams(
        parsed.value,
        resolveReturnBase(event.headers?.origin, config.allowedOrigins, config.webUrl),
      ),
    );
    if (!session.url) {
      // Only happens for ui_mode other than hosted; treat as a server bug.
      log('error', 'checkout.session_without_url', { requestId, sessionId: session.id });
      return json(500, { error: 'internal' });
    }
    log('info', 'checkout.session_created', { requestId, sessionId: session.id, priceId });
    return json(200, { url: session.url });
  } catch (err) {
    log('error', 'checkout.create_session_failed', { requestId, ...errorFields(err) });
    return json(500, { error: 'internal' });
  }
}
