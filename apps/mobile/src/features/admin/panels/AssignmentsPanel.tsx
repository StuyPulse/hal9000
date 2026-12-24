import React from "react";
import { Button, Row, Section } from "../../../components/ui";
import { removeNativeAssignment } from "../../../core/setup";
import { protectAssignment } from "../../../core/setup-model";
import type { AdminToolsState } from "../useAdminTools";

export function AssignmentsPanel({ tools }: { tools: AdminToolsState }) {
  const { viewer, bundle, theme, updatePractice, state, busy, confirm } = tools;
  return (
    <Section title="Manage existing assignments" theme={theme}>
      {bundle.assignments.map((a) => (
        <Row
          key={a.id}
          theme={theme}
          title={`${bundle.teams.find((t) => t.id === a.team_id)?.displayNumber ?? "Team"} · match ${bundle.matches.find((m) => m.id === a.match_id)?.match_number ?? "—"}`}
          subtitle={`${state.members.find((m) => m.id === a.scout_user_id)?.name ?? "Scout"} · ${a.status}`}
          tail={
            <Button
              title="Remove"
              secondary
              theme={theme}
              disabled={busy || a.status === "complete"}
              onPress={() =>
                confirm(
                  "Remove this assignment?",
                  "Submitted assignments are protected.",
                  async () => {
                    protectAssignment(bundle, a.id);
                    if (viewer.demo)
                      await updatePractice({
                        ...bundle,
                        assignments: bundle.assignments.filter((v) => v.id !== a.id),
                      });
                    else await removeNativeAssignment(viewer, bundle, a.id);
                  },
                  "Assignment removed.",
                )
              }
            />
          }
        />
      ))}
    </Section>
  );
}
