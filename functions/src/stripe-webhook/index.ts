import Stripe from 'stripe';
import { json, methodOf, readBody, type FunctionUrlEvent, type FunctionUrlResult } from '../shared/http.js';
import { buildSubscriberDescription, createJiraClient, JiraError } from '../shared/jira.js';
import { log } from '../shared/log.js';
import { getSecret } from '../shared/ssm.js';

/**
 * Stripe → Jira. Stripe is the only caller (no CORS on this Function URL).
 *
 * Env (all set by infra): SSM parameter *names* for secrets, plain values otherwise.
 *   STRIPE_SECRET_PARAM, STRIPE_WEBHOOK_SECRET_PARAM, JIRA_EMAIL_PARAM, JIRA_TOKEN_PARAM,
 *   JIRA_BASE_URL, JIRA_PROJECT_KEY (default MONK), JIRA_EXTRA_LABELS (optional, comma-separated).
 */

const TARGET_EVENT = 'checkout.session.completed';
const SUMMARY_MAX = 255; // Jira summary field limit

function requireEnv(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`${name} is not set`);
  return value;
}

// One Stripe client per cold start (constructing it makes no network calls).
let stripeClient: { key: string; client: Stripe } | undefined;
function stripeFor(key: string): Stripe {
  if (stripeClient?.key !== key) stripeClient = { key, client: new Stripe(key) };
  return stripeClient.client;
}

export async function handler(event: FunctionUrlEvent): Promise<FunctionUrlResult> {
  const requestId = event.requestContext.requestId;

  if (methodOf(event) !== 'POST') {
    return json(405, { error: 'method_not_allowed' }, { allow: 'POST' });
  }

  // Exact bytes Stripe signed. Do NOT JSON.parse anything before verification.
  const rawBody = readBody(event);
  // Function URLs deliver header names lower-cased.
  const signature = event.headers?.['stripe-signature'];

  let stripeKey: string;
  let webhookSecret: string;
  try {
    [stripeKey, webhookSecret] = await Promise.all([
      getSecret(requireEnv('STRIPE_SECRET_PARAM')),
      getSecret(requireEnv('STRIPE_WEBHOOK_SECRET_PARAM')),
    ]);
  } catch (err) {
    log('error', 'webhook.config_error', { requestId, err });
    return json(500, { error: 'internal' });
  }

  let stripeEvent: Stripe.Event;
  try {
    if (!signature) throw new Error('missing stripe-signature header');
    stripeEvent = stripeFor(stripeKey).webhooks.constructEvent(rawBody, signature, webhookSecret);
  } catch (err) {
    log('warn', 'webhook.bad_signature', {
      requestId,
      reason: err instanceof Error ? err.message : String(err),
    });
    return json(400, { error: 'invalid_signature' });
  }

  const eventId = stripeEvent.id;
  log('info', 'webhook.received', { requestId, eventId, type: stripeEvent.type });

  if (stripeEvent.type !== TARGET_EVENT) {
    return json(200, { ignored: true });
  }

  const session = stripeEvent.data.object;
  const meta = session.metadata ?? {};
  const monkey = meta.monkey || 'unknown';
  const goals = meta.goals || 'unknown';

  try {
    const projectKey = process.env.JIRA_PROJECT_KEY || 'MONK';
    const [email, token] = await Promise.all([
      getSecret(requireEnv('JIRA_EMAIL_PARAM')),
      getSecret(requireEnv('JIRA_TOKEN_PARAM')),
    ]);
    const jira = createJiraClient({ baseUrl: requireEnv('JIRA_BASE_URL'), email, token });

    // Idempotency: Stripe retries/duplicates deliver the same event.id.
    const label = `stripe-${eventId}`;
    const existing = await jira.findIssueByLabel(label, { projectKey });
    if (existing) {
      log('info', 'jira.duplicate', { requestId, eventId, issueKey: existing.key });
      return json(200, { duplicate: true, issueKey: existing.key });
    }

    const summary = `New subscriber: ${monkey}, goals: ${goals.split(',').join(', ')}`.slice(0, SUMMARY_MAX);
    const issue = await jira.createIssue({
      projectKey,
      summary,
      labels: [label, ...extraLabels()],
      description: buildSubscriberDescription({
        monkey,
        age: meta.age ?? '',
        problems: meta.problems ?? '',
        goals: meta.goals ?? '',
        checkoutSessionId: session.id,
        stripeEventId: eventId,
      }),
    });

    log('info', 'jira.created', { requestId, eventId, issueKey: issue.key });
    return json(200, { issueKey: issue.key });
  } catch (err) {
    // 5xx → Stripe retries with backoff (up to 3 days in live mode); idempotency covers re-delivery.
    log('error', 'jira.error', {
      requestId,
      eventId,
      status: err instanceof JiraError ? err.status : undefined,
      details: err instanceof JiraError ? err.details : undefined,
      err: err instanceof Error ? err.message : String(err),
    });
    return json(500, { error: 'internal' });
  }
}

function extraLabels(): string[] {
  return (process.env.JIRA_EXTRA_LABELS ?? '')
    .split(',')
    .map((l) => l.trim())
    .filter(Boolean);
}
