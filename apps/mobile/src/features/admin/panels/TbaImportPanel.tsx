import React from "react";
import { Button, Input, Label } from "../../../components/ui";
import { serverSetupAction } from "../../../core/setup";
import type { AdminToolsState } from "../useAdminTools";

export function TbaImportPanel({ tools }: { tools: AdminToolsState }) {
  const { viewer, theme, busy, tbaKey, setTbaKey, confirm } = tools;
  return (
    <>
      <Label theme={theme} muted>
        Gets the teams and match schedule. It doesn't make the event active.
      </Label>
      <Input
        label="Event key"
        theme={theme}
        value={tbaKey}
        autoCapitalize="none"
        autoCorrect={false}
        placeholder="2027nyny"
        onChangeText={setTbaKey}
      />
      <Button
        title="Import event"
        theme={theme}
        disabled={busy || viewer.demo || !tbaKey.trim()}
        onPress={() =>
          confirm(
            "Import this TBA event?",
            tbaKey,
            async () => {
              if (!/^\d{4}[a-z0-9]+$/i.test(tbaKey.trim()))
                throw Error("Enter a TBA event key, for example 2026cc.");
              await serverSetupAction(viewer, "/api/mobile/admin/tba-import", {
                eventKey: tbaKey.trim(),
              });
            },
            "Official event imported. Choose it in Settings.",
          )
        }
      />
      {viewer.demo && <Label theme={theme}>Official TBA imports are not simulated in local practice.</Label>}
    </>
  );
}
