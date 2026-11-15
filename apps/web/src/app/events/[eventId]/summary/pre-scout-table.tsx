"use client";

import Link from "next/link";
import { useRef, useState } from "react";
import { matchesTeamFilter, useTeamFilter } from "./team-filter";

type PreScoutRow = {
  id: string;
  teamNumber: number | string;
  teamName: string;
  autos: string;
  activeShift: string;
  inactiveShift: string;
  traversal: string;
  averagePieces: string;
  withThem: string;
  againstThem: string;
};

const columns = [
  ["team", "Team", 170], ["autos", "Auto", 260], ["activeShift", "Active HUB", 260], ["inactiveShift", "Inactive HUB", 260],
  ["traversal", "Traversal", 220], ["averagePieces", "Average fuel", 120], ["withThem", "With them", 260], ["againstThem", "Against them", 260],
] as const;

export function PreScoutTable({ rows: allRows }: { rows: PreScoutRow[] }) {
  const [teamFilter] = useTeamFilter();
  const rows = teamFilter.trim() ? allRows.filter((row) => matchesTeamFilter(teamFilter, row.teamNumber, row.teamName)) : allRows;
  const scrollRef = useRef<HTMLDivElement>(null);
  const [scrollLeft, setScrollLeft] = useState(0);
  const colgroup = <colgroup>{columns.map(([key, , width]) => <col key={key} style={{ width }}/>)}</colgroup>;
  const header = <tr>{columns.map(([key, label]) => <th key={key}>{label}</th>)}</tr>;

  const hasReports = allRows.some((row) => [row.autos, row.activeShift, row.inactiveShift, row.traversal, row.averagePieces, row.withThem, row.againstThem].some((value) => value !== "—"));
  if (!hasReports) return <p className="st-empty">No pre-scout reports yet. <Link className="link" href="/scout/pre-scout">Start pre-scouting →</Link></p>;
  if (!rows.length) return <p className="st-empty">No pre-scout reports for teams that match the filter.</p>;

  return <div className="st-table st-prescout-table show-mobile">
    <div className="st-table-head" aria-hidden="true">
      <table style={{ transform: `translateX(${-scrollLeft}px)` }}>{colgroup}<thead><tr>{columns.map(([key, label]) => <th key={key} className={key === "team" ? "st-col-team" : ""} style={key === "team" ? { transform: `translateX(${scrollLeft}px)` } : undefined}>{label}</th>)}</tr></thead></table>
    </div>
    <div ref={scrollRef} className="st-table-body" onScroll={(event) => setScrollLeft(event.currentTarget.scrollLeft)}>
      <table aria-label="Pre-scout reports">
        {colgroup}
        <thead className="sr-only">{header}</thead>
        <tbody>{rows.map((row) => <tr key={row.id}>
          <td className="st-col-team"><span className="team-tag sm">{row.teamNumber}</span><small>{row.teamName}</small></td>
          {[row.autos, row.activeShift, row.inactiveShift, row.traversal, row.averagePieces, row.withThem, row.againstThem].map((value, index) => <td key={index} className={value === "—" ? "st-blank" : ""}>{value}</td>)}
        </tr>)}</tbody>
      </table>
    </div>
  </div>;
}
