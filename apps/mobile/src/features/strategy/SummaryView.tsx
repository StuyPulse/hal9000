import { formatTeamStat, withExtraColumns } from "@wildcard/shared/src/seasons";
import React, { useMemo, useState } from "react";
import { Pressable, ScrollView, View } from "react-native";
import { Text, TextInput } from "../../components/AppText";
import { useRouter } from "expo-router";
import type { Palette } from "../../core/types";
import { Dropdown, Segments } from "../../components/ui";
import { Badge, Screen } from "../common";
import { DataTable } from "../../components/DataTable";
import { useLayout } from "../../components/layout";
import {
  formatStat,
  statHeat,
  officialForTeam,
  officialMetrics,
  latestPreScout as selectLatestPreScout,
} from "../stats";
import { type Analysis, useStatsByTeam } from "./analysis";
import { metricGroups, metricValue, heatable, isOfficial, UNRANKED } from "./metrics";
import { SourceNotice, goTeam } from "./shared";
import { heatWash } from "./teamColors";

export function SummaryView({
  analysis,
  theme,
  title,
}: {
  analysis: Analysis;
  theme: Palette;
  title?: string;
}) {
  const router = useRouter();
  const stats = useStatsByTeam(analysis, "competitive");
  const groups = useMemo(
    () => metricGroups(withExtraColumns(analysis.season.stats.summaryGroups, analysis.extraColumns)),
    [analysis.season, analysis.extraColumns],
  );
  const [group, setGroup] = useState(groups[0].id);
  const [filter, setFilter] = useState("");
  const [chosenSort, setSortKey] = useState<string | null>(null);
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
  const official = useMemo(
    () =>
      new Map(
        analysis.bundle.teams.map((team) => [
          team.id,
          officialForTeam(analysis.bundle.official, team.number, team.displayNumber),
        ]),
      ),
    [analysis.bundle],
  );
  const hasOfficial = Boolean(
    analysis.bundle.official &&
    (analysis.bundle.official.rankings.length || Object.keys(analysis.bundle.official.oprs).length),
  );
  const [direction, setDirection] = useState<"asc" | "desc">("desc");
  const [layout, setLayout] = useState("table");
  const active = groups.find((item) => item.id === group) ?? groups[0];
  // Start from the season's main number, or the first column that has any.
  const headline = analysis.season.stats.timeline.headline;
  const defaultSort = useMemo(() => {
    const has = (id: string) =>
      analysis.bundle.teams.some(
        (team) =>
          Number(metricValue(stats.get(team.id) ?? analysis.noStats, officialValues.get(team.id)!, id)) > 0,
      );
    return [headline, ...groups[0].metrics.filter(heatable).map((metric) => metric.id)].find(has) ?? headline;
  }, [analysis, headline, groups, stats, officialValues]);
  const sortKey = chosenSort ?? defaultSort;

  const rows = useMemo(() => {
    const needle = filter.trim().toLowerCase();
    return analysis.bundle.teams
      .filter(
        (team) =>
          !needle || `${team.number} ${team.displayNumber} ${team.name}`.toLowerCase().includes(needle),
      )
      .sort((a, b) => {
        const read = (id: string) =>
          Number(
            metricValue(
              stats.get(id) ?? analysis.noStats,
              officialValues.get(id)!,
              sortKey,
              analysis.teamsById.get(id)?.number,
            ),
          );
        const left = read(a.id),
          right = read(b.id);
        // A team with no value ("—") goes last in either direction.
        if (!Number.isFinite(left) || !Number.isFinite(right))
          return Number(!Number.isFinite(left)) - Number(!Number.isFinite(right)) || a.number - b.number;
        const delta = left - right;
        return delta === 0 ? a.number - b.number : delta * (direction === "asc" ? 1 : -1);
      });
  }, [analysis, filter, sortKey, direction, stats, officialValues]);

  const columnValues = useMemo(() => {
    const result = new Map<string, number[]>();
    for (const metric of active.metrics)
      result.set(
        metric.id,
        analysis.bundle.teams
          .map((team) =>
            Number(
              metricValue(stats.get(team.id) ?? analysis.noStats, officialValues.get(team.id)!, metric.id),
            ),
          )
          .filter(Number.isFinite),
      );
    return result;
  }, [active, analysis.bundle.teams, stats, officialValues]);

  const latestPreScout = useMemo(() => {
    return selectLatestPreScout(analysis.entries);
  }, [analysis.entries]);

  const columns = active.metrics.map((metric) => ({
    key: metric.id,
    title: metric.label,
    width: metric.label.length > 12 ? 128 : 104,
    sortable: metric.sortable !== false,
  }));
  const onSort = (key: string) => {
    if (key === sortKey) setDirection((value) => (value === "desc" ? "asc" : "desc"));
    else {
      setSortKey(key);
      setDirection(key === "rank" || key === "team" ? "asc" : "desc");
    }
  };
  const preScoutColumns = analysis.season.preScoutColumns.map((column) => ({
    key: column.id,
    title: column.label,
    width: 200,
    sortable: false,
  }));
  const sortedTeams = useMemo(
    () => [...analysis.bundle.teams].sort((a, b) => a.number - b.number),
    [analysis.bundle.teams],
  );
  const { large, wide, compactHeight, largeText } = useLayout();

  const layoutSwitch = (
    <Segments
      theme={theme}
      label="Layout"
      fit
      options={[
        ["table", "Table"],
        ["cards", "Cards"],
        ["prescout", "Pre-scout"],
      ]}
      value={layout}
      onChange={setLayout}
    />
  );
  return (
    <Screen theme={theme} fill={!compactHeight} title={title} titleAction={layoutSwitch}>
      {compactHeight ? null : <SourceNotice theme={theme} analysis={analysis} />}
      <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
        <View style={{ flexDirection: "row", flex: wide ? undefined : 1, width: wide ? 240 : undefined }}>
          <TextInput
            accessibilityLabel="Filter teams"
            value={filter}
            onChangeText={setFilter}
            placeholder="Filter teams"
            placeholderTextColor={theme.muted}
            autoCorrect={false}
            autoCapitalize="none"
            style={{
              flex: 1,
              minHeight: 46,
              borderWidth: 1,
              borderRadius: 14,
              paddingHorizontal: 14,
              fontSize: 16,
              color: theme.text,
              backgroundColor: theme.surface,
              borderColor: theme.line,
            }}
          />
        </View>
        {layout !== "prescout" ? (
          <Dropdown
            theme={theme}
            label="Numbers shown"
            style={{ minWidth: 150 }}
            options={groups.map((item) => [item.id, item.label] as const)}
            value={group}
            onChange={setGroup}
          />
        ) : null}
      </View>
      {layout === "table" ? (
        <View
          style={{
            flex: compactHeight ? undefined : 1,
            height: compactHeight ? 300 : undefined,
            borderRadius: 20,
            borderCurve: "continuous",
            backgroundColor: theme.surface,
            overflow: "hidden",
          }}
        >
          <DataTable
            theme={theme}
            columns={columns}
            rows={rows}
            rowKey={(team) => team.id}
            sortKey={sortKey}
            sortDirection={direction}
            onSort={onSort}
            rowLabel={(team) => `Open team ${team.displayNumber}`}
            onPressRow={(team) => goTeam(router, team.id)}
            renderFirst={(team) => (
              <Text
                numberOfLines={1}
                maxFontSizeMultiplier={1.3}
                style={{ color: theme.tint, fontWeight: "800", fontSize: 16 }}
              >
                {team.displayNumber}
              </Text>
            )}
            renderCell={(team, column) => {
              const metric = active.metrics.find((item) => item.id === column.key)!;
              const value = metricValue(
                stats.get(team.id) ?? analysis.noStats,
                officialValues.get(team.id)!,
                metric.id,
              );
              const scouted = (stats.get(team.id) ?? analysis.noStats).matches;
              const background =
                typeof value === "number" &&
                (scouted || isOfficial(analysis.season, metric.id)) &&
                heatable(metric)
                  ? heatWash(
                      theme,
                      statHeat(value, columnValues.get(metric.id) ?? [], metric.better === "lower"),
                    )
                  : undefined;
              return (
                <View
                  style={{
                    flex: 1,
                    justifyContent: "center",
                    marginHorizontal: -10,
                    paddingHorizontal: 10,
                    backgroundColor: background,
                  }}
                >
                  <Text numberOfLines={1} style={{ color: theme.text, fontSize: 15 }}>
                    {metric.id === "rank" && value === UNRANKED
                      ? "—"
                      : formatTeamStat(analysis.season.stats, metric, (id) =>
                          metricValue(
                            stats.get(team.id) ?? analysis.noStats,
                            officialValues.get(team.id)!,
                            id,
                          ),
                        )}
                  </Text>
                </View>
              );
            }}
          />
        </View>
      ) : null}
      {layout === "cards" ? (
        <ScrollView
          nestedScrollEnabled
          style={{ flex: compactHeight ? undefined : 1, height: compactHeight ? 340 : undefined }}
          contentContainerStyle={{ gap: 12, paddingBottom: 24, flexDirection: "row", flexWrap: "wrap" }}
        >
          {rows.map((team) => {
            const value = stats.get(team.id) ?? analysis.noStats;
            return (
              <Pressable
                key={team.id}
                accessibilityRole="button"
                accessibilityLabel={`Team ${team.displayNumber} ${team.name}. ${value.matches} scouted matches. Open team profile.`}
                onPress={() => goTeam(router, team.id)}
                style={{
                  backgroundColor: theme.surface,
                  borderRadius: 20,
                  borderCurve: "continuous",
                  padding: 14,
                  gap: 10,
                  flexGrow: 1,
                  flexBasis: large ? "31%" : wide ? "47%" : "100%",
                }}
              >
                <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
                  <Text
                    style={{ color: theme.text, fontSize: 18, fontWeight: "700", flex: 1 }}
                    numberOfLines={1}
                  >
                    {team.displayNumber} · {team.name}
                  </Text>
                  <Badge
                    theme={theme}
                    inline
                    tone={value.matches ? "tint" : "muted"}
                    text={
                      value.matches ? `${value.matches} match${value.matches === 1 ? "" : "es"}` : "No data"
                    }
                  />
                </View>
                {hasOfficial
                  ? (() => {
                      const info = official.get(team.id);
                      return (
                        <Text style={{ color: theme.muted, fontSize: 13 }}>
                          TBA {info?.rank ? `rank #${info.rank}` : "unranked"}
                          {info?.record ? ` · ${info.record}` : ""}
                          {info?.opr !== null && info?.opr !== undefined
                            ? ` · OPR ${formatStat(info.opr)}`
                            : ""}
                        </Text>
                      );
                    })()
                  : null}
                <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
                  {active.metrics.map((metric) => {
                    const raw = metricValue(value, officialValues.get(team.id)!, metric.id);
                    const background =
                      typeof raw === "number" &&
                      (value.matches || isOfficial(analysis.season, metric.id)) &&
                      heatable(metric)
                        ? heatWash(
                            theme,
                            statHeat(raw, columnValues.get(metric.id) ?? [], metric.better === "lower"),
                          )
                        : undefined;
                    return (
                      <View
                        key={metric.id}
                        style={{
                          // Even columns, so the same number sits in the same place on every card.
                          flexGrow: 1,
                          flexBasis: largeText ? "46%" : "30%",
                          maxWidth: largeText ? "49%" : "32%",
                          justifyContent: "space-between",
                          padding: 8,
                          borderRadius: 10,
                          backgroundColor: background ?? theme.panel,
                        }}
                      >
                        {/* Muted text is too faint on a colored tile. */}
                        <Text style={{ color: background ? theme.text : theme.muted, fontSize: 12 }}>
                          {metric.label}
                        </Text>
                        <Text style={{ color: theme.text, fontSize: 17, fontWeight: "700" }}>
                          {metric.id === "rank" && raw === UNRANKED
                            ? "—"
                            : formatTeamStat(analysis.season.stats, metric, (id) =>
                                metricValue(
                                  stats.get(team.id) ?? analysis.noStats,
                                  officialValues.get(team.id)!,
                                  id,
                                ),
                              )}
                        </Text>
                      </View>
                    );
                  })}
                </View>
              </Pressable>
            );
          })}
        </ScrollView>
      ) : null}
      {layout === "prescout" ? (
        <View
          style={{
            flex: compactHeight ? undefined : 1,
            height: compactHeight ? 300 : undefined,
            borderRadius: 20,
            borderCurve: "continuous",
            backgroundColor: theme.surface,
            overflow: "hidden",
          }}
        >
          <DataTable
            theme={theme}
            columns={preScoutColumns}
            rows={sortedTeams}
            rowKey={(team) => team.id}
            rowHeight={72}
            rowLabel={(team) => `Open team ${team.displayNumber}`}
            onPressRow={(team) => goTeam(router, team.id)}
            renderFirst={(team) => (
              <Text numberOfLines={1} style={{ color: theme.tint, fontWeight: "800", fontSize: 16 }}>
                {team.displayNumber}
              </Text>
            )}
            renderCell={(team, column) => (
              <Text numberOfLines={3} style={{ color: theme.text, fontSize: 14 }}>
                {String(latestPreScout.get(team.id)?.payload[column.key] ?? "—")}
              </Text>
            )}
          />
        </View>
      ) : null}
      {compactHeight ? <SourceNotice theme={theme} analysis={analysis} /> : null}
    </Screen>
  );
}
