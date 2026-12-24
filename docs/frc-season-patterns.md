# FRC season patterns (2022-2026)

What changed from game to game over the last five FRC seasons, and what that means for the shape of a HAL9000 season module. Read with [new-season.md](new-season.md). Facts marked *(unconfirmed)* come from memory or a single unofficial source and should be checked against that year's game manual.

This repo has no history before 2026: the first commit is from August 2026 and every form version (`form_version` 1-4) is REBUILT. The only past-season lessons inside the repo are within-season ones: starting spots were renamed (`line-1`/`line-2` are now legacy ids), trench starting spots were added mid-season, breakage became a list of timestamped issues, and "ferry" was split out from "shoot". Expect the same churn in 2027, so a season needs a way to keep reading old ids.

## 1. Per-year comparison

| | 2022 RAPID REACT | 2023 CHARGED UP | 2024 CRESCENDO | 2025 REEFSCAPE | 2026 REBUILT |
|---|---|---|---|---|---|
| Piece kinds | 1 (CARGO, alliance-colored) | 2 (cone, cube) | 1 (NOTE) | 2 (CORAL, ALGAE) | 1 (FUEL) |
| Scoring places (auto / teleop pts) | Upper HUB 4/2, Lower HUB 2/1 | GRID rows: top 6/5, mid 4/3, bottom 3/2; LINK 5 | SPEAKER 5/2 (amplified 5), AMP 2/1, TRAP 5 | REEF L1 3/2, L2 4/3, L3 6/4, L4 7/5; PROCESSOR 6, NET 4 | Active HUB 1/1, inactive HUB 0 |
| Auto | 15 s *(unconfirmed)*; TAXI 2 | 15 s *(unconfirmed)*; MOBILITY 3; dock 8 / engage 12 (one robot) | 15 s *(unconfirmed)*; LEAVE 2 | 15 s *(unconfirmed)*; LEAVE 3 | 20 s; TOWER L1 15 (max 2 robots); no leave points |
| Teleop windows | none | none | AMP "amplified" 10 s window, triggered by HP | none | TRANSITION 10 s, four 25 s alliance SHIFTS (HUB active/inactive), END GAME 30 s |
| Endgame, per robot | HANGAR: Low 4, Mid 6, High 10, Traversal 15 | Park 2, Docked 6, Engaged 10 (shared CHARGE STATION) | Park 1, Onstage 3, Spotlit +1, Harmony +2, Trap 5 | Park 2, Shallow cage 6, Deep cage 12 | TOWER L1 10, L2 20, L3 30 |
| Win / tie RP | 2 / 1 | 2 / 1 | 2 / 1 | 3 / 1 | 3 / 1 |
| Bonus RPs | Cargo: 20 cargo (18 with QUINTET, 5 in auto); Hangar: 16 pts | Sustainability: 5 links (4 with coop; raised to 6/5 after week 6); Activation: 26 charge pts | Melody: 18 notes (21 DCMP, 25 CMP; coop 15/18/21); Ensemble: 10 stage pts + 2 robots onstage | Auto: all robots leave + 1 coral; Coral: 5 per level on all 4 (3 levels with coop); Barge: 14 pts (one source says 16, *unconfirmed*) | Energized: 100 fuel (240 DCMP, 360 CMP); Supercharged: 360 (360 DCMP, 500 CMP); Traversal: 50 tower pts |
| Coopertition | QUINTET (own alliance, not co-op) | 3+ pieces in each alliance's co-op grid | Both alliances use AMP co-op button in first 45 s of teleop | 2 algae in each PROCESSOR | None in scoring |
| Human player | Feeds/throws cargo from TERMINAL | Loads pieces at single/double SUBSTATION | Feeds SOURCE; triggers amplify and co-op; throws notes onto MICROPHONE | Feeds CORAL STATION; throws algae into NET | Feeds FUEL via OUTPOST/CHUTE (about 25 held) |
| Obstacles / crossings | HANGAR, TARMAC, launch pads | CHARGE STATION (ramp you drive over) | STAGE (drive under) | REEF, BARGE, CAGES | BUMP (over) and TRENCH (under, 22.25 in clearance *(unconfirmed)*) |
| Fouls (minor/major) | 4 / 8 | 5 / 12 | 2 / 5 | 2 / 6 | 5 / 15 |
| Robot limits that matter in pits | Max height 5 ft 6 in; 120 in perimeter *(unconfirmed)* | 6 ft 6 in height, 48 in extension *(unconfirmed)* | 4 ft height, 12 in extension *(unconfirmed)* | 110 in perimeter *(unconfirmed)* | 110 in perimeter, 30 in height, 12 in one-side extension *(team source)*; up to 8 fuel preload |
| TBA per-robot fields | `taxiRobotN`, `endgameRobotN` (None/Low/Mid/High/Traversal) | `mobilityRobotN`, `autoChargeStationRobotN`, `endGameChargeStationRobotN` (None/Park/Docked); alliance `autoBridgeState`/`endGameBridgeState` (Level/NotLevel) | `autoLineRobotN`, `endGameRobotN` (None/Parked/StageLeft/Center/Right *(stage names unconfirmed)*) | `autoLineRobotN`, `endGameRobotN` (None/Parked/ShallowCage/DeepCage) | `autoTowerRobotN`, `endGameTowerRobotN` (None/Level1/2/3) |
| TBA alliance scoring fields | `autoCargoUpper{Near,Far,Red,Blue}` and `Lower…`, same for teleop; `cargoBonusRankingPoint`, `hangarBonusRankingPoint`, `quintetAchieved` | `autoCommunity`/`teleopCommunity` grids (B/M/T rows), `autoGamePieceCount`, `links`, `sustainabilityBonusAchieved`, `activationBonusAchieved`, `coopertitionCriteriaMet` | `autoSpeakerNoteCount`, `autoAmpNoteCount`, `teleopSpeakerNoteCount`, `teleopSpeakerNoteAmplifiedCount`, `teleopAmpNoteCount`, `endGameNoteInTrapPoints`, `endGameHarmonyPoints`, `melodyBonusAchieved`, `ensembleBonusAchieved` | `autoReef`/`teleopReef` (`topRow`/`midRow`/`botRow` node booleans, `trough`, `tba_*RowCount`), `netAlgaeCount`, `wallAlgaeCount`, `autoBonusAchieved`, `coralBonusAchieved`, `bargeBonusAchieved` | `hubScore` {`autoPoints`, `transitionCount`, `shift1Count`-`shift4Count`, `endgameCount`, `teleopPoints`, `totalPoints`}, `energizedAchieved`, `superchargedAchieved`, `traversalAchieved` |
| TBA ranking sort order | Ranking Score, Avg Match, Avg Hangar, Avg Taxi + Auto Cargo | Ranking Score, Avg Match, Avg Charge Station, Avg Auto | Ranking Score, Avg Coop, Avg Match, Avg Auto, Avg Stage | Ranking Score, Avg Coop, Avg Match, Avg Auto, Avg Barge | Ranking Score, Avg Match, Avg Auto Fuel, Avg Tower |

