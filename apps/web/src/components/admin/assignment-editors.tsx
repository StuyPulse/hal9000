"use client";

import { useActionState, useState } from "react";
import { useRouter } from "next/navigation";
import {
  removeObjectiveAssignment,
  removePrescoutAssignment,
  setObjectiveAssignment,
  setPrescoutAssignment,
} from "@/lib/admin/assignments";
import type { ActionState } from "@/lib/admin/shared";
import { SearchableMemberSelect } from "@/components/searchable-member-select";
import { TeamTag } from "@/components/team-tag";
import { initial, Message } from "./form-message";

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
