"use client";

import { teamNumberLabel } from "@/lib/tba-team-identity";
import { useActionState, useEffect, useRef, useState } from "react";
import {
  addEventTeam,
  createLocalMatch,
  deleteLocalMatch,
  deleteManualMatch,
  removeManualEventTeam,
  saveManualMatch,
  updateLocalMatch,
} from "@/lib/admin/events-matches";
import { AppSelect } from "@/components/app-select";
import {
  type Team,
  type Match,
  initialActionState,
  nextManualMatchNumber,
  label,
  teamNumbers,
  Message,
  captureScheduledAtInstant,
  LocalScheduledAtInput,
} from "./match-shared";
import { CompleteManualMatchButton } from "./match-scores";

export function LocalMatchSetup({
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

export function EventRoster({
  eventId,
  teams,
  isManual,
}: {
  eventId: string;
  teams: Team[];
  isManual: boolean;
}) {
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

export function ManualEventSetup({
  eventId,
  teams,
  matches,
}: {
  eventId: string;
  teams: Team[];
  matches: Match[];
}) {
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
