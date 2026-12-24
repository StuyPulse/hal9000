import assert from "node:assert/strict";
import test from "node:test";
import {
  MIN_RANK,
  compareTierTeams,
  mergeFreshRankings,
  planInsertIntoTier,
  planMoveWithinTier,
  planPlaceGroupInTier,
  rankingSnapshotBefore,
  renumberTier,
} from "./picklist-order";

const lookup = (ranks: Record<string, number | null>) => (teamId: string) => ranks[teamId];
const apply = (
  order: string[],
  ranks: Record<string, number | null>,
  updates: { teamId: string; rank: number }[],
  teams = order,
) => {
  const next = { ...ranks };
  for (const update of updates) next[update.teamId] = update.rank;
  const opr: Record<string, number> = Object.fromEntries(order.map((id, index) => [id, 100 - index]));
  return teams
    .map((id) => ({ id, team_number: Number(id.replace(/\D/g, "")) || 1, opr: opr[id] ?? 0 }))
    .sort(compareTierTeams(lookup(next)))
    .map((team) => team.id);
};

test("unranked teams sort after ranked teams by OPR, then team number", () => {
  const ranks = lookup({ a: 2048, b: null, c: 1024, d: null });
  const teams = [
    { id: "a", team_number: 1 },
    { id: "b", team_number: 2, opr: 5 },
    { id: "c", team_number: 3 },
    { id: "d", team_number: 4, opr: 9 },
  ];
  assert.deepEqual(
    teams.sort(compareTierTeams(ranks)).map((team) => team.id),
    ["c", "a", "d", "b"],
  );
});

test("moving between two ranked neighbors swaps only their ranks", () => {
  assert.deepEqual(planMoveWithinTier(["a", "b", "c"], lookup({ a: 1024, b: 2048, c: 3072 }), "b", -1), [
    { teamId: "b", rank: 1024 },
    { teamId: "a", rank: 2048 },
  ]);
});

test("moving an unranked team renumbers the whole tier in the displayed order", () => {
  const order = ["a", "b", "c", "d"];
  const ranks = { a: 1024, b: null, c: null, d: null };
  const updates = planMoveWithinTier(order, lookup(ranks), "d", -1)!;
  assert.deepEqual(updates, renumberTier(["a", "b", "d", "c"]));
  assert.deepEqual(apply(order, ranks, updates), ["a", "b", "d", "c"]);
});

test("moving past the tier edge is left to the caller", () => {
  assert.equal(planMoveWithinTier(["a", "b"], lookup({ a: 1, b: 2 }), "a", -1), null);
  assert.equal(planMoveWithinTier(["a", "b"], lookup({ a: 1, b: 2 }), "b", 1), null);
});

test("inserting between ranked teams uses the midpoint", () => {
  assert.deepEqual(planInsertIntoTier(["a", "b"], lookup({ a: 1024, b: 2048 }), "x", "b"), [
    { teamId: "x", rank: 1536 },
  ]);
  assert.deepEqual(planInsertIntoTier(["a", "b"], lookup({ a: 1024, b: 2048 }), "x"), [
    { teamId: "x", rank: 3072 },
  ]);
  assert.deepEqual(planInsertIntoTier([], lookup({}), "x"), [{ teamId: "x", rank: 1024 }]);
});

test("inserting above a top team whose rank is too small renumbers instead of writing rank < 1", () => {
  for (const topRank of [1, 512, 1024]) {
    const updates = planInsertIntoTier(["a", "b"], lookup({ a: topRank, b: 4096 }), "x", "a");
    assert.ok(updates.every((update) => update.rank >= MIN_RANK));
    assert.deepEqual(apply(["a", "b"], { a: topRank, b: 4096 }, updates, ["x", "a", "b"]), ["x", "a", "b"]);
  }
  assert.deepEqual(planInsertIntoTier(["a"], lookup({ a: 4096 }), "x", "a"), [{ teamId: "x", rank: 3072 }]);
});

