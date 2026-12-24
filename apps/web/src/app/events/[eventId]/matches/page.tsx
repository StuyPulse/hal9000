import { getEventTeamRemaps } from "@/lib/event-team-remaps";
import { eventTeamNumber } from "@/lib/tba-team-identity";
import Link from "next/link";
import { AppShell, PageHeader } from "@/components/app-shell";
import { GenerateAssignmentsForm } from "@/components/admin/assignment-rosters";
import { LiveRefresh } from "@/components/live-refresh";
import { ScheduleOfflineCache } from "@/components/schedule-offline-cache";
import { createClient } from "@/lib/supabase/server";
import { getViewerContext, viewerCanManage } from "@/lib/viewer-context";
import { MatchesBoard } from "./matches-board";

export default async function MatchesPage({ params }: { params: Promise<{ eventId: string }> }) {
  const { eventId: eventKey } = await params;
  const [supabase, viewer] = await Promise.all([createClient(), getViewerContext()]);
  const { data: event } = await supabase
    .from("events")
    .select("id,name,is_manual")
    .eq("event_key", eventKey)
    .maybeSingle();
  const [{ data: matches }, { data: eventTeams }, { data: rosters }] = await Promise.all([
    event
      ? supabase
          .from("matches")
          .select(
            "id,tba_match_key,match_number,match_type,red_teams,blue_teams,scheduled_at,status,red_score,blue_score",
          )
          .eq("event_id", event.id)
          .order("scheduled_at")
      : Promise.resolve({ data: [] }),
    event
      ? supabase.from("event_teams").select("team_id,teams(team_number,name)").eq("event_id", event.id)
      : Promise.resolve({ data: [] }),
    event && viewer?.organizationId
      ? (supabase as any)
          .from("scout_assignment_rosters")
          .select("id,name")
          .eq("organization_id", viewer.organizationId)
          .order("name")
      : Promise.resolve({ data: [] }),
  ]);
  const remaps = await getEventTeamRemaps(event?.id);
  const teams = (eventTeams ?? []).map((row: any) => ({
    id: row.team_id,
    number: row.teams?.team_number,
    displayNumber: eventTeamNumber(row.teams?.team_number, remaps),
    name: row.teams?.name ?? `Team ${row.teams?.team_number}`,
  }));
  const canManage = viewerCanManage(viewer);
  // Same "played" definition as the board and the home dashboard: "played", or the older "complete".
  const playedCount = (matches ?? []).filter(
    (match) => match.status === "played" || match.status === "complete",
  ).length;
  const subtitle = [
    event && event.name !== viewer?.activeEvent?.name ? event.name : null,
    `${(matches ?? []).length} ${(matches ?? []).length === 1 ? "match" : "matches"}`,
    `${playedCount} played`,
  ]
    .filter(Boolean)
    .join(" · ");
  return (
    <AppShell active="Matches">
      <ScheduleOfflineCache path={`/events/${eventKey}/matches`} />
      <LiveRefresh tables={["matches", "event_teams"]} eventId={event?.id} />
      <PageHeader eyebrow={event ? subtitle : "Event schedule"} title="Matches" />
      <MatchesBoard
        matches={(matches ?? []).map((match) => ({
          id: match.id,
          key: match.tba_match_key,
          number: match.match_number,
          type: match.match_type,
          red: match.red_teams,
          blue: match.blue_teams,
          scheduledAt: match.scheduled_at,
          status: match.status,
          redScore: match.red_score,
          blueScore: match.blue_score,
        }))}
        teams={teams}
        eventId={event?.id ?? ""}
        isManual={event?.is_manual ?? false}
        canManage={canManage}
      />
      {canManage && event && (
        <details className="admin-setup mx-admin">
          <summary>Scout assignments</summary>
          <div className="mx-admin-body">
            <div className="card-head">
              <p className="muted">Assignments fill in the shared match form.</p>
              <Link className="button secondary" href={`/admin/assignments?eventId=${event.id}`}>
                Assignment board
              </Link>
            </div>
            <GenerateAssignmentsForm
              eventId={event.id}
              rosters={(rosters ?? []).map((roster: any) => ({
                id: roster.id,
                name: roster.name,
                memberIds: [],
              }))}
            />
          </div>
        </details>
      )}
    </AppShell>
  );
}
