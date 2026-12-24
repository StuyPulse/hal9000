"use client";

import { Plus, X } from "lucide-react";
import { useState } from "react";
import { SearchableTeamSelect, type TeamOption } from "@/components/searchable-team-select";

const SLOTS = ["a", "b", "c", "d"] as const;

/** Two teams by default; a third and fourth are optional. */
export function CompareTeamPicker({
  action,
  teams,
  initial,
}: {
  action: string;
  teams: TeamOption[];
  initial: string[];
}) {
  const [picks, setPicks] = useState<string[]>(() => [
    initial[0] ?? "",
    initial[1] ?? "",
    ...initial.slice(2, SLOTS.length),
  ]);
  const filled = picks.filter(Boolean);
  const ready = filled.length >= 2 && new Set(filled).size === filled.length;
  return (
    <form className="card st-cmp-picker" action={action}>
      <div className="st-cmp-slots">
        {picks.map((value, index) => {
          const slot = SLOTS[index],
            letter = slot.toUpperCase();
          return (
            <div className="field" key={slot}>
              <label htmlFor={`compare-team-${slot}`}>Team {letter}</label>
              <div className="st-cmp-slot">
                <SearchableTeamSelect
                  id={`compare-team-${slot}`}
                  value={value}
                  onValueChange={(next) =>
                    setPicks((current) => current.map((item, at) => (at === index ? next : item)))
                  }
                  teams={teams}
                  emptyLabel={`Choose Team ${letter}…`}
                />
                {index > 1 && (
                  <button
                    type="button"
                    className="button secondary st-cmp-remove"
                    aria-label={`Remove Team ${letter}`}
                    onClick={() => setPicks((current) => current.filter((_, at) => at !== index))}
                  >
                    <X size={16} aria-hidden="true" />
                  </button>
                )}
              </div>
              {value && <input type="hidden" name={slot} value={value} />}
            </div>
          );
        })}
      </div>
      <div className="st-cmp-picker-actions">
        {picks.length < SLOTS.length && (
          <button
            type="button"
            className="button secondary"
            onClick={() => setPicks((current) => [...current, ""])}
          >
            <Plus size={16} aria-hidden="true" />
            Add a team
          </button>
        )}
        <button className="button" disabled={!ready}>
          Compare
        </button>
      </div>
    </form>
  );
}
