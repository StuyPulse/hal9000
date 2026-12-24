import { seasonForEvent, summarizeExtraAnswers } from "@wildcard/shared/src/seasons";
import { getEventTeamRemaps } from "@/lib/event-team-remaps";
import { eventTeamNumber, eventTeamNumberFromInput } from "@/lib/tba-team-identity";
import { fetchTbaRankings } from "@/lib/tba-event-stats";
import Link from "next/link";
import { notFound } from "next/navigation";
import { AppShell, PageHeader } from "@/components/app-shell";
import { LiveRefresh } from "@/components/live-refresh";
import { createClient } from "@/lib/supabase/server";
import {
  calculateScoutStats,
  competitiveMatchEntries,
  matchReportKey,
  selectedMatchReportEntries,
} from "@/lib/scouting-stats";
import { LocalDateTime } from "@/components/local-date-time";
import { PayloadGrid } from "@/components/scouting-payload";
import { TeamMatchTimeline, type TimelineMatch } from "./team-match-timeline";
import { TeamPhotoCarousel } from "./team-photo-carousel";
import { TeamRobotProfile } from "./team-robot-profile";
import {
  compactManualMatchLabel,
  compactMatchLabel,
  manualMatchLabel,
  matchLabel,
  matchRoundOrder,
} from "@/lib/match-label";
import { getViewerContext } from "@/lib/viewer-context";

type LocalMatch = {
  id: string;
  tba_match_key: string;
  match_number: number;
  match_type: string;
  status: string | null;
  scheduled_at: string | null;
  red_teams: string[];
  blue_teams: string[];
  red_score: number | null;
  blue_score: number | null;
};

// The team's next match: not played or cancelled, practice skipped once the event has quals,
// the one on the field first, then the earliest scheduled in the future, else none. A short grace
// keeps a match that is running a little behind schedule from being skipped.
// Local events without any match times fall back to the lowest unplayed match number.
function findNextMatch(
  teamMatches: LocalMatch[],
  eventHasQuals: boolean,
  teamId: string,
  now = new Date().getTime(),
) {
  const hasFinalScore = (match: LocalMatch) =>
    typeof match.red_score === "number" &&
    match.red_score >= 0 &&
    typeof match.blue_score === "number" &&
    match.blue_score >= 0;
  const open = teamMatches.filter(
    (match) =>
      !["played", "complete", "cancelled"].includes(match.status ?? "") &&
      !hasFinalScore(match) &&
      !(eventHasQuals && match.match_type === "practice"),
  );
  const time = (match: LocalMatch) => (match.scheduled_at ? new Date(match.scheduled_at).getTime() : NaN);
  const onField = open.find((match) => match.status === "in_progress");
  const lateGraceMs = 60 * 60_000;
  const upcoming = open
    .filter((match) => time(match) > now - lateGraceMs)
    .sort((first, second) => time(first) - time(second));
  const untimed = teamMatches.some((match) => match.scheduled_at)
    ? []
    : [...open].sort(
        (first, second) =>
          matchRoundOrder({ match_type: first.match_type, tba_match_key: first.tba_match_key }) -
            matchRoundOrder({ match_type: second.match_type, tba_match_key: second.tba_match_key }) ||
          first.match_number - second.match_number,
      );
  const match = onField ?? upcoming[0] ?? untimed[0];
  if (!match) return null;
  return {
    label: compactMatchLabel(match),
    scheduledAt: match.scheduled_at,
    alliance: match.red_teams.includes(teamId) ? ("red" as const) : ("blue" as const),
  };
}
const localMatchLabel = (match: LocalMatch) =>
  matchLabel({
    match_number: match.match_number,
    match_type: match.match_type,
    tba_match_key: match.tba_match_key,
  });

