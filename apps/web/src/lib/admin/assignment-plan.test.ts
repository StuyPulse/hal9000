import test from "node:test";
import assert from "node:assert/strict";
import {
  clearablePrescoutAssignments,
  isAssignableMatch,
  planObjectiveAssignments,
  prescoutSubmissionKey,
} from "./assignment-plan";

const match = (id: string, red: string[], blue: string[], status?: string) => ({
  id,
  red_teams: red,
  blue_teams: blue,
  status,
});
const scoutsPerMatch = (rows: { match_id: string; scout_user_id: string }[]) => {
  const byMatch = new Map<string, string[]>();
  for (const row of rows)
    byMatch.set(row.match_id, [...(byMatch.get(row.match_id) ?? []), row.scout_user_id]);
  return byMatch;
};

test("a short roster never gives one scout two robots in the same match", () => {
  const matches = [
    match("m1", ["r1", "r2", "r3"], ["b1", "b2", "b3"]),
    match("m2", ["r4", "r5", "r6"], ["b4", "b5", "b6"]),
  ];
  const { assignments, unfilled } = planObjectiveAssignments(matches, ["s1", "s2", "s3", "s4"]);
  assert.equal(assignments.length, 8);
  assert.equal(unfilled, 4);
  for (const scouts of scoutsPerMatch(assignments).values())
    assert.equal(new Set(scouts).size, scouts.length);
});

test("a full roster covers every robot and rotates fairly across matches", () => {
  const matches = [
    match("m1", ["a", "b", "c"], ["d", "e", "f"]),
    match("m2", ["a", "b", "c"], ["d", "e", "f"]),
  ];
  const scouts = ["s1", "s2", "s3", "s4", "s5", "s6", "s7"];
  const { assignments, unfilled } = planObjectiveAssignments(matches, scouts);
  assert.equal(assignments.length, 12);
  assert.equal(unfilled, 0);
  const counts = new Map<string, number>();
  for (const row of assignments) counts.set(row.scout_user_id, (counts.get(row.scout_user_id) ?? 0) + 1);
  assert.ok(Math.max(...counts.values()) - Math.min(...counts.values()) <= 1);
});

test("played, complete, and cancelled matches are skipped", () => {
  const matches = [
    match("done", ["a"], ["b"], "played"),
    match("final", ["a"], ["b"], "complete"),
    match("off", ["a"], ["b"], "cancelled"),
    match("live", ["a"], ["b"], "in_progress"),
    match("next", ["a"], ["b"], "scheduled"),
    match("legacy", ["a"], ["b"]),
  ];
  const { assignments, skippedMatches } = planObjectiveAssignments(matches, ["s1", "s2"]);
  assert.equal(skippedMatches, 3);
  assert.deepEqual([...new Set(assignments.map((row) => row.match_id))], ["live", "next", "legacy"]);
  assert.equal(isAssignableMatch({ status: "played" }), false);
  assert.equal(isAssignableMatch({ status: null }), true);
});

test("existing assignments keep their slot and their scout busy in that match", () => {
  const { assignments } = planObjectiveAssignments(
    [match("m1", ["a", "b"], ["c"])],
    ["s1", "s2"],
    [{ match_id: "m1", team_id: "a", scout_user_id: "s1" }],
  );
  assert.deepEqual(
    assignments.map((row) => [row.team_id, row.scout_user_id]),
    [["b", "s2"]],
  );
});

test("duplicate alliance team IDs and duplicate roster members are planned once", () => {
  const { assignments, unfilled } = planObjectiveAssignments([match("m1", ["a", "a"], ["b"])], ["s1", "s1"]);
  assert.deepEqual(
    assignments.map((row) => row.team_id),
    ["a"],
  );
  assert.equal(unfilled, 1);
});

test("prescout clears keep assignments whose scout submitted a report for that team", () => {
  const rows = [
    { id: "1", team_id: "t1", scout_user_id: "s1" },
    { id: "2", team_id: "t1", scout_user_id: "s2" },
    { id: "3", team_id: "t2", scout_user_id: "s1" },
  ];
  const submitted = new Set([prescoutSubmissionKey({ team_id: "t1", scout_user_id: "s1" })]);
  assert.deepEqual(
    clearablePrescoutAssignments(rows, submitted).map((row) => row.id),
    ["2", "3"],
  );
});
