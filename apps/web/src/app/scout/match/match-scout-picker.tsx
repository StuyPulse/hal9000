"use client";

import { teamNumberLabel } from "@/lib/tba-team-identity";

import Link from "next/link";
import { ChevronDown, ChevronLeft, ChevronRight } from "lucide-react";
import { useEffect, useId, useMemo, useRef, useState } from "react";
import { compactMatchLabel, compareMatchesChronologically, matchLabel } from "@/lib/match-label";

type Match = {
  id: string;
  key: string;
  number: number;
  type: string;
  status: string;
  red: string[];
  blue: string[];
};
type Team = { id: string; number: number; displayNumber?: string; name: string };

const playedMatchDelayMs = 5 * 60 * 1_000;
const label = (match: Match) =>
  matchLabel({ match_number: match.number, match_type: match.type, tba_match_key: match.key });

function SearchableMatchSelect({
  value,
  onValueChange,
  matches,
  teams,
}: {
  value: string;
  onValueChange: (value: string) => void;
  matches: Match[];
  teams: Team[];
}) {
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const listId = useId();
  const selected = matches.find((match) => match.id === value);
  const selectedLabel = selected ? label(selected) : "";
  const normalizedQuery = query.trim().toLowerCase();
  const results = matches.filter((match) => {
    const participants = teams.filter((team) => [...match.red, ...match.blue].includes(team.id));
    return [
      label(match),
      match.number,
      ...participants.flatMap((team) => [team.number, teamNumberLabel(team), team.name]),
    ]
      .join(" ")
      .toLowerCase()
      .includes(normalizedQuery);
  });
  const openMenu = () => {
    setQuery("");
    setOpen(true);
  };
  const closeMenu = () => {
    setOpen(false);
    setQuery("");
  };
  const choose = (match?: Match) => {
    onValueChange(match?.id ?? "");
    closeMenu();
  };

  return (
    <div
      className="searchable-team-select"
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget as Node | null)) closeMenu();
      }}
    >
      <div className="searchable-team-input">
        <input
          id="scheduled-match"
          value={open ? query : selectedLabel}
          role="combobox"
          aria-autocomplete="list"
          aria-expanded={open}
          aria-controls={listId}
          placeholder="Search scheduled matches…"
          autoComplete="off"
          onFocus={openMenu}
          onChange={(event) => {
            setQuery(event.target.value);
            setOpen(true);
            if (value) onValueChange("");
          }}
          onKeyDown={(event) => {
            if (event.key === "Escape") closeMenu();
            if (event.key === "ArrowDown") openMenu();
            if (event.key === "Enter" && results[0]) {
              event.preventDefault();
              choose(results[0]);
            }
          }}
        />
        <button
          type="button"
          aria-label={open ? "Close match choices" : "Show match choices"}
          aria-expanded={open}
          onMouseDown={(event) => event.preventDefault()}
          onClick={() => (open ? closeMenu() : openMenu())}
        >
          <ChevronDown size={16} aria-hidden="true" />
        </button>
      </div>
      {open && (
        <div className="searchable-team-results" id={listId} role="listbox">
          <button
            type="button"
            role="option"
            aria-selected={!value}
            onMouseDown={(event) => event.preventDefault()}
            onClick={() => choose()}
          >
            Choose a scheduled match…
          </button>
          {results.length ? (
            results.map((match) => (
              <button
                key={match.id}
                type="button"
                role="option"
                aria-selected={match.id === value}
                className={match.id === value ? "selected" : ""}
                onMouseDown={(event) => event.preventDefault()}
                onClick={() => choose(match)}
              >
                <strong>{label(match)}</strong>
              </button>
            ))
          ) : (
            <p className="muted">No scheduled matches match that search.</p>
          )}
        </div>
      )}
    </div>
  );
}

