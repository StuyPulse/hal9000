import { notFound, redirect } from "next/navigation";
import { getViewerContext } from "@/lib/viewer-context";
import { createClient } from "@/lib/supabase/server";

// Team data lives on event team pages (/events/{event_key}/teams/{number}).
// This legacy URL forwards there for the active event, or to the event list.
export default async function TeamDetail({ params }: { params: Promise<{ teamId: string }> }) {
  const { teamId } = await params;
  const [supabase, viewer] = await Promise.all([createClient(), getViewerContext()]);
  const { data: team } = await supabase.from("teams").select("id,team_number").eq("id", teamId).maybeSingle();
  if (!team) notFound();
  const activeEvent = viewer?.activeEvent;
  const { data: eventLink } = activeEvent
    ? await supabase
        .from("event_teams")
        .select("team_id")
        .eq("event_id", activeEvent.id)
        .eq("team_id", team.id)
        .maybeSingle()
    : { data: null };
  redirect(
    activeEvent && eventLink ? `/events/${activeEvent.event_key}/teams/${team.team_number}` : "/events",
  );
}
