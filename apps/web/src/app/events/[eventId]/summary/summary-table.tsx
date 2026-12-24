"use client";

import { useTeamFilter } from "./team-filter";

import { TeamTag } from "@/components/team-tag";
import { teamNumberLabel } from "@/lib/tba-team-identity";

import Link from "next/link";
import { useMemo, useRef, useState, type CSSProperties } from "react";
import { AppSelect } from "@/components/app-select";
import {
  formatTeamStat,
  seasonById,
  withExtraColumns,
  type StatColumn,
  type StatGroup,
  type TeamValues,
} from "@wildcard/shared/src/seasons";

type Row = {
  team: { team_number: number; displayNumber?: string; name: string };
  teamId: string;
  values: TeamValues;
};
type SortOption = { id: string; label: string };
/** Every sortable column once, labelled so it makes sense outside its tab. */
function sortOptionsFor(groups: StatGroup[]): SortOption[] {
  const options = new Map<string, string>();
  for (const group of groups)
    for (const column of group.columns) {
      if (column.sortable === false || options.has(column.id)) continue;
      const section = group.sections?.find((item) => item.ids.includes(column.id))?.label;
      options.set(
        column.id,
        column.id === "team"
          ? "Team number"
          : column.id === "rank"
            ? "TBA · Rank"
            : (column.longLabel ?? `${section ?? group.label} · ${column.label}`),
      );
    }
  return [...options].map(([id, label]) => ({ id, label }));
}
const valueFor = (row: Row, id: string) =>
  id === "rank" ? Number(row.values.rank ?? Number.MAX_SAFE_INTEGER) : Number(row.values[id] ?? 0);
const percentile = (values: number[], fraction: number) => {
  const ordered = [...values].sort((left, right) => left - right);
  const index = (ordered.length - 1) * fraction;
  const lower = Math.floor(index),
    upper = Math.ceil(index);
  return ordered[lower] + (ordered[upper] - ordered[lower]) * (index - lower);
};
// Heat: a graded neutral ink wash for teams above the event median, and a soft warm wash
// for the bottom quartile, so strong and weak teams both stand out. No rainbow scale.
// Lower-is-better columns (broken %, fouls) are reversed: higher reads warmer.
// Counts and style metrics (better: "none") are not better or worse, so they get no heat.
type Heat = { className: string; style: CSSProperties } | undefined;
function statHeat(value: number, values: number[], reverse = false): Heat {
  if (!Number.isFinite(value) || values.length < 2) return undefined;
  // Flip lower-is-better columns so "good" is always the high end.
  const signed = reverse ? -value : value;
  const all = reverse ? values.map((item) => -item) : values;
  const low = Math.min(...all),
    middle = percentile(all, 0.5),
    quarter = percentile(all, 0.25),
    high = Math.max(...all);
  if (low === high) return undefined;
  if (signed > middle)
    return {
      className: "st-shaded",
      style: {
        "--st-shade": (high === middle ? 1 : (signed - middle) / (high - middle)).toFixed(2),
      } as CSSProperties,
    };
  if (signed <= quarter && signed < middle)
    return {
      className: "st-low",
      style: {
        "--st-shade": (quarter === low ? 1 : 0.35 + (0.65 * (quarter - signed)) / (quarter - low)).toFixed(2),
      } as CSSProperties,
    };
  return undefined;
}

type SeasonStats = ReturnType<typeof seasonById>["stats"];
// Teams with no data show a dash, so they get no heat and do not drag the event median down.
const known = (stats: SeasonStats, row: Row, column: StatColumn) =>
  formatTeamStat(stats, column, (id) => row.values[id]) !== "—";
const heatFor = (stats: SeasonStats, column: StatColumn, row: Row, values: number[]): Heat =>
  column.sortable === false || column.better === "none" || column.id === "rank" || !known(stats, row, column)
    ? undefined
    : statHeat(valueFor(row, column.id), values, column.better === "lower");

