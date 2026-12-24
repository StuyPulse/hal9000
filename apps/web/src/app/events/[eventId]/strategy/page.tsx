import { getEventTeamRemaps } from "@/lib/event-team-remaps";
import { eventTeamNumber } from "@/lib/tba-team-identity";
import { AppShell, PageHeader } from "@/components/app-shell";
import { LiveRefresh } from "@/components/live-refresh";
import {
  type TeamScoutEntry,
  calculateScoutStats,
  competitiveMatchEntries,
  groupByTeam,
  practiceMatchEntries,
  selectedMatchReportEntries,
} from "@/lib/scouting-stats";
import { seasonForEvent } from "@wildcard/shared/src/seasons";
import { createClient } from "@/lib/supabase/server";
import { getViewerContext } from "@/lib/viewer-context";
import { getCompleteEventMatchReports } from "@/lib/event-match-reports";
import { MatchStrategyPanel } from "./match-strategy-panel";

export default async function MatchStrategyPage({
  params,
  searchParams,
}: {
  params: Promise<{ eventId: string }>;
  searchParams: Promise<{ match?: string }>;
}) {
  const { eventId: eventKey } = await params;
  const { match: requestedMatchId } = await searchParams;
  const [supabase, viewer] = await Promise.all([createClient(), getViewerContext()]);
  const { data: event } = await supabase
    .from("events")
    .select("id,name,event_key,starts_at,organization_id")
    .eq("event_key", eventKey)
    .maybeSingle();
  if (!event)
    return (
      <AppShell active="Match plan">
        <PageHeader eyebrow="Match strategy" title="Event unavailable." />
        <section className="card">
          <p className="muted">This event could not be found.</p>
        </section>
      </AppShell>
    );
  const [{ data: matches }, { data: eventTeams }, entries, { data: reportSources }, { data: drawing }] =
    await Promise.all([
      supabase
        .from("matches")
        .select("id,tba_match_key,match_number,match_type,scheduled_at,status,red_teams,blue_teams")
        .eq("event_id", event.id)
        .order("scheduled_at", { nullsFirst: false })
        .order("match_number"),
      supabase.from("event_teams").select("team_id,teams(team_number,name)").eq("event_id", event.id),
      getCompleteEventMatchReports(supabase, event.id),
      (supabase as any)
        .from("match_report_sources")
        .select("team_id,match_key,selected_entry_id")
        .eq("event_id", event.id),
      viewer?.userId
        ? (supabase as any)
            .from("strategy_drawings")
            .select("strokes")
            .eq("event_id", event.id)
            .eq("user_id", viewer.userId)
            .maybeSingle()
        : Promise.resolve({ data: null }),
    ]);
  const season = seasonForEvent(event);
  const playedQualificationTeams = new Set<string>();
  for (const match of matches ?? [])
    if (match.match_type === "qualification" && match.status === "played")
      for (const teamId of [...(match.red_teams ?? []), ...(match.blue_teams ?? [])])
        playedQualificationTeams.add(teamId);
  const entriesByTeam = groupByTeam<TeamScoutEntry>(entries);
  const remaps = await getEventTeamRemaps(event.id);
  const teams = (eventTeams ?? [])
    .map((link: any) => {
      const teamEntries = entriesByTeam.get(link.team_id) ?? [];
      const statEntries = selectedMatchReportEntries(
        playedQualificationTeams.has(link.team_id)
          ? competitiveMatchEntries(teamEntries)
          : practiceMatchEntries(teamEntries),
        reportSources ?? [],
      );
      return {
        id: link.team_id,
        number: link.teams?.team_number ?? 0,
        displayNumber: eventTeamNumber(link.teams?.team_number ?? 0, remaps),
        name: link.teams?.name ?? "Unknown team",
        stats: calculateScoutStats(statEntries, season),
      };
    })
    .sort((left, right) => left.number - right.number);
  const scheduledMatches = (matches ?? []).map((match: any) => ({
    id: match.id,
    key: match.tba_match_key,
    number: match.match_number,
    type: match.match_type,
    scheduledAt: match.scheduled_at,
    status: match.status,
    red: match.red_teams ?? [],
    blue: match.blue_teams ?? [],
  }));
  return (
    <AppShell active="Match plan">
      <LiveRefresh
        tables={["matches", "event_teams", "scouting_entries", "match_report_sources"]}
        eventId={event.id}
      />
      <PageHeader eyebrow={event.name} title="Match plan." />
      <MatchStrategyPanel
        seasonId={season.id}
        matches={scheduledMatches}
        teams={teams}
        eventId={event.id}
        eventKey={eventKey}
        organizationId={event.organization_id}
        userId={viewer?.userId ?? null}
        requestedMatchId={requestedMatchId}
        initialStrokes={Array.isArray((drawing as any)?.strokes) ? (drawing as any).strokes : []}
      />
    </AppShell>
  );
}
