import { seasonForEvent } from "@wildcard/shared/src/seasons";
import { AppShell, PageHeader } from "@/components/app-shell";
import { getActiveEvent } from "@/lib/active-event";
import { getEventTeamRemaps } from "@/lib/event-team-remaps";
import { getExtraQuestionForms } from "@/lib/extra-questions";
import { createClient } from "@/lib/supabase/server";
import { eventTeamNumber } from "@/lib/tba-team-identity";
import { getViewerContext } from "@/lib/viewer-context";
import { AnyMatchForm } from "./any-match-form";

/**
 * The match form for any robot at the event in one page. Devices save it ahead of time, and the
 * offline worker (public/sw.js) opens it when a scout picks a robot whose own page was not saved.
 */
export default async function AnyMatchPage() {
  const [event, viewer, supabase] = await Promise.all([getActiveEvent(), getViewerContext(), createClient()]);
  if (!event || !viewer?.organizationId)
    return (
      <AppShell active="Scout">
        <PageHeader title="Match report" />
        <section className="card adm-empty">
          <h2>No event is active</h2>
          <p className="muted">Ask an admin to set one.</p>
        </section>
      </AppShell>
    );
  const season = seasonForEvent(event);
  const [{ data: matches }, { data: eventTeams }, { data: assignments }, remaps, extra] = await Promise.all([
    supabase
      .from("matches")
      .select("id,match_number,match_type,tba_match_key,red_teams,blue_teams")
      .eq("event_id", event.id),
    supabase.from("event_teams").select("team_id,teams(team_number,name)").eq("event_id", event.id),
    supabase
      .from("scouting_assignments")
      .select("id,match_id,team_id,matches!inner(event_id)")
      .eq("scout_user_id", viewer.userId)
      .eq("matches.event_id", event.id)
      .neq("status", "complete"),
    getEventTeamRemaps(event.id),
    getExtraQuestionForms(supabase, viewer.organizationId, season),
  ]);
  return (
    <AppShell active="Scout">
      <PageHeader title="Match report" />
      <AnyMatchForm
        seasonId={season.id}
        extraQuestions={extra.match}
        eventId={event.id}
        organizationId={viewer.organizationId}
        scoutUserId={viewer.userId}
        data={{
          matches: (matches ?? []).map(({ red_teams: red, blue_teams: blue, ...match }) => ({
            ...match,
            red,
            blue,
          })),
          teams: (eventTeams ?? [])
            .map((row) => {
              const team = row.teams as unknown as { team_number: number; name: string } | null;
              return {
                id: row.team_id,
                number: team?.team_number ?? 0,
                displayNumber: eventTeamNumber(team?.team_number ?? 0, remaps),
                name: team?.name ?? "Unknown team",
              };
            })
            .filter((team) => team.number > 0),
          assignments: (assignments ?? []).map((row) => ({
            id: row.id,
            matchId: row.match_id,
            teamId: row.team_id,
          })),
        }}
      />
    </AppShell>
  );
}
