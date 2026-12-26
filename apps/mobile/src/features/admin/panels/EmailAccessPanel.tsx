import React from "react";
import { Button, Input, Label, List, ListRow } from "../../../components/ui";
import { serverSetupAction } from "../../../core/setup";
import { inviteInput } from "../../../core/setup-model";
import type { AdminToolsState } from "../useAdminTools";

export function EmailAccessPanel({ tools }: { tools: AdminToolsState }) {
  const { viewer, theme, state, busy, email, setEmail, persist, run } = tools;
  return (
    <>
      {!state.canManageEmailAccess ? (
        <Label theme={theme}>Only email-access managers can change this list.</Label>
      ) : (
        <>
          <Input
            label="Authorize email address"
            theme={theme}
            keyboardType="email-address"
            autoCapitalize="none"
            value={email}
            onChangeText={setEmail}
          />
          <Button
            title="Authorize email"
            theme={theme}
            disabled={busy}
            onPress={() =>
              void run(async () => {
                const input = inviteInput.parse({ email, role: "scout" });
                if (viewer.demo)
                  await persist({ ...state, emails: [...new Set([...state.emails, input.email])] });
                else
                  await serverSetupAction(viewer, "/api/mobile/admin/email-access", {
                    email: input.email,
                  });
              }, "Email has access. No invitation sent.")
            }
          />
          <List theme={theme}>
            {state.emails.map((e) => (
              <ListRow key={e} title={e} theme={theme} />
            ))}
          </List>
        </>
      )}
    </>
  );
}
