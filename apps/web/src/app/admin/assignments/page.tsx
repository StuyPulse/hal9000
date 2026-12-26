import { getEventTeamRemaps } from "@/lib/event-team-remaps";
import { eventTeamNumber } from "@/lib/tba-team-identity";
import Link from "next/link";
import { AppShell, PageHeader } from "@/components/app-shell";
import { AssignmentEditor, PrescoutAssignmentEditor } from "@/components/admin/assignment-editors";
import {
  ClearEventAssignmentsForm,
  GenerateAssignmentsForm,
  ScoutAssignmentRosters,
} from "@/components/admin/assignment-rosters";
import { LocalDateTime } from "@/components/local-date-time";
import { AccessNeeded, AdminStat } from "@/components/admin-ui";
import { AppSelect } from "@/components/app-select";
import { getActiveEvent } from "@/lib/active-event";
import { createClient } from "@/lib/supabase/server";
import { matchLabel, splitOpenMatches } from "@/lib/match-label";

const matchStatusLabel: Record<string, string> = {
  scheduled: "Upcoming",
  in_progress: "Live",
  complete: "Done",
  played: "Played",
  cancelled: "Cancelled",
};
type PageProps = { searchParams: Promise<{ eventId?: string }> };
export default async function AssignmentBoardPage({ searchParams }: PageProps) {
  const { eventId: requestedEventId } = await searchParams;
  const [supabase, viewerActiveEvent] = await Promise.all([createClient(), getActiveEvent()]);
  const {
    data: { user },
  } = await supabase.auth.getUser();
  const { data: membership } = user
    ? await supabase
        .from("organization_members")
        .select("organization_id")
        .eq("user_id", user.id)
        .in("role", ["admin", "developer"])
        .limit(1)
        .maybeSingle()
    : { data: null };
  if (!membership)
    return (
      <AppShell active="Assignments">
        <PageHeader eyebrow="Administration" title="Assignments" />
        <AccessNeeded>Only admins can manage scout assignments.</AccessNeeded>
      </AppShell>
    );
  const { data: events } = await supabase
    .from("events")
    .select("id,name,event_key,starts_at")
    .eq("organization_id", membership.organization_id)
    .order("starts_at", { ascending: false });
  const activeEventId = events?.some((event) => event.id === requestedEventId)
    ? requestedEventId!
    : events?.some((event) => event.id === viewerActiveEvent?.id)
      ? viewerActiveEvent!.id
      : events?.[0]?.id;
  if (!activeEventId)
    return (
      <AppShell active="Assignments">
        <PageHeader eyebrow="Administration" title="Assignments" />
        <section className="card adm-empty">
          <h2>No events yet</h2>
          <p className="muted">Import an event to start assigning scouts.</p>
          <Link className="button" href="/admin/sync">
            Import from TBA
          </Link>
        </section>
      </AppShell>
    );
  const [
    { data: scouts },
    { data: matches },
    { data: eventTeams },
    { data: prescoutAssignments },
    { data: rosters },
  ] = await Promise.all([
    supabase
      .from("organization_members")
      .select("user_id,profiles(display_name)")
      .eq("organization_id", membership.organization_id)
      .in("role", ["scout", "global_scout", "admin", "developer"])
      .order("created_at"),
    supabase
      .from("matches")
      .select("id,tba_match_key,match_number,match_type,red_teams,blue_teams,scheduled_at,status")
      .eq("event_id", activeEventId)
      .order("scheduled_at"),
    supabase.from("event_teams").select("team_id,teams(team_number,name)").eq("event_id", activeEventId),
    (supabase as any)
      .from("prescout_assignments")
      .select("team_id,scout_user_id")
      .eq("event_id", activeEventId),
    (supabase as any)
      .from("scout_assignment_rosters")
      .select("id,name")
      .eq("organization_id", membership.organization_id)
      .order("name"),
  ]);
  const rosterIds = (rosters ?? []).map((roster: any) => roster.id);
  const { data: rosterMembers } = rosterIds.length
    ? await (supabase as any)
        .from("scout_assignment_roster_members")
        .select("roster_id,user_id")
        .in("roster_id", rosterIds)
    : { data: [] };
  const matchIds = (matches ?? []).map((match) => match.id);
  const [{ data: assignments }, { data: submittedReports }] = await Promise.all([
    matchIds.length
      ? supabase
          .from("scouting_assignments")
          .select("id,match_id,team_id,scout_user_id,status")
          .eq("assignment_type", "objective")
          .in("match_id", matchIds)
      : Promise.resolve({ data: [] }),
    matchIds.length
      ? (supabase as any)
          .from("scouting_entries")
          .select(
            "match_id,team_id,scout_user_id,author:profiles!scouting_entries_scout_user_id_fkey(display_name)",
          )
          .eq("event_id", activeEventId)
          .eq("entry_type", "match")
          .eq("status", "submitted")
          .in("match_id", matchIds)
      : Promise.resolve({ data: [] }),
  ]);
  const remaps = await getEventTeamRemaps(activeEventId);
  const scoutOptions = (scouts ?? []).map((scout) => ({
    id: scout.user_id,
    name: (scout.profiles as unknown as { display_name: string } | null)?.display_name ?? "Unnamed scout",
  }));
  const scoutRosters = (rosters ?? []).map((roster: any) => ({
    id: roster.id,
    name: roster.name,
    memberIds: (rosterMembers ?? [])
      .filter((member: any) => member.roster_id === roster.id)
      .map((member: any) => member.user_id),
  }));
  const teamsById = new Map(
    (eventTeams ?? []).map((row) => [
      row.team_id,
      row.teams as unknown as { team_number: number; name: string } | null,
    ]),
  );
  const assignmentByMatchTeam = new Map<string, { scoutUserId: string; status: string }[]>();
  for (const assignment of assignments ?? [])
    assignmentByMatchTeam.set(`${assignment.match_id}:${assignment.team_id}`, [
      ...(assignmentByMatchTeam.get(`${assignment.match_id}:${assignment.team_id}`) ?? []),
      { scoutUserId: assignment.scout_user_id, status: assignment.status },
    ]);
  const submittersByMatchTeam = new Map<string, { userId: string; name: string }[]>();
  for (const report of submittedReports ?? []) {
    const key = `${report.match_id}:${report.team_id}`;
    const current = submittersByMatchTeam.get(key) ?? [];
    if (!current.some((submitter) => submitter.userId === report.scout_user_id))
      current.push({ userId: report.scout_user_id, name: report.author?.display_name ?? "Unnamed scout" });
    submittersByMatchTeam.set(key, current);
  }
  const prescoutByTeam = new Map<string, string[]>();
  for (const assignment of prescoutAssignments ?? [])
    prescoutByTeam.set(assignment.team_id, [
      ...(prescoutByTeam.get(assignment.team_id) ?? []),
      assignment.scout_user_id,
    ]);
  // Matches still to come first, then ones the event has moved past, then completed ones.
  const matchGroups = splitOpenMatches(matches ?? [], (match) => match.status === "played");
  const assignmentMatches = [...matchGroups.coming, ...matchGroups.skipped, ...matchGroups.done];
  const activeEvent = events?.find((event) => event.id === activeEventId);
  // Display-only coverage numbers for the header cards.
  let slotCount = 0,
    coveredCount = 0,
    doneCount = 0;
  for (const match of matches ?? [])
    for (const teamId of [...match.red_teams, ...match.blue_teams] as string[]) {
      slotCount += 1;
      const rows = assignmentByMatchTeam.get(`${match.id}:${teamId}`) ?? [];
      if (rows.length) coveredCount += 1;
      if (rows.length && rows.every((row) => row.status === "complete")) doneCount += 1;
    }
  const upcomingCount = (matches ?? []).filter((match) => match.status !== "played").length;
  const prescoutCovered = (eventTeams ?? []).filter(
    (row) => (prescoutByTeam.get(row.team_id) ?? []).length > 0,
  ).length;
  const pct = (part: number, whole: number) => (whole ? (part / whole) * 100 : 0);
  return (
    <AppShell active="Assignments">
      <PageHeader eyebrow={activeEvent?.name ?? "Administration"} title="Assignments">
        <Link className="button secondary" href={`/events/${activeEvent?.event_key}/matches`}>
          Schedule
        </Link>
      </PageHeader>
      <div className="adm-stats">
        <AdminStat
          percent={pct(coveredCount, slotCount)}
          label="Slots covered"
          hint={`${coveredCount} of ${slotCount} match slots`}
        />
        <AdminStat
          percent={pct(doneCount, slotCount)}
          tone="success"
          label="Reports in"
          hint={`${doneCount} slots done`}
        />
        <AdminStat
          value={upcomingCount}
          label="Matches to go"
          hint={`of ${matches?.length ?? 0} scheduled`}
        />
        <AdminStat
          percent={pct(prescoutCovered, eventTeams?.length ?? 0)}
          tone="warning"
          label="Prescout covered"
          hint={`${prescoutCovered} of ${eventTeams?.length ?? 0} teams`}
        />
      </div>
      <section className="card assignment-setup">
        <div className="assignment-setup-controls">
          <form action="/admin/assignments" className="event-picker">
            <label htmlFor="eventId">Event</label>
            <div className="adm-picker-row">
              <AppSelect
                id="eventId"
                name="eventId"
                defaultValue={activeEventId}
                options={(events ?? []).map((event) => ({ value: event.id, label: event.name }))}
              />
              <button className="button secondary">Open</button>
            </div>
          </form>
          <GenerateAssignmentsForm eventId={activeEventId} rosters={scoutRosters} />
          <ClearEventAssignmentsForm eventId={activeEventId} />
        </div>
      </section>
      {!scoutOptions.length && (
        <section className="card adm-callout">
          <div>
            <h2>No scouts yet</h2>
            <p className="muted">Invite teammates with the Scout role. They show up here once they join.</p>
          </div>
          <Link className="button secondary" href="/admin/users">
            Invite scouts
          </Link>
        </section>
      )}
      <ScoutAssignmentRosters rosters={scoutRosters} scouts={scoutOptions} />
      <section className="card adm-board-card">
        <div className="card-head adm-head">
          <div>
            <h2>Match assignments</h2>
            <p className="muted">
              {matches?.length ?? 0} {matches?.length === 1 ? "match" : "matches"} · {scoutOptions.length}{" "}
              scouts · upcoming first
            </p>
          </div>
        </div>
        {assignmentMatches.length ? (
          <div className="assignment-board">
            {assignmentMatches.map((match) => {
              const teamIds = [...match.red_teams, ...match.blue_teams] as string[];
              const covered = teamIds.filter(
                (teamId) => (assignmentByMatchTeam.get(`${match.id}:${teamId}`) ?? []).length > 0,
              ).length;
              const renderTeam = (teamId: string, alliance: "red" | "blue") => {
                const team = teamsById.get(teamId);
                const assignmentRows = assignmentByMatchTeam.get(`${match.id}:${teamId}`) ?? [];
                const unassignedSubmitters = (submittersByMatchTeam.get(`${match.id}:${teamId}`) ?? [])
                  .filter(
                    (submitter) =>
                      !assignmentRows.some((assignment) => assignment.scoutUserId === submitter.userId),
                  )
                  .map((submitter) => submitter.name);
                const number = team ? eventTeamNumber(team.team_number, remaps) : "—";
                return (
                  <div className={alliance} key={teamId}>
                    <AssignmentEditor
                      matchId={match.id}
                      teamId={teamId}
                      teamLabel={`${number} · ${team?.name ?? "Unknown team"}`}
                      teamNumber={number}
                      teamName={team?.name ?? "Unknown team"}
                      alliance={alliance}
                      assignments={assignmentRows}
                      unassignedSubmitters={unassignedSubmitters}
                      scouts={scoutOptions}
                    />
                  </div>
                );
              };
              return (
                <article
                  className={`assignment-match${match.status === "played" ? " is-played" : ""}`}
                  key={match.id}
                >
                  <div className="assignment-match-head">
                    <div>
                      <strong>{matchLabel(match)}</strong>
                      <span>
                        {match.scheduled_at ? (
                          <LocalDateTime value={match.scheduled_at} format="time" />
                        ) : (
                          "Time pending"
                        )}
                      </span>
                    </div>
                    <div className="adm-match-meta">
                      <span className="adm-cover">
                        <span
                          className="adm-cover-bar"
                          style={{ "--p": pct(covered, teamIds.length) } as React.CSSProperties}
                          aria-hidden="true"
                        />
                        {covered}/{teamIds.length} covered
                      </span>
                      <span
                        className={`tag ${match.status === "played" || match.status === "complete" ? "complete" : match.status === "in_progress" ? "live" : "pending"}`}
                      >
                        {matchStatusLabel[match.status] ?? match.status}
                      </span>
                    </div>
                  </div>
                  <div className="assignment-alliance-grid">
                    <div>
                      <div className="assignment-alliance-title red">Red alliance</div>
                      {match.red_teams.map((teamId: string) => renderTeam(teamId, "red"))}
                    </div>
                    <div>
                      <div className="assignment-alliance-title blue">Blue alliance</div>
                      {match.blue_teams.map((teamId: string) => renderTeam(teamId, "blue"))}
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        ) : (
          <div className="adm-none-block">
            <strong>No schedule yet</strong>
            <p className="muted">
              Import the match schedule for this event, then come back to assign scouts.
            </p>
            <Link className="button secondary" href="/events#import-tba-event">
              Import schedule
            </Link>
          </div>
        )}
      </section>
      <section className="card section adm-prescout-card">
        <div className="card-head adm-head">
          <div>
            <h2>Prescout assignments</h2>
            <p className="muted">Any scout can still prescout any team.</p>
          </div>
          <Link className="button secondary" href="/scout/pre-scout">
            Open prescouting
          </Link>
        </div>
        {eventTeams?.length ? (
          <div className="assignment-board adm-prescout-grid">
            {[...eventTeams]
              .sort((a: any, b: any) => (a.teams?.team_number ?? 0) - (b.teams?.team_number ?? 0))
              .map((row: any) => {
                const number = row.teams ? eventTeamNumber(row.teams.team_number, remaps) : "—";
                return (
                  <PrescoutAssignmentEditor
                    key={row.team_id}
                    eventId={activeEventId}
                    teamId={row.team_id}
                    teamLabel={`${number} · ${row.teams?.name ?? "Unknown team"}`}
                    teamNumber={number}
                    teamName={row.teams?.name ?? "Unknown team"}
                    scoutUserIds={prescoutByTeam.get(row.team_id) ?? []}
                    scouts={scoutOptions}
                  />
                );
              })}
          </div>
        ) : (
          <p className="adm-none">Add teams to this event before assigning prescouting.</p>
        )}
      </section>
    </AppShell>
  );
}
