"use client";

import { useSyncExternalStore } from "react";

/** Venue Wi-Fi can look connected and carry nothing, so a failed upload counts as offline too. */
let unreachable = false;
const listeners = new Set<() => void>();
const notify = () => listeners.forEach((listener) => listener());

export function reportConnection(reached: boolean) {
  if (unreachable === !reached) return;
  unreachable = !reached;
  notify();
}

function subscribe(listener: () => void) {
  const online = () => {
    unreachable = false;
    listener();
  };
  listeners.add(listener);
  window.addEventListener("online", online);
  window.addEventListener("offline", listener);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("online", online);
    window.removeEventListener("offline", listener);
  };
}

export const useIsOffline = () =>
  useSyncExternalStore(
    subscribe,
    () => !navigator.onLine || unreachable,
    () => false,
  );

/** Changing a report the server already has can't be queued, so say plainly that it needs a connection. */
export async function needsConnection<T>(request: Promise<T>, waitMs = 15_000): Promise<T> {
  const message = "changing a report that was already sent needs a connection";
  let timer = 0;
  const expired = new Promise<never>((_, reject) => {
    timer = window.setTimeout(() => reject(new Error(message)), waitMs);
  });
  try {
    return await Promise.race([request, expired]);
  } catch (reason) {
    if (reason instanceof TypeError || !navigator.onLine) throw new Error(message);
    throw reason;
  } finally {
    window.clearTimeout(timer);
  }
}