export function MatchScoutPicker({
  matches,
  teams,
  initialMatchId = "",
}: {
  matches: Match[];
  teams: Team[];
  initialMatchId?: string;
}) {
  const [matchId, setMatchId] = useState(initialMatchId);
  const [now, setNow] = useState(() => Date.now());
  const [playedObservedAt, setPlayedObservedAt] = useState<Record<string, number>>({});
  const previousStatuses = useRef(new Map(matches.map((match) => [match.id, match.status])));
  // Mirrors the ref for rendering: ids that were already played before the current render.
  const [previouslyPlayed, setPreviouslyPlayed] = useState(
    () => new Set(matches.filter((match) => match.status === "played").map((match) => match.id)),
  );
  useEffect(() => {
    const interval = window.setInterval(() => setNow(Date.now()), 30_000);
    return () => window.clearInterval(interval);
  }, []);
  useEffect(() => {
    const currentStatuses = new Map(matches.map((match) => [match.id, match.status]));
    const newlyPlayed = matches.filter(
      (match) => match.status === "played" && previousStatuses.current.get(match.id) !== "played",
    );
    if (newlyPlayed.length)
      setPlayedObservedAt((current) => ({
        ...current,
        ...Object.fromEntries(newlyPlayed.map((match) => [match.id, Date.now()])),
      }));
    previousStatuses.current = currentStatuses;
    setPreviouslyPlayed(
      new Set(matches.filter((match) => match.status === "played").map((match) => match.id)),
    );
  }, [matches]);
  const hasPlayedDelayElapsed = (item: Match) => {
    if (item.status !== "played") return false;
    const observedAt = playedObservedAt[item.id];
    if (!observedAt) return previouslyPlayed.has(item.id);
    return now >= observedAt + playedMatchDelayMs;
  };
  const chronological = (left: Match, right: Match) =>
    compareMatchesChronologically(
      { match_number: left.number, match_type: left.type, tba_match_key: left.key },
      { match_number: right.number, match_type: right.type, tba_match_key: right.key },
    ) || label(left).localeCompare(label(right));
  const orderedMatches = useMemo(
    () =>
      [...matches].sort((left, right) => {
        const leftPlayed = hasPlayedDelayElapsed(left);
        const rightPlayed = hasPlayedDelayElapsed(right);
        if (leftPlayed !== rightPlayed) return leftPlayed ? 1 : -1;
        return chronological(left, right);
      }),
    [matches, now, playedObservedAt, previouslyPlayed],
  );
  const timeline = useMemo(() => [...matches].sort(chronological), [matches]);
  // With nothing chosen, open on the next match to be played: that is the one a scout in the stands wants.
  // A match that ended minutes ago stays first (see orderedMatches) so late reports are one tap away.
  const nextMatch =
    orderedMatches.find(
      (item) => item.status !== "cancelled" && (item.status !== "played" || !hasPlayedDelayElapsed(item)),
    ) ??
    orderedMatches.find((item) => item.status !== "cancelled") ??
    orderedMatches[0];
  const match = matches.find((item) => item.id === matchId) ?? nextMatch;
  const isNext = Boolean(match && match.id === nextMatch?.id);
  const position = match ? timeline.findIndex((item) => item.id === match.id) : -1;
  const previous = position > 0 ? timeline[position - 1] : undefined;
  const following = position >= 0 && position < timeline.length - 1 ? timeline[position + 1] : undefined;
  const teamIndex = new Map(teams.map((team) => [team.id, team]));
  // Keep the schedule's station order so R1 is the robot standing in red station 1.
  const robotsOn = (alliance: "red" | "blue") =>
    match ? match[alliance].flatMap((id) => teamIndex.get(id) ?? []) : [];
  const robot = (team: Team, alliance: "red" | "blue", index: number) => (
    <Link
      key={team.id}
      className={`sc-robot ${alliance}`}
      href={`/scout/match/${match!.id}?team=${team.id}`}
      aria-label={`Scout ${teamNumberLabel(team)}, ${team.name}, ${alliance} ${index + 1}`}
    >
      <span className="sc-robot-station">
        {alliance === "red" ? "R" : "B"}
        {index + 1}
      </span>
      <span className="sc-robot-number">{teamNumberLabel(team)}</span>
      <span className="sc-robot-name">{team.name}</span>
    </Link>
  );

  return (
    <section className="sc-pick">
      <div className="sc-pick-head">
        <div className="sc-pick-title">
          <span className="sc-pick-kicker">
            {match
              ? match.status === "played"
                ? isNext
                  ? "Just played"
                  : "Already played"
                : isNext
                  ? "Next on the field"
                  : "Scheduled match"
              : "Scheduled match"}
          </span>
          <h2 title={match ? label(match) : undefined}>
            {match
              ? compactMatchLabel({
                  match_number: match.number,
                  match_type: match.type,
                  tba_match_key: match.key,
                })
              : "No matches yet"}
          </h2>
        </div>
        {match && (
          <div className="sc-pick-nav">
            <button
              type="button"
              className="sc-icon-button"
              aria-label={previous ? `Previous match, ${label(previous)}` : "No earlier match"}
              disabled={!previous}
              onClick={() => previous && setMatchId(previous.id)}
            >
              <ChevronLeft size={18} aria-hidden="true" />
            </button>
            <button
              type="button"
              className="sc-icon-button"
              aria-label={following ? `Next match, ${label(following)}` : "No later match"}
              disabled={!following}
              onClick={() => following && setMatchId(following.id)}
            >
              <ChevronRight size={18} aria-hidden="true" />
            </button>
          </div>
        )}
      </div>
      {match ? (
        <div className="sc-robot-grid" role="group" aria-label="Tap the robot you are scouting">
          {(["red", "blue"] as const).map((alliance) =>
            robotsOn(alliance).map((team, index) => robot(team, alliance, index)),
          )}
        </div>
      ) : (
        <p className="muted">The schedule isn&apos;t imported yet. Use “Not on the schedule” below.</p>
      )}
      {match && !isNext && nextMatch && (
        <button type="button" className="sc-pick-reset" onClick={() => setMatchId(nextMatch.id)}>
          Back to next match, {label(nextMatch)}
        </button>
      )}
      <div className="field sc-pick-change">
        <label htmlFor="scheduled-match">Different match</label>
        <SearchableMatchSelect
          value={matchId}
          onValueChange={setMatchId}
          matches={orderedMatches}
          teams={teams}
        />
      </div>
    </section>
  );
}
