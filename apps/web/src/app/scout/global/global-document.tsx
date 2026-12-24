"use client";

import { ExternalLink, FileText } from "lucide-react";
import { useActionState, useState } from "react";
import { saveGlobalDocument, type GlobalDocumentActionState } from "./actions";

const initialState: GlobalDocumentActionState = {};

function previewUrl(value: string) {
  try {
    const url = new URL(value);
    url.pathname = url.pathname.replace(/\/(edit|view|preview)\/?$/, "/preview");
    url.search = "";
    url.hash = "";
    return url.toString();
  } catch {
    return value;
  }
}

export function GlobalDocument({
  eventId,
  initialUrl,
  canEdit,
}: {
  eventId: string;
  initialUrl?: string | null;
  canEdit: boolean;
}) {
  const [url, setUrl] = useState(initialUrl ?? "");
  const [state, formAction, pending] = useActionState(saveGlobalDocument, initialState);
  const documentUrl = state.documentUrl ?? initialUrl ?? "";

  return (
    <section className="sc-panel sc-global">
      <div className="sc-panel-head">
        <div>
          <h2>Shared event document</h2>
          <p className="muted">One Google Doc everyone writes in.</p>
        </div>
        {documentUrl && (
          <a className="button" href={documentUrl} target="_blank" rel="noreferrer">
            Open in Google Docs <ExternalLink size={15} aria-hidden="true" />
          </a>
        )}
      </div>
      {canEdit && (
        <form action={formAction} className="sc-inline-form">
          <input type="hidden" name="eventId" value={eventId} />
          <div className="field">
            <label htmlFor="global-document-url">Google Doc link</label>
            <input
              id="global-document-url"
              name="documentUrl"
              type="url"
              value={url}
              onChange={(event) => setUrl(event.target.value)}
              placeholder="https://docs.google.com/document/d/.../edit"
            />
          </div>
          <button className="button secondary" disabled={pending}>
            {pending ? "Saving…" : "Save link"}
          </button>
        </form>
      )}
      {(state.error || state.success) && (
        <p aria-live="polite" className={state.error ? "error" : "trend"}>
          {state.error ?? state.success}
        </p>
      )}
      {documentUrl ? (
        <iframe
          className="sc-doc-frame"
          title="Event global scouting document"
          src={previewUrl(documentUrl)}
        />
      ) : (
        <div className="sc-empty-box">
          <FileText size={22} aria-hidden="true" />
          <b>No document linked yet</b>
          <span className="muted">
            {canEdit ? "Paste a Google Doc link above." : "An admin or strategist can link one."}
          </span>
        </div>
      )}
    </section>
  );
}
