import React, { useMemo, useState } from "react";
import { View } from "react-native";
import { Text } from "../components/AppText";
import { Choice, Segments, List } from "../components/ui";
import { Notice, Screen, useFeatureApp } from "./common";
import { eventEntries, pendingSubmittedCount } from "../core/report-overlay";
import {
  ALL_ROUNDS,
  leaderboardRows,
  record as asRecord,
  scoutDisplayName,
  type LeaderboardEntry,
  type LeaderboardSection,
  type MatchRound,
} from "./stats";

const SECTIONS: { id: LeaderboardSection; label: string }[] = [
  { id: "all", label: "All" },
  { id: "match", label: "Match" },
  { id: "pit", label: "Pit" },
  { id: "pre_scout", label: "Pre-scout" },
];
const ROUNDS: { id: MatchRound; label: string }[] = [
  { id: "practice", label: "Practice" },
  { id: "qualification", label: "Qualification" },
  { id: "playoff", label: "Playoffs" },
];

/** "Offline · data from <time>": the counts below come from the last download, not the live server. */
function offlineLabel(downloadedAt: string | undefined) {
  const at = downloadedAt ? new Date(downloadedAt) : null;
  return at && Number.isFinite(at.getTime())
    ? `Offline · data from ${at.toLocaleString(undefined, { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" })}`
    : "Offline · showing downloaded data";
}

/** Scout contribution counts for the active event, computed exactly as the website's /leaderboard. */
export function LeaderboardScreen() {
  const { theme, bundle, records, viewer, online } = useFeatureApp();
  const [section, setSection] = useState<LeaderboardSection>("all");
  const [rounds, setRounds] = useState<MatchRound[]>(ALL_ROUNDS);
  const [includePending, setIncludePending] = useState(false);

  const entries = useMemo<LeaderboardEntry[]>(() => {
    if (!bundle) return [];
    const types = new Map(bundle.matches.map((match) => [match.id, match.match_type]));
    const reports = includePending || viewer?.demo ? eventEntries(bundle, records) : bundle.entries;
    return reports
      .filter((entry) => entry.status === "submitted")
      .map((entry) => {
        const manual = asRecord(entry.payload.manual_match);
        return {
          id: entry.id,
          type: entry.entry_type,
          scoutUserId: entry.scout_user_id,
          scoutName: scoutDisplayName(bundle.profiles, entry.scout_user_id, viewer),
          teamId: entry.team_id,
          matchId: entry.match_id,
          matchType: entry.match_id ? (types.get(entry.match_id) ?? null) : null,
          manualStage: typeof manual.stage === "string" ? manual.stage : null,
          manualMatchKey:
            typeof manual.stage === "string" && "label" in manual
              ? `${manual.stage}|${typeof manual.label === "string" ? manual.label : ""}`
              : null,
        };
      });
  }, [bundle, records, viewer, includePending]);

  const result = useMemo(() => leaderboardRows(entries, section, rounds), [entries, section, rounds]);
  if (!bundle)
    return (
      <Screen theme={theme}>
        <Notice theme={theme} tone="warning">
          Download the active event to see the leaderboard.
        </Notice>
      </Screen>
    );
  const toggle = (round: MatchRound) =>
    setRounds((current) =>
      current.includes(round) ? current.filter((item) => item !== round) : [...current, round],
    );

  return (
    <Screen theme={theme}>
      {!online && !viewer?.demo ? (
        <Notice theme={theme} tone="warning">
          {offlineLabel(bundle.downloadedAt)}
        </Notice>
      ) : null}
      {pendingSubmittedCount(bundle, records) && !viewer?.demo ? (
        <>
          <Notice theme={theme} tone="warning">
            {pendingSubmittedCount(bundle, records)} report(s) are pending on this device.{" "}
            {includePending
              ? "Preview counts include them and are not the confirmed website leaderboard."
              : "Confirmed counts below exclude them until cloud delivery."}
          </Notice>
          <Choice
            theme={theme}
            label="Preview pending local reports"
            selected={includePending}
            onPress={() => setIncludePending((value) => !value)}
          />
        </>
      ) : null}
      <Segments
        theme={theme}
        label="Report type"
        options={SECTIONS.map((item) => [item.id, item.label] as const)}
        value={section}
        onChange={setSection}
      />
      {section === "match" ? (
        <View style={{ gap: 8 }}>
          <Text style={{ color: theme.muted, fontSize: 13, fontWeight: "600" }}>Include rounds</Text>
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
            {ROUNDS.map((round) => (
              <Choice
                key={round.id}
                theme={theme}
                label={round.label}
                selected={rounds.includes(round.id)}
                onPress={() => toggle(round.id)}
              />
            ))}
          </View>
          {result.excludedUnclassified > 0 ? (
            <Text style={{ color: theme.muted, fontSize: 13 }}>
              {result.excludedUnclassified} report{result.excludedUnclassified === 1 ? "" : "s"} without a
              round label excluded
            </Text>
          ) : null}
        </View>
      ) : null}
      {result.rows.length ? (
        <List theme={theme}>
          {result.rows.map((row, index) => (
            <View
              key={row.id}
              accessible
              accessibilityLabel={`Rank ${index + 1}, ${row.name}, ${row.reports} report${row.reports === 1 ? "" : "s"}${section === "match" ? `, ${row.teams} teams, ${row.matches} matches` : ""}`}
              style={{
                flexDirection: "row",
                alignItems: "center",
                gap: 12,
                minHeight: 56,
                paddingVertical: 10,
                paddingHorizontal: 16,
              }}
            >
              <Text
                style={{
                  color: index < 3 ? theme.text : theme.muted,
                  fontSize: 22,
                  fontWeight: "700",
                  minWidth: 30,
                }}
              >
                {index + 1}
              </Text>
              <View style={{ flex: 1, gap: 2 }}>
                <Text style={{ color: theme.text, fontSize: 16, fontWeight: "600" }}>{row.name}</Text>
                <View style={{ height: 5, borderRadius: 3, marginTop: 3, backgroundColor: theme.panel }}>
                  <View
                    style={{
                      height: 5,
                      borderRadius: 3,
                      width: `${Math.round((row.reports / result.rows[0].reports) * 100)}%`,
                      backgroundColor: theme.accent,
                    }}
                  />
                </View>
                {section === "match" ? (
                  <Text style={{ color: theme.muted, fontSize: 13 }}>
                    {row.teams} teams · {row.matches} matches
                  </Text>
                ) : null}
              </View>
              <View style={{ alignItems: "flex-end" }}>
                <Text style={{ color: theme.text, fontSize: 20, fontWeight: "700" }}>{row.reports}</Text>
                <Text style={{ color: theme.muted, fontSize: 12 }}>
                  {row.reports === 1 ? "report" : "reports"}
                </Text>
              </View>
            </View>
          ))}
        </List>
      ) : (
        <Notice theme={theme}>No reports yet.</Notice>
      )}
    </Screen>
  );
}

export default LeaderboardScreen;
