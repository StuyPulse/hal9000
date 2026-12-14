import { z } from "zod";
import type { Season } from "./types";

/** 2026: REBUILT presented by Haas. FUEL scored into the HUB, TOWER climb, BUMP and TRENCH crossings. */

const count = z.number().finite().int().min(0).max(100000);
const score = z.object({ shoot: count, ferry: count });

const startingSpots = [
  { id: "depot", label: "Depot", x: 14.6, y: 8.5, mx: 85.3, my: 8.5 },
  { id: "depot-bump", label: "Depot Bump", x: 14.6, y: 29.2, mx: 85.3, my: 29.6 },
  { id: "hub", label: "Hub", x: 14.6, y: 49.8, mx: 85.3, my: 50.7 },
  { id: "outpost-bump", label: "Outpost Bump", x: 14.6, y: 70.5, mx: 85.3, my: 71.7 },
  { id: "outpost", label: "Outpost", x: 14.6, y: 91.1, mx: 85.3, my: 92.8 },
  { id: "depot-trench", label: "Depot Trench", x: 28, y: 7.3, mx: 72.6, my: 7.6 },
  { id: "outpost-trench", label: "Outpost Trench", x: 28, y: 92.7, mx: 72.6, my: 92.6 },
] as const;
const legacyStartingSpotIds = ["line-1", "line-2"] as const;
const spotIds: [string, ...string[]] = [startingSpots[0].id, ...startingSpots.slice(1).map((spot) => spot.id), ...legacyStartingSpotIds];

export const rebuiltPayloadSchema = z.object({
  no_show: z.boolean(), starting_spot: z.enum(spotIds).nullable().optional(), starting_spot_confirmed: z.boolean().optional(),
  auto: score, teleop: score, auto_fuel: count, teleop_fuel: count, fouls: count,
  defense: z.boolean(), defense_level: z.number().int().min(1).max(10).nullable(), defended_teams: z.array(z.string().uuid()).max(3),
  robot_broke: z.boolean(), breakage_issues: z.array(z.object({ timestamp: z.string().max(4).nullable(), issue: z.string().max(300).nullable() })).max(30),
  comments: z.string().max(10000), report_source: z.enum(["scheduled", "manual"]).optional(), manual_match: z.record(z.string(), z.unknown()).nullable().optional(),
}).passthrough();

const number = (value: unknown) => Number.isFinite(Number(value)) ? Number(value) : 0;
const record = (value: unknown) => value && typeof value === "object" && !Array.isArray(value) ? value as Record<string, unknown> : {};

export const REBUILT_2026: Season = {
  id: "rebuilt-2026",
  year: 2026,
  name: "REBUILT",
  gamePiece: "Fuel",
  formVersions: { match: 4, pit: 2, pre_scout: 2 },
  fieldArt: { file: "2026-field-map.png", width: 1380, height: 674 },
  startingSpots,
  legacyStartingSpotIds,
  breakageTags: ["Intake broke", "Shooter broke", "Drive issue", "Electrical", "Other"],
  rejectedKeys: { match: ["climb", "shifts"], pit: ["climb"], pre_scout: [] },
  matchPayloadSchema: rebuiltPayloadSchema,
  checkMatchPayload(payload) {
    const auto = record(payload.auto), teleop = record(payload.teleop);
    if (payload.auto_fuel !== number(auto.shoot) + number(auto.ferry) || payload.teleop_fuel !== number(teleop.shoot) + number(teleop.ferry)) return "Fuel totals do not match the scoring counters.";
    return null;
  },
  emptyMatchPayload: () => ({ no_show: false, starting_spot: null, starting_spot_confirmed: false, auto: { shoot: 0, ferry: 0 }, teleop: { shoot: 0, ferry: 0 }, auto_fuel: 0, teleop_fuel: 0, fouls: 0, defense: false, defense_level: null, defended_teams: [], robot_broke: false, breakage_issues: [], comments: "" }),
  defaultForm: {
    title: "REBUILT Match Scout",
    gameYear: 2026,
    fields: [
      { id: "auto_fuel", label: "Fuel scored", type: "counter", required: true, section: "auto" },
      { id: "auto_mobility", label: "Left starting zone", type: "boolean", required: true, section: "auto" },
      { id: "teleop_fuel", label: "Fuel scored", type: "counter", required: true, section: "teleop" },
      { id: "collection", label: "Primary collection", type: "select", options: ["Floor", "Depot", "Outpost / Chute", "Mixed"], required: true, section: "teleop" },
      { id: "defense", label: "Defense impact", type: "rating", required: false, section: "notes" },
      { id: "notes", label: "Scout notes", type: "notes", required: false, section: "notes" },
    ],
  },
  tba: {
    // TBA publishes HUB FUEL per alliance, not per robot.
    allianceScoring(breakdown) {
      const hub = record(breakdown?.hubScore);
      if (!Object.keys(hub).length) return null;
      return { total: number(hub.totalCount ?? hub.totalPoints), auto: number(hub.autoCount ?? hub.autoPoints), teleop: number(hub.teleopCount ?? hub.teleopPoints) };
    },
    robotEndgame: (breakdown, slot) => ({ auto: String(breakdown[`autoTowerRobot${slot}`] ?? "None"), endgame: String(breakdown[`endGameTowerRobot${slot}`] ?? "None") }),
    endgameMissed: (value) => value === "None" || value === "",
    rankingColumns: { total: /total.*fuel|avg.*match/i, auto: /auto.*fuel/i, teleop: /teleop.*fuel/i, transition: /transition.*fuel/i, endgame: /endgame.*fuel/i },
  },
};
