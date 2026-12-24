import { canonicalJson } from "@wildcard/shared/src/relay-contract";

export type FlushAttempt = { error: string | null; transient: boolean };
export type FlushResult<T> = {
  synced: number;
  failed: number;
  pending: number;
  firstFailure: FlushAttempt | null;
  items: T[];
};

/** Uploads in order. A dead connection stops the run instead of waiting out one timeout per report.
 * `remove` may return false when a newer version of the same report was queued during the upload;
 * that version stays queued and still counts as pending. */
export async function flushQueue<T>(
  entries: T[],
  upload: (entry: T) => Promise<FlushAttempt>,
  remove: (entry: T) => Promise<boolean | void>,
): Promise<FlushResult<T>> {
  let synced = 0,
    failed = 0,
    removed = 0;
  let firstFailure: FlushAttempt | null = null;
  const items: T[] = [];
  for (const entry of entries) {
    const attempt = await upload(entry);
    if (attempt.error) {
      firstFailure ??= attempt;
      if (attempt.transient) break;
      failed += 1;
      items.push(entry);
      continue;
    }
    synced += 1;
    if ((await remove(entry)) !== false) removed += 1;
  }
  return { synced, failed, pending: entries.length - removed, firstFailure, items };
}

/** Errors where the request may have reached the server before the response was lost. */
export function isTransientUploadError(message: string) {
  return /abort|fetch|network|failed to fetch|offline|timed out|timeout/i.test(message);
}

type StoredShape = { id: string; status: string; payload: unknown };

/** A read-back only proves an interrupted upload landed when the server copy is the version that was sent. */
export function storedRowMatches(sent: StoredShape, stored: Partial<StoredShape> | null | undefined) {
  if (!stored || stored.id !== sent.id || stored.status !== sent.status) return false;
  try {
    // A JSON round trip drops undefined fields exactly as the upload request did.
    const asJson = (value: unknown) => canonicalJson(JSON.parse(JSON.stringify(value ?? null)));
    return asJson(stored.payload) === asJson(sent.payload);
  } catch {
    return false;
  }
}

/** Delete a queue item only if it is still the version that was uploaded. */
export function isSameQueuedVersion(
  current: { queued_at: string } | null | undefined,
  uploaded: { queued_at: string },
) {
  return Boolean(current && current.queued_at === uploaded.queued_at);
}
