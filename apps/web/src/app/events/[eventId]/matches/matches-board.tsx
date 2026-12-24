"use client";

import { TeamTag } from "@/components/team-tag";

import { teamNumberLabel } from "@/lib/tba-team-identity";

import Link from "next/link";
import { type FormEvent, useActionState, useEffect, useMemo, useRef, useState } from "react";
import {
  addEventTeam,
  completeManualMatch,
  createLocalMatch,
  deleteLocalMatch,
  deleteManualMatch,
  removeManualEventTeam,
  saveManualMatch,
  saveManualMatchResult,
  updateLocalMatch,
} from "@/lib/admin/events-matches";
import { type ActionState } from "@/lib/admin/shared";
import { formatLocalDateTime } from "@/components/local-date-time";
import { SearchableTeamSelect } from "@/components/searchable-team-select";
import { AppSelect } from "@/components/app-select";
import { compactMatchLabel, matchLabel } from "@/lib/match-label";

type Match = {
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
type Team = { id: string; number: number; displayNumber?: string; name: string };
const initialActionState: ActionState = {};
// "played" is what the app writes; "complete" is an older status still allowed by the database.
const isPlayedMatch = (match: { status?: string | null }) =>
  match.status === "played" || match.status === "complete";
const label = (match: Match) =>
  matchLabel({ match_number: match.number, match_type: match.type, tba_match_key: match.key });
const teamNumbers = (ids: string[], teams: Team[]) =>
  ids.map((id) => teamNumberLabel(teams.find((team) => team.id === id))).join(", ");
const localInputValue = (value: string | null) => {
  if (!value) return "";
  const date = new Date(value);
  return new Date(date.getTime() - date.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
};
function Message({ state }: { state: ActionState }) {
  return state.error ? (
    <p className="error">{state.error}</p>
  ) : state.success ? (
    <p className="trend">{state.success}</p>
  ) : null;
}

function LocalScheduledAtInput({ value }: { value: string | null }) {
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

function captureScheduledAtInstant(event: FormEvent<HTMLFormElement>) {
  const form = event.currentTarget;
  const localInput = form.elements.namedItem("scheduledAt") as HTMLInputElement | null;
  const instantInput = form.elements.namedItem("scheduledAtIso") as HTMLInputElement | null;
  if (instantInput) instantInput.value = localInput?.value ? new Date(localInput.value).toISOString() : "";
}

function LocalMatchSetup({
  eventId,
  teams,
  matches,
  editing,
  onEditingChange,
}: {
  eventId: string;
  teams: Team[];
  matches: Match[];
  editing: Match | null;
  onEditingChange: (match: Match | null) => void;
}) {
  const [matchType, setMatchType] = useState<"qualification" | "playoff" | "practice">("qualification");
  const [createState, createAction, creating] = useActionState(createLocalMatch, initialActionState);
  const [updateState, updateAction, updating] = useActionState(updateLocalMatch, initialActionState);
  const [deleteState, deleteAction, deleting] = useActionState(deleteLocalMatch, initialActionState);
  const localMatches = matches.filter((match) => match.key.startsWith("manual_"));
  const activeType =
    editing?.type === "playoff" || editing?.type === "practice"
      ? editing.type
      : editing
        ? "qualification"
        : matchType;
  const nextNumber = nextManualMatchNumber(localMatches, activeType);
  const pending = creating || updating;
  const detailsRef = useRef<HTMLDetailsElement>(null);
  // Editing from a row opens this panel; bring it into view.
  useEffect(() => {
    if (editing) detailsRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  }, [editing]);
  return (
    <details ref={detailsRef} className="practice-setup mx-admin" open={Boolean(editing)}>
      <summary>{editing ? `Edit ${label(editing)}` : "Add or manage local manual matches"}</summary>
      <p className="muted">
        Local matches never overwrite TBA. Team numbers can change until reports come in.
      </p>
      <form
        key={editing?.id ?? `new-${matchType}`}
        action={editing ? updateAction : createAction}
        className="practice-match-form"
      >
        <input type="hidden" name="eventId" value={eventId} />
        <input type="hidden" name="matchId" value={editing?.id ?? ""} />
        <div className="field">
          <label>Round</label>
          <AppSelect
            name="matchType"
            ariaLabel="Manual match round"
            value={activeType}
            onValueChange={(value) =>
              !editing && setMatchType(value as "qualification" | "playoff" | "practice")
            }
            options={[
              { value: "qualification", label: "Qualification" },
              { value: "playoff", label: "Playoff" },
              { value: "practice", label: "Practice" },
            ]}
          />
        </div>
        <div className="field">
          <label>Match #</label>
          <input
            name="matchNumber"
            type="text"
            inputMode="numeric"
            pattern="[0-9]*"
            required
            defaultValue={editing?.number ?? nextNumber}
          />
        </div>
        <div className="field">
          <label>Red team numbers</label>
          <input
            name="redTeams"
            required
            defaultValue={editing ? teamNumbers(editing.red, teams) : ""}
            placeholder="694, 1678, 254"
          />
        </div>
        <div className="field">
          <label>Blue team numbers</label>
          <input
            name="blueTeams"
            required
            defaultValue={editing ? teamNumbers(editing.blue, teams) : ""}
            placeholder="118, 6328, 971"
          />
        </div>
        <button className="button" disabled={pending}>
          {pending ? "Saving…" : editing ? "Save manual match" : "Add manual match"}
        </button>
        {editing && (
          <button
            type="button"
            className="button secondary"
            disabled={pending}
            onClick={() => onEditingChange(null)}
          >
            Cancel
          </button>
        )}
      </form>
      <Message state={editing ? updateState : createState} />
      {editing && (
        <>
          <CompleteManualMatchButton eventId={eventId} match={editing} />
          <form
            action={deleteAction}
            onSubmit={(event) => {
              if (
                !window.confirm(
                  `Delete ${label(editing)}? Submitted reports protect a manual match from deletion.`,
                )
              )
                event.preventDefault();
            }}
            className="practice-delete"
          >
            <input type="hidden" name="eventId" value={eventId} />
            <input type="hidden" name="matchId" value={editing.id} />
            <button className="button danger" disabled={deleting}>
              {deleting ? "Deleting…" : "Delete manual match"}
            </button>
            <Message state={deleteState} />
          </form>
        </>
      )}
      {localMatches.length ? (
        <div className="practice-match-list">
          {localMatches.map((match) => (
            <button
              type="button"
              key={match.id}
              className={editing?.id === match.id ? "active" : ""}
              onClick={() => {
                onEditingChange(match);
                if (match.type === "qualification" || match.type === "playoff" || match.type === "practice")
                  setMatchType(match.type);
              }}
            >
              <strong>{label(match)}</strong>
              <span>
                {teamNumbers(match.red, teams)} vs {teamNumbers(match.blue, teams)}
              </span>
            </button>
          ))}
        </div>
      ) : (
        <p className="muted">No local manual matches yet.</p>
      )}
    </details>
  );
}

function CompleteManualMatchButton({ eventId, match }: { eventId: string; match: Match }) {
  const [state, action, pending] = useActionState(completeManualMatch, initialActionState);
  const [scoreState, scoreAction, savingScores] = useActionState(saveManualMatchResult, initialActionState);
  const busy = pending || savingScores;
  return (
    <div className="manual-match-results">
      {!isPlayedMatch(match) && (
        <form action={action} className="practice-complete">
          <input type="hidden" name="eventId" value={eventId} />
          <input type="hidden" name="matchId" value={match.id} />
          <button className="button secondary" disabled={busy}>
            {pending ? "Completing…" : "Mark complete"}
          </button>
          <Message state={state} />
        </form>
      )}
      <details className="manual-score-editor">
        <summary>
          {match.redScore !== null && match.blueScore !== null ? "Edit score" : "Enter score"}
        </summary>
        <form
          key={`${match.id}:${match.redScore}:${match.blueScore}`}
          action={scoreAction}
          className="manual-score-form"
          aria-label={`Scores for ${label(match)}`}
        >
          <input type="hidden" name="eventId" value={eventId} />
          <input type="hidden" name="matchId" value={match.id} />
          <label className="field">
            <span>Red score</span>
            <input
              name="redScore"
              type="number"
              min={0}
              max={2147483647}
              step={1}
              inputMode="numeric"
              defaultValue={match.redScore ?? ""}
              required
              disabled={busy}
            />
          </label>
          <label className="field">
            <span>Blue score</span>
            <input
              name="blueScore"
              type="number"
              min={0}
              max={2147483647}
              step={1}
              inputMode="numeric"
              defaultValue={match.blueScore ?? ""}
              required
              disabled={busy}
            />
          </label>
          <button className="button secondary" disabled={busy}>
            {savingScores ? "Saving…" : "Save score & complete"}
          </button>
        </form>
        {scoreState.error && (
          <p className="error" role="alert">
            {scoreState.error}
          </p>
        )}
        {scoreState.success && (
          <p className="trend" role="status">
            {scoreState.success}
          </p>
        )}
      </details>
    </div>
  );
}

// Row-level "Complete" so the common action needs no extra click.
function InlineCompleteButton({ eventId, match }: { eventId: string; match: Match }) {
  const [state, action, pending] = useActionState(completeManualMatch, initialActionState);
  if (isPlayedMatch(match)) return null;
  return (
    <form action={action} className="mx-complete">
      <input type="hidden" name="eventId" value={eventId} />
      <input type="hidden" name="matchId" value={match.id} />
      <button className="button secondary sm" disabled={pending} aria-label={`Mark ${label(match)} complete`}>
        {pending ? "Completing…" : "Complete"}
      </button>
      {state.error && (
        <span className="error" role="alert">
          {state.error}
        </span>
      )}
    </form>
  );
}

function ScoreForm({ eventId, match }: { eventId: string; match: Match }) {
  const [state, action, saving] = useActionState(saveManualMatchResult, initialActionState);
  return (
    <>
      <form
        key={`${match.id}:${match.redScore}:${match.blueScore}`}
        action={action}
        className="manual-score-form"
        aria-label={`Scores for ${label(match)}`}
      >
        <input type="hidden" name="eventId" value={eventId} />
        <input type="hidden" name="matchId" value={match.id} />
        <label className="field">
          <span>Red score</span>
          <input
            name="redScore"
            type="number"
            min={0}
            max={2147483647}
            step={1}
            inputMode="numeric"
            defaultValue={match.redScore ?? ""}
            required
            disabled={saving}
          />
        </label>
        <label className="field">
          <span>Blue score</span>
          <input
            name="blueScore"
            type="number"
            min={0}
            max={2147483647}
            step={1}
            inputMode="numeric"
            defaultValue={match.blueScore ?? ""}
            required
            disabled={saving}
          />
        </label>
        <button className="button secondary" disabled={saving}>
          {saving ? "Saving…" : "Save score & complete"}
        </button>
      </form>
      {state.error && (
        <p className="error" role="alert">
          {state.error}
        </p>
      )}
      {state.success && (
        <p className="trend" role="status">
          {state.success}
        </p>
      )}
    </>
  );
}

function ScoreEntry({ eventId, match }: { eventId: string; match: Match }) {
  const hasScore = match.redScore !== null && match.blueScore !== null;
  return (
    <details className="manual-score-editor">
      <summary>{hasScore ? "Edit score" : "Enter score"}</summary>
      <ScoreForm eventId={eventId} match={match} />
    </details>
  );
}

// Score entry right on the row; opens into a full-width panel like Manage.
function InlineScoreEntry({ eventId, match }: { eventId: string; match: Match }) {
  const hasScore = match.redScore !== null && match.blueScore !== null;
  return (
    <details className="mx-manage mx-score-entry">
      <summary aria-label={`${hasScore ? "Edit" : "Enter"} score for ${label(match)}`}>
        {hasScore ? "Edit score" : "Score"}
      </summary>
      <div className="mx-manage-body">
        <ScoreForm eventId={eventId} match={match} />
      </div>
    </details>
  );
}

function LocalMatchRowActions({
  eventId,
  match,
  onEdit,
}: {
  eventId: string;
  match: Match;
  onEdit: () => void;
}) {
  const [state, action, deleting] = useActionState(deleteLocalMatch, initialActionState);
  return (
    <div className="schedule-local-match-actions">
      <ScoreEntry eventId={eventId} match={match} />
      <button type="button" className="button secondary" onClick={onEdit}>
        Edit
      </button>
      <form
        action={action}
        onSubmit={(event) => {
          if (
            !window.confirm(`Delete ${label(match)}? Submitted reports protect a manual match from deletion.`)
          )
            event.preventDefault();
        }}
      >
        <input type="hidden" name="eventId" value={eventId} />
        <input type="hidden" name="matchId" value={match.id} />
        <button className="button danger" disabled={deleting}>
          {deleting ? "Deleting…" : "Delete"}
        </button>
      </form>
      {state.error && (
        <span className="error" role="alert">
          {state.error}
        </span>
      )}
    </div>
  );
}

function ManualTeamRow({ eventId, team }: { eventId: string; team: Team }) {
  const [state, action, pending] = useActionState(removeManualEventTeam, initialActionState);
  return (
    <div className="manual-team-row">
      <span>
        <strong>{teamNumberLabel(team)}</strong> · {team.name}
      </span>
      <form action={action}>
        <input type="hidden" name="eventId" value={eventId} />
        <input type="hidden" name="teamId" value={team.id} />
        <button type="submit" className="button secondary" disabled={pending}>
          Remove
        </button>
      </form>
      {state.error && <span className="error">{state.error}</span>}
    </div>
  );
}

function EventRoster({ eventId, teams, isManual }: { eventId: string; teams: Team[]; isManual: boolean }) {
  const [state, action, pending] = useActionState(addEventTeam, initialActionState);
  return (
    <section className="card event-roster-setup">
      <div className="card-head">
        <div>
          <h2>Event teams</h2>
          <p className="muted">
            {isManual
              ? "Add teams to this locally managed event."
              : "Add a local team alongside the TBA roster. When TBA lists the same number, it becomes the official roster entry automatically."}
          </p>
        </div>
      </div>
      <form action={action} className="manual-team-form">
        <input type="hidden" name="eventId" value={eventId} />
        <label>
          <span>Team #</span>
          <input
            name="teamNumber"
            type="text"
            inputMode="numeric"
            pattern="[0-9]*"
            required
            placeholder="694"
          />
        </label>
        <label>
          <span>Name (optional)</span>
          <input name="name" maxLength={160} placeholder="Stuy Fission" />
        </label>
        <button className="button secondary" disabled={pending}>
          {pending ? "Adding…" : "Add team"}
        </button>
      </form>
      <Message state={state} />
      {isManual && (
        <div className="manual-team-list">
          {teams.length ? (
            teams.map((team) => <ManualTeamRow key={team.id} eventId={eventId} team={team} />)
          ) : (
            <p className="muted">No teams added yet.</p>
          )}
        </div>
      )}
    </section>
  );
}

function nextManualMatchNumber(matches: Match[], matchType: string) {
  return Math.max(0, ...matches.filter((match) => match.type === matchType).map((match) => match.number)) + 1;
}

function ManualMatchSetup({ eventId, teams, matches }: { eventId: string; teams: Team[]; matches: Match[] }) {
  const [editing, setEditing] = useState<Match | null>(null);
  const [state, action, pending] = useActionState(saveManualMatch, initialActionState);
  const [deleteState, deleteAction, deleting] = useActionState(deleteManualMatch, initialActionState);
  const suggestedNumber = nextManualMatchNumber(matches, editing?.type ?? "qualification");

  return (
    <section className="manual-event-section">
      <div className="card-head">
        <div>
          <h3>{editing ? `Edit ${label(editing)}` : "Add a match"}</h3>
          <p className="muted">
            Teams are saved to the event automatically. Enter one to three teams per alliance.
          </p>
        </div>
        {editing && (
          <button type="button" className="button secondary" onClick={() => setEditing(null)}>
            New match
          </button>
        )}
      </div>
      <form
        key={editing?.id ?? "new"}
        action={action}
        onSubmit={captureScheduledAtInstant}
        className="manual-match-form"
      >
        <input type="hidden" name="eventId" value={eventId} />
        <input type="hidden" name="matchId" value={editing?.id ?? ""} />
        <input type="hidden" name="scheduledAtIso" />
        <label>
          <span>Match #</span>
          <input
            name="matchNumber"
            type="text"
            inputMode="numeric"
            pattern="[0-9]*"
            required
            defaultValue={editing?.number ?? suggestedNumber}
          />
        </label>
        <label>
          <span>Round</span>
          <AppSelect
            name="matchType"
            ariaLabel="Match round"
            defaultValue={editing?.type ?? "qualification"}
            onValueChange={(value) => {
              if (!editing) {
                const numberInput = document.querySelector<HTMLInputElement>(
                  ".manual-match-form [name='matchNumber']",
                );
                if (numberInput) numberInput.value = String(nextManualMatchNumber(matches, value));
              }
            }}
            options={[
              { value: "qualification", label: "Qualification" },
              { value: "playoff", label: "Playoff" },
              { value: "practice", label: "Practice" },
            ]}
          />
        </label>
        <label>
          <span>Scheduled time</span>
          <LocalScheduledAtInput value={editing?.scheduledAt ?? null} />
        </label>
        <label>
          <span>Red teams</span>
          <input
            name="redTeams"
            required
            defaultValue={editing ? teamNumbers(editing.red, teams) : ""}
            placeholder="694, 1678, 254"
          />
        </label>
        <label>
          <span>Blue teams</span>
          <input
            name="blueTeams"
            required
            defaultValue={editing ? teamNumbers(editing.blue, teams) : ""}
            placeholder="118, 6328, 971"
          />
        </label>
        <button className="button" disabled={pending}>
          {pending ? "Saving…" : editing ? "Save match" : "Add match"}
        </button>
      </form>
      <Message state={state} />
      {editing && (
        <>
          <CompleteManualMatchButton eventId={eventId} match={editing} />
          <form
            action={deleteAction}
            onSubmit={(event) => {
              if (!window.confirm(`Delete ${label(editing)}?`)) event.preventDefault();
            }}
          >
            <input type="hidden" name="eventId" value={eventId} />
            <input type="hidden" name="matchId" value={editing.id} />
            <button className="button danger" disabled={deleting}>
              {deleting ? "Deleting…" : "Delete match"}
            </button>
            <Message state={deleteState} />
          </form>
        </>
      )}
      <div className="manual-match-list">
        {matches.map((match) => (
          <button
            type="button"
            key={match.id}
            className={editing?.id === match.id ? "active" : ""}
            onClick={() => setEditing(match)}
          >
            <strong>{label(match)}</strong>
            <span>
              {teamNumbers(match.red, teams)} vs {teamNumbers(match.blue, teams)}
            </span>
          </button>
        ))}
      </div>
    </section>
  );
}

function ManualEventSetup({ eventId, teams, matches }: { eventId: string; teams: Team[]; matches: Match[] }) {
  return (
    <>
      <EventRoster eventId={eventId} teams={teams} isManual />
      <section className="card manual-event-setup">
        <div className="card-head">
          <div>
            <h2>Manual event setup</h2>
            <p className="muted">
              This event stays fully local to HAL9000. It will not sync with The Blue Alliance.
            </p>
          </div>
        </div>
        <ManualMatchSetup eventId={eventId} teams={teams} matches={matches} />
      </section>
    </>
  );
}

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
