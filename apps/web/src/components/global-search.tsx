"use client";

import { teamNumberLabel, teamMatchesQuery } from "@/lib/tba-team-identity";

import { CalendarDays, Search, UsersRound } from "lucide-react";
import Link from "next/link";
import { useId, useMemo, useState } from "react";

type Team = { number: number; displayNumber?: string; name: string };
type Event = { key: string; name: string; status: string; startsAt?: string | null; endsAt?: string | null };

/** Dates decide past and upcoming, since a stored status can lag behind the calendar. */
function eventWhen(event: Event) {
  const now = Date.now(),
    day = 86_400_000;
  const start = event.startsAt ? Date.parse(event.startsAt) : NaN,
    end = event.endsAt ? Date.parse(event.endsAt) + day : NaN;
  if (Number.isFinite(end) && end < now) return "finished";
  if (Number.isFinite(start) && start > now) return "upcoming";
  if (Number.isFinite(start)) return "this week";
  return event.status;
}

export function GlobalSearch({
  eventKey,
  teams,
  events,
}: {
  eventKey: string | null;
  teams: Team[];
  events: Event[];
}) {
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const listId = useId();
  const term = query.trim().toLowerCase();
  const teamResults = useMemo(
    () => teams.filter((team) => teamMatchesQuery(team, term)).slice(0, 8),
    [teams, term],
  );
  const eventResults = useMemo(
    () => events.filter((event) => `${event.key} ${event.name}`.toLowerCase().includes(term)).slice(0, 6),
    [events, term],
  );
  const hasResults = teamResults.length || eventResults.length;

  function close() {
    setOpen(false);
    setQuery("");
  }

  return (
    <div
      className="global-search"
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget as Node | null)) close();
      }}
    >
      <div className="global-search-input">
        <Search size={16} aria-hidden="true" />
        <input
          aria-label="Search teams and events"
          value={query}
          role="combobox"
          aria-autocomplete="list"
          aria-expanded={open}
          aria-controls={listId}
          placeholder="Search teams and events"
          autoComplete="off"
          onFocus={() => setOpen(true)}
          onChange={(event) => {
            setQuery(event.target.value);
            setOpen(true);
          }}
          onKeyDown={(event) => {
            if (event.key === "Escape") close();
            else if (event.key === "ArrowDown" || event.key === "Enter") {
              const first = document.getElementById(listId)?.querySelector<HTMLElement>("[role=option]");
              if (first) {
                event.preventDefault();
                if (event.key === "Enter" && term) first.click();
                else first.focus();
              }
            }
          }}
        />
      </div>
      {open && (
        <div
          id={listId}
          className="global-search-results"
          role="listbox"
          aria-label="Search results"
          onKeyDown={(event) => {
            // Arrow keys move between results; Escape returns to the box.
            const options = [...event.currentTarget.querySelectorAll<HTMLElement>("[role=option]")],
              index = options.indexOf(document.activeElement as HTMLElement);
            if (event.key === "ArrowDown") {
              event.preventDefault();
              options[Math.min(options.length - 1, index + 1)]?.focus();
            } else if (event.key === "ArrowUp") {
              event.preventDefault();
              if (index <= 0) event.currentTarget.parentElement?.querySelector("input")?.focus();
              else options[index - 1]?.focus();
            } else if (event.key === "Escape") {
              event.currentTarget.parentElement?.querySelector("input")?.focus();
              close();
            }
          }}
        >
          {teamResults.length > 0 && (
            <div className="global-search-group">
              <span>Teams{eventKey ? " · active event" : ""}</span>
              {teamResults.map((team) =>
                eventKey ? (
                  <Link
                    key={teamNumberLabel(team)}
                    href={`/events/${eventKey}/teams/${teamNumberLabel(team)}`}
                    role="option"
                    onClick={close}
                  >
                    <UsersRound size={15} aria-hidden="true" />
                    <strong>{teamNumberLabel(team)}</strong>
                    <small>{team.name}</small>
                  </Link>
                ) : null,
              )}
            </div>
          )}
          {eventResults.length > 0 && (
            <div className="global-search-group">
              <span>Events</span>
              {eventResults.map((event) => (
                <Link key={event.key} href={`/events/${event.key}/summary`} role="option" onClick={close}>
                  <CalendarDays size={15} aria-hidden="true" />
                  <strong>{event.name}</strong>
                  <small>
                    {event.key} · {eventWhen(event)}
                  </small>
                </Link>
              ))}
            </div>
          )}
          {!hasResults && (
            <p className="muted">
              {term ? "No teams or events match that search." : "Start typing to search teams and events."}
            </p>
          )}
        </div>
      )}
    </div>
  );
}
