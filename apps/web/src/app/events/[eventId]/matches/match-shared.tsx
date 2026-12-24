"use client";

import { teamNumberLabel } from "@/lib/tba-team-identity";
import { type FormEvent, useState } from "react";
import type { ActionState } from "@/lib/admin/shared";
import { matchLabel } from "@/lib/match-label";

export type Match = {
  id: string;
  key: string;
  number: number;
  type: string;
  red: string[];
  blue: string[];
  scheduledAt: string | null;
  status: string;
  redScore: number | null;
  blueScore: number | null;
};

export type Team = { id: string; number: number; displayNumber?: string; name: string };

export const initialActionState: ActionState = {};

// "played" is what the app writes; "complete" is an older status still allowed by the database.
export const isPlayedMatch = (match: { status?: string | null }) =>
  match.status === "played" || match.status === "complete";

export const label = (match: Match) =>
  matchLabel({ match_number: match.number, match_type: match.type, tba_match_key: match.key });

export const teamNumbers = (ids: string[], teams: Team[]) =>
  ids.map((id) => teamNumberLabel(teams.find((team) => team.id === id))).join(", ");

const localInputValue = (value: string | null) => {
  if (!value) return "";
  const date = new Date(value);
  return new Date(date.getTime() - date.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
};

export function Message({ state }: { state: ActionState }) {
  return state.error ? (
    <p className="error">{state.error}</p>
  ) : state.success ? (
    <p className="trend">{state.success}</p>
  ) : null;
}

export function LocalScheduledAtInput({ value }: { value: string | null }) {
  const [localValue, setLocalValue] = useState(() => localInputValue(value));
  return (
    <input
      name="scheduledAt"
      type="datetime-local"
      suppressHydrationWarning
      value={localValue}
      onChange={(event) => setLocalValue(event.target.value)}
    />
  );
}

export function captureScheduledAtInstant(event: FormEvent<HTMLFormElement>) {
  const form = event.currentTarget;
  const localInput = form.elements.namedItem("scheduledAt") as HTMLInputElement | null;
  const instantInput = form.elements.namedItem("scheduledAtIso") as HTMLInputElement | null;
  if (instantInput) instantInput.value = localInput?.value ? new Date(localInput.value).toISOString() : "";
}

export function nextManualMatchNumber(matches: Match[], matchType: string) {
  return Math.max(0, ...matches.filter((match) => match.type === matchType).map((match) => match.number)) + 1;
}
