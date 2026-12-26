/** Which pages must be saved on this device before the venue's internet can be trusted, and whether they are. */
const PAGE_CACHE = "hal9000-schedule-v1";
const STATIC_CACHE = "hal9000-static-v2";
const SAVED_EVENT = "hal9000:offline-pages-saved";
const assetsIn = (html: string) =>
  [...html.matchAll(/\/_next\/static\/[^"'\\\s]+\.(?:js|css)/g)].map((match) => match[0]);

export type OfflineGroup = { label: string; paths: string[] };
export type OfflineGroupState = { label: string; saved: number; total: number };
export type OfflineReadiness = {
  ready: boolean;
  /** The background worker that answers when there is no connection. */
  worker: boolean;
  groups: OfflineGroupState[];
  /** When the oldest of these pages was saved. */
  savedAt: string | null;
};

/** The pages a scout needs with no connection. Assigned matches come in match order, soonest first. */
export function offlineGroups(
  assignments: { id: string; matchId: string }[],
  eventKey?: string | null,
): OfflineGroup[] {
  return [
    {
      label: "Home, schedule and teams",
      paths: [
        "/dashboard",
        ...(eventKey ? [`/events/${eventKey}/matches`, `/events/${eventKey}/teams`] : []),
      ],
    },
    { label: "Match list and QR sharing", paths: ["/scout/match", "/scout/offline", "/scout/qr"] },
    {
      label: "Your assigned matches",
      paths: assignments.slice(0, 24).map((item) => `/scout/match/${item.matchId}?assignment=${item.id}`),
    },
    {
      label: "Match form for any robot, pit and pre-scout",
      paths: ["/scout/match/any", "/scout/pit", "/scout/pre-scout"],
    },
  ].filter((group) => group.paths.length);
}

/**
 * Save authorized pages now, along with the scripts they need to run, rather than waiting for a
 * visit. A page without its scripts would open offline but never respond to a tap.
 */
export async function savePagesForOffline(paths: string[], cancelled: () => boolean = () => false) {
  const assets = new Set<string>();
  for (const path of paths) {
    try {
      const request = new Request(path, { credentials: "same-origin" });
      const response = await fetch(request, { credentials: "same-origin", cache: "no-store" });
      if (cancelled()) return;
      // A redirect is the sign-in page, which must not replace a saved copy.
      if (!response.ok || response.redirected) continue;
      for (const asset of assetsIn(await response.clone().text())) assets.add(asset);
      await (await caches.open(PAGE_CACHE)).put(request, response);
    } catch {
      // The latest successful copy stays available if the network is gone.
    }
  }
  try {
    const cache = await caches.open(STATIC_CACHE);
    for (const asset of assets)
      if (!cancelled() && !(await cache.match(asset))) await cache.add(asset).catch(() => undefined);
  } catch {
    /* Best effort: the pages themselves are already saved. */
  }
  window.dispatchEvent(new Event(SAVED_EVENT));
}

export async function checkOfflineReadiness(groups: OfflineGroup[]): Promise<OfflineReadiness> {
  const worker =
    "serviceWorker" in navigator && Boolean((await navigator.serviceWorker.getRegistration())?.active);
  const states: OfflineGroupState[] = [];
  const known = new Map<string, boolean>();
  let oldest = Infinity;
  if (!("caches" in window))
    return {
      ready: false,
      worker,
      groups: groups.map((group) => ({ label: group.label, saved: 0, total: group.paths.length })),
      savedAt: null,
    };
  const pages = await caches.open(PAGE_CACHE);
  for (const group of groups) {
    let saved = 0;
    for (const path of group.paths) {
      const page = await pages.match(path);
      if (!page) continue;
      let complete = true;
      for (const asset of new Set(assetsIn(await page.clone().text()))) {
        if (!known.has(asset)) known.set(asset, Boolean(await caches.match(asset)));
        if (!known.get(asset)) complete = false;
      }
      if (!complete) continue;
      saved += 1;
      const date = Date.parse(page.headers.get("date") ?? "");
      if (Number.isFinite(date)) oldest = Math.min(oldest, date);
    }
    states.push({ label: group.label, saved, total: group.paths.length });
  }
  return {
    ready: worker && states.every((state) => state.saved === state.total),
    worker,
    groups: states,
    savedAt: Number.isFinite(oldest) ? new Date(oldest).toISOString() : null,
  };
}

export function onOfflinePagesSaved(callback: () => void) {
  window.addEventListener(SAVED_EVENT, callback);
  return () => window.removeEventListener(SAVED_EVENT, callback);
}
