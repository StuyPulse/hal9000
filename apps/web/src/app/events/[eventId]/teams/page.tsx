import { getEventTeamRemaps } from "@/lib/event-team-remaps";
import { eventTeamNumber } from "@/lib/tba-team-identity";
import Link from "next/link";
import { AppShell, PageHeader } from "@/components/app-shell";
import { createClient } from "@/lib/supabase/server";
import { getViewerContext, viewerCanManage } from "@/lib/viewer-context";
import { EventSelector } from "@/components/event-selector";
import { AddEventTeamForm } from "@/components/add-event-team-form";

export default async function TeamsPage({ params }: { params: Promise<{ eventId: string }> }) {
  const { eventId: eventKey } = await params;
  const [supabase, viewer] = await Promise.all([createClient(), getViewerContext()]);
  const [{ data: event }, { data: events }] = await Promise.all([
    supabase.from("events").select("id,name,event_key,is_manual").eq("event_key", eventKey).maybeSingle(),
    viewer?.organizationId
      ? supabase
          .from("events")
          .select("event_key,name,status")
          .eq("organization_id", viewer.organizationId)
          .order("starts_at", { ascending: false })
      : Promise.resolve({ data: [] }),
  ]);
  const { data } = event
    ? await supabase.from("event_teams").select("teams(id,team_number,name)").eq("event_id", event.id)
    : { data: [] };
  const remaps = await getEventTeamRemaps(event?.id);
  const teams = (data ?? [])
    .map((row: any) => row.teams)
    .filter(Boolean)
    .sort((a: any, b: any) => a.team_number - b.team_number);

  const canManage = Boolean(event && viewerCanManage(viewer));

  return (
    <AppShell active="Teams">
      <PageHeader eyebrow={event?.name ?? "Event directory"} title="Teams." />
      <div className={`st-dir${canManage ? " with-side" : ""}`}>
        <section className="card st-dir-card">
          <div className="st-card-head st-dir-head">
            <div>
              <h2>{teams.length} teams</h2>
              <p className="st-sub">{event?.name ?? "No event selected"}</p>
            </div>
            <EventSelector events={(events ?? []) as any} value={eventKey} />
          </div>
          {teams.length ? (
            <ul className="st-dir-grid">
              {teams.map((team: any) => (
                <li key={team.id}>
                  <Link className="st-dir-team" href={`/events/${eventKey}/teams/${team.team_number}`}>
                    <span className="team-tag md">{eventTeamNumber(team.team_number, remaps)}</span>
                    <span className="st-dir-name">{team.name}</span>
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <p className="st-empty">
              No teams at this event yet.
              {canManage ? " Add one with its team number." : " Ask an admin to add them."}
            </p>
          )}
        </section>
        {event && canManage && (
          <section className="card st-dir-add">
            <div className="st-card-head">
              <h2>Add a team</h2>
            </div>
            <AddEventTeamForm eventId={event.id} />
          </section>
        )}
      </div>
    </AppShell>
  );
}
