import test from "node:test";
import assert from "node:assert/strict";
import { isAlreadyStored, photoStoragePath } from "./pit-photo-path";

const photo = { id: "p1", event_id: "e1", team_id: "t1", uploaded_by: "u1", type: "image/webp" };

test("a photo keeps one path in its owner's folder across retries", () => {
  assert.equal(photoStoragePath(photo), "u1/e1/t1/p1.webp");
  assert.equal(photoStoragePath({ ...photo }), photoStoragePath(photo));
  assert.notEqual(photoStoragePath({ ...photo, id: "p2" }), photoStoragePath(photo));
});

test("only an already-stored answer counts as delivered", () => {
  assert.ok(isAlreadyStored({ message: "The resource already exists" }));
  assert.ok(isAlreadyStored({ code: "23505", message: "" }));
  assert.ok(!isAlreadyStored({ message: "new row violates row-level security policy" }));
  assert.ok(!isAlreadyStored({ message: "Failed to fetch" }));
});
