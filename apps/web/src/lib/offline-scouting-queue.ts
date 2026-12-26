"use client";

import { createClient } from "@/lib/supabase/client";
import type { QrReport } from "@wildcard/shared/src/qr-batch";
import { canonicalJson } from "@wildcard/shared/src/relay-contract";
import { reportConnection } from "./connection";
import {
  flushQueue,
  isSameQueuedVersion,
  isTransientUploadError,
  storedRowMatches,
} from "./offline-queue-flush";

export type QueuedScoutingEntry = {
  id: string;
  organization_id: string;
  event_id: string;
  team_id: string;
  match_id: string | null;
  assignment_id: string | null;
  scout_user_id: string;
  entry_type: "match" | "pit" | "pre_scout";
  form_version: number;
  payload: Record<string, unknown>;
  status: "draft" | "submitted";
  submitted_at: string | null;
  queued_at: string;
};

const databaseName = "hal9000-offline";
const storeName = "scouting-entry-queue";
const receiptStoreName = "qr-receipts";
const queueChangedEvent = "hal9000:offline-queue-changed";
const lastSyncKey = "hal9000:last-successful-sync";
const uploadTimeoutMs = 8_000;
const sessionTimeoutMs = 10_000;
/** How long a scout waits before the saved copy is good enough to move on. */
const saveWaitMs = 5_000;
const readBackTimeoutMs = 5_000;

type UploadAttempt = {
  error: string | null;
  timedOut: boolean;
  transient: boolean;
};

export type QueuedSyncResult = {
  synced: number;
  failed: number;
  pending: number;
  failureMessage: string | null;
};

function openDatabase() {
  return new Promise<IDBDatabase>((resolve, reject) => {
    const request = window.indexedDB.open(databaseName, 2);
    request.onupgradeneeded = () => {
      const database = request.result;
      if (!database.objectStoreNames.contains(storeName))
        database.createObjectStore(storeName, { keyPath: "id" });
      if (!database.objectStoreNames.contains(receiptStoreName)) database.createObjectStore(receiptStoreName);
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error("Could not open local storage."));
  });
}

function requestValue<T>(request: IDBRequest<T>) {
  return new Promise<T>((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error("Local storage request failed."));
  });
}

function transactionDone(transaction: IDBTransaction) {
  return new Promise<void>((resolve, reject) => {
    transaction.oncomplete = () => resolve();
    transaction.onerror = () => reject(transaction.error ?? new Error("Local storage transaction failed."));
    transaction.onabort = () =>
      reject(transaction.error ?? new Error("Local storage transaction was cancelled."));
  });
}

function notifyQueueChanged() {
  window.dispatchEvent(new Event(queueChangedEvent));
}

export async function listQueuedScoutingEntries() {
  const database = await openDatabase();
  const transaction = database.transaction(storeName, "readonly");
  const entries = await requestValue(
    transaction.objectStore(storeName).getAll() as IDBRequest<QueuedScoutingEntry[]>,
  );
  await transactionDone(transaction);
  database.close();
  return entries.sort((left, right) => right.queued_at.localeCompare(left.queued_at));
}

async function putQueuedEntry(entry: Omit<QueuedScoutingEntry, "queued_at">) {
  const queuedAt = new Date().toISOString();
  const database = await openDatabase();
  const transaction = database.transaction(storeName, "readwrite");
  transaction.objectStore(storeName).put({ ...entry, queued_at: queuedAt });
  await transactionDone(transaction);
  database.close();
  return queuedAt;
}

export async function getQueuedScoutingEntry(id: string) {
  const database = await openDatabase();
  const transaction = database.transaction(storeName, "readonly");
  const entry = await requestValue(
    transaction.objectStore(storeName).get(id) as IDBRequest<QueuedScoutingEntry | undefined>,
  );
  await transactionDone(transaction);
  database.close();
  return entry ?? null;
}

/** With `uploadedQueuedAt`, the item is deleted only if it is still that queued
 * version; a newer save made during the upload stays queued. Returns whether it was removed. */
export async function removeQueuedScoutingEntry(id: string, uploadedQueuedAt?: string) {
  const database = await openDatabase();
  const transaction = database.transaction(storeName, "readwrite");
  const store = transaction.objectStore(storeName);
  let removed = true;
  if (uploadedQueuedAt === undefined) store.delete(id);
  else {
    const current = await requestValue(store.get(id) as IDBRequest<QueuedScoutingEntry | undefined>);
    removed = isSameQueuedVersion(current, { queued_at: uploadedQueuedAt });
    if (removed) store.delete(id);
  }
  await transactionDone(transaction);
  database.close();
  notifyQueueChanged();
  return removed;
}

