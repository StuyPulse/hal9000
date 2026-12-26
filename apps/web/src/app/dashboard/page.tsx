import { getEventTeamRemaps } from "@/lib/event-team-remaps";
import { eventTeamNumber } from "@/lib/tba-team-identity";
import Link from "next/link";
import { AppShell, PageHeader } from "@/components/app-shell";
import { createClient } from "@/lib/supabase/server";
import { getViewerContext } from "@/lib/viewer-context";
import {
  compactMatchLabel,
  compareMatchesChronologically,
  matchLabel,
  splitOpenMatches,
} from "@/lib/match-label";
import { TeamTag } from "@/components/team-tag";
import { LocalDateTime } from "@/components/local-date-time";
import { OfflineReadyLine } from "@/components/offline-readiness";
import { offlineGroups } from "@/lib/offline-pages";
import { ScheduleOfflineCache } from "@/components/schedule-offline-cache";

type ScheduleMatch = {
  id: string;
  tba_match_key: string | null;
  match_number: number | null;
  match_type: string | null;
  red_teams: string[] | null;
  blue_teams: string[] | null;
  scheduled_at: string | null;
  status: string;
  red_score: number | null;
  blue_score: number | null;
};

// Same "played" definition as the matches page: "played", or the older "complete" status.
const isDone = (match: { status?: string | null }) =>
  match.status === "played" || match.status === "complete";

// This is StuyPulse's own tool, so home follows our team even when the viewer has nothing assigned.
const OUR_TEAM = "694";

