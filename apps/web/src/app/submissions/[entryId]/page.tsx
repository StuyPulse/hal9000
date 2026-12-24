import { getEventTeamRemaps } from "@/lib/event-team-remaps";
import { eventTeamNumber } from "@/lib/tba-team-identity";
import { AppShell, PageHeader } from "@/components/app-shell";
import { createClient } from "@/lib/supabase/server";
import { seasonForForm } from "@wildcard/shared/src/seasons";
import Link from "next/link";
import { notFound } from "next/navigation";
import { LocalDateTime } from "@/components/local-date-time";
import { PayloadGrid } from "@/components/scouting-payload";
import { getViewerContext, viewerCanManage } from "@/lib/viewer-context";
import { DeleteSubmissionForm } from "@/components/delete-submission-form";
import { scoutingEntryLabel, scoutingEntryTypeLabel } from "@/lib/scouting-entry-label";

function reportEditHref(entry: {
  id: string;
  entry_type: string;
  match_id: string | null;
  payload?: Record<string, unknown>;
}) {
  const params = `edit=${entry.id}&returnTo=${encodeURIComponent(`/submissions/${entry.id}`)}`;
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

export default async function SubmissionDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ entryId: string }>;
  searchParams: Promise<{ returnTo?: string }>;
}) {
  const { entryId } = await params;
  const { returnTo: requestedReturnTo } = await searchParams;
  const [supabase, viewer] = await Promise.all([createClient(), getViewerContext()]);
  const { data: entry } = await (supabase as any)
    .from("scouting_entries")
    .select(
      "id,event_id,match_id,scout_user_id,last_edited_by,entry_type,status,form_version,payload,submitted_at,created_at,updated_at,matches(match_number,match_type,tba_match_key),teams(team_number,name),author:profiles!scouting_entries_scout_user_id_fkey(display_name),editor:profiles!scouting_entries_last_edited_by_fkey(display_name)",
    )
    .eq("id", entryId)
    .maybeSingle();
  if (!entry) notFound();
  const { data: eventTeams } = await supabase
    .from("event_teams")
    .select("team_id,teams(team_number,name)")
    .eq("event_id", entry.event_id);
  const remaps = await getEventTeamRemaps(entry.event_id);
  const teamNames = Object.fromEntries(
    (eventTeams ?? []).map((row: any) => [
      row.team_id,
      `${row.teams ? eventTeamNumber(row.teams.team_number, remaps) : "Unknown"} · ${row.teams?.name ?? "team"}`,
    ]),
  );
  const timestamp = entry.submitted_at ?? entry.created_at;
  const teamName =
    [entry.teams ? eventTeamNumber(entry.teams.team_number, remaps) : null, entry.teams?.name]
      .filter(Boolean)
      .join(" · ") || "Team report";
  const canEdit =
    viewer &&
    (entry.entry_type === "pit" || entry.scout_user_id === viewer.userId || viewerCanManage(viewer));
  const canDelete = viewer && (entry.scout_user_id === viewer.userId || viewerCanManage(viewer));
  const editHref = canEdit ? reportEditHref(entry) : null;
  const defaultSubmissionsHref =
    entry.entry_type === "match" ? "/submissions" : `/submissions?type=${entry.entry_type}`;
  const submissionsHref =
    requestedReturnTo?.startsWith("/submissions") && !requestedReturnTo.startsWith("//")
      ? requestedReturnTo
      : defaultSubmissionsHref;
  return (
    <AppShell active="Reports">
      <PageHeader title={teamName}>
        <Link className="button secondary" href={submissionsHref}>
          All reports
        </Link>
      </PageHeader>
      <div className="sc-stack sc-detail">
        <section className="sc-panel sc-detail-head">
          <div className="sc-detail-title">
            <span className="stat-label">{scoutingEntryTypeLabel(entry.entry_type)} report</span>
            <h2>{scoutingEntryLabel(entry)}</h2>
            <p className="muted">
              {entry.author?.display_name ?? "Scout"} ·{" "}
              {timestamp ? <LocalDateTime value={timestamp} /> : "Saved draft"}
            </p>
            <p className="sc-subtle">
              Updated <LocalDateTime value={entry.updated_at} />
              {entry.editor && <> · last edited by {entry.editor.display_name ?? "Scout"}</>}
            </p>
          </div>
          <div className="sc-detail-actions">
            <span className={`tag ${entry.status === "submitted" ? "complete" : "pending"}`}>
              {entry.status === "submitted" ? "Submitted" : entry.status === "draft" ? "Draft" : entry.status}
            </span>
            {editHref && (
              <Link className="button" href={editHref}>
                Edit report
              </Link>
            )}
            {canDelete && <DeleteSubmissionForm entryId={entry.id} compact />}
          </div>
        </section>
        <section className="sc-panel submission-detail">
          <PayloadGrid
            seasonId={seasonForForm(entry.entry_type, entry.form_version)?.id}
            payload={entry.payload ?? {}}
            teamNames={teamNames}
          />
        </section>
      </div>
    </AppShell>
  );
}
