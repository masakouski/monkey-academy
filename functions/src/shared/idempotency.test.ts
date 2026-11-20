import {
  ConditionalCheckFailedException,
  DeleteItemCommand,
  GetItemCommand,
  PutItemCommand,
  UpdateItemCommand,
  type DynamoDBClient,
} from '@aws-sdk/client-dynamodb';
import { describe, expect, it, vi } from 'vitest';
import { createIdempotencyStore, STALE_LOCK_MS, TTL_SECONDS } from './idempotency.js';

const NOW = 1_800_000_000_000; // epoch ms
const TABLE = 'processed-events-test';

function ccf() {
  return new ConditionalCheckFailedException({ message: 'The conditional request failed', $metadata: {} });
}

function setup(...results: Array<unknown | Error>) {
  const send = vi.fn();
  for (const r of results) {
    if (r instanceof Error) send.mockRejectedValueOnce(r);
    else send.mockResolvedValueOnce(r);
  }
  const store = createIdempotencyStore({
    client: { send } as unknown as DynamoDBClient,
    tableName: TABLE,
    now: () => NOW,
  });
  return { send, store };
}

describe('claim', () => {
  it('claims a new event with a conditional PutItem (processing, lockedAt, 30-day TTL)', async () => {
    const { send, store } = setup({});
    await expect(store.claim('evt_1')).resolves.toEqual({ status: 'claimed' });

    expect(send).toHaveBeenCalledTimes(1);
    const cmd = send.mock.calls[0]![0];
    expect(cmd).toBeInstanceOf(PutItemCommand);
    expect(cmd.input).toEqual({
      TableName: TABLE,
      Item: {
        eventId: { S: 'evt_1' },
        status: { S: 'processing' },
        lockedAt: { N: String(NOW) },
        expiresAt: { N: String(NOW / 1000 + TTL_SECONDS) },
      },
      ConditionExpression:
        'attribute_not_exists(eventId) OR (#s = :processing AND lockedAt < :staleBefore)',
      ExpressionAttributeNames: { '#s': 'status' },
      ExpressionAttributeValues: {
        ':processing': { S: 'processing' },
        ':staleBefore': { N: String(NOW - STALE_LOCK_MS) },
      },
    });
  });

  it('re-claims a stale processing lock (the condition admits lockedAt < now - 5 min)', async () => {
    // DynamoDB evaluates the condition server-side; a stale lock passes it, so PutItem succeeds.
    const { send, store } = setup({});
    await expect(store.claim('evt_stale')).resolves.toEqual({ status: 'claimed' });
    const { ExpressionAttributeValues } = send.mock.calls[0]![0].input;
    expect(Number(ExpressionAttributeValues[':staleBefore'].N)).toBe(NOW - 5 * 60 * 1000);
  });

  it('returns done with the issue key when the event was already processed', async () => {
    const { send, store } = setup(ccf(), {
      Item: { eventId: { S: 'evt_1' }, status: { S: 'done' }, issueKey: { S: 'MONK-7' } },
    });
    await expect(store.claim('evt_1')).resolves.toEqual({ status: 'done', issueKey: 'MONK-7' });
    const get = send.mock.calls[1]![0];
    expect(get).toBeInstanceOf(GetItemCommand);
    expect(get.input).toEqual({ TableName: TABLE, Key: { eventId: { S: 'evt_1' } }, ConsistentRead: true });
  });

  it('returns in_progress when a fresh processing lock is held', async () => {
    const { store } = setup(ccf(), {
      Item: { eventId: { S: 'evt_1' }, status: { S: 'processing' }, lockedAt: { N: String(NOW - 1000) } },
    });
    await expect(store.claim('evt_1')).resolves.toEqual({ status: 'in_progress' });
  });

  it('returns in_progress when the item vanished between Put and Get', async () => {
    const { store } = setup(ccf(), {});
    await expect(store.claim('evt_1')).resolves.toEqual({ status: 'in_progress' });
  });

  it('propagates other DynamoDB errors', async () => {
    const { send, store } = setup(new Error('ProvisionedThroughputExceeded'));
    await expect(store.claim('evt_1')).rejects.toThrow('ProvisionedThroughputExceeded');
    expect(send).toHaveBeenCalledTimes(1);
  });
});

