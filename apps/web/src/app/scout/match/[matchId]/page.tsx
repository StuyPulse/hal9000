import Link from "next/link";
import { getEventTeamRemaps } from "@/lib/event-team-remaps";
import { eventTeamNumber } from "@/lib/tba-team-identity";
import { notFound } from "next/navigation";
import { AppShell, PageHeader } from "@/components/app-shell";
import { createClient } from "@/lib/supabase/server";
import { seasonForEvent } from "@wildcard/shared/src/seasons";
import { SeasonMatchForm } from "@/components/scouting-blocks/match-forms";
import { getViewerContext, viewerCanManage } from "@/lib/viewer-context";
import { matchLabel } from "@/lib/match-label";
import { getExtraQuestionForms } from "@/lib/extra-questions";

export default async function ScoutMatchPage({
  params,
  searchParams,
}: {
  params: Promise<{ matchId: string }>;
  searchParams: Promise<{ assignment?: string; team?: string; edit?: string; returnTo?: string }>;
}) {
  const { matchId } = await params;
  const {
    assignment,
    team: requestedTeamId,
    edit: editingEntryId,
    returnTo: requestedReturnTo,
  } = await searchParams;
  const [viewer, supabase] = await Promise.all([getViewerContext(), createClient()]);
  const { data: match } = await supabase
    .from("matches")
    .select("id,event_id,match_number,match_type,tba_match_key,red_teams,blue_teams")
    .eq("id", matchId)
    .maybeSingle();
  if (!match) notFound();
  const [{ data: editingEntry }, { data: event }] = await Promise.all([
    viewer && editingEntryId
      ? (supabase as any)
          .from("scouting_entries")
          .select("id,event_id,match_id,team_id,scout_user_id,payload")
          .eq("id", editingEntryId)
          .maybeSingle()
      : Promise.resolve({ data: null }),
    // The event's season picks which match form to show.
    supabase.from("events").select("event_key,starts_at").eq("id", match.event_id).maybeSingle(),
  ]);
  const canEditEntry =
    editingEntry &&
    viewer &&
    editingEntry.event_id === match.event_id &&
    editingEntry.match_id === matchId &&
    (editingEntry.scout_user_id === viewer.userId || viewerCanManage(viewer));
  if (editingEntryId && !canEditEntry) notFound();
  const { data: assignmentRow } =
    !editingEntryId && viewer && assignment
      ? await supabase
          .from("scouting_assignments")
          .select("id,team_id,teams(team_number,name)")
          .eq("id", assignment)
          .eq("match_id", matchId)
          .eq("scout_user_id", viewer.userId)
          .maybeSingle()
      : { data: null };
  const { data: manualTeam } =
    !assignmentRow && requestedTeamId
      ? await supabase
          .from("event_teams")
          .select("team_id,teams(team_number,name)")
          .eq("event_id", match.event_id)
          .eq("team_id", requestedTeamId)
          .maybeSingle()
      : { data: null };
  const selectedTeamId = editingEntry?.team_id ?? assignmentRow?.team_id ?? manualTeam?.team_id;
  if (!selectedTeamId || ![...match.red_teams, ...match.blue_teams].includes(selectedTeamId))
    return (
      <AppShell active="Scout">
        <PageHeader eyebrow={matchLabel(match)} title="Pick a robot" />
        <section className="card adm-empty">
          <h2>No robot chosen yet</h2>
          <p className="muted">Choose which of the six robots in this match you are scouting.</p>
          <Link className="button" href={`/scout/match?match=${match.id}`}>
            Pick a robot
          </Link>
        </section>
      </AppShell>
    );
  // Reopen the viewer's saved draft for this slot instead of a blank form, and
  // tell the form which IDs are already submitted so it never reuses them.
  const { data: ownEntries } =
    !editingEntry && viewer
      ? await (supabase as any)
          .from("scouting_entries")
          .select("id,assignment_id,status,payload")
          .eq("event_id", match.event_id)
          .eq("match_id", match.id)
          .eq("team_id", selectedTeamId)
          .eq("scout_user_id", viewer.userId)
          .eq("entry_type", "match")
          .order("updated_at", { ascending: false })
      : { data: [] };
  const ownSlotEntries = (ownEntries ?? []) as {
    id: string;
    assignment_id: string | null;
    status: string;
    payload: Record<string, unknown> | null;
  }[];
  const drafts = ownSlotEntries.filter((entry) => entry.status === "draft");
  const draftEntry =
    drafts.find((entry) => assignmentRow && entry.assignment_id === assignmentRow.id) ?? drafts[0] ?? null;
  const submittedEntryIds = ownSlotEntries
    .filter((entry) => entry.status !== "draft")
    .map((entry) => entry.id);
  const { data: editingTeam } = editingEntry
    ? await supabase
        .from("event_teams")
        .select("teams(team_number,name)")
        .eq("event_id", match.event_id)
        .eq("team_id", editingEntry.team_id)
        .maybeSingle()
    : { data: null };
  const team = (editingTeam?.teams ?? assignmentRow?.teams ?? manualTeam?.teams) as unknown as {
    team_number: number;
    name: string;
  } | null;
  const { data: eventTeams } = await supabase
    .from("event_teams")
    .select("team_id,teams(team_number)")
    .eq("event_id", match.event_id);
  const remaps = await getEventTeamRemaps(match.event_id);
  const teamNumbers = new Map((eventTeams ?? []).map((row: any) => [row.team_id, row.teams?.team_number]));
  const red = match.red_teams.includes(selectedTeamId);
  const others = (red ? match.blue_teams : match.red_teams).map((id: string) => ({
    id,
    number: teamNumbers.get(id) ?? 0,
    displayNumber: eventTeamNumber(Number(teamNumbers.get(id) ?? 0), remaps),
    alliance: red ? ("blue" as const) : ("red" as const),
  }));
  const returnTo =
    requestedReturnTo?.startsWith("/") && !requestedReturnTo.startsWith("//") ? requestedReturnTo : undefined;
  if (!viewer?.organizationId) notFound();
  const season = seasonForEvent(event);
  const extra = await getExtraQuestionForms(supabase, viewer.organizationId, season);
  return (
    <AppShell active={assignmentRow ? "My assignments" : "Manual scouting"}>
      <div className={`match-page-header ${red ? "red" : "blue"}`}>
        <PageHeader
          eyebrow={`${matchLabel(match)} · ${red ? "Red" : "Blue"} alliance`}
          title={`${team ? eventTeamNumber(team.team_number, remaps) : "—"} · ${team?.name}`}
        />
      </div>
      <SeasonMatchForm
        seasonId={season.id}
        extraQuestions={extra.match}
        eventId={match.event_id}
        organizationId={viewer.organizationId}
        scoutUserId={viewer.userId}
        matchId={match.id}
        teamId={selectedTeamId}
        assignmentId={assignmentRow?.id ?? draftEntry?.assignment_id ?? undefined}
        alliance={red ? "red" : "blue"}
        otherTeams={others}
        editingEntryId={editingEntry?.id}
        draftEntryId={draftEntry?.id}
        submittedEntryIds={submittedEntryIds}
        initialPayload={editingEntry?.payload ?? draftEntry?.payload ?? {}}
        returnTo={returnTo}
      />
    </AppShell>
  );
}
