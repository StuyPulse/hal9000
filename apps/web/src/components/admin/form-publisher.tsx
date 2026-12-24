"use client";

import { useActionState } from "react";
import { publishFormDefinition } from "@/lib/admin/members-forms";
import { CURRENT_SEASON } from "@wildcard/shared";
import { initial, Message } from "./form-message";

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
