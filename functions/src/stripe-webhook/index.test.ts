import {
  ConditionalCheckFailedException,
  DeleteItemCommand,
  DynamoDBClient,
  GetItemCommand,
  PutItemCommand,
  UpdateItemCommand,
} from '@aws-sdk/client-dynamodb';
import Stripe from 'stripe';
import { afterEach, beforeEach, describe, expect, it, vi, type MockInstance } from 'vitest';
import { makeEvent } from '../test-utils.js';

const secrets: Record<string, string> = {
  '/test/stripe-webhook-secret': 'whsec_test_fake',
  '/test/jira-email': 'bot@example.com',
  '/test/jira-token': 'jira-t0k3n',
};

vi.mock('../shared/ssm.js', () => ({
  getSecret: vi.fn(async (name: string) => {
    const value = secrets[name];
    if (!value) throw new Error(`missing ${name}`);
    return value;
  }),
}));

const { handler } = await import('./index.js');

const WHSEC = secrets['/test/stripe-webhook-secret']!;

function stripeEventPayload(
  type: string,
  metadata: Record<string, string> = {},
  paymentStatus: string = 'paid',
  session: Record<string, unknown> = {},
) {
  return JSON.stringify({
    id: 'evt_test_123',
    object: 'event',
    api_version: '2025-01-01',
    created: 1_700_000_000,
    livemode: false,
    pending_webhooks: 1,
    request: { id: null, idempotency_key: null },
    type,
    data: {
      object: {
        id: 'cs_test_abc',
        object: 'checkout.session',
        payment_status: paymentStatus,
        customer: null,
        metadata,
        ...session,
      },
    },
  });
}

const META = {
  monkey: 'capuchin',
  sex: 'female',
  name: 'Banana',
  age: 'youngster',
  temperament: 'playful',
  problems: 'steals_bananas,screams',
  goals: 'stop_stealing,calm',
  dailyTime: '15',
  consent: 'true',
};

const CUSTOMER_EMAIL = 'jane.doe@example.com';

/** Plain-text lines of the ADF description sent to Jira in the create-issue call. */
function descriptionLines(callIndex = 1): string[] {
  const { fields } = JSON.parse(fetchMock.mock.calls[callIndex]![1]?.body as string);
  return fields.description.content.map((p: { content: Array<{ text: string }> }) =>
    p.content.map((t) => t.text).join(''),
  );
}

function signedRequest(payload: string, opts: { base64?: boolean; secret?: string } = {}) {
  const signature = Stripe.webhooks.generateTestHeaderString({
    payload,
    secret: opts.secret ?? WHSEC,
  });
  return makeEvent('POST', {
    headers: { 'content-type': 'application/json', 'stripe-signature': signature },
    body: opts.base64 ? Buffer.from(payload, 'utf8').toString('base64') : payload,
    isBase64Encoded: Boolean(opts.base64),
  });
}

type FetchMock = MockInstance<typeof fetch>;
let fetchMock: FetchMock;
let logs: string[];

// DynamoDB: the handler's module-level DynamoDBClient is stubbed on the prototype.
// Default: every PutItem claim succeeds, Update/Delete succeed.
type SendMock = MockInstance<(command: unknown) => Promise<unknown>>;
let sendMock: SendMock;
const commandsOf = <T>(ctor: new (...args: never[]) => T): T[] =>
  sendMock.mock.calls.map((c) => c[0]).filter((c): c is T => c instanceof ctor);
function ccf() {
  return new ConditionalCheckFailedException({ message: 'The conditional request failed', $metadata: {} });
}

function jiraResponses(...responses: Array<{ status: number; body: unknown }>) {
  for (const r of responses) {
    fetchMock.mockResolvedValueOnce(new Response(JSON.stringify(r.body), { status: r.status }));
  }
}

function body(res: { body?: string }) {
  return JSON.parse(res.body ?? '');
}

