import React, { useEffect, useState } from "react";
import { Alert, Pressable, View } from "react-native";
import { Text } from "../src/components/AppText";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useApp } from "../src/core/context";
import { eventEntries } from "../src/core/report-overlay";
import { Screen } from "../src/components/Screen";
import { Button, Dropdown, Segments, Label, List, ListRow, Status, TeamTag } from "../src/components/ui";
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
  const openEvent = (id: string) => {
    if (busy) return;
    setBusy(true);
    void selectEvent(id)
      .then(() => {
        setTeamId(null);
        setScoutId(null);
        setMatchId(null);
      })
      .catch((err) => Alert.alert("Event not opened", err.message))
      .finally(() => setBusy(false));
  };
  return (
    <Screen>
      <Segments
        theme={theme}
        label="Report type"
        options={[
          ["match", "Match"],
          ["pit", "Pit"],
          ["pre_scout", "Pre-scout"],
        ]}
        value={type}
        onChange={(v) => {
          setType(v);
          if (v !== "match") setMatchId(null);
        }}
      />
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
        {events.length > 1 ? (
          <Dropdown
            theme={theme}
            label="Event"
            options={events.map((e) => [e.id, e.name] as const)}
            value={bundle.event.id}
            onChange={openEvent}
          />
        ) : null}
        <Dropdown
          theme={theme}
          label="Team"
          options={[
            ["", "All teams"],
            ...bundle.teams
              .slice()
              .sort((x, y) => x.number - y.number)
              .map((t) => [t.id, `${t.displayNumber}  ${t.name}`] as const),
          ]}
          value={teamId ?? ""}
          onChange={(id) => setTeamId(id || null)}
          style={{ flexGrow: 1, flexBasis: 140 }}
        />
        <Dropdown
          theme={theme}
          label="Scout"
          options={[
            ["", "All scouts"],
            ["mine", "Just me"],
            ...authors.filter((id) => id !== viewer.userId).map((id) => [id, scoutName(id)] as const),
          ]}
          value={scope === "mine" || scoutId === viewer.userId ? "mine" : (scoutId ?? "")}
          onChange={(id) => {
            setScope(id === "mine" ? "mine" : "all");
            setScoutId(id && id !== "mine" ? id : null);
          }}
          style={{ flexGrow: 1, flexBasis: 140 }}
        />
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
