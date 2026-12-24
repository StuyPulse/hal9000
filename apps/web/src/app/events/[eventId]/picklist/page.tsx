import { seasonForEvent } from "@wildcard/shared/src/seasons";
import { fetchTbaRankings } from "@/lib/tba-event-stats";
import { getEventTeamRemaps } from "@/lib/event-team-remaps";
import { eventTeamNumber } from "@/lib/tba-team-identity";
import { notFound, redirect } from "next/navigation";
import { AppShell, PageHeader } from "@/components/app-shell";
import { LiveRefresh } from "@/components/live-refresh";
import { createClient } from "@/lib/supabase/server";
import { getViewerContext, viewerCanManage } from "@/lib/viewer-context";
import {
  type TeamScoutEntry,
  calculateScoutStats,
  competitiveMatchEntries,
  groupByTeam,
  selectedMatchReportEntries,
} from "@/lib/scouting-stats";
import { getCompleteEventMatchReports } from "@/lib/event-match-reports";
import { PicklistBoard } from "./picklist-board";

async function getCompletePicklistHistory(supabase: any, eventId: string) {
  const rows: any[] = [];
  const pageSize = 1_000;
  for (let start = 0; ; start += pageSize) {
    const { data, error } = await supabase
      .from("picklist_change_log")
      .select(
        "id,team_id,actor_user_id,action,before_state,after_state,created_at,teams(team_number,name),profiles!picklist_change_log_actor_user_id_fkey(display_name)",
      )
      .eq("event_id", eventId)
      .order("created_at", { ascending: false })
      .range(start, start + pageSize - 1);
    if (error) throw error;
    rows.push(...(data ?? []));
    if ((data ?? []).length < pageSize) return rows;
  }
}

export default async function PicklistPage({ params }: { params: Promise<{ eventId: string }> }) {
  const { eventId: eventKey } = await params;
  const [viewer, supabase] = await Promise.all([getViewerContext(), createClient()]);
  if (!viewer?.organizationId) redirect("/dashboard");
  const { data: canViewPicklist } = await (supabase as any).rpc("can_view_picklist", {
    target_organization: viewer.organizationId,
  });
  if (!canViewPicklist)
    return (
      <AppShell active="Picklist">
        <PageHeader eyebrow="Strategy access" title="Picklist unavailable." />
        <section className="card">
          <h2>Picklist access is restricted.</h2>
          <p className="muted">Ask an administrator if you need access to the team picklist.</p>
        </section>
      </AppShell>
    );
  const canEdit =
    viewer.role === "global_scout" ||
    viewer.role === "strategist" ||
    viewer.role === "master" ||
    viewerCanManage(viewer);
  // Mirrors the picklist_categories delete policy; tier creators may also delete their own tiers.
  const canDeleteAnyTier = viewer.role === "global_scout" || viewerCanManage(viewer);
  const { data: event } = await supabase
    .from("events")
    .select("id,name,event_key,starts_at,is_manual")
    .eq("event_key", eventKey)
    .eq("organization_id", viewer.organizationId)
    .maybeSingle();
  if (!event) notFound();
  const remaps = await getEventTeamRemaps(event.id);
  const loadTba = async () => {
    const { rankings, oprs } = event.is_manual
      ? { rankings: [], oprs: {} }
      : await fetchTbaRankings(event.event_key, remaps);
    return {
      oprs: oprs as Record<string, number>,
      eventRanks: new Map(
        rankings
          .filter((ranking) => typeof ranking.rank === "number")
          .map((ranking) => [Number(ranking.team_key?.slice(3)), ranking.rank!]),
      ),
    };
  };
  const [
    { data: categoryRows },
    { data: tagRows },
    { data: eventTeamRows },
    { data: rankingRows },
    { data: reportSources },
    matchReports,
    changeRows,
    { oprs, eventRanks },
  ] = await Promise.all([
    (supabase as any)
      .from("picklist_categories")
      .select("id,name,color,sort_order,created_by")
      .eq("organization_id", viewer.organizationId)
      .order("sort_order")
      .order("name"),
    (supabase as any)
      .from("picklist_tags")
      .select("id,name,color,sort_order")
      .eq("organization_id", viewer.organizationId)
      .order("sort_order")
      .order("name"),
    supabase.from("event_teams").select("team_id,teams(id,team_number,name)").eq("event_id", event.id),
    (supabase as any)
      .from("shared_picklist_rankings")
      .select("id,team_id,category_id,rank,note,selected,tag_ids,created_by,updated_by,updated_at")
      .eq("event_id", event.id),
    (supabase as any)
      .from("match_report_sources")
      .select("team_id,match_key,selected_entry_id")
      .eq("event_id", event.id),
    getCompleteEventMatchReports(supabase, event.id),
    // Revision history is intentionally complete. A picklist is a shared strategy
    // document, so an older decision must remain reachable and restorable.
    getCompletePicklistHistory(supabase, event.id),
    loadTba(),
  ]);
  const season = seasonForEvent(event);
  const statsByTeam = new Map<string, ReturnType<typeof calculateScoutStats>>();
  const reportsByTeam = groupByTeam<TeamScoutEntry>(matchReports);
  for (const row of eventTeamRows ?? []) {
    const reports = reportsByTeam.get(row.team_id) ?? [];
    statsByTeam.set(
      row.team_id,
      calculateScoutStats(
        selectedMatchReportEntries(competitiveMatchEntries(reports), reportSources ?? []),
        season,
      ),
    );
  }
  const teams = (eventTeamRows ?? [])
    .map((row: any) =>
      row.teams
        ? {
            ...row.teams,
            displayNumber: eventTeamNumber(row.teams.team_number, remaps),
            opr: Number(oprs[`frc${row.teams.team_number}`] ?? 0),
            eventRank: eventRanks.get(row.teams.team_number) ?? null,
            scouting: statsByTeam.get(row.team_id) ?? null,
          }
        : null,
    )
    .filter(Boolean)
    .sort((a: any, b: any) => b.opr - a.opr || a.team_number - b.team_number);
  return (
    <AppShell active="Picklist">
      <LiveRefresh tables={["picklist_categories", "picklist_tags"]} />
      <LiveRefresh
        tables={[
          "shared_picklist_rankings",
          "picklist_change_log",
          "scouting_entries",
          "match_report_sources",
        ]}
        eventId={event.id}
      />
      <PageHeader eyebrow={event.name} title="Picklist." />
      <PicklistBoard
        seasonId={season.id}
        organizationId={viewer.organizationId}
        eventId={event.id}
        eventKey={eventKey}
        userId={viewer.userId}
        canEdit={canEdit}
        canDeleteAnyTier={canDeleteAnyTier}
        categories={categoryRows ?? []}
        tags={tagRows ?? []}
        teams={teams}
        rankings={rankingRows ?? []}
        changes={changeRows.map((change: any) => ({
          ...change,
          teams: change.teams
            ? { ...change.teams, displayNumber: eventTeamNumber(change.teams.team_number, remaps) }
            : null,
        }))}
      />
    </AppShell>
  );
}
