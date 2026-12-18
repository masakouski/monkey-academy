/**
 * Minimal Jira Cloud REST v3 client: just what the Stripe webhook needs.
 *
 * - Auth: Basic `base64(email:apiToken)` (https://id.atlassian.com/manage-profile/security/api-tokens).
 * - Search: `POST /rest/api/3/search/jql` ("enhanced JQL search"). The old `/rest/api/3/search`
 *   is marked "Currently being removed" in the v3 OpenAPI spec (changelog CHANGE-2046).
 * - Create: `POST /rest/api/3/issue`. In v3 `description` must be an ADF document, not a string.
 */

// --- Atlassian Document Format (subset) ------------------------------------------------

export type AdfText = { type: 'text'; text: string; marks?: Array<{ type: 'strong' }> };
export type AdfParagraph = { type: 'paragraph'; content: AdfText[] };
export type AdfDoc = { type: 'doc'; version: 1; content: AdfParagraph[] };

/** One paragraph per line; each line is `label: value` with the label in bold. */
export function adfFromFields(fields: Array<[label: string, value: string]>): AdfDoc {
  return {
    type: 'doc',
    version: 1,
    content: fields.map(([label, value]) => ({
      type: 'paragraph',
      content: [
        { type: 'text', text: `${label}: `, marks: [{ type: 'strong' }] },
        // ADF rejects empty text nodes, so always emit something.
        { type: 'text', text: value === '' ? '—' : value },
      ],
    })),
  };
}

/** Subscriber details from a Checkout Session (see docs/contracts.md). */
export type SubscriberInfo = {
  /** Session metadata as written by `checkout`; only the allow-listed keys below are used. */
  metadata: Record<string, string>;
  /** `session.customer` id; null when Stripe created no Customer. */
  customerId: string | null;
  checkoutSessionId: string;
  stripeEventId: string;
};

/**
 * Metadata key → Jira label. An allow-list on purpose: unknown metadata keys never reach Jira,
 * so PII added to metadata by mistake (e.g. an email) can't leak into the issue.
 */
const SUBSCRIBER_FIELDS: Array<[key: string, label: string]> = [
  ['name', 'Name'],
  ['monkey', 'Species'],
  ['sex', 'Sex'],
  ['age', 'Age'],
  ['temperament', 'Temperament'],
  ['problems', 'Problems'],
  ['goals', 'Goals'],
  ['dailyTime', 'Daily time'],
  ['consent', 'Marketing consent'],
];

/** `giftTier` metadata ("10"/"15"/"20") → "Gift discount: 15%". Anything else is ignored. */
const GIFT_TIER_RE = /^(10|15|20)$/;

/** Lists the metadata fields that are present, then the Stripe IDs. Never an email. */
export function buildSubscriberDescription(info: SubscriberInfo): AdfDoc {
  const fields: Array<[string, string]> = [];
  for (const [key, label] of SUBSCRIBER_FIELDS) {
    const value = Object.hasOwn(info.metadata, key) ? info.metadata[key] : undefined;
    if (value) fields.push([label, value]);
  }
  const giftTier = Object.hasOwn(info.metadata, 'giftTier') ? info.metadata.giftTier : undefined;
  if (giftTier && GIFT_TIER_RE.test(giftTier)) fields.push(['Gift discount', `${giftTier}%`]);
  fields.push(
    ['Stripe customer', info.customerId ?? ''],
    ['Stripe Checkout Session', info.checkoutSessionId],
    ['Stripe event', info.stripeEventId],
  );
  return adfFromFields(fields);
}

// --- Client ----------------------------------------------------------------------------

export type JiraClientOptions = {
  /** e.g. `https://your-site.atlassian.net` (trailing slash is fine). */
  baseUrl: string;
  email: string;
  token: string;
  /** Injectable for tests; defaults to global `fetch` (Node 22). */
  fetch?: typeof fetch;
};

export type JiraIssueRef = { id: string; key: string };

export type CreateIssueInput = {
  projectKey: string;
  summary: string;
  labels: string[];
  description: AdfDoc;
  /** Defaults to `Task`. */
  issueType?: string;
};

export type JiraClient = {
  /**
   * Returns the first issue carrying `label`, or `null`. Pass `projectKey` to bound the query
   * (the enhanced search requires a bounded JQL; a label clause alone also qualifies).
   */
  findIssueByLabel(label: string, opts?: { projectKey?: string }): Promise<JiraIssueRef | null>;
  createIssue(input: CreateIssueInput): Promise<JiraIssueRef>;
};

/**
 * Non-2xx from Jira. `details` holds Jira's `errorMessages`/`errors` (field validation),
 * which don't contain credentials; the request body is never included.
 */
export class JiraError extends Error {
  override readonly name = 'JiraError';
  constructor(
    message: string,
    readonly status: number,
    readonly details?: unknown,
  ) {
    super(message);
  }
}

export function createJiraClient(opts: JiraClientOptions): JiraClient {
  const baseUrl = opts.baseUrl.replace(/\/+$/, '');
  const doFetch = opts.fetch ?? fetch;
  const authorization = `Basic ${Buffer.from(`${opts.email}:${opts.token}`, 'utf8').toString('base64')}`;

  async function request<T>(path: string, body: unknown): Promise<T> {
    const res = await doFetch(`${baseUrl}${path}`, {
      method: 'POST',
      headers: {
        authorization,
        accept: 'application/json',
        'content-type': 'application/json',
      },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(5000),
    });
    const text = await res.text();
    const parsed: unknown = text ? safeJson(text) : undefined;
    if (!res.ok) {
      throw new JiraError(`Jira ${path} responded ${res.status}`, res.status, pickErrorDetails(parsed));
    }
    return parsed as T;
  }

  return {
    async findIssueByLabel(label, { projectKey } = {}) {
      const clauses = [`labels = ${jqlString(label)}`];
      if (projectKey) clauses.unshift(`project = ${jqlString(projectKey)}`);
      const data = await request<{ issues?: Array<{ id: string; key: string }> }>(
        '/rest/api/3/search/jql',
        { jql: clauses.join(' AND '), fields: ['summary'], maxResults: 1 },
      );
      const first = data?.issues?.[0];
      return first ? { id: first.id, key: first.key } : null;
    },

    async createIssue({ projectKey, summary, labels, description, issueType = 'Task' }) {
      const data = await request<{ id: string; key: string }>('/rest/api/3/issue', {
        fields: {
          project: { key: projectKey },
          issuetype: { name: issueType },
          summary,
          labels,
          description,
        },
      });
      if (!data?.key) throw new JiraError('Jira create issue returned no key', 502);
      return { id: data.id, key: data.key };
    },
  };
}

/** JQL string literal: double-quoted with `"` and `\` escaped. */
function jqlString(value: string): string {
  return `"${value.replace(/["\\]/g, (c) => `\\${c}`)}"`;
}

function safeJson(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return undefined;
  }
}

function pickErrorDetails(parsed: unknown): unknown {
  if (parsed && typeof parsed === 'object') {
    const { errorMessages, errors } = parsed as Record<string, unknown>;
    return { errorMessages, errors };
  }
  return undefined;
}
