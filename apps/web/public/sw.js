const STATIC_CACHE = "hal9000-static-v2";
const SCHEDULE_CACHE = "hal9000-schedule-v1";
const STATIC_ASSETS = ["/694-logo.svg", "/2026-field-map.png"];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(STATIC_CACHE)
      .then((cache) => Promise.all(STATIC_ASSETS.map((asset) => cache.add(asset).catch(() => undefined))))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((key) => key !== STATIC_CACHE && key !== SCHEDULE_CACHE)
            .map((key) => caches.delete(key)),
        ),
      )
      .then(() => self.clients.claim()),
  );
});

const NETWORK_WAIT_MS = 4000;
// With no saved copy, a slow but working server is still the best answer, so wait longer before giving up.
const NETWORK_GIVE_UP_MS = 25000;
// After one failure, open saved pages at once for a while instead of making every tap wait again.
const ASSUME_OFFLINE_MS = 10000;
let offlineUntil = 0;
const OFFLINE_PAGE = `<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Offline | HAL9000</title><style>:root{color-scheme:light dark}body{font:16px/1.5 system-ui;margin:0;padding:24px;background:#eceef1;color:#14171c}a{display:block;margin:10px 0;padding:14px 16px;border-radius:12px;background:#fff;color:inherit;font-weight:700;text-decoration:none}@media (prefers-color-scheme:dark){body{background:#121418;color:#f2f4f7}a{background:#1c1f25}}</style><h1 style="font-size:24px;margin:0 0 8px">This page isn't saved on this device</h1><p>Reports you already saved are safe. Open a page you have used before, or check the connection.</p><a href="/scout/offline">Saved reports</a><a href="/scout/qr">Share by QR</a><a href="/scout/match">Match scouting</a><a href="/dashboard">Assignments</a>`;

function isOfflineRoute(url) {
  return (
    /^\/(dashboard|submissions)\/?$/.test(url.pathname) ||
    /^\/scout(\/.*)?$/.test(url.pathname) ||
    /^\/events\/[^/]+\/(matches|teams|summary|picklist|strategy)\/?$/.test(url.pathname)
  );
}

/** Venue Wi-Fi often accepts a request and never answers, so waiting on it can't be open-ended. */
function fetchWithin(request, milliseconds) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), milliseconds);
  return fetch(request, { signal: controller.signal })
    .then(
      (response) => {
        offlineUntil = 0;
        return response;
      },
      (error) => {
        // The page itself cancels requests it no longer needs; that says nothing about the connection.
        if (!request.signal.aborted) offlineUntil = Date.now() + ASSUME_OFFLINE_MS;
        throw error;
      },
    )
    .finally(() => clearTimeout(timer));
}

/** Forms are for one robot, so their saved copies must match the whole URL, query included. */
function savedPage(request) {
  const url = new URL(request.url);
  const forOneRobot = /^\/scout\/(match\/(?!any)|manual|pit|pre-scout|global)/.test(url.pathname);
  return caches
    .match(request, { cacheName: SCHEDULE_CACHE })
    .then(
      (exact) =>
        exact ??
        (forOneRobot ? undefined : caches.match(request, { cacheName: SCHEDULE_CACHE, ignoreSearch: true })),
    );
}

/** With no saved copy of this robot's form, open the saved form that works for any robot. */
async function savedFormFor(request) {
  const url = new URL(request.url);
  if (url.searchParams.has("edit")) return undefined;
  const cache = await caches.open(SCHEDULE_CACHE);
  const match = url.pathname.match(/^\/scout\/match\/([^/]+)\/?$/)?.[1];
  if (match && match !== "any") {
    if (!(await cache.match("/scout/match/any"))) return undefined;
    if (match !== "manual") url.searchParams.set("m", match);
    return Response.redirect(`/scout/match/any?${url.searchParams}`);
  }
  const other = url.pathname.match(/^\/scout\/(?:pit|pre-scout)(?=\/?$)/)?.[0];
  return other && url.search && (await cache.match(other)) ? Response.redirect(other) : undefined;
}

const offlinePage = () =>
  new Response(OFFLINE_PAGE, { status: 503, headers: { "Content-Type": "text/html; charset=utf-8" } });

async function navigate(event) {
  const request = event.request;
  const network = fetchWithin(request, NETWORK_GIVE_UP_MS).then(async (response) => {
    // A redirect here is the sign-in page, which must not replace a saved copy.
    if (response.ok && !response.redirected)
      await caches.open(SCHEDULE_CACHE).then((cache) => cache.put(request, response.clone()));
    return response;
  });
  // Keep saving the fresh copy even if the saved one is shown first.
  event.waitUntil(network.catch(() => undefined));
  const assumeOffline = Date.now() < offlineUntil;
  if (assumeOffline) {
    const known = (await savedPage(request)) ?? (await savedFormFor(request));
    if (known) return known;
  }
  const slow = new Promise((resolve) => setTimeout(resolve, NETWORK_WAIT_MS, "slow"));
  const first = await Promise.race([network, slow]).catch(() => "failed");
  if (first instanceof Response) return first;
  const saved = (await savedPage(request)) ?? (await savedFormFor(request));
  if (saved) return saved;
  if (first === "failed" || assumeOffline) return offlinePage();
  return network.catch(
    async () => (await savedPage(request)) ?? (await savedFormFor(request)) ?? offlinePage(),
  );
}

self.addEventListener("fetch", (event) => {
  const request = event.request;
  const url = new URL(request.url);
  if (request.method !== "GET" || url.origin !== self.location.origin) return;
  if (request.mode === "navigate" && isOfflineRoute(url)) {
    event.respondWith(navigate(event));
    return;
  }
  if (request.mode === "navigate") {
    event.respondWith(fetch(request).catch(() => offlinePage()));
    return;
  }
  // In-app navigation. Failing fast makes the router fall back to a full page load, handled above.
  if (request.headers.get("RSC") && isOfflineRoute(url)) {
    event.respondWith(fetchWithin(request, NETWORK_WAIT_MS));
    return;
  }
  if (["script", "style", "image", "font"].includes(request.destination)) {
    event.respondWith(
      caches.match(request).then(
        (cached) =>
          cached ??
          fetch(request).then((response) => {
            if (response.ok) caches.open(STATIC_CACHE).then((cache) => cache.put(request, response.clone()));
            return response;
          }),
      ),
    );
  }
});

self.addEventListener("message", (event) => {
  if (event.data?.type === "hal9000:clear-private-caches") event.waitUntil(caches.delete(SCHEDULE_CACHE));
});
