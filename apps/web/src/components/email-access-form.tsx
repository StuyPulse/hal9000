"use client";

import { useActionState } from "react";
import { addAuthorizedEmail } from "@/app/admin/email-access/actions";
import type { ActionState } from "@/lib/admin/shared";

export function EmailAccessForm() {
  const [state, action, pending] = useActionState(addAuthorizedEmail, {} as ActionState);
  return (
    <form action={action} className="card adm-form-card">
      <div className="adm-card-title">
        <h2>Allow an outside email</h2>
        <p className="muted">
          Lets that exact address sign in. New accounts start as Scouts. No invitation is sent.
        </p>
      </div>
      <div className="field">
        <label htmlFor="authorized-email">Email address</label>
        <input
          id="authorized-email"
          name="email"
          type="email"
          autoComplete="email"
          maxLength={254}
          placeholder="teammate@example.com"
          required
          disabled={pending}
        />
      </div>
      <button className="button" disabled={pending}>
        {pending ? "Adding…" : "Add email"}
      </button>
      {state.error && (
        <p role="alert" className="error">
          {state.error}
        </p>
      )}
      {state.success && (
        <p role="status" className="trend">
          {state.success}
        </p>
      )}
    </form>
  );
}
