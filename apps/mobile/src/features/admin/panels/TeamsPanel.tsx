import React from "react";
import { View } from "react-native";
import { Button, Choice, Input, Label, Section } from "../../../components/ui";
import { updateTeamAlias, removeEventTeam } from "../../../core/setup";
import { aliasInput } from "../../../core/setup-model";
import type { AdminToolsState } from "../useAdminTools";

export function TeamsPanel({ tools }: { tools: AdminToolsState }) {
  const {
    viewer,
    bundle,
    theme,
    updatePractice,
    busy,
    teamId,
    setTeamId,
    alias,
    setAlias,
    run,
    confirm,
    selectedTeam,
    protectLocalTeam,
  } = tools;
  return (
    <>
      <Section title="Event display aliases" theme={theme}>
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
          {bundle.teams.map((t) => (
            <Choice
              key={t.id}
              theme={theme}
              label={t.displayNumber}
              selected={teamId === t.id}
              onPress={() => {
                setTeamId(t.id);
                setAlias(t.displayNumber);
              }}
            />
          ))}
        </View>
        <Input
          label="Display number or alias"
          theme={theme}
          value={alias}
          autoCapitalize="characters"
          onChangeText={setAlias}
        />
        <Button
          title="Save event alias"
          theme={theme}
          disabled={busy || !selectedTeam}
          onPress={() =>
            void run(async () => {
              const value = aliasInput.parse(alias);
              if (
                bundle.teams.some(
                  (t) => t.id !== teamId && t.displayNumber.toLowerCase() === value.toLowerCase(),
                )
              )
                throw Error("Another event team uses that alias.");
              if (viewer.demo)
                await updatePractice({
                  ...bundle,
                  teams: bundle.teams.map((t) => (t.id === teamId ? { ...t, displayNumber: value } : t)),
                });
              else await updateTeamAlias(viewer, bundle, teamId, value);
            }, "Event alias saved.")
          }
        />
      </Section>
      {selectedTeam && bundle.event.is_manual && (
        <Section title="Remove manual event team" theme={theme}>
          <Label theme={theme} muted>
            Teams with matches, scouting reports or photos are protected. This removes event membership, not
            the organization’s team identity.
          </Label>
          <Button
            secondary
            title={`Remove ${selectedTeam.displayNumber} from this event`}
            theme={theme}
            disabled={busy}
            onPress={() =>
              confirm(
                "Remove this event team?",
                selectedTeam.name,
                async () => {
                  protectLocalTeam();
                  if (viewer.demo) {
                    if (
                      bundle.matches.some((m) => [...m.red_teams, ...m.blue_teams].includes(teamId)) ||
                      bundle.entries.some((e) => e.team_id === teamId) ||
                      bundle.photos.some((p) => p.team_id === teamId)
                    )
                      throw Error("This team has matches or scouting data and cannot be removed.");
                    await updatePractice({ ...bundle, teams: bundle.teams.filter((t) => t.id !== teamId) });
                  } else await removeEventTeam(viewer, bundle, teamId);
                  setTeamId("");
                },
                "Team removed from this event.",
              )
            }
          />
        </Section>
      )}
    </>
  );
}
