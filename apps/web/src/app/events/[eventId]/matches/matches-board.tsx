"use client";

import { TeamTag } from "@/components/team-tag";
import { teamNumberLabel } from "@/lib/tba-team-identity";
import Link from "next/link";
import { useMemo, useState } from "react";
import { formatLocalDateTime } from "@/components/local-date-time";
import { SearchableTeamSelect } from "@/components/searchable-team-select";
import { compactMatchLabel } from "@/lib/match-label";
import { type Match, label, isPlayedMatch, type Team } from "./match-shared";
import { LocalMatchSetup, ManualEventSetup, EventRoster } from "./match-setup";
import { InlineCompleteButton, InlineScoreEntry, LocalMatchRowActions } from "./match-scores";

const manualMatchTypeOrder: Record<string, number> = { qualification: 0, playoff: 1, practice: 2 };

const compareManualMatches = (left: Match, right: Match) =>
  manualMatchTypeOrder[left.type] - manualMatchTypeOrder[right.type] || left.number - right.number;

const roundOptions = [
  { value: "all", label: "All" },
  { value: "qualification", label: "Quals" },
  { value: "playoff", label: "Playoffs" },
  { value: "practice", label: "Practice" },
];

const statusOptions = [
  { value: "all", label: "Any status" },
  { value: "scheduled", label: "Upcoming" },
  { value: "played", label: "Finished" },
];

function Segmented({
  label: groupLabel,
  options,
  value,
  onChange,
}: {
  label: string;
  options: { value: string; label: string }[];
  value: string;
  onChange: (value: string) => void;
}) {
  return (
    <div className="mx-seg" role="group" aria-label={groupLabel}>
      {options.map((option) => (
        <button
          key={option.value}
          type="button"
          aria-pressed={value === option.value}
          className={value === option.value ? "on" : ""}
          onClick={() => onChange(option.value)}
        >
          {option.label}
        </button>
      ))}
    </div>
  );
}

function MatchMiddle({ match }: { match: Match }) {
  if (match.redScore !== null && match.blueScore !== null) {
    const winner =
      match.redScore === match.blueScore ? null : match.redScore > match.blueScore ? "red" : "blue";
    return (
      <span className="mx-score" aria-label={`Final score: red ${match.redScore}, blue ${match.blueScore}`}>
        <span className={`red${winner === "blue" ? " lost" : ""}`}>{match.redScore}</span>
        <span className="mx-dash">–</span>
        <span className={`blue${winner === "red" ? " lost" : ""}`}>{match.blueScore}</span>
      </span>
    );
  }
  if (match.status === "in_progress")
    return (
      <span className="tag live">
        <span className="mx-dot" />
        On field
      </span>
    );
  if (isPlayedMatch(match)) return <span className="tag">Final</span>;
  if (match.status === "cancelled") return <span className="tag">Cancelled</span>;
  return <span className="mx-vs">vs</span>;
}

