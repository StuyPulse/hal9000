import { getEventTeamRemaps } from "@/lib/event-team-remaps";
import { eventTeamNumber } from "@/lib/tba-team-identity";
import Link from "next/link";
import { ChevronRight, ClipboardList, FileText, Telescope, Wrench } from "lucide-react";
import { AppShell, PageHeader } from "@/components/app-shell";
import { PitPhotoUpload } from "@/components/pit-photo-upload";
import { getActiveEvent } from "@/lib/active-event";
import { createClient } from "@/lib/supabase/server";
import { getViewerContext } from "@/lib/viewer-context";

export default async function ManualPage() {
  const event = await getActiveEvent();
  const [supabase, viewer] = await Promise.all([createClient(), getViewerContext()]);
  const { data } = event
    ? await supabase.from("event_teams").select("team_id,teams(id,team_number,name)").eq("event_id", event.id)
    : { data: [] };
  const remaps = await getEventTeamRemaps(event?.id);
  const teams = (data ?? []).map((row: any) => ({
    id: row.team_id,
    number: row.teams?.team_number,
    displayNumber: eventTeamNumber(row.teams?.team_number, remaps),
    name: row.teams?.name,
  }));

  const forms = [
    { href: "/scout/match", title: "Match", note: "Scout a robot in a match", Icon: ClipboardList },
    { href: "/scout/pit", title: "Pit", note: "Robot details and photos", Icon: Wrench },
    { href: "/scout/pre-scout", title: "Pre-scout", note: "Plan before the event", Icon: Telescope },
    { href: "/scout/global", title: "Global", note: "Shared event document", Icon: FileText },
  ];

  return (
    <AppShell active="Scout">
      <PageHeader eyebrow={event?.name ?? "No active event"} title="Scout." />
      {event ? (
        <div className="sc-stack">
          <nav className="sc-launch" aria-label="Scouting forms">
            {forms.map(({ href, title, note, Icon }) => (
              <Link key={href} href={href} className="sc-launch-tile">
                <span className="sc-launch-icon">
                  <Icon size={20} aria-hidden="true" />
                </span>
                <b>{title}</b>
                <small>{note}</small>
                <ChevronRight className="sc-launch-arrow" size={18} aria-hidden="true" />
              </Link>
            ))}
          </nav>
          {viewer?.organizationId && (
            <PitPhotoUpload
              eventId={event.id}
              organizationId={viewer.organizationId}
              scoutUserId={viewer.userId}
              teams={teams}
            />
          )}
        </div>
      ) : (
        <section className="card sc-empty">
          <p className="muted">No event is active yet. Ask an admin to set one.</p>
        </section>
      )}
    </AppShell>
  );
}
