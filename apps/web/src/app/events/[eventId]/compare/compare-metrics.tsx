"use client";

import { teamNumberLabel } from "@/lib/tba-team-identity";

import { useState, type CSSProperties } from "react";
import { formatStat, type ScoutStats } from "@/lib/scouting-stats";
import { StatsGraph } from "@/components/stats-graph";
import {
  formatTeamStat,
  hasComparableValue,
  seasonById,
  withExtraColumns,
  type StatColumn,
  type TeamValues,
} from "@wildcard/shared/src/seasons";

type TeamData = {
  number: number;
  displayNumber?: string;
  name: string;
  photoUrl: string | null;
  color: string;
  stats: ScoutStats;
  values: TeamValues;
};
const numeric = (value: string | number) => {
  const parsed =
    typeof value === "number"
      ? value
      : /^-?[0-9.]+%?$/.test(value.trim())
        ? Number(value.replace("%", ""))
        : NaN;
  return Number.isFinite(parsed) ? parsed : null;
};
function better(column: StatColumn, a: string, b: string): "a" | "b" | null {
  if (column.better === "none") return null;
  const x = numeric(a),
    y = numeric(b);
  if (x === null || y === null || x === y) return null;
  return (column.better === "lower" ? x < y : x > y) ? "a" : "b";
}
function barWidths(a: string | number, b: string | number): [number, number] | null {
  const x = numeric(a),
    y = numeric(b);
  if (x === null || y === null) return null;
  const max = Math.max(x, y);
  return max > 0 ? [(x / max) * 100, (y / max) * 100] : [0, 0];
}

/** Every team that ties for the best value, or none when all are equal or the metric has no better direction. */
function bestOf(column: StatColumn, values: string[]) {
  if (column.better === "none") return null;
  const numbers = values.map(numeric).filter((value): value is number => value !== null);
  if (numbers.length < 2 || new Set(numbers).size < 2) return null;
  return column.better === "lower" ? Math.min(...numbers) : Math.max(...numbers);
}

export function CompareMetrics({
  seasonId,
  teams,
  extraColumns,
}: {
  seasonId: string;
  teams: TeamData[];
  extraColumns: StatColumn[];
}) {
  const [left, right] = teams;
  const season = seasonById(seasonId);
  const groups = withExtraColumns(season.stats.compareGroups, extraColumns);
  const [view, setView] = useState(groups[0].id);
  const current = groups.find((group) => group.id === view) ?? groups[0];
  // A row with nothing to compare only pushes the useful ones down.
  const columns = current.columns.filter((column) =>
    hasComparableValue(
      season.stats,
      column,
      teams.map((team) => (id: string) => team.values[id]),
    ),
  );
  const teamCard = (team: TeamData, side: "a" | "b") => (
    <div className={`st-cmp-team ${side}`}>
      <div className="st-cmp-photo">
        {team.photoUrl ? (
          <img src={team.photoUrl} alt={`${teamNumberLabel(team)} robot`} />
        ) : (
          <span>No pit photo</span>
        )}
      </div>
      <div className="st-cmp-id">
        <span className="st-cmp-key" style={{ background: team.color }} aria-hidden="true" />
        <strong>{teamNumberLabel(team)}</strong>
        <small>{team.name}</small>
        <span className="st-cmp-meta">
          {team.values.rank ? `Rank ${team.values.rank}` : "Unranked"}
          {team.values.record && team.values.record !== "—" ? ` · ${team.values.record}` : ""}
          {team.values.opr != null ? ` · OPR ${formatStat(Number(team.values.opr))}` : ""}
        </span>
      </div>
    </div>
  );
  const tabs = (
    <div className="st-cmp-tabs">
      <div className="st-seg" role="tablist" aria-label="Comparison metric groups">
        {groups.map((group) => (
          <button
            key={group.id}
            type="button"
            role="tab"
            aria-selected={view === group.id}
            onClick={() => setView(group.id)}
          >
            {group.label}
          </button>
        ))}
      </div>
    </div>
  );
  const graph = current.id !== groups[0].id && (
    <StatsGraph
      seasonId={seasonId}
      series={teams.map((team) => ({ label: teamNumberLabel(team), color: team.color, stats: team.stats }))}
    />
  );
  // Three or four teams do not fit a head-to-head, so they get one column each.
  if (teams.length > 2)
    return (
      <>
        <section className="card st-cmp">
          {tabs}
          <div className="st-cmp-scroll">
            <table className="st-cmp-grid" aria-label={`${current.label} comparison`}>
              <thead>
                <tr>
                  <th scope="col">
                    <span className="sr-only">Metric</span>
                  </th>
                  {teams.map((team) => (
                    <th scope="col" key={team.number}>
                      <span className="st-cmp-key" style={{ background: team.color }} aria-hidden="true" />
                      <strong>{teamNumberLabel(team)}</strong>
                      <small>{team.name}</small>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {columns.map((column) => {
                  const values = teams.map((team) =>
                      formatTeamStat(season.stats, column, (id) => team.values[id]),
                    ),
                    best = bestOf(column, values);
                  return (
                    <tr key={column.id}>
                      <th scope="row">
                        {column.label}
                        {column.better === "lower" && <small>lower is better</small>}
                      </th>
                      {values.map((value, index) => (
                        <td
                          key={teams[index].number}
                          className={best !== null && numeric(value) === best ? "win" : undefined}
                        >
                          {value}
                        </td>
                      ))}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
        {graph}
      </>
    );
  return (
    <>
      <section className="card st-cmp">
        <div className="st-cmp-teams">
          {teamCard(left, "a")}
          <span className="st-cmp-vs" aria-hidden="true">
            vs
          </span>
          {teamCard(right, "b")}
        </div>
        {tabs}
        <div className="st-cmp-table" role="table" aria-label={`${current.label} comparison`}>
          <div className="st-cmp-row head" role="row">
            <strong role="columnheader">{teamNumberLabel(left)}</strong>
            <span role="columnheader">Metric</span>
            <strong role="columnheader">{teamNumberLabel(right)}</strong>
          </div>
          {columns.map((column) => {
            const a = formatTeamStat(season.stats, column, (id) => left.values[id]),
              b = formatTeamStat(season.stats, column, (id) => right.values[id]);
            const winner = better(column, a, b);
            const lower = column.better === "lower"; // A longer bar must never mean worse, so lower-is-better rows skip the bars.
            const bars = lower ? null : barWidths(a, b);
            return (
              <div
                className={`st-cmp-row${column.better === "none" && column.format !== "text" ? " neutral" : ""}`}
                role="row"
                key={column.id}
              >
                <div className={`st-cmp-val a${winner === "a" ? " win" : ""}`} role="cell">
                  {bars && (
                    <i
                      style={{ "--w": bars[0] / 100, background: left.color } as CSSProperties}
                      aria-hidden="true"
                    />
                  )}
                  <strong data-team={teamNumberLabel(left)}>{a}</strong>
                </div>
                <span className="st-cmp-label" role="rowheader">
                  {column.label}
                  {lower && <small>lower is better</small>}
                </span>
                <div className={`st-cmp-val b${winner === "b" ? " win" : ""}`} role="cell">
                  {bars && (
                    <i
                      style={{ "--w": bars[1] / 100, background: right.color } as CSSProperties}
                      aria-hidden="true"
                    />
                  )}
                  <strong data-team={teamNumberLabel(right)}>{b}</strong>
                </div>
              </div>
            );
          })}
        </div>
      </section>
      {graph}
    </>
  );
}