export function MatchesBoard({
  matches,
  teams,
  eventId,
  isManual,
  canManage,
}: {
  matches: Match[];
  teams: Team[];
  eventId: string;
  isManual: boolean;
  canManage: boolean;
}) {
  const [type, setType] = useState("all"),
    [teamId, setTeamId] = useState(""),
    [status, setStatus] = useState("all"),
    [localEditing, setLocalEditing] = useState<Match | null>(null);
  const orderedMatches = useMemo(
    () => (isManual ? [...matches].sort(compareManualMatches) : matches),
    [isManual, matches],
  );
  const number = new Map(teams.map((team) => [team.id, teamNumberLabel(team)]));
  const shown = useMemo(
    () =>
      orderedMatches.filter(
        (match) =>
          (type === "all" || match.type === type) &&
          (!teamId || [...match.red, ...match.blue].includes(teamId)) &&
          (status === "all" || (status === "played" ? isPlayedMatch(match) : match.status === status)),
      ),
    [orderedMatches, type, teamId, status],
  );
  const completed = matches.filter(isPlayedMatch).length;
  const upcoming = matches.filter((match) => !isPlayedMatch(match) && match.status !== "cancelled").length;
  const chips = (ids: string[], alliance: "red" | "blue") =>
    ids.map((id) => <TeamTag key={id} number={number.get(id) ?? "—"} alliance={alliance} size="sm" />);
  return (
    <div className="mx">
      <div className="mx-toolbar">
        <Segmented label="Filter by round" options={roundOptions} value={type} onChange={setType} />
        <Segmented label="Filter by status" options={statusOptions} value={status} onChange={setStatus} />
        <div className="mx-team-filter">
          <SearchableTeamSelect
            id="schedule-team-filter"
            value={teamId}
            onValueChange={setTeamId}
            teams={teams.map((team) => ({ ...team, name: team.name }))}
            emptyLabel="All teams"
            placeholder="Filter by team…"
          />
        </div>
        <span className="mx-count">
          {upcoming} left · {completed} done{isManual ? " · Local event" : ""}
        </span>
      </div>
      {canManage && !isManual && (
        <LocalMatchSetup
          eventId={eventId}
          teams={teams}
          matches={matches}
          editing={localEditing}
          onEditingChange={setLocalEditing}
        />
      )}
      <div className="mx-list">
        {shown.map((match) => {
          const isLive = match.status === "in_progress";
          const manageable = canManage && (isManual || match.key.startsWith("manual_"));
          return (
            <article
              id={`match-${match.id}`}
              className={`mx-row${isLive ? " live" : ""}${isPlayedMatch(match) ? " done" : ""}`}
              key={match.id}
              aria-label={label(match)}
            >
              <div className="mx-id">
                <strong>
                  {compactMatchLabel({
                    match_number: match.number,
                    match_type: match.type,
                    tba_match_key: match.key,
                  })}
                </strong>
                <span className="mx-time" suppressHydrationWarning>
                  {match.scheduledAt ? formatLocalDateTime(match.scheduledAt, "time") : "No time"}
                </span>
              </div>
              <div className="mx-al red" aria-label="Red alliance">
                {chips(match.red, "red")}
              </div>
              <div className="mx-mid">
                <MatchMiddle match={match} />
              </div>
              <div className="mx-al blue" aria-label="Blue alliance">
                {chips(match.blue, "blue")}
              </div>
              <div className="mx-actions">
                {manageable && <InlineCompleteButton eventId={eventId} match={match} />}
                <Link className="button secondary sm" href={`/submissions?match=${match.id}`}>
                  Reports
                </Link>
                <Link
                  className={`button sm${isLive ? "" : " secondary"}`}
                  href={`/scout/match?match=${match.id}`}
                >
                  Scout
                </Link>
              </div>
              {/* Manual events: score entry sits on the row; edit and delete live in "Manage teams and matches" below.
              Local matches on TBA events keep score, edit and delete together under Manage. */}
              {manageable &&
                (isManual ? (
                  <InlineScoreEntry eventId={eventId} match={match} />
                ) : (
                  <details className="mx-manage">
                    <summary aria-label={`Manage ${label(match)}`}>Manage</summary>
                    <div className="mx-manage-body">
                      <LocalMatchRowActions
                        eventId={eventId}
                        match={match}
                        onEdit={() => setLocalEditing(match)}
                      />
                    </div>
                  </details>
                ))}
            </article>
          );
        })}
        {!shown.length && (
          <div className="card mx-empty">
            <p className="muted">No matches fit these filters.</p>
            <button
              type="button"
              className="button secondary"
              onClick={() => {
                setType("all");
                setStatus("all");
                setTeamId("");
              }}
            >
              Clear filters
            </button>
          </div>
        )}
      </div>
      {canManage && (
        <details className="admin-setup mx-admin">
          <summary>Manage teams and matches</summary>
          <div className="mx-admin-body">
            {isManual ? (
              <ManualEventSetup eventId={eventId} teams={teams} matches={orderedMatches} />
            ) : (
              <EventRoster eventId={eventId} teams={teams} isManual={false} />
            )}
          </div>
        </details>
      )}
    </div>
  );
}
