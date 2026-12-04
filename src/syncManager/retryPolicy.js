export const OUTBOX_RETRY_MS = 5_000

export function getOutboxRetryAt(now = Date.now()) {
  return now + OUTBOX_RETRY_MS
}
