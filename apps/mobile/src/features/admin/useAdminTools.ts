import { friendlyError } from "../../core/friendly-error";
import { useEffect, useRef, useState } from "react";
import { Alert } from "react-native";
import * as Crypto from "expo-crypto";
import { type EntryKind, type FormDefinition } from "@wildcard/shared";
import { useApp } from "../../core/context";
import { getValue, putValue } from "../../core/storage";
import { scopedIdentity } from "../../core/sync-model";
import { apiRequest } from "../../core/mobile-api";
import { loadSetupState, publishExtraForm, setRosterMember, type SetupState } from "../../core/setup";
import { assignableRoles, planAssignments, successAfterRefresh } from "../../core/setup-model";

/** Form state, saved data and guarded actions shared by every setup panel. Lives above the panels so switching tasks keeps selections and Undo. */
export function useAdminTools(task: string) {
  const { viewer, bundle, events, records, photos, theme, online, refresh, updatePractice } = useApp();
  const [state, setState] = useState<SetupState>({
      members: [],
      rosters: [],
      canManageEmailAccess: false,
      emails: [],
    }),
    [busy, setBusy] = useState(false),
    [message, setMessage] = useState(""),
    [loading, setLoading] = useState(false);
  const [rosterName, setRosterName] = useState(""),
    [rosterId, setRosterId] = useState(""),
    [preview, setPreview] = useState(false),
    [email, setEmail] = useState(""),
    [role, setRole] = useState("scout"),
    [inviteRole, setInviteRole] = useState("scout"),
    [memberId, setMemberId] = useState(""),
    [undoId, setUndoId] = useState("");
  const [teamId, setTeamId] = useState(""),
    [alias, setAlias] = useState(""),
    [scoutId, setScoutId] = useState(""),
    [matchId, setMatchId] = useState(""),
    [redScore, setRedScore] = useState(""),
    [blueScore, setBlueScore] = useState("");
  const [tbaKey, setTbaKey] = useState("");
  const [editNumber, setEditNumber] = useState(""),
    [editType, setEditType] = useState<"qualification" | "playoff" | "practice">("qualification"),
    [editRed, setEditRed] = useState(""),
    [editBlue, setEditBlue] = useState(""),
    [scheduledAt, setScheduledAt] = useState("");
  const scope = viewer ? scopedIdentity(viewer.userId, viewer.organizationId, viewer.demo) : null;
  const currentScope = useRef(scope);
  currentScope.current = scope;
  const reload = async () => {
    if (!viewer || !scope) return;
    const identity = { expectedUserId: viewer.userId, expectedOrganizationId: viewer.organizationId };
    if (viewer.demo) {
      const cached = await getValue<SetupState>(scope, "admin", "state");
      if (currentScope.current !== scope) return;
      setState(
        cached ?? {
          members: [{ id: viewer.userId, name: viewer.displayName, role: viewer.role }],
          rosters: [],
          canManageEmailAccess: true,
          emails: [],
        },
      );
      return;
    }
    setLoading(true);
    try {
      const next = await loadSetupState(viewer);
      if (currentScope.current !== scope) return;
      setState(next);
      try {
        const data = await apiRequest<{ members: SetupState["members"] }>(
          "/api/mobile/admin/members",
          "GET",
          undefined,
          identity,
        );
        if (currentScope.current === scope) setState((s) => ({ ...s, members: data.members }));
      } catch {
        /* Profiles remain usable without server email listing. */
      }
      if (next.canManageEmailAccess) {
        const data = await apiRequest<{ emails: { email: string }[] }>(
          "/api/mobile/admin/email-access",
          "GET",
          undefined,
          identity,
        );
        if (currentScope.current === scope)
          setState((s) => ({ ...s, emails: data.emails.map((e) => e.email) }));
      }
    } finally {
      if (currentScope.current === scope) setLoading(false);
    }
  };
  useEffect(() => {
    let active = true;
    reload().catch((e) => {
      if (active) setMessage(friendlyError(e));
    });
    return () => {
      active = false;
    };
  }, [scope]);
  useEffect(() => {
    setMessage("");
    setPreview(false);
  }, [task]);
  if (!viewer || !bundle || !scope) return null;
  const persist = async (next: SetupState) => {
    await putValue(scope, "admin", "state", next);
    if (currentScope.current === scope) setState(next);
  };
  const run = async (fn: () => Promise<void>, success: string) => {
    if (busy || currentScope.current !== scope) return;
    if (!viewer.demo && !online) {
      setMessage("Connect before changing organization setup. No change has been sent.");
      return;
    }
    setBusy(true);
    setMessage("");
    try {
      try {
        await fn();
      } catch (e) {
        if (currentScope.current === scope) setMessage(friendlyError(e));
        return;
      }
      if (currentScope.current !== scope) return;
      // Report the write as saved even if the follow-up refresh fails, so it is not repeated as a duplicate.
      const text = viewer.demo
        ? success
        : await successAfterRefresh(
            success,
            async () => {
              await refresh();
              await reload();
            },
            friendlyError,
          );
      if (currentScope.current === scope) setMessage(text);
    } finally {
      if (currentScope.current === scope) setBusy(false);
    }
  };
  const confirm = (title: string, details: string, fn: () => Promise<void>, success: string) =>
    Alert.alert(title, details, [
      { text: "Cancel", style: "cancel" },
      { text: "Confirm", onPress: () => void run(fn, success) },
    ]);
  const eligible = state.members.filter((m) =>
    ["scout", "global_scout", "admin", "developer"].includes(m.role),
  );
  const roster = state.rosters.find((r) => r.id === rosterId),
    rosterScouts = roster?.userIds.filter((id) => eligible.some((m) => m.id === id)) ?? [];
  const selectedTeam = bundle.teams.find((t) => t.id === teamId);
  const selectedMatch = bundle.matches.find((m) => m.id === matchId);
  const protectLocalTeam = () => {
    if (
      records.some((r) => r.entry.event_id === bundle.event.id && r.entry.team_id === teamId) ||
      photos.some((p) => p.event_id === bundle.event.id && p.team_id === teamId)
    )
      throw Error("This device retains reports or photos for this team. Keep its event membership.");
  };
  const roles = assignableRoles(viewer.role);
  const plan = preview && rosterScouts.length ? planAssignments(bundle, rosterScouts) : null;
  const toggleRosterMember = (m: { id: string; name: string }, inRoster: boolean) => {
    const write = async () => {
      if (viewer.demo)
        await persist({
          ...state,
          rosters: state.rosters.map((r) =>
            r.id === roster!.id
              ? { ...r, userIds: inRoster ? r.userIds.filter((id) => id !== m.id) : [...r.userIds, m.id] }
              : r,
          ),
        });
      else await setRosterMember(viewer, roster!.id, m.id, !inRoster);
    };
    if (inRoster)
      confirm(
        `Remove ${m.name} from ${roster!.name}?`,
        "Existing assignments are kept. Future generated assignments will not use this scout.",
        write,
        "Scout removed from the roster.",
      );
    else void run(write, "Scout added to the roster.");
  };
  const publish = async (kind: EntryKind, form: FormDefinition | null) => {
    await run(
      async () => {
        if (viewer.demo) {
          const others = bundle.forms.filter((item) => item.form_type !== kind);
          const latest = Math.max(
            0,
            ...bundle.forms.filter((item) => item.form_type === kind).map((item) => item.version),
          );
          await updatePractice({
            ...bundle,
            forms: form
              ? [
                  ...others,
                  {
                    id: Crypto.randomUUID(),
                    name: form.title,
                    version: latest + 1,
                    form_type: kind,
                    definition: form,
                  },
                ]
              : others,
          });
        } else await publishExtraForm(viewer, kind, form);
      },
      form ? "Questions published to scouts." : "Extra questions removed. Saved answers are kept.",
    );
  };
  return {
    viewer,
    bundle,
    events,
    records,
    photos,
    theme,
    updatePractice,
    state,
    busy,
    message,
    loading,
    rosterName,
    setRosterName,
    rosterId,
    setRosterId,
    preview,
    setPreview,
    email,
    setEmail,
    role,
    setRole,
    inviteRole,
    setInviteRole,
    memberId,
    setMemberId,
    undoId,
    setUndoId,
    teamId,
    setTeamId,
    alias,
    setAlias,
    scoutId,
    setScoutId,
    matchId,
    setMatchId,
    redScore,
    setRedScore,
    blueScore,
    setBlueScore,
    tbaKey,
    setTbaKey,
    editNumber,
    setEditNumber,
    editType,
    setEditType,
    editRed,
    setEditRed,
    editBlue,
    setEditBlue,
    scheduledAt,
    setScheduledAt,
    scope,
    persist,
    run,
    confirm,
    eligible,
    roster,
    rosterScouts,
    selectedTeam,
    selectedMatch,
    protectLocalTeam,
    roles,
    plan,
    toggleRosterMember,
    publish,
  };
}

export type AdminToolsState = NonNullable<ReturnType<typeof useAdminTools>>;
