import { formDefinitionSchema } from "@wildcard/shared";
import { seasonForEvent } from "@wildcard/shared/src/seasons";
import { requireClient } from "./client";
import { isSessionTooNew } from "./friendly-error";
import {
  scopedIdentity,
  sameReport,
  sameManualIdentity,
  isConnectionFailure,
  uploadBase,
} from "./sync-model";
import { validateNativeEntry } from "@wildcard/shared/src/native-contracts";
import { apiRequest } from "./mobile-api";
import type {
  Event,
  EventBundle,
  Viewer,
  NativeEntry,
  LocalSubmission,
  Payload,
  PicklistRanking,
} from "./types";

export class MembershipPendingError extends Error {
  constructor() {
    super("Your account is signed in. An administrator needs to add you to the organization.");
  }
}
export async function loadViewer(organizationId?: string): Promise<Viewer> {
  const c = requireClient();
  const {
    data: { user },
    error,
  } = await c.auth.getUser();
  if (error) throw error;
  if (!user) throw Error("Sign in to load your organization.");
  const loadMembership = () => {
    let membership = c.from("organization_members").select("organization_id,role").eq("user_id", user.id);
    if (organizationId) membership = membership.eq("organization_id", organizationId);
    return Promise.all([
      membership.limit(1).maybeSingle(),
      c.from("profiles").select("display_name").eq("id", user.id).maybeSingle(),
      c.rpc("can_manage_email_access"),
    ]);
  };
  let loaded = await loadMembership();
  // The database clock can run a moment behind the sign-in server and refuse a brand-new session.
  if (isSessionTooNew(loaded[0].error)) {
    await new Promise((resolve) => setTimeout(resolve, 1500));
    loaded = await loadMembership();
  }
  const [{ data: member, error: memberError }, { data: profile }, { data: emailAccess }] = loaded;
  if (memberError) throw memberError;
  if (!member) throw new MembershipPendingError();
  return {
    userId: user.id,
    organizationId: member.organization_id,
    role: member.role,
    displayName: profile?.display_name || user.email || "Scout",
    demo: false,
    canManageEmailAccess: emailAccess === true,
  };
}
export async function loadEvents(viewer: Viewer): Promise<Event[]> {
  const { data, error } = await requireClient()
    .from("events")
    .select("*")
    .eq("organization_id", viewer.organizationId)
    .order("starts_at", { ascending: false });
  if (error) throw error;
  return data ?? [];
}
async function paged(table: string, filter: (q: any) => any) {
  const rows: any[] = [];
  for (let start = 0; ; start += 1000) {
    const { data, error } = await filter(requireClient().from(table).select("*")).range(start, start + 999);
    if (error) throw error;
    rows.push(...(data ?? []));
    if ((data ?? []).length < 1000) return rows;
  }
}
// An empty successful RLS result is authoritative. A failed query is NOT empty
// data: reject the refresh so the previous complete local package remains usable.
async function optional(table: string, filter: (q: any) => any) {
  return paged(table, filter);
}
export async function loadBundle(
  viewer: Viewer,
  event: Event,
  previous?: EventBundle | null,
): Promise<EventBundle> {
  const rankingSnapshotStartedAt = Date.now();
  // Assignments carry no event_id: load only this event's matches (chunked to keep URLs short), ordered by id so paging is stable.
  const matchesLoad = paged("matches", (q) => q.eq("event_id", event.id));
  const eventAssignments = async (rows: any[]) => {
    const ids = rows.map((m) => m.id),
      out: any[] = [];
    for (let i = 0; i < ids.length; i += 100) {
      out.push(
        ...(await paged("scouting_assignments", (q) => {
          const scoped = q.in("match_id", ids.slice(i, i + 100)).order("id");
          return ["admin", "developer"].includes(viewer.role)
            ? scoped
            : scoped.eq("scout_user_id", viewer.userId);
        })),
      );
    }
    return out;
  };
  const c = requireClient();
  const [
    eventTeamRows,
    matches,
    assignments,
    forms,
    entries,
    photos,
    rankings,
    categories,
    tags,
    documents,
    reportSources,
    prescoutAssignments,
    strategyDrawings,
  ] = await Promise.all([
    paged("event_teams", (q) => q.eq("event_id", event.id)),
    matchesLoad,
    matchesLoad.then(eventAssignments),
    paged("form_definitions", (q) => q.eq("organization_id", viewer.organizationId).eq("is_active", true)),
    paged("scouting_entries", (q) =>
      q.eq("event_id", event.id).order("created_at", { ascending: false }).order("id"),
    ),
    optional("pit_photos", (q) => q.eq("event_id", event.id)),
    optional("shared_picklist_rankings", (q) => q.eq("event_id", event.id)),
    optional("picklist_categories", (q) => q.eq("organization_id", viewer.organizationId)),
    optional("picklist_tags", (q) => q.eq("organization_id", viewer.organizationId)),
    optional("event_global_documents", (q) => q.eq("event_id", event.id)),
    optional("match_report_sources", (q) => q.eq("event_id", event.id)),
    optional("prescout_assignments", (q) => q.eq("event_id", event.id)),
    optional("strategy_drawings", (q) => q.eq("event_id", event.id).eq("user_id", viewer.userId)),
  ]);
  const ids = eventTeamRows.map((r) => r.team_id);
  const teamRows = ids.length
    ? await paged("teams", (q) => q.eq("organization_id", viewer.organizationId).in("id", ids))
    : [];
  const picklistHistory = await optional("picklist_change_log", (q) =>
    q.eq("event_id", event.id).order("created_at", { ascending: false }).order("id", { ascending: false }),
  );
  const authorIds = [
    ...new Set([
      viewer.userId,
      ...entries.map((e) => e.scout_user_id),
      ...picklistHistory.map((h) => h.actor_user_id).filter(Boolean),
    ]),
  ];
  const profileRows = authorIds.length ? await optional("profiles", (q) => q.in("id", authorIds)) : [];
  if (photos.length) {
    const { data: signed } = await c.storage.from("pit-photos").createSignedUrls(
      photos.map((p) => p.storage_path),
      3600,
    );
    for (const photo of photos)
      photo.signedUrl = signed?.find((p) => p.path === photo.storage_path)?.signedUrl;
  }
  const { data: allowed } = await c.rpc("can_view_picklist", { target_organization: viewer.organizationId });
  const eventIds = new Set(matches.map((m) => m.id));
  const aliases = (event as any).tba_team_remaps || {};
  const result: EventBundle = {
    event,
    teams: teamRows.map((t) => ({
      id: t.id,
      number: t.team_number,
      displayNumber: String(
        aliases[`frc${t.team_number}`] ?? aliases[String(t.team_number)] ?? t.team_number,
      ),
      name: t.name,
    })),
    matches,
    assignments: assignments.filter((a) => eventIds.has(a.match_id)),
    forms: forms.flatMap((f) => {
      const parsed = formDefinitionSchema.safeParse(f.schema_json);
      return parsed.success
        ? [{ id: f.id, version: f.version, name: f.name, form_type: f.form_type, definition: parsed.data }]
        : [];
    }),
    entries,
    photos,
    rankings,
    categories,
    tags,
    globalDocument: documents[0]?.document_url ?? null,
    robotProfiles: Object.fromEntries(
      eventTeamRows.map((p) => [
        p.team_id,
        { drivetrain_type: p.drivetrain_type, shooter_type: p.shooter_type },
      ]),
    ),
    reportSources,
    prescoutAssignments,
    strategyDrawings,
    canViewPicklist: allowed === true,
    downloadedAt: new Date().toISOString(),
    scope: scopedIdentity(viewer.userId, viewer.organizationId),
  };
  result.teams = result.teams.map((t) => ({ ...t, displayNumber: t.displayNumber.replace(/^frc/i, "") }));
  result.profiles = Object.fromEntries(profileRows.map((p) => [p.id, p.display_name || "Scout"]));
  result.rankingSnapshotStartedAt = rankingSnapshotStartedAt;
  result.picklistHistory = picklistHistory;
  if (!event.is_manual) {
    try {
      const official = await apiRequest<EventBundle["official"]>(
        `/api/mobile/tba?eventId=${encodeURIComponent(event.id)}`,
        "GET",
        undefined,
        { expectedUserId: viewer.userId, expectedOrganizationId: viewer.organizationId },
      );
      result.official =
        official?.apiError && previous?.official
          ? {
              ...previous.official,
              apiError: official.apiError.replace(/[.\s]*$/, ".") + " Showing the last downloaded copy.",
            }
          : official;
    } catch (e) {
      result.official = previous?.official
        ? {
            ...previous.official,
            apiError: (e as Error).message.replace(/[.\s]*$/, ".") + " Showing the last downloaded copy.",
          }
        : { rankings: [], sortInfo: [], oprs: {}, apiError: (e as Error).message };
    }
  }
  return result;
}
export async function uploadSnapshot(
  record: LocalSubmission,
  expectedUserId?: string,
): Promise<string | null> {
  const c = requireClient();
  const validated = validateNativeEntry(record.entry);
  const { updated_at: _, ...entry } = validated;
  // An unreachable Auth server is a connection failure, not a different account: rethrow it unchanged.
  if (expectedUserId) {
    const { data, error } = await c.auth.getUser();
    if (error && isConnectionFailure(error)) throw error;
    if (error || data.user?.id !== expectedUserId)
      throw Error("Sign in as the owner of this workspace before uploading. Your report is retained.");
  }
  const binding = { expectedUserId, expectedOrganizationId: entry.organization_id };
  if (record.origin === "relay" && record.proof) {
    const { entry: received } = await apiRequest<{ entry: NativeEntry }>(
      "/api/mobile/relay",
      "POST",
      record.proof,
      binding,
    );
    return received.updated_at ?? null;
  }
  if (record.origin === "relay")
    throw Error(
      "Unsigned receipt is retained as a backup. The original scout must enable signed relay and re-export before cloud delivery.",
    );
  const { data: remote, error: readError } = await c
    .from("scouting_entries")
    .select("*")
    .eq("id", entry.id)
    .maybeSingle();
  if (readError) throw readError;
  if (remote && sameReport(entry, remote as NativeEntry)) return remote.updated_at ?? null;
  // The server may link a manual report to an official match after insertion.
  // Preserve that link on later score-only edits; never infer a new identity here.
  if (
    remote &&
    entry.match_id === null &&
    remote.match_id &&
    entry.payload.report_source === "manual" &&
    sameManualIdentity(entry.payload, remote.payload)
  )
    entry.match_id = remote.match_id;
  const confirm = async () => {
    const { data: confirmed, error } = await c
      .from("scouting_entries")
      .select("*")
      .eq("id", entry.id)
      .maybeSingle();
    if (error) throw error;
    if (!confirmed || !sameReport(entry, confirmed as NativeEntry))
      throw Error(
        "The upload was sent but its exact report could not be confirmed. Your local revision is retained; refresh and retry.",
      );
    return confirmed.updated_at ?? null;
  };
  if (remote) {
    const base = uploadBase(record, remote as NativeEntry);
    if (!base || base !== remote.updated_at)
      throw Error("Conflict: this report was changed on another device. Your local copy is retained.");
    const { data, error } = await c
      .from("scouting_entries")
      .update(entry)
      .eq("id", entry.id)
      .eq("updated_at", base)
      .select("updated_at")
      .maybeSingle();
    if (error || !data) {
      await apiRequest<{ entry: NativeEntry }>(
        "/api/mobile/reports",
        "PATCH",
        { entry, expectedUpdatedAt: base },
        binding,
      );
    }
    return confirm();
  }
  // The server once held this report. If it is gone now, it was deleted there: never resurrect it.
  if (record.baseUpdatedAt)
    throw Error(
      "This report was deleted on the server, so it was not uploaded again. Your local copy is retained on this device.",
    );
  const { error } = await c.from("scouting_entries").insert(entry).select("updated_at").single();
  if (error) {
    const { data: after } = await c.from("scouting_entries").select("*").eq("id", entry.id).maybeSingle();
    if (after && sameReport(entry, after as NativeEntry)) return after.updated_at ?? null;
    throw error;
  }
  return confirm();
}
/** A blank match report for the event's season. */
export function emptyMatchReport(event: Parameters<typeof seasonForEvent>[0]): Payload {
  return { ...seasonForEvent(event).emptyMatchPayload(), report_source: "scheduled", manual_match: null };
}

