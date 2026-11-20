import { describe, expect, it, vi } from 'vitest';
import { adfFromFields, createJiraClient, JiraError } from './jira.js';

function mockFetch(status: number, body: unknown) {
  return vi.fn(
    async (_url: string | URL | Request, _init?: RequestInit) =>
      new Response(body === undefined ? '' : JSON.stringify(body), { status }),
  );
}

const base = { baseUrl: 'https://example.atlassian.net/', email: 'bot@example.com', token: 't0k3n' };

describe('createJiraClient', () => {
  it('findIssueByLabel POSTs bounded JQL to /rest/api/3/search/jql with Basic auth', async () => {
    const fetch = mockFetch(200, { issues: [{ id: '10001', key: 'MONK-7' }], isLast: true });
    const jira = createJiraClient({ ...base, fetch });

    await expect(jira.findIssueByLabel('stripe-evt_1', { projectKey: 'MONK' })).resolves.toEqual({
      id: '10001',
      key: 'MONK-7',
    });

    const [url, init] = fetch.mock.calls[0]!;
    expect(url).toBe('https://example.atlassian.net/rest/api/3/search/jql');
    expect(init?.method).toBe('POST');
    const headers = init?.headers as Record<string, string>;
    expect(headers.authorization).toBe(
      `Basic ${Buffer.from('bot@example.com:t0k3n').toString('base64')}`,
    );
    expect(JSON.parse(init?.body as string)).toEqual({
      jql: 'project = "MONK" AND labels = "stripe-evt_1"',
      fields: ['summary'],
      maxResults: 1,
    });
  });

  it('findIssueByLabel returns null when nothing matches', async () => {
    const jira = createJiraClient({ ...base, fetch: mockFetch(200, { issues: [], isLast: true }) });
    await expect(jira.findIssueByLabel('stripe-evt_2')).resolves.toBeNull();
  });

  it('escapes quotes in JQL literals', async () => {
    const fetch = mockFetch(200, { issues: [] });
    await createJiraClient({ ...base, fetch }).findIssueByLabel('a"b\\c');
    expect(JSON.parse(fetch.mock.calls[0]![1]?.body as string).jql).toBe('labels = "a\\"b\\\\c"');
  });

  it('createIssue sends project/issuetype/summary/labels/ADF description', async () => {
    const fetch = mockFetch(201, { id: '10002', key: 'MONK-8', self: 'x' });
    const description = adfFromFields([['Species', 'capuchin']]);
    const issue = await createJiraClient({ ...base, fetch }).createIssue({
      projectKey: 'MONK',
      summary: 'New subscriber: capuchin, goals: calm',
      labels: ['stripe-evt_1'],
      description,
    });

    expect(issue).toEqual({ id: '10002', key: 'MONK-8' });
    const [url, init] = fetch.mock.calls[0]!;
    expect(url).toBe('https://example.atlassian.net/rest/api/3/issue');
    expect(JSON.parse(init?.body as string)).toEqual({
      fields: {
        project: { key: 'MONK' },
        issuetype: { name: 'Task' },
        summary: 'New subscriber: capuchin, goals: calm',
        labels: ['stripe-evt_1'],
        description,
      },
    });
  });

  it('throws JiraError with status and Jira error details on non-2xx', async () => {
    const fetch = mockFetch(400, { errorMessages: [], errors: { labels: 'bad' } });
    const err = await createJiraClient({ ...base, fetch })
      .createIssue({ projectKey: 'MONK', summary: 's', labels: [], description: adfFromFields([]) })
      .catch((e: unknown) => e);
    expect(err).toBeInstanceOf(JiraError);
    expect((err as JiraError).status).toBe(400);
    expect((err as JiraError).details).toEqual({ errorMessages: [], errors: { labels: 'bad' } });
    expect((err as JiraError).message).not.toContain('t0k3n');
  });
});

describe('adfFromFields', () => {
  it('builds doc → paragraph → text and never emits empty text nodes', () => {
    expect(adfFromFields([['Age', '']])).toEqual({
      type: 'doc',
      version: 1,
      content: [
        {
          type: 'paragraph',
          content: [
            { type: 'text', text: 'Age: ', marks: [{ type: 'strong' }] },
            { type: 'text', text: '—' },
          ],
        },
      ],
    });
  });
});
