import { teamOptions } from "../../common";
import React from "react";
import { Button, Dropdown, Label, List, ListRow, TeamTag } from "../../../components/ui";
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
    <>
      <Dropdown
        theme={theme}
        label="Team"
        options={[["", "Choose a team"], ...teamOptions(bundle.teams)]}
        value={teamId}
        onChange={setTeamId}
      />
      <Dropdown
        theme={theme}
        label="Scout"
        options={[["", "Choose a scout"], ...eligible.map((m) => [m.id, m.name] as const)]}
        value={scoutId}
        onChange={setScoutId}
      />
      <Button
        title="Assign team"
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
          }, "Pre-scout assignment saved.")
        }
      />
      {bundle.prescoutAssignments?.length ? null : (
        <Label theme={theme} muted>
          No teams assigned yet.
        </Label>
      )}
      <List theme={theme}>
        {(bundle.prescoutAssignments ?? []).map((a) => (
          <ListRow
            key={`${a.team_id}:${a.scout_user_id}`}
            theme={theme}
            title={state.members.find((m) => m.id === a.scout_user_id)?.name ?? "Scout"}
            lead={
              <TeamTag
                label={bundle.teams.find((t) => t.id === a.team_id)?.displayNumber ?? "?"}
                theme={theme}
                style={{ width: 80 }}
              />
            }
            tail={
              <Button
                secondary
                title="Remove"
                style={{ minHeight: 44, paddingVertical: 8, borderRadius: 22 }}
                theme={theme}
                disabled={busy}
                onPress={() =>
                  confirm(
                    "Remove pre-scout assignment?",
                    "Submitted pre-scout reports remain protected.",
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
                          throw Error("Submitted pre-scout assignments stay assigned.");
                        await updatePractice({
                          ...bundle,
                          prescoutAssignments: (bundle.prescoutAssignments ?? []).filter((v) => v !== a),
                        });
                      } else await setPrescoutNative(viewer, bundle, a.team_id, a.scout_user_id, true);
                    },
                    "Pre-scout assignment removed.",
                  )
                }
              />
            }
          />
        ))}
      </List>
    </>
  );
}
