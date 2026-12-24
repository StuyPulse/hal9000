import * as Crypto from "expo-crypto";
import { requireClient } from "./client";
import { putValue } from "./storage";
import { scopedIdentity } from "./sync-model";
import type { Viewer, EventBundle } from "./types";
import {
  eventInput,
  teamInput,
  matchInput,
  manualScheduleInput,
  manualCompletionPatch,
  assignmentInput,
  requireSetup,
  validateMatchTeams,
  roleInput,
  aliasInput,
  resultInput,
  rosterInput,
  planAssignments,
  assertSetupIdentity,
  eventTeamNumberFromInput,
  manualLineupNumbers,
  assertAssignmentSlotOpen,
  assertBundleAssignmentSlotOpen,
  assertManualAssignmentAllowed,
  isAssignableMatch,
  assertAssignableRole,
} from "./setup-model";
import { apiRequest } from "./mobile-api";
import { extraFormSchema, type EntryKind, type FormDefinition } from "@wildcard/shared";

// Setup changes are intentional online actions, not background-replayed mutations.
// Persist the attempted operation first so failures remain recoverable on this device.
async function setupWrite(viewer: Viewer, kind: string, payload: unknown, write: () => Promise<void>) {
  const expectedUserId = viewer.userId;
  requireSetup(viewer);
  if (viewer.demo) throw Error("Practice setup must remain on this device.");
  const scope = scopedIdentity(viewer.userId, viewer.organizationId, viewer.demo),
    id = Crypto.randomUUID();
  await putValue(scope, "setup-operation", id, {
    id,
    kind,
    payload,
    status: "pending",
    createdAt: new Date().toISOString(),
  });
  try {
    const session = await requireClient().auth.getSession();
    if (session.error) throw session.error;
    assertSetupIdentity(expectedUserId, session.data.session?.user.id);
    await write();
    await putValue(scope, "setup-operation", id, {
      id,
      kind,
      payload,
      status: "confirmed",
      createdAt: new Date().toISOString(),
    });
  } catch (e) {
    await putValue(scope, "setup-operation", id, {
      id,
      kind,
      payload,
      status: "failed",
      error: (e as Error).message,
    });
    throw e;
  }
}
export async function createManualEvent(viewer: Viewer, input: unknown) {
  const v = eventInput.parse(input);
  await setupWrite(viewer, "create-event", v, async () => {
    const { data, error } = await requireClient()
      .from("events")
      .insert({
        id: Crypto.randomUUID(),
        organization_id: viewer.organizationId,
        name: v.name,
        event_key: `manual_${Crypto.randomUUID().replaceAll("-", "")}`,
        starts_at: `${v.date}T00:00:00Z`,
        ends_at: `${v.endDate ?? v.date}T23:59:59Z`,
        status: "upcoming",
        is_manual: true,
      })
      .select("id");
    if (error) throw error;
    if (!data?.length) throw Error("The server did not create the event.");
  });
}
async function ensureEventTeam(viewer: Viewer, bundle: EventBundle, number: number, name = "") {
  const c = requireClient();
  const { data: existing, error: readError } = await c
    .from("teams")
    .select("id")
    .eq("organization_id", viewer.organizationId)
    .eq("team_number", number)
    .maybeSingle();
  if (readError) throw readError;
  let teamId = existing?.id;
  if (!teamId) {
    const { data, error } = await c
      .from("teams")
      .insert({
        id: Crypto.randomUUID(),
        organization_id: viewer.organizationId,
        team_number: number,
        name: name || `Team ${number}`,
      })
      .select("id")
      .single();
    if (error) throw error;
    teamId = data.id;
  }
  const { data, error } = await c
    .from("event_teams")
    .upsert(
      { event_id: bundle.event.id, team_id: teamId, is_manual: true },
      { onConflict: "event_id,team_id" },
    )
    .select("team_id");
  if (error) throw error;
  if (!data?.length) throw Error("The server did not add the team to this event.");
  return teamId as string;
}
export async function addEventTeam(viewer: Viewer, bundle: EventBundle, input: unknown) {
  const v = teamInput.parse(input),
    number = eventTeamNumberFromInput(v.number, bundle);
  await setupWrite(viewer, "add-event-team", { eventId: bundle.event.id, ...v, number }, async () => {
    await ensureEventTeam(viewer, bundle, number, v.name);
  });
}
export async function createManualMatchByNumbers(
  viewer: Viewer,
  bundle: EventBundle,
  input: { number: string; type: "qualification" | "playoff" | "practice"; red: string; blue: string },
) {
  const numbers = manualLineupNumbers(input.red, input.blue, bundle),
    target = manualScheduleInput.parse(input);
  await setupWrite(viewer, "create-match", { eventId: bundle.event.id, ...input }, async () => {
    const ids = new Map<number, string>();
    for (const number of [...numbers.red, ...numbers.blue])
      ids.set(number, await ensureEventTeam(viewer, bundle, number));
    const { data, error } = await requireClient()
      .from("matches")
      .insert({
        id: Crypto.randomUUID(),
        event_id: bundle.event.id,
        tba_match_key: `manual_${Crypto.randomUUID()}`,
        match_number: target.number,
        match_type: target.type,
        red_teams: numbers.red.map((n) => ids.get(n)!),
        blue_teams: numbers.blue.map((n) => ids.get(n)!),
        status: "scheduled",
        scheduled_at: null,
      })
      .select("id");
    if (error) throw error;
    if (!data?.length) throw Error("The server did not create this match.");
  });
}
export async function editManualMatchByNumbers(
  viewer: Viewer,
  bundle: EventBundle,
  matchId: string,
  input: {
    number: string;
    type: "qualification" | "playoff" | "practice";
    red: string;
    blue: string;
    scheduledAt: string | null;
  },
) {
  const match = bundle.matches.find((m) => m.id === matchId);
  if (!match || (!bundle.event.is_manual && !match.tba_match_key?.startsWith("manual_")))
    throw Error("Only manual matches can be edited.");
  const numbers = manualLineupNumbers(input.red, input.blue, bundle),
    target = manualScheduleInput.parse(input);
  await setupWrite(
    viewer,
    "resolve-manual-lineup",
    { eventId: bundle.event.id, matchId, ...input },
    async () => {
      const teams = [...bundle.teams];
      for (const number of [...numbers.red, ...numbers.blue])
        if (!teams.some((t) => t.number === number)) {
          const id = await ensureEventTeam(viewer, bundle, number);
          teams.push({ id, number, displayNumber: String(number), name: `Team ${number}` });
        }
      await editNativeMatch(viewer, { ...bundle, teams }, matchId, {
        ...target,
        red: numbers.red.map((n) => teams.find((t) => t.number === n)!.id),
        blue: numbers.blue.map((n) => teams.find((t) => t.number === n)!.id),
      });
    },
  );
}
export async function createManualMatch(viewer: Viewer, bundle: EventBundle, input: unknown) {
  const v = matchInput.parse(input);
  validateMatchTeams(v, bundle);
  await setupWrite(viewer, "create-match", { eventId: bundle.event.id, ...v }, async () => {
    const { data, error } = await requireClient()
      .from("matches")
      .insert({
        id: Crypto.randomUUID(),
        event_id: bundle.event.id,
        tba_match_key: `manual_${Crypto.randomUUID()}`,
        match_number: v.number,
        match_type: v.type,
        red_teams: v.red,
        blue_teams: v.blue,
        status: "scheduled",
        scheduled_at: v.scheduledAt ?? null,
      })
      .select("id");
    if (error) throw error;
    if (!data?.length) throw Error("The server did not create this match.");
  });
}
export async function assignScout(viewer: Viewer, bundle: EventBundle, input: unknown) {
  const v = assignmentInput.parse(input);
  assertManualAssignmentAllowed(bundle, v.matchId, v.teamId, v.scoutId);
  assertBundleAssignmentSlotOpen(bundle, v.matchId, v.teamId);
  await setupWrite(viewer, "assign-scout", v, async () => {
    const c = requireClient();
    const { data: member, error: memberError } = await c
      .from("organization_members")
      .select("user_id")
      .eq("organization_id", viewer.organizationId)
      .eq("user_id", v.scoutId)
      .in("role", ["scout", "global_scout", "admin", "developer"])
      .maybeSingle();
    if (memberError) throw memberError;
    if (!member) throw Error("Choose an eligible scout in this organization.");
    const [{ data: current, error: matchError }, { data: other, error: otherError }] = await Promise.all([
      c.from("matches").select("status").eq("id", v.matchId).eq("event_id", bundle.event.id).maybeSingle(),
      c
        .from("scouting_assignments")
        .select("id")
        .eq("match_id", v.matchId)
        .eq("scout_user_id", v.scoutId)
        .eq("assignment_type", "objective")
        .neq("team_id", v.teamId)
        .limit(1),
    ]);
    if (matchError) throw matchError;
    if (otherError) throw otherError;
    if (!current) throw Error("This match is no longer in the event. Refresh and try again.");
    if (!isAssignableMatch(current)) throw Error("This match was already played. Choose an upcoming match.");
    if (other?.length) throw Error("This scout already has another robot in this match.");
    const { data: existing, error: readError } = await c
      .from("scouting_assignments")
      .select("id,status,scout_user_id")
      .eq("match_id", v.matchId)
      .eq("team_id", v.teamId)
      .eq("assignment_type", "objective");
    if (readError) throw readError;
    const ids = (existing ?? []).map((a) => a.id);
    const checks = ids.length
      ? await Promise.all([
          c
            .from("scouting_entries")
            .select("assignment_id")
            .in("assignment_id", ids)
            .eq("status", "submitted"),
          c.from("match_submissions").select("assignment_id").in("assignment_id", ids),
        ])
      : [];
    for (const q of checks) if (q.error) throw q.error;
    assertAssignmentSlotOpen(
      existing ?? [],
      new Set(checks.flatMap((q) => (q.data ?? []).map((r) => r.assignment_id!))),
    );
    if (existing?.some((a) => a.scout_user_id === v.scoutId)) return;
    const { data, error } = await c
      .from("scouting_assignments")
      .insert({
        id: Crypto.randomUUID(),
        match_id: v.matchId,
        team_id: v.teamId,
        scout_user_id: v.scoutId,
        assignment_type: "objective",
        status: "pending",
      })
      .select("id");
    if (error) throw error;
    if (!data?.length) throw Error("The server did not create this assignment.");
  });
}
export async function loadScoutOptions(viewer: Viewer) {
  requireSetup(viewer);
  const c = requireClient();
  const { data, error } = await c
    .from("organization_members")
    .select("user_id,profiles(display_name)")
    .eq("organization_id", viewer.organizationId)
    .in("role", ["scout", "global_scout", "admin", "developer"]);
  if (error) throw error;
  return (data ?? []).map((r: any) => ({ id: r.user_id, name: r.profiles?.display_name || "Unnamed scout" }));
}

