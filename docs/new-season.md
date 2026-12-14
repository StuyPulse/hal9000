# New season guide

What has to change in HAL9000 when FRC releases a new game, what stays, and how to get the code ready before kickoff.

The 2027 game is **BIOCORE presented by Haas**. It is revealed at kickoff on **January 9, 2027**, 12:00 p.m. ET ([FIRST kickoff page](https://www.firstinspires.org/robotics/frc/kickoff)). The first official events are usually about seven weeks after kickoff.

## How FRC works, from a scouting point of view

### Stays the same every year

These rarely change and are safe to build into the core app.

- **Teams, events and matches.**
  - Teams are identified by number.
  - Event keys are `year + code` (`2026nyny`).
  - Match keys and levels: `qm`, `sf`, `f`.
- **Two alliances, red and blue, of three teams each.** Qualification alliances are random and change every match.
- **Event flow:**
  1. Practice matches.
  2. Qualification matches, ranked by ranking points (RP).
  3. Alliance selection, where the top seeds pick partners. This is where the picklist matters.
  4. A double-elimination playoff bracket among 8 alliances, followed by best-of-three finals.
- **Match phases:** autonomous (about 15–20 s), then driver-controlled teleop, then an endgame window in the last seconds.
- **Things a scout always records:**
  - Starting position.
  - Auto actions.
  - Scoring counts by phase.
  - Endgame result.
  - Defense played and received.
  - Fouls.
  - Breakdowns or no-show.
  - Free-text notes.
- **Things a pit scout always records:**
  - Drivetrain.
  - Dimensions and weight.
  - Driver experience.
  - Photos.
  - Auto routines.
  - What the robot can do.
- **Ranking points:**
  - A win and a tie always earn RP, plus a few bonus RPs for game-specific goals.
  - The exact numbers have changed before; 2025 raised a win to 3 RP.
- **The Blue Alliance API v3 structure:** events, teams, matches, rankings, OPRs and the ETag rules all stay the same.

### Changes every year

- **Game pieces, and how many kinds there are.** 2026 had one, FUEL; some years have two.
- **Scoring places and their point values,** including:
  - Auto bonuses.
  - Time windows, such as the 2026 active and inactive HUB shifts.
  - Multipliers.
- **The field:**
  - Its layout and image.
  - Starting zones.
  - Obstacles and crossings, such as the 2026 BUMP and TRENCH.
  - Where human players feed pieces in.
- **The endgame task.** 2026 had TOWER climbing with three rungs. Other years had parking, docking or hanging.
- **Which goals earn bonus RP, and their thresholds.**
- **Robot rules:** size limits, extension limits and height.
- **TBA `score_breakdown` field names.** These are a different object every year, as TBA notes in [How We Ship Match Breakdowns](https://blog.thebluealliance.com/2019/02/22/how-we-ship-match-breakdowns/).
  - Examples from 2026: `hubScore`, `autoTowerRobot1`, `endGameTowerRobot1`.
  - The extra ranking columns (`extra_stats_info`) change too.
- **Which mechanism types matter.** In 2026 these were shooter styles and hopper capacity; in other years they've been intakes, elevators or arms.

**Rule of thumb:** if it names a game piece, a field element, a scoring place or an endgame task, it belongs to the season. Everything else belongs to the core.

## Where HAL9000 stands today

**The app is not modular yet.**

- `form_definitions.schema_json` and the admin form publisher exist, but nothing that scouts or strategists use reads them. The admin forms page says so itself (`apps/web/src/app/admin/forms/page.tsx:13`).
- Every form, stat, chart and dashboard column is written by hand for REBUILT, on the website, in the app, in the shared package and in the database.
- On the plus side, the hard part (sync, QR relay, offline storage, assignments, picklist mechanics, TBA schedule import, auth and roles) is already game-agnostic.

### Stays as is

| Area | Where |
|---|---|
| Auth, roles, RLS, invites, suspensions | `apps/web/src/lib/auth/*`, migrations |
| Events, active event, TBA schedule import and live sync, team remaps | `lib/tba-matches.ts`, `lib/tba-live-sync.ts`, `lib/active-event.ts` |
| Match labels, match ordering | `lib/match-label.ts`, `lib/strategy-match-order.ts`, `apps/mobile/src/features/stats.ts:157-218` |
| Assignments, rosters, pre-scout assignments | `lib/admin/*`, `apps/mobile/src/core/assignments.ts` |
| Submission IDs, drafts, offline queue, upload by UUID, conflict checks | `lib/offline-*`, `apps/mobile/src/core/sync-model.ts`, `data.ts:43-60` |
| QR relay: fountain code, batches, signing, scanner | `packages/shared/src/{fountain-qr,qr-batch,relay-contract}.ts`, `apps/mobile/src/core/relay-*` |
| Picklist ordering, tiers, tags, drag, selection state | `lib/picklist-order.ts`, `picklist-board.tsx` (everything except the stat chips) |
| Pit photos, strategy drawing storage, content safety | various |
| TBA rankings, record, OPR | `lib/tba-event-stats.ts` (`fetchTbaRankings`, `tbaMetric`) |
| Database tables | `scouting_entries`, `matches` (`tba_score_breakdown` is plain JSON), `event_teams`, picklists. All are keyed by event, so 2026 data stays separate from 2027 data. |

### Changes every season

These are the places that name 2026 things today.

**Forms (what scouts fill in)**
- Web match form: `apps/web/src/app/scout/match/[matchId]/rebuilt-match-form.tsx`.
  - Starting spots at lines 37-45.
  - Breakage tags at line 46.
  - Payload built at lines 163-174.
  - `form_version: 4` at line 182.
- App match form: `apps/mobile/app/match/[id].tsx`.
  - Spots at lines 19-27.
  - Counters at lines 99 and 111.
  - Breakage at lines 142-154.
- App defaults:
  - `apps/mobile/src/core/rebuilt.ts`: the normalizer, `STARTING_SPOTS`, `BREAKAGE_TAGS`.
  - `emptyRebuilt()` in `apps/mobile/src/core/data.ts:62`.
  - `form_version` 4/2 in `context.tsx:205`.
- Pit and pre-scout forms:
  - Web: `apps/web/src/app/scout/manual/manual-scouting.tsx`.
    - Pre-scout fields at lines 15-23.
    - Pit fields at lines 36-73: hopper capacity, bump/trench, active/inactive HUB.
  - App: `apps/mobile/src/features/manualFields.ts` and `ManualScouting.tsx`.

**Validation**
- Shared contract: `packages/shared/src/native-contracts.ts`.
  - `rebuiltPayloadSchema` at lines 5-11.
  - The `form_version===4` branch at line 22.
  - The bans on `climb` and `shifts` at lines 21 and 24. These would block a climbing endgame.
- Server upload check: `apps/web/src/lib/mobile/operations.ts`.
  - Lines 65-76 require version 4 or 2, whitelist the starting spots, and check that `auto_fuel` equals shoot plus ferry.
- Database checks on `scouting_entries.payload`:
  - `scouting_entries_match_payload_shape_check`. The current version is in `supabase/migrations/20260914024556_allow_trench_starting_spots.sql`.
  - The pit and pre-scout shape checks, in `20260906041940_align_scouting_forms_and_global_documents.sql:42-48`.
- Database function `mobile_correct_manual_report` accepts only `form_version` 4 (`20261013143440_mobile_device_keys_and_event_activation.sql:103`).
- `event_teams.shooter_type` is limited to 8 shooter styles from 2026 (`20260913193329_add_event_team_robot_profiles.sql`).

**Stats and dashboards (what strategists read)**
- Web:
  - `lib/scouting-stats.ts`: the stat shape and `reportValues`, lines 8-59.
  - The team page re-implements the same reads (`teams/[teamNumber]/page.tsx:20-37`).
  - `team-match-timeline.tsx`, `lib/timeline-ferry.ts`, `components/scouting-payload.tsx`.
  - The QR receipt table at `components/qr-handoff.tsx:163`.
  - `summary/*`, `compare/*`, `strategy/match-strategy-panel.tsx:57-69` ("Expected fuel").
  - The stat chips in `picklist-board.tsx:393-397`, and `components/stats-graph.tsx:6`.
- App:
  - `apps/mobile/src/features/stats.ts`, lines 10-43 and 220-240.
  - `StrategyViews.tsx`, lines 93-136, 250, 982-1014 and the match summaries.
  - `MetricChart.tsx:10-18`, `reportDetail.ts:20-56`.

**TBA score data**
- Web:
  - `lib/official-fuel-stats.ts`: `hubScore`.
  - `lib/tba-event-stats.ts:16-34`: `officialClimb` reads `autoTowerRobotN` and `endGameTowerRobotN`.
  - The ranking regexes in `summary/page.tsx:24` and `compare/page.tsx:47`.
- App: `stats.ts:292-328` and `stats.ts:404-416`.

**Field art**
- The image is `2026-field-map.png`: `apps/web/public/` (used by `globals.css` at lines 200, 250, 269 and 878) and `apps/mobile/assets/`.
- Its 1380×674 shape is built into `components/auto-path-drawer.tsx:9-10`, `apps/mobile/src/features/autoPath.ts:8-9` and `layout-model.ts:16`.
- The blue-alliance view is rotated and mirrored to match.

**Copy and defaults**
- `DEFAULT_2026_FORM` in `packages/shared/src/index.ts:42-53`. It's used by the admin publisher, the app's FormBuilder and demo mode.
- "Fuel" and "HUB" labels across the dashboards.
- The placeholder event key `2026nyhv` in `EventBootstrap.tsx:25`.

**Out-of-date docs**
- `docs/architecture.md:15` says season fields live only in `schema_json`. That isn't true today.
- `docs/data-model.md` still describes `match_submissions`, not `scouting_entries`.
- `packages/shared/src/database.types.ts` only covers the Phase 1 tables and needs regenerating.

## The forms a new season needs

| Form | What changes | What carries over |
|---|---|---|
| **Match form** (new each year) | Starting spots on the new field, scoring counters per game piece and per place, the endgame result, game-specific auto actions, the breakage tag list (named after that year's mechanisms) | No-show, fouls, defense played (1-10) and teams defended, robot broke plus time, comments, the match and team picker, assignment link |
| **Pit form** (partly new) | Mechanism questions (scoring method, intake type, capacity), which obstacles the robot can cross, which endgame it can do, preferred scoring places | Drivetrain, dimensions, weight, driver and operator experience, auto routines drawing and notes, photos |
| **Pre-scout form** (partly new) | Auto routines and scoring stats from video, endgame | With-them and against-them notes, general notes, average pieces |
| **Robot profile** (`event_teams`) | `shooter_type` gets replaced by that year's main mechanism | `drivetrain_type` |
| **Strategist metrics** | Which numbers become columns, charts, compare rows and picklist chips; expected points per match | Ranking, W-L-T, OPR, reliability (broke %, no-show %) |
| **TBA mapping** | Which `score_breakdown` keys give official scoring and endgame per robot, and which ranking columns to show | Everything else from TBA |
| **Field art** | New field image, its aspect ratio, starting spot coordinates | The canvas and drawing code |

## The plan

You can ship next season in either of two ways.

- **A. Rewrite in January, as in 2026.** Copy each REBUILT file and edit it. This works, but it touches about 40 files across both apps, the shared package and the database, all during build season. The 2026 events also stop displaying correctly once the stats code expects the new keys.
- **B. Put the season in one place now.** Do this in December, before kickoff. **Recommended.**

### Progress

- **Done: steps 1, 2 and 7 (in part), plus the archive.**
  - `packages/shared/src/seasons/` holds the season type, `rebuilt-2026.ts` and the registry (`seasonForEvent`, `seasonForForm`, `isArchivedEvent`).
  - Validation looks up the report's season by form version: the shared contract, the upload and correction APIs, and manual-report correction.
  - Both apps' match forms take their spots, breakage tags and versions from `REBUILT_2026`.
  - The TBA readers and ranking columns follow the event's season, so archived events keep reading their own year's data.
  - The admin and demo form defaults use the current season.
  - The events page (website) and the event list in Settings (app) put finished seasons in a collapsed "Past seasons" archive.
- **Not started: steps 3–6 and 8.**
  - Metric-driven dashboards.
  - Generic pit and pre-scout renderer.
  - Match-form building blocks.
  - Dropping the database checks.
  - Doc refresh.
- **To add a game:**
  1. Create `seasons/<game>-<year>.ts` and append it to `SEASONS` in `seasons/index.ts`.
  2. Give it new form versions. Each season's versions must be unique, because old reports find their season by version.
  3. Never delete an old season.

### B in detail

1. **Make a season module.**
   - Add `packages/shared/src/seasons/rebuilt-2026/`, holding everything listed under "Changes every season" as data and functions:
     - The match, pit and pre-scout field lists.
     - The payload Zod schemas and normalizer.
     - The empty payload.
     - Starting spots with their coordinates.
     - Breakage tags.
     - The metric definitions: id, label, how to compute it from a report, and whether higher is better.
     - The TBA breakdown mapping.
     - The field image name and aspect ratio.
     - The form versions.
   - Move the current REBUILT code into it without changing what it does.
2. **Pick the season by event year.** Add a registry, `seasonForEvent(event)`, that maps the year in `event_key` to a module. That way 2026 events keep showing 2026 stats after 2027 starts, and next year's work is adding a `biocore-2027` folder.
3. **Make the stats, summary, compare, timeline, picklist chips, strategy panel and charts loop over the module's metrics instead of naming fuel fields.**
   - This is the biggest change.
   - It also removes duplicated code, such as the team page re-implementing `reportValues`.
4. **Render pit and pre-scout from field lists.** They're plain fields already (numbers, choices, text, yes/no), so a generic renderer driven by the module, or later by `schema_json`, removes two hand-written forms on each platform.
5. **Keep the match form as coded components, built from shared blocks.** Speed matters most for the scout, and the form has custom input (the field map, tally buttons). Build it from reusable pieces:
   - Starting spot on a map.
   - Tally counter.
   - Fouls.
   - Defense.
   - Breakage.
   - Notes.
   A new game then means arranging these blocks plus one or two new ones, not starting from scratch.
6. **Move validation out of the database.**
   - Write one migration that drops the three payload shape checks and generalizes `shooter_type`. It should become plain text, or a `robot_profile` JSON column.
   - Make `mobile_correct_manual_report` accept any match form version.
   - From then on, the version-specific Zod schemas in the season module are the only validation, used by the browser, the app and the upload API. Each season then needs no migration.
7. **Handle versions together.**
   - `form_version` comes from the season module, not literals spread across files.
   - Every validator (shared contract, `operations.ts`) dispatches by version and still accepts older versions, so 2026 reports in an offline queue or a QR batch still upload.
   - Check that an older app build shows a clear "update the app" message for a version it doesn't know, rather than failing silently.
8. **Fix the docs.** Update `architecture.md` and `data-model.md`, and regenerate `database.types.ts`.

What stays out of scope: a no-code builder where admins design the match form in the browser. The current `form_definitions` publisher could grow into that, but it's a big project, and a coded match form built from shared blocks is faster to make fast and error-proof. Keep `form_definitions` for small changes made between events, such as tweaking labels and choices or adding a pit question. Wire it up after step 4 if it's needed.

## Kickoff-week checklist (January 9, 2027 onward)

Once step B is done, the per-season work is:

1. Read the game manual. List:
   - the game pieces
   - the scoring places and points
   - the auto rules
   - the endgame
   - the bonus RPs
   - the field obstacles
2. Pick the scouting fields as a team. Every extra tap costs a data point, so keep the match form to what strategy actually uses.
3. Create `seasons/biocore-2027/`:
   - Field lists.
   - Payload schemas with new form versions.
   - Starting spots with coordinates on the new field image.
   - Breakage tags.
   - Metrics.
   - Field image.
4. Assemble the match form from the shared blocks, adding a block only for a genuinely new input.
5. After week 0 or week 1 events post scores on TBA, check the real `score_breakdown` keys and fill in the TBA mapping. TBA field names aren't final until real matches are played.
6. Run a mock match on both apps: offline, QR to master, upload, and check the dashboard numbers.
7. Ship an app build to TestFlight and Play internal testing early. Store review takes days, and scouts on old builds will write the old form.
8. Before each event, run the competition checklist in `AGENTS.md`.

## Sources

- [FIRST kickoff page](https://www.firstinspires.org/robotics/frc/kickoff)
- [BIOCORE events for 2027](https://www.firstinspires.org/community-blog/2026-biocore-events-for-2027)
- [FRC game and season](https://www.firstinspires.org/robotics/frc/game-and-season)
- [TBA: How We Ship Match Breakdowns](https://blog.thebluealliance.com/2019/02/22/how-we-ship-match-breakdowns/)
- [TBA API v3 docs](https://thebluealliance.com/apidocs/v3)
- [FRC game manual, match play](https://frc-game-manual-rst.readthedocs.io/en/latest/gen/section_4.html)
