import { friendlyError } from "../../core/friendly-error";
import React, { useEffect, useRef, useState } from "react";
import { Alert, View } from "react-native";
import { Text } from "../../components/AppText";
import * as Crypto from "expo-crypto";
import type { FormDefinition } from "@wildcard/shared";
import { useApp } from "../../core/context";
import { Button, Choice, Input, Label, Row, Section } from "../../components/ui";
import { getValue, putValue } from "../../core/storage";
import { scopedIdentity } from "../../core/sync-model";
import { apiRequest } from "../../core/mobile-api";
import {
  activateEvent,
  completeNativeMatch,
  generateNativeAssignments,
  loadSetupState,
  publishNativeForm,
  removeNativeAssignment,
  saveManualResult,
  saveRoster,
  serverSetupAction,
  setNativeRole,
  setPrescoutNative,
  setRosterMember,
  updateTeamAlias,
  type SetupState,
} from "../../core/setup";
import {
  aliasInput,
  assertAssignableRole,
  assignableRoles,
  editableFormSchema,
  inviteInput,
  planAssignments,
  practiceClearPlan,
  protectAssignment,
  resultInput,
  rosterInput,
  successAfterRefresh,
} from "../../core/setup-model";
import { FormBuilder } from "./FormBuilder";
import {
  deleteNativeEvent,
  deleteNativeMatch,
  deleteRoster,
  editManualMatchByNumbers,
  removeEventTeam,
} from "../../core/setup";
import { manualScheduleInput, manualLineupNumbers } from "../../core/setup-model";

