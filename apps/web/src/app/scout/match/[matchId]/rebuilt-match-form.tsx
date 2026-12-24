"use client";

import { REBUILT_2026 } from "@wildcard/shared/src/seasons";
import { useState } from "react";
import {
  BreakageBlock,
  emptyBreakageIssue,
  initialBreakageIssues,
  savedBreakageIssues,
  type BreakageIssue,
} from "@/components/scouting-blocks/breakage-block";
import { CommentsField } from "@/components/scouting-blocks/comments-field";
import { DefenseBlock } from "@/components/scouting-blocks/defense-block";
import { ExtraQuestions } from "@/components/scouting-blocks/extra-questions";
import { FormSection, SectionJumpNav, scrollToSection } from "@/components/scouting-blocks/form-section";
import {
  allianceTone,
  ManualMatchDetails,
  MatchActionDock,
  MatchEntryLoader,
  useMatchReport,
  type MatchFormBodyProps,
  type MatchFormProps,
} from "@/components/scouting-blocks/match-report";
import { NoShowNote, NoShowToggle } from "@/components/scouting-blocks/no-show-toggle";
import { MirrorToggle, StartingSpotMap } from "@/components/scouting-blocks/starting-spot-map";
import { FoulsCounter, PeriodTallies, type Counts } from "@/components/scouting-blocks/tally-counter";

// The 2026 REBUILT match form: it arranges the shared scouting blocks and
// reads spots, tags, field art and form version from the season module.
const season = REBUILT_2026;
const tags = season.breakageTags;
const scoreCounters = [
  { key: "shoot", label: "Scored" },
  { key: "ferry", label: "Ferried" },
] as const;
const jumps = [
  ["sc-start", "Start"],
  ["sc-auto", "Auto"],
  ["sc-teleop", "Teleop"],
  ["sc-defense", "Defense"],
  ["breakage-section", "Breakage"],
] as const;

const asNumber = (value: unknown, fallback = 0) =>
  typeof value === "number" && Number.isFinite(value) ? Math.max(0, value) : fallback;
const asRecord = (value: unknown): Record<string, unknown> =>
  value && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : {};
const readScore = (value: unknown): Counts => {
  const score = asRecord(value);
  return { shoot: asNumber(score.shoot), ferry: asNumber(score.ferry) };
};
const total = (score: Counts) => (score.shoot ?? 0) + (score.ferry ?? 0);

export function RebuiltMatchForm(props: MatchFormProps) {
  return <MatchEntryLoader {...props} body={RebuiltMatchBody} />;
}

