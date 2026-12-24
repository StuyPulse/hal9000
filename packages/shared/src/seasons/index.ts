import { REBUILT_2026 } from "./rebuilt-2026";
import type { EntryKind, Season } from "./types";

export type { EntryKind, ReportPhase, Season, StartingSpot } from "./types";
export { REBUILT_2026, rebuiltPayloadSchema } from "./rebuilt-2026";

/**
 * Every season HAL9000 knows, oldest first. To add a game, create a folder
 * next to rebuilt-2026/ and append it here. Never remove an old one:
 * archived events and old offline reports still need it to display and upload.
 */
export const SEASONS: readonly Season[] = [REBUILT_2026];

/** The newest season; new reports for an event with no better match use it. */
export const CURRENT_SEASON: Season = SEASONS[SEASONS.length - 1];

/** Drivetrains don't depend on the game. */
export const DRIVETRAINS = ["Swerve", "Tank"] as const;

/** Look a season up by id, e.g. in a browser component that was handed only the id. */
export function seasonById(id: string): Season {
  return SEASONS.find((season) => season.id === id) ?? CURRENT_SEASON;
}

/** Year from a TBA-style event key ("2026nyny" → 2026), or null for manual keys. */
export function eventKeyYear(eventKey: string | null | undefined) {
  const match = /^(\d{4})/.exec(eventKey ?? "");
  return match ? Number(match[1]) : null;
}

/**
 * The season an event belongs to: the newest season not after the event's year.
 * Fall off-season events (e.g. 2026 Chezy Champs) still play that year's game;
 * events without a year in their key use the current season.
 */
export function seasonForYear(year: number | null | undefined): Season {
  if (year == null) return CURRENT_SEASON;
  return [...SEASONS].reverse().find((season) => season.year <= year) ?? SEASONS[0];
}

export function seasonForEvent(
  event: { event_key?: string | null; starts_at?: string | null } | null | undefined,
): Season {
  const fromKey = eventKeyYear(event?.event_key);
  const fromDate = event?.starts_at ? new Date(event.starts_at).getUTCFullYear() : null;
  return seasonForYear(fromKey ?? (Number.isFinite(fromDate) ? fromDate : null));
}

/** The season that wrote a report of this kind and form version, if any. */
export function seasonForForm(kind: EntryKind, formVersion: number): Season | undefined {
  return [...SEASONS].reverse().find((season) => season.formVersions[kind] === formVersion);
}

/**
 * True for an event from a finished season. A season ends when the next one
 * starts: the calendar year turning over (kickoff is in early January) or a
 * newer season module being added, whichever comes first.
 */
export function isArchivedEvent(
  event: { event_key?: string | null; starts_at?: string | null } | null | undefined,
  now = new Date(),
) {
  const year =
    eventKeyYear(event?.event_key) ?? (event?.starts_at ? new Date(event.starts_at).getUTCFullYear() : null);
  if (year == null || !Number.isFinite(year)) return false;
  return year < Math.max(CURRENT_SEASON.year, now.getFullYear());
}

export * from "./stats-types";
export * from "./stats-engine";
export * from "./manual-form-types";
export * from "./extra-questions";
