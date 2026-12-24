import React, { useDeferredValue, useMemo, useState } from "react";
import { Text } from "../../src/components/AppText";
import { useRouter } from "expo-router";
import { useApp } from "../../src/core/context";
import { Screen } from "../../src/components/Screen";
import { Input, Label, List, ListRow, Section, TeamTag } from "../../src/components/ui";
import { eventEntries } from "../../src/core/report-overlay";

// Website parity: /events/[eventId]/teams is a number-sorted, searchable directory of the event's teams.
export default function TeamDirectory() {
  const { bundle, records, theme } = useApp(),
    router = useRouter();
  const [query, setQuery] = useState(""),
    needle = useDeferredValue(query.trim().toLowerCase());
  const reports = useMemo(() => {
    const counts = new Map<string, number>();
    if (!bundle) return counts;
    for (const entry of eventEntries(bundle, records))
      if (entry.status === "submitted") counts.set(entry.team_id, (counts.get(entry.team_id) ?? 0) + 1);
    return counts;
  }, [bundle, records]);
  if (!bundle)
    return (
      <Screen>
        <Label theme={theme}>Download an event first.</Label>
      </Screen>
    );
  const teams = [...bundle.teams]
    .filter((t) => !needle || `${t.displayNumber} ${t.number} ${t.name}`.toLowerCase().includes(needle))
    .sort((a, b) => a.number - b.number || a.displayNumber.localeCompare(b.displayNumber));
  return (
    <Screen>
      <Input
        label="Find a team"
        placeholder="Number or name"
        autoCapitalize="none"
        theme={theme}
        value={query}
        onChangeText={setQuery}
        autoCorrect={false}
        keyboardType="default"
      />
      <Section title={`${teams.length} team${teams.length === 1 ? "" : "s"}`} theme={theme}>
        {teams.length === 0 ? (
          <Label theme={theme}>No teams match that search.</Label>
        ) : (
          <List theme={theme}>
            {teams.map((team) => {
              const n = reports.get(team.id) ?? 0;
              return (
                <ListRow
                  key={team.id}
                  theme={theme}
                  title={team.name}
                  detail={n ? `${n} report${n === 1 ? "" : "s"}` : "No reports yet"}
                  accessibilityLabel={`Team ${team.displayNumber}, ${team.name}, ${n} report${n === 1 ? "" : "s"}`}
                  lead={<TeamTag label={team.displayNumber} theme={theme} style={{ width: 80 }} />}
                  onPress={() => router.push(`/teams/${team.id}` as never)}
                />
              );
            })}
          </List>
        )}
      </Section>
    </Screen>
  );
}
