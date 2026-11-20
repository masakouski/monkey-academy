import {
  DeleteItemCommand,
  GetItemCommand,
  PutItemCommand,
  UpdateItemCommand,
  type DynamoDBClient,
} from '@aws-sdk/client-dynamodb';

/**
 * Per-event idempotency lock in DynamoDB (table: partition key `eventId`, TTL on `expiresAt`).
 *
 * Item: `{ eventId: S, status: 'processing' | 'done', lockedAt: N (epoch ms), issueKey?: S, expiresAt: N (epoch s) }`
 *
 * - `claim` takes the lock with a conditional PutItem. A `processing` lock older than
 *   `STALE_LOCK_MS` is treated as abandoned (e.g. the Lambda timed out) and can be re-claimed.
 * - `complete` marks the event `done` and stores the Jira issue key.
 * - `release` drops a `processing` lock after a failure so Stripe's retry can claim it again.
 */

export const STALE_LOCK_MS = 5 * 60 * 1000;
export const TTL_SECONDS = 30 * 24 * 60 * 60;

export type ClaimResult =
  | { status: 'claimed' }
  | { status: 'done'; issueKey?: string }
  | { status: 'in_progress' };

export type IdempotencyStore = {
  claim(eventId: string): Promise<ClaimResult>;
  complete(eventId: string, issueKey: string): Promise<void>;
  release(eventId: string): Promise<void>;
};

export type IdempotencyOptions = {
  client: DynamoDBClient;
  tableName: string;
  /** Injectable clock for tests (epoch ms). */
  now?: () => number;
};

const STATUS = { processing: 'processing', done: 'done' } as const;

function isConditionalCheckFailed(err: unknown): boolean {
  return err instanceof Error && err.name === 'ConditionalCheckFailedException';
}

export function createIdempotencyStore({
  client,
  tableName,
  now = Date.now,
}: IdempotencyOptions): IdempotencyStore {
  const key = (eventId: string) => ({ eventId: { S: eventId } });

  return {
    async claim(eventId) {
      const nowMs = now();
      try {
        await client.send(
          new PutItemCommand({
            TableName: tableName,
            Item: {
              ...key(eventId),
              status: { S: STATUS.processing },
              lockedAt: { N: String(nowMs) },
              expiresAt: { N: String(Math.floor(nowMs / 1000) + TTL_SECONDS) },
            },
            ConditionExpression:
              'attribute_not_exists(eventId) OR (#s = :processing AND lockedAt < :staleBefore)',
            // `status` is a DynamoDB reserved word.
            ExpressionAttributeNames: { '#s': 'status' },
            ExpressionAttributeValues: {
              ':processing': { S: STATUS.processing },
              ':staleBefore': { N: String(nowMs - STALE_LOCK_MS) },
            },
          }),
        );
        return { status: 'claimed' };
      } catch (err) {
        if (!isConditionalCheckFailed(err)) throw err;
      }

      // Someone else holds (or finished) this event. Strongly consistent read so a
      // just-completed item is seen as `done`.
      const res = await client.send(
        new GetItemCommand({ TableName: tableName, Key: key(eventId), ConsistentRead: true }),
      );
      if (res.Item?.status?.S === STATUS.done) {
        const issueKey = res.Item.issueKey?.S;
        return issueKey ? { status: 'done', issueKey } : { status: 'done' };
      }
      // Still processing — or released between our Put and Get. Either way the caller
      // answers 409 and Stripe retries later.
      return { status: 'in_progress' };
    },

    async complete(eventId, issueKey) {
      await client.send(
        new UpdateItemCommand({
          TableName: tableName,
          Key: key(eventId),
          // Unconditional upsert; if_not_exists keeps a TTL on the item even if it was
          // somehow missing (UpdateItem creates it).
          UpdateExpression:
            'SET #s = :done, issueKey = :issueKey, expiresAt = if_not_exists(expiresAt, :expiresAt)',
          ExpressionAttributeNames: { '#s': 'status' },
          ExpressionAttributeValues: {
            ':done': { S: STATUS.done },
            ':issueKey': { S: issueKey },
            ':expiresAt': { N: String(Math.floor(now() / 1000) + TTL_SECONDS) },
          },
        }),
      );
    },

    async release(eventId) {
      try {
        await client.send(
          new DeleteItemCommand({
            TableName: tableName,
            Key: key(eventId),
            ConditionExpression: '#s = :processing',
            ExpressionAttributeNames: { '#s': 'status' },
            ExpressionAttributeValues: { ':processing': { S: STATUS.processing } },
          }),
        );
      } catch (err) {
        // Already done or gone — nothing to release.
        if (!isConditionalCheckFailed(err)) throw err;
      }
    },
  };
}