export default async function Dashboard() {
  const viewer = await getViewerContext();
  const supabase = await createClient();
  const activeEvent = viewer?.activeEvent ?? null;
  const [
    { data: organization },
    { count: submissionCount },
    { data: assignments },
    { data: scheduleRows },
    { data: eventTeams },
  ] =
    viewer?.organizationId && viewer.userId
      ? await Promise.all([
          supabase.from("organizations").select("name").eq("id", viewer.organizationId).maybeSingle(),
          // Match reports only (not pit, pre-scout or notes), for matches that have been played.
          activeEvent
            ? supabase
                .from("scouting_entries")
                .select("id,matches!inner(status)", { count: "exact", head: true })
                .eq("event_id", activeEvent.id)
                .eq("status", "submitted")
                .eq("entry_type", "match")
                .in("matches.status", ["played", "complete"])
            : Promise.resolve({ count: 0 }),
          activeEvent
            ? supabase
                .from("scouting_assignments")
                .select(
                  "id,status,assignment_type,team_id,matches!inner(id,match_number,match_type,tba_match_key,event_id,status,red_teams,blue_teams,scheduled_at),teams(team_number,name)",
                )
                .eq("scout_user_id", viewer.userId)
                .eq("matches.event_id", activeEvent.id)
                .neq("status", "complete")
                .order("created_at", { ascending: false })
            : Promise.resolve({ data: [] }),
          // Read-only, for the scoreboard and event progress.
          activeEvent
            ? supabase
                .from("matches")
                .select(
                  "id,tba_match_key,match_number,match_type,red_teams,blue_teams,scheduled_at,status,red_score,blue_score",
                )
                .eq("event_id", activeEvent.id)
                .order("scheduled_at")
            : Promise.resolve({ data: [] }),
          activeEvent
            ? supabase
                .from("event_teams")
                .select("team_id,teams(team_number,name)")
                .eq("event_id", activeEvent.id)
            : Promise.resolve({ data: [] }),
        ])
      : [{ data: null }, { count: 0 }, { data: [] }, { data: [] }, { data: [] }];

  const remaps = await getEventTeamRemaps(activeEvent?.id);
  const teamNumberById = new Map<string, string>(
    ((eventTeams ?? []) as any[]).map((row) => [
      row.team_id,
      eventTeamNumber(row.teams?.team_number, remaps),
    ]),
  );
  // Assignments carry their own team, so use it when the event roster does not list that team.
  const assignmentTeamNumber = new Map<string, number>(
    ((assignments ?? []) as any[])
      .filter((assignment) => assignment.teams?.team_number != null)
      .map((assignment) => [assignment.team_id, assignment.teams.team_number]),
  );
  const numberOf = (id: string) => {
    const fallback = assignmentTeamNumber.get(id);
    return teamNumberById.get(id) ?? (fallback != null ? eventTeamNumber(fallback, remaps) : "—");
  };
  // Match order, not the order assignments were created, so the next one to scout is first.
  const queue = [...(assignments ?? [])].sort((a: any, b: any) =>
    compareMatchesChronologically(a.matches ?? {}, b.matches ?? {}),
  ) as any[];
  const allianceOf = (assignment: any) =>
    assignment.matches?.red_teams?.includes(assignment.team_id)
      ? ("red" as const)
      : assignment.matches?.blue_teams?.includes(assignment.team_id)
        ? ("blue" as const)
        : null;
  const stationOf = (assignment: any) => {
    const alliance = allianceOf(assignment);
    const index = alliance
      ? (assignment.matches?.[`${alliance}_teams`] as string[]).indexOf(assignment.team_id)
      : -1;
    return alliance ? `${alliance === "red" ? "Red" : "Blue"} ${index + 1}` : null;
  };
  const scoutHref = (assignment: any) => `/scout/match/${assignment.matches?.id}?assignment=${assignment.id}`;
  const offline = offlineGroups(
    queue.map((assignment) => ({ id: assignment.id, matchId: assignment.matches?.id })),
    activeEvent?.event_key,
  );
  const next = queue[0];
  const nextAlliance = next ? allianceOf(next) : null;

  const schedule = ([...(scheduleRows ?? [])] as ScheduleMatch[])
    .filter((match) => match.status !== "cancelled")
    .sort(compareMatchesChronologically);
  const played = schedule.filter(isDone);
  const onField = schedule.find((match) => match.status === "in_progress") ?? null;
  const upcoming = splitOpenMatches(schedule, isDone).coming;
  const robotsInPlayed = played.reduce(
    (sum, match) => sum + (match.red_teams?.length ?? 0) + (match.blue_teams?.length ?? 0),
    0,
  );
  const scheduleHref = activeEvent ? `/events/${activeEvent.event_key}/matches` : "/events";
  const matchHref = (id: string) => `${scheduleHref}#match-${id}`;

  const nameById = new Map<string, string>(
    ((eventTeams ?? []) as any[]).map((row) => [row.team_id, row.teams?.name ?? ""]),
  );
  const inMatch = (match: ScheduleMatch) => [...(match.red_teams ?? []), ...(match.blue_teams ?? [])];
  const ourNext = upcoming.find((match) => inMatch(match).some((id) => numberOf(id) === OUR_TEAM)) ?? null;
  // The scoreboard shows your next assignment, or else our next match, or else whatever is on the field or next up.
  const boardMatch: (ScheduleMatch & { mine?: string }) | null = next
    ? {
        ...(schedule.find((match) => match.id === next.matches?.id) ?? {
          ...next.matches,
          red_score: null,
          blue_score: null,
        }),
        mine: next.team_id,
      }
    : (ourNext ?? onField ?? upcoming[0] ?? null);
  const laterMatches = upcoming.filter((match) => match.id !== boardMatch?.id).slice(0, 2);
  // Late in the event nothing is left to come, so the panel shows how the last matches went instead of sitting empty.
  const showResults = !laterMatches.length && played.length > 0;
  const sideMatches = showResults
    ? played
        .filter((match) => match.id !== boardMatch?.id)
        .slice(-2)
        .reverse()
    : laterMatches;
  const hasScore = boardMatch
    ? boardMatch.red_score !== null && boardMatch.blue_score !== null && isDone(boardMatch)
    : false;

  // How well we know the robots in the match we are preparing for.
  const prepMatch = ourNext ?? boardMatch;
  const prepIds = prepMatch ? inMatch(prepMatch).filter((id) => numberOf(id) !== OUR_TEAM) : [];
  const { data: prepEntries } =
    activeEvent && prepIds.length
      ? await supabase
          .from("scouting_entries")
          .select("team_id,match_id,entry_type")
          .eq("event_id", activeEvent.id)
          .eq("status", "submitted")
          .in("entry_type", ["match", "pit"])
          .in("team_id", prepIds)
      : { data: [] };
  const playedIds = new Set(played.map((match) => match.id));
  const prepTeam = (id: string) => {
    const reports = ((prepEntries ?? []) as any[]).filter((entry) => entry.team_id === id);
    const scouted = new Set(
      reports
        .filter((entry) => entry.entry_type === "match" && playedIds.has(entry.match_id))
        .map((entry) => entry.match_id),
    ).size;
    const matches = played.filter((match) => inMatch(match).includes(id)).length;
    return {
      id,
      name: nameById.get(id) ?? "",
      scouted,
      matches,
      hasPit: reports.some((entry) => entry.entry_type === "pit"),
      // Under half of its matches seen is too little to plan around.
      thin: matches > 0 && scouted * 2 < matches,
    };
  };
  const ourSide = prepMatch?.red_teams?.some((id) => numberOf(id) === OUR_TEAM)
    ? "red"
    : prepMatch?.blue_teams?.some((id) => numberOf(id) === OUR_TEAM)
      ? "blue"
      : null;
  const prepSides = prepMatch
    ? (ourSide === "red" ? (["blue", "red"] as const) : (["red", "blue"] as const)).map((alliance) => ({
        alliance,
        label: ourSide
          ? alliance === ourSide
            ? "With us"
            : "Against us"
          : `${alliance === "red" ? "Red" : "Blue"} alliance`,
        teams: ((alliance === "red" ? prepMatch.red_teams : prepMatch.blue_teams) ?? [])
          .filter((id) => numberOf(id) !== OUR_TEAM)
          .map(prepTeam),
      }))
    : [];
  const thinCount = prepSides.flatMap((side) => side.teams).filter((team) => team.thin).length;

  const subtitle = [organization?.name, activeEvent ? `${played.length} of ${schedule.length} played` : null]
    .filter(Boolean)
    .join(" · ");

  const half = (alliance: "red" | "blue") => {
    if (!boardMatch) return null;
    const ids = (alliance === "red" ? boardMatch.red_teams : boardMatch.blue_teams) ?? [];
    const scouting = boardMatch.mine && ids.includes(boardMatch.mine) ? boardMatch.mine : null;
    const score = alliance === "red" ? boardMatch.red_score : boardMatch.blue_score;
    const name = alliance === "red" ? "Red alliance" : "Blue alliance";
    return (
      <div className={`home-sb-al ${alliance}`} aria-label={name}>
        <span className="home-sb-lbl">
          {scouting ? `You scout · ${stationOf(next)}` : hasScore ? `${name} · final` : name}
        </span>
        {scouting ? (
          <>
            <span className="home-sb-big">{numberOf(scouting)}</span>
            <span className="home-sb-name">{next.teams?.name}</span>
          </>
        ) : hasScore ? (
          <span className="home-sb-big">{score}</span>
        ) : null}
        <div className={`home-sb-teams${!boardMatch.mine && !hasScore ? " large" : ""}`}>
          {ids.length ? (
            ids.map((id) => (
              <span
                key={id}
                className={(scouting ? id === scouting : numberOf(id) === OUR_TEAM) ? "us" : undefined}
              >
                {numberOf(id)}
                {!boardMatch.mine && !hasScore ? <small>{nameById.get(id)}</small> : null}
              </span>
            ))
          ) : (
            <span>TBD</span>
          )}
        </div>
      </div>
    );
  };

  return (
    <AppShell active="Home">
      <ScheduleOfflineCache paths={offline.flatMap((group) => group.paths)} />
      <PageHeader eyebrow={subtitle || "HAL9000"} title={organization ? "Home" : "You’re almost ready"}>
        {viewer?.organizationId ? (
          <Link className="button" href="/scout/match">
            Scout a match
          </Link>
        ) : null}
      </PageHeader>
      {!viewer?.organizationId ? (
        <div className="card home-empty">
          <h2>Your account is set up</h2>
          <p className="muted">
            An admin needs to add you to your team and give you a role. Then event data shows up here.
          </p>
          <Link className="button" href="/demo">
            View workspace preview
          </Link>
        </div>
      ) : (
        <div className="home">
          <div className="home-top">
            {boardMatch ? (
              <section
                className={`home-sb${nextAlliance ? ` mine-${nextAlliance}` : ""}`}
                aria-label={next ? "Next assignment" : "Next match"}
              >
                {half("red")}
                <div className="home-sb-mid">
                  {next ? (
                    <span className="tag ink">Your next match</span>
                  ) : boardMatch.status === "in_progress" ? (
                    <span className="tag live">
                      <span className="home-dot" />
                      On field
                    </span>
                  ) : (
                    <span className="tag">
                      {isDone(boardMatch)
                        ? "Last match"
                        : boardMatch === ourNext
                          ? "Our next match"
                          : "Next match"}
                    </span>
                  )}
                  <span className="home-sb-q" title={matchLabel(boardMatch)}>
                    {compactMatchLabel(boardMatch)}
                  </span>
                  {boardMatch.scheduled_at ? (
                    <span className="home-sb-t">
                      <LocalDateTime value={boardMatch.scheduled_at} format="time" />
                    </span>
                  ) : null}
                  {hasScore ? (
                    <span className="home-sb-t">
                      {boardMatch.red_score}–{boardMatch.blue_score}
                    </span>
                  ) : null}
                  {next ? (
                    <Link className="button home-sb-go" href={scoutHref(next)}>
                      Start scouting
                    </Link>
                  ) : (
                    <Link className="button secondary home-sb-go" href={matchHref(boardMatch.id)}>
                      View match
                    </Link>
                  )}
                </div>
                {half("blue")}
              </section>
            ) : (
              <section className="card home-sb-empty">
                <h2>{activeEvent ? "No matches yet" : "No active event"}</h2>
                <p className="muted">
                  {activeEvent
                    ? "The schedule shows up here once it is posted."
                    : "Pick an event to see its matches."}
                </p>
                <Link className="button secondary" href={activeEvent ? scheduleHref : "/events"}>
                  {activeEvent ? "Open schedule" : "Choose an event"}
                </Link>
              </section>
            )}

            <section
              className="card home-later"
              aria-label={showResults ? "Latest results" : "Next on the field"}
            >
              <div className="card-head">
                <h2>{showResults ? "Latest results" : "Next on the field"}</h2>
                <Link className="link" href={scheduleHref}>
                  Full schedule
                </Link>
              </div>
              {sideMatches.length ? (
                sideMatches.map((match) => (
                  <Link
                    key={match.id}
                    className="home-later-match"
                    href={matchHref(match.id)}
                    aria-label={`${matchLabel(match)}`}
                  >
                    <div className="home-later-head">
                      <strong>{compactMatchLabel(match)}</strong>
                      {showResults && match.red_score !== null && match.blue_score !== null ? (
                        <span className="home-later-score">
                          <b className="red">{match.red_score}</b> –{" "}
                          <b className="blue">{match.blue_score}</b>
                        </span>
                      ) : match.scheduled_at ? (
                        <span className="muted">
                          <LocalDateTime value={match.scheduled_at} format="time" />
                        </span>
                      ) : null}
                    </div>
                    <div className="team-tag-row">
                      {(match.red_teams ?? []).map((id) => (
                        <TeamTag key={id} number={numberOf(id)} alliance="red" size="sm" />
                      ))}
                    </div>
                    <div className="team-tag-row">
                      {(match.blue_teams ?? []).map((id) => (
                        <TeamTag key={id} number={numberOf(id)} alliance="blue" size="sm" />
                      ))}
                    </div>
                  </Link>
                ))
              ) : (
                <p className="muted">{activeEvent ? "No more matches scheduled." : "Nothing scheduled."}</p>
              )}
            </section>
          </div>

          {prepIds.length > 0 && prepMatch && activeEvent ? (
            <section className="card home-prep" aria-labelledby="home-prep-title">
              <div className="card-head">
                <h2 id="home-prep-title">
                  {thinCount
                    ? `${thinCount} ${thinCount === 1 ? "team needs" : "teams need"} more scouting before ${compactMatchLabel(prepMatch)}`
                    : played.length
                      ? `Every team in ${compactMatchLabel(prepMatch)} is well scouted`
                      : `Who plays in ${compactMatchLabel(prepMatch)}`}
                </h2>
                <Link
                  className="link"
                  href={`/events/${activeEvent.event_key}/strategy?match=${prepMatch.id}`}
                >
                  Open match plan
                </Link>
              </div>
              <div className="home-prep-sides">
                {prepSides.map((side) => (
                  <div key={side.alliance}>
                    <h3>{side.label}</h3>
                    {side.teams.map((team) => (
                      <Link
                        key={team.id}
                        className="home-prep-row"
                        href={`/events/${activeEvent.event_key}/teams/${numberOf(team.id)}`}
                      >
                        <TeamTag number={numberOf(team.id)} alliance={side.alliance} size="sm" />
                        <span className="home-prep-name">{team.name}</span>
                        <span className={team.thin ? "home-prep-count thin" : "home-prep-count"}>
                          {team.matches
                            ? `${team.scouted} of ${team.matches} matches seen`
                            : "Not played yet"}
                          {team.hasPit ? null : <small>No pit report</small>}
                        </span>
                      </Link>
                    ))}
                  </div>
                ))}
              </div>
            </section>
          ) : null}

          <section className="card home-queue">
            <div className="card-head">
              <h2>{next ? "Coming up" : "Your assignments"}</h2>
            </div>
            {queue.length > (next ? 1 : 0) ? (
              queue.slice(next ? 1 : 0).map((assignment: any) => (
                <Link className="home-queue-row" key={assignment.id} href={scoutHref(assignment)}>
                  <span className="home-queue-q">{compactMatchLabel(assignment.matches ?? {})}</span>
                  <TeamTag
                    number={eventTeamNumber(assignment.teams?.team_number, remaps)}
                    alliance={allianceOf(assignment)}
                  />
                  <div className="home-queue-text">
                    <strong>{assignment.teams?.name}</strong>
                    <span className="muted">
                      {[matchLabel(assignment.matches ?? {}), stationOf(assignment)]
                        .filter(Boolean)
                        .join(" · ")}
                    </span>
                  </div>
                  <span className="tag pending">{assignment.status.replace("_", " ")}</span>
                  <svg className="home-chev" viewBox="0 0 24 24" aria-hidden="true">
                    <path d="m9 6 6 6-6 6" />
                  </svg>
                </Link>
              ))
            ) : (
              <div className="home-queue-empty">
                <p className="muted">
                  {next ? "Nothing else after this one." : "No assignments are waiting for you."}
                </p>
                <Link className="button secondary" href="/scout/match">
                  Scout a match
                </Link>
              </div>
            )}
          </section>

          <OfflineReadyLine groups={offline} />

          {robotsInPlayed ? (
            <p className="home-progress muted">
              {submissionCount ?? 0} match reports in, for {robotsInPlayed} robots across {played.length}{" "}
              played matches.
            </p>
          ) : null}
        </div>
      )}
    </AppShell>
  );
}
