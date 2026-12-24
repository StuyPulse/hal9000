import assert from "node:assert/strict";
import test from "node:test";
import { chooseAnyMatch } from "./any-match-form";

const team = (id: string, number: number) => ({ id, number, displayNumber: String(number), name: id });
const data = {
  matches: [
    { id: "q1", match_number: 1, match_type: "qualification", red: ["a", "b"], blue: ["c", "d"] },
    { id: "sf1", match_number: 1, match_type: "playoff", red: ["a", "c"], blue: ["b", "d"] },
    { id: "f1", match_number: 1, match_type: "playoff", red: ["a", "c"], blue: ["b", "d"] },
  ],
  teams: [team("a", 1), team("b", 2), team("c", 3), team("d", 4)],
  assignments: [{ id: "job", matchId: "q1", teamId: "c" }],
};

test("a scheduled match and robot open that form", () => {
  const choice = chooseAnyMatch("?m=q1&team=a", data);
  assert.equal(choice?.matchId, "q1");
  assert.equal(choice?.alliance, "red");
  assert.deepEqual(choice?.otherTeamIds, ["c", "d"]);
  assert.equal(choice?.manualMatch, undefined);
});
test("an assignment brings its own robot and stays linked", () => {
  const choice = chooseAnyMatch("?m=q1&assignment=job", data);
  assert.equal(choice?.teamId, "c");
  assert.equal(choice?.assignmentId, "job");
  assert.equal(choice?.alliance, "blue");
});
test("a hand-entered match links to the schedule only when exactly one slot fits", () => {
  assert.equal(chooseAnyMatch("?team=a&stage=qualification&match=1&alliance=red", data)?.matchId, "q1");
  // Two playoff matches share number 1, so guessing could attach the report to the wrong one.
  const playoff = chooseAnyMatch("?team=a&stage=final&match=1&alliance=red", data);
  assert.equal(playoff?.matchId, undefined);
  assert.deepEqual(playoff?.manualMatch, { stage: "Final", label: "1", alliance: "red" });
});
test("an address that names no robot in the match chooses nothing", () => {
  for (const search of ["", "?m=q1", "?m=nope&team=a", "?m=q1&team=zz", "?team=a&stage=final&match=1"])
    assert.equal(chooseAnyMatch(search, data), null);
});
