import { REBUILT_2026, readExtraAnswers } from "@wildcard/shared/src/seasons";
import React, { useRef, useState } from "react";
import { View } from "react-native";
import * as Haptics from "expo-haptics";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useApp } from "../../../core/context";
import { Screen } from "../../Screen";
import { ALLIANCE_FILL, Button, Label } from "../../ui";
import { useLayout } from "../../layout";
import { initialBreakageIssues } from "../../../core/breakage";
import { normalizeRebuilt } from "./normalize";
import { canEditReport } from "../../../core/report-editing";
import { matchLabel, manualMatchLabel } from "../../../features/stats";
import type { Payload } from "../../../core/types";
import {
  ManualMatchDetails,
  MatchFooter,
  MatchHeader,
  useMatchDraft,
  type ManualMatch,
} from "../MatchReport";
import { FoulsCounter, PeriodCounters, SectionHeading } from "../TallyCounter";
import { MirrorToggle, StartingSpotMap } from "../StartingSpotMap";
import { NoShowToggle } from "../NoShowToggle";
import { BreakageBlock, type BreakageIssue } from "../BreakageBlock";
import { DefenseBlock } from "../DefenseBlock";
import { ExtraQuestions } from "../ExtraQuestions";
import { CommentsField } from "../CommentsField";

// The 2026 REBUILT match form: it arranges the shared scouting blocks and
// reads spots, tags and field art from the season module.
const season = REBUILT_2026;
const scoreCounters = [
  { key: "shoot", label: "Scored" },
  { key: "ferry", label: "Ferried" },
] as const;
const prepare = (payload: Payload): Payload => ({
  ...payload,
  breakage_issues: initialBreakageIssues(payload),
  defense_level: payload.defense_level ?? 5,
});

