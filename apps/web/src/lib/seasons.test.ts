import assert from "node:assert/strict";
import test from "node:test";
import { CURRENT_SEASON, REBUILT_2026, eventKeyYear, isArchivedEvent, seasonForEvent, seasonForForm, seasonForYear } from "@wildcard/shared/src/seasons";
import { validateNativeEntry } from "@wildcard/shared/src/native-contracts";

test("events pick their season by year", () => {
  assert.equal(eventKeyYear("2026nyny"), 2026);
  assert.equal(eventKeyYear("demo"), null);
  assert.equal(seasonForEvent({ event_key: "2026cc" }), REBUILT_2026);
  // Manual events without a year in the key fall back to the start date, then the current season.
  assert.equal(seasonForEvent({ event_key: "manual-scrimmage", starts_at: "2026-10-01T12:00:00Z" }), REBUILT_2026);
  assert.equal(seasonForEvent({ event_key: "manual-scrimmage" }), CURRENT_SEASON);
  // Years before the oldest known season use the oldest one rather than failing.
  assert.equal(seasonForYear(2019), REBUILT_2026);
});

test("reports find the season that wrote them", () => {
  assert.equal(seasonForForm("match", 4), REBUILT_2026);
  assert.equal(seasonForForm("pit", 2), REBUILT_2026);
  assert.equal(seasonForForm("match", 99), undefined);
});

test("a season is archived once the next year starts", () => {
  assert.equal(isArchivedEvent({ event_key: "2026nyny" }, new Date("2026-12-14T12:00:00")), false);
  assert.equal(isArchivedEvent({ event_key: "2026nyny" }, new Date("2027-01-09T12:00:00")), true);
  assert.equal(isArchivedEvent({ event_key: "2025nyny" }, new Date("2026-03-01T12:00:00")), true);
  assert.equal(isArchivedEvent({ event_key: "manual" }, new Date("2027-03-01T12:00:00")), false);
});

test("validation follows the report's season", () => {
  const base = { id: "00000000-0000-4000-8000-000000000001", organization_id: "00000000-0000-4000-8000-000000000002", event_id: "00000000-0000-4000-8000-000000000003", team_id: "00000000-0000-4000-8000-000000000004", match_id: null, assignment_id: null, scout_user_id: "00000000-0000-4000-8000-000000000005", entry_type: "match", status: "draft", submitted_at: null };
  assert.doesNotThrow(() => validateNativeEntry({ ...base, form_version: 4, payload: REBUILT_2026.emptyMatchPayload() }));
  assert.throws(() => validateNativeEntry({ ...base, form_version: 4, payload: { ...REBUILT_2026.emptyMatchPayload(), starting_spot: "moon" } }));
  assert.throws(() => validateNativeEntry({ ...base, form_version: 4, payload: { ...REBUILT_2026.emptyMatchPayload(), climb: "L3" } }), /climb/);
  assert.throws(() => validateNativeEntry({ ...base, entry_type: "pit", form_version: 2, payload: { climb: "yes" } }), /climb/);
  assert.equal(REBUILT_2026.checkMatchPayload({ ...REBUILT_2026.emptyMatchPayload(), auto_fuel: 3 }), "Fuel totals do not match the scoring counters.");
});
