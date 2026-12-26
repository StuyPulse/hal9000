import { friendlyError } from "../../core/friendly-error";
import React, { useEffect, useMemo, useRef, useState } from "react";
import { Pressable, View } from "react-native";
import { Text, TextInput } from "../../components/AppText";
import { useRouter } from "expo-router";
import type { Match, Palette, Team } from "../../core/types";
import { FIELD_ART } from "../../components/scouting-blocks/StartingSpotMap";
import { StrategyCanvas } from "../StrategyCanvas";
import { drawingQueue } from "../../core/strategy-sync";
import { getValue, putValue, removeValue } from "../../core/storage";
import { parseStrokes, type DrawStroke } from "../strategyDrawing";
import { AppIcon, Button, Card, Section, TeamTag, Dropdown } from "../../components/ui";
import { Notice, Screen, useFeatureApp } from "../common";
import { useLayout } from "../../components/layout";
import { formatStat, matchLabel, strategyMatchOrder, compareMatches } from "../stats";
import { type Analysis, useStatsByTeam } from "./analysis";
import { goTeam, SourceNotice } from "./shared";

/** Both alliances' expected score as one split bar, so the favourite is clear before reading any numbers. */
function ExpectedScore({
  theme,
  label,
  red,
  blue,
}: {
  theme: Palette;
  label: string;
  red: number | null;
  blue: number | null;
}) {
  if (red === null || blue === null || red + blue <= 0) return null;
  const number = (value: number, color: string) => (
    <Text
      maxFontSizeMultiplier={1.2}
      style={{ color, fontSize: 34, fontWeight: "800", letterSpacing: -1, fontVariant: ["tabular-nums"] }}
    >
      {Math.round(value)}
    </Text>
  );
  return (
    <View
      accessible
      accessibilityLabel={`${label}: red ${Math.round(red)}, blue ${Math.round(blue)}`}
      style={{
        backgroundColor: theme.surface,
        borderRadius: 20,
        borderCurve: "continuous",
        padding: 16,
        gap: 8,
      }}
    >
      <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
        {number(red, theme.red)}
        <Text
          maxFontSizeMultiplier={1.3}
          style={{
            color: theme.muted,
            fontSize: 15,
            fontWeight: "500",
            flexShrink: 1,
            textAlign: "center",
            paddingHorizontal: 8,
          }}
        >
          {label}
        </Text>
        {number(blue, theme.blue)}
      </View>
      <View style={{ flexDirection: "row", gap: 3, height: 10 }}>
        <View style={{ flex: Math.max(red, 0.01), borderRadius: 5, backgroundColor: theme.red }} />
        <View style={{ flex: Math.max(blue, 0.01), borderRadius: 5, backgroundColor: theme.blue }} />
      </View>
    </View>
  );
}

