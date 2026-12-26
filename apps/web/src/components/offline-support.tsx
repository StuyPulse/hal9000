"use client";

import { CloudOff, RefreshCw, X } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { useIsOffline } from "@/lib/connection";
import {
  listQueuedScoutingEntries,
  onOfflineQueueChanged,
  syncQueuedScoutingEntries,
} from "@/lib/offline-scouting-queue";

export function OfflineSupport() {
  const offline = useIsOffline();
  const [pending, setPending] = useState(0);
  const pendingRef = useRef(0);
  const [syncing, setSyncing] = useState(false);
  const [syncMessage, setSyncMessage] = useState<string | null>(null);
  const [queueKey, setQueueKey] = useState("");
  const [dismissedKey, setDismissedKey] = useState<string | null>(null);
  const refreshPending = useCallback(async () => {
    const entries = await listQueuedScoutingEntries();
    setPending(entries.length);
    pendingRef.current = entries.length;
    setQueueKey(
      entries
        .map((entry) => entry.id)
        .sort()
        .join(","),
    );
  }, []);

  const sync = useCallback(async () => {
    if (syncing || !navigator.onLine) return;
    setSyncing(true);
    try {
      const result = await syncQueuedScoutingEntries();
      setSyncMessage(result.failed ? result.failureMessage : null);
    } finally {
      await refreshPending();
      setSyncing(false);
    }
  }, [refreshPending, syncing]);

  useEffect(() => {
    const initialRefresh = window.setTimeout(() => void refreshPending(), 0);
    const unregister = onOfflineQueueChanged(() => void refreshPending());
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
  if ((!offline && pending === 0) || dismissedKey === noticeKey) return null;
  return (
    <aside className={`offline-banner${offline ? " is-offline" : ""}`} role="status">
      <CloudOff size={16} aria-hidden="true" />
      <span>
        {offline
          ? "Offline. Saved reports stay on this device and upload when the connection returns. You can also share them by QR."
          : (syncMessage ??
            `${pending} report${pending === 1 ? "" : "s"} saved locally and waiting to upload.`)}
      </span>
      {pending > 0 && <a href="/scout/qr">Share by QR</a>}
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
        aria-label="Dismiss saved-report notice"
        title="Hide this notice; the report stays saved on this device"
        onClick={() => setDismissedKey(noticeKey)}
      >
        <X size={16} aria-hidden="true" />
      </button>
    </aside>
  );
}
