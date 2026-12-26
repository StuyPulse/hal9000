import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { swapRow, type RowAccess } from "./swap-row";

type Row = { revision: number; acknowledged?: number };

function store(value: Row | null, beforeReplace?: () => Row | null) {
  let raw = value && JSON.stringify(value);
  const access: RowAccess = {
    read: async () => raw,
    replace: async (previous, next) => {
      const edit = beforeReplace?.();
      if (edit) raw = JSON.stringify(edit);
      if (raw !== previous) return false;
      raw = next;
      return true;
    },
  };
  return { access, value: () => raw && (JSON.parse(raw) as Row) };
}

test("an edit saved during an acknowledgement is kept", async () => {
  let edits = 1;
  const row = store({ revision: 1 }, () => (edits-- > 0 ? { revision: 2 } : null));
  await swapRow<Row>(row.access, (latest) => ({ ...latest, acknowledged: 1 }));
  assert.deepEqual(row.value(), { revision: 2, acknowledged: 1 });
});

test("a missing row is left alone and a row that never settles reports it plainly", async () => {
  const missing = store(null);
  await swapRow<Row>(missing.access, (latest) => latest);
  assert.equal(missing.value(), null);
  let revision = 1;
  const busy = store({ revision }, () => ({ revision: ++revision }));
  await assert.rejects(
    swapRow<Row>(busy.access, (latest) => latest),
    /busy saving/,
  );
});

test("report storage never opens a second database connection", () => {
  const source = readFileSync(new URL("./storage.ts", import.meta.url), "utf8");
  assert.doesNotMatch(source, /withExclusiveTransactionAsync/);
});