export function MatchStrategyView({ analysis, theme }: { analysis: Analysis; theme: Palette }) {
  const { wide } = useLayout();
  const router = useRouter();
  const app = useFeatureApp();
  const saved = useMemo(() => {
    const mine = (analysis.bundle.strategyDrawings ?? []).find((item) => item.user_id === app.viewer?.userId);
    return parseStrokes(mine?.strokes);
  }, [analysis.bundle.strategyDrawings, app.viewer?.userId]);
  const [strokes, setStrokes] = useState<DrawStroke[]>(saved);
  const [flipped, setFlipped] = useState(false);
  const [lineupOpen, setLineupOpen] = useState(false);
  const [savingDrawing, setSavingDrawing] = useState(false);
  const [drawingNotice, setDrawingNotice] = useState<{ text: string; error: boolean } | null>(null);
  const [dirtyDrawing, setDirtyDrawing] = useState(false);
  const [pendingUpload, setPendingUpload] = useState(false);
  const [draftLoaded, setDraftLoaded] = useState(false);
  const dirtyRef = useRef(false);
  const strokingRef = useRef(false);
  const latestSketch = useRef<DrawStroke[]>(saved);
  const sketchRevision = useRef(0);
  const draftWrites = useRef(Promise.resolve());
  const draftKey = `strategy-sketch:${analysis.bundle.event.id}:${app.viewer?.userId}`;
  useEffect(() => {
    let active = true;
    // Event/user changed: never carry the previous event's strokes or dirty flag across the boundary.
    dirtyRef.current = false;
    sketchRevision.current += 1;
    setDraftLoaded(false);
    setDirtyDrawing(false);
    setDrawingNotice(null);
    setPendingUpload(false);
    latestSketch.current = parseStrokes(
      (analysis.bundle.strategyDrawings ?? []).find((item) => item.user_id === app.viewer?.userId)?.strokes,
    );
    setStrokes(latestSketch.current);
    void getValue<DrawStroke[]>(analysis.bundle.scope, "working-sketch", draftKey).then((draft) => {
      if (!active) return;
      if (draft) {
        latestSketch.current = parseStrokes(draft);
        setStrokes(latestSketch.current);
        setDirtyDrawing(true);
        dirtyRef.current = true;
      }
      setDraftLoaded(true);
    });
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [analysis.bundle.scope, draftKey]);
  useEffect(() => {
    if (draftLoaded && !dirtyRef.current) {
      latestSketch.current = saved;
      setStrokes(saved);
    }
  }, [saved, draftLoaded]);
  function persistSketch(next: DrawStroke[]) {
    const scope = analysis.bundle.scope;
    draftWrites.current = draftWrites.current
      .catch(() => {})
      .then(() => putValue(scope, "working-sketch", draftKey, next));
    void draftWrites.current.catch((error) =>
      setDrawingNotice({ text: `Could not retain this sketch: ${friendlyError(error)}`, error: true }),
    );
  }
  function changeSketch(next: DrawStroke[]) {
    sketchRevision.current += 1;
    dirtyRef.current = true;
    latestSketch.current = next;
    setStrokes(next);
    setDirtyDrawing(true);
    setDrawingNotice(null);
    // While a finger is down the canvas reports every pan update; persist once when the stroke ends.
    if (!strokingRef.current) persistSketch(next);
  }
  function drawingChange(active: boolean) {
    strokingRef.current = active;
    setDrawing(active);
    if (!active && dirtyRef.current) persistSketch(latestSketch.current);
  }
  const writeDrawing = app.saveStrategyDrawing;
  async function saveDrawing() {
    if (!writeDrawing) return;
    setSavingDrawing(true);
    setDrawingNotice(null);
    const revision = sketchRevision.current;
    try {
      await writeDrawing(strokes);
      await draftWrites.current;
      if (revision === sketchRevision.current) {
        await removeValue(analysis.bundle.scope, "working-sketch", draftKey);
        dirtyRef.current = false;
        setDirtyDrawing(false);
      }
      // The context resolves once the drawing is safe on this device; ask the queue whether the upload finished.
      const waiting =
        analysis.bundle.scope && !app.viewer?.demo
          ? (await drawingQueue(analysis.bundle.scope).pending()).some(
              (item) => item.event_id === analysis.bundle.event.id,
            )
          : false;
      setPendingUpload(waiting);
      setDrawingNotice({
        text: waiting
          ? "Drawing saved on this device. It will upload when the connection allows."
          : "Drawing saved.",
        error: false,
      });
    } catch (error) {
      setDrawingNotice({ text: friendlyError(error, "Could not save the drawing."), error: true });
    } finally {
      setSavingDrawing(false);
    }
  }
  const stats = useStatsByTeam(analysis, "auto");
  const [now, setNow] = useState(Date.now);
  const [observedAt, setObservedAt] = useState<Record<string, number>>({});
  const previousStatuses = useRef(new Map(analysis.bundle.matches.map((match) => [match.id, match.status])));
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 30000);
    return () => clearInterval(timer);
  }, []);
  useEffect(() => {
    const newlyPlayed = analysis.bundle.matches.filter(
      (match) => match.status === "played" && previousStatuses.current.get(match.id) !== "played",
    );
    if (newlyPlayed.length)
      setObservedAt((current) => ({
        ...current,
        ...Object.fromEntries(newlyPlayed.map((match) => [match.id, Date.now()])),
      }));
    previousStatuses.current = new Map(analysis.bundle.matches.map((match) => [match.id, match.status]));
  }, [analysis.bundle.matches]);
  const matches = useMemo(
    () => strategyMatchOrder(analysis.bundle.matches, observedAt, now),
    [analysis.bundle.matches, observedAt, now],
  );
  const [matchId, setMatchId] = useState<string | null>(matches[0]?.id ?? null);
  const [manual, setManual] = useState<string[]>(() => {
    const first = matches[0];
    return [0, 1, 2]
      .map((index) => analysis.teamsById.get(first?.red_teams[index] ?? "")?.displayNumber ?? "")
      .concat(
        [0, 1, 2].map((index) => analysis.teamsById.get(first?.blue_teams[index] ?? "")?.displayNumber ?? ""),
      );
  });
  const [overrides, setOverrides] = useState<string[] | null>(null);
  const [error, setError] = useState("");
  const [drawing, setDrawing] = useState(false);

  const selected = matches.find((match) => match.id === matchId);
  const label = (match: Match) => matchLabel(match);
  const lineup = (match: Match) =>
    `${match.red_teams.map((id) => analysis.teamsById.get(id)?.displayNumber ?? "—").join(" ")} vs ${match.blue_teams.map((id) => analysis.teamsById.get(id)?.displayNumber ?? "—").join(" ")}`;
  const slotIds = (match: Match | undefined) =>
    [0, 1, 2].map((i) => match?.red_teams[i] ?? "").concat([0, 1, 2].map((i) => match?.blue_teams[i] ?? ""));
  const effective = overrides ?? slotIds(selected);

  function chooseMatch(match: Match) {
    setMatchId(match.id);
    setOverrides(null);
    setError("");
    setManual(slotIds(match).map((id) => analysis.teamsById.get(id)?.displayNumber ?? ""));
  }
  /** Previous or next match in playing order. */
  const step = (by: 1 | -1) => {
    const order = [...matches].sort(compareMatches);
    const to = selected ? order[order.indexOf(selected) + by] : undefined;
    return (
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={by > 0 ? "Next match" : "Previous match"}
        accessibilityState={{ disabled: !to }}
        disabled={!to}
        onPress={() => to && chooseMatch(to)}
        style={({ pressed }) => ({
          width: 48,
          minHeight: 48,
          borderRadius: 14,
          borderCurve: "continuous",
          alignItems: "center",
          justifyContent: "center",
          backgroundColor: pressed ? theme.panel : theme.surface,
          opacity: to ? 1 : 0.4,
          transform: [{ rotate: by > 0 ? "0deg" : "180deg" }],
        })}
      >
        <AppIcon name="chevron" color={theme.text} size={20} />
      </Pressable>
    );
  };
  function applyLineup() {
    const byLabel = new Map<string, Team>();
    for (const team of analysis.bundle.teams) {
      byLabel.set(String(team.number).toLowerCase(), team);
      byLabel.set(team.displayNumber.toLowerCase(), team);
    }
    const picked: string[] = [];
    for (const input of manual) {
      const team = byLabel.get(input.trim().toLowerCase());
      if (!team) {
        setError(`Team ${input.trim() || "—"} is not in this event.`);
        return;
      }
      picked.push(team.id);
    }
    if (new Set(picked).size !== picked.length) {
      setError("Each robot in the lineup must be different.");
      return;
    }
    setError("");
    setOverrides(picked);
  }

  /** Sum of every phase average for one side, or null when none of its teams were scouted. */
  const expected = (from: number) => {
    const known = effective.slice(from, from + 3).flatMap((id) => {
      const value = stats.get(id);
      return value?.matches ? [value] : [];
    });
    return known.length
      ? known.reduce(
          (sum, value) =>
            sum +
            analysis.season.stats.alliance.phases.reduce((part, phase) => part + (value[phase.avg] ?? 0), 0),
          0,
        )
      : null;
  };
  const alliance = (name: "Red" | "Blue", ids: string[]) => {
    const teams = ids.map((id) => analysis.teamsById.get(id)).filter((team): team is Team => Boolean(team));
    const { phases } = analysis.season.stats.alliance;
    const scouted = teams.some((team) => (stats.get(team.id)?.matches ?? 0) > 0);
    // A dash, not zero: nobody scouted is not the same as scoring nothing.
    const total = (id: string) =>
      scouted
        ? formatStat(
            teams.reduce((sum, team) => sum + ((stats.get(team.id) ?? analysis.noStats)[id] ?? 0), 0),
          )
        : "—";
    return (
      <Card theme={theme} style={{ gap: 4, flex: wide ? 1 : undefined }}>
        <Text
          accessibilityRole="header"
          style={{ color: name === "Red" ? theme.red : theme.blue, fontSize: 17, fontWeight: "700" }}
        >
          {name} alliance{teams.length < 3 ? ` · ${teams.length} of 3 teams` : ""}
        </Text>
        <View style={{ flexDirection: "row", gap: 12, paddingBottom: 8 }}>
          {phases.map((phase) => (
            <View
              key={phase.label}
              accessible
              accessibilityLabel={`${name} ${phase.label} average ${total(phase.avg)}, peak ${total(phase.peak)}`}
              style={{ flex: 1 }}
            >
              <Text style={{ color: theme.text, fontSize: 24, lineHeight: 34, fontWeight: "700" }}>
                {total(phase.avg)}
              </Text>
              <Text style={{ color: theme.muted, fontSize: 13 }}>
                {phase.label} average{scouted ? ` · peak ${total(phase.peak)}` : ""}
              </Text>
            </View>
          ))}
        </View>
        {teams.map((team) => {
          const value = stats.get(team.id) ?? analysis.noStats;
          const basis = analysis.playedQualification.has(team.id) ? "competitive" : "practice";
          return (
            <Pressable
              key={team.id}
              accessibilityRole="button"
              accessibilityLabel={`Open team ${team.displayNumber}`}
              onPress={() => goTeam(router, team.id)}
              style={{
                minHeight: 60,
                flexDirection: "row",
                alignItems: "center",
                gap: 12,
                borderTopWidth: 1,
                borderColor: theme.line,
              }}
            >
              <TeamTag
                theme={theme}
                label={team.displayNumber}
                alliance={name === "Red" ? "red" : "blue"}
                size="md"
                style={{ width: 80 }}
              />
              <View style={{ flex: 1, gap: 2 }}>
                <Text numberOfLines={1} style={{ color: theme.text, fontWeight: "600", fontSize: 16 }}>
                  {team.name}
                </Text>
                <Text style={{ color: theme.muted, fontSize: 13 }}>
                  {value.matches
                    ? `${phases.map((phase) => `${phase.label} ${formatStat(value[phase.avg])}`).join(" · ")} · ${value.matches} match${value.matches === 1 ? "" : "es"}${basis === "practice" ? " (practice)" : ""}`
                    : "Not scouted yet"}
                </Text>
              </View>
            </Pressable>
          );
        })}
      </Card>
    );
  };

  return (
    <Screen theme={theme} scrollEnabled={!drawing}>
      <SourceNotice theme={theme} analysis={analysis} />
      {matches.length ? (
        <View style={{ flexDirection: "row", gap: 8 }}>
          {step(-1)}
          <Dropdown
            theme={theme}
            label="Match"
            style={{ flex: 1, minHeight: 48 }}
            options={matches.map((match) => [match.id, `${label(match)}   ${lineup(match)}`] as const)}
            current={selected ? label(selected) : undefined}
            value={matchId ?? ""}
            onChange={(id) => {
              const match = matches.find((item) => item.id === id);
              if (match) chooseMatch(match);
            }}
          />
          {step(1)}
        </View>
      ) : null}
      {!matches.length ? <Notice theme={theme}>No matches are downloaded for this event.</Notice> : null}

      {draftLoaded ? (
        <>
          <Pressable
            accessibilityRole="button"
            accessibilityState={{ expanded: lineupOpen || Boolean(overrides) }}
            onPress={() => setLineupOpen((open) => !open)}
            style={{
              minHeight: 48,
              flexDirection: "row",
              alignItems: "center",
              justifyContent: "space-between",
            }}
          >
            <Text style={{ color: theme.tint, fontWeight: "700", fontSize: 15 }}>
              {overrides ? "Custom lineup" : "Edit lineup"}
            </Text>
            <View style={{ transform: [{ rotate: lineupOpen || overrides ? "-90deg" : "90deg" }] }}>
              <AppIcon name="chevron" color={theme.muted} size={18} />
            </View>
          </Pressable>
          {lineupOpen || overrides ? (
            <Section theme={theme}>
              <View style={{ flexDirection: "row", gap: 8 }}>
                {[0, 1, 2].map((i) => (
                  <TextInput
                    key={`r${i}`}
                    accessibilityLabel={`Red alliance team ${i + 1}`}
                    value={manual[i]}
                    onChangeText={(text) =>
                      setManual((current) =>
                        current.map((item, index) => (index === i ? text.replace(/[^0-9a-z]/gi, "") : item)),
                      )
                    }
                    maxLength={8}
                    placeholder={`R${i + 1}`}
                    placeholderTextColor={theme.muted}
                    autoCapitalize="characters"
                    style={{
                      flex: 1,
                      minHeight: 52,
                      borderWidth: 2,
                      borderColor: theme.red,
                      borderRadius: 12,
                      textAlign: "center",
                      color: theme.text,
                      backgroundColor: theme.surface,
                      fontSize: 17,
                    }}
                  />
                ))}
              </View>
              <View style={{ flexDirection: "row", gap: 8 }}>
                {[3, 4, 5].map((i) => (
                  <TextInput
                    key={`b${i}`}
                    accessibilityLabel={`Blue alliance team ${i - 2}`}
                    value={manual[i]}
                    onChangeText={(text) =>
                      setManual((current) =>
                        current.map((item, index) => (index === i ? text.replace(/[^0-9a-z]/gi, "") : item)),
                      )
                    }
                    maxLength={8}
                    placeholder={`B${i - 2}`}
                    placeholderTextColor={theme.muted}
                    autoCapitalize="characters"
                    style={{
                      flex: 1,
                      minHeight: 52,
                      borderWidth: 2,
                      borderColor: theme.blue,
                      borderRadius: 12,
                      textAlign: "center",
                      color: theme.text,
                      backgroundColor: theme.surface,
                      fontSize: 17,
                    }}
                  />
                ))}
              </View>
              {error ? (
                <Notice theme={theme} tone="danger">
                  {error}
                </Notice>
              ) : null}
              <View style={{ flexDirection: "row", gap: 10 }}>
                <Button theme={theme} title="Use lineup" onPress={applyLineup} style={{ flex: 1 }} />
                {overrides ? (
                  <Button
                    theme={theme}
                    secondary
                    title="Use scheduled"
                    onPress={() => {
                      setOverrides(null);
                      setError("");
                      setManual(
                        slotIds(selected).map((id) => analysis.teamsById.get(id)?.displayNumber ?? ""),
                      );
                    }}
                    style={{ flex: 1 }}
                  />
                ) : null}
              </View>
            </Section>
          ) : null}
          <ExpectedScore
            theme={theme}
            label={analysis.season.stats.alliance.expectedLabel}
            red={expected(0)}
            blue={expected(3)}
          />
          <View style={{ flexDirection: wide ? "row" : "column", gap: 12 }}>
            {alliance("Red", effective.slice(0, 3).filter(Boolean))}
            {alliance("Blue", effective.slice(3).filter(Boolean))}
          </View>

          <Section theme={theme} title="Strategy drawing">
            <StrategyCanvas
              theme={theme}
              strokes={strokes}
              flipped={flipped}
              onChange={changeSketch}
              fieldArt={FIELD_ART[analysis.season.fieldArt.file]}
              onDrawingChange={drawingChange}
            />
            <View style={{ flexDirection: "row", gap: 10 }}>
              <Button
                theme={theme}
                secondary
                title={flipped ? "Alliance view: flipped" : "Flip alliance view"}
                onPress={() => setFlipped((value) => !value)}
                style={{ flex: 1 }}
              />
              <Button
                theme={theme}
                title={savingDrawing ? "Saving…" : dirtyDrawing ? "Save drawing" : "Saved"}
                disabled={!writeDrawing || savingDrawing || !dirtyDrawing}
                onPress={() => {
                  void saveDrawing();
                }}
                style={{ flex: 1 }}
              />
            </View>
            {!app.online ? (
              <Notice theme={theme}>Offline · will upload when connected</Notice>
            ) : pendingUpload ? (
              <Notice theme={theme} tone="warning">
                Waiting to upload
              </Notice>
            ) : null}
            {drawingNotice ? (
              <Notice theme={theme} tone={drawingNotice.error ? "danger" : "success"}>
                {drawingNotice.text}
              </Notice>
            ) : null}
          </Section>
        </>
      ) : null}
    </Screen>
  );
}