export function AdminTools({ task }: { task: string }) {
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
  const publish = async (form: FormDefinition) => {
    await run(async () => {
      const definition = editableFormSchema.parse(form);
      if (viewer.demo) {
        const latest = Math.max(
          0,
          ...bundle.forms.filter((f) => f.name === definition.title).map((f) => f.version),
        );
        await updatePractice({
          ...bundle,
          forms: [
            ...bundle.forms,
            { id: Crypto.randomUUID(), name: definition.title, version: latest + 1, definition },
          ],
        });
      } else await publishNativeForm(viewer, definition);
    }, "New form version published. Existing reports retain their version.");
  };
  return (
    <>
      {loading && (
        <Label theme={theme} muted>
          Loading organization tools…
        </Label>
      )}
      {!!message && (
        <Text accessibilityRole="alert" selectable style={{ color: theme.text, lineHeight: 22 }}>
          {message}
        </Text>
      )}
      {task === "Forms" && <FormBuilder theme={theme} forms={bundle.forms} busy={busy} onPublish={publish} />}
      {task === "Teams" && (
        <Section title="Event display aliases" theme={theme}>
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
            {bundle.teams.map((t) => (
              <Choice
                key={t.id}
                theme={theme}
                label={t.displayNumber}
                selected={teamId === t.id}
                onPress={() => {
                  setTeamId(t.id);
                  setAlias(t.displayNumber);
                }}
              />
            ))}
          </View>
          <Input
            label="Display number or alias"
            theme={theme}
            value={alias}
            autoCapitalize="characters"
            onChangeText={setAlias}
          />
          <Button
            title="Save event alias"
            theme={theme}
            disabled={busy || !selectedTeam}
            onPress={() =>
              void run(async () => {
                const value = aliasInput.parse(alias);
                if (
                  bundle.teams.some(
                    (t) => t.id !== teamId && t.displayNumber.toLowerCase() === value.toLowerCase(),
                  )
                )
                  throw Error("Another event team uses that alias.");
                if (viewer.demo)
                  await updatePractice({
                    ...bundle,
                    teams: bundle.teams.map((t) => (t.id === teamId ? { ...t, displayNumber: value } : t)),
                  });
                else await updateTeamAlias(viewer, bundle, teamId, value);
              }, "Event alias saved.")
            }
          />
        </Section>
      )}
      {task === "Events" && (
        <Section title="Active organization event" theme={theme}>
          {events.map((e) => (
            <Row
              key={e.id}
              theme={theme}
              title={e.name}
              subtitle={e.status}
              tail={
                <Button
                  secondary
                  title="Activate"
                  theme={theme}
                  disabled={busy || e.status === "active"}
                  onPress={() =>
                    confirm(
                      `Activate ${e.name}?`,
                      "Every scout uses this event as the active workspace.",
                      async () => {
                        if (viewer.demo)
                          await updatePractice({ ...bundle, event: { ...bundle.event, status: "active" } });
                        else await activateEvent(viewer, e.id);
                      },
                      "Active event changed.",
                    )
                  }
                />
              }
            />
          ))}
        </Section>
      )}
      {task === "Matches" && (
        <Section title="Save a manual result" theme={theme}>
          {bundle.matches
            .filter((m) => bundle.event.is_manual || m.tba_match_key?.startsWith("manual_"))
            .map((m) => (
              <Row
                key={m.id}
                theme={theme}
                title={`${m.match_type} ${m.match_number}${m.id === matchId ? " · selected" : ""}`}
                subtitle={`${m.red_score ?? "—"} – ${m.blue_score ?? "—"}`}
                onPress={() => {
                  setMatchId(m.id);
                  setRedScore(m.red_score == null ? "" : String(m.red_score));
                  setBlueScore(m.blue_score == null ? "" : String(m.blue_score));
                }}
              />
            ))}
          <Button
            secondary
            title="Mark selected manual match complete without scores"
            theme={theme}
            disabled={busy || !selectedMatch || selectedMatch.status === "played"}
            onPress={() =>
              confirm(
                "Mark this match complete?",
                "Existing scores are kept. Unknown scores stay unknown.",
                async () => {
                  if (
                    !selectedMatch ||
                    (!bundle.event.is_manual && !selectedMatch.tba_match_key?.startsWith("manual_"))
                  )
                    throw Error("Choose a manual match.");
                  if (viewer.demo)
                    await updatePractice({
                      ...bundle,
                      matches: bundle.matches.map((m) => (m.id === matchId ? { ...m, status: "played" } : m)),
                    });
                  else await completeNativeMatch(viewer, bundle, matchId);
                },
                "Manual match marked complete.",
              )
            }
          />
          <Input
            label="Red score"
            theme={theme}
            keyboardType="number-pad"
            value={redScore}
            onChangeText={setRedScore}
          />
          <Input
            label="Blue score"
            theme={theme}
            keyboardType="number-pad"
            value={blueScore}
            onChangeText={setBlueScore}
          />
          <Button
            title="Save scores and mark played"
            theme={theme}
            disabled={busy || !matchId || !redScore || !blueScore}
            onPress={() =>
              void run(async () => {
                const v = resultInput.parse({ redScore, blueScore });
                if (viewer.demo)
                  await updatePractice({
                    ...bundle,
                    matches: bundle.matches.map((m) =>
                      m.id === matchId
                        ? { ...m, red_score: v.redScore, blue_score: v.blueScore, status: "played" }
                        : m,
                    ),
                  });
                else await saveManualResult(viewer, bundle, matchId, v);
              }, "Scores saved.")
            }
          />
        </Section>
      )}
      {task === "Assignments" && (
        <Section title="Manage existing assignments" theme={theme}>
          {bundle.assignments.map((a) => (
            <Row
              key={a.id}
              theme={theme}
              title={`${bundle.teams.find((t) => t.id === a.team_id)?.displayNumber ?? "Team"} · match ${bundle.matches.find((m) => m.id === a.match_id)?.match_number ?? "—"}`}
              subtitle={`${state.members.find((m) => m.id === a.scout_user_id)?.name ?? "Scout"} · ${a.status}`}
              tail={
                <Button
                  title="Remove"
                  secondary
                  theme={theme}
                  disabled={busy || a.status === "complete"}
                  onPress={() =>
                    confirm(
                      "Remove this assignment?",
                      "Submitted assignments are protected.",
                      async () => {
                        protectAssignment(bundle, a.id);
                        if (viewer.demo)
                          await updatePractice({
                            ...bundle,
                            assignments: bundle.assignments.filter((v) => v.id !== a.id),
                          });
                        else await removeNativeAssignment(viewer, bundle, a.id);
                      },
                      "Assignment removed.",
                    )
                  }
                />
              }
            />
          ))}
        </Section>
      )}
      {task === "Rosters" && (
        <Section title="Scout rosters" theme={theme}>
          <Input label="New roster name" theme={theme} value={rosterName} onChangeText={setRosterName} />
          <Button
            title="Create roster"
            theme={theme}
            disabled={busy}
            onPress={() =>
              void run(async () => {
                const name = rosterInput.parse(rosterName);
                if (viewer.demo) {
                  if (state.rosters.some((r) => r.name === name))
                    throw Error("A roster already uses that name.");
                  const id = Crypto.randomUUID();
                  await persist({ ...state, rosters: [...state.rosters, { id, name, userIds: [] }] });
                  setRosterId(id);
                } else await saveRoster(viewer, name);
                setRosterName("");
              }, "Roster created.")
            }
          />
          {state.rosters.map((r) => (
            <Row
              key={r.id}
              theme={theme}
              title={`${r.name}${r.id === rosterId ? " · selected" : ""}`}
              subtitle={`${r.userIds.length} scouts`}
              onPress={() => {
                setRosterId(r.id);
                setPreview(false);
              }}
            />
          ))}
          {roster && (
            <>
              <Label theme={theme}>Choose scout-capable members for {roster.name}</Label>
              {eligible.map((m) => (
                <Row
                  key={m.id}
                  theme={theme}
                  title={m.name}
                  subtitle={
                    roster.userIds.includes(m.id) ? "In roster · tap to remove" : "Not in roster · tap to add"
                  }
                  onPress={() => {
                    if (!busy) toggleRosterMember(m, roster.userIds.includes(m.id));
                  }}
                />
              ))}
              <Button
                secondary
                title="Preview round-robin assignments"
                theme={theme}
                disabled={!rosterScouts.length || busy}
                onPress={() => setPreview(true)}
              />
              {preview && plan && (
                <>
                  <Label theme={theme}>
                    Skips occupied slots and played matches, and never gives one scout two robots in a match.{" "}
                    {plan.assignments.length} new assignments.
                    {plan.unfilled
                      ? ` ${plan.unfilled} robot slots stay open because the roster has fewer scouts than robots per match.`
                      : ""}
                  </Label>
                  {plan.assignments.map((a, i) => (
                    <Row
                      key={`${a.match_id}:${a.team_id}`}
                      theme={theme}
                      title={`Match ${bundle.matches.find((m) => m.id === a.match_id)?.match_number} · ${bundle.teams.find((t) => t.id === a.team_id)?.displayNumber}`}
                      subtitle={eligible.find((m) => m.id === a.scout_user_id)?.name}
                    />
                  ))}
                  <Button
                    title="Generate previewed assignments"
                    theme={theme}
                    disabled={busy}
                    onPress={() =>
                      confirm(
                        "Generate assignments?",
                        "Existing assignments are preserved. The server rechecks current slots and eligible scouts.",
                        async () => {
                          if (viewer.demo)
                            await updatePractice({
                              ...bundle,
                              assignments: [
                                ...bundle.assignments,
                                ...planAssignments(bundle, rosterScouts).assignments.map((a) => ({
                                  ...a,
                                  id: Crypto.randomUUID(),
                                  status: "pending",
                                })),
                              ],
                            });
                          else
                            await serverSetupAction(viewer, "/api/mobile/admin/assignments", {
                              action: "generate",
                              eventId: bundle.event.id,
                              rosterId: roster.id,
                            });
                          setPreview(false);
                        },
                        "Assignments generated.",
                      )
                    }
                  />
                </>
              )}
            </>
          )}
          <Section title="Clear pending assignments" theme={theme}>
            <Button
              secondary
              title="Clear pending match + prescout assignments"
              theme={theme}
              disabled={busy}
              onPress={() =>
                confirm(
                  "Clear pending assignments?",
                  "Submitted reports stay intact. This affects the selected event only.",
                  async () => {
                    if (viewer.demo) {
                      const cleared = practiceClearPlan(bundle, [
                        ...bundle.entries,
                        ...records.map((r) => r.entry),
                      ]);
                      const id = Crypto.randomUUID();
                      await putValue(scope, "admin-undo", id, {
                        assignments: cleared.assignments,
                        prescout: cleared.prescout,
                      });
                      await updatePractice({
                        ...bundle,
                        assignments: bundle.assignments.filter(
                          (a) => !cleared.assignments.some((p) => p.id === a.id),
                        ),
                        prescoutAssignments: cleared.keptPrescout,
                      });
                      setUndoId(id);
                    } else {
                      const data = await serverSetupAction<{
                        undoSnapshotId: string;
                        partial?: boolean;
                        message: string;
                      }>(viewer, "/api/mobile/admin/assignments", {
                        action: "clear",
                        eventId: bundle.event.id,
                      });
                      setUndoId(data.undoSnapshotId);
                      if (data.partial) throw Error(data.message);
                    }
                  },
                  "Pending assignments cleared. Undo is available.",
                )
              }
            />
            {undoId && (
              <Button
                title="Undo last clear"
                theme={theme}
                disabled={busy}
                onPress={() =>
                  void run(async () => {
                    if (viewer.demo) {
                      const old = await getValue<{
                        assignments: typeof bundle.assignments;
                        prescout: NonNullable<typeof bundle.prescoutAssignments>;
                      }>(scope, "admin-undo", undoId);
                      if (!old) throw Error("Undo snapshot unavailable.");
                      const occupied = new Set(bundle.assignments.map((a) => `${a.match_id}:${a.team_id}`));
                      await updatePractice({
                        ...bundle,
                        assignments: [
                          ...bundle.assignments,
                          ...old.assignments.filter((a) => !occupied.has(`${a.match_id}:${a.team_id}`)),
                        ],
                        prescoutAssignments: [
                          ...(bundle.prescoutAssignments ?? []),
                          ...old.prescout.filter(
                            (a) =>
                              !(bundle.prescoutAssignments ?? []).some(
                                (v) => v.team_id === a.team_id && v.scout_user_id === a.scout_user_id,
                              ),
                          ),
                        ],
                      });
                    } else {
                      const data = await serverSetupAction<{ partial?: boolean; message: string }>(
                        viewer,
                        "/api/mobile/admin/assignments",
                        { action: "restore", eventId: bundle.event.id, snapshotId: undoId },
                      );
                      if (data.partial) throw Error(data.message);
                    }
                    setUndoId("");
                  }, "Assignments restored; newly occupied slots were preserved.")
                }
              />
            )}
          </Section>
        </Section>
      )}
      {task === "Prescout" && (
        <Section title="Prescout assignments" theme={theme}>
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
            {bundle.teams.map((t) => (
              <Choice
                key={t.id}
                label={t.displayNumber}
                theme={theme}
                selected={t.id === teamId}
                onPress={() => setTeamId(t.id)}
              />
            ))}
          </View>
          {eligible.map((m) => (
            <Row
              key={m.id}
              theme={theme}
              title={`${m.name}${m.id === scoutId ? " · selected" : ""}`}
              onPress={() => setScoutId(m.id)}
            />
          ))}
          <Button
            title="Assign prescout team"
            theme={theme}
            disabled={busy || !teamId || !scoutId}
            onPress={() =>
              void run(async () => {
                if (viewer.demo) {
                  if (
                    (bundle.prescoutAssignments ?? []).some(
                      (a) => a.team_id === teamId && a.scout_user_id === scoutId,
                    )
                  )
                    return;
                  await updatePractice({
                    ...bundle,
                    prescoutAssignments: [
                      ...(bundle.prescoutAssignments ?? []),
                      { event_id: bundle.event.id, team_id: teamId, scout_user_id: scoutId },
                    ],
                  });
                } else await setPrescoutNative(viewer, bundle, teamId, scoutId);
              }, "Prescout assignment saved.")
            }
          />
          {(bundle.prescoutAssignments ?? []).map((a) => (
            <Row
              key={`${a.team_id}:${a.scout_user_id}`}
              theme={theme}
              title={bundle.teams.find((t) => t.id === a.team_id)?.displayNumber ?? "Team"}
              subtitle={state.members.find((m) => m.id === a.scout_user_id)?.name ?? "Scout"}
              tail={
                <Button
                  secondary
                  title="Remove"
                  theme={theme}
                  disabled={busy}
                  onPress={() =>
                    confirm(
                      "Remove prescout assignment?",
                      "Submitted prescout reports remain protected.",
                      async () => {
                        if (viewer.demo) {
                          if (
                            bundle.entries.some(
                              (e) =>
                                e.team_id === a.team_id &&
                                e.scout_user_id === a.scout_user_id &&
                                e.entry_type === "pre_scout" &&
                                e.status === "submitted",
                            )
                          )
                            throw Error("Submitted prescout assignments stay assigned.");
                          await updatePractice({
                            ...bundle,
                            prescoutAssignments: (bundle.prescoutAssignments ?? []).filter((v) => v !== a),
                          });
                        } else await setPrescoutNative(viewer, bundle, a.team_id, a.scout_user_id, true);
                      },
                      "Prescout assignment removed.",
                    )
                  }
                />
              }
            />
          ))}
        </Section>
      )}
      {task === "Users" && (
        <Section title="Members and roles" theme={theme}>
          {state.members.map((m) => (
            <Row
              key={m.id}
              theme={theme}
              title={`${m.name}${m.id === memberId ? " · selected" : ""}`}
              subtitle={`${m.email ?? "Email requires the server endpoint"} · ${m.role}`}
              onPress={() => {
                setMemberId(m.id);
                setRole(m.role);
              }}
            />
          ))}
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
            {roles.map((r) => (
              <Choice key={r} theme={theme} label={r} selected={role === r} onPress={() => setRole(r)} />
            ))}
          </View>
          <Button
            title="Change selected member’s role"
            theme={theme}
            disabled={busy || !memberId || !roles.includes(role)}
            onPress={() =>
              confirm(
                "Change this role?",
                `Set ${state.members.find((m) => m.id === memberId)?.name} to ${role}. The final admin cannot be demoted.`,
                async () => {
                  assertAssignableRole(viewer.role, role);
                  if (viewer.demo) {
                    if (
                      state.members.find((m) => m.id === memberId)?.role === "admin" &&
                      role !== "admin" &&
                      state.members.filter((m) => m.role === "admin").length === 1
                    )
                      throw Error("The final admin cannot be demoted.");
                    await persist({
                      ...state,
                      members: state.members.map((m) => (m.id === memberId ? { ...m, role } : m)),
                    });
                  } else await setNativeRole(viewer, { userId: memberId, role });
                },
                "Role updated.",
              )
            }
          />
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
            {roles.map((r) => (
              <Choice
                key={r}
                theme={theme}
                label={r}
                selected={inviteRole === r}
                onPress={() => setInviteRole(r)}
              />
            ))}
          </View>
          <Input
            label="Invitation email"
            theme={theme}
            keyboardType="email-address"
            autoCapitalize="none"
            value={email}
            onChangeText={setEmail}
          />
          <Label theme={theme} muted>
            Invite role: {inviteRole}. The address must already be authorized. An invitation sends an email.
          </Label>
          <Button
            title={viewer.demo ? "Simulate invitation locally" : "Send invitation"}
            theme={theme}
            disabled={busy}
            onPress={() =>
              confirm(
                "Send invitation?",
                `Invite ${email} as ${inviteRole}.`,
                async () => {
                  const input = inviteInput.parse({ email, role: inviteRole });
                  assertAssignableRole(viewer.role, input.role);
                  if (viewer.demo)
                    await persist({
                      ...state,
                      members: [
                        ...state.members,
                        {
                          id: Crypto.randomUUID(),
                          name: "Invited practice member",
                          email: input.email,
                          role: input.role,
                        },
                      ],
                    });
                  else {
                    const result = await serverSetupAction<{
                      invitationSent: boolean;
                      roleAssigned: boolean;
                      warning?: string;
                    }>(viewer, "/api/mobile/admin/members", input);
                    if (!result.invitationSent || !result.roleAssigned)
                      throw Error(result.warning ?? "Invitation or role assignment was not completed.");
                  }
                },
                viewer.demo ? "Practice invitation recorded. No email was sent." : "Invitation sent.",
              )
            }
          />
        </Section>
      )}
      {task === "Email access" && (
        <Section title="Authorized emails" theme={theme}>
          {!state.canManageEmailAccess ? (
            <Label theme={theme}>Only email-access managers can change this list.</Label>
          ) : (
            <>
              <Input
                label="Authorize email address"
                theme={theme}
                keyboardType="email-address"
                autoCapitalize="none"
                value={email}
                onChangeText={setEmail}
              />
              <Button
                title="Authorize email"
                theme={theme}
                disabled={busy}
                onPress={() =>
                  void run(async () => {
                    const input = inviteInput.parse({ email, role: "scout" });
                    if (viewer.demo)
                      await persist({ ...state, emails: [...new Set([...state.emails, input.email])] });
                    else
                      await serverSetupAction(viewer, "/api/mobile/admin/email-access", {
                        email: input.email,
                      });
                  }, "Email has access. No invitation sent.")
                }
              />
              {state.emails.map((e) => (
                <Row key={e} title={e} theme={theme} />
              ))}
            </>
          )}
        </Section>
      )}
      {task === "TBA import" && (
        <Section title="Import official event data" theme={theme}>
          <Label theme={theme} muted>
            The server keeps the TBA key private. Import downloads teams and the match schedule; it does not
            activate the event.
          </Label>
          <Input
            label="TBA event key"
            theme={theme}
            value={tbaKey}
            autoCapitalize="none"
            placeholder="2026cc"
            onChangeText={setTbaKey}
          />
          <Button
            title="Import event from TBA"
            theme={theme}
            disabled={busy || viewer.demo}
            onPress={() =>
              confirm(
                "Import this TBA event?",
                tbaKey,
                async () => {
                  if (!/^\d{4}[a-z0-9]+$/i.test(tbaKey.trim()))
                    throw Error("Enter a TBA event key, for example 2026cc.");
                  await serverSetupAction(viewer, "/api/mobile/admin/tba-import", {
                    eventKey: tbaKey.trim(),
                  });
                },
                "Official event imported. Choose it in Settings.",
              )
            }
          />
          {viewer.demo && (
            <Label theme={theme}>Official TBA imports are not simulated in local practice.</Label>
          )}
        </Section>
      )}
      {task === "Teams" && selectedTeam && bundle.event.is_manual && (
        <Section title="Remove manual event team" theme={theme}>
          <Label theme={theme} muted>
            Teams with matches, scouting reports or photos are protected. This removes event membership, not
            the organization’s team identity.
          </Label>
          <Button
            secondary
            title={`Remove ${selectedTeam.displayNumber} from this event`}
            theme={theme}
            disabled={busy}
            onPress={() =>
              confirm(
                "Remove this event team?",
                selectedTeam.name,
                async () => {
                  protectLocalTeam();
                  if (viewer.demo) {
                    if (
                      bundle.matches.some((m) => [...m.red_teams, ...m.blue_teams].includes(teamId)) ||
                      bundle.entries.some((e) => e.team_id === teamId) ||
                      bundle.photos.some((p) => p.team_id === teamId)
                    )
                      throw Error("This team has matches or scouting data and cannot be removed.");
                    await updatePractice({ ...bundle, teams: bundle.teams.filter((t) => t.id !== teamId) });
                  } else await removeEventTeam(viewer, bundle, teamId);
                  setTeamId("");
                },
                "Team removed from this event.",
              )
            }
          />
        </Section>
      )}
      {task === "Matches" && selectedMatch && (
        <Section title="Edit manual match" theme={theme}>
          <Button
            secondary
            title="Load selected match into editor"
            theme={theme}
            onPress={() => {
              setEditNumber(String(selectedMatch.match_number));
              setEditType(selectedMatch.match_type as typeof editType);
              setEditRed(
                selectedMatch.red_teams
                  .map((id) => bundle.teams.find((t) => t.id === id)?.displayNumber ?? "")
                  .join(", "),
              );
              setEditBlue(
                selectedMatch.blue_teams
                  .map((id) => bundle.teams.find((t) => t.id === id)?.displayNumber ?? "")
                  .join(", "),
              );
              setScheduledAt(selectedMatch.scheduled_at ?? "");
            }}
          />
          <Input
            label="Match number to save"
            theme={theme}
            value={editNumber}
            keyboardType="number-pad"
            onChangeText={setEditNumber}
          />
          <View style={{ flexDirection: "row", gap: 8 }}>
            {(["qualification", "playoff", "practice"] as const).map((v) => (
              <Choice
                key={v}
                label={v}
                theme={theme}
                selected={editType === v}
                onPress={() => setEditType(v)}
              />
            ))}
          </View>
          <Input label="Red alliance team numbers" theme={theme} value={editRed} onChangeText={setEditRed} />
          <Input
            label="Blue alliance team numbers"
            theme={theme}
            value={editBlue}
            onChangeText={setEditBlue}
          />
          <Input
            label="Scheduled timestamp (ISO, optional)"
            placeholder="2026-10-13T14:30:00-04:00"
            theme={theme}
            value={scheduledAt}
            onChangeText={setScheduledAt}
          />
          <Button
            title="Save match changes"
            theme={theme}
            disabled={busy || !editNumber}
            onPress={() =>
              confirm(
                "Save match changes?",
                "Changing alliances clears pending assignments. Submitted reports protect their teams.",
                async () => {
                  const schedule = manualScheduleInput.parse({
                      number: editNumber,
                      type: editType,
                      scheduledAt: scheduledAt || null,
                    }),
                    numbers = manualLineupNumbers(editRed, editBlue, bundle);
                  const changed =
                    JSON.stringify(
                      selectedMatch.red_teams
                        .map((id) => bundle.teams.find((t) => t.id === id)?.number)
                        .sort(),
                    ) !== JSON.stringify([...numbers.red].sort()) ||
                    JSON.stringify(
                      selectedMatch.blue_teams
                        .map((id) => bundle.teams.find((t) => t.id === id)?.number)
                        .sort(),
                    ) !== JSON.stringify([...numbers.blue].sort());
                  if (changed && records.some((r) => r.entry.match_id === matchId))
                    throw Error("Local reports protect this match’s teams.");
                  if (viewer.demo) {
                    if (
                      changed &&
                      (bundle.entries.some((e) => e.match_id === matchId && e.status === "submitted") ||
                        bundle.assignments.some((a) => a.match_id === matchId && a.status === "complete"))
                    )
                      throw Error("Submitted reports protect this match’s teams.");
                    const teams = [...bundle.teams];
                    for (const n of [...numbers.red, ...numbers.blue])
                      if (!teams.some((t) => t.number === n))
                        teams.push({
                          id: Crypto.randomUUID(),
                          number: n,
                          displayNumber: String(n),
                          name: `Team ${n}`,
                        });
                    await updatePractice({
                      ...bundle,
                      teams,
                      matches: bundle.matches.map((m) =>
                        m.id === matchId
                          ? {
                              ...m,
                              match_number: schedule.number,
                              match_type: schedule.type,
                              red_teams: numbers.red.map((n) => teams.find((t) => t.number === n)!.id),
                              blue_teams: numbers.blue.map((n) => teams.find((t) => t.number === n)!.id),
                              scheduled_at: schedule.scheduledAt ?? null,
                            }
                          : m,
                      ),
                      assignments: changed
                        ? bundle.assignments.filter((a) => a.match_id !== matchId)
                        : bundle.assignments,
                    });
                  } else
                    await editManualMatchByNumbers(viewer, bundle, matchId, {
                      number: editNumber,
                      type: editType,
                      red: editRed,
                      blue: editBlue,
                      scheduledAt: scheduledAt || null,
                    });
                },
                "Manual match updated.",
              )
            }
          />
          <Button
            secondary
            title="Delete selected manual match"
            theme={theme}
            disabled={busy}
            onPress={() =>
              confirm(
                "Delete this manual match?",
                "Submitted reports and reports retained on this device protect their match.",
                async () => {
                  if (records.some((r) => r.entry.match_id === matchId))
                    throw Error("This device retains reports for this match.");
                  if (viewer.demo) {
                    if (bundle.entries.some((e) => e.match_id === matchId && e.status === "submitted"))
                      throw Error("This match has submitted reports.");
                    await updatePractice({
                      ...bundle,
                      matches: bundle.matches.filter((m) => m.id !== matchId),
                      assignments: bundle.assignments.filter((a) => a.match_id !== matchId),
                    });
                  } else await deleteNativeMatch(viewer, bundle, matchId);
                  setMatchId("");
                },
                "Manual match deleted.",
              )
            }
          />
        </Section>
      )}
      {task === "Events" && !viewer.demo && (
        <Section title="Delete unused event" theme={theme}>
          <Label theme={theme} muted>
            Scouting submissions, local reports and photos protect an event from deletion. Deleting the
            selected event returns this device to event setup.
          </Label>
          {events.map((e) => (
            <Row
              key={e.id}
              theme={theme}
              title={e.name}
              tail={
                <Button
                  secondary
                  title="Delete"
                  theme={theme}
                  disabled={busy}
                  onPress={() =>
                    confirm(
                      `Delete ${e.name}?`,
                      "This is permanent; scouting data is checked before deletion.",
                      async () => {
                        if (
                          records.some((r) => r.entry.event_id === e.id) ||
                          photos.some((p) => p.event_id === e.id)
                        )
                          throw Error("This device retains scouting data for this event.");
                        await deleteNativeEvent(viewer, e.id);
                      },
                      "Unused event deleted.",
                    )
                  }
                />
              }
            />
          ))}
        </Section>
      )}
      {task === "Rosters" && roster && (
        <Section title="Manage selected roster" theme={theme}>
          <Input
            label="Rename selected roster"
            theme={theme}
            value={rosterName}
            onChangeText={setRosterName}
            placeholder={roster.name}
          />
          <Button
            secondary
            title="Rename roster"
            theme={theme}
            disabled={busy || !rosterName.trim()}
            onPress={() =>
              void run(async () => {
                const name = rosterInput.parse(rosterName);
                if (viewer.demo)
                  await persist({
                    ...state,
                    rosters: state.rosters.map((r) => (r.id === roster.id ? { ...r, name } : r)),
                  });
                else await saveRoster(viewer, name, roster.id);
                setRosterName("");
              }, "Roster renamed.")
            }
          />
          <Button
            secondary
            title="Delete roster"
            theme={theme}
            disabled={busy}
            onPress={() =>
              confirm(
                `Delete ${roster.name}?`,
                "This removes the roster and its membership list. Existing scouting assignments are not deleted.",
                async () => {
                  if (viewer.demo)
                    await persist({ ...state, rosters: state.rosters.filter((r) => r.id !== roster.id) });
                  else await deleteRoster(viewer, roster.id);
                  setRosterId("");
                  setPreview(false);
                },
                "Roster deleted; existing assignments kept.",
              )
            }
          />
        </Section>
      )}
    </>
  );
}
