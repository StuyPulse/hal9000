import React from "react";
import { Button, Fold, Label, List, ListRow, Row, Status } from "../../../components/ui";
import { activateEvent, deleteNativeEvent } from "../../../core/setup";
import type { AdminToolsState } from "../useAdminTools";

export function EventsPanel({ tools }: { tools: AdminToolsState }) {
  const { viewer, bundle, events, records, photos, theme, updatePractice, busy, confirm } = tools;
  // Midday keeps the calendar day the same in every time zone.
  const when = (value: string | null | undefined) =>
    value
      ? new Date(`${value.slice(0, 10)}T12:00:00`).toLocaleDateString([], {
          month: "short",
          day: "numeric",
          year: "numeric",
        })
      : "No date";
  const ordered = [...events].sort((a, b) => Number(b.status === "active") - Number(a.status === "active"));
  return (
    <>
      <List theme={theme}>
        {ordered.map((e) => (
          <ListRow
            key={e.id}
            theme={theme}
            title={e.name}
            detail={when(e.starts_at)}
            tail={
              e.status === "active" ? (
                <Status label="Active" tone="ok" theme={theme} />
              ) : (
                <Button
                  secondary
                  style={{ minHeight: 44, paddingVertical: 8, borderRadius: 22 }}
                  title="Activate"
                  accessibilityLabel={`Activate ${e.name}`}
                  theme={theme}
                  disabled={busy}
                  onPress={() =>
                    confirm(
                      `Activate ${e.name}?`,
                      "Every scout uses this event as the active workspace.",
                      async () => {
                        if (viewer.demo)
                          await updatePractice({ ...bundle, event: { ...bundle.event, status: "active" } });
                        else await activateEvent(viewer, e.id);
                      },
                      "Active event changed.",
                    )
                  }
                />
              )
            }
          />
        ))}
      </List>
      {!viewer.demo && (
        <Fold title="Delete an unused event" theme={theme}>
          <Label theme={theme} muted>
            An event with reports or photos can't be deleted.
          </Label>
          {events.map((e) => (
            <Row
              key={e.id}
              theme={theme}
              title={e.name}
              tail={
                <Button
                  secondary
                  title="Delete"
                  style={{ minHeight: 44, paddingVertical: 8, borderRadius: 22 }}
                  accessibilityLabel={`Delete ${e.name}`}
                  theme={theme}
                  disabled={busy}
                  onPress={() =>
                    confirm(
                      `Delete ${e.name}?`,
                      "This is permanent; scouting data is checked before deletion.",
                      async () => {
                        if (
                          records.some((r) => r.entry.event_id === e.id) ||
                          photos.some((p) => p.event_id === e.id)
                        )
                          throw Error("This device retains scouting data for this event.");
                        await deleteNativeEvent(viewer, e.id);
                      },
                      "Unused event deleted.",
                    )
                  }
                />
              }
            />
          ))}
        </Fold>
      )}
    </>
  );
}
