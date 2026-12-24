import React from "react";
import { Button, Input, Label, Section } from "../../../components/ui";
import { serverSetupAction } from "../../../core/setup";
import type { AdminToolsState } from "../useAdminTools";

export function TbaImportPanel({ tools }: { tools: AdminToolsState }) {
  const { viewer, theme, busy, tbaKey, setTbaKey, confirm } = tools;
  return (
    <Section title="Import official event data" theme={theme}>
      <Label theme={theme} muted>
        The server keeps the TBA key private. Import downloads teams and the match schedule; it does not
        activate the event.
      </Label>
      <Input
        label="TBA event key"
        theme={theme}
        value={tbaKey}
        autoCapitalize="none"
        placeholder="2026cc"
        onChangeText={setTbaKey}
      />
      <Button
        title="Import event from TBA"
        theme={theme}
        disabled={busy || viewer.demo}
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
    </Section>
  );
}
