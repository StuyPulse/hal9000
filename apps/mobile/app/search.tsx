import React, { useDeferredValue, useMemo, useState } from "react";
import { View } from "react-native";
import { Text, TextInput } from "../src/components/AppText";
import { useRouter } from "expo-router";
import { useApp } from "../src/core/context";
import { Screen } from "../src/components/Screen";
import { Button, Choice, Label, List, ListRow, Section, TeamTag } from "../src/components/ui";
import { compareMatches, matchLabel } from "../src/features/stats";

export default function Search() {
  const { viewer, bundle, records, theme } = useApp(),
    router = useRouter();
  const [query, setQuery] = useState(""),
    [filter, setFilter] = useState<"All" | "Teams" | "Matches" | "Reports">("All"),
    [limit, setLimit] = useState(30);
  const value = useDeferredValue(query.trim().toLocaleLowerCase());
  const results = useMemo(() => {
    if (!bundle || value.length < 1) return { teams: [], matches: [], reports: [] };
    const includes = (input: unknown) =>
      String(input ?? "")
        .toLocaleLowerCase()
        .includes(value);
    const teams = bundle.teams.filter((team) => [team.number, team.displayNumber, team.name].some(includes)),
      teamIds = new Set(teams.map((t) => t.id));
    const matches = bundle.matches
        .filter(
          (match) =>
            [matchLabel(match), match.match_number, match.match_type, match.status, match.tba_match_key].some(
              includes,
            ) || [...match.red_teams, ...match.blue_teams].some((id) => teamIds.has(id)),
        )
        .sort(compareMatches),
      matchIds = new Set(matches.map((m) => m.id));
    const entries = new Map(
      bundle.entries.map((entry) => [entry.id, { entry, localStatus: null as string | null }]),
    );
    for (const local of records)
      if (local.entry.event_id === bundle.event.id)
        entries.set(local.entry.id, { entry: local.entry, localStatus: local.status });
    const reports = [...entries.values()]
      .filter(
        ({ entry }) =>
          teamIds.has(entry.team_id) ||
          (!!entry.match_id && matchIds.has(entry.match_id)) ||
          [
            entry.entry_type,
            entry.status,
            bundle.profiles?.[entry.scout_user_id],
            entry.scout_user_id,
            ...Object.values(entry.payload).filter((v) => typeof v === "string"),
          ].some(includes),
      )
      .sort((a, b) =>
        String(b.entry.submitted_at ?? b.entry.updated_at ?? "").localeCompare(
          String(a.entry.submitted_at ?? a.entry.updated_at ?? ""),
        ),
      );
    return { teams, matches, reports };
  }, [bundle, records, value]);
  if (!viewer)
    return (
      <Screen>
        <Label theme={theme}>Sign in to search your downloaded event.</Label>
      </Screen>
    );
  if (!bundle)
    return (
      <Screen>
        <Label theme={theme}>Download an event in Settings before searching offline.</Label>
        <Button title="Open Settings" theme={theme} onPress={() => router.push("/settings")} />
      </Screen>
    );
  const teamLabel = (id: string) => bundle.teams.find((t) => t.id === id)?.displayNumber ?? "?";
  const reportTitle = (entry: { entry_type: string; match_id?: string | null }) => {
    const match = entry.match_id ? bundle.matches.find((m) => m.id === entry.match_id) : undefined;
    return entry.entry_type === "pit"
      ? "Pit"
      : entry.entry_type === "pre_scout"
        ? "Pre-scout"
        : match
          ? matchLabel(match)
          : "Match";
  };
  const visible = filter === "All" ? ["Teams", "Matches", "Reports"] : [filter],
    count =
      filter === "Teams"
        ? results.teams.length
        : filter === "Matches"
          ? results.matches.length
          : filter === "Reports"
            ? results.reports.length
            : results.teams.length + results.matches.length + results.reports.length;
  return (
    <Screen>
      <TextInput
        accessibilityLabel="Search"
        autoFocus
        autoCorrect={false}
        autoCapitalize="none"
        placeholder="Search teams, matches, reports"
        placeholderTextColor={theme.muted}
        value={query}
        onChangeText={(text) => {
          setQuery(text);
          setLimit(30);
        }}
        returnKeyType="search"
        style={{
          minHeight: 52,
          borderWidth: 1,
          borderRadius: 12,
          paddingHorizontal: 14,
          fontSize: 17,
          color: theme.text,
          backgroundColor: theme.surface,
          borderColor: theme.line,
        }}
      />
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
        {(["All", "Teams", "Matches", "Reports"] as const).map((item) => (
          <Choice
            key={item}
            label={item}
            theme={theme}
            selected={filter === item}
            onPress={() => {
              setFilter(item);
              setLimit(30);
            }}
          />
        ))}
      </View>
      {!value ? null : !count ? (
        <Label theme={theme}>No results.</Label>
      ) : (
        <>
          {visible.includes("Teams") && (
            <Section
              title={`${results.teams.length} team${results.teams.length === 1 ? "" : "s"}`}
              theme={theme}
            >
              <List theme={theme}>
                {results.teams.slice(0, limit).map((team) => (
                  <ListRow
                    key={team.id}
                    theme={theme}
                    title={team.name}
                    detail={
                      team.displayNumber !== String(team.number) ? `Official number ${team.number}` : null
                    }
                    accessibilityLabel={`Team ${team.displayNumber}, ${team.name}`}
                    lead={<TeamTag label={team.displayNumber} theme={theme} style={{ width: 80 }} />}
                    onPress={() => router.push(`/teams/${team.id}` as never)}
                  />
                ))}
              </List>
            </Section>
          )}
          {visible.includes("Matches") && (
            <Section
              title={`${results.matches.length} match${results.matches.length === 1 ? "" : "es"}`}
              theme={theme}
            >
              <List theme={theme}>
                {results.matches.slice(0, limit).map((match) => (
                  <ListRow
                    key={match.id}
                    theme={theme}
                    title={matchLabel(match)}
                    detail={[match.red_teams, match.blue_teams]
                      .map((ids) =>
                        ids
                          .map((id) => bundle.teams.find((t) => t.id === id)?.displayNumber ?? "?")
                          .join(", "),
                      )
                      .join(" vs ")}
                    onPress={() =>
                      router.push({ pathname: "/(tabs)/schedule", params: { match: match.id } } as never)
                    }
                  />
                ))}
              </List>
            </Section>
          )}
          {visible.includes("Reports") && (
            <Section
              title={`${results.reports.length} report${results.reports.length === 1 ? "" : "s"}`}
              theme={theme}
            >
              <List theme={theme}>
                {results.reports.slice(0, limit).map(({ entry, localStatus }) => (
                  <ListRow
                    key={entry.id}
                    theme={theme}
                    title={reportTitle(entry)}
                    accessibilityLabel={`Team ${teamLabel(entry.team_id)}, ${reportTitle(entry)}`}
                    lead={<TeamTag label={teamLabel(entry.team_id)} theme={theme} style={{ width: 80 }} />}
                    detail={`${bundle.profiles?.[entry.scout_user_id] ?? (entry.scout_user_id === viewer.userId ? viewer.displayName : "Scout")} · ${entry.status === "draft" ? "Draft" : !localStatus || localStatus === "synced" ? "Uploaded" : localStatus === "failed" ? "Not sent" : "Waiting to send"}`}
                    onPress={() => router.push(`/submission/${entry.id}` as never)}
                  />
                ))}
              </List>
            </Section>
          )}
          {Math.max(results.teams.length, results.matches.length, results.reports.length) > limit && (
            <Button
              title="Show more results"
              secondary
              theme={theme}
              onPress={() => setLimit((v) => v + 30)}
            />
          )}
        </>
      )}
    </Screen>
  );
}