test("inserting with no gap left renumbers the tier", () => {
  assert.deepEqual(
    planInsertIntoTier(["a", "b"], lookup({ a: 10, b: 11 }), "x", "b"),
    renumberTier(["a", "x", "b"]),
  );
});

test("inserting into a tier with unranked teams writes ranks for the whole tier", () => {
  const ranks = { a: 1024, b: null, c: null };
  const updates = planInsertIntoTier(["a", "b", "c"], lookup(ranks), "x", "c");
  assert.deepEqual(updates, renumberTier(["a", "b", "x", "c"]));
  assert.deepEqual(apply(["a", "b", "c"], ranks, updates, ["a", "b", "c", "x"]), ["a", "b", "x", "c"]);
});

test("teams from a removed last tier append after the previous tier's last rank", () => {
  const updates = planPlaceGroupInTier(["a", "b"], lookup({ a: 1024, b: 5000 }), ["x", "y", "z"], "end");
  assert.deepEqual(updates, [
    { teamId: "x", rank: 6024 },
    { teamId: "y", rank: 7048 },
    { teamId: "z", rank: 8072 },
  ]);
  assert.deepEqual(apply(["a", "b"], { a: 1024, b: 5000 }, updates, ["a", "b", "x", "y", "z"]), [
    "a",
    "b",
    "x",
    "y",
    "z",
  ]);
});

test("teams from a removed middle tier go to the top of the tier below", () => {
  assert.deepEqual(planPlaceGroupInTier(["a"], lookup({ a: 4096 }), ["x", "y"], "start"), [
    { teamId: "x", rank: 2048 },
    { teamId: "y", rank: 3072 },
  ]);
  assert.deepEqual(
    planPlaceGroupInTier(["a"], lookup({ a: 1024 }), ["x", "y"], "start"),
    renumberTier(["x", "y", "a"]),
  );
  assert.deepEqual(planPlaceGroupInTier([], lookup({}), ["x", "y"], "start"), [
    { teamId: "x", rank: 1024 },
    { teamId: "y", rank: 2048 },
  ]);
  assert.deepEqual(
    planPlaceGroupInTier(["a", "b"], lookup({ a: 1024, b: null }), ["x"], "end"),
    renumberTier(["a", "b", "x"]),
  );
  assert.deepEqual(planPlaceGroupInTier(["a"], lookup({ a: 1024 }), [], "end"), []);
});

test("fresh server rankings replace local rows unless the local save is newer, and keep rows not loaded yet", () => {
  const local = [
    { team_id: "a", updated_at: "2026-11-03T10:00:05Z", note: "mine" },
    { team_id: "b", updated_at: "2026-11-03T10:00:00Z", note: "old" },
    { team_id: "just-created", updated_at: "2026-11-03T10:00:00Z", note: "kept" },
  ];
  const server = [
    { team_id: "a", updated_at: "2026-11-03T10:00:01Z", note: "stale" },
    { team_id: "b", updated_at: "2026-11-03T10:00:09Z", note: "teammate" },
    { team_id: "c", updated_at: "2026-11-03T10:00:09Z", note: "new" },
  ];
  assert.deepEqual(
    mergeFreshRankings(local, server).map((row) => row.note),
    ["mine", "teammate", "new", "kept"],
  );
});

test("a snapshot walks back newer changes to their earliest before-state", () => {
  const current = new Map([
    ["a", { rank: 3072, category_id: "t2", note: "now" }],
    ["b", { rank: 1024, category_id: null, note: "" }],
  ]);
  const snapshot = rankingSnapshotBefore(current, [
    { team_id: "a", action: "updated", before_state: { rank: 2048, category_id: "t2", note: "now" } },
    { team_id: "b", action: "created", before_state: null },
    { team_id: "a", action: "updated", before_state: { rank: null, category_id: "t1", note: "then" } },
  ]);
  assert.deepEqual(snapshot.get("a"), { rank: null, category_id: "t1", note: "then" });
  assert.equal(snapshot.has("b"), false);
});
