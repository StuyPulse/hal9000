"use client";

import { useTeamFilter } from "./team-filter";

import { TeamTag } from "@/components/team-tag";
import { teamNumberLabel } from "@/lib/tba-team-identity";

import Link from "next/link";
import { useMemo, useRef, useState, type CSSProperties } from "react";
import { AppSelect } from "@/components/app-select";

type Row = { team: { team_number: number; displayNumber?: string; name: string }; teamId: string; tba: any; opr: number; maxFuel: number; autoClimb: string; autoClimbRate: number; endgameClimb: string; endgameClimbRate: number; tbaTotalFuel: number; tbaAutoFuel: number; tbaTransitionFuel: number; tbaTeleopFuel: number; tbaEndgameFuel: number; stats: Record<string, number> };
type Column = { key: string; label: string; render: (row: Row) => string | number; sortable?: boolean };
const number = (value: number) => value.toFixed(2);
const groups: Record<string, { label: string; columns: Column[] }> = {
  overview: { label: "Summary", columns: [{ key: "team", label: "Team", render: (row) => teamNumberLabel(row.team) }, { key: "opr", label: "OPR", render: (row) => number(row.opr) }, { key: "tbaTotalFuel", label: "Total fuel", render: (row) => number(row.tbaTotalFuel) }, { key: "tbaAutoFuel", label: "Auto fuel", render: (row) => number(row.tbaAutoFuel) }, { key: "tbaTeleopFuel", label: "Teleop fuel", render: (row) => number(row.tbaTeleopFuel) }, { key: "autoMaxScored", label: "Max scored", render: (row) => number(row.stats.autoMaxScored) }, { key: "autoMaxFerried", label: "Max ferried", render: (row) => number(row.stats.autoMaxFerried) }, { key: "autoAvgScored", label: "Avg scored", render: (row) => number(row.stats.autoAvgScored) }, { key: "autoAvgFerried", label: "Avg ferried", render: (row) => number(row.stats.autoAvgFerried) }, { key: "teleopMaxScored", label: "Max scored", render: (row) => number(row.stats.teleopMaxScored) }, { key: "teleopMaxFerried", label: "Max ferried", render: (row) => number(row.stats.teleopMaxFerried) }, { key: "teleopAvgScored", label: "Avg scored", render: (row) => number(row.stats.teleopAvgScored) }, { key: "teleopAvgFerried", label: "Avg ferried", render: (row) => number(row.stats.teleopAvgFerried) }, { key: "avgFouls", label: "Fouls", render: (row) => number(row.stats.avgFouls) }, { key: "defense", label: "Defense", render: (row) => number(row.stats.defense) }, { key: "brokenPercent", label: "% broken", render: (row) => number(row.stats.brokenPercent) }] },
  performance: { label: "Performance", columns: [{ key: "team", label: "Team", render: (row) => teamNumberLabel(row.team) }, { key: "rank", label: "Rank", render: (row) => row.tba?.rank ?? "—" }, { key: "autoClimb", label: "Auto climb", sortable: false, render: (row) => row.autoClimb }, { key: "autoClimbRate", label: "Auto %", render: (row) => `${number(row.autoClimbRate)}%` }, { key: "endgameClimb", label: "End climb", sortable: false, render: (row) => row.endgameClimb }, { key: "endgameClimbRate", label: "End %", render: (row) => `${number(row.endgameClimbRate)}%` }, { key: "maxFuel", label: "Max fuel", render: (row) => number(row.maxFuel) }, { key: "autoMaxFerried", label: "Auto ferry", render: (row) => number(row.stats.autoMaxFerried) }, { key: "teleopMaxFerried", label: "Tele ferry", render: (row) => number(row.stats.teleopMaxFerried) }, { key: "avgFouls", label: "Fouls", render: (row) => number(row.stats.avgFouls) }, { key: "defense", label: "Defense", render: (row) => number(row.stats.defense) }, { key: "brokenPercent", label: "Broken", render: (row) => number(row.stats.brokenPercent) }] },
  auton: { label: "Auton", columns: [{ key: "team", label: "Team", render: (row) => teamNumberLabel(row.team) }, { key: "rank", label: "Rank", render: (row) => row.tba?.rank ?? "—" }, { key: "autoMaxScored", label: "Max scored", render: (row) => number(row.stats.autoMaxScored) }, { key: "autoMaxFerried", label: "Max ferried", render: (row) => number(row.stats.autoMaxFerried) }, { key: "autoAvgScored", label: "Avg scored", render: (row) => number(row.stats.autoAvgScored) }, { key: "autoAvgFerried", label: "Avg ferried", render: (row) => number(row.stats.autoAvgFerried) }, { key: "autoFuel", label: "Fuel", render: (row) => number(row.stats.autoFuel) }] },
  teleop: { label: "Teleop", columns: [{ key: "team", label: "Team", render: (row) => teamNumberLabel(row.team) }, { key: "rank", label: "Rank", render: (row) => row.tba?.rank ?? "—" }, { key: "teleopMaxScored", label: "Max scored", render: (row) => number(row.stats.teleopMaxScored) }, { key: "teleopMaxFerried", label: "Max ferried", render: (row) => number(row.stats.teleopMaxFerried) }, { key: "teleopAvgScored", label: "Avg scored", render: (row) => number(row.stats.teleopAvgScored) }, { key: "teleopAvgFerried", label: "Avg ferried", render: (row) => number(row.stats.teleopAvgFerried) }, { key: "teleopFuel", label: "Fuel", render: (row) => number(row.stats.teleopFuel) }] },
  reliability: { label: "Reliability", columns: [{ key: "team", label: "Team", render: (row) => teamNumberLabel(row.team) }, { key: "rank", label: "Rank", render: (row) => row.tba?.rank ?? "—" }, { key: "matches", label: "Matches", render: (row) => row.stats.matches }, { key: "entries", label: "Reports", render: (row) => row.stats.entries }, { key: "avgFouls", label: "Fouls", render: (row) => number(row.stats.avgFouls) }, { key: "defense", label: "Defense", render: (row) => number(row.stats.defense) }, { key: "brokenPercent", label: "Broken", render: (row) => number(row.stats.brokenPercent) }] },
};
const sortOptions = Object.values(groups).flatMap((group) => group.columns.filter((column) => column.sortable !== false).map((column) => ({ ...column, group: group.label }))).filter((column, index, columns) => columns.findIndex((item) => item.key === column.key) === index);
function sortOptionLabel(option: (typeof sortOptions)[number]) {
  if (option.key === "team") return "Team number";
  if (option.key.startsWith("auto")) return `Auton · ${option.label}`;
  if (option.key.startsWith("teleop")) return `Teleop · ${option.label}`;
  if (option.key.startsWith("tba") || option.key === "opr" || option.key === "rank") return `TBA · ${option.label}`;
  return `${option.group} · ${option.label}`;
}
const valueFor = (row: Row, key: string) => key === "team" ? row.team.team_number : key === "rank" ? Number(row.tba?.rank ?? Number.MAX_SAFE_INTEGER) : key in row.stats ? Number(row.stats[key]) : Number(row[key as keyof Row] ?? 0);
const percentile = (values: number[], fraction: number) => { const ordered = [...values].sort((left, right) => left - right); const index = (ordered.length - 1) * fraction; const lower = Math.floor(index), upper = Math.ceil(index); return ordered[lower] + (ordered[upper] - ordered[lower]) * (index - lower); };
// Heat: a graded neutral ink wash for teams above the event median, and a soft warm wash
// for the bottom quartile, so strong and weak teams both stand out. No rainbow scale.
// Lower-is-better columns (broken %, fouls) are reversed: higher reads warmer.
const lowerIsBetter = new Set(["brokenPercent", "avgFouls"]);
// Counts and style metrics are not better or worse, so they get no heat.
const unshaded = new Set(["team", "rank", "matches", "entries", "defense"]);
type Heat = { className: string; style: CSSProperties } | undefined;
function statHeat(value: number, values: number[], reverse = false): Heat {
  if (!Number.isFinite(value) || values.length < 2) return undefined;
  // Flip lower-is-better columns so "good" is always the high end.
  const signed = reverse ? -value : value;
  const all = reverse ? values.map((item) => -item) : values;
  const low = Math.min(...all), middle = percentile(all, 0.5), quarter = percentile(all, 0.25), high = Math.max(...all);
  if (low === high) return undefined;
  if (signed > middle) return { className: "st-shaded", style: { "--st-shade": (high === middle ? 1 : (signed - middle) / (high - middle)).toFixed(2) } as CSSProperties };
  if (signed <= quarter && signed < middle) return { className: "st-low", style: { "--st-shade": (quarter === low ? 1 : 0.35 + 0.65 * (quarter - signed) / (quarter - low)).toFixed(2) } as CSSProperties };
  return undefined;
}
const heatFor = (column: Column, row: Row, values: number[]): Heat => column.sortable === false || unshaded.has(column.key) ? undefined : statHeat(valueFor(row, column.key), values, lowerIsBetter.has(column.key));
const overviewSections = [
  { label: "TBA", keys: ["opr", "tbaTotalFuel", "tbaAutoFuel", "tbaTeleopFuel"] },
  { label: "Auto", keys: ["autoMaxScored", "autoMaxFerried", "autoAvgScored", "autoAvgFerried"] },
  { label: "Teleop", keys: ["teleopMaxScored", "teleopMaxFerried", "teleopAvgScored", "teleopAvgFerried", "avgFouls", "defense", "brokenPercent"] },
];