export function SummaryTable({
  eventKey,
  seasonId,
  rows,
  extraColumns,
  sort,
  dir,
}: {
  eventKey: string;
  seasonId: string;
  rows: Row[];
  /** Questions an admin added, one column each. */
  extraColumns: StatColumn[];
  sort: string;
  dir: string;
}) {
  const { stats } = seasonById(seasonId);
  const groups = useMemo(() => withExtraColumns(stats.summaryGroups, extraColumns), [stats, extraColumns]);
  const sortOptions = useMemo(() => sortOptionsFor(groups), [groups]);
  const [group, setGroup] = useState(groups[0].id);
  const [teamFilter, setTeamFilter] = useTeamFilter();
  const [sortKey, setSortKey] = useState(() => {
    const hasValues = (id: string) =>
      id === "team" ||
      rows.some(
        (row) => row.values[id] !== null && row.values[id] !== undefined && Number(row.values[id]) !== 0,
      );
    // Without live TBA data there is no OPR or rank, so open on the first column that has numbers.
    return sortOptions.some((option) => option.id === sort) && hasValues(sort)
      ? sort
      : (sortOptions.find((option) => option.id !== "team" && option.id !== "rank" && hasValues(option.id))
          ?.id ?? "team");
  });
  const [direction, setDirection] = useState<"asc" | "desc">(dir === "desc" ? "desc" : "asc");
  const [mobileView, setMobileView] = useState<"cards" | "table">("cards");
  const [headerScrollLeft, setHeaderScrollLeft] = useState(0);
  const tableScrollRef = useRef<HTMLDivElement>(null);
  const current = groups.find((item) => item.id === group) ?? groups[0];
  const visibleRows = useMemo(
    () =>
      rows
        .filter((row) =>
          `${row.team.team_number} ${teamNumberLabel(row.team)} ${row.team.name}`
            .toLowerCase()
            .includes(teamFilter.trim().toLowerCase()),
        )
        .sort((left, right) => {
          const delta = valueFor(left, sortKey) - valueFor(right, sortKey);
          return delta === 0
            ? left.team.team_number - right.team.team_number
            : delta * (direction === "asc" ? 1 : -1);
        }),
    [rows, teamFilter, sortKey, direction],
  );
  const columnValues = useMemo(
    () =>
      new Map(
        current.columns.map((column) => [
          column.id,
          rows
            .filter((row) => known(stats, row, column))
            .map((row) => valueFor(row, column.id))
            .filter(Number.isFinite),
        ]),
      ),
    [current, rows, stats],
  );
  const selectSort = (nextKey: string) => {
    setDirection(nextKey === "rank" || nextKey === "team" ? "asc" : "desc");
    setSortKey(nextKey);
  };
  const toggleSort = (key: string) => {
    if (key === sortKey) setDirection((currentDirection) => (currentDirection === "asc" ? "desc" : "asc"));
    else selectSort(key);
  };
  const columnGroup = (
    <colgroup>
      {current.columns.map((column) => (
        <col key={column.id} style={{ width: column.id === "team" ? 96 : 112 }} />
      ))}
    </colgroup>
  );
  const columnLabel = (column: StatColumn) =>
    column.sortable === false ? (
      column.label
    ) : (
      <button
        type="button"
        className={sortKey === column.id ? "on" : ""}
        aria-label={`Sort by ${column.label}; currently ${sortKey === column.id ? (direction === "asc" ? "lowest first" : "highest first") : "not selected"}`}
        onClick={() => toggleSort(column.id)}
      >
        {column.label}
        {sortKey === column.id && <span aria-hidden="true"> {direction === "asc" ? "↑" : "↓"}</span>}
      </button>
    );
  const cardLabel = (column: StatColumn) =>
    current.sections ? (column.longLabel ?? column.label) : column.label;
  const headClass = (column: StatColumn) =>
    `${column.id === "team" ? "st-col-team" : ""}${sortKey === column.id ? " st-col-sorted" : ""}`;
  const tableHeader = current.sections ? (
    <>
      <tr className="st-group-row">
        <th className="st-col-team" rowSpan={2} style={{ transform: `translateX(${headerScrollLeft}px)` }}>
          Team
        </th>
        {current.sections.map((section) => (
          <th key={section.label} colSpan={section.ids.length}>
            <span>{section.label}</span>
          </th>
        ))}
      </tr>
      <tr>
        {current.columns
          .filter((column) => column.id !== "team")
          .map((column) => (
            <th key={column.id} className={headClass(column)}>
              {columnLabel(column)}
            </th>
          ))}
      </tr>
    </>
  ) : (
    <tr>
      {current.columns.map((column) => (
        <th
          key={column.id}
          className={headClass(column)}
          style={column.id === "team" ? { transform: `translateX(${headerScrollLeft}px)` } : undefined}
        >
          {columnLabel(column)}
        </th>
      ))}
    </tr>
  );
  const table = (
    <table aria-label={`${current.label} team data`}>
      {columnGroup}
      <tbody>
        {visibleRows.map((row) => (
          <tr key={row.teamId}>
            {current.columns.map((column) => {
              const numericValue = valueFor(row, column.id);
              const heat = heatFor(stats, column, row, columnValues.get(column.id) ?? []);
              const warn = column.warn && numericValue > 0;
              return (
                <td
                  key={column.id}
                  style={heat?.style}
                  className={`${headClass(column)}${heat ? ` ${heat.className}` : ""}${warn ? " st-warn" : ""}${column.id === "rank" ? " st-col-rank" : ""}`}
                >
                  {column.id === "team" ? (
                    <Link
                      className="team-tag sm"
                      href={`/events/${eventKey}/teams/${teamNumberLabel(row.team)}`}
                      aria-label={`Team ${teamNumberLabel(row.team)}, ${row.team.name}`}
                    >
                      {teamNumberLabel(row.team)}
                    </Link>
                  ) : (
                    formatTeamStat(stats, column, (id) => row.values[id])
                  )}
                </td>
              );
            })}
          </tr>
        ))}
      </tbody>
    </table>
  );

  return (
    <>
      <div className="st-data-bar">
        <div className="st-seg" role="tablist" aria-label="Summary metric groups">
          {groups.map((item) => (
            <button
              key={item.id}
              type="button"
              role="tab"
              aria-selected={group === item.id}
              onClick={() => {
                setGroup(item.id);
                setHeaderScrollLeft(0);
                tableScrollRef.current?.scrollTo({ left: 0 });
              }}
            >
              {item.label}
            </button>
          ))}
        </div>
        <div className="st-data-controls">
          <label className="st-filter">
            <span className="sr-only">Filter teams</span>
            <input
              type="search"
              value={teamFilter}
              onChange={(event) => setTeamFilter(event.target.value)}
              placeholder="Filter teams"
            />
          </label>
          <AppSelect
            className="st-sort"
            ariaLabel="Sort teams by"
            value={sortKey}
            onValueChange={selectSort}
            options={sortOptions.map((option) => ({ value: option.id, label: option.label }))}
          />
          <button
            type="button"
            className="st-dir-btn"
            onClick={() => setDirection((currentDirection) => (currentDirection === "asc" ? "desc" : "asc"))}
            aria-label={`Change sort direction; currently ${direction === "asc" ? "lowest first" : "highest first"}`}
          >
            <span aria-hidden="true">{direction === "asc" ? "↑" : "↓"}</span>
            {direction === "asc" ? "Low first" : "High first"}
          </button>
        </div>
      </div>
      <div className="st-data-meta">
        <span>
          {visibleRows.length} of {rows.length} teams
        </span>
        <span className="st-heat-legend">
          <span>
            <i className="st-shaded" style={{ "--st-shade": "0.8" } as CSSProperties} aria-hidden="true" />
            Above median
          </span>
          <span>
            <i className="st-low" style={{ "--st-shade": "0.8" } as CSSProperties} aria-hidden="true" />
            Bottom quarter
          </span>
        </span>
        {teamFilter && (
          <button type="button" className="st-link-btn" onClick={() => setTeamFilter("")}>
            Clear filter
          </button>
        )}
        <div className="st-seg st-mobile-toggle" role="group" aria-label="Mobile summary layout">
          <button type="button" aria-pressed={mobileView === "cards"} onClick={() => setMobileView("cards")}>
            Cards
          </button>
          <button type="button" aria-pressed={mobileView === "table"} onClick={() => setMobileView("table")}>
            Table
          </button>
        </div>
      </div>
      {mobileView === "table" && (
        <p id="summary-table-scroll-help" className="st-scroll-help">
          Swipe the table sideways to see every column.
        </p>
      )}
      <div className={`st-data-cards${mobileView === "table" ? " hidden" : ""}`}>
        {visibleRows.map((row) => (
          <Link
            className="st-data-card"
            href={`/events/${eventKey}/teams/${teamNumberLabel(row.team)}`}
            key={row.teamId}
          >
            <div className="st-data-card-head">
              <TeamTag number={teamNumberLabel(row.team)} size="md" />
              <span className="st-data-card-name">{row.team.name}</span>
              {row.values.rank && <span className="st-chip">Rank {row.values.rank}</span>}
            </div>
            <div className="st-data-card-metrics">
              {current.columns
                .filter((column) => column.id !== "team" && column.id !== "rank")
                .map((column) => {
                  const value = valueFor(row, column.id);
                  const heat = heatFor(stats, column, row, columnValues.get(column.id) ?? []);
                  return (
                    <div
                      key={column.id}
                      className={`${heat ? heat.className : ""}${column.warn && value > 0 ? " st-warn" : ""}${sortKey === column.id ? " st-col-sorted" : ""}`}
                      style={heat?.style}
                    >
                      <span>{cardLabel(column)}</span>
                      <strong>{formatTeamStat(stats, column, (id) => row.values[id])}</strong>
                    </div>
                  );
                })}
            </div>
          </Link>
        ))}
      </div>
      <div
        className={`st-table${mobileView === "table" ? " show-mobile" : ""}`}
        aria-describedby={mobileView === "table" ? "summary-table-scroll-help" : undefined}
      >
        <div className="st-table-head">
          <table style={{ transform: `translateX(${-headerScrollLeft}px)` }}>
            {columnGroup}
            <thead>{tableHeader}</thead>
          </table>
        </div>
        <div
          ref={tableScrollRef}
          className="st-table-body"
          onScroll={(event) => setHeaderScrollLeft(event.currentTarget.scrollLeft)}
        >
          {table}
        </div>
      </div>
      {!visibleRows.length && (
        <p className="st-empty">
          No teams match that filter.{" "}
          <button type="button" className="st-link-btn" onClick={() => setTeamFilter("")}>
            Clear filter
          </button>
        </p>
      )}
    </>
  );
}
