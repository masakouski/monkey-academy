import { DynamoDBClient } from '@aws-sdk/client-dynamodb';
import Stripe from 'stripe';
import { json, methodOf, readBody, type FunctionUrlEvent, type FunctionUrlResult } from '../shared/http.js';
import { createIdempotencyStore, type IdempotencyStore } from '../shared/idempotency.js';
import { buildSubscriberDescription, createJiraClient, JiraError } from '../shared/jira.js';
import { log } from '../shared/log.js';
import { getSecret } from '../shared/ssm.js';

/**
 * Stripe → Jira. Stripe is the only caller (no CORS on this Function URL).
 *
 * Env (all set by infra): SSM parameter *names* for secrets, plain values otherwise.
 *   STRIPE_WEBHOOK_SECRET_PARAM, JIRA_EMAIL_PARAM, JIRA_TOKEN_PARAM,
 *   PROCESSED_EVENTS_TABLE (DynamoDB idempotency table),
 *   JIRA_BASE_URL, JIRA_PROJECT_KEY (default MONK), JIRA_EXTRA_LABELS (optional, comma-separated).
 *
 * No Stripe secret key: signature verification only needs the webhook signing secret
 * (static `Stripe.webhooks.constructEvent`), and the handler never calls the Stripe API.
 *
 * Idempotency: a DynamoDB lock per `event.id` is the primary guard (see shared/idempotency.ts);
 * the Jira label search stays as a secondary guard for the window between "issue created" and
 * "lock marked done".
 */

const TARGET_EVENT = 'checkout.session.completed';
const SUMMARY_MAX = 255; // Jira summary field limit

function requireEnv(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`${name} is not set`);
  return value;
}

// One DynamoDB client per execution environment (constructing it makes no network calls).
const dynamo = new DynamoDBClient({});
let store: { table: string; store: IdempotencyStore } | undefined;
function idempotencyStore(): IdempotencyStore {
  const table = requireEnv('PROCESSED_EVENTS_TABLE');
  if (store?.table !== table) store = { table, store: createIdempotencyStore({ client: dynamo, tableName: table }) };
  return store.store;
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

  let webhookSecret: string;
  try {
    webhookSecret = await getSecret(requireEnv('STRIPE_WEBHOOK_SECRET_PARAM'));
  } catch (err) {
    log('error', 'webhook.config_error', { requestId, err });
    return json(500, { error: 'internal' });
  }

  let stripeEvent: Stripe.Event;
  try {
    if (!signature) throw new Error('missing stripe-signature header');
    stripeEvent = Stripe.webhooks.constructEvent(rawBody, signature, webhookSecret);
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

  // Only a paid session is a new subscriber. (`unpaid` = async payment method still pending.)
  if (session.payment_status !== 'paid') {
    log('info', 'webhook.not_paid', { requestId, eventId, paymentStatus: session.payment_status });
    return json(200, { ignored: 'not_paid' });
  }

  // --- Primary idempotency guard: DynamoDB lock per event.id ---------------------------
  let idem: IdempotencyStore;
  let claim: Awaited<ReturnType<IdempotencyStore['claim']>>;
  try {
    idem = idempotencyStore();
    claim = await idem.claim(eventId);
  } catch (err) {
    log('error', 'idempotency.error', { requestId, eventId, op: 'claim', err: errMessage(err) });
    return json(500, { error: 'internal' });
  }

  if (claim.status === 'done') {
    log('info', 'webhook.duplicate', { requestId, eventId, issueKey: claim.issueKey });
    return json(200, { duplicate: true, issueKey: claim.issueKey });
  }
  if (claim.status === 'in_progress') {
    // Another invocation holds the lock. 409 → Stripe retries later; by then it's done
    // (→ duplicate) or the lock went stale after 5 min (→ re-claimed).
    log('info', 'webhook.in_progress', { requestId, eventId });
    return json(409, { error: 'in_progress' });
  }

  const meta = session.metadata ?? {};
  const monkey = meta.monkey || 'unknown';
  const goals = meta.goals || 'unknown';

  let issueKey: string;
  let duplicate = false;
  try {
    const projectKey = process.env.JIRA_PROJECT_KEY || 'MONK';
    const [email, token] = await Promise.all([
      getSecret(requireEnv('JIRA_EMAIL_PARAM')),
      getSecret(requireEnv('JIRA_TOKEN_PARAM')),
    ]);
    const jira = createJiraClient({ baseUrl: requireEnv('JIRA_BASE_URL'), email, token });

    // Secondary guard: covers "issue created, but marking the lock done failed" (the lock then
    // goes stale and a later retry re-claims it).
    const label = `stripe-${eventId}`;
    const existing = await jira.findIssueByLabel(label, { projectKey });
    if (existing) {
      log('info', 'jira.duplicate', { requestId, eventId, issueKey: existing.key });
      issueKey = existing.key;
      duplicate = true;
    } else {
      const summary = `New subscriber: ${monkey}, goals: ${goals.split(',').join(', ')}`.slice(0, SUMMARY_MAX);
      const issue = await jira.createIssue({
        projectKey,
        summary,
        labels: [label, ...extraLabels()],
        // Never session.customer_details.email: no email in Jira (docs/contracts.md).
        description: buildSubscriberDescription({
          metadata: meta,
          customerId: customerIdOf(session.customer),
          checkoutSessionId: session.id,
          stripeEventId: eventId,
        }),
      });
      log('info', 'jira.created', { requestId, eventId, issueKey: issue.key });
      issueKey = issue.key;
    }
  } catch (err) {
    // 5xx → Stripe retries with backoff (up to 3 days in live mode). Release the lock first
    // so that retry can claim it immediately instead of waiting for it to go stale.
    log('error', 'jira.error', {
      requestId,
      eventId,
      status: err instanceof JiraError ? err.status : undefined,
      details: err instanceof JiraError ? err.details : undefined,
      err: errMessage(err),
    });
    try {
      await idem.release(eventId);
    } catch (releaseErr) {
      // Lock stays `processing` and goes stale after 5 min; the retry re-claims it then.
      log('error', 'idempotency.error', { requestId, eventId, op: 'release', err: errMessage(releaseErr) });
    }
    return json(500, { error: 'internal' });
  }

  try {
    await idem.complete(eventId, issueKey);
  } catch (err) {
    // The issue exists but the lock is still `processing`. 500 → Stripe retries; after the lock
    // goes stale the retry re-claims it and the Jira label search finds the issue.
    log('error', 'idempotency.error', { requestId, eventId, op: 'complete', issueKey, err: errMessage(err) });
    return json(500, { error: 'internal' });
  }

  return duplicate ? json(200, { duplicate: true, issueKey }) : json(200, { issueKey });
}

function errMessage(err: unknown): string {
  return err instanceof Error ? err.message : String(err);
}

/** `session.customer` is an id, or an object when expanded (not for webhooks, but typed so). */
function customerIdOf(customer: Stripe.Checkout.Session['customer']): string | null {
  if (!customer) return null;
  return typeof customer === 'string' ? customer : customer.id;
}

function extraLabels(): string[] {
  return (process.env.JIRA_EXTRA_LABELS ?? '')
    .split(',')
    .map((l) => l.trim())
    .filter(Boolean);
}
