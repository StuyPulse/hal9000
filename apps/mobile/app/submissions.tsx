import React, { useEffect, useState } from "react";
import { Alert, Pressable, View } from "react-native";
import { Text } from "../src/components/AppText";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useApp } from "../src/core/context";
import { eventEntries } from "../src/core/report-overlay";
import { Screen } from "../src/components/Screen";
import { Button, Choice, Label, List, ListRow, Status, TeamTag } from "../src/components/ui";
import { matchLabel, manualMatchLabel } from "../src/features/stats";
import type { NativeEntry } from "../src/core/types";
/** Rows drawn at first; an event can hold hundreds of reports. */
const PAGE = 50;
export default function Submissions() {
  const { viewer, bundle, records, events, selectEvent, theme } = useApp(),
    router = useRouter();
  const params = useLocalSearchParams<{ match?: string; team?: string; type?: string; scope?: string }>();
  const [type, setType] = useState(params.type ?? "match"),
    [scope, setScope] = useState<"all" | "mine">(params.scope === "mine" ? "mine" : "all"),
    [teamId, setTeamId] = useState<string | null>(params.team ?? null),
    [scoutId, setScoutId] = useState<string | null>(null),
    [matchId, setMatchId] = useState<string | null>(params.match ?? null),
    [busy, setBusy] = useState(false),
    [open, setOpen] = useState<"event" | "team" | "scout" | null>(null),
    [limit, setLimit] = useState(PAGE);
  useEffect(() => {
    setLimit(PAGE);
  }, [type, scope, teamId, scoutId, matchId]);
  useEffect(() => {
    setTeamId(params.team ?? null);
    setMatchId(params.match ?? null);
    setType(params.type ?? "match");
  }, [params.team, params.match, params.type]);
  if (!bundle || !viewer)
    return (
      <Screen>
        <Label theme={theme}>Download an event to review reports.</Label>
      </Screen>
    );
  const authors = [
    ...new Set(eventEntries(bundle, records, { includeWorking: true }).map((e) => e.scout_user_id)),
  ];
  const entries = eventEntries(bundle, records, { includeWorking: true })
    .filter(
      (e) =>
        e.entry_type === type &&
        (scope !== "mine" || e.scout_user_id === viewer.userId) &&
        (!teamId || e.team_id === teamId) &&
        (!scoutId || e.scout_user_id === scoutId) &&
        (!matchId || e.match_id === matchId),
    )
    .sort((a, b) =>
      (
        b.submitted_at ??
        (b as NativeEntry & { created_at?: string }).created_at ??
        b.updated_at ??
        ""
      ).localeCompare(
        a.submitted_at ?? (a as NativeEntry & { created_at?: string }).created_at ?? a.updated_at ?? "",
      ),
    );
  const reportLabel = (entry: NativeEntry) =>
    entry.entry_type === "match"
      ? entry.payload.manual_match
        ? manualMatchLabel(entry.payload.manual_match as Record<string, unknown>)
        : bundle.matches.find((m) => m.id === entry.match_id)
          ? matchLabel(bundle.matches.find((m) => m.id === entry.match_id)!)
          : "Match report"
      : entry.entry_type === "pit"
        ? "Pit report"
        : "Pre-scout report";
  const scoutName = (id: string) =>
    bundle.profiles?.[id] ?? (id === viewer.userId ? viewer.displayName : "Scout");
  const teamNumber = (id: string) => bundle.teams.find((t) => t.id === id)?.displayNumber ?? "Team";
  const matchName = matchId
    ? (() => {
        const m = bundle.matches.find((x) => x.id === matchId);
        return m ? matchLabel(m) : "Match";
      })()
    : null;
  const filterChip = (key: "event" | "team" | "scout", label: string, active: boolean) => (
    <Pressable
      key={key}
      accessibilityRole="button"
      accessibilityState={{ expanded: open === key }}
      accessibilityLabel={label}
      onPress={() => setOpen(open === key ? null : key)}
      style={{
        minHeight: 44,
        paddingHorizontal: 14,
        borderRadius: 22,
        borderWidth: 1,
        borderColor: active ? theme.tint : theme.line,
        backgroundColor: active ? theme.selection : theme.surface,
        justifyContent: "center",
      }}
    >
      <Text style={{ color: active ? theme.tint : theme.text, fontSize: 14, fontWeight: "600" }}>
        {label} ▾
      </Text>
    </Pressable>
  );
  const options = (items: { id: string | null; label: string; selected: boolean; onPress: () => void }[]) => (
    <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
      {items.map((item) => (
        <Choice
          key={String(item.id)}
          label={item.label}
          selected={item.selected}
          theme={theme}
          onPress={() => {
            item.onPress();
            setOpen(null);
          }}
        />
      ))}
    </View>
  );
  return (
    <Screen>
      <View style={{ flexDirection: "row", gap: 8 }}>
        {(["all", "mine"] as const).map((v) => (
          <View key={v} style={{ flex: 1 }}>
            <Choice
              label={v === "all" ? "Everyone" : "Just me"}
              selected={scope === v}
              theme={theme}
              onPress={() => setScope(v)}
            />
          </View>
        ))}
      </View>
      <View style={{ flexDirection: "row", gap: 8 }}>
        {[
          ["match", "Match"],
          ["pit", "Pit"],
          ["pre_scout", "Pre-scout"],
        ].map(([v, label]) => (
          <View key={v} style={{ flex: 1 }}>
            <Choice
              label={label}
              selected={type === v}
              theme={theme}
              onPress={() => {
                setType(v);
                if (v !== "match") setMatchId(null);
              }}
            />
          </View>
        ))}
      </View>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
        {events.length > 1 ? filterChip("event", bundle.event.name, false) : null}
        {filterChip("team", teamId ? teamNumber(teamId) : "All teams", Boolean(teamId))}
        {filterChip("scout", scoutId ? scoutName(scoutId) : "All scouts", Boolean(scoutId))}
        {matchId ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Clear match filter"
            onPress={() => setMatchId(null)}
            style={{
              minHeight: 44,
              paddingHorizontal: 14,
              borderRadius: 22,
              borderWidth: 1,
              borderColor: theme.tint,
              backgroundColor: theme.selection,
              justifyContent: "center",
            }}
          >
            <Text style={{ color: theme.tint, fontSize: 14, fontWeight: "600" }}>{matchName} ✕</Text>
          </Pressable>
        ) : null}
      </View>
      {open === "event"
        ? options(
            events.map((e) => ({
              id: e.id,
              label: e.name,
              selected: e.id === bundle.event.id,
              onPress: () => {
                if (busy || e.id === bundle.event.id) return;
                setBusy(true);
                void selectEvent(e.id)
                  .then(() => {
                    setTeamId(null);
                    setScoutId(null);
                    setMatchId(null);
                  })
                  .catch((err) => Alert.alert("Event not opened", err.message))
                  .finally(() => setBusy(false));
              },
            })),
          )
        : null}
      {open === "team"
        ? options([
            { id: null, label: "All teams", selected: !teamId, onPress: () => setTeamId(null) },
            ...bundle.teams
              .slice()
              .sort((x, y) => x.number - y.number)
              .map((t) => ({
                id: t.id,
                label: t.displayNumber,
                selected: teamId === t.id,
                onPress: () => setTeamId(t.id),
              })),
          ])
        : null}
      {open === "scout"
        ? options([
            { id: null, label: "All scouts", selected: !scoutId, onPress: () => setScoutId(null) },
            ...authors.map((id) => ({
              id,
              label: scoutName(id),
              selected: scoutId === id,
              onPress: () => setScoutId(id),
            })),
          ])
        : null}
      {entries.length === 0 ? (
        <Label theme={theme} muted>
          No reports match.
        </Label>
      ) : (
        <>
          <List theme={theme}>
            {entries.slice(0, limit).map((entry) => {
              const local = records.find((r) => r.entry.id === entry.id),
                date = entry.submitted_at ?? (entry as NativeEntry & { created_at?: string }).created_at,
                state = local?.reviewRequired
                  ? "Unpublished edits"
                  : entry.status === "submitted"
                    ? null
                    : entry.status[0].toUpperCase() + entry.status.slice(1);
              return (
                <ListRow
                  key={entry.id}
                  theme={theme}
                  title={reportLabel(entry)}
                  accessibilityLabel={`Team ${teamNumber(entry.team_id)}, ${reportLabel(entry)}, ${scoutName(entry.scout_user_id)}${state ? `, ${state}` : ""}`}
                  detail={[
                    scoutName(entry.scout_user_id),
                    date
                      ? new Date(date).toLocaleString(
                          [],
                          state
                            ? { month: "short", day: "numeric" }
                            : { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" },
                        )
                      : null,
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                  lead={<TeamTag label={teamNumber(entry.team_id)} theme={theme} style={{ width: 80 }} />}
                  tail={state ? <Status label={state} tone="warn" theme={theme} /> : null}
                  onPress={() => router.push({ pathname: "/submission/[id]", params: { id: entry.id } })}
                />
              );
            })}
          </List>
          {entries.length > limit ? (
            <Button
              title={`Show more (${entries.length - limit} left)`}
              secondary
              theme={theme}
              onPress={() => setLimit((value) => value + PAGE)}
            />
          ) : null}
        </>
      )}
    </Screen>
  );
}
