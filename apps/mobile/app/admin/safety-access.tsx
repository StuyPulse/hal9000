import React, { useEffect, useMemo, useRef, useState } from "react";
import { Alert } from "react-native";
import { Text } from "../../src/components/AppText";
import { Stack } from "expo-router";
import { useApp } from "../../src/core/context";
import { apiRequest } from "../../src/core/mobile-api";
import { friendlyError } from "../../src/core/friendly-error";
import { Screen } from "../../src/components/Screen";
import { Button, Card, Dropdown, Input, Label, Section } from "../../src/components/ui";
type Member = { id: string; name: string; role: string };
type Suspension = {
  user_id: string;
  previous_role: string;
  reason: string;
  profiles: { display_name: string } | null;
};
export default function SafetyAccess() {
  const { viewer, theme, online } = useApp();
  const identity = useMemo(() => ({}), [viewer?.userId, viewer?.organizationId, viewer?.role]),
    current = useRef(identity),
    mounted = useRef(true),
    lock = useRef<object | null>(null);
  current.current = identity;
  const valid = () => mounted.current && current.current === identity;
  const [members, setMembers] = useState<Member[]>([]),
    [suspended, setSuspended] = useState<Suspension[]>([]),
    [target, setTarget] = useState<Member | null>(null),
    [reason, setReason] = useState(""),
    [busy, setBusy] = useState(false),
    [message, setMessage] = useState("");
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);
  useEffect(() => {
    setMembers([]);
    setSuspended([]);
    setTarget(null);
    setReason("");
    setMessage("");
    setBusy(false);
    lock.current = null;
  }, [identity]);
  const manager = !!viewer && ["admin", "developer"].includes(viewer.role),
    binding = { expectedUserId: viewer?.userId, expectedOrganizationId: viewer?.organizationId };
  const run = async (fn: () => Promise<void>) => {
    if (!manager || !online || viewer?.demo || lock.current === identity) return;
    lock.current = identity;
    setBusy(true);
    setMessage("");
    try {
      await fn();
    } catch (e) {
      if (valid()) setMessage(friendlyError(e));
    } finally {
      if (valid()) {
        lock.current = null;
        setBusy(false);
      }
    }
  };
  const load = async () => {
    const [active, blocked] = await Promise.all([
      apiRequest<{ members: Member[] }>("/api/mobile/admin/members", "GET", undefined, binding),
      apiRequest<{ suspensions: Suspension[] }>("/api/mobile/admin/suspensions", "GET", undefined, binding),
    ]);
    if (valid()) {
      const activeIds = new Set(active.members.map((member) => member.id));
      setMembers(active.members);
      setSuspended(blocked.suspensions.filter((member) => !activeIds.has(member.user_id)));
    }
  };
  // Lists load by themselves; the button below is for trying again or refreshing.
  useEffect(() => {
    void run(load);
  }, [identity, online]);
  const change = (userId: string, name: string, restore: boolean) =>
    Alert.alert(
      restore ? "Restore team access?" : "Suspend team access?",
      restore
        ? `${name} will regain their previously recorded team role. This grants access to team data again.`
        : `${name} will lose membership in this team. Reports are retained, not deleted. Offline copies cannot be remotely erased, and other teams are unaffected.`,
      [
        { text: "Cancel", style: "cancel" },
        {
          text: restore ? "Restore access" : "Suspend access",
          style: restore ? "default" : "destructive",
          onPress: () => {
            if (!valid()) return;
            void run(async () => {
              await apiRequest(
                "/api/mobile/admin/suspensions",
                "POST",
                { userId, restore, reason: restore ? "Administrator restored prior team access." : reason },
                binding,
              );
              if (valid()) {
                setTarget(null);
                setReason("");
                await load();
              }
            });
          },
        },
      ],
    );
  return (
    <Screen>
      <Stack.Screen options={{ title: "Team access safeguards" }} />
      {!manager ? (
        <Label theme={theme}>Admin or developer access is required.</Label>
      ) : (
        <>
          <Label theme={theme}>
            A suspended member can't open this team's data. Their account and reports stay, and you can undo
            it.
          </Label>
          {viewer?.demo ? (
            <Label theme={theme}>
              Access changes are unavailable in local practice. No live account is affected.
            </Label>
          ) : null}
          {!!message ? <Label theme={theme}>{message}</Label> : null}
          <Button
            title={busy ? "Loading…" : "Refresh"}
            secondary
            theme={theme}
            disabled={busy || !online || viewer?.demo}
            onPress={() => void run(load)}
          />
          {members.length ? (
            <>
              {target ? (
                <Card theme={theme}>
                  <Text style={{ color: theme.text, fontSize: 18, fontWeight: "700" }}>
                    Suspend {target.name}?
                  </Text>
                  <Input
                    label="Reason"
                    theme={theme}
                    value={reason}
                    maxLength={500}
                    onChangeText={setReason}
                    editable={!busy}
                  />
                  <Button
                    title="Suspend this member"
                    theme={theme}
                    disabled={busy || !online || !reason.trim()}
                    onPress={() => change(target.id, target.name, false)}
                  />
                  <Button title="Cancel" secondary theme={theme} onPress={() => setTarget(null)} />
                </Card>
              ) : (
                <Dropdown
                  theme={theme}
                  label="Member"
                  options={[
                    ["", "Choose a member to suspend"],
                    ...members
                      .filter((member) => member.id !== viewer?.userId)
                      .sort((a, b) => a.name.localeCompare(b.name))
                      .map(
                        (member) =>
                          [member.id, `${member.name}, ${member.role.replaceAll("_", " ")}`] as const,
                      ),
                  ]}
                  value=""
                  onChange={(id) => {
                    if (busy) return;
                    setTarget(members.find((member) => member.id === id) ?? null);
                    setReason("");
                  }}
                />
              )}
              <Section title="Suspended members" theme={theme}>
                {suspended.length ? null : (
                  <Label theme={theme} muted>
                    Nobody is suspended.
                  </Label>
                )}
                {suspended.map((member) => (
                  <Section
                    key={member.user_id}
                    title={member.profiles?.display_name ?? "Member"}
                    theme={theme}
                  >
                    <Label theme={theme}>
                      {member.reason} (was {member.previous_role.replaceAll("_", " ")})
                    </Label>
                    <Button
                      title="Restore access"
                      secondary
                      theme={theme}
                      disabled={busy || !online}
                      onPress={() =>
                        change(member.user_id, member.profiles?.display_name ?? "This member", true)
                      }
                    />
                  </Section>
                ))}
              </Section>
            </>
          ) : null}
        </>
      )}
    </Screen>
  );
}
