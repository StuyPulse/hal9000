import type { OfficialMatch, StatColumn, StatValues } from "./stats-types";
import { averageExtraStats, extraStatValues } from "./extra-questions";
import type { Season } from "./types";

/** Season-independent math for turning reports into team stats. */

export const statNumber = (value: unknown) =>
  value !== null && value !== "" && Number.isFinite(Number(value)) ? Number(value) : 0;
export const mean = (values: number[]) =>
  values.length ? values.reduce((sum, value) => sum + value, 0) / values.length : 0;
export const peak = (values: number[]) =>
  values.reduce((best, value) => (value > best ? value : best), values.length ? values[0] : 0);
export const asObject = (value: unknown): Record<string, unknown> =>
  value && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : {};

/** Combine several scouts' reports of one match into one set of values. */
export function combineReports(season: Season, payloads: Record<string, unknown>[]): StatValues {
  const values = payloads.map((payload) => season.stats.reportValues(payload));
  const ids = [...new Set(values.flatMap((value) => Object.keys(value)))];
  return {
    ...Object.fromEntries(
      ids.map((id) => {
        const column = values.map((value) => value[id] ?? 0);
        return [id, season.stats.combine?.[id] === "max" ? peak(column) : mean(column)];
      }),
    ),
    ...averageExtraStats(payloads.map(extraStatValues)),
  };
}

/** Team stats from per-match values, with the shared match and report counts. */
export function teamStatsFor(season: Season, matches: StatValues[], entries: number) {
  return {
    ...season.stats.teamStats(matches),
    ...averageExtraStats(matches),
    entries,
    matches: matches.length,
  } as StatValues & {
    entries: number;
    matches: number;
  };
}

/** All-zero team stats for a team with no reports. */
export function emptyTeamStats(season: Season) {
  return teamStatsFor(season, [], 0);
}

/** Which alliance a team played on, from the stored team-id arrays. */
export function allianceOf(match: OfficialMatch, teamId: string): "red" | "blue" | null {
  return match.red_teams?.includes(teamId) ? "red" : match.blue_teams?.includes(teamId) ? "blue" : null;
}

/** Robot station (1-3) within the alliance, or 0 when the team didn't play. */
export function stationOf(match: OfficialMatch, teamId: string) {
  const side = allianceOf(match, teamId);
  return side ? ((side === "red" ? match.red_teams : match.blue_teams) ?? []).indexOf(teamId) + 1 : 0;
}

/** Most frequent value, or "—" with none. */
export function mostCommon(values: string[]) {
  if (!values.length) return "—";
  const counts = new Map<string, number>();
  for (const value of values) counts.set(value, (counts.get(value) ?? 0) + 1);
  return [...counts.entries()].sort((left, right) => right[1] - left[1])[0][0];
}

/** Display a stat value by its column format. */
export function formatStatValue(column: Pick<StatColumn, "format" | "digits">, value: unknown): string {
  if (value === null || value === undefined || value === "") return "—";
  if (column.format === "text") return String(value);
  if (typeof value === "string" && !Number.isFinite(Number(value))) return value;
  const number = statNumber(value);
  if (column.format === "count") return String(Math.round(number));
  if (column.format === "percent") return `${number.toFixed(column.digits ?? 0)}%`;
  return number.toFixed(column.digits ?? 1);
}

/**
 * A team's stat for display. Averages with nothing behind them show "—": zero would read as a robot
 * that scored nothing, when really nobody scouted it (or the event has no official results yet).
 */
export function formatTeamStat(
  stats: { officialLabels: Record<string, string> },
  column: Pick<StatColumn, "id" | "format" | "digits">,
  valueOf: (id: string) => unknown,
): string {
  const official = column.id in stats.officialLabels;
  const always = column.format === "count" || column.format === "text" || column.id === "opr";
  const known =
    always ||
    (official
      ? Object.keys(stats.officialLabels).some((id) => statNumber(valueOf(id)) > 0)
      : statNumber(valueOf("matches")) > 0);
  return known ? formatStatValue(column, valueOf(column.id)) : "—";
}

/** Whether any compared team has something to show for a metric; official numbers nobody published count as empty. */
export function hasComparableValue(
  stats: { officialLabels: Record<string, string> },
  column: Pick<StatColumn, "id" | "format" | "digits">,
  teams: ((id: string) => unknown)[],
): boolean {
  const official = column.id in stats.officialLabels && column.format !== "text";
  return teams.some((valueOf) =>
    official
      ? statNumber(valueOf(column.id)) > 0
      : !["—", ""].includes(formatTeamStat(stats, column, valueOf)),
  );
}

/** A starting spot's label. Ids the season no longer lists ("line-1") are made readable. */
export function startingSpotLabel(season: Season, value: unknown): string {
  if (typeof value !== "string" || !value) return "Not recorded";
  return (
    season.startingSpots.find((spot) => spot.id === value)?.label ??
    value
      .split("-")
      .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
      .join(" ")
  );
}

/** Label for any stat id the season knows (team or official). */
export function statLabel(season: Season, id: string) {
  return season.stats.labels[id] ?? season.stats.officialLabels[id] ?? id;
}
