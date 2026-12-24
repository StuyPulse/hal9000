"use client";
import { useActionState, useState, useSyncExternalStore } from "react";
import { useRouter } from "next/navigation";
import {
  addScoutAssignmentRosterMember,
  clearEventAssignments,
  createScoutAssignmentRoster,
  deleteScoutAssignmentRoster,
  generateObjectiveAssignments,
  removeObjectiveAssignment,
  removePrescoutAssignment,
  removeScoutAssignmentRosterMember,
  restoreEventAssignments,
  setObjectiveAssignment,
  setPrescoutAssignment,
} from "@/lib/admin/assignments";
import { createEvent, deleteEvent, setActiveEvent } from "@/lib/admin/events-matches";
import { importTbaEvent } from "@/lib/admin/tba-import";
import { inviteMember, publishFormDefinition, setMemberRole } from "@/lib/admin/members-forms";
import { type ActionState } from "@/lib/admin/shared";
import { CURRENT_SEASON } from "@wildcard/shared";
import { AppSelect } from "@/components/app-select";
import { SearchableMemberSelect } from "@/components/searchable-member-select";
import { TeamTag } from "@/components/team-tag";
import { initials } from "@/components/admin-ui";
const initial: ActionState = {};
const memberRoleOptions = [
  { value: "scout", label: "Scout" },
  { value: "global_scout", label: "Global Scout" },
  { value: "strategist", label: "Strategist" },
  { value: "master", label: "Master" },
  { value: "developer", label: "Developer" },
  { value: "admin", label: "Admin" },
];
function Message({ state }: { state: ActionState }) {
  return state.error ? (
    <p className="error">{state.error}</p>
  ) : state.success ? (
    <p className="trend">{state.success}</p>
  ) : null;
}
export function EventCreateForm() {
  const [state, action, pending] = useActionState(createEvent, initial);
  return (
    <form id="create-manual-event" action={action} className="card adm-form-card">
      <div className="adm-card-title">
        <h2>Create a manual event</h2>
        <p className="muted">For scrimmages and practice days. No TBA key needed.</p>
      </div>
      <div className="field">
        <label htmlFor="manual-event-name">Event name</label>
        <input id="manual-event-name" name="name" required placeholder="Week 3 scrimmage" />
      </div>
      <div className="adm-field-pair">
        <div className="field">
          <label htmlFor="manual-event-start">Starts</label>
          <input id="manual-event-start" name="startsAt" type="date" required />
        </div>
        <div className="field">
          <label htmlFor="manual-event-end">Ends (optional)</label>
          <input id="manual-event-end" name="endsAt" type="date" />
        </div>
      </div>
      <button className="button secondary" disabled={pending}>
        {pending ? "Creating…" : "Create event"}
      </button>
      <Message state={state} />
    </form>
  );
}
export function FormPublisher() {
  const [state, action, pending] = useActionState(publishFormDefinition, initial);
  return (
    <form action={action} className="adm-form-stack">
      <div className="field">
        <label htmlFor="form-schema-json">Form schema JSON</label>
        <textarea
          id="form-schema-json"
          name="schema"
          className="adm-code"
          spellCheck={false}
          defaultValue={JSON.stringify(CURRENT_SEASON.defaultForm, null, 2)}
        />
      </div>
      <div className="adm-form-actions">
        <button className="button" disabled={pending}>
          {pending ? "Publishing…" : "Publish new version"}
        </button>
        <Message state={state} />
      </div>
    </form>
  );
}
export function InviteMemberForm() {
  const [state, action, pending] = useActionState(inviteMember, initial);
  return (
    <form action={action} className="card adm-form-card">
      <div className="adm-card-title">
        <h2>Invite a teammate</h2>
        <p className="muted">They get an email to join.</p>
      </div>
      <div className="field">
        <label htmlFor="invite-email">Email</label>
        <input id="invite-email" name="email" type="email" required placeholder="scout@example.com" />
      </div>
      <div className="field">
        <label>Role</label>
        <AppSelect
          name="role"
          ariaLabel="Invitation role"
          defaultValue="scout"
          disabled={pending}
          options={memberRoleOptions}
        />
      </div>
      <button className="button" disabled={pending}>
        {pending ? "Sending…" : "Send invitation"}
      </button>
      <Message state={state} />
    </form>
  );
}
// The select tracks the saved role: a failed save snaps it back so the row never shows an unsaved role.
// Errors use .role-save-error because .member-role-editor hides .error/.trend to keep rows compact.
export function MemberRoleEditor({ userId, role }: { userId: string; role: string }) {
  const [savedRole, setSavedRole] = useState(role);
  const [selected, setSelected] = useState(role);
  const [serverRole, setServerRole] = useState(role);
  if (role !== serverRole) {
    setServerRole(role);
    setSavedRole(role);
    setSelected(role);
  }
  const [state, action, pending] = useActionState(async (previous: ActionState, formData: FormData) => {
    const result = await setMemberRole(previous, formData);
    if (result.error) setSelected(String(formData.get("savedRole") ?? role));
    else setSavedRole(String(formData.get("role") ?? role));
    return result;
  }, initial);
  return (
    <form action={action} className="member-role-editor">
      <input type="hidden" name="userId" value={userId} />
      <input type="hidden" name="savedRole" value={savedRole} />
      <AppSelect
        name="role"
        ariaLabel="Member role"
        value={selected}
        onValueChange={setSelected}
        disabled={pending}
        options={memberRoleOptions}
      />
      <button className="button secondary" disabled={pending || selected === savedRole}>
        {pending ? "Saving…" : "Save role"}
      </button>
      {state.error ? (
        <p className="role-save-error" role="alert">
          {state.error}
        </p>
      ) : state.success && selected === savedRole ? (
        <p className="role-save-ok" role="status">
          {state.success}
        </p>
      ) : null}
    </form>
  );
}
export type OrganizationMember = {
  userId: string;
  name: string;
  email: string;
  providers: string;
  role: string;
};
export function OrganizationMemberList({ members }: { members: OrganizationMember[] }) {
  const [query, setQuery] = useState("");
  const normalized = query.trim().toLowerCase();
  const visible = members.filter(
    (member) =>
      !normalized ||
      [member.name, member.email, member.role, member.providers].some((value) =>
        value.toLowerCase().includes(normalized),
      ),
  );
  return (
    <>
      <div className="member-directory-toolbar">
        <label className="adm-search">
          <span className="sr-only">Find a user</span>
          <svg
            aria-hidden="true"
            viewBox="0 0 24 24"
            width="16"
            height="16"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
          >
            <circle cx="11" cy="11" r="6.5" />
            <path d="m16 16 4 4" />
          </svg>
          <input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search name, email or role"
            autoComplete="off"
            aria-label="Find a user"
          />
        </label>
        <span className="adm-count">
          {visible.length} of {members.length}
        </span>
      </div>
      {visible.length ? (
        <div className="adm-member-list">
          {visible.map((member) => (
            <div className="member-directory-row" key={member.userId}>
              <span className="adm-avatar" aria-hidden="true">
                {initials(member.name)}
              </span>
              <div className="adm-member-copy">
                <strong>{member.name}</strong>
                <span>{member.email}</span>
                {member.providers ? (
                  <span className="adm-providers">
                    {member.providers.split(" + ").map((provider) => (
                      <em key={provider}>{provider}</em>
                    ))}
                  </span>
                ) : null}
              </div>
              <MemberRoleEditor userId={member.userId} role={member.role} />
            </div>
          ))}
        </div>
      ) : (
        <p className="adm-none">No one matches “{query.trim()}”. Try a different name or email.</p>
      )}
    </>
  );
}
export function TbaImportForm() {
  const [state, action, pending] = useActionState(importTbaEvent, initial);
  return (
    <form action={action} className="adm-form-stack">
      <div className="field">
        <label htmlFor="tba-event-key">TBA event key</label>
        <input
          id="tba-event-key"
          name="eventKey"
          required
          placeholder="2026nyhv"
          autoCapitalize="none"
          spellCheck={false}
        />
        <p className="adm-hint">
          The end of the event&apos;s TBA address: thebluealliance.com/event/<code>2026nyhv</code>
        </p>
      </div>
      <button className="button" disabled={pending}>
        {pending ? "Importing…" : "Import from TBA"}
      </button>
      <Message state={state} />
    </form>
  );
}
type Scout = { id: string; name: string };
type TeamDisplay = { teamNumber?: string | number; teamName?: string; alliance?: "red" | "blue" };
/** Team chip plus name when known; the plain label otherwise. */
function TeamHeading({ teamLabel, teamNumber, teamName, alliance }: TeamDisplay & { teamLabel: string }) {
  return teamNumber !== undefined ? (
    <div className="adm-team-heading">
      <TeamTag number={teamNumber} alliance={alliance} size="sm" />
      <span>{teamName ?? ""}</span>
    </div>
  ) : (
    <strong>{teamLabel}</strong>
  );
}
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
function AssignedScoutRemove({
  matchId,
  teamId,
  scoutUserId,
  name,
  complete,
}: {
  matchId: string;
  teamId: string;
  scoutUserId: string;
  name: string;
  complete: boolean;
}) {
  const router = useRouter();
  const [state, action, pending] = useActionState(async (previous: ActionState, formData: FormData) => {
    const result = await removeObjectiveAssignment(previous, formData);
    if (result.success) router.refresh();
    return result;
  }, initial);
  return (
    <form action={action} className={`assignment-editor-assignee${complete ? " is-complete" : ""}`}>
      <input type="hidden" name="matchId" value={matchId} />
      <input type="hidden" name="teamId" value={teamId} />
      <input type="hidden" name="scoutUserId" value={scoutUserId} />
      <button
        type="submit"
        disabled={pending}
        aria-label={`${complete ? "Completed by" : "Remove"} ${name}${complete ? "" : " from this assignment"}`}
      >
        {name}
        {complete ? (
          <span className="assignment-editor-complete-mark" aria-label="Completed">
            ✓
          </span>
        ) : (
          <span aria-hidden="true">×</span>
        )}
      </button>
      <Message state={state} />
    </form>
  );
}
function AssignedPrescoutRemove({
  eventId,
  teamId,
  scoutUserId,
  name,
}: {
  eventId: string;
  teamId: string;
  scoutUserId: string;
  name: string;
}) {
  const [state, action, pending] = useActionState(removePrescoutAssignment, initial);
  return (
    <form action={action} className="assignment-editor-assignee">
      <input type="hidden" name="eventId" value={eventId} />
      <input type="hidden" name="teamId" value={teamId} />
      <input type="hidden" name="scoutUserId" value={scoutUserId} />
      <button type="submit" disabled={pending} aria-label={`Remove ${name} from this prescout assignment`}>
        {name}
        <span aria-hidden="true">×</span>
      </button>
      <Message state={state} />
    </form>
  );
}
// Clearing every scout on a team is destructive, so an empty selection needs a second tap to confirm.
function ClearConfirmControls({
  armed,
  pending,
  onCancel,
}: {
  armed: boolean;
  pending: boolean;
  onCancel: () => void;
}) {
  return armed ? (
    <>
      <input type="hidden" name="confirmClear" value="yes" />
      <button type="button" className="button secondary" onClick={onCancel} disabled={pending}>
        Cancel
      </button>
    </>
  ) : null;
}
export function AssignmentEditor({
  matchId,
  teamId,
  teamLabel,
  assignments = [],
  unassignedSubmitters = [],
  scouts,
  teamNumber,
  teamName,
  alliance,
}: {
  matchId: string;
  teamId: string;
  teamLabel: string;
  assignments?: { scoutUserId: string; status: string }[];
  unassignedSubmitters?: string[];
  scouts: { id: string; name: string }[];
} & TeamDisplay) {
  const [confirmingClear, setConfirmingClear] = useState(false);
  const [state, action, pending] = useActionState(async (previous: ActionState, formData: FormData) => {
    const result = await setObjectiveAssignment(previous, formData);
    setConfirmingClear(false);
    return result;
  }, initial);
  const [selectedScoutId, setSelectedScoutId] = useState("");
  const armedClear = confirmingClear && !selectedScoutId;
  const assignmentByScoutId = new Map(assignments.map((assignment) => [assignment.scoutUserId, assignment]));
  const scoutUserIds = assignments.map((assignment) => assignment.scoutUserId);
  const assigned = scouts.filter((s) => scoutUserIds.includes(s.id));
  const completeCount = assignments.filter((assignment) => assignment.status === "complete").length;
  const isComplete = assignments.length > 0 && completeCount === assignments.length;
  const available = scouts.filter((s) => !scoutUserIds.includes(s.id));
  return (
    <div className={`assignment-editor${isComplete ? " assignment-editor-complete" : ""}`}>
      <div className="assignment-editor-team">
        <TeamHeading teamLabel={teamLabel} teamNumber={teamNumber} teamName={teamName} alliance={alliance} />
        {assigned.length > 0 && (
          <div className="assignment-editor-assignees" aria-label="Assigned scouts">
            {assigned.map((s) => (
              <AssignedScoutRemove
                key={s.id}
                matchId={matchId}
                teamId={teamId}
                scoutUserId={s.id}
                name={s.name}
                complete={assignmentByScoutId.get(s.id)?.status === "complete"}
              />
            ))}
          </div>
        )}
        {unassignedSubmitters.length > 0 && (
          <span className="adm-unassigned">Also sent in by {unassignedSubmitters.join(", ")}</span>
        )}
      </div>
      {assignments.length > 0 ? (
        <span className={`tag ${isComplete ? "complete" : "pending"}`}>
          {isComplete ? "Done" : `${completeCount}/${assignments.length} done`}
        </span>
      ) : (
        <span className="tag adm-open-tag">Open</span>
      )}
      <form action={action} className="assignment-editor-controls">
        <input type="hidden" name="matchId" value={matchId} />
        <input type="hidden" name="teamId" value={teamId} />
        <SearchableMemberSelect
          name="scoutUserId"
          ariaLabel={`Assign scout to ${teamLabel}`}
          value={selectedScoutId}
          onValueChange={(value) => {
            setSelectedScoutId(value);
            setConfirmingClear(false);
          }}
          members={available}
          disabled={pending || isComplete}
          placeholder={isComplete ? "Assignment complete" : "Search scouts…"}
        />
        <button
          className={`button ${armedClear ? "danger" : "secondary"}`}
          disabled={pending || isComplete}
          onClick={(event) => {
            if (!selectedScoutId && !confirmingClear) {
              event.preventDefault();
              setConfirmingClear(true);
            }
          }}
        >
          {pending
            ? "Saving…"
            : isComplete
              ? "Complete"
              : selectedScoutId
                ? "Add scout"
                : armedClear
                  ? "Confirm clear"
                  : "Clear"}
        </button>
        <ClearConfirmControls
          armed={armedClear}
          pending={pending}
          onCancel={() => setConfirmingClear(false)}
        />
      </form>
      {armedClear && (
        <p className="muted">Remove every scout assigned to {teamLabel}? Tap Confirm clear to continue.</p>
      )}
      <Message state={state} />
    </div>
  );
}
export function PrescoutAssignmentEditor({
  eventId,
  teamId,
  teamLabel,
  scoutUserIds = [],
  scouts,
  teamNumber,
  teamName,
}: {
  eventId: string;
  teamId: string;
  teamLabel: string;
  scoutUserIds?: string[];
  scouts: { id: string; name: string }[];
} & TeamDisplay) {
  const [confirmingClear, setConfirmingClear] = useState(false);
  const [state, action, pending] = useActionState(async (previous: ActionState, formData: FormData) => {
    const result = await setPrescoutAssignment(previous, formData);
    setConfirmingClear(false);
    return result;
  }, initial);
  const [selectedScoutId, setSelectedScoutId] = useState("");
  const armedClear = confirmingClear && !selectedScoutId;
  const assigned = scouts.filter((s) => scoutUserIds.includes(s.id));
  const available = scouts.filter((s) => !scoutUserIds.includes(s.id));
  return (
    <div className="assignment-editor is-prescout">
      <div className="assignment-editor-team">
        <TeamHeading teamLabel={teamLabel} teamNumber={teamNumber} teamName={teamName} />
        {assigned.length > 0 && (
          <div className="assignment-editor-assignees" aria-label="Assigned scouts">
            {assigned.map((s) => (
              <AssignedPrescoutRemove
                key={s.id}
                eventId={eventId}
                teamId={teamId}
                scoutUserId={s.id}
                name={s.name}
              />
            ))}
          </div>
        )}
      </div>
      <form action={action} className="assignment-editor-controls">
        <input type="hidden" name="eventId" value={eventId} />
        <input type="hidden" name="teamId" value={teamId} />
        <SearchableMemberSelect
          name="scoutUserId"
          ariaLabel={`Assign prescout scout to ${teamLabel}`}
          value={selectedScoutId}
          onValueChange={(value) => {
            setSelectedScoutId(value);
            setConfirmingClear(false);
          }}
          members={available}
          disabled={pending}
          placeholder="Search scouts…"
          emptyLabel="Clear all assignments"
        />
        <button
          className={`button ${armedClear ? "danger" : "secondary"}`}
          disabled={pending}
          onClick={(event) => {
            if (!selectedScoutId && !confirmingClear) {
              event.preventDefault();
              setConfirmingClear(true);
            }
          }}
        >
          {pending ? "Saving…" : selectedScoutId ? "Add scout" : armedClear ? "Confirm clear" : "Clear"}
        </button>
        <ClearConfirmControls
          armed={armedClear}
          pending={pending}
          onCancel={() => setConfirmingClear(false)}
        />
      </form>
      {armedClear && (
        <p className="muted">
          Remove every prescout scout from {teamLabel}? Scouts who already submitted stay assigned.
        </p>
      )}
      <Message state={state} />
    </div>
  );
}
export function SetActiveEventForm({ eventId, active }: { eventId: string; active: boolean }) {
  const [state, action, pending] = useActionState(setActiveEvent, initial);
  return (
    <form action={action}>
      <input type="hidden" name="eventId" value={eventId} />
      <button className="button secondary" disabled={pending || active}>
        {active ? "Active" : pending ? "Activating…" : "Set active"}
      </button>
      <Message state={state} />
    </form>
  );
}
export function DeleteEventForm({ eventId, eventName }: { eventId: string; eventName: string }) {
  const [state, action, pending] = useActionState(deleteEvent, initial);
  return (
    <form
      action={action}
      onSubmit={(event) => {
        if (
          !window.confirm(
            `Delete ${eventName}? Its schedule and assignments will also be removed. Events with submissions are protected.`,
          )
        )
          event.preventDefault();
      }}
    >
      <input type="hidden" name="eventId" value={eventId} />
      <input type="hidden" name="eventName" value={eventName} />
      <button className="button danger" disabled={pending}>
        {pending ? "Deleting…" : "Delete"}
      </button>
      <Message state={state} />
    </form>
  );
}

const subscribeNever = () => () => {};
/** Month and day of an event start, in the viewer's time zone. */
export function EventDateTile({ value }: { value?: string | null }) {
  const isClient = useSyncExternalStore(
    subscribeNever,
    () => true,
    () => false,
  );
  const date = value && isClient ? new Date(value) : null;
  return (
    <span className="adm-date-tile" aria-hidden="true">
      <small>
        {date ? new Intl.DateTimeFormat(undefined, { month: "short" }).format(date) : value ? "…" : "TBD"}
      </small>
      <b>{date ? date.getDate() : value ? "" : "–"}</b>
    </span>
  );
}
