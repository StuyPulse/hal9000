import assert from "node:assert/strict";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import test from "node:test";
import {
  CORE_STAT_IDS,
  CURRENT_SEASON,
  REBUILT_2026,
  SEASONS,
  emptyTeamStats,
  eventKeyYear,
  formatTeamStat,
  hasComparableValue,
  isArchivedEvent,
  seasonForEvent,
  seasonForForm,
  seasonForYear,
  startingSpotLabel,
} from "@wildcard/shared/src/seasons";
import { validateNativeEntry } from "@wildcard/shared/src/native-contracts";

test("events pick their season by year", () => {
  assert.equal(eventKeyYear("2026nyny"), 2026);
  assert.equal(eventKeyYear("demo"), null);
  assert.equal(seasonForEvent({ event_key: "2026cc" }), REBUILT_2026);
  // Manual events without a year in the key fall back to the start date, then the current season.
  assert.equal(
    seasonForEvent({ event_key: "manual-scrimmage", starts_at: "2026-10-01T12:00:00Z" }),
    REBUILT_2026,
  );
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
  const base = {
    id: "00000000-0000-4000-8000-000000000001",
    organization_id: "00000000-0000-4000-8000-000000000002",
    event_id: "00000000-0000-4000-8000-000000000003",
    team_id: "00000000-0000-4000-8000-000000000004",
    match_id: null,
    assignment_id: null,
    scout_user_id: "00000000-0000-4000-8000-000000000005",
    entry_type: "match",
    status: "draft",
    submitted_at: null,
  };
  assert.doesNotThrow(() =>
    validateNativeEntry({ ...base, form_version: 4, payload: REBUILT_2026.emptyMatchPayload() }),
  );
  assert.throws(() =>
    validateNativeEntry({
      ...base,
      form_version: 4,
      payload: { ...REBUILT_2026.emptyMatchPayload(), starting_spot: "moon" },
    }),
  );
  assert.throws(
    () =>
      validateNativeEntry({
        ...base,
        form_version: 4,
        payload: { ...REBUILT_2026.emptyMatchPayload(), climb: "L3" },
      }),
    /climb/,
  );
  assert.throws(
    () => validateNativeEntry({ ...base, entry_type: "pit", form_version: 2, payload: { climb: "yes" } }),
    /climb/,
  );
  assert.equal(
    REBUILT_2026.checkMatchPayload({ ...REBUILT_2026.emptyMatchPayload(), auto_fuel: 3 }),
    "Fuel totals do not match the scoring counters.",
  );
});

// Catches a half-added season: every piece a new game needs has to be there on both platforms.
for (const season of SEASONS)
  test(`${season.id} is complete`, () => {
    const stats = emptyTeamStats(season),
      official = season.stats.officialStats({ matches: [], teamId: "none", sort: () => null });
    const known = new Set<string>([...CORE_STAT_IDS, ...Object.keys(stats), ...Object.keys(official)]);
    const { summaryGroups, compareGroups, chartDefaults, picklist, timeline, alliance, labels } =
      season.stats;
    for (const group of [...summaryGroups, ...compareGroups]) {
      for (const column of group.columns)
        assert.ok(known.has(column.id), `${group.id}: unknown stat ${column.id}`);
      for (const id of (group.sections ?? []).flatMap((section) => section.ids))
        assert.ok(
          group.columns.some((column) => column.id === id),
          `${group.id}: section names ${id}`,
        );
    }
    const teamIds = [
      ...Object.keys(labels),
      ...chartDefaults,
      ...picklist.details.flatMap((detail) => (detail.peak ? [detail.avg, detail.peak] : [detail.avg])),
      ...alliance.phases.flatMap((phase) => [phase.avg, phase.peak]),
    ];
    for (const id of teamIds) assert.ok(id in stats, `unknown team stat ${id}`);
    const values = season.stats.reportValues(season.emptyMatchPayload());
    for (const id of [
      ...timeline.series.map((item) => item.id),
      ...timeline.defaultSeries,
      timeline.headline,
      ...season.report.phases.flatMap((phase) => phase.values.map((item) => item.stat)),
    ])
      assert.ok(id in values, `unknown report value ${id}`);
    assert.ok(season.matchPayloadSchema.safeParse(season.emptyMatchPayload()).success);
    assert.equal(season.checkMatchPayload(season.emptyMatchPayload()), null);
    for (const kind of ["pit", "pre_scout"] as const)
      assert.equal(season.manualForms[kind].formVersion, season.formVersions[kind]);
    const preScoutIds = season.manualForms.pre_scout.fields.map((field) => field.id);
    for (const column of season.preScoutColumns)
      assert.ok(preScoutIds.includes(column.id), `pre-scout column ${column.id} is not on the form`);
    const app = new URL("../../../mobile/", import.meta.url),
      web = new URL("../../", import.meta.url);
    for (const file of [
      new URL(`public/${season.fieldArt.file}`, web),
      new URL(`assets/${season.fieldArt.file}`, app),
    ])
      assert.ok(existsSync(file), `missing ${file.pathname}`);
    assert.ok(
      readFileSync(new URL("src/components/scouting-blocks/StartingSpotMap.tsx", app), "utf8").includes(
        `"${season.fieldArt.file}"`,
      ),
      "app field art table",
    );
    assert.ok(
      readFileSync(new URL("src/components/scouting-blocks/match-forms.tsx", app), "utf8").includes(
        `case "${season.id}"`,
      ),
      "app match form",
    );
    assert.ok(
      readFileSync(new URL("src/components/scouting-blocks/match-forms.tsx", web), "utf8").includes(
        `case "${season.id}"`,
      ),
      "website match form",
    );
  });

