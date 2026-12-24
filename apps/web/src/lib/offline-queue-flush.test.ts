import test from "node:test";
import assert from "node:assert/strict";
import {
  flushQueue,
  isSameQueuedVersion,
  isTransientUploadError,
  storedRowMatches,
} from "./offline-queue-flush";

test("uploads everything and removes it", async () => {
  const removed: number[] = [];
  const result = await flushQueue(
    [1, 2, 3],
    async () => ({ error: null, transient: false }),
    async (n) => {
      removed.push(n);
    },
  );
  assert.deepEqual(removed, [1, 2, 3]);
  assert.equal(result.synced, 3);
  assert.equal(result.pending, 0);
});
test("a dead connection stops at once and loses nothing", async () => {
  const tried: number[] = [],
    removed: number[] = [];
  const result = await flushQueue(
    [1, 2, 3, 4],
    async (n) => {
      tried.push(n);
      return n === 2 ? { error: "timed out", transient: true } : { error: null, transient: false };
    },
    async (n) => {
      removed.push(n);
    },
  );
  assert.deepEqual(tried, [1, 2]);
  assert.deepEqual(removed, [1]);
  assert.equal(result.pending, 3);
  assert.equal(result.firstFailure?.transient, true);
});
test("a refused report stays queued and does not block the others", async () => {
  const removed: number[] = [];
  const result = await flushQueue(
    [1, 2, 3],
    async (n) => (n === 1 ? { error: "rejected", transient: false } : { error: null, transient: false }),
    async (n) => {
      removed.push(n);
    },
  );
  assert.deepEqual(removed, [2, 3]);
  assert.equal(result.failed, 1);
  assert.equal(result.pending, 1);
  assert.deepEqual(result.items, [1]);
});
test("a newer version queued during upload stays queued and pending", async () => {
  const result = await flushQueue(
    [1, 2],
    async () => ({ error: null, transient: false }),
    async (n) => n !== 1,
  );
  assert.equal(result.synced, 2);
  assert.equal(result.pending, 1);
  assert.equal(result.failed, 0);
});
test("queue items are deleted only when they are still the uploaded version", () => {
  assert.equal(
    isSameQueuedVersion({ queued_at: "2026-11-03T10:00:00.000Z" }, { queued_at: "2026-11-03T10:00:00.000Z" }),
    true,
  );
  assert.equal(
    isSameQueuedVersion({ queued_at: "2026-11-03T10:00:05.000Z" }, { queued_at: "2026-11-03T10:00:00.000Z" }),
    false,
  );
  assert.equal(isSameQueuedVersion(null, { queued_at: "2026-11-03T10:00:00.000Z" }), false);
});
test("only transport failures are treated as transient", () => {
  for (const message of [
    "AbortError: signal is aborted",
    "TypeError: Failed to fetch",
    "NetworkError when attempting to fetch resource.",
    "Upload timed out",
  ])
    assert.equal(isTransientUploadError(message), true, message);
  for (const message of [
    'new row violates row-level security policy for table "scouting_entries"',
    'violates check constraint "scouting_entries_check"',
    "duplicate key value",
  ])
    assert.equal(isTransientUploadError(message), false, message);
});
test("a read-back counts as stored only when status and payload match what was sent", () => {
  const sent = {
    id: "a",
    status: "submitted",
    payload: { fouls: 1, auto: { shoot: 2, ferry: 0 }, starting_spot: undefined },
  };
  assert.equal(
    storedRowMatches(sent, {
      id: "a",
      status: "submitted",
      payload: { auto: { ferry: 0, shoot: 2 }, fouls: 1 },
    }),
    true,
  );
  assert.equal(
    storedRowMatches(sent, { id: "a", status: "draft", payload: { fouls: 1, auto: { shoot: 2, ferry: 0 } } }),
    false,
  );
  assert.equal(
    storedRowMatches(sent, {
      id: "a",
      status: "submitted",
      payload: { fouls: 0, auto: { shoot: 2, ferry: 0 } },
    }),
    false,
  );
  assert.equal(storedRowMatches(sent, { id: "b", status: "submitted", payload: sent.payload }), false);
  assert.equal(storedRowMatches(sent, null), false);
});
