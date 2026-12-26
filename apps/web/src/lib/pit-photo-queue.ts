"use client";

import { createClient } from "@/lib/supabase/client";
import { reportConnection } from "./connection";
import { flushQueue, isTransientUploadError, type FlushAttempt } from "./offline-queue-flush";
import { isAlreadyStored, photoStoragePath } from "./pit-photo-path";

export type QueuedPitPhoto = {
  id: string;
  organization_id: string;
  event_id: string;
  team_id: string;
  uploaded_by: string;
  name: string;
  type: string;
  file: Blob;
  queued_at: string;
};
export type PhotoSyncResult = { synced: number; failed: number; pending: number; message: string | null };

const databaseName = "hal9000-pit-photos";
const storeName = "photos";
const changedEvent = "hal9000:pit-photos-changed";
/** A photo is far larger than a report, so slow Wi-Fi gets longer before the attempt is given up. */
const uploadWaitMs = 60_000;

function openDatabase() {
  return new Promise<IDBDatabase>((resolve, reject) => {
    const request = window.indexedDB.open(databaseName, 1);
    request.onupgradeneeded = () => request.result.createObjectStore(storeName, { keyPath: "id" });
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error("Could not open local storage."));
  });
}

async function withStore<T>(mode: IDBTransactionMode, run: (store: IDBObjectStore) => IDBRequest<T> | void) {
  const database = await openDatabase();
  try {
    return await new Promise<T | undefined>((resolve, reject) => {
      const transaction = database.transaction(storeName, mode);
      const request = run(transaction.objectStore(storeName));
      transaction.oncomplete = () => resolve(request?.result);
      transaction.onerror = () => reject(transaction.error ?? new Error("Local storage failed."));
      transaction.onabort = () => reject(transaction.error ?? new Error("Local storage is full."));
    });
  } finally {
    database.close();
  }
}

export async function listQueuedPitPhotos() {
  const photos = (await withStore<QueuedPitPhoto[]>("readonly", (store) => store.getAll())) ?? [];
  return photos.sort((left, right) => left.queued_at.localeCompare(right.queued_at));
}

/** Saves every photo or none, so a full device can't keep half of what the scout chose. */
export async function savePitPhotos(photos: Omit<QueuedPitPhoto, "queued_at">[]) {
  const queued_at = new Date().toISOString();
  await withStore("readwrite", (store) => {
    for (const photo of photos) store.put({ ...photo, queued_at });
  });
  window.dispatchEvent(new Event(changedEvent));
}

async function removePitPhoto(id: string) {
  await withStore("readwrite", (store) => {
    store.delete(id);
  });
  window.dispatchEvent(new Event(changedEvent));
}

const refused = (error: string): FlushAttempt => ({ error, transient: false });
const unreachable = (error: string): FlushAttempt => ({ error, transient: true });

/** The ID and path were fixed when the photo was saved, so sending it again can't add a second copy. */
async function uploadPitPhoto(supabase: any, photo: QueuedPitPhoto): Promise<FlushAttempt> {
  const { data, error: sessionError } = await supabase.auth.getSession();
  if (!data?.session)
    return sessionError?.name === "AuthRetryableFetchError"
      ? unreachable("Could not reach the server.")
      : refused("Your sign-in ended. Sign in again to upload.");
  if (data.session.user.id !== photo.uploaded_by)
    return refused("These photos were saved by another account. Sign in as that person to upload them.");
  const path = photoStoragePath(photo);
  const { error: fileError } = await supabase.storage
    .from("pit-photos")
    .upload(path, photo.file, { contentType: photo.type || undefined, cacheControl: "3600" });
  if (fileError && !isAlreadyStored(fileError)) return attemptFrom(fileError);
  const { error } = await supabase.from("pit_photos").insert({
    id: photo.id,
    organization_id: photo.organization_id,
    event_id: photo.event_id,
    team_id: photo.team_id,
    storage_path: path,
    uploaded_by: photo.uploaded_by,
  });
  return error && !isAlreadyStored(error) ? attemptFrom(error) : { error: null, transient: false };
}

function attemptFrom(error: unknown): FlushAttempt {
  const message = String((error as { message?: unknown } | null)?.message || "Could not upload this photo.");
  return !navigator.onLine || isTransientUploadError(message) ? unreachable(message) : refused(message);
}

let activeSync: Promise<PhotoSyncResult> | null = null;
/** One run at a time. A call made during a run gets its own run after it, so photos saved meanwhile are included. */
export function syncQueuedPitPhotos(): Promise<PhotoSyncResult> {
  const run = activeSync ? activeSync.catch(() => undefined).then(runSync) : runSync();
  activeSync = run;
  const clear = () => {
    if (activeSync === run) activeSync = null;
  };
  run.then(clear, clear);
  return run;
}

async function runSync(): Promise<PhotoSyncResult> {
  const photos = await listQueuedPitPhotos();
  if (!photos.length || !navigator.onLine)
    return { synced: 0, failed: 0, pending: photos.length, message: null };
  const supabase = createClient();
  const result = await flushQueue(
    photos,
    async (photo) => {
      let timer = 0;
      const gaveUp = new Promise<FlushAttempt>((resolve) => {
        timer = window.setTimeout(() => resolve(unreachable("Upload timed out.")), uploadWaitMs);
      });
      const attempt = await Promise.race([uploadPitPhoto(supabase, photo).catch(attemptFrom), gaveUp]);
      window.clearTimeout(timer);
      reportConnection(!attempt.transient);
      return attempt;
    },
    (photo) => removePitPhoto(photo.id),
  );
  return {
    synced: result.synced,
    failed: result.failed,
    pending: result.pending,
    // A lost connection is already shown by the offline notice; only a refusal needs explaining.
    message: result.firstFailure && !result.firstFailure.transient ? result.firstFailure.error : null,
  };
}

export function onPitPhotosChanged(listener: () => void) {
  window.addEventListener(changedEvent, listener);
  return () => window.removeEventListener(changedEvent, listener);
}