beforeEach(() => {
  process.env.STRIPE_WEBHOOK_SECRET_PARAM = '/test/stripe-webhook-secret';
  process.env.JIRA_EMAIL_PARAM = '/test/jira-email';
  process.env.JIRA_TOKEN_PARAM = '/test/jira-token';
  process.env.JIRA_BASE_URL = 'https://example.atlassian.net';
  process.env.JIRA_PROJECT_KEY = 'MONK';
  process.env.PROCESSED_EVENTS_TABLE = 'processed-events-test';
  delete process.env.JIRA_EXTRA_LABELS;

  logs = [];
  const capture = (line: unknown) => void logs.push(String(line));
  vi.spyOn(console, 'log').mockImplementation(capture);
  vi.spyOn(console, 'warn').mockImplementation(capture);
  vi.spyOn(console, 'error').mockImplementation(capture);
  fetchMock = vi.spyOn(globalThis, 'fetch') as unknown as FetchMock;
  fetchMock.mockImplementation(async () => {
    throw new Error('unexpected fetch');
  });
  sendMock = vi.spyOn(DynamoDBClient.prototype, 'send') as unknown as SendMock;
  sendMock.mockImplementation(async () => ({}));
});

afterEach(() => vi.restoreAllMocks());

function logged(msg: string) {
  return logs.map((l) => JSON.parse(l) as Record<string, unknown>).find((l) => l.msg === msg);
}