export function RebuiltMatchForm() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { viewer, theme } = useApp();
  const router = useRouter();
  const { contentWidth, height, wide, compactHeight } = useLayout();
  const {
    record,
    bundle,
    payload,
    latest,
    saving,
    submitting,
    error,
    editing,
    change,
    set,
    submit,
    extraQuestions,
    changeExtra,
  } = useMatchDraft(id, { prepare, normalize: normalizeRebuilt });
  const [mirror, setMirror] = useState(false);
  const breakageY = useRef(0),
    scroll = useRef<{
      scrollTo: (o: { y: number; animated: boolean }) => void;
      scrollToEnd: (o: { animated: boolean }) => void;
    }>(null);
  if (!record && bundle)
    return (
      <Screen>
        <Label theme={theme}>
          This report isn't on this device. Open the match from the schedule to start one.
        </Label>
      </Screen>
    );
  if (!record || !payload || !bundle)
    return (
      <Screen>
        <Label theme={theme} muted>
          Loading…
        </Label>
      </Screen>
    );
  if (!canEditReport(viewer, record.entry, record))
    return (
      <Screen>
        <Label theme={theme}>Your role can only view this report.</Label>
        <Button
          title="View report"
          theme={theme}
          onPress={() => router.replace({ pathname: "/submission/[id]", params: { id } })}
        />
      </Screen>
    );
  const team = bundle.teams.find((t) => t.id === record.entry.team_id),
    match = bundle.matches.find((m) => m.id === record.entry.match_id);
  const metadata = payload.manual_match as ManualMatch | null;
  const alliance: "red" | "blue" =
    metadata?.alliance ?? (match?.red_teams.includes(record.entry.team_id) ? "red" : "blue");
  const noShow = payload.no_show === true,
    broke = payload.robot_broke === true;
  const clamp = (n: number) => Math.max(0, Math.min(100000, n));
  const score = (period: "auto" | "teleop", key: string, delta: number) => {
    const old = latest.current![period] as Record<string, number>;
    change({ ...latest.current!, [period]: { ...old, [key]: clamp((old?.[key] ?? 0) + delta) } });
  };
  const issues = payload.breakage_issues as BreakageIssue[];
  const toggleBroke = (on: boolean) =>
    change({
      ...latest.current!,
      robot_broke: on,
      breakage_issues: on && !issues.length ? [{ timestamp: "", issue: null }] : issues,
    });
  // A robot can break at any moment, so this stays in the footer and jumps to the details.
  const reportBreak = () => {
    if (!broke) {
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning).catch(() => undefined);
      toggleBroke(true);
    }
    setTimeout(
      () => scroll.current?.scrollTo({ y: Math.max(0, breakageY.current - 12), animated: true }),
      50,
    );
  };
  const fill = ALLIANCE_FILL[alliance];
  // Exact column widths: flexible ones keep their stacked width when the phone turns to landscape.
  const half = wide ? Math.floor((contentWidth - 20) / 2) : contentWidth;
  const period = (key: "auto" | "teleop") => (
    <PeriodCounters
      title={key === "auto" ? "Auto" : "Teleop"}
      counters={scoreCounters}
      values={payload[key] as Record<string, number>}
      fill={fill}
      theme={theme}
      onStep={(k, d) => score(key, k, d)}
      onSet={(k, n) => score(key, k, n - ((latest.current![key] as Record<string, number>)?.[k] ?? 0))}
    >
      {key === "teleop" ? (
        <FoulsCounter
          value={Number(payload.fouls ?? 0)}
          theme={theme}
          onStep={(d) => set("fouls", clamp(Number(latest.current!.fouls ?? 0) + d))}
          onSet={(n) => set("fouls", clamp(n))}
        />
      ) : null}
    </PeriodCounters>
  );
  const defendable = bundle.teams
    .filter(
      (t) =>
        t.id !== team?.id &&
        (!match ||
          (match.red_teams.includes(team?.id ?? "") ? match.blue_teams : match.red_teams).includes(t.id)),
    )
    .map((t) => ({ id: t.id, label: t.displayNumber }));
  const footer = (
    <MatchFooter
      error={error}
      editing={editing}
      submitting={submitting}
      onSubmit={() => void submit()}
      compactHeight={compactHeight}
      theme={theme}
      broke={broke}
      onReportBreak={noShow ? undefined : reportBreak}
    />
  );
  return (
    <Screen scrollRef={scroll} footerInset pinFooter footer={footer}>
      <MatchHeader
        teamLabel={team?.displayNumber ?? "?"}
        alliance={alliance}
        title={metadata ? manualMatchLabel(metadata) : match ? matchLabel(match) : "Match"}
        editing={editing}
        saving={saving}
        error={error}
        theme={theme}
      />

      {metadata && (
        <ManualMatchDetails
          metadata={metadata}
          editing={editing}
          onChange={(next) => set("manual_match", next)}
          onCorrect={() => router.push({ pathname: "/edit-manual", params: { id } })}
          theme={theme}
        />
      )}

      <SectionHeading text="Start" theme={theme} />
      <View style={{ flexDirection: "row", gap: 8 }}>
        <View style={{ flex: 1 }}>
          <NoShowToggle value={noShow} theme={theme} onChange={(v) => set("no_show", v)} />
        </View>
        {!noShow && (
          <View style={{ flex: 1 }}>
            <MirrorToggle mirror={mirror} theme={theme} onChange={setMirror} />
          </View>
        )}
      </View>
      {!noShow && (
        <>
          <StartingSpotMap
            spots={season.startingSpots}
            fieldArt={season.fieldArt}
            alliance={alliance}
            mirror={mirror}
            value={payload.starting_spot as string | null | undefined}
            onChange={(spot) => set("starting_spot", spot)}
            fill={fill}
            theme={theme}
            availableWidth={contentWidth}
            windowHeight={height}
          />

          <View style={{ flexDirection: wide ? "row" : "column", gap: wide ? 20 : 0 }}>
            <View style={{ width: half }}>{period("auto")}</View>
            <View style={{ width: half }}>{period("teleop")}</View>
          </View>

          <BreakageBlock
            heading={<SectionHeading text="Breakage" theme={theme} />}
            broke={broke}
            onBrokeChange={toggleBroke}
            issues={issues}
            onIssuesChange={(next) => set("breakage_issues", next)}
            tags={season.breakageTags}
            theme={theme}
            onLayoutY={(y) => {
              breakageY.current = y;
            }}
          />

          <DefenseBlock
            heading={<SectionHeading text="Defense" theme={theme} />}
            played={payload.defense === true}
            onPlayedChange={(v) => set("defense", v)}
            level={payload.defense_level}
            onLevelChange={(v) => set("defense_level", v)}
            teams={defendable}
            defended={(payload.defended_teams as string[]) ?? []}
            onDefendedChange={(next) => set("defended_teams", next)}
            theme={theme}
          />

          <ExtraQuestions
            questions={extraQuestions}
            answers={readExtraAnswers(payload)}
            onChange={changeExtra}
            theme={theme}
          />
        </>
      )}
      <CommentsField
        theme={theme}
        onFocus={() => setTimeout(() => scroll.current?.scrollToEnd({ animated: true }), 300)}
        value={String(payload.comments ?? "")}
        onChange={(v) => set("comments", v)}
      />
    </Screen>
  );
}
