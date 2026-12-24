"use client";

import { useActionState, useState } from "react";
import {
  addScoutAssignmentRosterMember,
  clearEventAssignments,
  createScoutAssignmentRoster,
  deleteScoutAssignmentRoster,
  generateObjectiveAssignments,
  removeScoutAssignmentRosterMember,
  restoreEventAssignments,
} from "@/lib/admin/assignments";
import { SearchableMemberSelect } from "@/components/searchable-member-select";
import { initials } from "@/components/admin-ui";
import { initial, Message } from "./form-message";

type Scout = { id: string; name: string };

type ScoutRoster = { id: string; name: string; memberIds: string[] };

export function GenerateAssignmentsForm({
  eventId,
  rosters = [],
}: {
  eventId: string;
  rosters?: ScoutRoster[];
}) {
  const [state, action, pending] = useActionState(generateObjectiveAssignments, initial);
  const [rosterId, setRosterId] = useState("");
  return (
    <form action={action} className="assignment-generation">
      <input type="hidden" name="eventId" value={eventId} />
      <span className="adm-control-label">Fill from a roster</span>
      <SearchableMemberSelect
        name="rosterId"
        value={rosterId}
        onValueChange={setRosterId}
        members={rosters.map(({ id, name }) => ({ id, name }))}
        ariaLabel="Scout assignment roster"
        choiceLabel="scout roster choices"
        placeholder={rosters.length ? "Search scout rosters…" : "Create a scout roster first"}
        emptyLabel="Choose a scout roster…"
        disabled={pending || !rosters.length}
      />
      <button className="button" disabled={pending || !rosters.length || !rosterId}>
        {pending ? "Creating…" : "Create scout assignments"}
      </button>
      <Message state={state} />
    </form>
  );
}

export function ClearEventAssignmentsForm({ eventId }: { eventId: string }) {
  const [confirming, setConfirming] = useState(false);
  const [clearState, clearAction, clearing] = useActionState(clearEventAssignments, initial);
  const [undoState, undoAction, undoing] = useActionState(restoreEventAssignments, initial);
  return (
    <div className="assignment-clear">
      <span className="adm-control-label">Start over</span>
      <button type="button" className="button danger" onClick={() => setConfirming(true)} disabled={clearing}>
        Clear assignments
      </button>
      {confirming && (
        <div className="assignment-clear-confirm" role="alert">
          <strong>Clear all unsubmitted assignments?</strong>
          <p>
            Open match and prescout assignments for this event are removed. Done and submitted ones stay. You
            can undo right after.
          </p>
          <div>
            <button
              type="button"
              className="button secondary"
              onClick={() => setConfirming(false)}
              disabled={clearing}
            >
              Cancel
            </button>
            <form action={clearAction}>
              <input type="hidden" name="eventId" value={eventId} />
              <button className="button danger" disabled={clearing}>
                {clearing ? "Clearing…" : "Yes, clear assignments"}
              </button>
            </form>
          </div>
        </div>
      )}
      {clearState.undoSnapshotId && (
        <form action={undoAction} className="assignment-clear-undo">
          <input type="hidden" name="snapshotId" value={clearState.undoSnapshotId} />
          <button className="button secondary" disabled={undoing}>
            {undoing ? "Restoring…" : "Undo clear"}
          </button>
        </form>
      )}
      <Message state={clearState} />
      <Message state={undoState} />
    </div>
  );
}

function RosterMemberRemove({ rosterId, userId, name }: { rosterId: string; userId: string; name: string }) {
  const [state, action, pending] = useActionState(removeScoutAssignmentRosterMember, initial);
  return (
    <form action={action} className="assignment-roster-member">
      <input type="hidden" name="rosterId" value={rosterId} />
      <input type="hidden" name="userId" value={userId} />
      <span className="adm-avatar sm" aria-hidden="true">
        {initials(name)}
      </span>
      <span>{name}</span>
      <button type="submit" className="link" disabled={pending} aria-label={`Remove ${name}`}>
        {pending ? "Removing…" : "Remove"}
      </button>
      <Message state={state} />
    </form>
  );
}

function AssignmentRosterCard({ roster, scouts }: { roster: ScoutRoster; scouts: Scout[] }) {
  const [addState, addAction, adding] = useActionState(addScoutAssignmentRosterMember, initial);
  const [deleteState, deleteAction, deleting] = useActionState(deleteScoutAssignmentRoster, initial);
  const [selectedScoutId, setSelectedScoutId] = useState("");
  const members = scouts.filter((scout) => roster.memberIds.includes(scout.id));
  const available = scouts.filter((scout) => !roster.memberIds.includes(scout.id));
  return (
    <article className="assignment-roster-card">
      <div className="assignment-roster-head">
        <div>
          <h3>{roster.name}</h3>
          <p className="muted">
            {members.length} scout{members.length === 1 ? "" : "s"}
          </p>
        </div>
        <form
          action={deleteAction}
          onSubmit={(event) => {
            if (!window.confirm(`Delete the roster "${roster.name}"? Its scouts stay in the organization.`))
              event.preventDefault();
          }}
        >
          <input type="hidden" name="rosterId" value={roster.id} />
          <button className="link" disabled={deleting}>
            {deleting ? "Deleting…" : "Delete roster"}
          </button>
          <Message state={deleteState} />
        </form>
      </div>
      {members.length ? (
        <div className="assignment-roster-members">
          {members.map((scout) => (
            <RosterMemberRemove key={scout.id} rosterId={roster.id} userId={scout.id} name={scout.name} />
          ))}
        </div>
      ) : (
        <p className="adm-none">No scouts yet. Add some below.</p>
      )}
      <form action={addAction} className="assignment-roster-add">
        <input type="hidden" name="rosterId" value={roster.id} />
        <SearchableMemberSelect
          name="userId"
          value={selectedScoutId}
          onValueChange={setSelectedScoutId}
          members={available}
          ariaLabel={`Add scout to ${roster.name}`}
          placeholder={available.length ? "Search scouts…" : "All available scouts added"}
          emptyLabel="Choose a scout…"
          disabled={adding || !available.length}
        />
        <button className="button secondary" disabled={adding || !available.length || !selectedScoutId}>
          {adding ? "Adding…" : "Add scout"}
        </button>
        <Message state={addState} />
      </form>
    </article>
  );
}

export function ScoutAssignmentRosters({ rosters, scouts }: { rosters: ScoutRoster[]; scouts: Scout[] }) {
  const [state, action, pending] = useActionState(createScoutAssignmentRoster, initial);
  return (
    <section className="card assignment-rosters">
      <div className="card-head adm-head">
        <div>
          <h2>Scout rosters</h2>
          <p className="muted">Groups of scouts to fill assignments from.</p>
        </div>
        <span className="adm-count">
          {rosters.length} roster{rosters.length === 1 ? "" : "s"}
        </span>
      </div>
      <form action={action} className="assignment-roster-create">
        <div className="field">
          <label htmlFor="scout-roster-name">New roster</label>
          <input id="scout-roster-name" name="name" required maxLength={80} placeholder="Friday quals" />
        </div>
        <button className="button secondary" disabled={pending}>
          {pending ? "Creating…" : "Create roster"}
        </button>
        <Message state={state} />
      </form>
      {rosters.length ? (
        <div className="assignment-roster-list">
          {rosters.map((roster) => (
            <AssignmentRosterCard key={roster.id} roster={roster} scouts={scouts} />
          ))}
        </div>
      ) : (
        <p className="adm-none">No rosters yet. Name one above, then add scouts to it.</p>
      )}
    </section>
  );
}