export default async function TeamDetail({
  params,
}: {
  params: Promise<{ eventId: string; teamNumber: string }>;
}) {
  const { eventId: eventKey, teamNumber } = await params;

  const supabase = await createClient();
  const viewer = await getViewerContext();
  const { data: event } = await supabase
    .from("events")
    .select("id,event_key,name,starts_at,is_manual,organization_id")
    .eq("event_key", eventKey)
    .maybeSingle();
  if (!event) notFound();
  const season = seasonForEvent(event);
  const remaps = await getEventTeamRemaps(event.id);
  let number: number;
  try {
    number = eventTeamNumberFromInput(teamNumber, remaps);
  } catch {
    notFound();
  }

  const { data: eventTeams } = await supabase
    .from("event_teams")
    .select("team_id,drivetrain_type,shooter_type,teams(id,team_number,name)")
    .eq("event_id", event.id);
  const teamLink = (eventTeams ?? []).find((row: any) => row.teams?.team_number === number) as any;
  const team = (teamLink?.teams ?? null) as { id: string; team_number: number; name: string } | null;
  if (!team) notFound();

  const [{ data: entries }, { data: reportSources }, { data: photos }, { data: localMatches }] =
    await Promise.all([
      (supabase as any)
        .from("scouting_entries")
        .select(
          "id,match_id,entry_type,payload,status,submitted_at,created_at,matches(id,match_number,match_type,tba_match_key),author:profiles!scouting_entries_scout_user_id_fkey(display_name)",
        )
        .eq("event_id", event.id)
        .eq("team_id", team.id)
        .eq("status", "submitted")
        .order("created_at", { ascending: false }),
      (supabase as any)
        .from("match_report_sources")
        .select("match_key,selected_entry_id")
        .eq("event_id", event.id)
        .eq("team_id", team.id),
      (supabase as any)
        .from("pit_photos")
        .select("storage_path")
        .eq("event_id", event.id)
        .eq("team_id", team.id)
        .order("created_at", { ascending: false }),
      (supabase as any)
        .from("matches")
        .select(
          "id,tba_match_key,match_number,match_type,status,scheduled_at,red_teams,blue_teams,red_score,blue_score",
        )
        .eq("event_id", event.id)
        .order("scheduled_at"),
    ]);

  const photoUrls = (
    await Promise.all(
      (photos ?? []).map(async (photo: any) => {
        const { data } = await supabase.storage.from("pit-photos").createSignedUrl(photo.storage_path, 3600);
        return data?.signedUrl;
      }),
    )
  ).filter(Boolean) as string[];
  // Drafts are excluded in the query, so pit, pre-scout and match lists only show submitted reports.
  const submittedEntries = (entries ?? []).filter((entry: any) => entry.entry_type === "match");
  const byType = (type: string) => (entries ?? []).filter((entry: any) => entry.entry_type === type);
  const countedEntries = selectedMatchReportEntries(
    competitiveMatchEntries(submittedEntries),
    (reportSources ?? []).map((source: any) => ({ ...source, team_id: team.id })),
  );
  const stats = calculateScoutStats(countedEntries, season);
  const extraAnswers = summarizeExtraAnswers(countedEntries.map((entry: any) => entry.payload));
  const teamMatches = ((localMatches ?? []) as LocalMatch[]).filter((match) =>
    [...(match.red_teams ?? []), ...(match.blue_teams ?? [])].includes(team.id),
  );
  const reportsByMatchId = new Map<string, any[]>();
  for (const entry of submittedEntries)
    if (entry.matches?.id)
      reportsByMatchId.set(entry.matches.id, [...(reportsByMatchId.get(entry.matches.id) ?? []), entry]);

  const { rankings, oprs } = event.is_manual
    ? { rankings: [], oprs: {} as Record<string, number> }
    : await fetchTbaRankings(event.event_key, remaps);
  const tba = rankings.find((ranking) => ranking.team_key === `frc${team.team_number}`);
  const opr = oprs[`frc${team.team_number}`];

  const toTimeline = (match: LocalMatch): TimelineMatch => {
    const red = match.red_teams.includes(team.id);
    const ours = red ? match.red_score : match.blue_score;
    const theirs = red ? match.blue_score : match.red_score;
    // TBA represents a match without final scores as -1 / -1. Treat it as
    // pending rather than displaying a misleading tied result.
    const hasFinalScore = typeof ours === "number" && ours >= 0 && typeof theirs === "number" && theirs >= 0;
    const outcome = hasFinalScore ? (ours > theirs ? "win" : ours < theirs ? "loss" : "tie") : "pending";
    const reports = reportsByMatchId.get(match.id) ?? [];
    const matchType = match.match_type as TimelineMatch["matchType"];
    const tbaMatchKey = match.tba_match_key;
    return {
      id: match.id,
      sourceKey: `scheduled:${match.id}`,
      selectedReportId:
        (reportSources ?? []).find((source: any) => source.match_key === `scheduled:${match.id}`)
          ?.selected_entry_id ?? null,
      label: localMatchLabel(match),
      axisLabel: compactMatchLabel(match),
      matchType,
      roundOrder: matchRoundOrder({ match_type: matchType, tba_match_key: tbaMatchKey }),
      alliance: red ? "red" : "blue",
      outcome,
      score: hasFinalScore ? `${ours} – ${theirs}` : "Not played",
      tbaUrl: !match.tba_match_key.startsWith("manual_")
        ? `https://www.thebluealliance.com/match/${match.tba_match_key}`
        : undefined,
      reports: reports.map((report) => ({
        id: report.id,
        payload: report.payload ?? {},
        scout: report.author?.display_name ?? "Scout",
      })),
      hasScout: reports.length > 0,
    };
  };
  const manualReportsByMatchKey = new Map<string, any[]>();
  submittedEntries
    .filter((entry: any) => !entry.match_id)
    .forEach((entry: any, index: number) => {
      const key = matchReportKey(entry, index);
      manualReportsByMatchKey.set(key, [...(manualReportsByMatchKey.get(key) ?? []), entry]);
    });
  const manualTimeline = [...manualReportsByMatchKey.entries()]
    .map(([sourceKey, reports]): TimelineMatch | null => {
      const entry = reports[0];
      const details = entry?.payload?.manual_match;
      if (!details || typeof details !== "object" || Array.isArray(details)) return null;
      const stage = typeof details.stage === "string" ? details.stage.trim().toLowerCase() : "other";
      const matchType: TimelineMatch["matchType"] =
        stage === "qualification"
          ? "qualification"
          : stage === "practice"
            ? "practice"
            : ["quarterfinal", "semifinal", "final", "playoff"].includes(stage)
              ? "playoff"
              : "other";
      return {
        id: sourceKey,
        sourceKey,
        selectedReportId:
          (reportSources ?? []).find((source: any) => source.match_key === sourceKey)?.selected_entry_id ??
          null,
        label: manualMatchLabel(details),
        axisLabel: compactManualMatchLabel(details),
        matchType,
        roundOrder:
          matchType === "other" ? 6 : matchRoundOrder({ match_type: matchType, tba_match_key: null }),
        alliance: details.alliance === "blue" ? "blue" : "red",
        outcome: "pending",
        score: "Manual report",
        reports: reports.map((report) => ({
          id: report.id,
          payload: report.payload ?? {},
          scout: report.author?.display_name ?? "Scout",
        })),
        hasScout: true,
      };
    })
    .filter(Boolean) as TimelineMatch[];
  const timeline = [...teamMatches.map(toTimeline), ...manualTimeline].sort(
    (first, second) =>
      first.roundOrder - second.roundOrder ||
      first.label.localeCompare(second.label, undefined, { numeric: true }),
  );
  const preScoutEntries = byType("pre_scout");
  const preScoutCount = preScoutEntries.length;
  const pitEntries = byType("pit");
  const pitCount = pitEntries.length;
  const teamNames = Object.fromEntries(
    (eventTeams ?? []).map((row: any) => [
      row.team_id,
      `${row.teams ? eventTeamNumber(row.teams.team_number, remaps) : "Unknown"} · ${row.teams?.name ?? "team"}`,
    ]),
  );
  const displayNumber = eventTeamNumber(team.team_number, remaps);
  const nextMatch = findNextMatch(
    teamMatches,
    ((localMatches ?? []) as LocalMatch[]).some((match) => match.match_type === "qualification"),
    team.id,
  );
  const robotLine = [teamLink?.drivetrain_type, teamLink?.shooter_type].filter(Boolean).join(" · ");

  return (
    <AppShell active="Teams">
      <LiveRefresh
        tables={["scouting_entries", "match_report_sources", "pit_photos", "matches", "event_teams"]}
        eventId={event.id}
      />
      <PageHeader eyebrow={event.name} title={`Team ${displayNumber}`}>
        <Link className="button secondary" href={`/events/${event.event_key}/compare?a=${displayNumber}`}>
          Compare
        </Link>
      </PageHeader>

      <div className="st-team">
        <div className="st-team-main">
          <section className="card st-team-hero">
            <div className="st-team-badge" aria-hidden="true">
              {displayNumber}
            </div>
            <div className="st-team-id">
              <h2>{team.name}</h2>
              <p>{robotLine || "Robot profile not set"}</p>
              <div className="st-chips">
                <span className={`st-chip${tba?.rank ? " ink" : ""}`}>
                  {tba?.rank ? `Rank ${tba.rank}` : "Unranked"}
                </span>
                {tba?.record && (
                  <span className="st-chip">
                    {tba.record.wins}–{tba.record.losses}–{tba.record.ties}
                  </span>
                )}
                <span className="st-chip">OPR {opr != null ? opr.toFixed(1) : "—"}</span>
                <span className="st-chip">{stats.matches} scouted</span>
                {!event.is_manual && (
                  <Link
                    className="st-chip st-chip-link"
                    href={`https://www.thebluealliance.com/team/${team.team_number}`}
                    target="_blank"
                  >
                    TBA ↗
                  </Link>
                )}
              </div>
            </div>
            {nextMatch && (
              <div className="st-team-next">
                <span>
                  Next match
                  {nextMatch.scheduledAt ? (
                    <>
                      {" "}
                      · <LocalDateTime value={nextMatch.scheduledAt} format="time" />
                    </>
                  ) : null}
                </span>
                <strong>
                  {nextMatch.label} ·{" "}
                  <em className={nextMatch.alliance}>{nextMatch.alliance === "red" ? "Red" : "Blue"}</em>
                </strong>
              </div>
            )}
          </section>

          <section className="st-kpis" aria-label="Scouting averages">
            {season.stats.teamCards(stats).map((kpi) => (
              <div key={kpi.label} className="card st-kpi">
                <span className="stat-label">{kpi.label}</span>
                <strong>{kpi.value}</strong>
                <small className={kpi.warn ? "warn" : ""}>{kpi.detail}</small>
              </div>
            ))}
          </section>

          {extraAnswers.length > 0 && (
            <section className="card st-extra">
              <h2>Extra questions</h2>
              <dl>
                {extraAnswers.map((answer) => (
                  <div key={answer.id}>
                    <dt>
                      {answer.label}
                      <small>{answer.detail}</small>
                    </dt>
                    <dd>{answer.value}</dd>
                  </div>
                ))}
              </dl>
            </section>
          )}

          <TeamMatchTimeline
            seasonId={season.id}
            key={timeline.map((match) => `${match.id}:${match.selectedReportId ?? "combined"}`).join("|")}
            matches={timeline}
            teamNames={teamNames}
            organizationId={event.organization_id}
            eventId={event.id}
            teamId={team.id}
            canChooseReportSource={viewer?.role === "admin"}
          />
        </div>

        <aside className="st-team-side">
          <section className="card st-team-photo">
            <TeamPhotoCarousel photos={photoUrls} teamNumber={displayNumber} />
          </section>
          <TeamRobotProfile
            mechanism={season.robotMechanism}
            eventId={event.id}
            eventKey={event.event_key}
            teamId={team.id}
            teamNumber={team.team_number}
            drivetrainType={teamLink?.drivetrain_type ?? null}
            shooterType={teamLink?.shooter_type ?? null}
          />
          <section className="card st-research">
            <div className="st-card-head">
              <h2>Research</h2>
              <Link className="link" href="/scout/manual">
                Scouting forms →
              </Link>
            </div>
            {[
              { label: "Pit scouting", entries: pitEntries, count: pitCount, href: "/scout/pit" },
              {
                label: "Pre-scouting",
                entries: preScoutEntries,
                count: preScoutCount,
                href: "/scout/pre-scout",
              },
            ].map((group) =>
              group.entries.length ? (
                <details key={group.label} className="st-research-item">
                  <summary>
                    <span>
                      <strong>{group.label}</strong>
                      <small>
                        {group.count} report{group.count === 1 ? "" : "s"}
                      </small>
                    </span>
                    <span className="st-research-open">View</span>
                  </summary>
                  <div className="st-research-reports">
                    {group.entries.map((entry: any) => (
                      <section key={entry.id} className="st-research-report">
                        <div className="st-research-report-head">
                          <span>
                            {entry.author?.display_name ?? "Scout"} ·{" "}
                            {entry.submitted_at ? <LocalDateTime value={entry.submitted_at} /> : "Draft"}
                          </span>
                          <Link className="link" href={`/submissions/${entry.id}`}>
                            Open report →
                          </Link>
                        </div>
                        <PayloadGrid
                          payload={entry.payload ?? {}}
                          compact
                          seasonId={season.id}
                          teamNames={teamNames}
                        />
                      </section>
                    ))}
                  </div>
                </details>
              ) : (
                <div key={group.label} className="st-research-item empty">
                  <span>
                    <strong>{group.label}</strong>
                    <small>Not scouted yet</small>
                  </span>
                  <Link className="st-research-open" href={group.href}>
                    Scout
                  </Link>
                </div>
              ),
            )}
          </section>
        </aside>
      </div>
    </AppShell>
  );
}
