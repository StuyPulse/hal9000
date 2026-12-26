import { friendlyError } from "../../src/core/friendly-error";
import React, { useEffect, useRef, useState } from "react";
import { Alert, Pressable, View } from "react-native";
import { Text } from "../../src/components/AppText";
import { useLayout } from "../../src/components/layout";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useApp } from "../../src/core/context";
import { emptyMatchReport } from "../../src/core/data";
import { Screen } from "../../src/components/Screen";
import { TAB_FOOTER_INSET, TabFrame } from "../../src/components/TabFrame";
import { Button, Dropdown, Segments, Input, Label, TeamTag } from "../../src/components/ui";
import { TeamPicker } from "../../src/features/common";
import { compareMatches, matchLabel, nextOnField, strategyMatchOrder } from "../../src/features/stats";

export default function ScheduleTab() {
  return (
    <TabFrame>
      <Schedule />
    </TabFrame>
  );
}
function Schedule() {
  const { wide, large, compactHeight } = useLayout();
  const { bundle, theme, createDraft } = useApp(),
    router = useRouter(),
    params = useLocalSearchParams<{ match?: string }>();
  const [matchId, setMatchId] = useState(""),
    [teamId, setTeamId] = useState(""),
    [search, setSearch] = useState(""),
    [manual, setManual] = useState(false),
    [stage, setStage] = useState("Qualification"),
    [label, setLabel] = useState(""),
    [alliance, setAlliance] = useState<"red" | "blue" | null>(null),
    [busy, setBusy] = useState(false),
    [chosenState, setChosenState] = useState<"upcoming" | "finished" | "all" | null>(null);
  const previous = useRef(new Map<string, string>()),
    observed = useRef(new Map<string, number>()),
    [now, setNow] = useState(Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 30000);
    return () => clearInterval(timer);
  }, []);
  useEffect(() => {
    for (const m of bundle?.matches ?? []) {
      if (m.status === "played" && previous.current.has(m.id) && previous.current.get(m.id) !== "played")
        observed.current.set(m.id, Date.now());
      previous.current.set(m.id, m.status);
    }
  }, [bundle?.matches]);
  useEffect(() => {
    if (params.match && bundle?.matches.some((m) => m.id === params.match)) {
      setMatchId(params.match);
      setTeamId("");
      setManual(false);
      setSearch("");
    }
  }, [params.match, bundle?.event.id]);
  if (!bundle)
    return (
      <Screen title="Matches" topInset>
        <Label theme={theme}>Download an event in Settings first.</Label>
      </Screen>
    );
  const match = bundle.matches.find((m) => m.id === matchId);
  const q = search.trim().toLowerCase();
  const inOrder = [...bundle.matches].sort(compareMatches);
  const onField = nextOnField(inOrder);
  const state = chosenState ?? (onField || !bundle.matches.length ? "upcoming" : "finished");
  const finished = (m: (typeof inOrder)[number]) =>
    m.status === "played" &&
    // A match that just ended stays put for five minutes, while its reports are being finished.
    (!observed.current.has(m.id) || now - observed.current.get(m.id)! >= 5 * 60 * 1000);
  const upcoming = strategyMatchOrder(bundle.matches, Object.fromEntries(observed.current), now).filter(
    (m) => !finished(m) && m.status !== "cancelled",
  );
  const matches = q
    ? inOrder.filter((m) =>
        [
          matchLabel(m),
          ...bundle.teams
            .filter((t) => [...m.red_teams, ...m.blue_teams].includes(t.id))
            .flatMap((t) => [t.displayNumber, t.name]),
        ]
          .join(" ")
          .toLowerCase()
          .includes(q),
      )
    : state === "upcoming"
      ? upcoming
      : state === "finished"
        ? inOrder.filter(finished).reverse()
        : inOrder;
  const open = async () => {
    if (!teamId || (!manual && !match)) return;
    if (manual && (!alliance || (stage !== "Other / exception" && !label.trim()))) return;
    setBusy(true);
    try {
      const payload = manual
        ? {
            ...emptyMatchReport(bundle.event),
            report_source: "manual",
            manual_match: { stage, label: label.trim() || null, alliance },
          }
        : undefined;
      const local = await createDraft("match", teamId, manual ? null : matchId, null, payload);
      router.push({ pathname: "/match/[id]", params: { id: local.entry.id } });
    } catch (e) {
      Alert.alert("Cannot start", friendlyError(e));
    } finally {
      setBusy(false);
    }
  };
  const numbers = (ids: string[]) =>
    bundle.teams.filter((t) => ids.includes(t.id)).sort((a, b) => a.number - b.number);
  const chosen = bundle.teams.find((t) => t.id === teamId);
  const manualReady = Boolean(alliance && (stage === "Other / exception" || label.trim()));
  const ready = Boolean(teamId && (manual ? manualReady : match));
  const footer = (
    <Button
      title={
        busy
          ? "Opening…"
          : ready
            ? manual
              ? `Scout ${chosen?.displayNumber} · manual report`
              : `Scout ${chosen?.displayNumber} · ${matchLabel(match!)}`
            : manual
              ? teamId
                ? "Add alliance and match number"
                : "Pick a robot"
              : match
                ? "Pick a robot"
                : "Pick a match"
      }
      disabled={busy || !ready}
      theme={theme}
      onPress={() => void open()}
    />
  );
  const searchBox = (
    <Input
      label="Search"
      hideLabel
      placeholder="Search match or team"
      theme={theme}
      value={search}
      onChangeText={setSearch}
    />
  );
  return (
    <Screen
      footer={manual || (match && !compactHeight) ? footer : undefined}
      footerInset={TAB_FOOTER_INSET}
      topInset
      title={manual ? "Manual report" : match ? matchLabel(match) : "Matches"}
      titleAction={
        <Button
          title={manual ? "Cancel" : match ? "Change" : "Manual"}
          secondary
          theme={theme}
          accessibilityLabel={manual || match ? "Back to all matches" : "Scout a match that is not listed"}
          onPress={() => {
            setManual(!manual && !match);
            setMatchId("");
            setTeamId("");
          }}
          style={{ minHeight: 44, paddingVertical: 8, borderRadius: 22 }}
        />
      }
      pinFooter={manual}
    >
      {manual ? (
        <>
          <View style={{ flexDirection: "row", alignItems: "flex-end", gap: 10 }}>
            <View style={{ flex: 1, gap: 6, marginVertical: 4 }}>
              <Text style={{ color: theme.text, fontSize: 14, fontWeight: "600" }}>Round</Text>
              <Dropdown
                theme={theme}
                label="Round"
                style={{ minHeight: 52, borderWidth: 1, borderColor: theme.line }}
                options={[
                  "Qualification",
                  "Practice",
                  "Quarterfinal",
                  "Semifinal",
                  "Final",
                  "Other / exception",
                ].map((v) => [v, v === "Other / exception" ? "Other" : v] as const)}
                value={stage}
                onChange={setStage}
              />
            </View>
            <View style={{ flex: 1 }}>
              <Input
                label={stage === "Other / exception" ? "Label (optional)" : "Match number"}
                theme={theme}
                value={label}
                onChangeText={setLabel}
                placeholder="3 or 2–1"
                keyboardType={stage === "Other / exception" ? "default" : "numbers-and-punctuation"}
              />
            </View>
          </View>
          <Segments
            theme={theme}
            label="Alliance"
            options={[
              ["red", "Red alliance"],
              ["blue", "Blue alliance"],
            ]}
            value={alliance ?? ""}
            onChange={(value) => setAlliance(value === "blue" ? "blue" : "red")}
          />
          <TeamPicker
            teams={bundle.teams}
            theme={theme}
            value={teamId || null}
            onChange={setTeamId}
            label="Robot"
          />
        </>
      ) : match ? (
        <>
          {/* Sideways phones have no room for a bottom bar, so the start button sits above the robots. */}
          {compactHeight ? footer : null}
          <View style={{ flexDirection: "row", gap: 10 }}>
            {(["red", "blue"] as const).map((a) => (
              <View key={a} style={{ flex: 1, gap: 8 }}>
                <Text
                  style={{ color: a === "red" ? theme.red : theme.blue, fontWeight: "700", fontSize: 14 }}
                >
                  {a === "red" ? "Red alliance" : "Blue alliance"}
                </Text>
                <View style={{ flexDirection: compactHeight ? "row" : "column", gap: compactHeight ? 2 : 8 }}>
                  {numbers(a === "red" ? match.red_teams : match.blue_teams).map((t) => {
                    const on = teamId === t.id;
                    return (
                      <Pressable
                        key={t.id}
                        accessibilityRole="button"
                        accessibilityState={{ selected: on }}
                        accessibilityLabel={`Scout ${t.displayNumber}`}
                        onPress={() => setTeamId(t.id)}
                        style={{
                          flex: compactHeight ? 1 : undefined,
                          borderRadius: 16,
                          padding: 4,
                          borderWidth: 3,
                          borderColor: on ? theme.tint : "transparent",
                        }}
                      >
                        <TeamTag
                          label={t.displayNumber}
                          alliance={a}
                          size="lg"
                          theme={theme}
                          style={{ alignSelf: "stretch" }}
                        />
                      </Pressable>
                    );
                  })}
                </View>
              </View>
            ))}
          </View>
          <Button
            title="Reports for this match"
            secondary
            theme={theme}
            onPress={() => router.push({ pathname: "/submissions", params: { match: match.id } })}
          />
        </>
      ) : (
        <>
          {searchBox}
          <Segments
            theme={theme}
            label="Which matches"
            options={[
              ["upcoming", "Upcoming"],
              ["finished", "Finished"],
              ["all", "All"],
            ]}
            value={q ? "all" : state}
            onChange={(value) => {
              setSearch("");
              setChosenState(value);
            }}
          />
          {matches.length === 0 ? (
            <Label theme={theme} muted>
              {q ? "No match or team fits that search." : "No matches here yet."}
            </Label>
          ) : (
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 10 }}>
              {matches.map((m) => {
                const played = m.status === "played",
                  scored =
                    typeof m.red_score === "number" &&
                    typeof m.blue_score === "number" &&
                    m.red_score >= 0 &&
                    m.blue_score >= 0;
                const time = m.scheduled_at
                  ? new Date(m.scheduled_at).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })
                  : null;
                return (
                  <Pressable
                    key={m.id}
                    accessibilityRole="button"
                    accessibilityLabel={matchLabel(m)}
                    onPress={() => {
                      setMatchId(m.id);
                      setTeamId("");
                    }}
                    style={({ pressed }) => ({
                      flexGrow: 1,
                      flexBasis: large ? "31%" : wide ? "47%" : "100%",
                      backgroundColor: pressed ? theme.panel : theme.surface,
                      borderRadius: 20,
                      borderCurve: "continuous",
                      padding: 14,
                      gap: 10,
                      opacity: played ? 0.7 : 1,
                    })}
                  >
                    <View
                      style={{
                        flexDirection: "row",
                        flexWrap: "wrap",
                        justifyContent: "space-between",
                        alignItems: "center",
                        columnGap: 10,
                      }}
                    >
                      <Text style={{ color: theme.text, fontSize: 20, fontWeight: "700" }}>
                        {matchLabel(m)}
                      </Text>
                      <Text style={{ color: theme.muted, fontSize: 14, fontVariant: ["tabular-nums"] }}>
                        {scored ? `${m.red_score} – ${m.blue_score}` : played ? "Played" : (time ?? "")}
                      </Text>
                    </View>
                    {(["red", "blue"] as const).map((a) => (
                      <View key={a} style={{ flexDirection: "row", gap: 6 }}>
                        {numbers(a === "red" ? m.red_teams : m.blue_teams).map((t) => (
                          <TeamTag
                            key={t.id}
                            label={t.displayNumber}
                            alliance={a}
                            size="sm"
                            theme={theme}
                            style={{ flex: 1 }}
                          />
                        ))}
                      </View>
                    ))}
                  </Pressable>
                );
              })}
            </View>
          )}
        </>
      )}
    </Screen>
  );
}
