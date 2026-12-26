import { useLayout } from "../../components/layout";
import { formatTeamStat, hasComparableValue, withExtraColumns } from "@wildcard/shared/src/seasons";
import React, { useMemo, useState } from "react";
import { Image, Pressable, View } from "react-native";
import { Text } from "../../components/AppText";
import { useRouter } from "expo-router";
import type { Palette, Team } from "../../core/types";
import { ComparisonStatsGraph } from "../MetricChart";
import { Button, Input, Dropdown } from "../../components/ui";
import { Screen, useFeatureApp } from "../common";
import { officialMetrics } from "../stats";
import { TEAM_COLORS, onTeamColor } from "./teamColors";
import { type Analysis, useStatsByTeam } from "./analysis";
import { metricGroups, metricValue, bestCompared, isOfficial, UNRANKED } from "./metrics";
import { SourceNotice, goTeam } from "./shared";

const COMPARE_MAX = 4;

/** One grid of team numbers: tap to add or remove, up to four. Each pick takes the color it has in the chart. */
function CompareTeamPicker({
  theme,
  teams,
  selected,
  open,
  onOpen,
  onChange,
}: {
  theme: Palette;
  teams: Team[];
  selected: string[];
  open: boolean;
  onOpen: (open: boolean) => void;
  onChange: (next: string[]) => void;
}) {
  const [query, setQuery] = useState("");
  const { wide } = useLayout();
  const sorted = useMemo(() => [...teams].sort((a, b) => a.number - b.number), [teams]);
  const needle = query.trim().toLowerCase();
  const shown = sorted.filter(
    (team) => !needle || `${team.displayNumber} ${team.name}`.toLowerCase().includes(needle),
  );
  const full = selected.length >= COMPARE_MAX;
  const toggle = (id: string) => {
    onChange(selected.includes(id) ? selected.filter((item) => item !== id) : [...selected, id]);
    setQuery("");
  };
  const chip = (team: Team) => {
    const slot = selected.indexOf(team.id),
      picked = slot >= 0,
      off = !picked && full;
    return (
      <Pressable
        key={team.id}
        accessibilityRole="button"
        accessibilityState={{ selected: picked, disabled: off }}
        accessibilityLabel={`${picked ? "Remove" : "Add"} team ${team.displayNumber}, ${team.name}`}
        disabled={off}
        onPress={() => toggle(team.id)}
        style={({ pressed }) => ({
          minHeight: 44,
          width: needle ? "100%" : undefined,
          flexGrow: 1,
          flexBasis: needle ? "100%" : wide ? "9%" : "18%",
          maxWidth: needle ? "100%" : wide ? "9.4%" : "18.6%",
          paddingHorizontal: 6,
          borderRadius: 12,
          borderCurve: "continuous",
          backgroundColor: picked ? TEAM_COLORS[slot] : theme.surface,
          alignItems: "center",
          justifyContent: "center",
          opacity: off ? 0.4 : pressed ? 0.8 : 1,
        })}
      >
        <Text style={{ color: picked ? onTeamColor(slot) : theme.text, fontSize: 16, fontWeight: "700" }}>
          {team.displayNumber}
          {needle ? (
            <Text
              style={{ fontWeight: "400", color: picked ? onTeamColor(slot) : theme.muted }}
            >{`  ${team.name}`}</Text>
          ) : null}
        </Text>
      </Pressable>
    );
  };
  if (!open) return <Button title="Change teams" secondary theme={theme} onPress={() => onOpen(true)} />;
  return (
    <View style={{ gap: 12 }}>
      <Text style={{ color: theme.muted, fontSize: 15 }}>
        {selected.length === 0
          ? "Pick two to four teams."
          : selected.length === 1
            ? "Pick at least one more."
            : full
              ? "Four teams is the most you can compare."
              : `${selected.length} teams picked. You can add ${COMPARE_MAX - selected.length} more.`}
      </Text>
      <Input
        theme={theme}
        label="Find a team"
        placeholder="Number or name"
        value={query}
        onChangeText={setQuery}
        autoCorrect={false}
        autoCapitalize="none"
      />
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>{shown.map(chip)}</View>
      {!shown.length ? <Text style={{ color: theme.muted }}>No team matches that.</Text> : null}
      {selected.length >= 2 ? (
        <Button title={`Compare ${selected.length} teams`} theme={theme} onPress={() => onOpen(false)} />
      ) : null}
    </View>
  );
}

