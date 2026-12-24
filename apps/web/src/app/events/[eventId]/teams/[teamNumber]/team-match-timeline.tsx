"use client";

import Link from "next/link";
import { ChevronDown, ExternalLink } from "lucide-react";
import {
  ResponsiveContainer,
  Area,
  ComposedChart,
  Line,
  CartesianGrid,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { useState, useSyncExternalStore } from "react";
import { useRouter } from "next/navigation";
import { MatchReportSummary } from "@/components/scouting-payload";
import { AppSelect } from "@/components/app-select";
import { createClient } from "@/lib/supabase/client";
import { combineReports, seasonById, type StatValues } from "@wildcard/shared/src/seasons";

export type TimelineMatch = {
  id: string;
  sourceKey: string;
  selectedReportId: string | null;
  label: string;
  axisLabel: string;
  matchType: "qualification" | "playoff" | "practice" | "other";
  roundOrder: number;
  alliance: "red" | "blue";
  outcome: "win" | "loss" | "tie" | "pending";
  score: string;
  tbaUrl?: string;
  reports: { id: string; payload: Record<string, unknown>; scout: string }[];
  hasScout: boolean;
};
const label = (outcome: TimelineMatch["outcome"]) =>
  outcome === "win" ? "Won" : outcome === "loss" ? "Lost" : outcome === "tie" ? "Tied" : "Pending";
// Whole numbers stay whole; averaged reports show two decimals.
const headlineValue = (number: number) => (Number.isInteger(number) ? String(number) : number.toFixed(1));
// Phones may skip axis labels so they stay legible; wider screens label every match.
const phoneQuery = "(max-width: 560px)";
const subscribePhone = (onChange: () => void) => {
  const media = window.matchMedia(phoneQuery);
  media.addEventListener("change", onChange);
  return () => media.removeEventListener("change", onChange);
};
const useIsPhone = () =>
  useSyncExternalStore(
    subscribePhone,
    () => window.matchMedia(phoneQuery).matches,
    () => false,
  );
const firstName = (name: string) => name.trim().split(/\s+/)[0] || "Scout";
const startingPosition = (payload: Record<string, unknown>) =>
  typeof payload.starting_spot === "string" && payload.starting_spot
    ? payload.starting_spot
        .split("-")
        .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
        .join(" ")
    : "Not recorded";
const defendedTeams = (payload: Record<string, unknown>, teamNames: Record<string, string>) =>
  Array.isArray(payload.defended_teams)
    ? payload.defended_teams.map((team) => teamNames[String(team)] ?? String(team)).join(", ")
    : "";
const breakageDetails = (payload: Record<string, unknown>) => {
  if (payload.robot_broke !== true) return "No";
  const issues = Array.isArray(payload.breakage_issues)
    ? payload.breakage_issues
    : payload.break_tag
      ? [{ issue: payload.break_tag, timestamp: payload.break_timestamp }]
      : [];
  const details = issues.map((item) => {
    const issue: Record<string, unknown> =
      item && typeof item === "object" ? (item as Record<string, unknown>) : { issue: item };
    const label =
      typeof issue.issue === "string" && issue.issue.trim() ? issue.issue.trim() : "Issue not recorded";
    return issue.timestamp ? `${label} (${String(issue.timestamp)})` : label;
  });
  return details.length ? details.join(" · ") : "Yes";
};

export function TeamMatchTimeline({
  seasonId,
  matches,
  teamNames,
  organizationId,
  eventId,
  teamId,
  canChooseReportSource,
}: {
  seasonId: string;
  matches: TimelineMatch[];
  teamNames: Record<string, string>;
  organizationId: string;
  eventId: string;
  teamId: string;
  canChooseReportSource: boolean;
}) {
  const season = seasonById(seasonId);
  // Data colours for the chart series. Red, blue, green and amber are reserved for alliances and status.
  const metricOptions = season.stats.timeline.series;
  const router = useRouter();
  const isPhone = useIsPhone();
  const [metrics, setMetrics] = useState(season.stats.timeline.defaultSeries);
  const [openReport, setOpenReport] = useState<string | null>(null);
  const [reportSourceByMatch, setReportSourceByMatch] = useState<Record<string, string>>(() =>
    Object.fromEntries(matches.map((match) => [match.id, match.selectedReportId ?? "combined"])),
  );
  const [savingSourceForMatch, setSavingSourceForMatch] = useState<string | null>(null);
  const [sourceError, setSourceError] = useState("");
  const [matchScope, setMatchScope] = useState<"all" | "competitive" | "practice">("competitive");
  const visibleMatches = matches.filter(
    (match) =>
      matchScope === "all" ||
      (matchScope === "practice"
        ? match.matchType === "practice"
        : match.matchType === "qualification" || match.matchType === "playoff"),
  );
  const hasData = visibleMatches.some((match) => match.hasScout);
  /** The reports counted for a match: the chosen one, or all of them combined. */
  const countedReports = (match: TimelineMatch) => {
    const selectedReport = match.reports.find((report) => report.id === reportSourceByMatch[match.id]);
    return selectedReport ? [selectedReport] : match.reports;
  };
  /** An unscouted match is a gap in the chart, not a zero. */
  const matchValues = (match: TimelineMatch): StatValues | null =>
    match.reports.length
      ? combineReports(
          season,
          countedReports(match).map((report) => report.payload),
        )
      : null;
  const broke = (match: TimelineMatch) => countedReports(match).some((report) => report.payload.robot_broke);
  const chartData = visibleMatches.map((match) => {
    const values = matchValues(match);
    return {
      match: match.axisLabel,
      broke: broke(match),
      ...Object.fromEntries(metricOptions.map(({ id }) => [id, values?.[id]])),
    };
  });
  const toggleMetric = (key: string) =>
    setMetrics((current) =>
      current.includes(key)
        ? current.length === 1
          ? current
          : current.filter((item) => item !== key)
        : [...current, key].slice(-4),
    );
  async function selectReportSource(match: TimelineMatch, reportId: string) {
    const previousReportId = reportSourceByMatch[match.id] ?? "combined";
    if (!canChooseReportSource || reportId === previousReportId) return;
    setSourceError("");
    setReportSourceByMatch((current) => ({ ...current, [match.id]: reportId }));
    setSavingSourceForMatch(match.id);
    const { error } = await createClient()
      .from("match_report_sources")
      .upsert(
        {
          organization_id: organizationId,
          event_id: eventId,
          team_id: teamId,
          match_key: match.sourceKey,
          selected_entry_id: reportId === "combined" ? null : reportId,
        },
        { onConflict: "event_id,team_id,match_key" },
      );
    setSavingSourceForMatch(null);
    if (error) {
      setReportSourceByMatch((current) => ({ ...current, [match.id]: previousReportId }));
      setSourceError("Could not save the selected report. Try again.");
      return;
    }
    router.refresh();
  }
  const shownMetrics = metricOptions.filter((metric) => metrics.includes(metric.id));
  const [primary, ...others] = shownMetrics;
  const scopeLabel =
    matchScope === "practice"
      ? "practice"
      : matchScope === "competitive"
        ? "qualification or playoff"
        : "match";
  const scoutedCount = visibleMatches.filter((match) => match.hasScout).length;
  // Marks a match where the robot broke on the main line.
  const brokeDot = (props: { cx?: number; cy?: number; payload?: { broke?: boolean }; index?: number }) => {
    const { cx, cy, payload, index } = props;
    if (cx == null || cy == null) return <g key={`dot-${index}`} />;
    if (payload?.broke)
      return (
        <g key={`dot-${index}`} className="st-chart-broke">
          <circle cx={cx} cy={cy} r={6} />
          <text x={cx + 10} y={cy + 4}>
            broke
          </text>
        </g>
      );
    return (
      <circle key={`dot-${index}`} cx={cx} cy={cy} r={3.5} fill={primary.color} className="st-chart-dot" />
    );
  };
  return (
    <>
      <section className="card st-chart-card">
        <div className="st-card-head">
          <div>
            <h2>Match timeline</h2>
            <p className="st-sub">
              {scoutedCount} of {visibleMatches.length} {visibleMatches.length === 1 ? "match" : "matches"}{" "}
              scouted
            </p>
          </div>
          <AppSelect
            className="st-scope"
            value={matchScope}
            onValueChange={(value) => {
              setMatchScope(value as "all" | "competitive" | "practice");
              setOpenReport(null);
            }}
            ariaLabel="Match timeline scope"
            options={[
              { value: "all", label: "All matches" },
              { value: "competitive", label: "Quals + playoffs" },
              { value: "practice", label: "Practice" },
            ]}
          />
        </div>
        {sourceError && (
          <p className="error" role="alert">
            {sourceError}
          </p>
        )}
        {visibleMatches.length && hasData ? (
          <>
            <div className="st-metric-chips" role="group" aria-label="Chart metrics (up to 4)">
              {metricOptions.map((metric) => {
                const on = metrics.includes(metric.id);
                return (
                  <button
                    type="button"
                    key={metric.id}
                    aria-pressed={on}
                    className={on ? "on" : ""}
                    onClick={() => toggleMetric(metric.id)}
                  >
                    {on && <i style={{ background: metric.color }} aria-hidden="true" />}
                    {metric.label}
                  </button>
                );
              })}
            </div>
            <div className="st-chart">
              <ResponsiveContainer width="100%" height="100%">
                <ComposedChart data={chartData} margin={{ top: 12, right: 28, bottom: 0, left: -8 }}>
                  <defs>
                    <linearGradient id="st-chart-fill" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor={primary.color} stopOpacity={0.22} />
                      <stop offset="100%" stopColor={primary.color} stopOpacity={0.02} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid vertical={false} />
                  <XAxis
                    dataKey="match"
                    interval={isPhone ? "preserveStartEnd" : 0}
                    padding={{ left: 8, right: 8 }}
                    tick={{ fontSize: 11 }}
                    tickMargin={10}
                    tickLine={false}
                    axisLine={false}
                  />
                  <YAxis
                    tick={{ fontSize: 11 }}
                    tickLine={false}
                    axisLine={false}
                    width={40}
                    allowDecimals={false}
                  />
                  <Tooltip
                    cursor={{ stroke: "rgb(var(--sp-border))", strokeWidth: 1 }}
                    contentStyle={{
                      background: "rgb(var(--sp-surface))",
                      border: 0,
                      borderRadius: 12,
                      boxShadow: "var(--sp-shadow-float)",
                      fontSize: 12,
                      color: "rgb(var(--sp-text))",
                    }}
                    labelStyle={{ color: "rgb(var(--sp-text))", fontWeight: 650, marginBottom: 4 }}
                    formatter={(item) => (typeof item === "number" ? item.toFixed(2) : (item ?? "—"))}
                  />
                  <Area
                    type="linear"
                    dataKey={primary.id}
                    name={primary.label}
                    stroke={primary.color}
                    strokeWidth={2.5}
                    fill="url(#st-chart-fill)"
                    connectNulls={false}
                    dot={brokeDot}
                    activeDot={{ r: 5, strokeWidth: 0, fill: primary.color }}
                    isAnimationActive={false}
                  />
                  {others.map((metric) => (
                    <Line
                      key={metric.id}
                      type="linear"
                      dataKey={metric.id}
                      name={metric.label}
                      stroke={metric.color}
                      strokeWidth={1.75}
                      connectNulls={false}
                      dot={{ r: 2.5, fill: metric.color, strokeWidth: 0 }}
                      activeDot={{ r: 4, strokeWidth: 0 }}
                      isAnimationActive={false}
                    />
                  ))}
                </ComposedChart>
              </ResponsiveContainer>
            </div>
          </>
        ) : (
          <p className="st-empty">
            {visibleMatches.length
              ? `No ${scopeLabel} reports yet. Results still show below.`
              : `No ${matchScope === "practice" ? "practice" : matchScope === "competitive" ? "qualification or playoff" : "scheduled or manual"} matches for this team yet.`}
          </p>
        )}
      </section>
      {visibleMatches.length > 0 && (
        <section className="card st-matches">
          <div className="st-card-head">
            <h2>Matches</h2>
            <span className="st-sub">{visibleMatches.length}</span>
          </div>
          <div className="st-match-list">
            {visibleMatches.map((match) => {
              const isOpen = openReport === match.id;
              const selectedReport = match.reports.find(
                (report) => report.id === reportSourceByMatch[match.id],
              );
              const sourceOptions = [
                { value: "combined", label: "Combined" },
                ...match.reports.map((report) => ({ value: report.id, label: firstName(report.scout) })),
              ];
              const sourceLabel = selectedReport ? firstName(selectedReport.scout) : "Combined";
              const values = matchValues(match);
              const reportActionLabel = isOpen
                ? `Hide details for ${match.label}`
                : `Show details for ${match.label}`;
              return (
                <article
                  key={match.id}
                  className={`st-match ${match.hasScout ? "scouted" : "missing"}${isOpen ? " open" : ""}`}
                >
                  <div className="st-match-row">
                    <span
                      className={`st-match-chip ${match.alliance}`}
                      title={`${match.label}, ${match.alliance} alliance`}
                    >
                      {match.axisLabel}
                      <span className="sr-only">
                        {match.alliance === "red" ? ", Red alliance" : ", Blue alliance"}
                      </span>
                    </span>
                    <div className="st-match-result">
                      <strong className={match.outcome}>{label(match.outcome)}</strong>
                      <span>
                        {match.score === "Not played" || match.score === "Manual report"
                          ? match.score
                          : match.score.replace(" – ", "–")}
                      </span>
                    </div>
                    <div className="st-match-coverage">
                      {match.hasScout ? (
                        <>
                          <span>{values && season.stats.timeline.line(values)}</span>
                          {!canChooseReportSource && match.reports.length > 1 && (
                            <span className="st-match-source">{sourceLabel}</span>
                          )}
                        </>
                      ) : (
                        <span className="st-missing">No report</span>
                      )}
                      {canChooseReportSource && match.reports.length > 1 && (
                        <AppSelect
                          className="st-source-picker"
                          value={selectedReport?.id ?? "combined"}
                          onValueChange={(reportId) => void selectReportSource(match, reportId)}
                          ariaLabel={`Data source for ${match.label}`}
                          disabled={savingSourceForMatch === match.id}
                          options={sourceOptions}
                        />
                      )}
                    </div>
                    <div className="st-match-end">
                      {broke(match) ? <span className="tag pending">Broke</span> : null}
                      <strong className="st-match-headline">
                        {values ? headlineValue(values[season.stats.timeline.headline]) : "—"}
                      </strong>
                    </div>
                    <div className="st-match-actions">
                      {match.reports.length > 0 && (
                        <button
                          type="button"
                          className="st-icon-btn"
                          aria-label={reportActionLabel}
                          aria-expanded={isOpen}
                          onClick={() => setOpenReport((current) => (current === match.id ? null : match.id))}
                        >
                          <span>Reports {match.reports.length}</span>
                          <ChevronDown size={15} aria-hidden="true" />
                        </button>
                      )}
                      {match.tbaUrl && (
                        <Link
                          className="st-icon-btn"
                          href={match.tbaUrl}
                          target="_blank"
                          aria-label={`Open ${match.label} on The Blue Alliance`}
                        >
                          <span>TBA</span>
                          <ExternalLink size={13} aria-hidden="true" />
                        </Link>
                      )}
                    </div>
                  </div>
                  {match.reports.length > 0 && (
                    <div className="st-match-quick">
                      {match.reports.map((report, index) => {
                        const reportStats = season.stats.reportValues(report.payload);
                        const teamsDefended = defendedTeams(report.payload, teamNames);
                        const defenseDetail =
                          report.payload.defense === true
                            ? `Level ${report.payload.defense_level ?? "—"} / 10${teamsDefended ? ` · ${teamsDefended}` : ""}`
                            : "Not played";
                        return (
                          <div className="st-quick" key={report.id}>
                            {match.reports.length > 1 && (
                              <span className="st-quick-head">
                                Report {index + 1} of {match.reports.length}
                              </span>
                            )}
                            <div
                              className="st-quick-scroll"
                              role="region"
                              aria-label={`${match.label} report ${index + 1} compact scouting stats; scroll horizontally for more`}
                              tabIndex={0}
                            >
                              <dl className="st-quick-stats">
                                {season.report.phases.map((phase, phaseIndex) => (
                                  <div key={phase.key}>
                                    <dt>{phase.shortLabel}</dt>
                                    <dd>
                                      {[
                                        ...(phaseIndex === 0 ? [startingPosition(report.payload)] : []),
                                        ...phase.values.map(
                                          (item) => `${reportStats[item.stat]} ${item.label.toLowerCase()}`,
                                        ),
                                      ].join(" · ")}
                                    </dd>
                                  </div>
                                ))}
                                <div>
                                  <dt>Fouls</dt>
                                  <dd>{Number(report.payload.fouls ?? 0)}</dd>
                                </div>
                                <div>
                                  <dt>Defense</dt>
                                  <dd>{defenseDetail}</dd>
                                </div>
                                <div>
                                  <dt>Broken</dt>
                                  <dd className={report.payload.robot_broke === true ? "warn" : ""}>
                                    {breakageDetails(report.payload)}
                                  </dd>
                                </div>
                                <div>
                                  <dt>Scout</dt>
                                  <dd>{report.scout}</dd>
                                </div>
                              </dl>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                  {isOpen && match.reports.length > 0 && (
                    <div className="st-match-reports">
                      {match.reports.map((report, index) => (
                        <section key={report.id} className="st-match-report">
                          <div className="st-match-report-head">
                            <strong>{`${report.scout}'s report`}</strong>
                            <span>
                              Report {index + 1} of {match.reports.length}
                            </span>
                            <Link className="link" href={`/submissions/${report.id}`}>
                              Open report →
                            </Link>
                          </div>
                          <MatchReportSummary
                            seasonId={seasonId}
                            payload={report.payload}
                            teamNames={teamNames}
                            showScoreDetails={false}
                            showStartingPosition={false}
                            showBreakage={false}
                          />
                        </section>
                      ))}
                    </div>
                  )}
                </article>
              );
            })}
          </div>
        </section>
      )}
    </>
  );
}
