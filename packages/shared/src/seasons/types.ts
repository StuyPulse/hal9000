import type { z } from "zod";
import type { FormDefinition } from "../index";

/**
 * Everything that changes when FRC releases a new game lives in one Season.
 * The core app (sync, QR, assignments, picklist, auth) never names a game
 * piece or field element; it asks the event's season instead.
 * See docs/new-season.md.
 */
export type EntryKind = "match" | "pit" | "pre_scout";

export type StartingSpot = {
  id: string;
  label: string;
  /** Position on the field art, in percent, for the scout's own alliance view. */
  x: number;
  y: number;
  /** Position when the scout flips the map to the far side. */
  mx: number;
  my: number;
};

export type AllianceScoring = { total: number; auto: number; teleop: number };
export type RobotEndgame = { auto: string; endgame: string };

export type Season = {
  /** Folder-style id, e.g. "rebuilt-2026". */
  id: string;
  year: number;
  /** Game name as FIRST styles it, e.g. "REBUILT". */
  name: string;
  /** Plain name of the main scored piece, used in copy ("Fuel"). */
  gamePiece: string;
  /** form_version stamped on new reports of each kind. */
  formVersions: Record<EntryKind, number>;
  /** Field art shared by the match form, auto-path drawer and strategy board. */
  fieldArt: { file: string; width: number; height: number };
  startingSpots: readonly StartingSpot[];
  /** Spot ids from earlier versions of this season's form that old reports may still carry. */
  legacyStartingSpotIds: readonly string[];
  breakageTags: readonly string[];
  /** Payload keys this season's forms reject, per report kind. */
  rejectedKeys: Record<EntryKind, readonly string[]>;
  /** Strict shape of a match report payload for formVersions.match. */
  matchPayloadSchema: z.ZodType;
  /** Extra cross-field match checks; returns an error message or null. */
  checkMatchPayload(payload: Record<string, unknown>): string | null;
  /** A blank match report. */
  emptyMatchPayload(): Record<string, unknown>;
  /** Example generic form for the admin form publisher. */
  defaultForm: FormDefinition;
  /** How to read this year's The Blue Alliance data. */
  tba: {
    /** Alliance scoring totals from one side of tba_score_breakdown. */
    allianceScoring(breakdown: Record<string, unknown> | undefined): AllianceScoring | null;
    /** One robot's endgame results; slot is 1-3. */
    robotEndgame(breakdown: Record<string, unknown>, slot: number): RobotEndgame;
    /** True when a robotEndgame value means the robot did nothing. */
    endgameMissed(value: string): boolean;
    /** Name patterns of TBA ranking sort-order columns. */
    rankingColumns: { total: RegExp; auto: RegExp; teleop: RegExp; transition: RegExp; endgame: RegExp };
  };
};
