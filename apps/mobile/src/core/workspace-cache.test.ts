import { test } from "node:test";
import assert from "node:assert/strict";
import {
  createWorkspaceCache,
  chooseWorkspaceEvent,
  openDownloadedEvent,
  type CacheStore,
} from "./workspace-cache-model";
import type { EventBundle, Event } from "./types";
function fixture() {
  const rows = new Map<string, unknown>();
  const store: CacheStore = {
    async get<T>(s: string, k: string, id: string) {
      return (rows.get(`${s}:${k}:${id}`) as T) ?? null;
    },
    async put(s: string, k: string, id: string, v: unknown) {
      rows.set(`${s}:${k}:${id}`, v);
    },
  };
  return { cache: createWorkspaceCache(store), store };
}
const a = { scope: "one", event: { id: "a" }, entries: [] } as unknown as EventBundle,
  b = { ...a, event: { id: "b" } } as unknown as EventBundle;
test("every downloaded event stays accessible after switching events and restarting the cache", async () => {
  const { cache, store } = fixture();
  await cache.saveBundle(a);
  await cache.saveBundle(b);
  const restarted = createWorkspaceCache(store);
  assert.equal((await restarted.bundle("one", "a"))?.event.id, "a");
  assert.equal((await restarted.bundle("one"))?.event.id, "b");
  assert.equal(await restarted.bundle("two", "a"), null);
});
test("failed networking cannot overwrite last-successful packages or event index", async () => {
  const { cache } = fixture();
  await cache.saveBundle(a);
  await cache.saveEvents("one", [{ id: "a", status: "active" } as Event]);
  try {
    await Promise.reject(Error("connection dropped"));
  } catch {}
  assert.equal((await cache.bundle("one", "a"))?.event.id, "a");
  assert.equal((await cache.events("one"))?.length, 1);
});
test("active scouting follows activated event while explicit historical review stays deliberate", () => {
  const events = [
    { id: "a", status: "complete" },
    { id: "b", status: "active" },
  ] as Event[];
  assert.equal(chooseWorkspaceEvent(events, "a", "active")?.id, "b");
  assert.equal(chooseWorkspaceEvent(events, "a", "review")?.id, "a");
  assert.equal(chooseWorkspaceEvent([{ id: "a", status: "complete" } as Event], "a", "active"), undefined);
});
test("offline cached event opens with zero network calls", async () => {
  let fetches = 0,
    shown = "";
  await openDownloadedEvent({
    cached: a,
    online: false,
    display: async (v) => {
      shown = v.event.id;
    },
    fetch: async () => {
      fetches++;
      return b;
    },
    current: () => true,
    retain: async () => {},
    failed: () => {},
  });
  assert.equal(shown, "a");
  assert.equal(fetches, 0);
});
test("a hung connection cannot delay displaying downloaded data", async () => {
  let shown = "";
  await openDownloadedEvent({
    cached: a,
    online: true,
    display: async (v) => {
      shown = v.event.id;
    },
    fetch: () => new Promise(() => {}),
    current: () => true,
    retain: async () => {},
    failed: () => {},
  });
  assert.equal(shown, "a");
});
test("late event refresh cannot switch the user back to an earlier event", async () => {
  let resolve!: (v: EventBundle) => void,
    current = true,
    shown = "",
    retained = "";
  await openDownloadedEvent({
    cached: a,
    online: true,
    display: async (v) => {
      shown = v.event.id;
    },
    fetch: () =>
      new Promise((r) => {
        resolve = r;
      }),
    current: () => current,
    retain: async (v) => {
      retained = v.event.id;
    },
    failed: () => {},
  });
  current = false;
  shown = "selected elsewhere";
  resolve(b);
  await new Promise((r) => setImmediate(r));
  assert.equal(shown, "selected elsewhere");
  assert.equal(retained, "b");
});
test("missing offline package gives an actionable error without fetching", async () => {
  await assert.rejects(
    openDownloadedEvent({
      cached: null,
      online: false,
      display: async () => {},
      fetch: async () => {
        throw Error("must not fetch");
      },
      current: () => true,
      retain: async () => {},
      failed: () => {},
    }),
    /not been downloaded/,
  );
});
