import { getEventTeamRemaps } from "@/lib/event-team-remaps";
import { eventTeamNumber } from "@/lib/tba-team-identity";
import Link from "next/link";
import { AppShell, PageHeader } from "@/components/app-shell";
import { getActiveEvent } from "@/lib/active-event";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { getViewerContext, viewerCanManage } from "@/lib/viewer-context";
import { notFound } from "next/navigation";
import { seasonForEvent } from "@wildcard/shared/src/seasons";
import { SeasonMatchForm } from "@/components/scouting-blocks/match-forms";
import { manualMatchLabel } from "@/lib/match-label";
import { getExtraQuestionForms } from "@/lib/extra-questions";

const stageNames: Record<string, string> = {
  qualification: "Qualification",
  practice: "Practice",
  quarterfinal: "Quarterfinal",
  semifinal: "Semifinal",
  final: "Final",
  other: "Other / exception",
};

export default async function ManualMatchFormPage({
  searchParams,
}: {
  searchParams: Promise<{
    team?: string;
    stage?: string;
    match?: string;
    alliance?: string;
    edit?: string;
    returnTo?: string;
  }>;
}) {
  const {
    team: requestedTeamId,
    stage: requestedStage,
    match: requestedLabel,
    alliance: requestedAlliance,
    edit: editingEntryId,
    returnTo: requestedReturnTo,
  } = await searchParams;
  const event = await getActiveEvent();
  const [supabase, viewer] = await Promise.all([createClient(), getViewerContext()]);
  const database: any = createAdminClient();
  const { data: editingEntry } =
    event && viewer && editingEntryId
      ? await database
          .from("scouting_entries")
          .select("id,organization_id,event_id,team_id,match_id,scout_user_id,entry_type,payload")
          .eq("id", editingEntryId)
          .maybeSingle()
      : { data: null };
  const editingManualMatch =
    editingEntry?.payload?.manual_match &&
    typeof editingEntry.payload.manual_match === "object" &&
    !Array.isArray(editingEntry.payload.manual_match);
  if (
    editingEntryId &&
    (!editingEntry ||
      !event ||
      editingEntry.organization_id !== viewer?.organizationId ||
      editingEntry.event_id !== event.id ||
      editingEntry.entry_type !== "match" ||
      !editingManualMatch ||
      (editingEntry.scout_user_id !== viewer?.userId && !viewerCanManage(viewer)))
  )
    notFound();

  const manualMetadata =
    editingEntry?.payload?.manual_match &&
    typeof editingEntry.payload.manual_match === "object" &&
    !Array.isArray(editingEntry.payload.manual_match)
      ? (editingEntry.payload.manual_match as Record<string, unknown>)
      : {};
  const stage = editingEntry
    ? typeof manualMetadata.stage === "string" && manualMetadata.stage.trim()
      ? manualMetadata.stage
      : "Manual match"
    : requestedStage && stageNames[requestedStage]
      ? stageNames[requestedStage]
      : stageNames.other;
  const label = editingEntry
    ? typeof manualMetadata.label === "string" && manualMetadata.label.trim()
      ? manualMetadata.label
      : undefined
    : requestedLabel;
  const alliance = editingEntry
    ? manualMetadata.alliance === "red" || manualMetadata.alliance === "blue"
      ? manualMetadata.alliance
      : "red"
    : requestedAlliance === "red" || requestedAlliance === "blue"
      ? requestedAlliance
      : null;
  const teamId = requestedTeamId ?? editingEntry?.team_id;
  const { data: selectedEventTeam } =
    event && teamId
      ? await supabase
          .from("event_teams")
          .select("team_id,teams(team_number,name)")
          .eq("event_id", event.id)
          .eq("team_id", teamId)
          .maybeSingle()
      : { data: null };

  if (!event || !selectedEventTeam || !alliance)
    return (
      <AppShell active="Scout">
        <PageHeader eyebrow={event?.name ?? "No active event"} title="Choose a manual report setup." />
        <section className="card">
          <p className="muted">
            Choose a team and alliance from the active event before opening a manual match report.
          </p>
          <div className="section">
            <Link className="button" href="/scout/match#manual">
              Back to manual report setup
            </Link>
          </div>
        </section>
      </AppShell>
    );

  const remaps = await getEventTeamRemaps(event.id);
  const team = selectedEventTeam.teams as unknown as { team_number: number; name: string } | null;
  const { data: eventTeams } = await supabase
    .from("event_teams")
    .select("team_id,teams(team_number,name)")
    .eq("event_id", event.id);
  const numericLabel = label?.trim() ?? "";
  const normalizedStage = stage.trim().toLowerCase();
  const matchType =
    normalizedStage === "qualification" || normalizedStage === "practice"
      ? normalizedStage
      : ["quarterfinal", "semifinal", "final"].includes(normalizedStage)
        ? "playoff"
        : null;
  const { data: scheduledCandidates } =
    matchType && /^\d+$/.test(numericLabel)
      ? await supabase
          .from("matches")
          .select("id,red_teams,blue_teams")
          .eq("event_id", event.id)
          .eq("match_type", matchType)
          .eq("match_number", Number(numericLabel))
      : { data: [] };
  // The fallback form should become a scheduled report only when the entered
  // details identify one actual slot. An exception stays manual rather than
  // risking a bad link to a similarly numbered playoff match.
  const matchingCandidates = (scheduledCandidates ?? []).filter((match) =>
    [...match.red_teams, ...match.blue_teams].includes(selectedEventTeam.team_id),
  );
  const scheduledMatch = matchingCandidates.length === 1 ? matchingCandidates[0] : null;
  const opposingTeamIds = scheduledMatch
    ? scheduledMatch.red_teams.includes(selectedEventTeam.team_id)
      ? scheduledMatch.blue_teams
      : scheduledMatch.red_teams
    : null;
  const otherTeams = (
    opposingTeamIds ??
    (eventTeams ?? []).filter((row) => row.team_id !== selectedEventTeam.team_id).map((row) => row.team_id)
  ).map((teamId: string) => {
    const eventTeam = (eventTeams ?? []).find((row) => row.team_id === teamId);
    return {
      id: teamId,
      number: (eventTeam as any)?.teams?.team_number ?? 0,
      displayNumber: eventTeamNumber((eventTeam as any)?.teams?.team_number ?? 0, remaps),
      alliance: "manual" as const,
    };
  });

  // Reopen the viewer's saved draft for this slot (same key the form uses):
  // the scheduled match when one was identified, otherwise the stage and label.
  // An unlabeled report has no slot and always starts fresh.
  const slotLabel = label?.trim() ?? "";
  const draftQuery =
    !editingEntry && viewer && (scheduledMatch || slotLabel)
      ? (supabase as any)
          .from("scouting_entries")
          .select("id,status,payload")
          .eq("event_id", event.id)
          .eq("team_id", selectedEventTeam.team_id)
          .eq("scout_user_id", viewer.userId)
          .eq("entry_type", "match")
          .order("updated_at", { ascending: false })
      : null;
  const { data: ownEntries } = draftQuery
    ? await (scheduledMatch ? draftQuery.eq("match_id", scheduledMatch.id) : draftQuery.is("match_id", null))
    : { data: [] };
  const ownSlotEntries = (
    (ownEntries ?? []) as { id: string; status: string; payload: Record<string, unknown> | null }[]
  ).filter((entry) => {
    if (scheduledMatch) return true;
    const manual = entry.payload?.manual_match as Record<string, unknown> | undefined;
    return (
      typeof manual?.stage === "string" &&
      manual.stage.trim().toLowerCase() === normalizedStage &&
      typeof manual.label === "string" &&
      manual.label.trim().toLowerCase() === slotLabel.toLowerCase()
    );
  });
  const draftEntry = ownSlotEntries.find((entry) => entry.status === "draft") ?? null;
  const submittedEntryIds = ownSlotEntries
    .filter((entry) => entry.status !== "draft")
    .map((entry) => entry.id);
  const returnTo =
    requestedReturnTo?.startsWith("/") && !requestedReturnTo.startsWith("//") ? requestedReturnTo : undefined;
  if (!viewer?.organizationId) notFound();
  const season = seasonForEvent(event);
  const extra = await getExtraQuestionForms(supabase, viewer.organizationId, season);
  return (
    <AppShell active="Scout">
      <PageHeader
        eyebrow={`${manualMatchLabel({ stage, label })} · ${alliance} alliance`}
        title={`${team ? eventTeamNumber(team.team_number, remaps) : "—"} · ${team?.name}`}
      />
      <SeasonMatchForm
        seasonId={season.id}
        extraQuestions={extra.match}
        eventId={event.id}
        organizationId={viewer.organizationId}
        scoutUserId={viewer.userId}
        matchId={scheduledMatch?.id}
        teamId={selectedEventTeam.team_id}
        alliance={alliance}
        otherTeams={otherTeams}
        manualMatch={{ stage, label, alliance }}
        manualTeams={(eventTeams ?? [])
          .map((row: any) => ({
            id: row.team_id,
            number: row.teams?.team_number ?? 0,
            displayNumber: eventTeamNumber(row.teams?.team_number ?? 0, remaps),
            name: row.teams?.name ?? "Unknown team",
          }))
          .filter((team) => team.number > 0)}
        editingEntryId={editingEntry?.id}
        draftEntryId={draftEntry?.id}
        submittedEntryIds={submittedEntryIds}
        initialPayload={editingEntry?.payload ?? draftEntry?.payload ?? {}}
        returnTo={returnTo}
      />
    </AppShell>
  );
}
