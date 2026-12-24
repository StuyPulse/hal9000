"use client";

import { useActionState } from "react";
import { completeManualMatch, deleteLocalMatch, saveManualMatchResult } from "@/lib/admin/events-matches";
import { type Match, initialActionState, isPlayedMatch, Message, label } from "./match-shared";

export function CompleteManualMatchButton({ eventId, match }: { eventId: string; match: Match }) {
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
export function InlineCompleteButton({ eventId, match }: { eventId: string; match: Match }) {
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
export function InlineScoreEntry({ eventId, match }: { eventId: string; match: Match }) {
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

export function LocalMatchRowActions({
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