export function SummaryTable({ eventKey, rows, sort, dir }: { eventKey: string; rows: Row[]; sort: string; dir: string }) {
  const [group, setGroup] = useState("overview");
  const [teamFilter, setTeamFilter] = useTeamFilter();
  const [sortKey, setSortKey] = useState(sortOptions.some((option) => option.key === sort) ? sort : "rank");
  const [direction, setDirection] = useState<"asc" | "desc">(dir === "desc" ? "desc" : "asc");
  const [mobileView, setMobileView] = useState<"cards" | "table">("cards");
  const [headerScrollLeft, setHeaderScrollLeft] = useState(0);
  const tableScrollRef = useRef<HTMLDivElement>(null);
  const current = groups[group];
  const visibleRows = useMemo(() => rows.filter((row) => `${row.team.team_number} ${teamNumberLabel(row.team)} ${row.team.name}`.toLowerCase().includes(teamFilter.trim().toLowerCase())).sort((left, right) => { const delta = valueFor(left, sortKey) - valueFor(right, sortKey); return delta === 0 ? left.team.team_number - right.team.team_number : delta * (direction === "asc" ? 1 : -1); }), [rows, teamFilter, sortKey, direction]);
  const columnValues = useMemo(() => new Map(current.columns.map((column) => [column.key, rows.map((row) => valueFor(row, column.key)).filter(Number.isFinite)])), [current, rows]);
  const selectSort = (nextKey: string) => { setDirection(nextKey === "rank" || nextKey === "team" ? "asc" : "desc"); setSortKey(nextKey); };
  const toggleSort = (key: string) => { if (key === sortKey) setDirection((currentDirection) => currentDirection === "asc" ? "desc" : "asc"); else selectSort(key); };
  const columnGroup = <colgroup>{current.columns.map((column) => <col key={column.key} style={{ width: column.key === "team" ? 96 : 112 }}/>)}</colgroup>;
  const columnLabel = (column: Column) => column.sortable === false ? column.label : <button type="button" className={sortKey === column.key ? "on" : ""} aria-label={`Sort by ${column.label}; currently ${sortKey === column.key ? (direction === "asc" ? "lowest first" : "highest first") : "not selected"}`} onClick={() => toggleSort(column.key)}>{column.label}{sortKey === column.key && <span aria-hidden="true"> {direction === "asc" ? "↑" : "↓"}</span>}</button>;
  const cardLabel = (column: Column) => { const section = group === "overview" ? overviewSections.find((item) => item.keys.includes(column.key))?.label : undefined; return section === "Auto" || (section === "Teleop" && column.key.startsWith("teleop")) ? `${section} ${column.label.toLowerCase()}` : column.label; };
  const headClass = (column: Column) => `${column.key === "team" ? "st-col-team" : ""}${sortKey === column.key ? " st-col-sorted" : ""}`;
  const tableHeader = group === "overview" ? <>
    <tr className="st-group-row"><th className="st-col-team" rowSpan={2} style={{ transform: `translateX(${headerScrollLeft}px)` }}>Team</th>{overviewSections.map((section) => <th key={section.label} colSpan={section.keys.length}><span>{section.label}</span></th>)}</tr>
    <tr>{current.columns.filter((column) => column.key !== "team").map((column) => <th key={column.key} className={headClass(column)}>{columnLabel(column)}</th>)}</tr>
  </> : <tr>{current.columns.map((column) => <th key={column.key} className={headClass(column)} style={column.key === "team" ? { transform: `translateX(${headerScrollLeft}px)` } : undefined}>{columnLabel(column)}</th>)}</tr>;
  const table = <table aria-label={`${current.label} team data`}>{columnGroup}<tbody>{visibleRows.map((row) => <tr key={row.teamId}>{current.columns.map((column) => { const numericValue = valueFor(row, column.key); const heat = heatFor(column, row, columnValues.get(column.key) ?? []); const warn = column.key === "brokenPercent" && numericValue > 0; return <td key={column.key} style={heat?.style} className={`${headClass(column)}${heat ? ` ${heat.className}` : ""}${warn ? " st-warn" : ""}${column.key === "rank" ? " st-col-rank" : ""}`}>{column.key === "team" ? <Link className="team-tag sm" href={`/events/${eventKey}/teams/${teamNumberLabel(row.team)}`} aria-label={`Team ${teamNumberLabel(row.team)}, ${row.team.name}`}>{teamNumberLabel(row.team)}</Link> : column.render(row)}</td>; })}</tr>)}</tbody></table>;

  return <>
    <div className="st-data-bar">
      <div className="st-seg" role="tablist" aria-label="Summary metric groups">{Object.entries(groups).map(([key, item]) => <button key={key} type="button" role="tab" aria-selected={group === key} onClick={() => { setGroup(key); setHeaderScrollLeft(0); tableScrollRef.current?.scrollTo({ left: 0 }); }}>{item.label}</button>)}</div>
      <div className="st-data-controls">
        <label className="st-filter"><span className="sr-only">Filter teams</span><input type="search" value={teamFilter} onChange={(event) => setTeamFilter(event.target.value)} placeholder="Filter teams"/></label>
        <AppSelect className="st-sort" ariaLabel="Sort teams by" value={sortKey} onValueChange={selectSort} options={sortOptions.map((option) => ({value:option.key,label:sortOptionLabel(option)}))}/>
        <button type="button" className="st-dir-btn" onClick={() => setDirection((currentDirection) => currentDirection === "asc" ? "desc" : "asc")} aria-label={`Change sort direction; currently ${direction === "asc" ? "lowest first" : "highest first"}`}><span aria-hidden="true">{direction === "asc" ? "↑" : "↓"}</span>{direction === "asc" ? "Low first" : "High first"}</button>
      </div>
    </div>
    <div className="st-data-meta"><span>{visibleRows.length} of {rows.length} teams</span><span className="st-heat-legend"><span><i className="st-shaded" style={{ "--st-shade": "0.8" } as CSSProperties} aria-hidden="true"/>Above median</span><span><i className="st-low" style={{ "--st-shade": "0.8" } as CSSProperties} aria-hidden="true"/>Bottom quarter</span></span>{teamFilter && <button type="button" className="st-link-btn" onClick={() => setTeamFilter("")}>Clear filter</button>}<div className="st-seg st-mobile-toggle" role="group" aria-label="Mobile summary layout"><button type="button" aria-pressed={mobileView === "cards"} onClick={() => setMobileView("cards")}>Cards</button><button type="button" aria-pressed={mobileView === "table"} onClick={() => setMobileView("table")}>Table</button></div></div>
    {mobileView === "table" && <p id="summary-table-scroll-help" className="st-scroll-help">Swipe the table sideways to see every column.</p>}
    <div className={`st-data-cards${mobileView === "table" ? " hidden" : ""}`}>{visibleRows.map((row) => <Link className="st-data-card" href={`/events/${eventKey}/teams/${teamNumberLabel(row.team)}`} key={row.teamId}><div className="st-data-card-head"><TeamTag number={teamNumberLabel(row.team)} size="md"/><span className="st-data-card-name">{row.team.name}</span>{row.tba?.rank && <span className="st-chip">Rank {row.tba.rank}</span>}</div><div className="st-data-card-metrics">{current.columns.filter((column) => column.key !== "team" && column.key !== "rank").map((column) => { const value = valueFor(row, column.key); const heat = heatFor(column, row, columnValues.get(column.key) ?? []); return <div key={column.key} className={`${heat ? heat.className : ""}${column.key === "brokenPercent" && value > 0 ? " st-warn" : ""}${sortKey === column.key ? " st-col-sorted" : ""}`} style={heat?.style}><span>{cardLabel(column)}</span><strong>{column.render(row)}</strong></div>; })}</div></Link>)}</div>
    <div className={`st-table${mobileView === "table" ? " show-mobile" : ""}`} aria-describedby={mobileView === "table" ? "summary-table-scroll-help" : undefined}>
      <div className="st-table-head"><table style={{ transform: `translateX(${-headerScrollLeft}px)` }}>{columnGroup}<thead>{tableHeader}</thead></table></div>
      <div ref={tableScrollRef} className="st-table-body" onScroll={(event) => setHeaderScrollLeft(event.currentTarget.scrollLeft)}>{table}</div>
    </div>
    {!visibleRows.length && <p className="st-empty">No teams match that filter. <button type="button" className="st-link-btn" onClick={() => setTeamFilter("")}>Clear filter</button></p>}
  </>;
}