Every year also has `autoPoints`, `teleopPoints`, `totalPoints`, `foulPoints` or `foulCount`/`techFoulCount` (2026: `minorFoulCount`/`majorFoulCount`), `adjustPoints` and `rp` per alliance.

## 2. What stays, what changes

**Always the same (2022-2026)**
- Two alliances of three; qualification then playoff; auto, then teleop, then an endgame window.
- Points for scoring pieces, higher in auto than teleop (every year except 2026, where fuel is 1 point in both).
- A per-robot endgame outcome that is an ordered ladder ending in "none" (hang levels, dock/engage, park/onstage, cage depth, tower levels). TBA always reports it per robot as a string enum.
- A per-robot auto action TBA reports per robot: taxi/mobility/leave in 2022-2025, auto tower L1 in 2026.
- Ranking Score first in the TBA sort order, then usually Avg Match and one or two game-specific averages.
- A human player feeding pieces at a station.
- Two foul tiers (foul/tech foul, renamed minor/major in 2025).
- Scouted piece counts are mostly alliance-level in TBA, so scouts are the only per-robot source for scoring.

**Changes every year**
- Piece names and count (1 or 2 kinds), scoring places, and how many levels each place has (2 hub levels, 3 grid rows, 4 reef levels, 1 hub).
- Point values per place per period.
- Endgame ladder names, points, and which can be done in auto.
- Bonus RP names, what they count (pieces, points, robot states), and thresholds.
- TBA field names and nesting (flat counts in 2024, nested grids in 2023 and 2025, nested `hubScore` in 2026).
- TBA ranking sort columns.
- Field obstacles and starting-zone layout.

