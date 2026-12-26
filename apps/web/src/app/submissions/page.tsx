import { redirect } from "next/navigation";
import { getEventTeamRemaps } from "@/lib/event-team-remaps";
import { eventTeamNumber } from "@/lib/tba-team-identity";
import { AppShell, PageHeader } from "@/components/app-shell";
import { LiveRefresh } from "@/components/live-refresh";
import { LocalDateTime } from "@/components/local-date-time";
import { createClient } from "@/lib/supabase/server";
import Link from "next/link";
import { getViewerContext } from "@/lib/viewer-context";
import { DeleteSubmissionForm } from "@/components/delete-submission-form";
import { SubmissionScoutFilter } from "@/components/submission-scout-filter";
import { SubmissionTeamFilter } from "@/components/submission-team-filter";
import { SubmissionEventFilter } from "@/components/submission-event-filter";
import { scoutingEntryLabel, scoutingEntryTypeLabel } from "@/lib/scouting-entry-label";
import { viewerCanManage } from "@/lib/viewer-context";
import { createAdminClient } from "@/lib/supabase/admin";

type ReportType = "match" | "pit" | "pre_scout";

const reportTabs: { value: ReportType; label: string }[] = [
  { value: "match", label: "Match scouting" },
  { value: "pit", label: "Pit scouting" },
  { value: "pre_scout", label: "Pre-scouting" },
];

/** A full event is hundreds of reports, so the list is read a page at a time. */
const REPORTS_PER_PAGE = 50;

function reportEditHref(
  entry: { id: string; entry_type: string; match_id: string | null; payload?: Record<string, unknown> },
  returnTo: string,
) {
  const params = `edit=${entry.id}&returnTo=${encodeURIComponent(returnTo)}`;
  if (entry.entry_type === "match")
    return entry.payload?.manual_match
      ? `/scout/match/manual?${params}`
      : entry.match_id
        ? `/scout/match/${entry.match_id}?${params}`
        : `/scout/match/manual?${params}`;
  if (entry.entry_type === "pit") return `/scout/pit?${params}`;
  if (entry.entry_type === "pre_scout") return `/scout/pre-scout?${params}`;
  return null;
}

