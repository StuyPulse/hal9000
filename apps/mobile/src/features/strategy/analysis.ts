import { extraStatColumns, seasonForEvent, type Season, type StatColumn } from "@wildcard/shared/src/seasons";
import { useMemo } from "react";
import type { EventBundle, Match, NativeEntry, Team } from "../../core/types";
import { type BundleExtras, useFeatureApp } from "../common";
import { eventEntries } from "../../core/report-overlay";
import { emptyStats, statsForTeam, type ScoutStats, type StatsBasis } from "../stats";

export type Analysis = {
  bundle: EventBundle & BundleExtras;
  season: Season;
  /** Zeroes for a team with no reports. */
  noStats: ScoutStats;
  matchTypes: Map<string, string>;
  entries: NativeEntry[];
  /** Questions an admin added, one table column each. */
  extraColumns: StatColumn[];
  matchesById: Map<string, Match>;
  playedQualification: Set<string>;
  localUnsynced: number;
  teamsById: Map<string, Team>;
};

export function useAnalysis(): Analysis | null {
  const { bundle, records } = useFeatureApp();
  return useMemo(() => {
    if (!bundle) return null;
    const submitted = eventEntries(bundle, records).filter((entry) => entry.status === "submitted");
    let localUnsynced = 0;
    for (const item of records) {
      if (item.entry.event_id !== bundle.event.id || item.entry.status !== "submitted") continue;
      if (item.status !== "synced" && !item.reviewRequired && item.entry.entry_type === "match")
        localUnsynced += 1;
    }
    const played = new Set<string>();
    for (const match of bundle.matches) {
      if (match.match_type === "qualification" && match.status === "played")
        [...match.red_teams, ...match.blue_teams].forEach((id) => played.add(id));
    }
    const season = seasonForEvent(bundle.event);
    return {
      bundle,
      season,
      noStats: emptyStats(season),
      matchTypes: new Map(bundle.matches.map((match) => [match.id, match.match_type])),
      entries: submitted,
      extraColumns: extraStatColumns(
        submitted.filter((entry) => entry.entry_type === "match").map((entry) => entry.payload),
      ),
      matchesById: new Map(bundle.matches.map((match) => [match.id, match])),
      playedQualification: played,
      localUnsynced,
      teamsById: new Map(bundle.teams.map((team) => [team.id, team])),
    };
  }, [bundle, records]);
}

export function matchEntries(analysis: Analysis) {
  return analysis.entries.filter((entry) => entry.entry_type === "match");
}

export function teamStats(analysis: Analysis, teamId: string, basis: StatsBasis): ScoutStats {
  return statsForTeam(
    teamId,
    matchEntries(analysis),
    analysis.bundle.reportSources,
    analysis.matchTypes,
    basis,
    analysis.playedQualification.has(teamId),
    analysis.season,
  );
}

export function useStatsByTeam(analysis: Analysis | null, basis: StatsBasis) {
  return useMemo(() => {
    const result = new Map<string, ScoutStats>();
    if (!analysis) return result;
    for (const team of analysis.bundle.teams) result.set(team.id, teamStats(analysis, team.id, basis));
    return result;
  }, [analysis, basis]);
}