describe('complete', () => {
  it('sets status = done and issueKey with UpdateItem', async () => {
    const { send, store } = setup({});
    await store.complete('evt_1', 'MONK-42');
    const cmd = send.mock.calls[0]![0];
    expect(cmd).toBeInstanceOf(UpdateItemCommand);
    expect(cmd.input).toMatchObject({
      TableName: TABLE,
      Key: { eventId: { S: 'evt_1' } },
      UpdateExpression: expect.stringContaining('SET #s = :done, issueKey = :issueKey'),
      ExpressionAttributeNames: { '#s': 'status' },
      ExpressionAttributeValues: { ':done': { S: 'done' }, ':issueKey': { S: 'MONK-42' } },
    });
  });
});

describe('release', () => {
  it('deletes the item only while it is still processing', async () => {
    const { send, store } = setup({});
    await store.release('evt_1');
    const cmd = send.mock.calls[0]![0];
    expect(cmd).toBeInstanceOf(DeleteItemCommand);
    expect(cmd.input).toEqual({
      TableName: TABLE,
      Key: { eventId: { S: 'evt_1' } },
      ConditionExpression: '#s = :processing',
      ExpressionAttributeNames: { '#s': 'status' },
      ExpressionAttributeValues: { ':processing': { S: 'processing' } },
    });
  });

  it('ignores ConditionalCheckFailed (already done or gone)', async () => {
    const { store } = setup(ccf());
    await expect(store.release('evt_1')).resolves.toBeUndefined();
  });

  it('propagates other errors', async () => {
    const { store } = setup(new Error('network'));
    await expect(store.release('evt_1')).rejects.toThrow('network');
  });
});

/**
 * Tiny in-memory stand-in for the table that evaluates exactly the condition expressions
 * idempotency.ts uses (asserted verbatim above), so the lock lifecycle can be tested end to end.
 */
function fakeTable() {
  type Item = Record<string, { S?: string; N?: string }>;
  const items = new Map<string, Item>();
  const send = vi.fn(async (cmd: unknown) => {
    if (cmd instanceof PutItemCommand) {
      const item = cmd.input.Item as Item;
      const id = item.eventId!.S!;
      const cur = items.get(id);
      const staleBefore = Number(cmd.input.ExpressionAttributeValues![':staleBefore']!.N);
      const ok = !cur || (cur.status?.S === 'processing' && Number(cur.lockedAt?.N) < staleBefore);
      if (!ok) throw ccf();
      items.set(id, item);
      return {};
    }
    if (cmd instanceof GetItemCommand) {
      const item = items.get(cmd.input.Key!.eventId!.S!);
      return item ? { Item: item } : {};
    }
    if (cmd instanceof UpdateItemCommand) {
      const id = cmd.input.Key!.eventId!.S!;
      const v = cmd.input.ExpressionAttributeValues!;
      items.set(id, { ...items.get(id), eventId: { S: id }, status: v[':done']!, issueKey: v[':issueKey']! });
      return {};
    }
    if (cmd instanceof DeleteItemCommand) {
      const id = cmd.input.Key!.eventId!.S!;
      if (items.get(id)?.status?.S !== 'processing') throw ccf();
      items.delete(id);
      return {};
    }
    throw new Error('unexpected command');
  });
  return { send, items };
}

describe('lock lifecycle (in-memory table)', () => {
  it('blocks a concurrent claim, re-claims after 5 minutes, then reports done', async () => {
    const { send } = fakeTable();
    let now = NOW;
    const store = createIdempotencyStore({
      client: { send } as unknown as DynamoDBClient,
      tableName: TABLE,
      now: () => now,
    });

    await expect(store.claim('evt_1')).resolves.toEqual({ status: 'claimed' });
    await expect(store.claim('evt_1')).resolves.toEqual({ status: 'in_progress' });

    now += STALE_LOCK_MS; // exactly 5 min: not yet stale (strict <)
    await expect(store.claim('evt_1')).resolves.toEqual({ status: 'in_progress' });

    now += 1;
    await expect(store.claim('evt_1')).resolves.toEqual({ status: 'claimed' });

    await store.complete('evt_1', 'MONK-9');
    await expect(store.claim('evt_1')).resolves.toEqual({ status: 'done', issueKey: 'MONK-9' });

    // A done item is never released or re-claimed, even when "stale".
    await store.release('evt_1');
    now += 60 * STALE_LOCK_MS;
    await expect(store.claim('evt_1')).resolves.toEqual({ status: 'done', issueKey: 'MONK-9' });
  });

  it('release lets the next delivery claim immediately', async () => {
    const { send } = fakeTable();
    const store = createIdempotencyStore({
      client: { send } as unknown as DynamoDBClient,
      tableName: TABLE,
      now: () => NOW,
    });
    await store.claim('evt_2');
    await store.release('evt_2');
    await expect(store.claim('evt_2')).resolves.toEqual({ status: 'claimed' });
  });
});
