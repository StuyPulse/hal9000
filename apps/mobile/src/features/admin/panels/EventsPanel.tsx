import React from "react";
import { Button, Label, Row, Section } from "../../../components/ui";
import { activateEvent, deleteNativeEvent } from "../../../core/setup";
import type { AdminToolsState } from "../useAdminTools";

export function EventsPanel({ tools }: { tools: AdminToolsState }) {
  const { viewer, bundle, events, records, photos, theme, updatePractice, busy, confirm } = tools;
  return (
    <>
      <Section title="Active organization event" theme={theme}>
        {events.map((e) => (
          <Row
            key={e.id}
            theme={theme}
            title={e.name}
            subtitle={e.status}
            tail={
              <Button
                secondary
                title="Activate"
                theme={theme}
                disabled={busy || e.status === "active"}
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
            }
          />
        ))}
      </Section>
      {!viewer.demo && (
        <Section title="Delete unused event" theme={theme}>
          <Label theme={theme} muted>
            Scouting submissions, local reports and photos protect an event from deletion. Deleting the
            selected event returns this device to event setup.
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
        </Section>
      )}
    </>
  );
}