/** Offline ranking transport. Preflight detects touched-field changes; the bulk upsert itself
 * is one atomic statement. Without a new server RPC, this is not an atomic compare-and-swap:
 * a teammate can still edit between this read and write. Never advertise that stronger guarantee. */
export async function uploadPicklistBatch(
  batch: import("./picklist-queue").PicklistBatch,
): Promise<PicklistRanking[]> {
  const c = requireClient();
  const assertOwner = async () => {
    const { data, error } = await c.auth.getUser();
    if (error || data.user?.id !== batch.userId)
      throw Error("Sign in as the owner of these offline picklist changes before uploading.");
  };
  await assertOwner();
  const ids = batch.intents.map((intent) => intent.teamId);
  if (!ids.length) return [];
  const { data: remote, error: readError } = await c
    .from("shared_picklist_rankings")
    .select("*")
    .eq("organization_id", batch.organizationId)
    .eq("event_id", batch.eventId)
    .in("team_id", ids);
  if (readError) throw readError;
  const { planPicklistUpload } = await import("./picklist-queue");
  const rows = planPicklistUpload(batch, remote ?? []);
  const payload = rows.map((row) => ({
    organization_id: batch.organizationId,
    event_id: batch.eventId,
    team_id: row.team_id,
    created_by: (row as PicklistRanking & { created_by?: string }).created_by ?? batch.userId,
    updated_by: batch.userId,
    rank: row.rank,
    category_id: row.category_id,
    note: row.note ?? "",
    selected: row.selected,
    tag_ids: row.tag_ids,
  }));
  await assertOwner();
  const { data, error } = await c
    .from("shared_picklist_rankings")
    .upsert(payload, { onConflict: "event_id,team_id" })
    .select("*");
  if (error) throw error;
  if ((data?.length ?? 0) !== payload.length)
    throw Error("The server did not confirm every ranking. Your offline changes remain queued.");
  return data as PicklistRanking[];
}
