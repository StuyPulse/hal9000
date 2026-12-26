"use client";

import { CloudOff, RefreshCw, X } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { useIsOffline } from "@/lib/connection";
import {
  listQueuedScoutingEntries,
  onOfflineQueueChanged,
  syncQueuedScoutingEntries,
} from "@/lib/offline-scouting-queue";
import { listQueuedPitPhotos, onPitPhotosChanged, syncQueuedPitPhotos } from "@/lib/pit-photo-queue";

export function OfflineSupport() {
  const offline = useIsOffline();
  const [reports, setReports] = useState(0);
  const [photos, setPhotos] = useState(0);
  const pending = reports + photos;
  const pendingRef = useRef(0);
  const [syncing, setSyncing] = useState(false);
  const [syncMessage, setSyncMessage] = useState<string | null>(null);
  const [queueKey, setQueueKey] = useState("");
  const [dismissedKey, setDismissedKey] = useState<string | null>(null);
  const refreshPending = useCallback(async () => {
    const [entries, pitPhotos] = await Promise.all([
      listQueuedScoutingEntries(),
      listQueuedPitPhotos().catch(() => []),
    ]);
    setReports(entries.length);
    setPhotos(pitPhotos.length);
    pendingRef.current = entries.length + pitPhotos.length;
    setQueueKey(
      [...entries, ...pitPhotos]
        .map((entry) => entry.id)
        .sort()
        .join(","),
    );
  }, []);

  const sync = useCallback(async () => {
    if (syncing || !navigator.onLine) return;
    setSyncing(true);
    try {
      // Reports are small and matter most, so they go before photos.
      const result = await syncQueuedScoutingEntries();
      const photoResult = await syncQueuedPitPhotos();
      setSyncMessage(result.failed ? result.failureMessage : photoResult.message);
    } finally {
      await refreshPending();
      setSyncing(false);
    }
  }, [refreshPending, syncing]);

  useEffect(() => {
    const initialRefresh = window.setTimeout(() => void refreshPending(), 0);
    const unregister = onOfflineQueueChanged(() => void refreshPending());
    const unregisterPhotos = onPitPhotosChanged(() => void refreshPending());
    const handleOnline = () => void sync();
    window.addEventListener("online", handleOnline);
    // Venue Wi-Fi can return without an online event, so keep trying while anything waits.
    const retry = window.setInterval(() => {
      if (pendingRef.current > 0 && document.visibilityState === "visible") void sync();
    }, 30_000);
    const handleVisible = () => {
      if (pendingRef.current > 0 && document.visibilityState === "visible") void sync();
    };
    document.addEventListener("visibilitychange", handleVisible);
    return () => {
      window.clearTimeout(initialRefresh);
      unregister();
      unregisterPhotos();
      window.clearInterval(retry);
      document.removeEventListener("visibilitychange", handleVisible);
      window.removeEventListener("online", handleOnline);
    };
  }, [refreshPending, sync]);

  useEffect(() => {
    if (!("serviceWorker" in navigator)) return;
    // The dev server reuses file names, so a cached copy would hide every edit. Production builds hash them.
    if (process.env.NODE_ENV !== "production" && process.env.NEXT_PUBLIC_DEV_SERVICE_WORKER !== "1") {
      void navigator.serviceWorker
        .getRegistrations()
        .then((registrations) => registrations.forEach((registration) => void registration.unregister()));
      return;
    }
    navigator.serviceWorker.register("/sw.js").catch(() => undefined);
  }, []);

  const noticeKey = `${offline ? "offline" : "queued"}:${queueKey}`;
  const waiting = [
    reports && `${reports} report${reports === 1 ? "" : "s"}`,
    photos && `${photos} photo${photos === 1 ? "" : "s"}`,
  ]
    .filter(Boolean)
    .join(" and ");
  if ((!offline && pending === 0) || dismissedKey === noticeKey) return null;
  return (
    <aside className={`offline-banner${offline ? " is-offline" : ""}`} role="status">
      <CloudOff size={16} aria-hidden="true" />
      <span>
        {offline
          ? "Offline. Reports and photos save on this device and upload when the connection returns. Reports can also be shared by QR."
          : (syncMessage ?? `${waiting} saved on this device and waiting to upload.`)}
      </span>
      {reports > 0 && <a href="/scout/qr">Share by QR</a>}
      {!offline && (
        <button type="button" onClick={() => void sync()} disabled={syncing}>
          {syncing ? (
            "Syncing…"
          ) : (
            <>
              <RefreshCw size={14} aria-hidden="true" />
              Retry
            </>
          )}
        </button>
      )}
      <button
        type="button"
        aria-label="Hide this notice"
        title="Hide this notice. Everything stays saved on this device."
        onClick={() => setDismissedKey(noticeKey)}
      >
        <X size={16} aria-hidden="true" />
      </button>
    </aside>
  );
}