export function getLastSuccessfulSync() {
  return window.localStorage.getItem(lastSyncKey);
}

function getErrorMessage(error: unknown) {
  if (error instanceof Error) return error.message || "Could not upload this report.";
  if (error && typeof error === "object") {
    const message = (error as { message?: unknown }).message;
    if (typeof message === "string" && message.trim()) return message;
  }
  return typeof error === "string" && error.trim() ? error : "Could not upload this report.";
}

/** A request can reach Supabase just before its response is interrupted. Since
 * report IDs are created client-side, a read-back makes that outcome safely
 * distinguishable from a failed write without creating a duplicate report.
 * Only used after transport errors, and only trusted when the stored row is
 * the version that was sent, so refusals (RLS, constraints) are never hidden. */
async function entryWasStored(supabase: any, entry: Omit<QueuedScoutingEntry, "queued_at">) {
  const controller = new AbortController();
  const timeout = window.setTimeout(() => controller.abort(), readBackTimeoutMs);
  try {
    const { data, error } = await supabase
      .from("scouting_entries")
      .select("id,status,payload")
      .eq("id", entry.id)
      .abortSignal(controller.signal)
      .maybeSingle();
    return !error && storedRowMatches(entry, data);
  } catch {
    return false;
  } finally {
    window.clearTimeout(timeout);
  }
}

/** Without a usable sign-in the client would quietly send the report as a signed-out visitor, and the
 * server's refusal would look like a problem with the report. */
async function checkSignIn(supabase: any): Promise<UploadAttempt | null> {
  const result = await Promise.race([
    supabase.auth.getSession(),
    new Promise<null>((resolve) => window.setTimeout(resolve, sessionTimeoutMs, null)),
  ]);
  if (!result) return { error: "Sign-in check timed out", timedOut: true, transient: true };
  if (result.data?.session) return null;
  if (result.error?.name === "AuthRetryableFetchError")
    return { error: getErrorMessage(result.error), timedOut: false, transient: true };
  return { error: "your sign-in ended; sign in again", timedOut: false, transient: false };
}

async function upsertScoutingEntry(
  supabase: any,
  entry: Omit<QueuedScoutingEntry, "queued_at">,
): Promise<UploadAttempt> {
  const controller = new AbortController();
  let timedOut = false;
  const signIn = await checkSignIn(supabase);
  if (signIn) return signIn;
  const timeout = window.setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, uploadTimeoutMs);

  try {
    const { error } = await supabase
      .from("scouting_entries")
      .upsert(entry, { onConflict: "id" })
      .abortSignal(controller.signal);
    if (!error) return { error: null, timedOut: false, transient: false };
    return await failedUpload(supabase, entry, getErrorMessage(error), timedOut);
  } catch (error) {
    return await failedUpload(supabase, entry, getErrorMessage(error), timedOut);
  } finally {
    window.clearTimeout(timeout);
  }
}

async function failedUpload(
  supabase: any,
  entry: Omit<QueuedScoutingEntry, "queued_at">,
  message: string,
  timedOut: boolean,
): Promise<UploadAttempt> {
  const transient = timedOut || isTransientUploadError(message);
  if (transient && (await entryWasStored(supabase, entry)))
    return { error: null, timedOut: false, transient: false };
  return { error: message, timedOut, transient };
}

function syncFailureMessage(attempt: UploadAttempt) {
  if (attempt.timedOut) return "Upload timed out. Check the connection and retry.";
  if (attempt.transient) return "Could not reach the server. Check the connection and retry.";
  return `The server refused a report (${attempt.error ?? "unknown error"}). It stays saved on this device.`;
}

let activeSync: Promise<QueuedSyncResult> | null = null;
export function syncQueuedScoutingEntries(): Promise<QueuedSyncResult> {
  // The banner and the panel can both ask at once; one run is enough.
  activeSync ??= runQueuedSync().finally(() => {
    activeSync = null;
  });
  return activeSync;
}

async function runQueuedSync(): Promise<QueuedSyncResult> {
  const entries = await listQueuedScoutingEntries();
  if (!navigator.onLine) {
    return {
      synced: 0,
      failed: 0,
      pending: entries.length,
      failureMessage: "You are offline. Reports remain saved on this device.",
    };
  }

  const supabase: any = createClient();
  let failureMessage: string | null = null;
  const result = await flushQueue(
    entries,
    async ({ queued_at: _queuedAt, ...entry }) => {
      const attempt = await upsertScoutingEntry(supabase, entry);
      reportConnection(!attempt.transient);
      if (attempt.error) failureMessage ??= syncFailureMessage(attempt);
      return { error: attempt.error, transient: attempt.transient };
    },
    (entry) => removeQueuedScoutingEntry(entry.id, entry.queued_at),
  );
  if (result.synced > 0) window.localStorage.setItem(lastSyncKey, new Date().toISOString());
  return { synced: result.synced, failed: result.failed, pending: result.pending, failureMessage };
}

