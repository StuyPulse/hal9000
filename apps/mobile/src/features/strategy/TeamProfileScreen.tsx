import { friendlyError } from "../../core/friendly-error";
import {
  DRIVETRAINS,
  combineReports,
  seasonForForm,
  startingSpotLabel,
  summarizeExtraAnswers,
} from "@wildcard/shared/src/seasons";
import React, { useState } from "react";
import { Linking, Pressable, ScrollView, View, useWindowDimensions } from "react-native";
import { shortDateTime } from "../../core/format-date";
import { Text } from "../../components/AppText";
import { useRouter } from "expo-router";
import type { NativeEntry } from "../../core/types";
import { type ScoredMatch, Badge, Notice, Screen, useFeatureApp } from "../common";
import { eventEntries } from "../../core/report-overlay";
import { MetricChart } from "../MetricChart";
import { Button, Card, Choice, DISPLAY_BOLD, Section, TeamTag, fitNumber } from "../../components/ui";
import { useLayout } from "../../components/layout";
import {
  breakageIssues,
  compareMatches,
  formatStat,
  manualMatchLabel,
  matchLabel,
  matchOutcome,
  matchReportKey,
  officialForTeam,
  shortMatchLabel,
  teamRecord,
  record as asRecord,
  isCompetitiveEntry,
  selectedMatchReportEntries,
} from "../stats";
import { useAnalysis, teamStats, matchEntries } from "./analysis";
import { NoEvent, SourceNotice, Tabs } from "./shared";
import { PhotoPager } from "./PhotoPager";
import { PayloadList } from "./PayloadList";

