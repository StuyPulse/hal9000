"use client";

import { teamNumberLabel, teamMatchesQuery } from "@/lib/tba-team-identity";

import { useId, useMemo, useState } from "react";
import { ChevronDown, CheckCircle2 } from "lucide-react";

export type TeamOption = { id: string; number: number; displayNumber?: string; name: string };

type Props = {
  id: string;
  value: string;
  onValueChange: (value: string) => void;
  teams: TeamOption[];
  placeholder?: string;
  emptyLabel?: string;
  disabled?: boolean;
  markedTeamIds?: string[];
  markedTeamLabel?: string;
};

export function SearchableTeamSelect({
  id,
  value,
  onValueChange,
  teams,
  placeholder = "Search team number or name…",
  emptyLabel = "Choose a team…",
  disabled = false,
  markedTeamIds = [],
  markedTeamLabel = "Report submitted",
}: Props) {
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const listId = useId();
  const sorted = useMemo(() => [...teams].sort((left, right) => left.number - right.number), [teams]);
  const selected = sorted.find((team) => team.id === value);
  const marked = new Set(markedTeamIds);
  const selectedLabel = selected ? `${teamNumberLabel(selected)} · ${selected.name}` : "";
  const results = sorted.filter((team) => teamMatchesQuery(team, query));

  function openMenu() {
    setQuery("");
    setOpen(true);
  }

  function closeMenu() {
    setOpen(false);
    setQuery("");
  }

  function choose(team?: TeamOption) {
    onValueChange(team?.id ?? "");
    closeMenu();
  }

  return (
    <div
      className="searchable-team-select"
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget as Node | null)) closeMenu();
      }}
    >
      <div className="searchable-team-input">
        <input
          id={id}
          value={open ? query : selectedLabel}
          disabled={disabled}
          role="combobox"
          aria-autocomplete="list"
          aria-expanded={open}
          aria-controls={listId}
          placeholder={placeholder}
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
        {selected && marked.has(selected.id) && (
          <span className="searchable-team-mark" title={markedTeamLabel}>
            <CheckCircle2 size={17} aria-hidden="true" />
            <span className="sr-only">{markedTeamLabel}</span>
          </span>
        )}
        <button
          type="button"
          disabled={disabled}
          aria-label={open ? "Close team choices" : "Show team choices"}
          aria-expanded={open}
          onMouseDown={(event) => event.preventDefault()}
          onClick={() => (open ? closeMenu() : openMenu())}
        >
          <ChevronDown size={16} aria-hidden="true" />
        </button>
      </div>
      {open && (
        <div className="searchable-team-results" id={listId} role="listbox">
          {emptyLabel && (
            <button
              type="button"
              role="option"
              aria-selected={!value}
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => choose()}
            >
              {emptyLabel}
            </button>
          )}
          {results.length ? (
            results.map((team) => (
              <button
                key={team.id}
                type="button"
                role="option"
                aria-selected={team.id === value}
                aria-label={`${teamNumberLabel(team)} ${team.name}${marked.has(team.id) ? `, ${markedTeamLabel.toLowerCase()}` : ""}`}
                className={team.id === value ? "selected" : ""}
                onMouseDown={(event) => event.preventDefault()}
                onClick={() => choose(team)}
              >
                <strong>{teamNumberLabel(team)}</strong>
                <span>{team.name}</span>
                {marked.has(team.id) && (
                  <span className="searchable-team-mark" title={markedTeamLabel}>
                    <CheckCircle2 size={17} aria-hidden="true" />
                    <span className="sr-only">{markedTeamLabel}</span>
                  </span>
                )}
              </button>
            ))
          ) : (
            <p className="muted">No teams match that search.</p>
          )}
        </div>
      )}
    </div>
  );
}
