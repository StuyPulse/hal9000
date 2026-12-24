"use client";

import type { ReactNode } from "react";
import {
  CURRENT_SEASON,
  EXTRA_ANSWERS_KEY,
  asObject,
  extraAnswerText,
  readExtraAnswers,
  seasonById,
  startingSpotLabel,
  type ReportPhase,
  type Season,
} from "@wildcard/shared/src/seasons";

/** Labels every season shares; the season adds its own. */
const labels: Record<string, string> = {
  auto_routines_notes: "Auton notes",
  break_tag: "Breakage type",
  break_timestamp: "Time broken",
  comments: "Comments",
  defended_teams: "Teams defended",
  defense: "Played defense",
  defense_level: "Defense level",
  fouls: "Fouls",
  manual_match: "Manual match",
  no_show: "No show",
  no_show_reason: "No-show reason",
  robot_broke: "Robot broke or was disabled",
  starting_spot: "Starting position",
  starting_spot_confirmed: "Starting position confirmed",
};

function fieldLabel(key: string, season: Season) {
  return (
    season.report.phases.find((phase) => phase.key === key)?.label ??
    season.report.labels[key] ??
    labels[key] ??
    key.replace(/_/g, " ").replace(/\b\w/g, (letter) => letter.toUpperCase())
  );
}
function scalar(value: unknown) {
  if (typeof value === "boolean") return value ? "Yes" : "No";
  if (value === null || value === undefined || value === "") return "Not recorded";
  return String(value);
}

function ScoreSummary({ value, phase }: { value: Record<string, unknown>; phase: ReportPhase }) {
  return (
    <div className="payload-score">
      {phase.values.map((item) => (
        <span key={item.key}>
          <small>{item.label}</small>
          <strong>{scalar(value[item.key])}</strong>
        </span>
      ))}
    </div>
  );
}

function PayloadValue({
  value,
  fieldKey,
  season,
  teamNames,
}: {
  value: unknown;
  fieldKey?: string;
  season: Season;
  teamNames: Record<string, string>;
}) {
  const phase = season.report.phases.find((item) => item.key === fieldKey);
  if (phase && typeof value === "object" && value !== null && !Array.isArray(value))
    return <ScoreSummary value={value as Record<string, unknown>} phase={phase} />;
  if (fieldKey === "starting_spot") return <span>{startingSpotLabel(season, value)}</span>;
  if (Array.isArray(value))
    return value.length ? (
      <div className="submission-array">
        {value.map((item, index) => (
          <div className="submission-array-item" key={index}>
            {fieldKey === "defended_teams" ? (
              (teamNames[String(item)] ?? "Unknown team")
            ) : typeof item === "object" && item !== null ? (
              <PayloadGrid
                payload={item as Record<string, unknown>}
                compact
                seasonId={season.id}
                teamNames={teamNames}
              />
            ) : (
              scalar(item)
            )}
          </div>
        ))}
      </div>
    ) : (
      <span>Not recorded</span>
    );
  if (typeof value === "object" && value !== null)
    return (
      <PayloadGrid
        payload={value as Record<string, unknown>}
        compact
        seasonId={season.id}
        teamNames={teamNames}
      />
    );
  return <span>{scalar(value)}</span>;
}

function AutoPathPreview({ svg, season }: { svg: string; season: Season }) {
  if (!svg.includes("<svg") || !svg.includes("<path")) return <span>Not recorded</span>;
  return (
    <div className="auto-path-preview" style={{ backgroundImage: `url("/${season.fieldArt.file}")` }}>
      <img
        src={`data:image/svg+xml;utf8,${encodeURIComponent(svg)}`}
        alt={`Autonomous route drawn over the ${season.year} field`}
      />
    </div>
  );
}

export function PayloadGrid({
  payload,
  compact = false,
  seasonId = CURRENT_SEASON.id,
  teamNames,
}: {
  payload: Record<string, unknown>;
  compact?: boolean;
  seasonId?: string;
  teamNames: Record<string, string>;
}) {
  const season = seasonById(seasonId);
  const phaseKeys = season.report.phases.map((phase) => phase.key);
  const hasPeriodBreakdown = phaseKeys.some((key) => key in payload);
  const robotBroke = payload.robot_broke === true;
  const playedDefense = payload.defense === true;
  const hasBreakageIssues = Array.isArray(payload.breakage_issues) && payload.breakage_issues.length > 0;
  const displayOrder: Record<string, number> = {
    starting_spot: 0,
    ...Object.fromEntries(phaseKeys.map((key, index) => [key, 10 + index])),
    robot_broke: 30,
    breakage_issues: 31,
    break_tag: 32,
    break_timestamp: 33,
    fouls: 40,
    defense: 50,
    defense_level: 51,
    defended_teams: 52,
    comments: 60,
  };
  const fields = Object.entries(payload)
    .filter(
      ([key, value]) =>
        ((value !== undefined && value !== null && value !== "") ||
          key === "comments" ||
          (key === "break_timestamp" && robotBroke)) &&
        !(
          hasPeriodBreakdown &&
          [...season.report.derivedKeys, "starting_spot_confirmed", "report_source"].includes(key)
        ) &&
        key !== EXTRA_ANSWERS_KEY &&
        !(key === "no_show" && value === false) &&
        !(key === "robot_broke" && !robotBroke) &&
        !(["breakage_issues", "break_tag", "break_timestamp"].includes(key) && !robotBroke) &&
        !(hasBreakageIssues && key === "break_tag") &&
        !(key === "defense" && !playedDefense) &&
        !(["defense_level", "defended_teams"].includes(key) && !playedDefense),
    )
    .sort(([firstKey], [secondKey]) => (displayOrder[firstKey] ?? 100) - (displayOrder[secondKey] ?? 100));
  const extra = readExtraAnswers(payload);
  if (!fields.length && !extra.length)
    return <p className="muted">No field values were saved for this entry.</p>;
  return (
    <dl
      className={compact ? "submission-detail-grid submission-detail-grid-compact" : "submission-detail-grid"}
    >
      {fields.map(([key, value]) => (
        <div
          className={
            [
              key === "auto_routines_drawing" ? "submission-drawing" : "",
              key === "starting_spot" ? "payload-starting-position" : "",
              key === "comments" ? "payload-comments" : "",
              phaseKeys.includes(key) ? "payload-period" : "",
              key === "robot_broke" || key === "breakage_issues" ? "payload-breakage" : "",
            ]
              .filter(Boolean)
              .join(" ") || undefined
          }
          key={key}
        >
          <dt>{fieldLabel(key, season)}</dt>
          <dd>
            {key === "auto_routines_drawing" && typeof value === "string" ? (
              <AutoPathPreview svg={value} season={season} />
            ) : (
              <PayloadValue value={value} fieldKey={key} season={season} teamNames={teamNames} />
            )}
          </dd>
        </div>
      ))}
      {extra.map((answer) => (
        <div key={`extra-${answer.id}`} className={answer.type === "notes" ? "payload-comments" : undefined}>
          <dt>{answer.label}</dt>
          <dd>
            <span>{extraAnswerText(answer)}</span>
          </dd>
        </div>
      ))}
    </dl>
  );
}

