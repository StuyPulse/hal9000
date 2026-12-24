"use client";

import { useActionState, useSyncExternalStore } from "react";
import { createEvent, deleteEvent, setActiveEvent } from "@/lib/admin/events-matches";
import { importTbaEvent } from "@/lib/admin/tba-import";
import { initial, Message } from "./form-message";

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
