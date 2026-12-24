"use client";

import { useActionState, useState } from "react";
import { inviteMember, setMemberRole } from "@/lib/admin/members-forms";
import type { ActionState } from "@/lib/admin/shared";
import { AppSelect } from "@/components/app-select";
import { initials } from "@/components/admin-ui";
import { initial, Message } from "./form-message";

const memberRoleOptions = [
  { value: "scout", label: "Scout" },
  { value: "global_scout", label: "Global Scout" },
  { value: "strategist", label: "Strategist" },
  { value: "master", label: "Master" },
  { value: "developer", label: "Developer" },
  { value: "admin", label: "Admin" },
];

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
