import test from "node:test";
import assert from "node:assert/strict";
import { DEMO_VIEWER as PRACTICE, demoBundle } from "./demo";
import { isOfflineReady, readinessChecks } from "./readiness";

const DEMO_VIEWER = { ...PRACTICE, demo: false };
const now = Date.parse("2026-04-01T12:00:00Z");
const fresh = { ...demoBundle(), downloadedAt: "2026-04-01T10:00:00Z" };

test("a freshly downloaded event with a signing key is ready", () => {
  assert.equal(
    isOfflineReady(readinessChecks({ bundle: fresh, viewer: DEMO_VIEWER, signing: true, now })),
    true,
  );
});
test("no event, a stale event or no signing key is not ready", () => {
  const stale = { ...fresh, downloadedAt: "2026-03-29T12:00:00Z" };
  assert.equal(
    isOfflineReady(readinessChecks({ bundle: null, viewer: DEMO_VIEWER, signing: true, now })),
    false,
  );
  const checks = readinessChecks({ bundle: stale, viewer: DEMO_VIEWER, signing: true, now });
  assert.equal(isOfflineReady(checks), false);
  assert.match(checks[0].detail, /3 days ago/);
  assert.equal(
    isOfflineReady(readinessChecks({ bundle: fresh, viewer: DEMO_VIEWER, signing: false, now })),
    false,
  );
});
test("a missing schedule or no assignments is only a note", () => {
  const bare = { ...fresh, matches: [], assignments: [] };
  const checks = readinessChecks({ bundle: bare, viewer: DEMO_VIEWER, signing: null, now });
  assert.equal(checks.filter((check) => check.state === "note").length, 2);
  assert.equal(isOfflineReady(checks), true);
});
