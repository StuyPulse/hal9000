import React from "react";
import { View } from "react-native";
import * as Crypto from "expo-crypto";
import { Button, Choice, Input, Label, Row, Section } from "../../../components/ui";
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
  return (
    <Section title="Members and roles" theme={theme}>
      {state.members.map((m) => (
        <Row
          key={m.id}
          theme={theme}
          title={`${m.name}${m.id === memberId ? " · selected" : ""}`}
          subtitle={`${m.email ?? "Email requires the server endpoint"} · ${m.role}`}
          onPress={() => {
            setMemberId(m.id);
            setRole(m.role);
          }}
        />
      ))}
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
        {roles.map((r) => (
          <Choice key={r} theme={theme} label={r} selected={role === r} onPress={() => setRole(r)} />
        ))}
      </View>
      <Button
        title="Change selected member’s role"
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
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
        {roles.map((r) => (
          <Choice
            key={r}
            theme={theme}
            label={r}
            selected={inviteRole === r}
            onPress={() => setInviteRole(r)}
          />
        ))}
      </View>
      <Input
        label="Invitation email"
        theme={theme}
        keyboardType="email-address"
        autoCapitalize="none"
        value={email}
        onChangeText={setEmail}
      />
      <Label theme={theme} muted>
        Invite role: {inviteRole}. The address must already be authorized. An invitation sends an email.
      </Label>
      <Button
        title={viewer.demo ? "Simulate invitation locally" : "Send invitation"}
        theme={theme}
        disabled={busy}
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
  );
}
