import React from "react";
import * as Crypto from "expo-crypto";
import { Button, Dropdown, Input, Label, Section } from "../../../components/ui";
import { serverSetupAction, setNativeRole } from "../../../core/setup";
import { assertAssignableRole, inviteInput } from "../../../core/setup-model";
import type { AdminToolsState } from "../useAdminTools";

export function UsersPanel({ tools }: { tools: AdminToolsState }) {
  const {
    viewer,
    theme,
    state,
    busy,
    email,
    setEmail,
    role,
    setRole,
    inviteRole,
    setInviteRole,
    memberId,
    setMemberId,
    persist,
    confirm,
    roles,
  } = tools;
  const selectedMember = state.members.find((m) => m.id === memberId);
  return (
    <>
      <Section title="Members and roles" theme={theme}>
        <Dropdown
          theme={theme}
          label="Member"
          options={[
            ["", "Choose a member"],
            ...[...state.members]
              .sort((a, b) => a.name.localeCompare(b.name))
              .map((m) => [m.id, `${m.name}, ${m.role}`] as const),
          ]}
          value={memberId}
          onChange={(id) => {
            setMemberId(id);
            setRole(state.members.find((m) => m.id === id)?.role ?? "scout");
          }}
        />
        {selectedMember?.email ? (
          <Label theme={theme} muted>
            {selectedMember.email}
          </Label>
        ) : null}
        <Dropdown
          theme={theme}
          label="Role"
          options={roles.map((r) => [r, r[0].toUpperCase() + r.slice(1)] as const)}
          value={role}
          onChange={setRole}
        />
        <Button
          title="Change role"
          theme={theme}
          disabled={busy || !memberId || !roles.includes(role)}
          onPress={() =>
            confirm(
              "Change this role?",
              `Set ${state.members.find((m) => m.id === memberId)?.name} to ${role}. The final admin cannot be demoted.`,
              async () => {
                assertAssignableRole(viewer.role, role);
                if (viewer.demo) {
                  if (
                    state.members.find((m) => m.id === memberId)?.role === "admin" &&
                    role !== "admin" &&
                    state.members.filter((m) => m.role === "admin").length === 1
                  )
                    throw Error("The final admin cannot be demoted.");
                  await persist({
                    ...state,
                    members: state.members.map((m) => (m.id === memberId ? { ...m, role } : m)),
                  });
                } else await setNativeRole(viewer, { userId: memberId, role });
              },
              "Role updated.",
            )
          }
        />
      </Section>
      <Section title="Invite someone" theme={theme}>
        <Dropdown
          theme={theme}
          label="Role for the invite"
          options={roles.map((r) => [r, r[0].toUpperCase() + r.slice(1)] as const)}
          value={inviteRole}
          onChange={setInviteRole}
        />
        <Input
          label="Invitation email"
          theme={theme}
          keyboardType="email-address"
          autoCapitalize="none"
          value={email}
          onChangeText={setEmail}
        />
        <Label theme={theme} muted>
          The address must already have email access. Sending the invitation emails them.
        </Label>
        <Button
          title={viewer.demo ? "Simulate invitation locally" : "Send invitation"}
          theme={theme}
          disabled={busy || !email.trim()}
          onPress={() =>
            confirm(
              "Send invitation?",
              `Invite ${email} as ${inviteRole}.`,
              async () => {
                const input = inviteInput.parse({ email, role: inviteRole });
                assertAssignableRole(viewer.role, input.role);
                if (viewer.demo)
                  await persist({
                    ...state,
                    members: [
                      ...state.members,
                      {
                        id: Crypto.randomUUID(),
                        name: "Invited practice member",
                        email: input.email,
                        role: input.role,
                      },
                    ],
                  });
                else {
                  const result = await serverSetupAction<{
                    invitationSent: boolean;
                    roleAssigned: boolean;
                    warning?: string;
                  }>(viewer, "/api/mobile/admin/members", input);
                  if (!result.invitationSent || !result.roleAssigned)
                    throw Error(result.warning ?? "Invitation or role assignment was not completed.");
                }
              },
              viewer.demo ? "Practice invitation recorded. No email was sent." : "Invitation sent.",
            )
          }
        />
      </Section>
    </>
  );
}
