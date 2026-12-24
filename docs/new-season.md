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

See [frc-season-patterns.md](frc-season-patterns.md) for how each game from 2022 to 2026 changed these.

## Where HAL9000 stands today

**The website and the app are modular.** Everything that names a 2026 game piece, field element or endgame task lives in `packages/shared/src/seasons/rebuilt-2026/`, plus one match form on each platform. Pages ask the event's season for their fields, columns, charts and labels.

- **The season is picked from the event.** `seasonForEvent(event)` uses the year in the event key (`2026nyny`). 2026 events keep their 2026 forms and stats after 2027 is added.
- **Reports are read by form version.** `seasonForForm(kind, version)` finds the season that wrote a report, so old reports still open, upload and scan from QR.
- **2026 is the archive.** Once a season ends, its events move to a closed "Past seasons" list on the Events page and in the app's Settings. Nothing is deleted.

### Not done yet

- **The production database still has the 2026-only checks.** Apply `supabase/migrations/20261214000000_season_agnostic_payload_checks.sql` before the first 2027 report. Until then the database rejects any starting spot or endgame it doesn't know.
- **Old app builds don't know new form versions.** Everyone needs the new build before the first event.

### Extra questions, no code needed

Admins can add up to 12 questions to the end of the match, pit and pre-scout forms, on the site (Admin, Form questions) or in the app (Organization setup, Questions). Use them for anything the season's own form misses. A new game still needs its own match form.

- Each publish adds a version to `form_definitions` for that season. Scouts get the newest one; phones get it on the next event refresh, and saved website pages when they are saved again.
- Answers are stored in the report as `extra_answers`, with the question's wording, so old reports still read correctly after a question changes.
- Counts, ratings and yes/no answers become columns on Data and Compare. A report without an answer is left out of the average, not counted as zero.
- The code is `packages/shared/src/seasons/extra-questions.ts`.

### What a season module holds

The `Season` type in `packages/shared/src/seasons/types.ts` is the full list. TypeScript reports anything missing.

| Field | What it is |
|---|---|
| `id`, `year`, `name`, `gamePiece` | `biocore-2027`, 2027, the game's name, the main piece |
| `formVersions` | Version stamped on match, pit and pre-scout reports. **Never reuse a number from an older season.** |
| `fieldArt` | Field image file name and size |
| `startingSpots`, `legacyStartingSpotIds` | Spots with their position on the image, and ids old reports may still use |
| `breakageTags` | What can break on this year's robots |
| `matchPayloadSchema`, `checkMatchPayload`, `rejectedKeys`, `emptyMatchPayload` | What a valid match report looks like, and a blank one |
| `manualForms` | Pit and pre-scout questions. Both platforms draw these from the list, so there is no form code to write. |
| `report`, `preScoutColumns` | How saved reports are shown |
| `robotMechanism` | The one mechanism worth sorting teams by. It is saved in `event_teams.shooter_type`; only the column name is from 2026. |
| `defaultForm` | Example for the admin form publisher |
| `stats` | Every number strategists see (below) |

`stats` (the `SeasonStats` type in `stats-types.ts`) has four jobs:

- **Scout numbers:** `reportValues` reads one report, `teamStats` turns a team's matches into averages and peaks.
- **Official numbers:** `officialStats` reads The Blue Alliance's `score_breakdown`.
- **Tables:** `summaryGroups` and `compareGroups`. Each column has a label, a format and whether higher is better. Decimals default to 1, or 0 for percents; set `digits` to change that.
- **Everything else:** picklist chips, match timeline, team cards and match-plan totals.

If TBA only gives a number for the whole alliance, say so in its label ("Alliance fuel"). Otherwise a weak robot with strong partners looks good.

## Add a season

1. **Copy the module.** Copy `packages/shared/src/seasons/rebuilt-2026/` to `biocore-2027/` and work through the table above with new form versions.
2. **Register it.** Add it to the end of `SEASONS` in `packages/shared/src/seasons/index.ts`. Never remove an old season.
3. **Add the field image** to both `apps/web/public/` and `apps/mobile/assets/`, then add a line to the `FIELD_ART` table in `apps/mobile/src/components/scouting-blocks/StartingSpotMap.tsx`. The app can only show images named in code.
   - **Export it at 1380×674**, red alliance on the left. Saved drawings use those coordinates on every device, and a different shape would shift them.
4. **Build the match form on each platform** from the shared blocks: no-show, starting spot map, tally counter, defense, breakage and comments. Copy the 2026 form and swap the middle:
   - Website: `apps/web/src/app/scout/match/[matchId]/rebuilt-match-form.tsx`
   - App: `apps/mobile/src/components/scouting-blocks/rebuilt-2026/RebuiltMatchForm.tsx`
5. **Turn the form on.** Add the season id and a case to `match-forms.tsx` in `scouting-blocks/` on each platform.
6. **Run the tests**, with `npm test` in `apps/web` and in `apps/mobile`. `apps/web/src/lib/seasons.test.ts` checks every season: unique form versions, every column pointing at a real stat, the field image in both places, and the form switches. It also fails if shared code names a game piece or field element, such as "fuel" or "hub"; each January, add the new game's words to that test.

Only add a new shared block if the game needs an input that doesn't exist yet.

## The forms a new season needs

| Form | What changes | What carries over |
|---|---|---|
| **Match form** (new each year) | Starting spots, scoring counters per game piece and place, the endgame, game-specific auto actions, breakage tags | No-show, fouls, defense (1-10) and teams defended, robot broke and when, comments |
| **Pit form** (partly new) | Mechanism questions, obstacles the robot can cross, endgame, preferred scoring places | Drivetrain, dimensions, weight, drive team experience, auto drawing and notes, photos |
| **Pre-scout form** (partly new) | Auto routines and scoring from video, endgame | With-them and against-them notes, general notes, average pieces |

## Kickoff-week checklist (January 9, 2027 onward)

1. Read the game manual. List the game pieces, scoring places and points, auto rules, endgame, bonus RPs and field obstacles.
2. Pick the scouting fields as a team. Every extra tap costs a data point, so keep only what strategy will use.
3. Follow "Add a season" above.
4. Apply the database migration if it isn't already, after a backup.
5. Run a mock match on both apps: offline, QR to a master phone, upload, then check the dashboard numbers.
6. Send an app build to TestFlight and Play internal testing early. Store review takes days, and old builds only have the old form.
7. After the first events post scores, compare the real `score_breakdown` keys with `officialStats`. TBA's names aren't final until real matches are played.
8. Before each event, run the competition checklist in `AGENTS.md`.

## Sources

- [FIRST kickoff page](https://www.firstinspires.org/robotics/frc/kickoff)
- [BIOCORE events for 2027](https://www.firstinspires.org/community-blog/2026-biocore-events-for-2027)
- [FRC game and season](https://www.firstinspires.org/robotics/frc/game-and-season)
- [TBA: How We Ship Match Breakdowns](https://blog.thebluealliance.com/2019/02/22/how-we-ship-match-breakdowns/)
- [TBA API v3 docs](https://thebluealliance.com/apidocs/v3)
- [FRC game manual, match play](https://frc-game-manual-rst.readthedocs.io/en/latest/gen/section_4.html)
