import assert from "node:assert/strict";
import test from "node:test";
import { defaultStrategyMatch, orderStrategyMatches } from "./strategy-match-order";

const match = (id: string, number: number, status: string, type = "qualification") => ({
  id,
  key: `2026test_qm${number}`,
  number,
  type,
  status,
});

test("the default strategy match is the first unplayed match, not the first in the list", () => {
  const matches = [
    match("q1", 1, "played"),
    match("q3", 3, "scheduled"),
    match("q2", 2, "played"),
    match("q4", 4, "scheduled"),
  ];
  assert.equal(defaultStrategyMatch(matches)?.id, "q3");
});

test("practice matches come before qualifications when choosing the next match", () => {
  const matches = [match("q1", 1, "scheduled"), match("p1", 1, "scheduled", "practice")];
  assert.equal(defaultStrategyMatch(matches)?.id, "p1");
});

test("a practice match that never got a score is not next once qualifications are under way", () => {
  const matches = [
    match("p1", 1, "scheduled", "practice"),
    match("q1", 1, "played"),
    match("q2", 2, "scheduled"),
  ];
  assert.equal(defaultStrategyMatch(matches)?.id, "q2");
  assert.deepEqual(
    orderStrategyMatches(matches, (item) => item.status === "played").map((item) => item.id),
    ["q2", "p1", "q1"],
  );
});

test("with every match played the default falls back to the first match; empty events have none", () => {
  assert.equal(defaultStrategyMatch([match("q2", 2, "played"), match("q1", 1, "played")])?.id, "q1");
  assert.equal(defaultStrategyMatch([]), undefined);
});

test("ordering puts upcoming matches first, each group chronological", () => {
  const ordered = orderStrategyMatches(
    [match("q1", 1, "played"), match("q3", 3, "scheduled"), match("q2", 2, "scheduled")],
    (item) => item.status === "played",
  );
  assert.deepEqual(
    ordered.map((item) => item.id),
    ["q2", "q3", "q1"],
  );
});
