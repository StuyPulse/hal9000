import { friendlyError } from "../src/core/friendly-error";
import React, { useEffect, useState } from "react";
import { Alert, ScrollView, View } from "react-native";
import { Text } from "../src/components/AppText";
import * as Crypto from "expo-crypto";
import { useApp } from "../src/core/context";
import { compareMatches, matchLabel } from "../src/features/stats";
import { Screen } from "../src/components/Screen";
import { Button, Choice, Input, Label, Row, Section } from "../src/components/ui";
import {
  addEventTeam,
  assignScout,
  createManualEvent,
  createManualMatchByNumbers,
  loadScoutOptions,
} from "../src/core/setup";
import {
  eventInput,
  teamInput,
  manualLineupNumbers,
  assertBundleAssignmentSlotOpen,
  assertManualAssignmentAllowed,
  eventTeamNumberFromInput,
  successAfterRefresh,
} from "../src/core/setup-model";
import { AdminTools } from "../src/features/admin/AdminTools";
import { EventBootstrap } from "../src/features/admin/EventBootstrap";

// Extends the established native Operate surface: grouped tasks and explicit online writes.
export default function Admin() {
  const { viewer, bundle, theme, online, refresh, updatePractice } = useApp();
  const [task, setTask] = useState("Teams"),
    [busy, setBusy] = useState(false),
    [message, setMessage] = useState("");
  const [addingTeam, setAddingTeam] = useState(false);
  const [eventName, setEventName] = useState(""),
    [date, setDate] = useState(""),
    [endDate, setEndDate] = useState(""),
    [teamNumber, setTeamNumber] = useState(""),
    [teamName, setTeamName] = useState("");
  const [redNumbers, setRedNumbers] = useState(""),
    [blueNumbers, setBlueNumbers] = useState("");
  const [matchNumber, setMatchNumber] = useState(""),
    [matchType, setMatchType] = useState<"qualification" | "playoff" | "practice">("qualification");
  const [matchId, setMatchId] = useState(""),
    [teamId, setTeamId] = useState(""),
    [scoutId, setScoutId] = useState(""),
    [scouts, setScouts] = useState<{ id: string; name: string }[]>([]);
  useEffect(() => {
    let active = true;
    if (viewer && ["admin", "developer"].includes(viewer.role)) {
      if (viewer.demo) setScouts([{ id: viewer.userId, name: viewer.displayName }]);
      else
        loadScoutOptions(viewer)
          .then((v) => {
            if (active) setScouts(v);
          })
          .catch((e) => {
            if (active) setMessage(friendlyError(e));
          });
    }
    return () => {
      active = false;
    };
  }, [viewer?.userId, viewer?.demo]);
  if (!viewer || !["admin", "developer"].includes(viewer.role))
    return (
      <Screen>
        <Label theme={theme}>Admin or developer access is required.</Label>
      </Screen>
    );
  if (!bundle) return <EventBootstrap />;
  const run = async (action: () => Promise<void>, success: string) => {
    if (busy) return;
    if (!viewer.demo && !online) {
      setMessage("Setup changes require a connection. Your reports remain safe locally.");
      return;
    }
    setBusy(true);
    setMessage("");
    try {
      try {
        await action();
      } catch (e) {
        setMessage(friendlyError(e));
        return;
      }
      // The write succeeded; a slow refresh must not make it look failed and invite a duplicate.
      setMessage(viewer.demo ? success : await successAfterRefresh(success, refresh, friendlyError));
    } finally {
      setBusy(false);
    }
  };
  const createEvent = () =>
    run(async () => {
      const v = eventInput.parse({ name: eventName, date, endDate: endDate || undefined });
      if (viewer.demo) {
        await updatePractice({
          ...bundle,
          event: {
            ...bundle.event,
            id: Crypto.randomUUID(),
            name: v.name,
            event_key: "local-practice",
            is_manual: true,
            status: "upcoming",
          },
          matches: [],
          assignments: [],
          entries: [],
          photos: [],
          rankings: [],
          reportSources: [],
          strategyDrawings: [],
        });
      } else await createManualEvent(viewer, v);
    }, "Event created. Choose it in Settings to download its workspace.");
  const addTeam = () =>
    run(async () => {
      const v = teamInput.parse({ number: teamNumber, name: teamName }),
        number = eventTeamNumberFromInput(v.number, bundle);
      if (viewer.demo) {
        if (bundle.teams.some((t) => t.number === number)) throw Error("That team is already in this event.");
        await updatePractice({
          ...bundle,
          teams: [
            ...bundle.teams,
            {
              id: Crypto.randomUUID(),
              number,
              displayNumber: String(number),
              name: v.name || `Team ${number}`,
            },
          ],
        });
      } else await addEventTeam(viewer, bundle, v);
      setTeamNumber("");
      setTeamName("");
    }, "Team added to the event.");
  const addMatch = () =>
    run(async () => {
      const number = Number(matchNumber);
      if (!Number.isSafeInteger(number) || number <= 0) throw Error("Enter a positive match number.");
      const lineup = manualLineupNumbers(redNumbers, blueNumbers, bundle);
      if (viewer.demo) {
        if (bundle.matches.some((m) => m.match_number === number && m.match_type === matchType))
          throw Error("That match already exists.");
        const teams = [...bundle.teams];
        for (const n of [...lineup.red, ...lineup.blue])
          if (!teams.some((t) => t.number === n))
            teams.push({ id: Crypto.randomUUID(), number: n, displayNumber: String(n), name: `Team ${n}` });
        await updatePractice({
          ...bundle,
          teams,
          matches: [
            ...bundle.matches,
            {
              id: Crypto.randomUUID(),
              event_id: bundle.event.id,
              match_number: number,
              match_type: matchType,
              red_teams: lineup.red.map((n) => teams.find((t) => t.number === n)!.id),
              blue_teams: lineup.blue.map((n) => teams.find((t) => t.number === n)!.id),
              status: "scheduled",
              scheduled_at: null,
            },
          ],
        });
      } else
        await createManualMatchByNumbers(viewer, bundle, {
          number: matchNumber,
          type: matchType,
          red: redNumbers,
          blue: blueNumbers,
        });
      setRedNumbers("");
      setBlueNumbers("");
      setMatchNumber("");
    }, "Match added to the schedule.");
  const assign = () =>
    run(async () => {
      const m = bundle.matches.find((m) => m.id === matchId);
      if (!m || ![...m.red_teams, ...m.blue_teams].includes(teamId) || !scouts.some((s) => s.id === scoutId))
        throw Error("Choose a match, a team in that match and an eligible scout.");
      assertManualAssignmentAllowed(bundle, matchId, teamId, scoutId);
      assertBundleAssignmentSlotOpen(bundle, matchId, teamId);
      if (viewer.demo) {
        if (
          bundle.assignments.some(
            (a) => a.match_id === matchId && a.team_id === teamId && a.scout_user_id === scoutId,
          )
        )
          throw Error("This scout is already assigned.");
        await updatePractice({
          ...bundle,
          assignments: [
            ...bundle.assignments,
            {
              id: Crypto.randomUUID(),
              match_id: matchId,
              team_id: teamId,
              scout_user_id: scoutId,
              assignment_type: "objective",
              status: "pending",
            },
          ],
        });
      } else await assignScout(viewer, bundle, { matchId, teamId, scoutId });
    }, "Scout assigned.");
  return (
    <Screen
      footer={
        task === "Assignments" ? (
          <Button
            title={busy ? "Saving…" : "Assign scout"}
            theme={theme}
            disabled={busy || !matchId || !teamId || !scoutId}
            onPress={() => void assign()}
          />
        ) : undefined
      }
      footerInset={false}
    >
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={{ gap: 8, paddingVertical: 8 }}
        style={{ flexGrow: 0 }}
      >
        {[
          "Teams",
          "Matches",
          "Assignments",
          "Rosters",
          "Prescout",
          "Events",
          "Questions",
          "Users",
          "Email access",
          "TBA import",
        ].map((v) => (
          <Choice
            key={v}
            label={v}
            selected={task === v}
            theme={theme}
            onPress={() => {
              setTask(v);
              setMessage("");
            }}
          />
        ))}
      </ScrollView>
      {message && (
        <Text accessibilityRole="alert" selectable style={{ color: theme.text, lineHeight: 22 }}>
          {message}
        </Text>
      )}
      {task === "Teams" && (
        <View style={{ gap: 12 }}>
          <View
            style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 16 }}
          >
            <Text style={{ color: theme.text, fontSize: 20, fontWeight: "800" }}>
              {bundle.teams.length} teams
            </Text>
            <Choice
              label={addingTeam ? "Close" : "Add team"}
              selected={addingTeam}
              theme={theme}
              onPress={() => setAddingTeam((v) => !v)}
            />
          </View>
          {addingTeam && (
            <View
              style={{
                backgroundColor: theme.surface,
                borderWidth: 1,
                borderColor: theme.line,
                borderRadius: 16,
                padding: 14,
                gap: 4,
              }}
            >
              <Input
                label="Team number or event alias"
                theme={theme}
                value={teamNumber}
                autoCapitalize="characters"
                onChangeText={setTeamNumber}
              />
              <Input label="Team name (optional)" theme={theme} value={teamName} onChangeText={setTeamName} />
              <Button
                title={busy ? "Saving…" : "Add team"}
                theme={theme}
                disabled={busy || !teamNumber.trim()}
                onPress={() => void addTeam()}
              />
            </View>
          )}
          <View
            style={{
              backgroundColor: theme.surface,
              borderWidth: 1,
              borderColor: theme.line,
              borderRadius: 16,
              overflow: "hidden",
            }}
          >
            {[...bundle.teams]
              .sort((a, b) => a.number - b.number)
              .map((t, i) => (
                <View
                  key={t.id}
                  style={{
                    minHeight: 52,
                    paddingHorizontal: 16,
                    flexDirection: "row",
                    alignItems: "center",
                    gap: 14,
                    borderTopWidth: i ? 1 : 0,
                    borderTopColor: theme.line,
                  }}
                >
                  <Text style={{ color: theme.tint, fontSize: 17, fontWeight: "800", width: 64 }}>
                    {t.displayNumber}
                  </Text>
                  <Text style={{ color: theme.text, fontSize: 16, flex: 1 }} numberOfLines={1}>
                    {t.name}
                  </Text>
                </View>
              ))}
          </View>
        </View>
      )}
      {task === "Events" && (
        <Section title="Create a manual event" theme={theme}>
          <Input label="Event name" theme={theme} value={eventName} onChangeText={setEventName} />
          <Input
            label="Date (YYYY-MM-DD)"
            placeholder="2026-10-13"
            theme={theme}
            value={date}
            onChangeText={setDate}
          />
          <Input label="Final date (optional)" theme={theme} value={endDate} onChangeText={setEndDate} />
          <Button
            title={busy ? "Saving…" : "Create event"}
            theme={theme}
            disabled={busy}
            onPress={() =>
              Alert.alert(
                "Create this event?",
                viewer.demo
                  ? "This starts a new local practice event. Existing local reports are retained."
                  : "Creates an upcoming event; it does not activate it or replace the current event.",
                [
                  { text: "Cancel", style: "cancel" },
                  { text: "Create", onPress: () => void createEvent() },
                ],
              )
            }
          />
        </Section>
      )}
      {task === "Matches" && (
        <Section title="Add a manual match" theme={theme}>
          <Label theme={theme} muted>
            {bundle.event.is_manual
              ? "Build the two alliances below."
              : "Add a local manual match; official matches remain controlled by TBA."}
          </Label>
          <Input
            label="Match number"
            theme={theme}
            value={matchNumber}
            keyboardType="number-pad"
            onChangeText={setMatchNumber}
          />
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
            {(["qualification", "playoff", "practice"] as const).map((v) => (
              <Choice
                key={v}
                label={v}
                selected={matchType === v}
                onPress={() => setMatchType(v)}
                theme={theme}
              />
            ))}
          </View>
          <Input
            label="Red alliance team numbers"
            placeholder="694, 254, 1678"
            theme={theme}
            value={redNumbers}
            onChangeText={setRedNumbers}
          />
          <Input
            label="Blue alliance team numbers"
            placeholder="One to three team numbers"
            theme={theme}
            value={blueNumbers}
            onChangeText={setBlueNumbers}
          />
          <Button
            title={busy ? "Saving…" : "Create match"}
            theme={theme}
            disabled={busy}
            onPress={() => void addMatch()}
          />
        </Section>
      )}
      {task === "Assignments" && (
        <Section title="Assign a match scout" theme={theme}>
          {matchId ? (
            <View
              style={{
                backgroundColor: theme.surface,
                borderRadius: 14,
                padding: 14,
                flexDirection: "row",
                alignItems: "center",
                justifyContent: "space-between",
              }}
            >
              <Text style={{ color: theme.text, fontSize: 18, fontWeight: "800" }}>
                {(() => {
                  const m = bundle.matches.find((x) => x.id === matchId);
                  return m ? matchLabel(m) : "Match";
                })()}
              </Text>
              <Button
                title="Change"
                secondary
                theme={theme}
                onPress={() => {
                  setMatchId("");
                  setTeamId("");
                }}
                style={{ minHeight: 44, paddingVertical: 8 }}
              />
            </View>
          ) : (
            bundle.matches
              .slice()
              .sort(compareMatches)
              .map((m) => (
                <Row
                  key={m.id}
                  title={matchLabel(m)}
                  subtitle={[...m.red_teams, ...m.blue_teams]
                    .map((id) => bundle.teams.find((t) => t.id === id)?.displayNumber ?? "?")
                    .join(" · ")}
                  theme={theme}
                  onPress={() => {
                    setMatchId(m.id);
                    setTeamId("");
                  }}
                />
              ))
          )}
          {matchId ? (
            <>
              <Label theme={theme}>Robot</Label>
              <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
                {bundle.teams
                  .filter((t) => {
                    const m = bundle.matches.find((m) => m.id === matchId);
                    return m && [...m.red_teams, ...m.blue_teams].includes(t.id);
                  })
                  .map((t) => (
                    <Choice
                      key={t.id}
                      label={t.displayNumber}
                      selected={teamId === t.id}
                      onPress={() => setTeamId(t.id)}
                      theme={theme}
                    />
                  ))}
              </View>
              <Label theme={theme}>Scout</Label>
              <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
                {scouts.map((s) => (
                  <Choice
                    key={s.id}
                    label={s.name}
                    selected={scoutId === s.id}
                    onPress={() => setScoutId(s.id)}
                    theme={theme}
                  />
                ))}
              </View>
            </>
          ) : null}
        </Section>
      )}
      <AdminTools task={task} />
    </Screen>
  );
}
