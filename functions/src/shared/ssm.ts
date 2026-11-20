import { GetParameterCommand, SSMClient } from '@aws-sdk/client-ssm';

// Created once per execution environment (cold start) and reused across invocations.
const client = new SSMClient({});

// Module-level cache: each parameter is fetched at most once per cold start.
// We cache the Promise (not the value) so concurrent callers share a single request.
const cache = new Map<string, Promise<string>>();

/**
 * Reads a SecureString parameter from SSM Parameter Store (decrypted) and caches it
 * for the lifetime of the execution environment.
 *
 * @param paramName parameter *name* (e.g. `/monkey-academy/dev/stripe-secret-key`),
 *                  which is what Lambda env vars hold — never the secret itself.
 */
export function getSecret(paramName: string): Promise<string> {
  const cached = cache.get(paramName);
  if (cached) return cached;

  const pending = fetchParameter(paramName);
  cache.set(paramName, pending);
  // Don't cache failures — let the next invocation retry.
  pending.catch(() => cache.delete(paramName));
  return pending;
}

async function fetchParameter(paramName: string): Promise<string> {
  const res = await client.send(
    new GetParameterCommand({ Name: paramName, WithDecryption: true }),
  );
  const value = res.Parameter?.Value;
  if (!value) throw new Error(`SSM parameter ${paramName} is empty or missing`);
  return value;
}

/** Test helper: clears the cold-start cache. */
export function __resetSecretCache(): void {
  cache.clear();
}