export default async function SubmissionsPage({
  searchParams,
}: {
  searchParams: Promise<{
    scope?: string;
    match?: string;
    scout?: string;
    team?: string;
    type?: string;
    event?: string;
    page?: string;
  }>;
}) {
  const queryParams = await searchParams;
  const scope = queryParams.scope === "mine" ? "mine" : "all";
  const matchId = queryParams.match ?? "";
  const requestedScoutId = queryParams.scout ?? "";
  const requestedTeamId = queryParams.team ?? "";
  const requestedEventId = queryParams.event ?? "";
  const page = /^[1-9]\d{0,4}$/.test(queryParams.page ?? "") ? Number(queryParams.page) : 1;
  const type: ReportType =
    queryParams.type === "pit" ? "pit" : queryParams.type === "pre_scout" ? "pre_scout" : "match";
  const [supabase, viewer] = await Promise.all([createClient(), getViewerContext()]);
  const database: any = createAdminClient();
  const { data: events } = viewer?.organizationId
    ? await database
        .from("events")
        .select("id,name,status")
        .eq("organization_id", viewer.organizationId)
        .order("starts_at", { ascending: false })
    : { data: [] };
  const organizationEvents = (events ?? []) as { id: string; name: string; status: string }[];
  const activeEventId = viewer?.activeEvent?.id ?? "";
  const selectedEvent =
    organizationEvents.find((event) => event.id === requestedEventId) ??
    organizationEvents.find((event) => event.id === activeEventId) ??
    null;
  const submissionEventId = selectedEvent?.id;
  const [{ data: members }, { data: eventTeams }, { data: submittedTeams }] = await Promise.all([
    viewer?.organizationId
      ? supabase
          .from("organization_members")
          .select("user_id,profiles(display_name)")
          .eq("organization_id", viewer.organizationId)
          .order("created_at")
      : Promise.resolve({ data: [] }),
    submissionEventId
      ? supabase
          .from("event_teams")
          .select("team_id,teams(id,team_number,name)")
          .eq("event_id", submissionEventId)
      : Promise.resolve({ data: [] }),
    submissionEventId && type !== "match"
      ? (supabase as any)
          .from("scouting_entries")
          .select("team_id")
          .eq("event_id", submissionEventId)
          .eq("entry_type", type)
          .eq("status", "submitted")
      : Promise.resolve({ data: [] }),
  ]);
  const scouts = (members ?? [])
    .map((member: any) => ({ id: member.user_id, name: member.profiles?.display_name ?? "Unnamed scout" }))
    .sort((left, right) => left.name.localeCompare(right.name));
  const remaps = await getEventTeamRemaps(submissionEventId);
  const teams = (eventTeams ?? [])
    .map((row: any) => row.teams)
    .filter(Boolean)
    .map((team: any) => ({
      id: team.id,
      number: team.team_number,
      displayNumber: eventTeamNumber(team.team_number, remaps),
      name: team.name,
    }))
    .sort((left: any, right: any) => left.number - right.number);
  const scoutId = scouts.some((scout) => scout.id === requestedScoutId) ? requestedScoutId : "";
  const teamId = teams.some((team: any) => team.id === requestedTeamId) ? requestedTeamId : "";
  const markedTeamIds = [
    ...new Set(
      ((submittedTeams ?? []) as { team_id: string | null }[]).flatMap((entry) =>
        entry.team_id ? [entry.team_id] : [],
      ),
    ),
  ];
  let query = (supabase as any)
    .from("scouting_entries")
    .select(
      "id,match_id,scout_user_id,entry_type,status,payload,submitted_at,created_at,matches(match_number,match_type,tba_match_key),teams(team_number,name),author:profiles!scouting_entries_scout_user_id_fkey(display_name)",
      { count: "exact" },
    )
    .eq("entry_type", type)
    .order("created_at", { ascending: false })
    .order("id");
  if (submissionEventId) query = query.eq("event_id", submissionEventId);
  if (scope === "mine" && viewer) query = query.eq("scout_user_id", viewer.userId);
  if (scoutId) query = query.eq("scout_user_id", scoutId);
  if (teamId) query = query.eq("team_id", teamId);
  if (matchId) query = query.eq("match_id", matchId);
  const firstRow = (page - 1) * REPORTS_PER_PAGE;
  const { data, count: total } = submissionEventId
    ? await query.range(firstRow, firstRow + REPORTS_PER_PAGE - 1)
    : { data: [], count: 0 };
  function href(
    next: Partial<{
      scope: "all" | "mine";
      type: ReportType;
      matchId: string;
      scoutId: string;
      teamId: string;
      eventId: string;
      page: number;
    }> = {},
  ) {
    const params = new URLSearchParams();
    const nextType = next.type ?? type;
    const nextScope = next.scope ?? scope;
    const nextMatchId = next.matchId ?? matchId;
    const nextScoutId = next.scoutId ?? scoutId;
    const nextTeamId = next.teamId ?? teamId;
    const nextEventId = next.eventId ?? selectedEvent?.id ?? "";
    if (nextType !== "match" || !nextMatchId) params.set("type", nextType);
    if (nextScope !== "all") params.set("scope", nextScope);
    if (nextMatchId) params.set("match", nextMatchId);
    if (nextScoutId) params.set("scout", nextScoutId);
    if (nextTeamId) params.set("team", nextTeamId);
    if (nextEventId && nextEventId !== activeEventId) params.set("event", nextEventId);
    // Changing a filter starts again from the newest report.
    if (next.page && next.page > 1) params.set("page", String(next.page));
    const queryString = params.toString();
    return `/submissions${queryString ? `?${queryString}` : ""}`;
  }

  // Deleting reports or an old link can leave the address on a page that no longer exists.
  if (page > 1 && !data?.length) redirect(href());

  const heading = matchId
    ? "Scouting reports for this match"
    : scoutId
      ? `${scoutingEntryTypeLabel(type)} reports by ${scouts.find((scout) => scout.id === scoutId)?.name ?? "scout"}`
      : scope === "mine"
        ? `Your ${scoutingEntryTypeLabel(type).toLowerCase()} reports`
        : `${scoutingEntryTypeLabel(type)} reports`;

  const count = total ?? 0;
  const pageCount = Math.max(1, Math.ceil(count / REPORTS_PER_PAGE));
  return (
    <AppShell active="Reports">
      <LiveRefresh tables={["scouting_entries"]} eventId={submissionEventId} />
      <PageHeader
        eyebrow={selectedEvent?.name ?? "Scouting record"}
        title={matchId ? "Match reports" : "Reports"}
      />
      <div className="sc-stack sc-subs">
        <section className="sc-panel sc-sub-filters">
          <div className="sc-sub-tabs">
            <nav className="sc-seg" aria-label="Submission type">
              {reportTabs.map((tab) => (
                <Link
                  key={tab.value}
                  className={type === tab.value ? "on" : ""}
                  aria-current={type === tab.value ? "page" : undefined}
                  href={href({ type: tab.value, matchId: tab.value === "match" ? matchId : "" })}
                >
                  {tab.value === "pre_scout" ? "Pre-scout" : tab.label.replace(" scouting", "")}
                </Link>
              ))}
            </nav>
            <nav className="sc-seg" aria-label="Whose reports">
              {(["all", "mine"] as const).map((value) => (
                <Link
                  key={value}
                  className={scope === value ? "on" : ""}
                  aria-current={scope === value ? "page" : undefined}
                  href={href({ scope: value })}
                >
                  {value === "all" ? "Everyone" : "Just me"}
                </Link>
              ))}
            </nav>
          </div>
          <div className="sc-sub-filter-row">
            {selectedEvent && (
              <SubmissionEventFilter
                events={organizationEvents}
                activeEventId={activeEventId}
                selectedEventId={selectedEvent.id}
              />
            )}
            <div className="field">
              <label htmlFor="submission-team-filter">Team</label>
              <SubmissionTeamFilter
                teams={teams}
                value={teamId}
                markedTeamIds={markedTeamIds}
                markedTeamLabel={
                  type === "pit"
                    ? "Pit report submitted"
                    : type === "pre_scout"
                      ? "Pre-scout report submitted"
                      : undefined
                }
              />
            </div>
            <div className="field">
              <label htmlFor="submission-scout-filter">Scout</label>
              <SubmissionScoutFilter scouts={scouts} value={scoutId} />
            </div>
          </div>
        </section>
        <section className="sc-panel sc-sub-list">
          <div className="sc-panel-head">
            <h2>{heading}</h2>
            <span className="sc-count">{count}</span>
          </div>
          {count ? (
            <ul className="sc-rows">
              {(data ?? []).map((entry: any) => {
                const canEdit =
                  viewer &&
                  (entry.entry_type === "pit" ||
                    entry.scout_user_id === viewer.userId ||
                    viewerCanManage(viewer));
                // Anyone may edit a pit report, but only its author or a manager may delete it (same rule as the detail page and the server).
                const canDelete =
                  viewer && (entry.scout_user_id === viewer.userId || viewerCanManage(viewer));
                const returnPath = href({ page });
                const editHref = canEdit ? reportEditHref(entry, returnPath) : null;
                const number = entry.teams ? eventTeamNumber(entry.teams.team_number, remaps) : "—";
                return (
                  <li className="sc-row" key={entry.id}>
                    <Link
                      className="sc-row-main"
                      href={`/submissions/${entry.id}?returnTo=${encodeURIComponent(returnPath)}`}
                    >
                      <span className="team-tag md" aria-hidden="true">
                        {number}
                      </span>
                      <span className="sc-row-text">
                        <b>
                          {scoutingEntryLabel(entry)}
                          <span className="sc-row-team">
                            {" "}
                            · {number} {entry.teams?.name}
                          </span>
                        </b>
                        <small>
                          {entry.author?.display_name ?? "Scout"} ·{" "}
                          {(entry.submitted_at ?? entry.created_at) ? (
                            <LocalDateTime value={entry.submitted_at ?? entry.created_at} />
                          ) : (
                            "Pending"
                          )}
                        </small>
                      </span>
                    </Link>
                    <div className="sc-row-actions">
                      <span className={`tag ${entry.status === "submitted" ? "complete" : "pending"}`}>
                        {entry.status === "submitted"
                          ? "Submitted"
                          : entry.status === "draft"
                            ? "Draft"
                            : entry.status}
                      </span>
                      {editHref && (
                        <Link
                          className="sc-text-button"
                          href={editHref}
                          aria-label={`Edit ${scoutingEntryLabel(entry)} report for ${number}`}
                        >
                          Edit
                        </Link>
                      )}
                      {canDelete && <DeleteSubmissionForm entryId={entry.id} compact />}
                    </div>
                  </li>
                );
              })}
            </ul>
          ) : (
            <div className="sc-empty-box">
              <b>No {scoutingEntryTypeLabel(type).toLowerCase()} reports here</b>
              <span className="muted">
                Try another team or scout, or{" "}
                <Link className="link" href={href({ scope: "all", scoutId: "", teamId: "", matchId: "" })}>
                  clear the filters
                </Link>
                .
              </span>
            </div>
          )}
          {pageCount > 1 && (
            <nav className="sc-pager" aria-label="Report pages">
              {page > 1 ? (
                <Link className="button secondary sm" href={href({ page: page - 1 })}>
                  Newer
                </Link>
              ) : (
                <span />
              )}
              <span className="muted">
                Page {page} of {pageCount}
              </span>
              {page < pageCount ? (
                <Link className="button secondary sm" href={href({ page: page + 1 })}>
                  Older
                </Link>
              ) : (
                <span />
              )}
            </nav>
          )}
        </section>
      </div>
    </AppShell>
  );
}