export function CompareView({ analysis, theme }: { analysis: Analysis; theme: Palette }) {
  const app = useFeatureApp();
  const router = useRouter();
  const stats = useStatsByTeam(analysis, "competitive");
  const [selected, setSelected] = useState<string[]>([]);
  const [picking, setPicking] = useState(true);
  const groups = useMemo(
    () => metricGroups(withExtraColumns(analysis.season.stats.compareGroups, analysis.extraColumns)),
    [analysis.season, analysis.extraColumns],
  );
  const [group, setGroup] = useState(groups[0].id);
  const active = groups.find((item) => item.id === group) ?? groups[0];
  const officialValues = useMemo(
    () =>
      new Map(
        analysis.bundle.teams.map((team) => [
          team.id,
          officialMetrics(analysis.bundle.official, analysis.bundle.matches, team, analysis.season),
        ]),
      ),
    [analysis.bundle],
  );
  const chosen = selected
    .map((id) => analysis.teamsById.get(id))
    .filter((team): team is Team => Boolean(team));
  const photoFor = (teamId: string) => {
    const local = app.photos.find((photo) => photo.team_id === teamId && photo.localUri);
    if (local) return local.localUri;
    const downloaded = analysis.bundle.photos.find(
      (photo) => photo.team_id === teamId && (photo.localUri || photo.signedUrl),
    );
    return downloaded?.localUri ?? downloaded?.signedUrl;
  };
  const anyPhoto = chosen.some((team) => photoFor(team.id));

  return (
    <Screen theme={theme}>
      <CompareTeamPicker
        theme={theme}
        teams={analysis.bundle.teams}
        selected={chosen.map((team) => team.id)}
        open={picking || chosen.length < 2}
        onOpen={setPicking}
        onChange={(next) => {
          // The first pair is ready to read straight away; later changes keep the grid open until Done.
          if (chosen.length === 1 && next.length === 2 && picking) setPicking(false);
          setSelected(next);
        }}
      />
      {chosen.length >= 2 && !picking ? (
        <>
          <SourceNotice theme={theme} analysis={analysis} />
          <Dropdown
            theme={theme}
            label="Numbers shown"
            style={{ alignSelf: "flex-start", minWidth: 170 }}
            options={groups.map((item) => [item.id, item.label] as const)}
            value={group}
            onChange={setGroup}
          />
          <View style={{ backgroundColor: theme.surface, borderRadius: 16, padding: 12, gap: 10 }}>
            <View style={{ flexDirection: "row" }}>
              <View style={{ width: 110 }} />
              {chosen.map((team) => {
                const photo = photoFor(team.id);
                return (
                  <Pressable
                    key={team.id}
                    accessibilityRole="button"
                    accessibilityLabel={`Open team ${team.displayNumber}`}
                    onPress={() => goTeam(router, team.id)}
                    style={{ flex: 1, minWidth: 0, alignItems: "center", gap: 6, paddingHorizontal: 2 }}
                  >
                    {photo ? (
                      <Image
                        source={{ uri: photo }}
                        accessibilityLabel={`Team ${team.displayNumber} robot`}
                        style={{
                          width: "100%",
                          maxWidth: 96,
                          aspectRatio: 4 / 3,
                          borderRadius: 10,
                          backgroundColor: theme.panel,
                        }}
                      />
                    ) : !anyPhoto ? null : (
                      <View
                        style={{
                          width: "100%",
                          maxWidth: 96,
                          aspectRatio: 4 / 3,
                          borderRadius: 10,
                          backgroundColor: theme.panel,
                          alignItems: "center",
                          justifyContent: "center",
                        }}
                      >
                        <Text style={{ color: theme.muted, fontSize: 11, textAlign: "center" }}>
                          No pit photo
                        </Text>
                      </View>
                    )}
                    <View style={{ flexDirection: "row", alignItems: "center", gap: 5 }}>
                      <View
                        style={{
                          width: 8,
                          height: 8,
                          borderRadius: 4,
                          backgroundColor: TEAM_COLORS[chosen.indexOf(team)],
                        }}
                      />
                      <Text style={{ color: theme.text, fontWeight: "700" }}>{team.displayNumber}</Text>
                    </View>
                    <Text style={{ color: theme.muted, fontSize: 12 }} numberOfLines={1}>
                      {team.name}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
            <>
              {active.metrics
                .filter((metric) =>
                  hasComparableValue(
                    analysis.season.stats,
                    metric,
                    chosen.map(
                      (team) => (id: string) =>
                        id === "rank" &&
                        metricValue(
                          stats.get(team.id) ?? analysis.noStats,
                          officialValues.get(team.id)!,
                          id,
                        ) === UNRANKED
                          ? null
                          : metricValue(
                              stats.get(team.id) ?? analysis.noStats,
                              officialValues.get(team.id)!,
                              id,
                            ),
                    ),
                  ),
                )
                .map((metric) => {
                  const values = chosen.map((team) =>
                    metricValue(
                      stats.get(team.id) ?? analysis.noStats,
                      officialValues.get(team.id)!,
                      metric.id,
                    ),
                  );
                  const numeric = values.map(Number);
                  const best = bestCompared(metric, numeric);
                  return (
                    <View
                      key={metric.id}
                      style={{
                        flexDirection: "row",
                        alignItems: "center",
                        paddingVertical: 6,
                        borderTopWidth: 1,
                        borderColor: theme.line,
                      }}
                    >
                      <Text style={{ color: theme.muted, width: 110, fontSize: 14 }}>{metric.label}</Text>
                      {chosen.map((team, index) => {
                        const has = (stats.get(team.id)?.matches ?? 0) > 0;
                        const isBest =
                          (has || isOfficial(analysis.season, metric.id)) &&
                          numeric[index] === best &&
                          new Set(values).size > 1;
                        return (
                          <Text
                            key={team.id}
                            style={{
                              flex: 1,
                              minWidth: 0,
                              textAlign: "center",
                              fontSize: 17,
                              fontWeight: isBest ? "800" : "600",
                              color: isBest ? theme.success : theme.text,
                            }}
                          >
                            {metric.id === "rank" && values[index] === UNRANKED
                              ? "—"
                              : formatTeamStat(analysis.season.stats, metric, (id) =>
                                  metricValue(
                                    stats.get(team.id) ?? analysis.noStats,
                                    officialValues.get(team.id)!,
                                    id,
                                  ),
                                )}
                          </Text>
                        );
                      })}
                    </View>
                  );
                })}
            </>
          </View>
          {group !== groups[0].id ? (
            <ComparisonStatsGraph
              theme={theme}
              season={analysis.season}
              series={chosen.map((team, index) => ({
                label: team.displayNumber,
                color: TEAM_COLORS[index] ?? theme.tint,
                stats: stats.get(team.id) ?? analysis.noStats,
              }))}
            />
          ) : null}
        </>
      ) : null}
    </Screen>
  );
}