**Sometimes changes**
- Win RP: 2 through 2024, 3 since 2025 (bonus RPs went from 2 to 3 per match at the same time).
- Bonus thresholds that rise at district championships and the FIRST Championship (2024, 2026) or mid-season (2023 sustainability, 2025 coral).
- Coopertition: present 2023-2025, absent in 2022 and 2026; when present it lowers another RP's threshold and may count in ranking ("Avg Coop").
- Timed windows: amplification in 2024 (event-triggered), alliance shifts in 2026 (clock-driven).
- Auto length (15 s through 2025, 20 s in 2026) and endgame window length.
- Shared alliance endgame elements (2023 charge station level state, 2024 harmony).
- Robot frame perimeter (120 in to 110 in *(unconfirmed when)*) and height limits, which swing widely (30 in to 6 ft 6 in).
- Human player scoring directly (2024 spotlight, 2025 net), which is not attributable to a robot.
- 2027 robot rules preview: 18-motor cap, some motor controllers removed. Nothing yet on size or game format.

## 3. What this means for the data model

A season should be able to declare these blocks without new core code:

1. **Periods.** An ordered list (auto, teleop, plus optional named sub-windows such as transition, shift1-4, endgame) with durations. Counters can be per period. 2026 needs shift-level counts to match TBA `hubScore.shiftNCount`.
2. **Pieces and locations.** A list of piece kinds, each with scoring locations, each with optional levels, and point values per period. Counters are piece × location × level × period (2025: coral L1-L4 × auto/teleop, algae net/processor). Allow made and missed for accuracy.
3. **Non-scoring piece actions.** Ferry/pass (2026), dropped pieces, pieces given to the human player.
4. **Auto leave/mobility** as a boolean, separate from any auto endgame action.
5. **Starting position** (already modeled) and optional preload count/kind.
6. **Endgame state.** An ordered enum with points and "attempted/failed" values, per period where it can be done in auto (2023, 2026), plus optional alliance-level states (bridge level, harmony).
7. **Timed endgame start** (seconds left when the robot went to climb), as 1678 and ScoutingPASS record.
8. **Pickup sources** (floor, station, depot, outpost) as multi-select.
9. **Cycle timing**, optional. Most apps use counters; top teams (1678) log a timestamped action timeline instead.
10. **Defense** played and received with a rating; **fouls by tier** (minor/major), not one number; cards *(TBA does not carry cards in score_breakdown; unconfirmed elsewhere)*.
11. **Breakdowns/no-show/tipped**, with tags per season.
12. **Human player** observations at alliance level (accuracy, spotlight/net scores), since they don't belong to a robot.
13. **Coopertition** as an alliance boolean, when the game has it.
14. **Subjective ratings** (driver skill, speed, field awareness, "good partner"), which every surveyed app records.

What a season needs for TBA:
- Alliance totals per piece/location/period, including nested shapes (grid rows, reef rows, `hubScore`), and whether a field is a count or points.
- Per-robot fields by slot 1-3: auto action and endgame state, with each enum value's meaning and points.
- Bonus RP flags (`…Achieved`, `…BonusRankingPoint`) and their thresholds per event tier, with co-op reductions, plus win/tie RP values.
- Ranking sort-order columns as an ordered list of names from the event's `sort_order_info`.
- Foul counts by tier.

Patterns in open-source scouting apps: ScoutingPASS keeps one config file per year built from generic element types (counter, bool, radio, clickable field image, timer, text) plus a separate pit config (dimensions, weight, drivetrain, swerve ratio, batteries, pickup abilities, autos). Scoutradioz stores configurable per-organization pit and match "surveys". Citrus Circuits (1678) versions a YAML schema per year for collection, QR compression, and calculated team and TBA stats. TBA itself registers game-specific code per season. All of these keep the core generic and push names and points into a per-year definition, which matches HAL9000's direction.

## 4. Kickoff-day checklist