function MatchPeriod({ phase, payload }: { phase: ReportPhase; payload: Record<string, unknown> }) {
  const score = asObject(payload[phase.key]);
  return (
    <div className="match-report-period">
      <strong>{phase.label}</strong>
      {phase.values.map((item) => (
        <div key={item.key}>
          <span>{item.label}</span>
          <b>{scalar(score[item.key])}</b>
        </div>
      ))}
    </div>
  );
}

function FactLine({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="match-report-fact">
      <strong>{label}</strong>
      <span>{children}</span>
    </div>
  );
}

export function MatchReportSummary({
  payload,
  seasonId = CURRENT_SEASON.id,
  teamNames,
  showScoreDetails = true,
  showStartingPosition = true,
  showBreakage = true,
}: {
  payload: Record<string, unknown>;
  seasonId?: string;
  teamNames: Record<string, string>;
  showScoreDetails?: boolean;
  showStartingPosition?: boolean;
  showBreakage?: boolean;
}) {
  const season = seasonById(seasonId);
  const comments = typeof payload.comments === "string" ? payload.comments.trim() : "";
  const broke = payload.robot_broke === true;
  const defended = Array.isArray(payload.defended_teams)
    ? payload.defended_teams.map((team) => teamNames[String(team)] ?? String(team)).filter(Boolean)
    : [];
  const rawIssues = Array.isArray(payload.breakage_issues) ? payload.breakage_issues : [];
  const issues: Record<string, unknown>[] = rawIssues
    .map((item) =>
      typeof item === "object" && item !== null
        ? (item as Record<string, unknown>)
        : { issue: item, timestamp: null },
    )
    .filter((item) => item.issue || item.timestamp);
  const fallbackIssue: Record<string, unknown>[] = payload.break_tag
    ? [{ issue: payload.break_tag, timestamp: payload.break_timestamp }]
    : [];
  const breakage = issues.length ? issues : fallbackIssue;
  const hasFouls = payload.fouls !== undefined && payload.fouls !== null;
  const playedDefense = payload.defense === true;
  return (
    <div className="match-report-summary">
      {showStartingPosition && typeof payload.starting_spot === "string" && payload.starting_spot && (
        <div className="match-report-start">
          <span>Starting position</span>
          <strong>{startingSpotLabel(season, payload.starting_spot)}</strong>
        </div>
      )}
      {showScoreDetails && (
        <div className="match-report-periods">
          {seasonById(seasonId).report.phases.map((phase) => (
            <MatchPeriod key={phase.key} phase={phase} payload={payload} />
          ))}
        </div>
      )}
      <div className="match-report-facts">
        {showScoreDetails && hasFouls && <FactLine label="Fouls">{scalar(payload.fouls)}</FactLine>}
        {showBreakage && broke && (
          <FactLine label="Broken">
            <b>Yes</b>
            {breakage.map((issue, index) => (
              <span className="match-report-dot" key={index}>
                {scalar(issue.issue)}
                {issue.timestamp ? ` (${scalar(issue.timestamp)})` : ""}
              </span>
            ))}
          </FactLine>
        )}
        {showScoreDetails && playedDefense && (
          <FactLine label="Defense">
            <b>Yes</b>
            {payload.defense_level !== undefined && payload.defense_level !== null && (
              <span className="match-report-dot">Level {scalar(payload.defense_level)}</span>
            )}
            {defended.map((team) => (
              <span className="match-report-dot" key={team}>
                {team}
              </span>
            ))}
          </FactLine>
        )}
        {readExtraAnswers(payload).map((answer) => (
          <FactLine key={answer.id} label={answer.label}>
            {extraAnswerText(answer)}
          </FactLine>
        ))}
        {comments && <FactLine label="Comments">{comments}</FactLine>}
      </div>
    </div>
  );
}
