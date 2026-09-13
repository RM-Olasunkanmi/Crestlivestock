import { randomUUID } from "node:crypto";

export type LogFields = Record<string, string | number | boolean | null | undefined>;

// One structured JSON line per event on stdout -- no logging dependency, no new database table
// (a table exists only for data the application itself needs to query back; these lines are for
// an operator/log aggregator, see docs/PRODUCTION_INFRASTRUCTURE_HANDOFF.md). Never pass a raw
// Error, password, hash, session token, signed URL or connection string as a field value.
export function logEvent(event: string, fields: LogFields = {}): void {
  console.log(JSON.stringify({ ts: new Date().toISOString(), event, ...fields }));
}

// A short id shown back to the user next to a generic error message and included in the matching
// log line, so a bug report ("it failed, ref abc12345") can be connected to one server log entry
// without a tracing system.
export function newRequestId(): string {
  return randomUUID().slice(0, 8);
}

function sanitizedErrorType(error: unknown): string {
  return error instanceof Error ? error.constructor.name : typeof error;
}

// For the catch-all branch of a server action's error handler, after every known/expected
// application error class has already been handled and shown its own safe message. Logs only the
// error's constructor name, never its message or stack -- an unexpected error can legitimately
// contain a connection string or file path in those fields.
export function logActionFailure(scope: string, error: unknown, fields: LogFields = {}): string {
  const requestId = newRequestId();
  logEvent("action_failed", { scope, requestId, errorType: sanitizedErrorType(error), ...fields });
  return requestId;
}
