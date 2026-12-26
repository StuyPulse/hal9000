import test from "node:test";
import assert from "node:assert/strict";
import { friendlyError, GENERIC_ERROR, isSessionTooNew } from "./friendly-error";

test("maps network, auth and permission errors to plain language", () => {
  assert.match(friendlyError(new Error("Network request failed")), /No connection/);
  assert.match(
    friendlyError(new Error('new row violates row-level security policy for table "scouting_entries"')),
    /permission/,
  );
  assert.match(friendlyError({ message: "JWT expired" }), /Sign in again/);
  assert.match(friendlyError("Invalid login credentials"), /email or password/);
  assert.match(
    friendlyError(new Error('duplicate key value violates unique constraint "x"')),
    /already exists/,
  );
});
test("keeps readable messages and hides technical ones", () => {
  assert.equal(friendlyError(new Error("Pick a team first.")), "Pick a team first.");
  assert.equal(friendlyError(new Error('relation "foo" does not exist PGRST205')), GENERIC_ERROR);
  assert.equal(friendlyError(undefined, "Could not save."), "Could not save.");
});
test("a session refused by clock drift is told apart from an ended one", () => {
  assert.ok(isSessionTooNew({ message: "JWT issued at future" }));
  assert.ok(!isSessionTooNew({ message: "JWT expired" }));
  assert.ok(!isSessionTooNew(null));
  assert.match(friendlyError({ message: "JWT issued at future" }), /still finishing/);
});

test("a local database error never shows its technical text", () => {
  const locked =
    "FunctionCallException: Calling the 'finalizeAsync' function has failed (at ExpoModulesCore/AsyncFunctionDefinition.swift:123)\n→ Caused by: SQLiteErrorException: Error code 5: database is locked";
  assert.match(friendlyError(locked), /busy saving/);
  assert.equal(friendlyError("SQLiteErrorException: Error code 13: database or disk is full"), GENERIC_ERROR);
});
