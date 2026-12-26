import { compareMatches, matchLabel } from "../../stats";
import React from "react";
import { Button, Label, List, ListRow, Section, TeamTag } from "../../../components/ui";
import { removeNativeAssignment } from "../../../core/setup";
import { protectAssignment } from "../../../core/setup-model";
import type { AdminToolsState } from "../useAdminTools";

export function AssignmentsPanel({ tools }: { tools: AdminToolsState }) {
  const { viewer, bundle, theme, updatePractice, state, busy, confirm } = tools;
  const assigned = bundle.assignments
    .map((assignment) => ({
      assignment,
      match: bundle.matches.find((m) => m.id === assignment.match_id),
    }))
    .sort((a, b) => (a.match && b.match ? compareMatches(a.match, b.match) : 0));
  return (
    <Section title="Assigned now" theme={theme}>
      {bundle.assignments.length ? null : (
        <Label theme={theme} muted>
          Nobody is assigned yet.
        </Label>
      )}
      <List theme={theme}>
        {assigned.map(({ assignment: a, match }) => (
          <ListRow
            key={a.id}
            theme={theme}
            lead={
              <TeamTag
                theme={theme}
                label={bundle.teams.find((t) => t.id === a.team_id)?.displayNumber ?? "?"}
                alliance={match?.red_teams.includes(a.team_id) ? "red" : match ? "blue" : null}
                style={{ width: 76 }}
              />
            }
            title={match ? matchLabel(match) : "Match"}
            detail={`${state.members.find((m) => m.id === a.scout_user_id)?.name ?? "Scout"}, ${a.status}`}
            tail={
              <Button
                title="Remove"
                secondary
                theme={theme}
                style={{ minHeight: 44 }}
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
      </List>
    </Section>
  );
}