function RebuiltMatchBody(props: MatchFormBodyProps) {
  const { alliance = "red", otherTeams, manualMatch, editingEntryId, initialPayload = {} } = props;
  const report = useMatchReport(props, season.formVersions.match);
  const { saving, submitted } = report;
  const [noShow, setNoShow] = useState(() => Boolean(initialPayload.no_show));
  const [spot, setSpot] = useState<string | undefined>(() =>
    typeof initialPayload.starting_spot === "string" ? initialPayload.starting_spot : undefined,
  );
  const [auto, setAuto] = useState(() => readScore(initialPayload.auto));
  const [teleop, setTeleop] = useState(() => readScore(initialPayload.teleop));
  const [fouls, setFouls] = useState(() => asNumber(initialPayload.fouls));
  const [defense, setDefense] = useState(() => Boolean(initialPayload.defense));
  const [level, setLevel] = useState(() =>
    Math.min(10, Math.max(1, asNumber(initialPayload.defense_level, 5))),
  );
  const [defended, setDefended] = useState<string[]>(() =>
    Array.isArray(initialPayload.defended_teams)
      ? initialPayload.defended_teams.filter((value): value is string => typeof value === "string")
      : [],
  );
  const [broke, setBroke] = useState(() => Boolean(initialPayload.robot_broke));
  const [breakageIssues, setBreakageIssues] = useState<BreakageIssue[]>(() =>
    initialBreakageIssues(initialPayload, tags),
  );
  const [comments, setComments] = useState(() =>
    typeof initialPayload.comments === "string" ? initialPayload.comments : "",
  );
  const [mirrored, setMirrored] = useState(false);

  const disabled = noShow || saving || submitted;
  const tone = allianceTone(alliance);

  const buildPayload = () => {
    const issues = broke ? savedBreakageIssues(breakageIssues) : [];
    const playedDefense = !noShow && defense;
    return {
      no_show: noShow,
      starting_spot: noShow ? null : spot,
      starting_spot_confirmed: Boolean(!noShow && spot),
      auto: { shoot: auto.shoot ?? 0, ferry: auto.ferry ?? 0 },
      teleop: { shoot: teleop.shoot ?? 0, ferry: teleop.ferry ?? 0 },
      no_show_reason: noShow ? "No show" : null,
      auto_fuel: noShow ? 0 : total(auto),
      teleop_fuel: noShow ? 0 : total(teleop),
      fouls: noShow ? 0 : fouls,
      defense: playedDefense,
      defense_level: playedDefense ? level : null,
      defended_teams: playedDefense ? defended : [],
      robot_broke: noShow ? false : broke,
      breakage_issues: noShow ? [] : issues,
      break_timestamp: noShow ? null : (issues[0]?.timestamp ?? null),
      break_tag: noShow ? null : (issues[0]?.issue ?? null),
      comments,
    };
  };
  const save = (finalize: boolean) => report.save(finalize, buildPayload);
  // A robot can break at any moment, so this stays in the action bar and jumps to the details.
  const reportBreak = () => {
    if (!broke) {
      setBroke(true);
      if (!breakageIssues.length) setBreakageIssues([emptyBreakageIssue()]);
    }
    scrollToSection("breakage-section");
  };

  return (
    <section className={`sc-form tone-${tone}`}>
      <SectionJumpNav
        sections={[
          ...jumps,
          ...(report.extraQuestions.length ? [["sc-extra", "Extra"] as const] : []),
          ["sc-comments", "Notes"],
        ]}
      />
      <ManualMatchDetails props={props} report={report} />
      <FormSection
        id="sc-start"
        title="Start"
        actions={
          <>
            <NoShowToggle value={noShow} onChange={setNoShow} disabled={saving || submitted} />
            <MirrorToggle mirrored={mirrored} onChange={setMirrored} disabled={saving || submitted} />
          </>
        }
      >
        <NoShowNote show={noShow} />
        <StartingSpotMap
          spots={season.startingSpots}
          fieldArt={season.fieldArt}
          alliance={alliance}
          mirrored={mirrored}
          value={spot}
          onChange={setSpot}
          disabled={disabled}
        />
      </FormSection>
      <fieldset className="sc-fieldset" disabled={disabled}>
        <legend className="sr-only">Match scouting details</legend>
        <PeriodTallies
          id="sc-auto"
          title="Auto"
          tone={tone}
          counters={scoreCounters}
          values={auto}
          onChange={setAuto}
        />
        <PeriodTallies
          id="sc-teleop"
          title="Teleop"
          tone={tone}
          counters={scoreCounters}
          values={teleop}
          onChange={setTeleop}
        >
          <FoulsCounter value={fouls} onChange={setFouls} />
        </PeriodTallies>
        <DefenseBlock
          played={defense}
          onPlayedChange={setDefense}
          level={level}
          onLevelChange={setLevel}
          teams={otherTeams}
          defended={defended}
          onDefendedChange={setDefended}
          teamScope={manualMatch ? "event" : "opponents"}
        />
        <BreakageBlock
          broke={broke}
          onBrokeChange={setBroke}
          issues={breakageIssues}
          onIssuesChange={setBreakageIssues}
          tags={tags}
        />
      </fieldset>
      <ExtraQuestions
        questions={report.extraQuestions}
        answers={report.extraAnswers}
        onChange={report.setExtraAnswers}
        disabled={disabled}
      />
      <CommentsField value={comments} onChange={setComments} disabled={saving || submitted} />
      <MatchActionDock
        report={report}
        editing={Boolean(editingEntryId)}
        noShow={noShow}
        onSave={(finalize) => void save(finalize)}
        broke={broke}
        onReportBreak={reportBreak}
      />
    </section>
  );
}
