import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { offlineGroups } from "./offline-pages";

test("every page in the phone's bottom bar is saved for offline use", () => {
  const paths = offlineGroups([{ id: "a1", matchId: "m1" }], "2026test").flatMap((group) => group.paths);
  for (const path of [
    "/dashboard",
    "/scout/match",
    "/events/2026test/matches",
    "/events/2026test/teams",
    "/scout/match/m1?assignment=a1",
    "/scout/match/any",
  ])
    assert.ok(paths.includes(path), `${path} is not saved`);
});
test("with no active event only pages that exist are listed", () => {
  const paths = offlineGroups([]).flatMap((group) => group.paths);
  assert.equal(
    paths.some((path) => path.startsWith("/events/")),
    false,
  );
});
test("links are never held until the internet returns", () => {
  const config = readFileSync(new URL("../../next.config.ts", import.meta.url), "utf8");
  assert.doesNotMatch(config, /useOffline\s*:\s*true/);
});
