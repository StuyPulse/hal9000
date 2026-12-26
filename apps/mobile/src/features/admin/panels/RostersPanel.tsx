import React from "react";
import { View } from "react-native";
import * as Crypto from "expo-crypto";
import { Button, Choice, Fold, Input, Label, List, ListRow, Row, Status } from "../../../components/ui";
import { getValue, putValue } from "../../../core/storage";
import { saveRoster, serverSetupAction, deleteRoster } from "../../../core/setup";
import { planAssignments, practiceClearPlan, rosterInput } from "../../../core/setup-model";
import type { AdminToolsState } from "../useAdminTools";

export function RostersPanel({ tools }: { tools: AdminToolsState }) {
  const {
    viewer,
    bundle,
    records,
    theme,
    updatePractice,
    state,
    busy,
    rosterName,
    setRosterName,
    rosterId,
    setRosterId,
    preview,
    setPreview,
    undoId,
    setUndoId,
    scope,
    persist,
    run,
    confirm,
    eligible,
    roster,
    rosterScouts,
    plan,
    toggleRosterMember,
  } = tools;
  return (
    <>
      {state.rosters.length ? (
        <List theme={theme}>
          {state.rosters.map((r) => (
            <ListRow
              key={r.id}
              theme={theme}
              title={r.name}
              detail={`${r.userIds.length} ${r.userIds.length === 1 ? "scout" : "scouts"}`}
              tail={r.id === rosterId ? <Status label="Open" tone="ok" theme={theme} /> : null}
              onPress={() => {
                setRosterId(r.id === rosterId ? "" : r.id);
                setPreview(false);
              }}
            />
          ))}
        </List>
      ) : null}
      {roster ? null : (
        <Fold title="New roster" theme={theme} initiallyOpen={!state.rosters.length}>
          <Input label="New roster name" theme={theme} value={rosterName} onChangeText={setRosterName} />
          <Button
            title="Create roster"
            theme={theme}
            disabled={busy}
            onPress={() =>
              void run(async () => {
                const name = rosterInput.parse(rosterName);
                if (viewer.demo) {
                  if (state.rosters.some((r) => r.name === name))
                    throw Error("A roster already uses that name.");
                  const id = Crypto.randomUUID();
                  await persist({ ...state, rosters: [...state.rosters, { id, name, userIds: [] }] });
                  setRosterId(id);
                } else await saveRoster(viewer, name);
                setRosterName("");
              }, "Roster created.")
            }
          />
        </Fold>
      )}
      {roster && (
        <>
          <Fold title={`Who is in ${roster.name}`} summary={String(roster.userIds.length)} theme={theme}>
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
              {[...eligible]
                .sort((a, b) => a.name.localeCompare(b.name))
                .map((m) => {
                  const inside = roster.userIds.includes(m.id);
                  return (
                    <Choice
                      key={m.id}
                      label={m.name}
                      selected={inside}
                      theme={theme}
                      onPress={() => {
                        if (!busy) toggleRosterMember(m, inside);
                      }}
                    />
                  );
                })}
            </View>
          </Fold>
          <Button
            secondary
            title="Preview match assignments"
            theme={theme}
            disabled={!rosterScouts.length || busy}
            onPress={() => setPreview(true)}
          />
          {preview && plan && (
            <>
              <Label theme={theme}>
                Skips occupied slots and played matches, and never gives one scout two robots in a match.{" "}
                {plan.assignments.length} new assignments.
                {plan.unfilled
                  ? ` ${plan.unfilled} robot slots stay open because the roster has fewer scouts than robots per match.`
                  : ""}
              </Label>
              <Fold theme={theme} title="See every assignment" summary={String(plan.assignments.length)}>
                {plan.assignments.map((a) => (
                  <Row
                    key={`${a.match_id}:${a.team_id}`}
                    theme={theme}
                    title={`Match ${bundle.matches.find((m) => m.id === a.match_id)?.match_number} · ${bundle.teams.find((t) => t.id === a.team_id)?.displayNumber}`}
                    subtitle={eligible.find((m) => m.id === a.scout_user_id)?.name}
                  />
                ))}
              </Fold>
              <Button
                title="Assign these scouts"
                theme={theme}
                disabled={busy}
                onPress={() =>
                  confirm(
                    "Generate assignments?",
                    "Existing assignments are preserved. The server rechecks current slots and eligible scouts.",
                    async () => {
                      if (viewer.demo)
                        await updatePractice({
                          ...bundle,
                          assignments: [
                            ...bundle.assignments,
                            ...planAssignments(bundle, rosterScouts).assignments.map((a) => ({
                              ...a,
                              id: Crypto.randomUUID(),
                              status: "pending",
                            })),
                          ],
                        });
                      else
                        await serverSetupAction(viewer, "/api/mobile/admin/assignments", {
                          action: "generate",
                          eventId: bundle.event.id,
                          rosterId: roster.id,
                        });
                      setPreview(false);
                    },
                    "Assignments generated.",
                  )
                }
              />
            </>
          )}
        </>
      )}
      {roster && (
        <Fold title={`Rename or delete ${roster.name}`} theme={theme}>
          <Input
            label="New name"
            theme={theme}
            value={rosterName}
            onChangeText={setRosterName}
            placeholder={roster.name}
          />
          <Button
            secondary
            title="Rename roster"
            theme={theme}
            disabled={busy || !rosterName.trim()}
            onPress={() =>
              void run(async () => {
                const name = rosterInput.parse(rosterName);
                if (viewer.demo)
                  await persist({
                    ...state,
                    rosters: state.rosters.map((r) => (r.id === roster.id ? { ...r, name } : r)),
                  });
                else await saveRoster(viewer, name, roster.id);
                setRosterName("");
              }, "Roster renamed.")
            }
          />
          <Button
            secondary
            title="Delete roster"
            theme={theme}
            disabled={busy}
            onPress={() =>
              confirm(
                `Delete ${roster.name}?`,
                "This removes the roster and its membership list. Existing scouting assignments are not deleted.",
                async () => {
                  if (viewer.demo)
                    await persist({ ...state, rosters: state.rosters.filter((r) => r.id !== roster.id) });
                  else await deleteRoster(viewer, roster.id);
                  setRosterId("");
                  setPreview(false);
                },
                "Roster deleted; existing assignments kept.",
              )
            }
          />
        </Fold>
      )}
      <Fold title="Clear pending assignments" theme={theme}>
        <Button
          secondary
          title="Clear match and pre-scout"
          theme={theme}
          disabled={busy}
          onPress={() =>
            confirm(
              "Clear pending assignments?",
              "Submitted reports stay intact. This affects the selected event only.",
              async () => {
                if (viewer.demo) {
                  const cleared = practiceClearPlan(bundle, [
                    ...bundle.entries,
                    ...records.map((r) => r.entry),
                  ]);
                  const id = Crypto.randomUUID();
                  await putValue(scope, "admin-undo", id, {
                    assignments: cleared.assignments,
                    prescout: cleared.prescout,
                  });
                  await updatePractice({
                    ...bundle,
                    assignments: bundle.assignments.filter(
                      (a) => !cleared.assignments.some((p) => p.id === a.id),
                    ),
                    prescoutAssignments: cleared.keptPrescout,
                  });
                  setUndoId(id);
                } else {
                  const data = await serverSetupAction<{
                    undoSnapshotId: string;
                    partial?: boolean;
                    message: string;
                  }>(viewer, "/api/mobile/admin/assignments", {
                    action: "clear",
                    eventId: bundle.event.id,
                  });
                  setUndoId(data.undoSnapshotId);
                  if (data.partial) throw Error(data.message);
                }
              },
              "Pending assignments cleared. Undo is available.",
            )
          }
        />
        {undoId && (
          <Button
            title="Undo last clear"
            theme={theme}
            disabled={busy}
            onPress={() =>
              void run(async () => {
                if (viewer.demo) {
                  const old = await getValue<{
                    assignments: typeof bundle.assignments;
                    prescout: NonNullable<typeof bundle.prescoutAssignments>;
                  }>(scope, "admin-undo", undoId);
                  if (!old) throw Error("Undo snapshot unavailable.");
                  const occupied = new Set(bundle.assignments.map((a) => `${a.match_id}:${a.team_id}`));
                  await updatePractice({
                    ...bundle,
                    assignments: [
                      ...bundle.assignments,
                      ...old.assignments.filter((a) => !occupied.has(`${a.match_id}:${a.team_id}`)),
                    ],
                    prescoutAssignments: [
                      ...(bundle.prescoutAssignments ?? []),
                      ...old.prescout.filter(
                        (a) =>
                          !(bundle.prescoutAssignments ?? []).some(
                            (v) => v.team_id === a.team_id && v.scout_user_id === a.scout_user_id,
                          ),
                      ),
                    ],
                  });
                } else {
                  const data = await serverSetupAction<{ partial?: boolean; message: string }>(
                    viewer,
                    "/api/mobile/admin/assignments",
                    { action: "restore", eventId: bundle.event.id, snapshotId: undoId },
                  );
                  if (data.partial) throw Error(data.message);
                }
                setUndoId("");
              }, "Assignments restored; newly occupied slots were preserved.")
            }
          />
        )}
      </Fold>
    </>
  );
}