export function TeamProfileScreen({ teamId }: { teamId: string }) {
  const { wide } = useLayout();
  const { width, fontScale } = useWindowDimensions();
  const app = useFeatureApp();
  const { theme } = app;
  const router = useRouter();
  const analysis = useAnalysis();
  const [scope, setScope] = useState<"competitive" | "practice" | "all">("competitive");
  const [openMatch, setOpenMatch] = useState<string | null>(null);
  const [photoIndex, setPhotoIndex] = useState(0);
  const [editRobot, setEditRobot] = useState(false);
  const [robotNotice, setRobotNotice] = useState<{ text: string; error: boolean } | null>(null);
  const [sourceBusy, setSourceBusy] = useState<string | null>(null);
  const [sourceNotice, setSourceNotice] = useState<{ text: string; error: boolean } | null>(null);
  const [chartMetrics, setChartMetrics] = useState<string[] | null>(null);
  if (!analysis) return <NoEvent theme={theme} />;
  const { season } = analysis;
  const shownMetrics = chartMetrics ?? season.stats.timeline.defaultSeries;
  const team = analysis.teamsById.get(teamId);
  if (!team)
    return (
      <Screen theme={theme}>
        <Notice theme={theme} tone="warning">
          That team is not part of the downloaded event.
        </Notice>
      </Screen>
    );

  const value = teamStats(analysis, teamId, "competitive");
  const mine = matchEntries(analysis).filter((entry) => entry.team_id === teamId);
  const sources = analysis.bundle.reportSources.filter((source) => source.team_id === teamId);

  // Timeline: scheduled matches the team plays, then manual reports with no scheduled slot.
  type Slot = {
    key: string;
    label: string;
    short: string;
    type: string;
    alliance: "red" | "blue" | null;
    status: string;
    order: number;
    reports: NativeEntry[];
    outcome?: "win" | "loss" | "tie" | "pending";
    score?: string;
  };
  const slots: Slot[] = [];
  const byKey = new Map<string, NativeEntry[]>();
  mine.forEach((entry, index) => {
    const key = matchReportKey(entry, index);
    byKey.set(key, [...(byKey.get(key) ?? []), entry]);
  });
  for (const match of analysis.bundle.matches.filter((item) =>
    [...item.red_teams, ...item.blue_teams].includes(teamId),
  )) {
    const key = `scheduled:${match.id}`;
    const result = matchOutcome(match as ScoredMatch, teamId);
    slots.push({
      key,
      label: matchLabel(match),
      short: shortMatchLabel(match),
      type: match.match_type,
      alliance: match.red_teams.includes(teamId) ? "red" : "blue",
      status: match.status,
      order: 0,
      reports: byKey.get(key) ?? [],
      outcome: result.outcome,
      score: result.score,
    });
    byKey.delete(key);
  }
  slots.sort(
    (a, b) =>
      analysis.matchesById.size &&
      compareMatches(
        analysis.bundle.matches.find((match) => `scheduled:${match.id}` === a.key) ?? {
          match_number: 0,
          match_type: a.type,
        },
        analysis.bundle.matches.find((match) => `scheduled:${match.id}` === b.key) ?? {
          match_number: 0,
          match_type: b.type,
        },
      ),
  );
  for (const [key, reports] of byKey) {
    const manual = asRecord(reports[0].payload.manual_match);
    const stage = typeof manual.stage === "string" ? manual.stage.trim().toLowerCase() : "other";
    slots.push({
      key,
      label: manualMatchLabel(manual),
      short: manualMatchLabel(manual)
        .replace("Qualification ", "Q")
        .replace("Practice ", "P")
        .replace("Semifinal ", "SF")
        .replace("Final ", "F"),
      type:
        stage === "qualification" || stage === "practice"
          ? stage
          : ["quarterfinal", "semifinal", "final", "playoff"].includes(stage)
            ? "playoff"
            : "other",
      alliance: manual.alliance === "blue" ? "blue" : manual.alliance === "red" ? "red" : null,
      status: "manual",
      order: 1,
      reports,
    });
  }
  const round = (slot: Slot) =>
    slot.type === "practice"
      ? 0
      : slot.type === "qualification"
        ? 1
        : slot.label.startsWith("Semifinal")
          ? 3
          : slot.label.startsWith("Final")
            ? 4
            : slot.label.startsWith("Tiebreaker")
              ? 5
              : slot.type === "playoff"
                ? 2
                : 6;
  slots.sort((a, b) => round(a) - round(b) || a.label.localeCompare(b.label, undefined, { numeric: true }));
  const visibleSlots = slots.filter(
    (slot) =>
      scope === "all" ||
      (scope === "practice"
        ? slot.type === "practice"
        : slot.type === "qualification" || slot.type === "playoff"),
  );
  const timelineMetrics = season.stats.timeline.series;
  /** The counted reports of a match combined; null when nobody scouted it. */
  const slotValues = (slot: Slot) => {
    const reports = selectedMatchReportEntries(slot.reports, sources);
    return reports.length
      ? combineReports(
          season,
          reports.map((report) => report.payload),
        )
      : null;
  };

  const entriesFor = (kind: "pit" | "pre_scout") =>
    eventEntries(analysis.bundle, app.records).filter(
      (entry) => entry.entry_type === kind && entry.team_id === teamId && entry.status === "submitted",
    );
  const pit = entriesFor("pit");
  const pre = entriesFor("pre_scout");
  const localPhotos = app.photos.filter((photo) => photo.team_id === teamId);
  const localPhotoIds = new Set(localPhotos.map((photo) => photo.id));
  // An uploaded photo is both on this phone and in the bundle under the same id; show it once (like app/photos.tsx).
  const photos = [
    ...localPhotos.map((photo) => ({
      id: photo.id,
      uri: photo.localUri,
      pending: photo.status !== "synced",
    })),
    ...analysis.bundle.photos
      .filter(
        (photo) =>
          photo.team_id === teamId && !localPhotoIds.has(photo.id) && (photo.signedUrl || photo.localUri),
      )
      .map((photo) => ({ id: photo.id, uri: (photo.localUri ?? photo.signedUrl)!, pending: false })),
  ];
  const scoredMatches = analysis.bundle.matches.filter((match) =>
    [...match.red_teams, ...match.blue_teams].includes(teamId),
  ) as ScoredMatch[];
  const playedMatches = scoredMatches.filter(
    (match) => match.status === "played" && match.match_type !== "practice",
  );
  const record = teamRecord(scoredMatches, teamId);
  const tbaTeam = officialForTeam(analysis.bundle.official, team.number, team.displayNumber);
  const robot = analysis.bundle.robotProfiles[teamId];
  const current = photos[Math.min(photoIndex, Math.max(0, photos.length - 1))];
  const drivetrain = typeof robot?.drivetrain_type === "string" ? robot.drivetrain_type : null;
  const shooter = typeof robot?.shooter_type === "string" ? robot.shooter_type : null;
  // Any organization member may edit; the server route and database policy are the real gate.
  const canEditRobot = typeof app.saveRobotProfile === "function" && Boolean(app.viewer);
  async function saveRobot(next: { drivetrain_type: string | null; shooter_type: string | null }) {
    if (!app.saveRobotProfile) return;
    setRobotNotice(null);
    try {
      await app.saveRobotProfile(teamId, next);
      setRobotNotice({ text: "Robot profile saved.", error: false });
    } catch (error) {
      setRobotNotice({ text: friendlyError(error, "Could not save the robot profile."), error: true });
    }
  }

  const cards = season.stats.appTiles(value);
  // The same reports the numbers above come from.
  const extraAnswers = summarizeExtraAnswers(
    selectedMatchReportEntries(
      mine.filter((entry) => isCompetitiveEntry(entry, analysis.matchTypes)),
      sources,
    ).map((entry) => entry.payload),
  );
  const headlines = cards.filter((card) => card.headline);
  // Screen edges and card padding are 16 on each side.
  const headlineRoom = (width - 32) / Math.max(headlines.length, 1) - 32;
  const facts: { label: string; value: string; detail: string }[] = [
    ...cards.filter((card) => !card.headline),
    {
      label: "Scouted matches",
      value: String(value.matches),
      detail: value.entries ? `${value.entries} report${value.entries === 1 ? "" : "s"}` : "",
    },
    {
      label: "TBA rank",
      value: tbaTeam.rank ? `#${tbaTeam.rank}` : "—",
      detail: tbaTeam.record
        ? `${tbaTeam.record} record${tbaTeam.opr !== null ? ` · OPR ${formatStat(tbaTeam.opr)}` : ""}`
        : analysis.bundle.official?.apiError
          ? "Not available"
          : "Not published",
    },
    {
      label: "Official record",
      value: `${record.wins}-${record.losses}-${record.ties}`,
      detail: "Wins, losses, ties",
    },
    ...season.stats.officialTiles(
      season.stats.officialStats({ matches: playedMatches, teamId, sort: tbaTeam.sort }),
    ),
    ...extraAnswers,
  ];

  return (
    <Screen theme={theme}>
      <View
        accessible
        accessibilityRole="header"
        accessibilityLabel={`Team ${team.displayNumber}, ${team.name}`}
        style={{ flexDirection: "row", alignItems: "center", gap: 14 }}
      >
        <TeamTag theme={theme} label={team.displayNumber} size="lg" />
        <Text
          numberOfLines={2}
          style={{ flex: 1, color: theme.text, fontSize: 28, lineHeight: 32, fontFamily: DISPLAY_BOLD }}
        >
          {team.name}
        </Text>
      </View>
      {team.displayNumber !== String(team.number) ? (
        <Text style={{ color: theme.muted }}>Team {team.number}</Text>
      ) : null}

      {current ? (
        <View style={{ gap: 8 }}>
          <PhotoPager
            theme={theme}
            photos={photos}
            label={`Team ${team.displayNumber} robot photo`}
            index={photoIndex}
            onIndex={setPhotoIndex}
          />
          {current.pending ? <Badge theme={theme} tone="warning" text="Photo not uploaded yet" /> : null}
        </View>
      ) : null}

      <SourceNotice theme={theme} analysis={analysis} />

      {/* What it scores and whether it holds up come first; everything else is a list to look things up in. */}
      <Card theme={theme} style={{ padding: 0, gap: 0 }}>
        <View style={{ flexDirection: "row" }}>
          {headlines.map((card, index) => (
            <View
              key={card.label}
              accessible
              accessibilityLabel={`${card.label}: ${card.value}. ${card.detail}`}
              style={{
                flex: 1,
                minWidth: 0,
                padding: 16,
                gap: 2,
                borderLeftWidth: index ? 1 : 0,
                borderColor: theme.line,
              }}
            >
              <Text style={{ color: theme.muted, fontSize: 14, fontWeight: "600" }}>{card.label}</Text>
              <Text
                numberOfLines={1}
                style={{
                  color: card.warn ? theme.warning : theme.text,
                  fontSize: fitNumber(52, card.value, headlineRoom, fontScale),
                  lineHeight: 58,
                  fontFamily: DISPLAY_BOLD,
                }}
              >
                {card.value}
              </Text>
              <Text style={{ color: theme.muted, fontSize: 13 }}>{card.detail}</Text>
            </View>
          ))}
        </View>
        <View style={{ flexDirection: wide ? "row" : "column", flexWrap: "wrap" }}>
          {facts.map((fact) => (
            <View
              key={fact.label}
              accessible
              accessibilityLabel={`${fact.label}: ${fact.value}. ${fact.detail}`}
              style={{
                width: wide ? "50%" : "100%",
                flexDirection: "row",
                alignItems: "center",
                gap: 12,
                minHeight: 52,
                paddingHorizontal: 16,
                paddingVertical: 8,
                borderTopWidth: 1,
                borderColor: theme.line,
              }}
            >
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={{ color: theme.text, fontSize: 15, fontWeight: "600" }}>{fact.label}</Text>
                {fact.detail ? <Text style={{ color: theme.muted, fontSize: 13 }}>{fact.detail}</Text> : null}
              </View>
              <Text
                style={{
                  flexShrink: 1,
                  maxWidth: "50%",
                  color: theme.text,
                  fontSize: 24,
                  lineHeight: 28,
                  textAlign: "right",
                  fontFamily: DISPLAY_BOLD,
                }}
              >
                {fact.value}
              </Text>
            </View>
          ))}
        </View>
      </Card>

      <Section theme={theme} title="Robot">
        <Card theme={theme}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
            {[
              ["Drivetrain", drivetrain],
              [season.robotMechanism.label, shooter],
            ].map(([label, current]) => (
              <View key={label} style={{ flex: 1, gap: 2 }}>
                <Text style={{ color: theme.muted, fontSize: 12, fontWeight: "600" }}>{label}</Text>
                <Text style={{ color: current ? theme.text : theme.muted, fontSize: 16, fontWeight: "600" }}>
                  {current ?? "Unknown"}
                </Text>
              </View>
            ))}
            {canEditRobot ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={editRobot ? "Finish editing robot" : "Edit robot"}
                accessibilityState={{ expanded: editRobot }}
                onPress={() => setEditRobot((open) => !open)}
                style={({ pressed }) => ({
                  minHeight: 44,
                  paddingHorizontal: 16,
                  borderRadius: 12,
                  justifyContent: "center",
                  backgroundColor: theme.panel,
                  opacity: pressed ? 0.8 : 1,
                })}
              >
                <Text style={{ color: theme.text, fontWeight: "700", fontSize: 15 }}>
                  {editRobot ? "Done" : "Edit"}
                </Text>
              </Pressable>
            ) : null}
          </View>
          {canEditRobot && editRobot ? (
            <>
              <Text style={{ color: theme.text, fontWeight: "600" }}>Drivetrain</Text>
              <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
                {["", ...DRIVETRAINS].map((option) => (
                  <Choice
                    key={option || "unknown"}
                    theme={theme}
                    label={option || "Unknown"}
                    selected={(drivetrain ?? "") === option}
                    onPress={() => void saveRobot({ drivetrain_type: option || null, shooter_type: shooter })}
                  />
                ))}
              </View>
              <Text style={{ color: theme.text, fontWeight: "600" }}>{season.robotMechanism.label}</Text>
              <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
                {["", ...season.robotMechanism.options].map((option) => (
                  <Choice
                    key={option || "unknown"}
                    theme={theme}
                    label={option || "Unknown"}
                    selected={(shooter ?? "") === option}
                    onPress={() =>
                      void saveRobot({ drivetrain_type: drivetrain, shooter_type: option || null })
                    }
                  />
                ))}
              </View>
              {robotNotice ? (
                <Notice theme={theme} tone={robotNotice.error ? "danger" : "success"}>
                  {robotNotice.text}
                </Notice>
              ) : null}
            </>
          ) : null}
        </Card>
      </Section>

      <Section theme={theme} title="Match timeline">
        <Tabs
          theme={theme}
          value={scope}
          onChange={(id) => {
            setScope(id as typeof scope);
            setOpenMatch(null);
          }}
          items={[
            { id: "competitive", label: "Qualifications + playoffs" },
            { id: "practice", label: "Practice" },
            { id: "all", label: "All" },
          ]}
        />
        <Text style={{ color: theme.muted }}>
          {visibleSlots.filter((slot) => slot.reports.length).length} / {visibleSlots.length} scouted
        </Text>
        {visibleSlots.some((slot) => slot.reports.length) ? (
          <>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              style={{ flexGrow: 0 }}
              contentContainerStyle={{ gap: 8 }}
            >
              {timelineMetrics.map((metric) => {
                const on = shownMetrics.includes(metric.id);
                return (
                  <Pressable
                    key={metric.id}
                    accessibilityRole="button"
                    accessibilityLabel={`${metric.label} line`}
                    accessibilityState={{ selected: on }}
                    onPress={() =>
                      setChartMetrics(
                        on
                          ? shownMetrics.length === 1
                            ? shownMetrics
                            : shownMetrics.filter((id) => id !== metric.id)
                          : [...shownMetrics, metric.id].slice(-4),
                      )
                    }
                    style={{
                      minHeight: 44,
                      paddingHorizontal: 14,
                      borderRadius: 12,
                      borderWidth: 1,
                      borderColor: on ? theme.muted : theme.line,
                      backgroundColor: on ? theme.surface : "transparent",
                      flexDirection: "row",
                      alignItems: "center",
                      gap: 8,
                    }}
                  >
                    <View
                      style={{
                        width: 10,
                        height: 10,
                        borderRadius: 5,
                        borderWidth: 2,
                        borderColor: metric.color,
                        backgroundColor: on ? metric.color : "transparent",
                      }}
                    />
                    <Text style={{ color: on ? theme.text : theme.muted, fontSize: 15, fontWeight: "600" }}>
                      {metric.label}
                    </Text>
                  </Pressable>
                );
              })}
            </ScrollView>
            <MetricChart
              theme={theme}
              labels={visibleSlots.map((slot) => slot.short)}
              series={timelineMetrics
                .filter((metric) => shownMetrics.includes(metric.id))
                .map((metric) => ({
                  label: metric.label,
                  color: metric.color,
                  values: visibleSlots.map((slot) => slotValues(slot)?.[metric.id] ?? null),
                }))}
            />
          </>
        ) : (
          <Text style={{ color: theme.muted }}>No submitted reports yet.</Text>
        )}
        {sourceNotice ? (
          <Notice theme={theme} tone={sourceNotice.error ? "danger" : "success"}>
            {sourceNotice.text}
          </Notice>
        ) : null}
        {visibleSlots.length ? (
          visibleSlots.map((slot) => {
            const selectedId = sources.find((source) => source.match_key === slot.key)?.selected_entry_id;
            const values = slotValues(slot);
            const open = openMatch === slot.key;
            return (
              <View
                key={slot.key}
                style={{
                  backgroundColor: theme.surface,
                  borderRadius: 14,
                  padding: 12,
                  gap: 6,
                  borderLeftWidth: 5,
                  borderLeftColor:
                    slot.alliance === "blue" ? theme.blue : slot.alliance === "red" ? theme.red : theme.line,
                }}
              >
                <Pressable
                  accessibilityRole="button"
                  accessibilityState={{ expanded: open }}
                  accessibilityLabel={`${slot.label}, ${slot.reports.length ? `${slot.reports.length} reports` : "missing"}`}
                  onPress={() => slot.reports.length && setOpenMatch(open ? null : slot.key)}
                  style={{ minHeight: 48, justifyContent: "center", gap: 2 }}
                >
                  <View
                    style={{
                      flexDirection: "row",
                      justifyContent: "space-between",
                      alignItems: "center",
                      gap: 8,
                    }}
                  >
                    <Text style={{ color: theme.text, fontWeight: "700", fontSize: 16, flex: 1 }}>
                      {slot.label}
                    </Text>
                    <Badge
                      theme={theme}
                      inline
                      tone={slot.reports.length ? "success" : "muted"}
                      text={slot.reports.length ? `Scouted · ${slot.reports.length}` : "Missing"}
                    />
                  </View>
                  <Text style={{ color: theme.muted, fontSize: 13 }}>
                    {slot.alliance ? `${slot.alliance === "red" ? "Red" : "Blue"} alliance · ` : ""}
                    {slot.outcome && slot.outcome !== "pending"
                      ? `${slot.outcome === "win" ? "Won" : slot.outcome === "loss" ? "Lost" : "Tied"} ${slot.score}`
                      : slot.status === "played"
                        ? "played"
                        : slot.status === "manual"
                          ? "manual report"
                          : slot.status}
                    {values ? ` · ${season.stats.timeline.line(values)}` : ""}
                  </Text>
                  {selectedId ? (
                    <Text style={{ color: theme.tint, fontSize: 12 }}>
                      Admin selected one report for this match.
                    </Text>
                  ) : null}
                </Pressable>
                {(() => {
                  const tbaKey = slot.key.startsWith("scheduled:")
                    ? analysis.matchesById.get(slot.key.slice("scheduled:".length))?.tba_match_key
                    : null;
                  if (!tbaKey || tbaKey.startsWith("manual_") || (!open && slot.reports.length)) return null;
                  return (
                    <Text
                      accessibilityRole="link"
                      onPress={() =>
                        void Linking.openURL(`https://www.thebluealliance.com/match/${tbaKey}`).catch(
                          () => undefined,
                        )
                      }
                      style={{ color: theme.tint, fontSize: 13, fontWeight: "600" }}
                    >
                      View on The Blue Alliance ↗
                    </Text>
                  );
                })()}
                {app.viewer?.role === "admin" && slot.reports.length > 1 ? (
                  <View style={{ gap: 6 }}>
                    <Text style={{ color: theme.muted, fontSize: 12, fontWeight: "600" }}>
                      Data source for this match
                    </Text>
                    <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
                      {[
                        { id: null as string | null, label: "Combined" },
                        ...slot.reports.map((report) => ({
                          id: report.id as string | null,
                          label: (analysis.bundle.profiles?.[report.scout_user_id] ?? "Scout").split(" ")[0],
                        })),
                      ].map((option) => (
                        <Choice
                          key={option.id ?? "combined"}
                          theme={theme}
                          label={option.label}
                          selected={(selectedId ?? null) === option.id}
                          onPress={() => {
                            if (sourceBusy || (selectedId ?? null) === option.id) return;
                            setSourceBusy(slot.key);
                            setSourceNotice(null);
                            app
                              .saveReportSource(teamId, slot.key, option.id)
                              .then(() =>
                                setSourceNotice({
                                  text: option.id ? "Selected report saved." : "Using combined reports.",
                                  error: false,
                                }),
                              )
                              .catch((error: unknown) =>
                                setSourceNotice({
                                  text: friendlyError(error, "Could not save the selected report."),
                                  error: true,
                                }),
                              )
                              .finally(() => setSourceBusy(null));
                          }}
                        />
                      ))}
                    </View>
                    {sourceBusy === slot.key ? (
                      <Text style={{ color: theme.muted, fontSize: 12 }}>Saving…</Text>
                    ) : null}
                  </View>
                ) : null}
                {open
                  ? slot.reports.map((report, index) => {
                      const payload = report.payload;
                      const reportStats = season.stats.reportValues(payload);
                      const issues = breakageIssues(payload);
                      const defended = Array.isArray(payload.defended_teams)
                        ? payload.defended_teams
                            .map((id) => analysis.teamsById.get(String(id))?.displayNumber ?? "?")
                            .join(", ")
                        : "";
                      return (
                        <View
                          key={report.id}
                          style={{ gap: 4, paddingTop: 8, borderTopWidth: 1, borderColor: theme.line }}
                        >
                          <Text style={{ color: theme.text, fontWeight: "600" }}>
                            Report {index + 1} of {slot.reports.length}
                            {analysis.bundle.profiles?.[report.scout_user_id]
                              ? ` · ${analysis.bundle.profiles[report.scout_user_id]}`
                              : ""}
                            {report.id === selectedId ? " · selected" : ""}
                          </Text>
                          {payload.no_show === true ? (
                            <Badge theme={theme} tone="danger" text="No show" />
                          ) : null}
                          <Text style={{ color: theme.text }}>
                            Start: {startingSpotLabel(season, payload.starting_spot)}
                          </Text>
                          {season.report.phases.map((phase) => (
                            <Text key={phase.key} style={{ color: theme.text }}>
                              {phase.shortLabel} —{" "}
                              {phase.values
                                .map((item) => `${item.label.toLowerCase()} ${reportStats[item.stat]}`)
                                .join(" · ")}
                            </Text>
                          ))}
                          <Text style={{ color: theme.text }}>
                            Fouls {String(payload.fouls ?? 0)} · Defense{" "}
                            {payload.defense === true
                              ? `level ${String(payload.defense_level ?? "—")}/10${defended ? ` vs ${defended}` : ""}`
                              : "not played"}
                          </Text>
                          <Text style={{ color: issues.length ? theme.danger : theme.text }}>
                            Broken:{" "}
                            {issues.length
                              ? issues
                                  .map(
                                    (issue) =>
                                      `${issue.issue}${issue.timestamp ? ` (${issue.timestamp})` : ""}`,
                                  )
                                  .join(" · ")
                              : payload.robot_broke === true
                                ? "Yes"
                                : "No"}
                          </Text>
                          {typeof payload.comments === "string" && payload.comments.trim() ? (
                            <Text style={{ color: theme.text }}>“{payload.comments.trim()}”</Text>
                          ) : null}
                          <Button
                            theme={theme}
                            secondary
                            title="Open report"
                            onPress={() => router.push(`/submission/${report.id}` as never)}
                          />
                        </View>
                      );
                    })
                  : null}
              </View>
            );
          })
        ) : (
          <Text style={{ color: theme.muted }}>
            No matches have been published for this team in this view.
          </Text>
        )}
      </Section>

      <Section theme={theme} title="Scouting research">
        {[
          { title: "Pit scouting", list: pit },
          { title: "Pre-scouting", list: pre },
        ].map((group) => (
          <Card key={group.title} theme={theme}>
            <Text style={{ color: theme.text, fontSize: 17, fontWeight: "700" }}>{group.title}</Text>
            {group.list.length ? (
              group.list.map((entry) => (
                <View
                  key={entry.id}
                  style={{ gap: 8, paddingVertical: 6, borderTopWidth: 1, borderColor: theme.line }}
                >
                  <Text style={{ color: theme.muted, fontSize: 13 }}>
                    {analysis.bundle.profiles?.[entry.scout_user_id]
                      ? `${analysis.bundle.profiles[entry.scout_user_id]} · `
                      : ""}
                    {entry.status === "submitted"
                      ? entry.submitted_at
                        ? shortDateTime(entry.submitted_at)
                        : "Submitted"
                      : "Draft"}
                  </Text>
                  <PayloadList
                    theme={theme}
                    payload={entry.payload}
                    kind={entry.entry_type === "pit" ? "pit" : "pre_scout"}
                    season={seasonForForm(entry.entry_type, entry.form_version) ?? season}
                  />
                  <Button
                    theme={theme}
                    secondary
                    title="Open report"
                    onPress={() => router.push(`/submission/${entry.id}` as never)}
                  />
                </View>
              ))
            ) : (
              <Text style={{ color: theme.muted }}>Not scouted yet.</Text>
            )}
          </Card>
        ))}
      </Section>
    </Screen>
  );
}