describe('stripe-webhook handler', () => {
  it('returns 400 and logs on a bad signature', async () => {
    const req = signedRequest(stripeEventPayload('checkout.session.completed', META), {
      secret: 'whsec_wrong',
    });
    const res = await handler(req);
    expect(res.statusCode).toBe(400);
    expect(body(res)).toEqual({ error: 'invalid_signature' });
    expect(logged('webhook.bad_signature')?.level).toBe('warn');
    expect(fetchMock).not.toHaveBeenCalled();
    expect(sendMock).not.toHaveBeenCalled();
  });

  it('returns 400 when the signature header is missing', async () => {
    const req = makeEvent('POST', { body: stripeEventPayload('checkout.session.completed') });
    expect((await handler(req)).statusCode).toBe(400);
  });

  it('returns 400 when the body was modified after signing', async () => {
    const payload = stripeEventPayload('checkout.session.completed', META);
    const req = signedRequest(payload);
    req.body = payload.replace('capuchin', 'chimpanzee');
    expect((await handler(req)).statusCode).toBe(400);
  });

  it('verifies a base64-encoded body', async () => {
    const req = signedRequest(stripeEventPayload('payment_intent.created'), { base64: true });
    const res = await handler(req);
    expect(res.statusCode).toBe(200);
    expect(body(res)).toEqual({ ignored: true });
  });

  it('ignores non-target events without calling Jira', async () => {
    const res = await handler(signedRequest(stripeEventPayload('customer.created')));
    expect(res.statusCode).toBe(200);
    expect(body(res)).toEqual({ ignored: true });
    expect(logged('webhook.received')).toMatchObject({ eventId: 'evt_test_123', type: 'customer.created' });
    expect(fetchMock).not.toHaveBeenCalled();
    expect(sendMock).not.toHaveBeenCalled();
  });

  it('never reads a Stripe secret key (only the webhook signing secret + Jira creds)', async () => {
    const { getSecret } = await import('../shared/ssm.js');
    jiraResponses(
      { status: 200, body: { issues: [] } },
      { status: 201, body: { id: '1', key: 'MONK-3' } },
    );
    await handler(signedRequest(stripeEventPayload('checkout.session.completed', META)));
    const names = vi.mocked(getSecret).mock.calls.map((c) => c[0]);
    expect(new Set(names)).toEqual(
      new Set(['/test/stripe-webhook-secret', '/test/jira-email', '/test/jira-token']),
    );
  });

  it.each(['unpaid', 'no_payment_required'])(
    'ignores a %s checkout session without touching DynamoDB or Jira',
    async (paymentStatus) => {
      const res = await handler(
        signedRequest(stripeEventPayload('checkout.session.completed', META, paymentStatus)),
      );
      expect(res.statusCode).toBe(200);
      expect(body(res)).toEqual({ ignored: 'not_paid' });
      expect(logged('webhook.not_paid')).toMatchObject({ eventId: 'evt_test_123', paymentStatus });
      expect(sendMock).not.toHaveBeenCalled();
      expect(fetchMock).not.toHaveBeenCalled();
    },
  );

  it('returns the stored issue key for an event already marked done (no Jira calls)', async () => {
    sendMock.mockRejectedValueOnce(ccf()).mockResolvedValueOnce({
      Item: { eventId: { S: 'evt_test_123' }, status: { S: 'done' }, issueKey: { S: 'MONK-5' } },
    });
    const res = await handler(signedRequest(stripeEventPayload('checkout.session.completed', META)));
    expect(res.statusCode).toBe(200);
    expect(body(res)).toEqual({ duplicate: true, issueKey: 'MONK-5' });
    expect(commandsOf(PutItemCommand)[0]!.input.Item!.eventId).toEqual({ S: 'evt_test_123' });
    expect(commandsOf(GetItemCommand)).toHaveLength(1);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('returns 409 while another invocation holds the lock', async () => {
    sendMock.mockRejectedValueOnce(ccf()).mockResolvedValueOnce({
      Item: { eventId: { S: 'evt_test_123' }, status: { S: 'processing' }, lockedAt: { N: String(Date.now()) } },
    });
    const res = await handler(signedRequest(stripeEventPayload('checkout.session.completed', META)));
    expect(res.statusCode).toBe(409);
    expect(body(res)).toEqual({ error: 'in_progress' });
    expect(fetchMock).not.toHaveBeenCalled();
    expect(commandsOf(DeleteItemCommand)).toHaveLength(0);
  });

  it('returns 500 and logs idempotency.error when the claim fails', async () => {
    sendMock.mockRejectedValueOnce(new Error('AccessDeniedException'));
    const res = await handler(signedRequest(stripeEventPayload('checkout.session.completed', META)));
    expect(res.statusCode).toBe(500);
    expect(body(res)).toEqual({ error: 'internal' });
    expect(logged('idempotency.error')).toMatchObject({ level: 'error', eventId: 'evt_test_123', op: 'claim' });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('marks the lock done when the Jira label search already finds the issue (secondary guard)', async () => {
    jiraResponses({ status: 200, body: { issues: [{ id: '1', key: 'MONK-1' }], isLast: true } });
    const res = await handler(signedRequest(stripeEventPayload('checkout.session.completed', META)));
    expect(res.statusCode).toBe(200);
    expect(body(res)).toEqual({ duplicate: true, issueKey: 'MONK-1' });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(String(fetchMock.mock.calls[0]![0])).toMatch(/\/rest\/api\/3\/search\/jql$/);
    expect(logged('jira.duplicate')).toMatchObject({ eventId: 'evt_test_123', issueKey: 'MONK-1' });
    const [update] = commandsOf(UpdateItemCommand);
    expect(update!.input.ExpressionAttributeValues![':issueKey']).toEqual({ S: 'MONK-1' });
  });

  it('creates an issue with summary, labels and ADF description (happy path)', async () => {
    process.env.JIRA_EXTRA_LABELS = 'demo, ';
    jiraResponses(
      { status: 200, body: { issues: [], isLast: true } },
      { status: 201, body: { id: '10042', key: 'MONK-42', self: 'x' } },
    );

    const res = await handler(
      signedRequest(stripeEventPayload('checkout.session.completed', META, 'paid', { customer: 'cus_test_9' })),
    );
    expect(res.statusCode).toBe(200);
    expect(body(res)).toEqual({ issueKey: 'MONK-42' });

    const search = JSON.parse(fetchMock.mock.calls[0]![1]?.body as string);
    expect(search.jql).toBe('project = "MONK" AND labels = "stripe-evt_test_123"');

    const [url, init] = fetchMock.mock.calls[1]!;
    expect(String(url)).toBe('https://example.atlassian.net/rest/api/3/issue');
    const headers = init?.headers as Record<string, string>;
    expect(headers.authorization).toBe(
      `Basic ${Buffer.from('bot@example.com:jira-t0k3n').toString('base64')}`,
    );
    const { fields } = JSON.parse(init?.body as string);
    expect(fields.project).toEqual({ key: 'MONK' });
    expect(fields.issuetype).toEqual({ name: 'Task' });
    expect(fields.summary).toBe('New subscriber: capuchin, goals: stop_stealing, calm');
    expect(fields.labels).toEqual(['stripe-evt_test_123', 'demo']);
    expect(fields.description.type).toBe('doc');
    expect(fields.description.version).toBe(1);
    const lines = fields.description.content.map(
      (p: { type: string; content: Array<{ text: string }> }) => {
        expect(p.type).toBe('paragraph');
        return p.content.map((t) => t.text).join('');
      },
    );
    expect(lines).toEqual([
      'Name: Banana',
      'Species: capuchin',
      'Sex: female',
      'Age: youngster',
      'Temperament: playful',
      'Problems: steals_bananas,screams',
      'Goals: stop_stealing,calm',
      'Daily time: 15',
      'Marketing consent: true',
      'Stripe customer: cus_test_9',
      'Stripe Checkout Session: cs_test_abc',
      'Stripe event: evt_test_123',
    ]);

    expect(logged('jira.created')).toMatchObject({ eventId: 'evt_test_123', issueKey: 'MONK-42' });

    // claim → (Jira) → complete, in that order, against the configured table.
    expect(sendMock.mock.calls.map((c) => c[0]?.constructor)).toEqual([PutItemCommand, UpdateItemCommand]);
    const [put] = commandsOf(PutItemCommand);
    expect(put!.input.TableName).toBe('processed-events-test');
    const [update] = commandsOf(UpdateItemCommand);
    expect(update!.input.Key).toEqual({ eventId: { S: 'evt_test_123' } });
    expect(update!.input.ExpressionAttributeValues).toMatchObject({
      ':done': { S: 'done' },
      ':issueKey': { S: 'MONK-42' },
    });
    const allLogs = logs.join('\n');
    expect(allLogs).not.toContain('jira-t0k3n');
    expect(allLogs).not.toContain('bot@example.com');
    expect(allLogs).not.toContain('whsec_');
    expect(allLogs).not.toContain('sk_test_');
  });

  it('falls back to "unknown" when metadata is missing (e.g. `stripe trigger`)', async () => {
    jiraResponses(
      { status: 200, body: { issues: [] } },
      { status: 201, body: { id: '1', key: 'MONK-2' } },
    );
    const res = await handler(signedRequest(stripeEventPayload('checkout.session.completed')));
    expect(res.statusCode).toBe(200);
    const { fields } = JSON.parse(fetchMock.mock.calls[1]![1]?.body as string);
    expect(fields.summary).toBe('New subscriber: unknown, goals: unknown');
  });

  it('lists only the metadata fields present; null customer shows a dash', async () => {
    jiraResponses(
      { status: 200, body: { issues: [] } },
      { status: 201, body: { id: '1', key: 'MONK-7' } },
    );
    const res = await handler(
      signedRequest(stripeEventPayload('checkout.session.completed', { monkey: 'marmoset', goals: 'calm' })),
    );
    expect(res.statusCode).toBe(200);
    expect(descriptionLines()).toEqual([
      'Species: marmoset',
      'Goals: calm',
      'Stripe customer: —',
      'Stripe Checkout Session: cs_test_abc',
      'Stripe event: evt_test_123',
    ]);
  });

  it('adds a "Gift discount" line when metadata.giftTier is present', async () => {
    jiraResponses(
      { status: 200, body: { issues: [] } },
      { status: 201, body: { id: '1', key: 'MONK-10' } },
    );
    const res = await handler(
      signedRequest(
        stripeEventPayload('checkout.session.completed', { ...META, giftTier: '15' }, 'paid', {
          customer: 'cus_test_9',
          customer_email: CUSTOMER_EMAIL,
          customer_details: { email: CUSTOMER_EMAIL },
        }),
      ),
    );
    expect(res.statusCode).toBe(200);
    const lines = descriptionLines();
    expect(lines).toContain('Gift discount: 15%');
    expect(lines.indexOf('Gift discount: 15%')).toBe(lines.indexOf('Marketing consent: true') + 1);
    const createBody = fetchMock.mock.calls[1]![1]?.body as string;
    expect(createBody).not.toContain(CUSTOMER_EMAIL);
    expect(logs.join('\n')).not.toContain(CUSTOMER_EMAIL);
  });

  it('ignores a malformed giftTier in metadata', async () => {
    jiraResponses(
      { status: 200, body: { issues: [] } },
      { status: 201, body: { id: '1', key: 'MONK-11' } },
    );
    await handler(signedRequest(stripeEventPayload('checkout.session.completed', { ...META, giftTier: '99' })));
    expect(descriptionLines().some((l) => l.startsWith('Gift discount'))).toBe(false);
  });

  it('takes the customer id from an expanded customer object', async () => {
    jiraResponses(
      { status: 200, body: { issues: [] } },
      { status: 201, body: { id: '1', key: 'MONK-8' } },
    );
    await handler(
      signedRequest(
        stripeEventPayload('checkout.session.completed', META, 'paid', {
          customer: { id: 'cus_expanded_1', object: 'customer', email: CUSTOMER_EMAIL },
        }),
      ),
    );
    expect(descriptionLines()).toContain('Stripe customer: cus_expanded_1');
  });

  it('never puts an email into Jira or the logs', async () => {
    jiraResponses(
      { status: 200, body: { issues: [] } },
      { status: 201, body: { id: '1', key: 'MONK-9' } },
    );
    const res = await handler(
      signedRequest(
        stripeEventPayload(
          'checkout.session.completed',
          // Unknown metadata keys are not copied to Jira, even if PII slipped into metadata.
          { ...META, email: CUSTOMER_EMAIL },
          'paid',
          {
            customer: 'cus_test_9',
            customer_email: CUSTOMER_EMAIL,
            customer_details: { email: CUSTOMER_EMAIL, name: 'Jane Doe' },
          },
        ),
      ),
    );
    expect(res.statusCode).toBe(200);
    const createBody = fetchMock.mock.calls[1]![1]?.body as string;
    expect(createBody).not.toContain(CUSTOMER_EMAIL);
    expect(createBody).not.toContain('jane.doe');
    expect(logs.join('\n')).not.toContain(CUSTOMER_EMAIL);
    expect(JSON.parse(createBody).fields.summary).toBe('New subscriber: capuchin, goals: stop_stealing, calm');
  });

  it('returns 500 when Jira fails, so Stripe retries', async () => {
    jiraResponses(
      { status: 200, body: { issues: [] } },
      { status: 500, body: { errorMessages: ['boom'] } },
    );
    const res = await handler(signedRequest(stripeEventPayload('checkout.session.completed', META)));
    expect(res.statusCode).toBe(500);
    expect(body(res)).toEqual({ error: 'internal' });
    expect(logged('jira.error')).toMatchObject({ level: 'error', eventId: 'evt_test_123', status: 500 });
    expect(logs.join('\n')).not.toContain('jira-t0k3n');
    // Lock released so Stripe's retry can claim it; never marked done.
    const [del] = commandsOf(DeleteItemCommand);
    expect(del!.input.Key).toEqual({ eventId: { S: 'evt_test_123' } });
    expect(commandsOf(UpdateItemCommand)).toHaveLength(0);
  });

  it('still returns 500 when releasing the lock after a Jira failure also fails', async () => {
    jiraResponses({ status: 503, body: {} });
    sendMock
      .mockResolvedValueOnce({}) // claim
      .mockRejectedValueOnce(new Error('dynamo down')); // release
    const res = await handler(signedRequest(stripeEventPayload('checkout.session.completed', META)));
    expect(res.statusCode).toBe(500);
    expect(logged('jira.error')).toBeDefined();
    expect(logged('idempotency.error')).toMatchObject({ op: 'release' });
  });

  it('returns 500 and logs idempotency.error when marking the lock done fails', async () => {
    jiraResponses(
      { status: 200, body: { issues: [] } },
      { status: 201, body: { id: '1', key: 'MONK-6' } },
    );
    sendMock
      .mockResolvedValueOnce({}) // claim
      .mockRejectedValueOnce(new Error('throttled')); // complete
    const res = await handler(signedRequest(stripeEventPayload('checkout.session.completed', META)));
    expect(res.statusCode).toBe(500);
    expect(logged('idempotency.error')).toMatchObject({ op: 'complete', issueKey: 'MONK-6' });
    // Not released: the issue exists, so the retry must go through the Jira label search.
    expect(commandsOf(DeleteItemCommand)).toHaveLength(0);
  });

  it('returns 500 when the Jira search itself fails (e.g. bad token → 401)', async () => {
    jiraResponses({ status: 401, body: { errorMessages: ['Unauthorized'] } });
    const res = await handler(signedRequest(stripeEventPayload('checkout.session.completed', META)));
    expect(res.statusCode).toBe(500);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(commandsOf(DeleteItemCommand)).toHaveLength(1);
  });

  it('returns 405 on GET', async () => {
    expect((await handler(makeEvent('GET'))).statusCode).toBe(405);
  });
});