1. What are the game pieces? How many kinds? Max carried, preload allowed?
2. Where can each be scored, at how many levels, and for how many points in auto vs teleop? Any multipliers or active/inactive windows?
3. How long is auto? Is there a leave/mobility bonus? What else scores only in auto?
4. Does teleop have named windows or shifts, and how are they timed or triggered?
5. What is the endgame task? List every per-robot outcome in order with points. Can any be done in auto? Any alliance-level endgame state?
6. Win/tie RP? Each bonus RP: what it counts and its threshold at regional/district, DCMP and CMP.
7. Is there coopertition? What does it change, and does it affect ranking?
8. What does the human player do, and can they score directly?
9. Where can robots pick up pieces?
10. What are the obstacles and crossings, and what robot capability decides which a robot uses (height, ground clearance)?
11. Robot limits: perimeter, height, extension, weight, so pit forms can warn.
12. Starting zone shape and sensible starting spots. New field art and its dimensions.
13. Foul tiers and points.
14. Once TBA ships it (often week 0 or 1): the `score_breakdown` keys, enum strings and nesting, and the ranking `sort_order_info` names.
15. Which mechanism types matter for pit scouting (intake style, shooter, elevator, climber, capacity)?

## Sources

- TBA match breakdown templates: [2022](https://github.com/the-blue-alliance/the-blue-alliance/blob/main/src/backend/web/templates/match_partials/match_breakdown/match_breakdown_2022.html), [2023](https://github.com/the-blue-alliance/the-blue-alliance/blob/main/src/backend/web/templates/match_partials/match_breakdown/match_breakdown_2023.html), [2024](https://github.com/the-blue-alliance/the-blue-alliance/blob/main/src/backend/web/templates/match_partials/match_breakdown/match_breakdown_2024.html), [2025](https://github.com/the-blue-alliance/the-blue-alliance/blob/main/src/backend/web/templates/match_partials/match_breakdown/match_breakdown_2025.html), [2026](https://github.com/the-blue-alliance/the-blue-alliance/blob/main/src/backend/web/templates/match_partials/match_breakdown/match_breakdown_2026.html)
- [TBA ranking sort orders](https://github.com/the-blue-alliance/the-blue-alliance/blob/main/src/backend/common/consts/ranking_sort_orders.py)
- [2026 FRC Game Manual (HTML)](https://firstfrc.blob.core.windows.net/frc2026/Manual/HTML/2026GameManual.htm)
- [2026 REBUILT cheat sheet](https://www.firstinspires.org/hubfs/web/volunteer/frc/2026-rebuilt-cheat-sheet.pdf?hsLang=en), [REBUILT Team Updates](https://firstfrc.blob.core.windows.net/frc2026/Manual/TeamUpdates/REBUILT_TeamUpdate-Combined.pdf)
- [Team 9562 2026 robot rule summary](https://frc9562.github.io/docs/20---Seasonal/2026) (perimeter, height, trench)
- [WPILib 2026 game data](https://docs.wpilib.org/he/stable/docs/yearly-overview/2026-game-data.html)
- [2025 REEFSCAPE cheat sheet](https://www.firstinspires.org/hubfs/web/volunteer/frc/2025-reefscape-cheat-sheet.pdf?hsLang=en), [Reefscape (Wikipedia)](https://en.wikipedia.org/wiki/Reefscape), [2025 rule changes doc](https://docs.google.com/document/d/e/2PACX-1vTLc5ZnPDHu6BDh2blye60qTk7MYeid2FkjjrwYwkA_0sZAiSkyh8mzyYMT_ZMaxjP3yNYdIwznTSTU/pub)
- [Crescendo (Wikipedia)](https://en.wikipedia.org/wiki/Crescendo_(FIRST)), [Charged Up (Wikipedia)](https://en.wikipedia.org/wiki/Charged_Up_(FIRST)), [Rapid React (Wikipedia)](https://en.wikipedia.org/wiki/Rapid_React)
- [2026 robot rule preview for 2027, part 1](https://www.firstinspires.org/community-blog/2026-event-robot-rule-preview-for-2027-season-part-1)
- [ScoutingPASS](https://github.com/PWNAGERobotics/ScoutingPASS), [Scoutradioz](https://github.com/FIRSTTeam102/scoutradioz), [Citrus Circuits 2024 schema](https://github.com/frc1678/schema-2024-public)
