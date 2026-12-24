"use client";

import { CheckCircle2, CircleAlert } from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import {
  checkOfflineReadiness,
  onOfflinePagesSaved,
  savePagesForOffline,
  type OfflineGroup,
  type OfflineReadiness,
} from "@/lib/offline-pages";

function useReadiness(groups: OfflineGroup[]) {
  const [readiness, setReadiness] = useState<OfflineReadiness | null>(null);
  const key = JSON.stringify(groups);
  const check = useCallback(async () => {
    setReadiness(await checkOfflineReadiness(JSON.parse(key) as OfflineGroup[]));
  }, [key]);
  useEffect(() => {
    const first = window.setTimeout(() => void check(), 0);
    const unsubscribe = onOfflinePagesSaved(() => void check());
    // On a first visit the worker finishes starting after the page has loaded.
    void navigator.serviceWorker?.ready.then(() => check());
    return () => {
      window.clearTimeout(first);
      unsubscribe();
    };
  }, [check]);
  return { readiness, check };
}

/** One line for Home: can this device keep scouting if the internet drops? */
export function OfflineReadyLine({ groups }: { groups: OfflineGroup[] }) {
  const { readiness } = useReadiness(groups);
  // Home saves these pages itself, so wait for that before calling the device not ready.
  const [settled, setSettled] = useState(false);
  useEffect(() => onOfflinePagesSaved(() => setSettled(true)), []);
  if (!readiness || (!readiness.ready && !settled)) return null;
  return (
    <Link className={`off-line${readiness.ready ? " ready" : ""}`} href="/scout/offline">
      {readiness.ready ? (
        <CheckCircle2 size={18} aria-hidden="true" />
      ) : (
        <CircleAlert size={18} aria-hidden="true" />
      )}
      {readiness.ready ? "Offline ready" : "Not ready to work offline"}
    </Link>
  );
}

/** What is saved on this device, a button that saves the rest, and the drill to run before an event. */
export function OfflineReadinessPanel({ groups }: { groups: OfflineGroup[] }) {
  const { readiness, check } = useReadiness(groups);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");
  async function save() {
    setSaving(true);
    setMessage("");
    // Ask the browser not to clear this site's storage when space runs low.
    await navigator.storage?.persist?.().catch(() => false);
    await savePagesForOffline(groups.flatMap((group) => group.paths));
    await check();
    setSaving(false);
    if (!navigator.onLine) setMessage("No connection. The copies saved earlier are still here.");
  }
  const rows = readiness
    ? [
        { label: "This browser can open HAL9000 offline", ok: readiness.worker, detail: "" },
        ...readiness.groups.map((group) => ({
          label: group.label,
          ok: group.saved === group.total,
          detail: `${group.saved} of ${group.total} saved`,
        })),
      ]
    : [];
  return (
    <section className="sc-panel off-ready">
      <div className="sc-panel-head">
        <div>
          <h2>
            {!readiness ? "Checking…" : readiness.ready ? "Offline ready" : "Not ready to work offline"}
          </h2>
          <p className="muted">
            {readiness?.savedAt
              ? `Saved ${new Date(readiness.savedAt).toLocaleString([], { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" })}. Save again after assignments or questions change.`
              : "Save the scouting pages while you have a connection."}
          </p>
        </div>
        <button
          className={`button${readiness?.ready ? " secondary" : ""}`}
          type="button"
          disabled={saving}
          onClick={() => void save()}
        >
          {saving ? "Saving…" : readiness?.ready ? "Save again" : "Save for offline"}
        </button>
      </div>
      {message && (
        <p className="error" role="alert">
          {message}
        </p>
      )}
      <ul className="off-checks">
        {rows.map((row) => (
          <li key={row.label}>
            {row.ok ? (
              <CheckCircle2 className="ok" size={20} aria-label="Ready" />
            ) : (
              <CircleAlert className="todo" size={20} aria-label="Not ready" />
            )}
            <span>{row.label}</span>
            {row.detail && <small>{row.detail}</small>}
          </li>
        ))}
      </ul>
      <details className="off-drill">
        <summary>Test this device before the event</summary>
        <ol>
          <li>Sign in, then save for offline above.</li>
          <li>Turn on airplane mode and open Match scouting.</li>
          <li>Send a report for a practice match. It shows up under Saved on this device.</li>
          <li>Share it by QR and scan it with a master phone.</li>
          <li>Turn the connection back on. The report uploads by itself.</li>
          <li>Check that All submissions lists it once.</li>
        </ol>
      </details>
    </section>
  );
}
