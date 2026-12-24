"use client";

import Link from "next/link";
import { useRef, useState } from "react";
import { matchesTeamFilter, useTeamFilter } from "./team-filter";

/** `answers` line up with the season's pre-scout columns; "—" where nothing was recorded. */
type PreScoutRow = { id: string; teamNumber: number | string; teamName: string; answers: string[] };
type PreScoutColumn = { id: string; label: string; width: number };

export function PreScoutTable({
  columns: answerColumns,
  rows: allRows,
}: {
  columns: readonly PreScoutColumn[];
  rows: PreScoutRow[];
}) {
  const columns = [{ id: "team", label: "Team", width: 170 }, ...answerColumns];
  const [teamFilter] = useTeamFilter();
  const rows = teamFilter.trim()
    ? allRows.filter((row) => matchesTeamFilter(teamFilter, row.teamNumber, row.teamName))
    : allRows;
  const scrollRef = useRef<HTMLDivElement>(null);
  const [scrollLeft, setScrollLeft] = useState(0);
  const colgroup = (
    <colgroup>
      {columns.map(({ id, width }) => (
        <col key={id} style={{ width }} />
      ))}
    </colgroup>
  );
  const header = (
    <tr>
      {columns.map(({ id, label }) => (
        <th key={id}>{label}</th>
      ))}
    </tr>
  );

  const hasReports = allRows.some((row) => row.answers.some((value) => value !== "—"));
  if (!hasReports)
    return (
      <p className="st-empty">
        No pre-scout reports yet.{" "}
        <Link className="link" href="/scout/pre-scout">
          Start pre-scouting →
        </Link>
      </p>
    );
  if (!rows.length) return <p className="st-empty">No pre-scout reports for teams that match the filter.</p>;

  return (
    <div className="st-table st-prescout-table show-mobile">
      <div className="st-table-head" aria-hidden="true">
        <table style={{ transform: `translateX(${-scrollLeft}px)` }}>
          {colgroup}
          <thead>
            <tr>
              {columns.map(({ id, label }) => (
                <th
                  key={id}
                  className={id === "team" ? "st-col-team" : ""}
                  style={id === "team" ? { transform: `translateX(${scrollLeft}px)` } : undefined}
                >
                  {label}
                </th>
              ))}
            </tr>
          </thead>
        </table>
      </div>
      <div
        ref={scrollRef}
        className="st-table-body"
        onScroll={(event) => setScrollLeft(event.currentTarget.scrollLeft)}
      >
        <table aria-label="Pre-scout reports">
          {colgroup}
          <thead className="sr-only">{header}</thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.id}>
                <td className="st-col-team">
                  <span className="team-tag sm">{row.teamNumber}</span>
                  <small>{row.teamName}</small>
                </td>
                {row.answers.map((value, index) => (
                  <td key={index} className={value === "—" ? "st-blank" : ""}>
                    {value}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
