import type { z } from "zod";
import type { FormDefinition } from "../index";
import type { ManualForms } from "./manual-form-types";
import type { SeasonStats } from "./stats-types";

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

/** One scoring period stored as an object in the match payload, e.g. payload.auto. */
export type ReportPhase = {
  /** Payload key holding the period's counters. */
  key: string;
  label: string;
  shortLabel: string;
  /** Counters in display order. `stat` is the id reportValues gives the same number. */
  values: readonly { key: string; label: string; stat: string }[];
};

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
  /** Pit and pre-scout forms. */
  manualForms: ManualForms;
  /** How saved match reports are shown on detail screens. */
  report: {
    phases: readonly ReportPhase[];
    /** Labels for season-specific payload keys. */
    labels: Record<string, string>;
    /** Totals the form stores alongside the phases; hidden when the phases are shown. */
    derivedKeys: readonly string[];
  };
  /** Pre-scout answers shown side by side on the event data page; ids are pre-scout payload keys. */
  preScoutColumns: readonly { id: string; label: string; width: number }[];
  /** The one robot mechanism worth sorting teams by (saved in event_teams.shooter_type). */
  robotMechanism: { label: string; options: readonly string[] };
  /** Strategy numbers, tables, charts and cards. */
  stats: SeasonStats;
};
