import React from "react";
import { View } from "react-native";
import { Button, Choice, Row, Section } from "../../../components/ui";
import { setPrescoutNative } from "../../../core/setup";
import type { AdminToolsState } from "../useAdminTools";

export function PrescoutPanel({ tools }: { tools: AdminToolsState }) {
  const {
    viewer,
    bundle,
    theme,
    updatePractice,
    state,
    busy,
    teamId,
    setTeamId,
    scoutId,
    setScoutId,
    run,
    confirm,
    eligible,
  } = tools;
  return (
    <Section title="Prescout assignments" theme={theme}>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
        {bundle.teams.map((t) => (
          <Choice
            key={t.id}
            label={t.displayNumber}
            theme={theme}
            selected={t.id === teamId}
            onPress={() => setTeamId(t.id)}
          />
        ))}
      </View>
      {eligible.map((m) => (
        <Row
          key={m.id}
          theme={theme}
          title={`${m.name}${m.id === scoutId ? " · selected" : ""}`}
          onPress={() => setScoutId(m.id)}
        />
      ))}
      <Button
        title="Assign prescout team"
        theme={theme}
        disabled={busy || !teamId || !scoutId}
        onPress={() =>
          void run(async () => {
            if (viewer.demo) {
              if (
                (bundle.prescoutAssignments ?? []).some(
                  (a) => a.team_id === teamId && a.scout_user_id === scoutId,
                )
              )
                return;
              await updatePractice({
                ...bundle,
                prescoutAssignments: [
                  ...(bundle.prescoutAssignments ?? []),
                  { event_id: bundle.event.id, team_id: teamId, scout_user_id: scoutId },
                ],
              });
            } else await setPrescoutNative(viewer, bundle, teamId, scoutId);
          }, "Prescout assignment saved.")
        }
      />
      {(bundle.prescoutAssignments ?? []).map((a) => (
        <Row
          key={`${a.team_id}:${a.scout_user_id}`}
          theme={theme}
          title={bundle.teams.find((t) => t.id === a.team_id)?.displayNumber ?? "Team"}
          subtitle={state.members.find((m) => m.id === a.scout_user_id)?.name ?? "Scout"}
          tail={
            <Button
              secondary
              title="Remove"
              theme={theme}
              disabled={busy}
              onPress={() =>
                confirm(
                  "Remove prescout assignment?",
                  "Submitted prescout reports remain protected.",
                  async () => {
                    if (viewer.demo) {
                      if (
                        bundle.entries.some(
                          (e) =>
                            e.team_id === a.team_id &&
                            e.scout_user_id === a.scout_user_id &&
                            e.entry_type === "pre_scout" &&
                            e.status === "submitted",
                        )
                      )
                        throw Error("Submitted prescout assignments stay assigned.");
                      await updatePractice({
                        ...bundle,
                        prescoutAssignments: (bundle.prescoutAssignments ?? []).filter((v) => v !== a),
                      });
                    } else await setPrescoutNative(viewer, bundle, a.team_id, a.scout_user_id, true);
                  },
                  "Prescout assignment removed.",
                )
              }
            />
          }
        />
      ))}
    </Section>
  );
}