export type SetupMember = { id: string; name: string; role: string; email?: string };
export type ScoutRoster = { id: string; name: string; userIds: string[] };
export type SetupState = {
  members: SetupMember[];
  rosters: ScoutRoster[];
  canManageEmailAccess: boolean;
  emails: string[];
};
export async function loadSetupState(viewer: Viewer): Promise<SetupState> {
  requireSetup(viewer);
  const c = requireClient();
  const [members, rosters, access] = await Promise.all([
    c
      .from("organization_members")
      .select("user_id,role,profiles(display_name)")
      .eq("organization_id", viewer.organizationId),
    c
      .from("scout_assignment_rosters")
      .select("id,name,scout_assignment_roster_members(user_id)")
      .eq("organization_id", viewer.organizationId),
    c.rpc("can_manage_email_access"),
  ]);
  if (members.error) throw members.error;
  if (rosters.error) throw rosters.error;
  return {
    members: (members.data ?? []).map((r: any) => ({
      id: r.user_id,
      name: r.profiles?.display_name ?? "Unnamed member",
      role: r.role,
    })),
    rosters: (rosters.data ?? []).map((r: any) => ({
      id: r.id,
      name: r.name,
      userIds: (r.scout_assignment_roster_members ?? []).map((m: any) => m.user_id),
    })),
    canManageEmailAccess: access.data === true,
    emails: [],
  };
}
export async function activateEvent(viewer: Viewer, eventId: string) {
  const identity = { expectedUserId: viewer.userId, expectedOrganizationId: viewer.organizationId };
  await setupWrite(viewer, "activate-event", { eventId }, async () => {
    await apiRequest("/api/mobile/admin/activation", "POST", { eventId }, identity);
  });
}
export async function updateTeamAlias(viewer: Viewer, bundle: EventBundle, teamId: string, alias: string) {
  const team = bundle.teams.find((t) => t.id === teamId);
  if (!team) throw Error("Choose an event team.");
  const value = aliasInput.parse(alias);
  if (bundle.teams.some((t) => t.id !== teamId && t.displayNumber.toLowerCase() === value.toLowerCase()))
    throw Error("Another team already uses this event alias.");
  await setupWrite(viewer, "team-alias", { eventId: bundle.event.id, teamId, alias: value }, async () => {
    const c = requireClient();
    const { data: event, error: readError } = await c
      .from("events")
      .select("tba_team_remaps")
      .eq("id", bundle.event.id)
      .eq("organization_id", viewer.organizationId)
      .single();
    if (readError) throw readError;
    const remaps = { ...(event.tba_team_remaps ?? {}), [`frc${team.number}`]: `frc${value}` };
    const { data, error } = await c
      .from("events")
      .update({ tba_team_remaps: remaps })
      .eq("id", bundle.event.id)
      .eq("organization_id", viewer.organizationId)
      .select("id");
    if (error) throw error;
    if (data?.length !== 1) throw Error("Alias was not saved. Refresh and try again.");
  });
}
export async function saveManualResult(viewer: Viewer, bundle: EventBundle, matchId: string, input: unknown) {
  const v = resultInput.parse(input),
    match = bundle.matches.find((m) => m.id === matchId);
  if (!match || (!bundle.event.is_manual && !match.tba_match_key?.startsWith("manual_")))
    throw Error("Official match scores come from TBA. Choose a manual match.");
  await setupWrite(viewer, "manual-result", { matchId, ...v }, async () => {
    const { data, error } = await requireClient()
      .from("matches")
      .update({ red_score: v.redScore, blue_score: v.blueScore, status: "played" })
      .eq("id", matchId)
      .eq("event_id", bundle.event.id)
      .select("id");
    if (error) throw error;
    if (data?.length !== 1) throw Error("Scores were not saved. Refresh and try again.");
  });
}
export async function completeNativeMatch(viewer: Viewer, bundle: EventBundle, matchId: string) {
  const match = bundle.matches.find((m) => m.id === matchId);
  if (!match || (!bundle.event.is_manual && !match.tba_match_key?.startsWith("manual_")))
    throw Error("Only manual matches can be marked complete.");
  await setupWrite(viewer, "complete-match", { eventId: bundle.event.id, matchId }, async () => {
    const { data, error } = await requireClient()
      .from("matches")
      .update(manualCompletionPatch())
      .eq("id", matchId)
      .eq("event_id", bundle.event.id)
      .select("id");
    if (error) throw error;
    if (data?.length !== 1) throw Error("The match was not marked complete. Refresh and try again.");
  });
}
export async function setNativeRole(viewer: Viewer, input: unknown) {
  const identity = { expectedUserId: viewer.userId, expectedOrganizationId: viewer.organizationId };
  const v = roleInput.parse(input);
  assertAssignableRole(viewer.role, v.role);
  await setupWrite(viewer, "member-role", v, async () => {
    await apiRequest("/api/mobile/admin/members", "PATCH", v, identity);
  });
}
/** Publish one form's extra questions, or take them all off with null. The website does the same in members-forms.ts. */
export async function publishExtraForm(viewer: Viewer, kind: EntryKind, input: FormDefinition | null) {
  const form = input && extraFormSchema.parse(input);
  await setupWrite(viewer, "publish-form", { kind, form }, async () => {
    const c = requireClient();
    let publishedId: string | null = null;
    if (form) {
      const { data: latest, error: readError } = await c
        .from("form_definitions")
        .select("version")
        .eq("organization_id", viewer.organizationId)
        .eq("name", form.title)
        .order("version", { ascending: false })
        .limit(1)
        .maybeSingle();
      if (readError) throw readError;
      publishedId = Crypto.randomUUID();
      const { data, error } = await c
        .from("form_definitions")
        .insert({
          id: publishedId,
          organization_id: viewer.organizationId,
          name: form.title,
          version: (latest?.version ?? 0) + 1,
          schema_json: form,
          is_active: true,
          form_type: kind,
        })
        .select("id");
      if (error) throw error;
      if (data?.length !== 1) throw Error("The server did not publish the questions.");
    }
    let archive = c
      .from("form_definitions")
      .update({ is_active: false })
      .eq("organization_id", viewer.organizationId)
      .eq("form_type", kind)
      .eq("is_active", true);
    if (publishedId) archive = archive.neq("id", publishedId);
    const { error: archiveError } = await archive;
    // Scouts already get the newest version, so a leftover older one only matters when removing them all.
    if (archiveError && !publishedId) throw archiveError;
  });
}
export async function saveRoster(viewer: Viewer, name: string, id?: string) {
  const v = rosterInput.parse(name);
  await setupWrite(viewer, "save-roster", { id, name: v }, async () => {
    const c = requireClient();
    const q = id
      ? c
          .from("scout_assignment_rosters")
          .update({ name: v })
          .eq("id", id)
          .eq("organization_id", viewer.organizationId)
      : c
          .from("scout_assignment_rosters")
          .insert({ id: Crypto.randomUUID(), organization_id: viewer.organizationId, name: v });
    const { data, error } = await q.select("id");
    if (error) throw error;
    if (data?.length !== 1) throw Error("Roster was not saved.");
  });
}
export async function deleteRoster(viewer: Viewer, id: string) {
  await setupWrite(viewer, "delete-roster", { id }, async () => {
    const { data, error } = await requireClient()
      .from("scout_assignment_rosters")
      .delete()
      .eq("id", id)
      .eq("organization_id", viewer.organizationId)
      .select("id");
    if (error) throw error;
    if (data?.length !== 1) throw Error("Roster was not deleted. Refresh and try again.");
  });
}
export async function setRosterMember(viewer: Viewer, rosterId: string, userId: string, selected: boolean) {
  await setupWrite(viewer, "roster-member", { rosterId, userId, selected }, async () => {
    const c = requireClient();
    const { data: roster, error: readError } = await c
      .from("scout_assignment_rosters")
      .select("id")
      .eq("id", rosterId)
      .eq("organization_id", viewer.organizationId)
      .single();
    if (readError || !roster) throw Error("Roster is unavailable.");
    const { data: member, error: memberError } = await c
      .from("organization_members")
      .select("user_id")
      .eq("user_id", userId)
      .eq("organization_id", viewer.organizationId)
      .in("role", ["scout", "global_scout", "admin", "developer"])
      .maybeSingle();
    if (memberError || !member) throw Error("Choose a scout-capable member.");
    const { data, error } = await (
      selected
        ? c
            .from("scout_assignment_roster_members")
            .upsert({ roster_id: rosterId, user_id: userId }, { onConflict: "roster_id,user_id" })
        : c.from("scout_assignment_roster_members").delete().eq("roster_id", rosterId).eq("user_id", userId)
    ).select("user_id");
    if (error) throw error;
    if (!data?.length) throw Error("Roster membership was not changed. Refresh and try again.");
  });
}
export async function generateNativeAssignments(viewer: Viewer, bundle: EventBundle, scoutIds: string[]) {
  const plan = planAssignments(bundle, scoutIds).assignments;
  await setupWrite(viewer, "generate-assignments", { eventId: bundle.event.id, plan }, async () => {
    const c = requireClient();
    const { data: members, error } = await c
      .from("organization_members")
      .select("user_id")
      .eq("organization_id", viewer.organizationId)
      .in("user_id", scoutIds)
      .in("role", ["scout", "global_scout", "admin", "developer"]);
    if (error) throw error;
    if (members?.length !== new Set(scoutIds).size)
      throw Error("Roster eligibility changed. Refresh and preview again.");
    const ids = bundle.matches.map((m) => m.id);
    const { data: existing, error: readError } = ids.length
      ? await c
          .from("scouting_assignments")
          .select("match_id,team_id,assignment_type")
          .in("match_id", ids)
          .eq("assignment_type", "objective")
      : { data: [], error: null };
    if (readError) throw readError;
    const occupied = new Set((existing ?? []).map((a: any) => `${a.match_id}:${a.team_id}`));
    const remaining = plan.filter((a) => !occupied.has(`${a.match_id}:${a.team_id}`));
    if (!remaining.length) return;
    const { data, error: writeError } = await c
      .from("scouting_assignments")
      .upsert(
        remaining.map((a) => ({ ...a, id: Crypto.randomUUID(), status: "pending" })),
        { onConflict: "match_id,scout_user_id,team_id,assignment_type", ignoreDuplicates: true },
      )
      .select("id");
    if (writeError) throw writeError;
    if (!data?.length) throw Error("Assignments were not created. Refresh the preview.");
  });
  return plan.length;
}
export async function setPrescoutNative(
  viewer: Viewer,
  bundle: EventBundle,
  teamId: string,
  scoutId: string,
  remove = false,
) {
  if (!bundle.teams.some((t) => t.id === teamId)) throw Error("Choose a team in this event.");
  await setupWrite(
    viewer,
    "prescout-assignment",
    { eventId: bundle.event.id, teamId, scoutId, remove },
    async () => {
      const c = requireClient();
      if (remove) {
        const { data: reports, error } = await c
          .from("scouting_entries")
          .select("id")
          .eq("event_id", bundle.event.id)
          .eq("team_id", teamId)
          .eq("scout_user_id", scoutId)
          .eq("entry_type", "pre_scout")
          .eq("status", "submitted")
          .limit(1);
        if (error) throw error;
        if (reports?.length) throw Error("Submitted prescout assignments stay assigned.");
      }
      const { data, error } = await (
        remove
          ? c
              .from("prescout_assignments")
              .delete()
              .eq("event_id", bundle.event.id)
              .eq("team_id", teamId)
              .eq("scout_user_id", scoutId)
          : c.from("prescout_assignments").upsert(
              {
                organization_id: viewer.organizationId,
                event_id: bundle.event.id,
                team_id: teamId,
                scout_user_id: scoutId,
              },
              { onConflict: "event_id,team_id,scout_user_id" },
            )
      ).select("team_id");
      if (error) throw error;
      if (!data?.length) throw Error("Prescout assignment was not changed.");
    },
  );
}
export async function removeNativeAssignment(viewer: Viewer, bundle: EventBundle, assignmentId: string) {
  await setupWrite(viewer, "remove-assignment", { assignmentId, eventId: bundle.event.id }, async () => {
    const c = requireClient();
    const { data: a, error } = await c
      .from("scouting_assignments")
      .select("id,status,match_id")
      .eq("id", assignmentId)
      .single();
    if (error) throw error;
    if (!bundle.matches.some((m) => m.id === a.match_id)) throw Error("Assignment is outside this event.");
    if (a.status === "complete") throw Error("Submitted assignments stay assigned.");
    const checks = await Promise.all([
      c
        .from("scouting_entries")
        .select("id")
        .eq("assignment_id", assignmentId)
        .eq("status", "submitted")
        .limit(1),
      c.from("match_submissions").select("id").eq("assignment_id", assignmentId).limit(1),
    ]);
    for (const q of checks) {
      if (q.error) throw q.error;
      if (q.data?.length) throw Error("Submitted assignments stay assigned.");
    }
    const q = await c
      .from("scouting_assignments")
      .delete()
      .eq("id", assignmentId)
      .neq("status", "complete")
      .select("id");
    if (q.error) throw q.error;
    if (q.data?.length !== 1) throw Error("Assignment was not removed. Refresh and try again.");
  });
}
export async function serverSetupAction<T>(viewer: Viewer, path: string, body: unknown): Promise<T> {
  const identity = { expectedUserId: viewer.userId, expectedOrganizationId: viewer.organizationId };
  let result: T;
  await setupWrite(viewer, "server-admin", { path, body }, async () => {
    result = await apiRequest<T>(path, "POST", body, identity);
  });
  return result!;
}
async function requireNoRows(queries: any[], message: string) {
  const results = await Promise.all(queries);
  for (const q of results) {
    if (q.error) throw q.error;
    if (q.data?.length) throw Error(message);
  }
}
export async function removeEventTeam(viewer: Viewer, bundle: EventBundle, teamId: string) {
  if (!bundle.event.is_manual) throw Error("Only manual-event teams can be removed here.");
  if (bundle.matches.some((m) => [...m.red_teams, ...m.blue_teams].includes(teamId)))
    throw Error("This team appears in the schedule and cannot be removed.");
  await setupWrite(viewer, "remove-event-team", { eventId: bundle.event.id, teamId }, async () => {
    const c = requireClient();
    await requireNoRows(
      [
        c
          .from("scouting_entries")
          .select("id")
          .eq("event_id", bundle.event.id)
          .eq("team_id", teamId)
          .limit(1),
        c.from("pit_photos").select("id").eq("event_id", bundle.event.id).eq("team_id", teamId).limit(1),
        c
          .from("match_submissions")
          .select("id")
          .eq("event_id", bundle.event.id)
          .eq("team_id", teamId)
          .limit(1),
      ],
      "This team has scouting data and cannot be removed.",
    );
    const { data, error } = await c
      .from("event_teams")
      .delete()
      .eq("event_id", bundle.event.id)
      .eq("team_id", teamId)
      .select("team_id");
    if (error) throw error;
    if (data?.length !== 1) throw Error("The team was not removed. Refresh and try again.");
  });
}
export async function deleteNativeEvent(viewer: Viewer, eventId: string) {
  await setupWrite(viewer, "delete-event", { eventId }, async () => {
    const c = requireClient();
    await requireNoRows(
      [
        c.from("scouting_entries").select("id").eq("event_id", eventId).limit(1),
        c.from("pit_photos").select("id").eq("event_id", eventId).limit(1),
        c.from("match_submissions").select("id").eq("event_id", eventId).limit(1),
      ],
      "This event has scouting data and cannot be deleted.",
    );
    const { data, error } = await c
      .from("events")
      .delete()
      .eq("id", eventId)
      .eq("organization_id", viewer.organizationId)
      .select("id");
    if (error) throw error;
    if (data?.length !== 1) throw Error("The event was not deleted. Refresh and try again.");
  });
}
export async function deleteNativeMatch(viewer: Viewer, bundle: EventBundle, matchId: string) {
  const m = bundle.matches.find((m) => m.id === matchId);
  if (!m || (!bundle.event.is_manual && !m.tba_match_key?.startsWith("manual_")))
    throw Error("Only manual matches can be deleted.");
  await setupWrite(viewer, "delete-match", { matchId, eventId: bundle.event.id }, async () => {
    const c = requireClient();
    await requireNoRows(
      [
        c.from("scouting_entries").select("id").eq("match_id", matchId).eq("status", "submitted").limit(1),
        c.from("match_submissions").select("id").eq("match_id", matchId).limit(1),
      ],
      "This match has submitted reports and cannot be deleted.",
    );
    const { data, error } = await c
      .from("matches")
      .delete()
      .eq("id", matchId)
      .eq("event_id", bundle.event.id)
      .select("id");
    if (error) throw error;
    if (data?.length !== 1) throw Error("The match was not deleted.");
  });
}
export async function editNativeMatch(viewer: Viewer, bundle: EventBundle, matchId: string, input: unknown) {
  const v = matchInput.parse(input);
  validateMatchTeams(v, bundle);
  const m = bundle.matches.find((m) => m.id === matchId);
  if (!m || (!bundle.event.is_manual && !m.tba_match_key?.startsWith("manual_")))
    throw Error("Only manual matches can be edited.");
  const changed =
    JSON.stringify([...m.red_teams].sort()) !== JSON.stringify([...v.red].sort()) ||
    JSON.stringify([...m.blue_teams].sort()) !== JSON.stringify([...v.blue].sort());
  await setupWrite(viewer, "edit-match", { matchId, ...v }, async () => {
    const c = requireClient();
    if (changed) {
      await requireNoRows(
        [
          c.from("scouting_entries").select("id").eq("match_id", matchId).eq("status", "submitted").limit(1),
          c.from("match_submissions").select("id").eq("match_id", matchId).limit(1),
          c
            .from("scouting_assignments")
            .select("id")
            .eq("match_id", matchId)
            .eq("status", "complete")
            .limit(1),
        ],
        "Submitted reports protect this match’s teams.",
      );
      const q = await c
        .from("scouting_assignments")
        .delete()
        .eq("match_id", matchId)
        .neq("status", "complete");
      if (q.error) throw q.error;
    }
    const { data, error } = await c
      .from("matches")
      .update({
        match_number: v.number,
        match_type: v.type,
        red_teams: v.red,
        blue_teams: v.blue,
        scheduled_at: v.scheduledAt ?? null,
      })
      .eq("id", matchId)
      .eq("event_id", bundle.event.id)
      .select("id");
    if (error) throw error;
    if (data?.length !== 1) throw Error("The match was not edited. Refresh and try again.");
  });
}
