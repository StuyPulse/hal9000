import React from "react";
import { Text } from "../../components/AppText";
import { Label } from "../../components/ui";
import { FormsPanel } from "./panels/FormsPanel";
import { TeamsPanel } from "./panels/TeamsPanel";
import { EventsPanel } from "./panels/EventsPanel";
import { MatchesPanel } from "./panels/MatchesPanel";
import { AssignmentsPanel } from "./panels/AssignmentsPanel";
import { RostersPanel } from "./panels/RostersPanel";
import { PrescoutPanel } from "./panels/PrescoutPanel";
import { UsersPanel } from "./panels/UsersPanel";
import { EmailAccessPanel } from "./panels/EmailAccessPanel";
import { TbaImportPanel } from "./panels/TbaImportPanel";
import { useAdminTools } from "./useAdminTools";

/** Event setup on the phone: one panel per task from the admin screen. */
export function AdminTools({ task }: { task: string }) {
  const tools = useAdminTools(task);
  if (!tools) return null;
  const { theme, message, loading } = tools;
  return (
    <>
      {loading && (
        <Label theme={theme} muted>
          Loading organization tools…
        </Label>
      )}
      {!!message && (
        <Text accessibilityRole="alert" selectable style={{ color: theme.text, lineHeight: 22 }}>
          {message}
        </Text>
      )}
      {task === "Questions" && <FormsPanel tools={tools} />}
      {task === "Teams" && <TeamsPanel tools={tools} />}
      {task === "Events" && <EventsPanel tools={tools} />}
      {task === "Matches" && <MatchesPanel tools={tools} />}
      {task === "Assignments" && <AssignmentsPanel tools={tools} />}
      {task === "Rosters" && <RostersPanel tools={tools} />}
      {task === "Prescout" && <PrescoutPanel tools={tools} />}
      {task === "Users" && <UsersPanel tools={tools} />}
      {task === "Email access" && <EmailAccessPanel tools={tools} />}
      {task === "TBA import" && <TbaImportPanel tools={tools} />}
    </>
  );
}
