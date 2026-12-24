import React from "react";
import { View } from "react-native";
import * as Crypto from "expo-crypto";
import { Button, Choice, Input, Row, Section } from "../../../components/ui";
import {
  completeNativeMatch,
  saveManualResult,
  deleteNativeMatch,
  editManualMatchByNumbers,
} from "../../../core/setup";
import { resultInput, manualScheduleInput, manualLineupNumbers } from "../../../core/setup-model";
import type { AdminToolsState } from "../useAdminTools";

export function MatchesPanel({ tools }: { tools: AdminToolsState }) {
  const {
    viewer,
    bundle,
    records,
    theme,
    updatePractice,
    busy,
    matchId,
    setMatchId,
    redScore,
    setRedScore,
    blueScore,
    setBlueScore,
    editNumber,
    setEditNumber,
    editType,
    setEditType,
    editRed,
    setEditRed,
    editBlue,
    setEditBlue,
    scheduledAt,
    setScheduledAt,
    run,
    confirm,
    selectedMatch,
  } = tools;
  return (
    <>
      <Section title="Save a manual result" theme={theme}>
        {bundle.matches
          .filter((m) => bundle.event.is_manual || m.tba_match_key?.startsWith("manual_"))
          .map((m) => (
            <Row
              key={m.id}
              theme={theme}
              title={`${m.match_type} ${m.match_number}${m.id === matchId ? " · selected" : ""}`}
              subtitle={`${m.red_score ?? "—"} – ${m.blue_score ?? "—"}`}
              onPress={() => {
                setMatchId(m.id);
                setRedScore(m.red_score == null ? "" : String(m.red_score));
                setBlueScore(m.blue_score == null ? "" : String(m.blue_score));
              }}
            />
          ))}
        <Button
          secondary
          title="Mark selected manual match complete without scores"
          theme={theme}
          disabled={busy || !selectedMatch || selectedMatch.status === "played"}
          onPress={() =>
            confirm(
              "Mark this match complete?",
              "Existing scores are kept. Unknown scores stay unknown.",
              async () => {
                if (
                  !selectedMatch ||
                  (!bundle.event.is_manual && !selectedMatch.tba_match_key?.startsWith("manual_"))
                )
                  throw Error("Choose a manual match.");
                if (viewer.demo)
                  await updatePractice({
                    ...bundle,
                    matches: bundle.matches.map((m) => (m.id === matchId ? { ...m, status: "played" } : m)),
                  });
                else await completeNativeMatch(viewer, bundle, matchId);
              },
              "Manual match marked complete.",
            )
          }
        />
        <Input
          label="Red score"
          theme={theme}
          keyboardType="number-pad"
          value={redScore}
          onChangeText={setRedScore}
        />
        <Input
          label="Blue score"
          theme={theme}
          keyboardType="number-pad"
          value={blueScore}
          onChangeText={setBlueScore}
        />
        <Button
          title="Save scores and mark played"
          theme={theme}
          disabled={busy || !matchId || !redScore || !blueScore}
          onPress={() =>
            void run(async () => {
              const v = resultInput.parse({ redScore, blueScore });
              if (viewer.demo)
                await updatePractice({
                  ...bundle,
                  matches: bundle.matches.map((m) =>
                    m.id === matchId
                      ? { ...m, red_score: v.redScore, blue_score: v.blueScore, status: "played" }
                      : m,
                  ),
                });
              else await saveManualResult(viewer, bundle, matchId, v);
            }, "Scores saved.")
          }
        />
      </Section>
      {selectedMatch && (
        <Section title="Edit manual match" theme={theme}>
          <Button
            secondary
            title="Load selected match into editor"
            theme={theme}
            onPress={() => {
              setEditNumber(String(selectedMatch.match_number));
              setEditType(selectedMatch.match_type as typeof editType);
              setEditRed(
                selectedMatch.red_teams
                  .map((id) => bundle.teams.find((t) => t.id === id)?.displayNumber ?? "")
                  .join(", "),
              );
              setEditBlue(
                selectedMatch.blue_teams
                  .map((id) => bundle.teams.find((t) => t.id === id)?.displayNumber ?? "")
                  .join(", "),
              );
              setScheduledAt(selectedMatch.scheduled_at ?? "");
            }}
          />
          <Input
            label="Match number to save"
            theme={theme}
            value={editNumber}
            keyboardType="number-pad"
            onChangeText={setEditNumber}
          />
          <View style={{ flexDirection: "row", gap: 8 }}>
            {(["qualification", "playoff", "practice"] as const).map((v) => (
              <Choice
                key={v}
                label={v}
                theme={theme}
                selected={editType === v}
                onPress={() => setEditType(v)}
              />
            ))}
          </View>
          <Input label="Red alliance team numbers" theme={theme} value={editRed} onChangeText={setEditRed} />
          <Input
            label="Blue alliance team numbers"
            theme={theme}
            value={editBlue}
            onChangeText={setEditBlue}
          />
          <Input
            label="Scheduled timestamp (ISO, optional)"
            placeholder="2026-10-13T14:30:00-04:00"
            theme={theme}
            value={scheduledAt}
            onChangeText={setScheduledAt}
          />
          <Button
            title="Save match changes"
            theme={theme}
            disabled={busy || !editNumber}
            onPress={() =>
              confirm(
                "Save match changes?",
                "Changing alliances clears pending assignments. Submitted reports protect their teams.",
                async () => {
                  const schedule = manualScheduleInput.parse({
                      number: editNumber,
                      type: editType,
                      scheduledAt: scheduledAt || null,
                    }),
                    numbers = manualLineupNumbers(editRed, editBlue, bundle);
                  const changed =
                    JSON.stringify(
                      selectedMatch.red_teams
                        .map((id) => bundle.teams.find((t) => t.id === id)?.number)
                        .sort(),
                    ) !== JSON.stringify([...numbers.red].sort()) ||
                    JSON.stringify(
                      selectedMatch.blue_teams
                        .map((id) => bundle.teams.find((t) => t.id === id)?.number)
                        .sort(),
                    ) !== JSON.stringify([...numbers.blue].sort());
                  if (changed && records.some((r) => r.entry.match_id === matchId))
                    throw Error("Local reports protect this match’s teams.");
                  if (viewer.demo) {
                    if (
                      changed &&
                      (bundle.entries.some((e) => e.match_id === matchId && e.status === "submitted") ||
                        bundle.assignments.some((a) => a.match_id === matchId && a.status === "complete"))
                    )
                      throw Error("Submitted reports protect this match’s teams.");
                    const teams = [...bundle.teams];
                    for (const n of [...numbers.red, ...numbers.blue])
                      if (!teams.some((t) => t.number === n))
                        teams.push({
                          id: Crypto.randomUUID(),
                          number: n,
                          displayNumber: String(n),
                          name: `Team ${n}`,
                        });
                    await updatePractice({
                      ...bundle,
                      teams,
                      matches: bundle.matches.map((m) =>
                        m.id === matchId
                          ? {
                              ...m,
                              match_number: schedule.number,
                              match_type: schedule.type,
                              red_teams: numbers.red.map((n) => teams.find((t) => t.number === n)!.id),
                              blue_teams: numbers.blue.map((n) => teams.find((t) => t.number === n)!.id),
                              scheduled_at: schedule.scheduledAt ?? null,
                            }
                          : m,
                      ),
                      assignments: changed
                        ? bundle.assignments.filter((a) => a.match_id !== matchId)
                        : bundle.assignments,
                    });
                  } else
                    await editManualMatchByNumbers(viewer, bundle, matchId, {
                      number: editNumber,
                      type: editType,
                      red: editRed,
                      blue: editBlue,
                      scheduledAt: scheduledAt || null,
                    });
                },
                "Manual match updated.",
              )
            }
          />
          <Button
            secondary
            title="Delete selected manual match"
            theme={theme}
            disabled={busy}
            onPress={() =>
              confirm(
                "Delete this manual match?",
                "Submitted reports and reports retained on this device protect their match.",
                async () => {
                  if (records.some((r) => r.entry.match_id === matchId))
                    throw Error("This device retains reports for this match.");
                  if (viewer.demo) {
                    if (bundle.entries.some((e) => e.match_id === matchId && e.status === "submitted"))
                      throw Error("This match has submitted reports.");
                    await updatePractice({
                      ...bundle,
                      matches: bundle.matches.filter((m) => m.id !== matchId),
                      assignments: bundle.assignments.filter((a) => a.match_id !== matchId),
                    });
                  } else await deleteNativeMatch(viewer, bundle, matchId);
                  setMatchId("");
                },
                "Manual match deleted.",
              )
            }
          />
        </Section>
      )}
    </>
  );
}
