import test from "node:test";
import assert from "node:assert/strict";
import { chooseMatchEntryId, matchEntryStorageKey } from "../app/scout/match/[matchId]/entry-key";

const scout = "11111111-1111-4111-8111-111111111111";
const otherScout = "22222222-2222-4222-8222-222222222222";
const stored = "33333333-3333-4333-8333-333333333333";
const fresh = () => "44444444-4444-4444-8444-444444444444";

test("a known match keys by scout, match and team, whatever the entry path", () => {
  const scheduled = matchEntryStorageKey({ scoutUserId: scout, matchId: "m1", teamId: "t1" });
  assert.equal(
    scheduled,
    matchEntryStorageKey({
      scoutUserId: scout,
      matchId: "m1",
      teamId: "t1",
      manualStage: "Qualification",
      manualLabel: "18",
    }),
  );
  assert.notEqual(scheduled, matchEntryStorageKey({ scoutUserId: otherScout, matchId: "m1", teamId: "t1" }));
  assert.notEqual(scheduled, matchEntryStorageKey({ scoutUserId: scout, matchId: "m1", teamId: "t2" }));
});
test("labeled manual reports key by stage and label; unlabeled ones get no key", () => {
  assert.equal(
    matchEntryStorageKey({
      scoutUserId: scout,
      teamId: "t1",
      manualStage: "Qualification",
      manualLabel: " 18 ",
    }),
    matchEntryStorageKey({
      scoutUserId: scout,
      teamId: "t1",
      manualStage: "qualification",
      manualLabel: "18",
    }),
  );
  assert.equal(
    matchEntryStorageKey({
      scoutUserId: scout,
      teamId: "t1",
      manualStage: "Other / exception",
      manualLabel: "",
    }),
    null,
  );
  assert.equal(matchEntryStorageKey({ scoutUserId: scout, teamId: "t1" }), null);
  assert.equal(matchEntryStorageKey({ scoutUserId: "", matchId: "m1", teamId: "t1" }), null);
});
test("editing and saved drafts keep their IDs", () => {
  assert.deepEqual(
    chooseMatchEntryId({ editingEntryId: "edit", draftEntryId: "draft", storedId: stored, createId: fresh }),
    { id: "edit", source: "editing" },
  );
  assert.deepEqual(chooseMatchEntryId({ draftEntryId: "draft", storedId: stored, createId: fresh }), {
    id: "draft",
    source: "draft",
  });
});
test("a remembered ID is reused only while it is not already submitted", () => {
  assert.deepEqual(chooseMatchEntryId({ storedId: stored, submittedEntryIds: [], createId: fresh }), {
    id: stored,
    source: "stored",
  });
  assert.deepEqual(chooseMatchEntryId({ storedId: stored, submittedEntryIds: [stored], createId: fresh }), {
    id: fresh(),
    source: "new",
  });
  assert.deepEqual(chooseMatchEntryId({ storedId: "not-a-uuid", createId: fresh }), {
    id: fresh(),
    source: "new",
  });
  assert.deepEqual(chooseMatchEntryId({ storedId: null, createId: fresh }), { id: fresh(), source: "new" });
});
