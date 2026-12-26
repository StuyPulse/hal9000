"use client";

import { CheckCircle2, Download, RefreshCw } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import {
  getLastSuccessfulSync,
  listQueuedScoutingEntries,
  onOfflineQueueChanged,
  syncQueuedScoutingEntries,
  type QueuedScoutingEntry,
} from "@/lib/offline-scouting-queue";
import {
  listQueuedPitPhotos,
  onPitPhotosChanged,
  syncQueuedPitPhotos,
  type QueuedPitPhoto,
} from "@/lib/pit-photo-queue";

const labels: Record<QueuedScoutingEntry["entry_type"], string> = {
  match: "Match report",
  pit: "Pit report",
  pre_scout: "Pre-scout report",
};

export function OfflineQueuePanel() {
  const [entries, setEntries] = useState<QueuedScoutingEntry[]>([]);
  const [photos, setPhotos] = useState<QueuedPitPhoto[]>([]);
  const [lastSync, setLastSync] = useState<string | null>(null);
  const [syncing, setSyncing] = useState(false);
  const [syncMessage, setSyncMessage] = useState<string | null>(null);
  const [syncIsError, setSyncIsError] = useState(false);
  const refresh = useCallback(async () => {
    setEntries(await listQueuedScoutingEntries());
    setPhotos(await listQueuedPitPhotos().catch(() => []));
    setLastSync(getLastSuccessfulSync());
  }, []);
  useEffect(() => {
    const initialRefresh = window.setTimeout(() => void refresh(), 0);
    const unsubscribe = onOfflineQueueChanged(() => void refresh());
    const unsubscribePhotos = onPitPhotosChanged(() => void refresh());
    return () => {
      window.clearTimeout(initialRefresh);
      unsubscribe();
      unsubscribePhotos();
    };
  }, [refresh]);
  async function sync() {
    if (syncing) return;
    setSyncing(true);
    setSyncMessage(null);
    setSyncIsError(false);
    try {
      const result = await syncQueuedScoutingEntries();
      const photoResult = await syncQueuedPitPhotos();
      const failure = result.failureMessage ?? photoResult.message;
      const sent = [
        result.synced && `${result.synced} report${result.synced === 1 ? "" : "s"}`,
        photoResult.synced && `${photoResult.synced} photo${photoResult.synced === 1 ? "" : "s"}`,
      ].filter(Boolean);
      setSyncMessage(failure ?? (sent.length ? `Uploaded ${sent.join(" and ")}.` : null));
      setSyncIsError(Boolean(failure));
    } catch (reason) {
      setSyncMessage(
        `Sync stopped${reason instanceof Error && reason.message ? `: ${reason.message}` : ""}. Everything remains saved on this device.`,
      );
      setSyncIsError(true);
    } finally {
      await refresh();
      setSyncing(false);
    }
  }
  function downloadBackup() {
    const file = new Blob([JSON.stringify(entries, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(file);
    const link = document.createElement("a");
    link.href = url;
    link.download = `hal9000-offline-backup-${new Date().toISOString().slice(0, 10)}.json`;
    link.click();
    URL.revokeObjectURL(url);
  }
  const ready = entries.filter((entry) => entry.status === "submitted").length;
  return (
    <div className="sc-stack sc-offline">
      <div className="sc-kpis">
        <div className="sc-kpi">
          <span className="stat-label">Waiting to upload</span>
          <b>{entries.length + photos.length}</b>
          <small>
            {ready} ready, {entries.length - ready} draft{entries.length - ready === 1 ? "" : "s"}
            {photos.length > 0 && `, ${photos.length} photo${photos.length === 1 ? "" : "s"}`}
          </small>
        </div>
        <div className="sc-kpi">
          <span className="stat-label">Last upload</span>
          <b className="sc-kpi-time">
            {lastSync
              ? new Date(lastSync).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })
              : "Never"}
          </b>
          <small>{lastSync ? new Date(lastSync).toLocaleDateString() : "from this device"}</small>
        </div>
      </div>
      <section className="sc-panel offline-queue-panel">
        <div className="sc-panel-head">
          <div>
            <h2>Saved on this device</h2>
            <p className="muted">Uploading twice is safe. Photos can’t be shared by QR.</p>
          </div>
          <div className="sc-head-actions">
            <button className="button" type="button" onClick={() => void sync()} disabled={syncing}>
              <RefreshCw size={15} aria-hidden="true" />
              {syncing ? "Uploading…" : "Upload now"}
            </button>
            <button
              className="button secondary"
              type="button"
              onClick={downloadBackup}
              disabled={!entries.length}
            >
              <Download size={15} aria-hidden="true" />
              Download backup
            </button>
          </div>
        </div>
        {syncMessage && (
          <p className={syncIsError ? "error" : "trend"} role={syncIsError ? "alert" : "status"}>
            {syncMessage}
          </p>
        )}
        {entries.length + photos.length ? (
          <ul className="sc-queue">
            {entries.map((entry) => (
              <li key={entry.id}>
                <div>
                  <b>{labels[entry.entry_type]}</b>
                  <small>Saved {new Date(entry.queued_at).toLocaleString()}</small>
                </div>
                <span className={`tag ${entry.status === "submitted" ? "complete" : "pending"}`}>
                  {entry.status === "submitted" ? "Ready" : "Draft"}
                </span>
              </li>
            ))}
            {photos.map((photo) => (
              <li key={photo.id}>
                <div>
                  <b>Pit photo</b>
                  <small>Saved {new Date(photo.queued_at).toLocaleString()}</small>
                </div>
                <span className="tag complete">Ready</span>
              </li>
            ))}
          </ul>
        ) : (
          <div className="sc-empty-box">
            <CheckCircle2 size={22} aria-hidden="true" />
            <b>All caught up</b>
            <span className="muted">Nothing is waiting to upload.</span>
          </div>
        )}
      </section>
    </div>
  );
}
