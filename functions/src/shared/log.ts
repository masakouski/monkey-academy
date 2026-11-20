export type LogLevel = 'debug' | 'info' | 'warn' | 'error';

export type LogFields = Record<string, unknown>;

/**
 * Structured JSON logger: one line per entry, `{ level, msg, ...fields }`.
 * CloudWatch Logs Insights can query these fields directly.
 *
 * Never pass secrets (API keys, signatures) or PII (emails) in `fields`.
 */
export function log(level: LogLevel, msg: string, fields: LogFields = {}): void {
  const entry = { level, msg, time: new Date().toISOString(), ...fields };
  const line = JSON.stringify(entry, errorReplacer);
  if (level === 'error') console.error(line);
  else if (level === 'warn') console.warn(line);
  else console.log(line);
}

/** `JSON.stringify(new Error())` yields `{}` — serialise name/message/stack instead. */
function errorReplacer(_key: string, value: unknown): unknown {
  if (value instanceof Error) {
    return { name: value.name, message: value.message, stack: value.stack };
  }
  return value;
}
