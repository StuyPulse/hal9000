import test from "node:test";
import assert from "node:assert/strict";
import {
  assignmentOperation,
  clearableAssignments,
  objectivePlan,
  restorableAssignments,
} from "./assignment-operations";
import { MobileError, type Actor, type MobileDatabase } from "./operations";
const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const actor: Actor = { userId: id(1), organizationId: id(2), role: "admin" };
function fake(results: Record<string, { data: any; error?: unknown }[]>) {
  const writes: { table: string; action: string; value: unknown; filters: [string, unknown][] }[] = [];
  const db: MobileDatabase = {
    auth: { getUser: async () => ({}) },
    from(table: string) {
      let action = "read",
        value: unknown;
      const filters: [string, unknown][] = [];
      const done = () => {
        if (action !== "read") writes.push({ table, action, value, filters });
        return Promise.resolve(results[table]?.shift() ?? { data: [] });
      };
      const q: any = {
        select: () => q,
        eq: (k: string, v: unknown) => {
          filters.push([k, v]);
          return q;
        },
        neq: () => q,
        in: (k: string, v: unknown) => {
          filters.push([k, v]);
          return q;
        },
        is: () => q,
        not: () => q,
        order: () => q,
        range: () => q,
        limit: () => q,
        insert: (v: unknown) => {
          action = "insert";
          value = v;
          return q;
        },
        upsert: (v: unknown) => {
          action = "upsert";
          value = v;
          return q;
        },
        delete: () => {
          action = "delete";
          return q;
        },
        update: (v: unknown) => {
          action = "update";
          value = v;
          return q;
        },
        maybeSingle: done,
        single: done,
        then: (resolve: any, reject: any) => done().then(resolve, reject),
      };
      return q;
    },
  };
  return { db, writes };
}
test("round robin skips occupied slots and duplicate alliance IDs", () => {
  const matches = [
    { id: id(3), red_teams: [id(4), id(4)], blue_teams: [id(5)] },
    { id: id(6), red_teams: [id(4)], blue_teams: [id(5)] },
  ];
  const plan = objectivePlan(matches, [id(7), id(8)], [{ match_id: id(3), team_id: id(4) }]).assignments;
  assert.equal(plan.length, 3);
  assert.deepEqual(
    plan.map((a) => a.scout_user_id),
    [id(7), id(8), id(7)],
  );
  assert.throws(() => objectivePlan(matches, [], []), MobileError);
});
test("clear/restore plans preserve submitted rows and new occupied slots", () => {
  const rows = [
    { id: id(1), status: "pending", match_id: id(3), team_id: id(4) },
    { id: id(2), status: "complete", match_id: id(3), team_id: id(5) },
    { id: id(9), status: "pending", match_id: id(6), team_id: id(5) },
  ];
  assert.deepEqual(
    clearableAssignments(rows, new Set([id(9)])).map((a) => a.id),
    [id(1)],
  );
  assert.deepEqual(
    restorableAssignments(rows, new Set([`${id(3)}:${id(4)}`])).map((a) => a.id),
    [id(2), id(9)],
  );
});
test("non-admin actors are blocked before any database write", async () => {
  const { db, writes } = fake({});
  await assert.rejects(
    assignmentOperation(db, { ...actor, role: "scout" }, { action: "clear", eventId: id(3) }),
    (e) => e instanceof MobileError && e.status === 403,
  );
  assert.equal(writes.length, 0);
});
test("cross-organization event fails before assignment access", async () => {
  const { db, writes } = fake({ events: [{ data: null }] });
  await assert.rejects(
    assignmentOperation(db, actor, { action: "clear", eventId: id(3) }),
    (e) => e instanceof MobileError && e.status === 404,
  );
  assert.equal(writes.length, 0);
});
test("failed undo snapshot prevents any assignment deletion", async () => {
  const { db, writes } = fake({
    events: [{ data: { id: id(3) } }],
    matches: [{ data: [{ id: id(4) }] }],
    scouting_assignments: [{ data: [{ id: id(5), status: "pending" }] }],
    prescout_assignments: [{ data: [] }],
    scouting_entries: [{ data: [] }],
    match_submissions: [{ data: [] }],
    assignment_clear_snapshots: [{ data: null, error: { message: "unavailable" } }],
  });
  await assert.rejects(assignmentOperation(db, actor, { action: "clear", eventId: id(3) }), MobileError);
  assert.deepEqual(
    writes.map((w) => w.table),
    ["assignment_clear_snapshots"],
  );
});
test("partial clear returns a usable undo point, never false success", async () => {
  const { db } = fake({
    events: [{ data: { id: id(3) } }],
    matches: [{ data: [{ id: id(4) }] }],
    scouting_assignments: [{ data: [{ id: id(5), status: "pending" }] }, { data: null, error: {} }],
    prescout_assignments: [{ data: [] }],
    scouting_entries: [{ data: [] }],
    match_submissions: [{ data: [] }],
    assignment_clear_snapshots: [{ data: { id: id(6) } }],
  });
  const result = await assignmentOperation(db, actor, { action: "clear", eventId: id(3) });
  assert.equal("partial" in result && result.partial, true);
  assert.equal("undoSnapshotId" in result && result.undoSnapshotId, id(6));
});
test("missing or already restored snapshot cannot be replayed", async () => {
  const { db, writes } = fake({
    events: [{ data: { id: id(3) } }],
    matches: [{ data: [] }],
    assignment_clear_snapshots: [{ data: null }],
  });
  await assert.rejects(
    assignmentOperation(db, actor, { action: "restore", eventId: id(3), snapshotId: id(6) }),
    (e) => e instanceof MobileError && e.status === 409,
  );
  assert.equal(writes.length, 0);
});
test("prescout clear deletes only snapshotted IDs, preserving concurrent additions", async () => {
  const { db, writes } = fake({
    events: [{ data: { id: id(3) } }],
    matches: [{ data: [] }],
    prescout_assignments: [{ data: [{ id: id(8), event_id: id(3) }] }, { data: [{ id: id(8) }] }],
    scouting_entries: [{ data: [] }],
    assignment_clear_snapshots: [{ data: { id: id(6) } }],
  });
  await assignmentOperation(db, actor, { action: "clear", eventId: id(3) });
  const deletion = writes.find((w) => w.table === "prescout_assignments" && w.action === "delete");
  assert.ok(deletion);
  assert.deepEqual(deletion.filters.find(([key]) => key === "id")?.[1], [id(8)]);
  assert.ok(deletion.filters.some(([key, value]) => key === "event_id" && value === id(3)));
});
test("prescout clear keeps assignments that already have a submitted report", async () => {
  const { db, writes } = fake({
    events: [{ data: { id: id(3) } }],
    matches: [{ data: [] }],
    prescout_assignments: [
      {
        data: [
          { id: id(8), event_id: id(3), team_id: id(4), scout_user_id: id(7) },
          { id: id(9), event_id: id(3), team_id: id(5), scout_user_id: id(7) },
        ],
      },
      { data: [{ id: id(9) }] },
    ],
    scouting_entries: [{ data: [] }, { data: [{ team_id: id(4), scout_user_id: id(7) }] }],
    assignment_clear_snapshots: [{ data: { id: id(6) } }],
  });
  await assignmentOperation(db, actor, { action: "clear", eventId: id(3) });
  const snapshot = writes.find((w) => w.table === "assignment_clear_snapshots");
  assert.deepEqual(
    (snapshot?.value as any).prescout_assignments.map((a: any) => a.id),
    [id(9)],
  );
  const deletion = writes.find((w) => w.table === "prescout_assignments" && w.action === "delete");
  assert.deepEqual(deletion?.filters.find(([key]) => key === "id")?.[1], [id(9)]);
});
