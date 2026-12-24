import { isExtraStat, type Season, type StatColumn, type StatGroup } from "@wildcard/shared/src/seasons";
import { officialMetrics, type ScoutStats } from "../stats";

type OfficialValues = ReturnType<typeof officialMetrics>;

type MetricGroup = { id: string; label: string; metrics: StatColumn[] };

/** Season columns for this phone's tables: no team column, and full labels where the website uses header bands. */
export const metricGroups = (groups: StatGroup[]): MetricGroup[] =>
  groups.map((group) => ({
    id: group.id,
    label: group.label,
    metrics: group.columns
      .filter((column) => column.id !== "team")
      .map((column) =>
        group.sections && column.longLabel ? { ...column, label: column.longLabel } : column,
      ),
  }));

export function metricValue(
  stats: ScoutStats,
  official: OfficialValues,
  id: string,
  number = 0,
): number | string {
  if (id === "team") return number;
  // A question nobody answered for this team is a gap, not a zero.
  return stats[id] ?? official[id] ?? (isExtraStat(id) ? "—" : 0);
}

export const isOfficial = (season: Season, id: string) =>
  id === "rank" || id === "opr" || id === "record" || id in season.stats.officialLabels;

/** Official rank uses 99999 for unranked teams. Rank is ordinal (lower is better), so it gets no heat colour. */
export const UNRANKED = 99999;

export const heatable = (metric: StatColumn) => metric.id !== "rank" && metric.better !== "none";

/** Best value among compared teams; rank is lower-is-better and ignores unranked teams. */
export function bestCompared(metric: StatColumn, numeric: number[]) {
  if (metric.better === "none" || !numeric.every(Number.isFinite)) return NaN;
  if (metric.id === "rank") {
    const ranked = numeric.filter((value) => value !== UNRANKED);
    return ranked.length ? Math.min(...ranked) : NaN;
  }
  return metric.better === "lower" ? Math.min(...numeric) : Math.max(...numeric);
}