test("no two seasons share a form version", () => {
  for (const kind of ["match", "pit", "pre_scout"] as const)
    assert.equal(new Set(SEASONS.map((season) => season.formVersions[kind])).size, SEASONS.length);
});

test("averages with nothing behind them show a dash, counts show zero", () => {
  const column = (id: string) =>
    REBUILT_2026.stats.summaryGroups.flatMap((group) => group.columns).find((item) => item.id === id)!;
  const show = (id: string, values: Record<string, unknown>) =>
    formatTeamStat(REBUILT_2026.stats, column(id), (key) => values[key]);
  assert.equal(show("autoAvgScored", { matches: 0, autoAvgScored: 0 }), "—");
  assert.equal(show("autoAvgScored", { matches: 2, autoAvgScored: 0 }), "0.0");
  assert.equal(show("matches", { matches: 0 }), "0");
  assert.equal(show("tbaTotalFuel", { matches: 2, tbaTotalFuel: 0 }), "—");
  assert.equal(show("tbaTotalFuel", { matches: 0, tbaTotalFuel: 120 }), "120.0");
});

test("starting spots use the season's labels, and old ids stay readable", () => {
  assert.equal(startingSpotLabel(REBUILT_2026, "outpost-trench"), "Outpost Trench");
  assert.equal(startingSpotLabel(REBUILT_2026, "line-1"), "Line 1");
  assert.equal(startingSpotLabel(REBUILT_2026, null), "Not recorded");
});

// Game words belong in the season folder and that season's match form. Anywhere else, next year's events would show them.
test("shared code never names a game piece, field element or season", () => {
  const root = new URL("../../../../", import.meta.url);
  const allowed =
    /seasons\/|rebuilt-2026\/|rebuilt-match-form\.tsx$|match-forms\.tsx$|native-contracts\.ts$|\.test\.tsx?$|database\.types\.ts$/;
  const words = /\b(rebuilt|fuel|hub|hopper|ferry|ferried|depot|outpost|trench|REBUILT_\w+)\b/i;
  const found: string[] = [];
  for (const folder of ["apps/web/src", "apps/mobile/src", "apps/mobile/app", "packages/shared/src"])
    for (const name of readdirSync(new URL(folder, root), { recursive: true, encoding: "utf8" })) {
      const path = `${folder}/${name}`;
      if (!/\.tsx?$/.test(path) || allowed.test(path)) continue;
      const file = path.split("/").map(encodeURIComponent).join("/");
      const code = readFileSync(new URL(file, root), "utf8")
        .replace(/\/\*[\s\S]*?\*\//g, "")
        .replace(/(^|\s)\/\/.*$/gm, "");
      code.split("\n").forEach((line) => words.test(line) && found.push(`${path}: ${line.trim()}`));
    }
  assert.deepEqual(found, []);
});

test("Compare hides a metric only when no team has anything to show for it", () => {
  const { stats } = CURRENT_SEASON;
  const fuel = { id: "totalFuel" };
  const official = { id: "tbaTotalFuel" };
  const scouted = (id: string) => ({ matches: 4, totalFuel: 0, tbaTotalFuel: 0 })[id];
  const unseen = (id: string) => ({ matches: 0, totalFuel: 0, tbaTotalFuel: 0 })[id];
  // A scouted zero is real information; an official zero just means nothing was published.
  assert.equal(hasComparableValue(stats, fuel, [scouted, unseen]), true);
  assert.equal(hasComparableValue(stats, fuel, [unseen, unseen]), false);
  assert.equal(hasComparableValue(stats, official, [scouted, scouted]), false);
});