export type SaveResult = { outcome: "uploaded" | "queued" | "refused"; error: string | null };

/** Saves on this device before any request, so closing the page, a dead battery or bad Wi-Fi can't lose
 * the report. The copy is removed once the server has it. A slow upload is left to finish on its own
 * while the scout moves on; sending the same ID twice is safe. */
export async function saveScoutingEntry(entry: Omit<QueuedScoutingEntry, "queued_at">): Promise<SaveResult> {
  // Private browsing can block storage; the upload is then the only copy, so wait for it.
  const queuedAt = await putQueuedEntry(entry).catch(() => null);
  if (!navigator.onLine) {
    if (!queuedAt) throw new Error("this browser can't store reports and there is no connection");
    notifyQueueChanged();
    return { outcome: "queued", error: null };
  }
  const upload = upsertScoutingEntry(createClient(), entry).then(async (attempt) => {
    reportConnection(!attempt.transient);
    // A failed cleanup only means the queue sends the same ID again later.
    if (!attempt.error && queuedAt)
      await removeQueuedScoutingEntry(entry.id, queuedAt).catch(() => undefined);
    return attempt;
  });
  const attempt = queuedAt
    ? await Promise.race([
        upload,
        new Promise<null>((resolve) => window.setTimeout(resolve, saveWaitMs, null)),
      ])
    : await upload;
  if (attempt && !attempt.error) return { outcome: "uploaded", error: null };
  if (!queuedAt) throw new Error(attempt?.error ?? "the upload failed");
  notifyQueueChanged();
  if (attempt && !attempt.transient) return { outcome: "refused", error: syncFailureMessage(attempt) };
  return { outcome: "queued", error: null };
}

export function onOfflineQueueChanged(listener: () => void) {
  window.addEventListener(queueChangedEvent, listener);
  return () => window.removeEventListener(queueChangedEvent, listener);
}

export type QrReceipt = QrReport & { received_at: string; uploaded_at: string | null };

export async function listQrReceipts() {
  const database = await openDatabase();
  const transaction = database.transaction(receiptStoreName, "readonly");
  const receipts = await requestValue(
    transaction.objectStore(receiptStoreName).getAll() as IDBRequest<QrReceipt[]>,
  );
  await transactionDone(transaction);
  database.close();
  return receipts.sort((left, right) => right.received_at.localeCompare(left.received_at));
}

/** Repeat-safe by report ID and revision: a replay changes nothing and a conflict keeps the saved copy. */
export async function saveQrReceipts(reports: QrReport[]) {
  const database = await openDatabase();
  const transaction = database.transaction(receiptStoreName, "readwrite");
  const store = transaction.objectStore(receiptStoreName);
  const summary = { saved: 0, alreadyHere: 0, conflicts: [] as string[] };
  await Promise.all(
    reports.map(async (report) => {
      const existing = await requestValue(store.get(report.entry.id) as IDBRequest<QrReceipt | undefined>);
      if (existing && existing.revision > report.revision) {
        summary.alreadyHere += 1;
        return;
      }
      if (existing && existing.revision === report.revision) {
        if (canonicalJson(existing.entry) !== canonicalJson(report.entry)) {
          summary.conflicts.push("A different version of a report is already here. The saved copy was kept.");
          return;
        }
        if (existing.uploaded_at || !report.proof || existing.proof) {
          summary.alreadyHere += 1;
          return;
        }
      }
      store.put(
        { ...report, received_at: new Date().toISOString(), uploaded_at: null } satisfies QrReceipt,
        report.entry.id,
      );
      summary.saved += 1;
    }),
  );
  await transactionDone(transaction);
  database.close();
  return summary;
}

export async function markQrReceiptUploaded(id: string) {
  const database = await openDatabase();
  const transaction = database.transaction(receiptStoreName, "readwrite");
  const store = transaction.objectStore(receiptStoreName);
  const existing = await requestValue(store.get(id) as IDBRequest<QrReceipt | undefined>);
  if (existing) store.put({ ...existing, uploaded_at: new Date().toISOString() }, id);
  await transactionDone(transaction);
  database.close();
}
