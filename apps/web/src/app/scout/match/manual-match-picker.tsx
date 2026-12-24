"use client";

import { teamNumberLabel, teamMatchesQuery } from "@/lib/tba-team-identity";

import Link from "next/link";
import { ChevronDown } from "lucide-react";
import { useMemo, useState, useSyncExternalStore } from "react";
import { AppSelect } from "@/components/app-select";

type Team = { id: string; number: number; displayNumber?: string; name: string };

const stages = [
  ["qualification", "Qualification"],
  ["practice", "Practice"],
  ["quarterfinal", "Quarterfinal"],
  ["semifinal", "Semifinal"],
  ["final", "Final"],
  ["other", "Other / exception"],
] as const;

const noSubscription = () => () => {};

/** Rarely needed, so it stays one line until opened: the six robots are the page. */
export function ManualMatchPicker({ teams, startOpen = false }: { teams: Team[]; startOpen?: boolean }) {
  // Links to #manual (from a report that lost its match) land on the opened form.
  const linked = useSyncExternalStore(
    noSubscription,
    () => window.location.hash === "#manual",
    () => false,
  );
  const [choice, setChoice] = useState<boolean | null>(null);
  const open = choice ?? (startOpen || linked);
  const [stage, setStage] = useState<(typeof stages)[number][0]>("qualification");
  const [alliance, setAlliance] = useState<"" | "red" | "blue">("");
  const [matchLabel, setMatchLabel] = useState("");
  const [query, setQuery] = useState("");
  const [selectedTeamId, setSelectedTeamId] = useState("");
  const selectedTeam = teams.find((team) => team.id === selectedTeamId);
  const results = useMemo(() => {
    const normalized = query.trim().toLowerCase();
    return teams.filter((team) => !normalized || teamMatchesQuery(team, normalized)).slice(0, 8);
  }, [query, teams]);
  const params = new URLSearchParams({ team: selectedTeamId, stage, alliance });
  if (matchLabel.trim()) params.set("match", matchLabel.trim());

  return (
    <section id="manual" className="sc-panel sc-manual">
      <button
        type="button"
        className="sc-manual-toggle"
        aria-expanded={open}
        aria-controls="manual-form"
        onClick={() => setChoice(!open)}
      >
        <span>
          Match not on the schedule? <b>Set it up by hand</b>
        </span>
        <ChevronDown size={18} aria-hidden="true" />
      </button>
      {open && (
        <div id="manual-form" className="sc-manual-form">
          <div className="sc-manual-row">
            <div className="field">
              <label htmlFor="manual-stage">Stage</label>
              <AppSelect
                id="manual-stage"
                ariaLabel="Competition stage"
                value={stage}
                onValueChange={(value) => setStage(value as (typeof stages)[number][0])}
                options={stages.map(([value, label]) => ({ value, label }))}
              />
            </div>
            <div className="field">
              <label htmlFor="manual-match-label">Match #{stage === "other" ? " (optional)" : ""}</label>
              <input
                id="manual-match-label"
                type="text"
                value={matchLabel}
                onChange={(event) => setMatchLabel(event.target.value)}
                placeholder="e.g. 3 or 2–1"
              />
            </div>
          </div>
          <fieldset className="field sc-manual-alliance">
            <legend>Alliance</legend>
            <div role="radiogroup" aria-label="Manual scouting alliance" className="sc-alliance-toggle">
              <button
                type="button"
                role="radio"
                aria-checked={alliance === "red"}
                className={alliance === "red" ? "red on" : "red"}
                onClick={() => setAlliance("red")}
              >
                Red
              </button>
              <button
                type="button"
                role="radio"
                aria-checked={alliance === "blue"}
                className={alliance === "blue" ? "blue on" : "blue"}
                onClick={() => setAlliance("blue")}
              >
                Blue
              </button>
            </div>
          </fieldset>
          <div className="field sc-manual-team">
            <label htmlFor="manual-team-search">Team</label>
            <input
              id="manual-team-search"
              type="search"
              value={query}
              onChange={(event) => {
                setQuery(event.target.value);
                setSelectedTeamId("");
              }}
              placeholder="Number or name"
              autoComplete="off"
            />
            <div className="sc-team-results" role="listbox" aria-label="Matching active-event teams">
              {selectedTeamId ? null : results.length ? (
                results.map((team) => (
                  <button
                    key={team.id}
                    type="button"
                    role="option"
                    aria-selected={team.id === selectedTeamId}
                    className={team.id === selectedTeamId ? "on" : ""}
                    onClick={() => {
                      setSelectedTeamId(team.id);
                      setQuery(`${teamNumberLabel(team)} · ${team.name}`);
                    }}
                  >
                    <b>{teamNumberLabel(team)}</b>
                    <span>{team.name}</span>
                  </button>
                ))
              ) : (
                <p className="muted">No teams at this event match that.</p>
              )}
            </div>
            {selectedTeam && (
              <p className="sr-only" role="status">
                Selected {teamNumberLabel(selectedTeam)} · {selectedTeam.name}
              </p>
            )}
          </div>
          {selectedTeamId && alliance && (stage === "other" || matchLabel.trim()) ? (
            <Link className="button sc-wide" href={`/scout/match/manual?${params.toString()}`}>
              Open report
            </Link>
          ) : (
            <button className="button sc-wide" disabled>
              {!selectedTeamId
                ? "Choose a team"
                : stage !== "other" && !matchLabel.trim()
                  ? "Enter a match number"
                  : "Choose an alliance"}
            </button>
          )}
        </div>
      )}
    </section>
  );
}
