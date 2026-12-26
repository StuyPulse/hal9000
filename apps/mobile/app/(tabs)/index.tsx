import { useLayout } from "../../src/components/layout";
import { friendlyError } from "../../src/core/friendly-error";
import React, { useMemo, useRef, useState } from "react";
import { Alert, Pressable, ScrollView, View } from "react-native";
import { Text } from "../../src/components/AppText";
import { useRouter } from "expo-router";
import { useApp } from "../../src/core/context";
import { Screen } from "../../src/components/Screen";
import { TabFrame } from "../../src/components/TabFrame";
import {
  ALLIANCE_FILL,
  Button,
  GroupLabel,
  Label,
  List,
  ListRow,
  Status,
  TeamTag,
} from "../../src/components/ui";
import { eventEntries } from "../../src/core/report-overlay";
import { compareMatches, matchLabel, nextOnField, shortMatchLabel } from "../../src/features/stats";
import { openAssignments } from "../../src/core/assignments";
import { toSendCount } from "../../src/core/sync-model";

export default function HomeTab() {
  return (
    <TabFrame>
      <Home />
    </TabFrame>
  );
}
function Home() {
  const { wide, contentWidth, compactHeight } = useLayout();
  const { bundle, records, theme, online, viewer, createDraft } = useApp();
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const rail = useRef<ScrollView>(null);
  const data = useMemo(() => {
    if (!bundle || !viewer) return null;
    const mine = records.filter((r) => r.entry.event_id === bundle.event.id && r.origin === "own");
    const assignments = openAssignments(bundle, records, viewer.userId);
    const all = eventEntries(bundle, records).filter((e) => e.status === "submitted");
    const covered = (type: string) =>
      new Set(all.filter((e) => e.entry_type === type).map((e) => e.team_id)).size;
    const matches = [...bundle.matches].sort(compareMatches);
    const onField = nextOnField(matches);
    const played = matches.filter((m) => m.status === "played");
    return {
      assignments,
      played,
      after: onField
        ? matches.slice(matches.indexOf(onField) + 1).filter((m) => m.status !== "cancelled")
        : [],
      matches,
      onField,
      mineMatches: new Set(bundle.assignments.map((a) => a.match_id)),
      toSend: toSendCount(records, bundle.event.id, viewer.role),
      drafts: mine.filter((r) => r.entry.status === "draft").length,
      // Count this scout's reports already in the cloud too, not only the copies still on this phone.
      submitted: all.filter((e) => e.scout_user_id === viewer.userId && e.entry_type === "match").length,
      submittedAll: all.filter((e) => e.scout_user_id === viewer.userId).length,
      pit: covered("pit"),
      pre: covered("pre_scout"),
      recent: [...mine].sort((a, b) => b.changedAt.localeCompare(a.changedAt)).slice(0, 3),
    };
  }, [bundle, records, viewer]);
  if (!bundle || !data)
    return (
      <Screen topInset title="Welcome">
        <View
          style={{
            backgroundColor: theme.surface,
            borderRadius: 24,
            borderCurve: "continuous",
            padding: 18,
            gap: 14,
          }}
        >
          <Text style={{ color: theme.text, fontSize: 20, fontWeight: "700", letterSpacing: -0.3 }}>
            Pick your event
          </Text>
          <Label theme={theme} muted>
            It downloads the teams and matches, so scouting works without wifi.
          </Label>
          <Button title="Choose event" theme={theme} onPress={() => router.push("/settings")} />
        </View>
      </Screen>
    );
  const team = (id?: string) => bundle.teams.find((t) => t.id === id);
  const sideOf = (matchId: string | null | undefined, teamId: string | undefined) => {
    const m = bundle.matches.find((x) => x.id === matchId);
    return m && teamId
      ? m.red_teams.includes(teamId)
        ? ("red" as const)
        : m.blue_teams.includes(teamId)
          ? ("blue" as const)
          : null
      : null;
  };
  const next = data.assignments[0],
    nextTeam = team(next?.team_id),
    nextMatch = bundle.matches.find((m) => m.id === next?.match_id);
  const side = sideOf(next?.match_id, nextTeam?.id);
  const start = async (a: { team_id: string; match_id: string; id?: string } | undefined = next) => {
    if (!a) return;
    setBusy(true);
    try {
      const draft = await createDraft("match", a.team_id, a.match_id, a.id ?? null);
      router.push({ pathname: "/match/[id]", params: { id: draft.entry.id } });
    } catch (e) {
      Alert.alert("Could not start", friendlyError(e));
    } finally {
      setBusy(false);
    }
  };
  const statusLabel = data.toSend ? `${data.toSend} to send` : online ? "Online" : "Offline";
  const fill = side ? ALLIANCE_FILL[side] : theme.graphite;
  // Sized from the card's width, since auto-shrinking text collapses when the phone rotates.
  // Exact column widths: flexible ones keep their stacked width when the phone turns to landscape.
  const mainWidth = Math.floor(((contentWidth - 20) * 1.25) / 2.25);
  const cardWidth = (wide ? mainWidth : contentWidth) - 36;
  // A phone held sideways is short, so the start button moves beside the number to stay on screen.
  const besideHero = compactHeight && cardWidth > 300,
    heroWidth = besideHero ? cardWidth - 164 : cardWidth;
  const heroSize = Math.round(
    Math.min(compactHeight ? 64 : 88, heroWidth / (Math.max(3, nextTeam?.displayNumber.length ?? 4) * 0.66)),
  );
  const total = data.submitted + data.assignments.length;
  const tile = (title: string, done: number, of: number | null, onPress: () => void, left = false) => (
    <Pressable
      key={title}
      accessibilityRole="button"
      accessibilityLabel={
        of === null ? `${title}, ${done}` : `${title}, ${left ? `${of - done} left` : `${done} of ${of}`}`
      }
      onPress={onPress}
      style={({ pressed }) => ({
        flex: 1,
        minWidth: 0,
        padding: 14,
        gap: 4,
        borderRadius: 20,
        borderCurve: "continuous",
        backgroundColor: pressed ? theme.panel : theme.surface,
      })}
    >
      <Text maxFontSizeMultiplier={1.3} numberOfLines={1} style={{ color: theme.muted, fontSize: 14 }}>
        {title}
      </Text>
      <Text
        maxFontSizeMultiplier={1.3}
        numberOfLines={1}
        style={{
          color: theme.text,
          fontSize: 28,
          fontWeight: "700",
          letterSpacing: -0.6,
          fontVariant: ["tabular-nums"],
        }}
      >
        {left && of !== null ? of - done : done}
        {of === null ? null : (
          <Text style={{ color: theme.muted, fontSize: 15, fontWeight: "500", letterSpacing: 0 }}>
            {" "}
            {left ? "left" : `/ ${of}`}
          </Text>
        )}
      </Text>
      <View
        style={{
          height: 5,
          marginTop: 4,
          borderRadius: 3,
          backgroundColor: of === null ? "transparent" : theme.panel,
          overflow: "hidden",
        }}
      >
        <View
          style={{
            height: 5,
            width: `${of ? Math.min(100, Math.round((done / of) * 100)) : 0}%`,
            backgroundColor: of && done >= of ? theme.success : theme.accent,
            borderRadius: 3,
          }}
        />
      </View>
    </Pressable>
  );
  const overview = (
    <>
      <View style={{ flexDirection: "row", gap: 10 }}>
        {data.assignments.length
          ? tile("My matches", data.submitted, total, () => router.push("/(tabs)/schedule"), true)
          : tile("My reports", data.submittedAll, null, () =>
              router.push({ pathname: "/submissions", params: { scope: "mine", type: "match" } }),
            )}
        {tile("Pit", data.pit, bundle.teams.length, () => router.push("/pit"))}
        {tile("Pre-scout", data.pre, bundle.teams.length, () => router.push("/pre-scout"))}
      </View>
      {data.drafts || data.assignments.length ? (
        <List theme={theme}>
          {data.drafts ? (
            <ListRow
              theme={theme}
              title={`${data.drafts} unfinished draft${data.drafts === 1 ? "" : "s"}`}
              onPress={() => router.push("/outbox")}
            />
          ) : null}
          {data.assignments.length ? (
            <ListRow
              theme={theme}
              title="My submitted reports"
              tail={
                <Text style={{ color: theme.text, fontSize: 17, fontWeight: "700" }}>
                  {data.submittedAll}
                </Text>
              }
              onPress={() =>
                router.push({ pathname: "/submissions", params: { scope: "mine", type: "match" } })
              }
            />
          ) : null}
        </List>
      ) : null}
    </>
  );
  const upNext = data.onField;
  const matchList = (title: string, matches: typeof data.matches) =>
    matches.length ? (
      <View style={{ gap: 8 }}>
        <GroupLabel theme={theme}>{title}</GroupLabel>
        <List theme={theme}>
          {matches.map((m) => (
            <ListRow
              key={m.id}
              theme={theme}
              title={matchLabel(m)}
              tail={
                m.status === "played" ? (
                  <Text style={{ fontSize: 16, fontWeight: "700", fontVariant: ["tabular-nums"] }}>
                    <Text style={{ color: theme.red }}>{m.red_score ?? "–"}</Text>
                    <Text style={{ color: theme.muted, fontWeight: "400" }}>{"   "}</Text>
                    <Text style={{ color: theme.blue }}>{m.blue_score ?? "–"}</Text>
                  </Text>
                ) : (
                  <Text style={{ color: theme.muted, fontSize: 15 }}>
                    {m.scheduled_at
                      ? new Date(m.scheduled_at).toLocaleTimeString([], {
                          hour: "numeric",
                          minute: "2-digit",
                        })
                      : ""}
                  </Text>
                )
              }
              onPress={() => router.push({ pathname: "/(tabs)/schedule", params: { match: m.id } })}
            />
          ))}
        </List>
      </View>
    ) : null;
  /** Nothing is assigned, so show the robots about to play and let any of them be scouted. */
  const openField = (
    <View
      style={{
        backgroundColor: theme.surface,
        borderRadius: 24,
        borderCurve: "continuous",
        padding: 18,
        gap: 14,
      }}
    >
      {upNext ? (
        <>
          <View
            style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "baseline", gap: 8 }}
          >
            <Text style={{ color: theme.text, fontSize: 22, fontWeight: "700", letterSpacing: -0.4 }}>
              {matchLabel(upNext)}
            </Text>
            <Text style={{ color: theme.muted, fontSize: 15 }}>
              {upNext.scheduled_at
                ? new Date(upNext.scheduled_at).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })
                : "Up next"}
            </Text>
          </View>
          <Text style={{ color: theme.muted, fontSize: 15, marginTop: -8 }}>Tap a robot to scout it.</Text>
          <View style={{ gap: 8 }}>
            {(["red", "blue"] as const).map((a) => (
              <View key={a} style={{ flexDirection: "row", gap: 8 }}>
                {(a === "red" ? upNext.red_teams : upNext.blue_teams).map((id) => (
                  <Pressable
                    key={id}
                    accessibilityRole="button"
                    accessibilityLabel={`Scout ${team(id)?.displayNumber ?? "team"}, ${a} alliance`}
                    disabled={busy}
                    onPress={() => void start({ team_id: id, match_id: upNext.id })}
                    style={({ pressed }) => ({ flex: 1, opacity: busy ? 0.6 : pressed ? 0.8 : 1 })}
                  >
                    <TeamTag
                      label={team(id)?.displayNumber ?? "?"}
                      alliance={a}
                      size="lg"
                      theme={theme}
                      style={{ alignSelf: "stretch" }}
                    />
                  </Pressable>
                ))}
              </View>
            ))}
          </View>
        </>
      ) : (
        <>
          <Text style={{ color: theme.text, fontSize: 22, fontWeight: "700" }}>
            {data.matches.length ? "Every match is played" : "No schedule yet"}
          </Text>
          <Button
            title={data.matches.length ? "See all matches" : "Scout a match"}
            theme={theme}
            onPress={() => router.push("/(tabs)/schedule")}
          />
        </>
      )}
    </View>
  );
  // With nothing coming up or recent, the second column would be blank on a tablet.
  const overviewBeside = wide && data.assignments.length < 2 && !data.recent.length;
  return (
    <Screen topInset>
      <View
        style={{
          flexDirection: "row",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 10,
          paddingTop: 4,
        }}
      >
        <Text
          accessibilityRole="header"
          style={{
            color: theme.text,
            fontSize: 28,
            lineHeight: 34,
            fontWeight: "800",
            letterSpacing: -0.6,
            flexShrink: 1,
          }}
          maxFontSizeMultiplier={1.3}
          numberOfLines={2}
        >
          {bundle.event.name}
        </Text>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`${statusLabel}. Open outbox`}
          onPress={() => router.push("/outbox")}
          style={{
            backgroundColor: theme.surface,
            borderRadius: 20,
            paddingHorizontal: 12,
            minHeight: 44,
            justifyContent: "center",
          }}
        >
          <Status label={statusLabel} tone={data.toSend ? "warn" : online ? "ok" : "warn"} theme={theme} />
        </Pressable>
      </View>

      {data.matches.length ? (
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          style={{ flexGrow: 0, marginHorizontal: -4 }}
          ref={rail}
          onContentSizeChange={() => {
            if (!data.onField) rail.current?.scrollToEnd({ animated: false });
          }}
          contentContainerStyle={{ gap: 6, paddingHorizontal: 4 }}
        >
          {data.matches.map((m) => {
            const now = m === data.onField,
              played = m.status === "played",
              mine = data.mineMatches.has(m.id);
            return (
              <Pressable
                key={m.id}
                onLayout={
                  now
                    ? (e) =>
                        rail.current?.scrollTo({
                          x: Math.max(0, e.nativeEvent.layout.x - 70),
                          animated: false,
                        })
                    : undefined
                }
                accessibilityRole="button"
                accessibilityLabel={`${matchLabel(m)}${now ? ", next on the field" : ""}${mine ? ", you scout this match" : ""}`}
                onPress={() => router.push({ pathname: "/(tabs)/schedule", params: { match: m.id } })}
                style={{
                  minWidth: 52,
                  height: 44,
                  paddingHorizontal: 10,
                  borderRadius: 14,
                  alignItems: "center",
                  justifyContent: "center",
                  backgroundColor: now ? theme.text : theme.surface,
                  opacity: played ? 0.45 : 1,
                }}
              >
                <Text
                  maxFontSizeMultiplier={1.2}
                  numberOfLines={1}
                  style={{ color: now ? theme.bg : theme.text, fontSize: 16, fontWeight: "600" }}
                >
                  {shortMatchLabel(m)}
                </Text>
                {mine ? (
                  <View
                    style={{
                      position: "absolute",
                      bottom: 5,
                      width: 16,
                      height: 3,
                      borderRadius: 2,
                      backgroundColor: now ? theme.bg : theme.text,
                    }}
                  />
                ) : null}
              </Pressable>
            );
          })}
        </ScrollView>
      ) : null}

      <View style={{ flexDirection: wide ? "row" : "column", gap: wide ? 20 : 12, alignItems: "flex-start" }}>
        <View style={{ width: wide ? mainWidth : "100%", gap: 12 }}>
          {next && nextTeam && nextMatch ? (
            <View
              style={{
                backgroundColor: fill,
                borderRadius: 24,
                borderCurve: "continuous",
                padding: 18,
                gap: 14,
              }}
            >
              <View
                style={{
                  flexDirection: "row",
                  justifyContent: "space-between",
                  alignItems: "baseline",
                  gap: 8,
                }}
              >
                <Text
                  style={{ color: "#fff", fontSize: 22, fontWeight: "700", flexShrink: 1 }}
                  numberOfLines={1}
                >
                  {matchLabel(nextMatch)}
                </Text>
                {side ? (
                  <Text style={{ color: "rgba(255,255,255,.85)", fontSize: 15, fontWeight: "700" }}>
                    {side === "red" ? "Red alliance" : "Blue alliance"}
                  </Text>
                ) : null}
              </View>
              <View
                key={besideHero ? "row" : "stack"}
                style={{
                  flexDirection: besideHero ? "row" : "column",
                  alignItems: besideHero ? "center" : "stretch",
                  gap: 14,
                }}
              >
                <View
                  accessible
                  accessibilityLabel={`Team ${nextTeam.displayNumber}, ${nextTeam.name}`}
                  style={{ width: heroWidth }}
                >
                  <Text
                    maxFontSizeMultiplier={1}
                    numberOfLines={1}
                    style={{
                      color: "#fff",
                      fontSize: heroSize,
                      lineHeight: Math.round(heroSize * 1.1),
                      letterSpacing: -2,
                      fontWeight: "800",
                      includeFontPadding: false,
                    }}
                  >
                    {nextTeam.displayNumber}
                  </Text>
                  <Text numberOfLines={1} style={{ color: "rgba(255,255,255,.85)", fontSize: 17 }}>
                    {nextTeam.name}
                  </Text>
                </View>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Start scouting"
                  disabled={busy}
                  onPress={() => void start()}
                  style={({ pressed }) => ({
                    width: besideHero ? 150 : undefined,
                    minHeight: besideHero ? 72 : 56,
                    borderRadius: 14,
                    backgroundColor: "#fff",
                    alignItems: "center",
                    justifyContent: "center",
                    opacity: busy ? 0.6 : pressed ? 0.85 : 1,
                  })}
                >
                  <Text style={{ color: "#14171c", fontSize: 17, fontWeight: "800" }}>
                    {busy ? "Opening…" : "Start scouting"}
                  </Text>
                </Pressable>
              </View>
            </View>
          ) : (
            openField
          )}

          {overviewBeside ? null : overview}
        </View>

        <View style={{ width: wide ? contentWidth - mainWidth - 20 : "100%", gap: 12 }}>
          {overviewBeside ? overview : null}
          {data.assignments.length > 1 ? (
            <>
              <GroupLabel theme={theme}>Coming up</GroupLabel>
              <List theme={theme}>
                {data.assignments.slice(1, 6).map((a) => {
                  const t = team(a.team_id),
                    m = bundle.matches.find((x) => x.id === a.match_id);
                  return (
                    <ListRow
                      key={a.id}
                      theme={theme}
                      title={m ? matchLabel(m) : "Match"}
                      accessibilityLabel={`Scout ${t?.displayNumber} in ${m ? matchLabel(m) : "match"}`}
                      lead={
                        <TeamTag
                          label={t?.displayNumber ?? "?"}
                          alliance={sideOf(a.match_id, a.team_id)}
                          size="md"
                          theme={theme}
                          style={{ width: 80 }}
                        />
                      }
                      onPress={() => void start(a)}
                    />
                  );
                })}
              </List>
            </>
          ) : null}
          {data.assignments.length ? null : matchList("Next matches", data.after.slice(0, 4))}
          {data.recent.length ? (
            <>
              <GroupLabel theme={theme}>Recent</GroupLabel>
              <List theme={theme}>
                {data.recent.map((r) => {
                  const draft = r.entry.status === "draft";
                  return (
                    <ListRow
                      key={r.entry.id}
                      theme={theme}
                      title={
                        r.entry.entry_type === "pre_scout"
                          ? "Pre-scout"
                          : r.entry.entry_type === "pit"
                            ? "Pit"
                            : "Match"
                      }
                      accessibilityLabel={`Team ${team(r.entry.team_id)?.displayNumber ?? "unknown"}, ${r.entry.entry_type === "pre_scout" ? "pre-scout" : r.entry.entry_type === "pit" ? "pit" : "match"} report, ${draft ? "draft" : r.status === "synced" ? "sent" : "saved on this device"}`}
                      lead={
                        <TeamTag
                          label={team(r.entry.team_id)?.displayNumber ?? "?"}
                          size="md"
                          theme={theme}
                          style={{ width: 80 }}
                        />
                      }
                      tail={
                        <Status
                          label={draft ? "Draft" : r.status === "synced" ? "Sent" : "Saved"}
                          tone={draft ? "warn" : r.status === "synced" ? "ok" : "quiet"}
                          theme={theme}
                        />
                      }
                      onPress={() =>
                        router.push({ pathname: "/submission/[id]", params: { id: r.entry.id } })
                      }
                    />
                  );
                })}
              </List>
            </>
          ) : null}
          {matchList("Latest results", data.played.slice(-3).reverse())}
        </View>
      </View>
    </Screen>
  );
}
