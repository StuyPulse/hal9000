import { friendlyError } from "../core/friendly-error";
import {
  DRIVETRAINS,
  combineReports,
  formatTeamStat,
  seasonForEvent,
  type Season,
  type StatColumn,
  type StatGroup,
} from "@wildcard/shared/src/seasons";
import React, { useEffect, useMemo, useRef, useState } from "react";
import { Alert, Image, Linking, Pressable, ScrollView, View } from "react-native";
import { shortDateTime } from "../core/format-date";
import { Text, TextInput } from "../components/AppText";
import { useRouter } from "expo-router";
import { SvgXml } from "react-native-svg";
import type {
  Category,
  EventBundle,
  Match,
  NativeEntry,
  Palette,
  PicklistRanking,
  Team,
} from "../core/types";
import type { BundleExtras, ScoredMatch } from "./common";
import { FIELD_ART } from "../components/scouting-blocks/StartingSpotMap";
import { StrategyCanvas } from "./StrategyCanvas";
import { DragRow } from "./DragRow";
import { drawingQueue } from "../core/strategy-sync";
import { picklistQueue } from "../core/picklist-sync";
import { eventEntries } from "../core/report-overlay";
import { getValue, putValue, removeValue } from "../core/storage";
import { ComparisonStatsGraph, MetricChart } from "./MetricChart";
import { parseStrokes, type DrawStroke } from "./strategyDrawing";
import { AppIcon, Button, Card, Choice, DISPLAY_BOLD, Input, Row, Section, TeamTag } from "../components/ui";
import { Badge, Notice, Screen, useFeatureApp } from "./common";
import { DataTable } from "../components/DataTable";
import { useLayout } from "../components/layout";
import { PIT_TEXT_FIELDS, PRE_SCOUT_TEXT_FIELDS } from "./manualFields";
import {
  META_COLORS,
  UNSORTED,
  canEditPicklistRole,
  describeChange,
  groupRevisions,
  isHexColor,
  nextSortOrder,
  planInsert,
  planMove,
  planMoveToTier,
  planRemoveTier,
  planRestore,
  planTierOrder,
  teamsInTier,
  validateMetaName,
  type FullRanking,
  type RankPatch,
} from "./picklist";
import {
  breakageIssues,
  emptyStats,
  compareMatches,
  formatStat,
  heatColor,
  manualMatchLabel,
  matchLabel,
  matchOutcome,
  matchReportKey,
  officialFeedStatus,
  officialForTeam,
  shortMatchLabel,
  officialMetrics,
  latestPreScout as selectLatestPreScout,
  STRATEGY_DEFAULT_SORT,
  strategyMatchOrder,
  teamRecord,
  readableSpot,
  record as asRecord,
  selectedMatchReportEntries,
  statsForTeam,
  type ScoutStats,
  type StatsBasis,
} from "./stats";

// ------------------------------------------------------------------ shared analysis

type Analysis = {
  bundle: EventBundle & BundleExtras;
  season: Season;
  /** Zeroes for a team with no reports. */
  noStats: ScoutStats;
  matchTypes: Map<string, string>;
  entries: NativeEntry[];
  matchesById: Map<string, Match>;
  playedQualification: Set<string>;
  localUnsynced: number;
  teamsById: Map<string, Team>;
};

function useAnalysis(): Analysis | null {
  const { bundle, records } = useFeatureApp();
  return useMemo(() => {
    if (!bundle) return null;
    const submitted = eventEntries(bundle, records).filter((entry) => entry.status === "submitted");
    let localUnsynced = 0;
    for (const item of records) {
      if (item.entry.event_id !== bundle.event.id || item.entry.status !== "submitted") continue;
      if (item.status !== "synced" && !item.reviewRequired && item.entry.entry_type === "match")
        localUnsynced += 1;
    }
    const played = new Set<string>();
    for (const match of bundle.matches) {
      if (match.match_type === "qualification" && match.status === "played")
        [...match.red_teams, ...match.blue_teams].forEach((id) => played.add(id));
    }
    const season = seasonForEvent(bundle.event);
    return {
      bundle,
      season,
      noStats: emptyStats(season),
      matchTypes: new Map(bundle.matches.map((match) => [match.id, match.match_type])),
      entries: submitted,
      matchesById: new Map(bundle.matches.map((match) => [match.id, match])),
      playedQualification: played,
      localUnsynced,
      teamsById: new Map(bundle.teams.map((team) => [team.id, team])),
    };
  }, [bundle, records]);
}

function matchEntries(analysis: Analysis) {
  return analysis.entries.filter((entry) => entry.entry_type === "match");
}

function teamStats(analysis: Analysis, teamId: string, basis: StatsBasis): ScoutStats {
  return statsForTeam(
    teamId,
    matchEntries(analysis),
    analysis.bundle.reportSources,
    analysis.matchTypes,
    basis,
    analysis.playedQualification.has(teamId),
    analysis.season,
  );
}

function useStatsByTeam(analysis: Analysis | null, basis: StatsBasis) {
  return useMemo(() => {
    const result = new Map<string, ScoutStats>();
    if (!analysis) return result;
    for (const team of analysis.bundle.teams) result.set(team.id, teamStats(analysis, team.id, basis));
    return result;
  }, [analysis, basis]);
}

type OfficialValues = ReturnType<typeof officialMetrics>;
type MetricGroup = { id: string; label: string; metrics: StatColumn[] };
/** Season columns for this phone's tables: no team column, and full labels where the website uses header bands. */
const metricGroups = (groups: StatGroup[]): MetricGroup[] =>
  groups.map((group) => ({
    id: group.id,
    label: group.label,
    metrics: group.columns
      .filter((column) => column.id !== "team")
      .map((column) =>
        group.sections && column.longLabel ? { ...column, label: column.longLabel } : column,
      ),
  }));
function metricValue(stats: ScoutStats, official: OfficialValues, id: string, number = 0): number | string {
  if (id === "team") return number;
  return stats[id] ?? official[id] ?? 0;
}
const isOfficial = (season: Season, id: string) =>
  id === "rank" || id === "opr" || id === "record" || id in season.stats.officialLabels;

const rgba = (rgb: [number, number, number] | null) =>
  rgb ? `rgba(${rgb[0]},${rgb[1]},${rgb[2]},0.32)` : undefined;
/** Official rank uses 99999 for unranked teams. Rank is ordinal (lower is better), so it gets no heat colour. */
const UNRANKED = 99999;
/** Colours for compared teams, the same as on the website. Never red or blue: those mean alliances. */
/** Text on a filled team color: white only reads on the purple. */
const onTeamColor = (slot: number) => (slot === 0 ? "#fff" : "#101114");
const TEAM_COLORS = ["#7c5cff", "#14b8a6", "#f59e0b", "#ec4899"];
const heatable = (metric: StatColumn) => metric.id !== "rank" && metric.better !== "none";
/** Best value among compared teams; rank is lower-is-better and ignores unranked teams. */
function bestCompared(metric: StatColumn, numeric: number[]) {
  if (metric.better === "none" || !numeric.every(Number.isFinite)) return NaN;
  if (metric.id === "rank") {
    const ranked = numeric.filter((value) => value !== UNRANKED);
    return ranked.length ? Math.min(...ranked) : NaN;
  }
  return metric.better === "lower" ? Math.min(...numeric) : Math.max(...numeric);
}
/** "Offline · data from <time>" when this screen is showing the downloaded copy without a connection. */
function offlineDataLabel(online: boolean, demo: boolean | undefined, downloadedAt: string | undefined) {
  if (online || demo) return null;
  const at = downloadedAt ? new Date(downloadedAt) : null;
  return at && Number.isFinite(at.getTime())
    ? `Offline · data from ${at.toLocaleString(undefined, { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" })}`
    : "Offline · showing downloaded data";
}
const goTeam = (router: ReturnType<typeof useRouter>, id: string) => router.push(`/teams/${id}` as never);

function NoEvent({ theme }: { theme: Palette }) {
  return (
    <Screen theme={theme}>
      <Notice theme={theme} tone="warning">
        No event downloaded yet.
      </Notice>
    </Screen>
  );
}

function Tabs({
  theme,
  items,
  value,
  onChange,
}: {
  theme: Palette;
  items: { id: string; label: string }[];
  value: string;
  onChange: (id: string) => void;
}) {
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      style={{ flexGrow: 0, flexShrink: 0 }}
      contentContainerStyle={{ gap: 8 }}
    >
      {items.map((item) => (
        <Choice
          key={item.id}
          theme={theme}
          label={item.label}
          selected={item.id === value}
          onPress={() => onChange(item.id)}
        />
      ))}
    </ScrollView>
  );
}

function SourceNotice({ theme, analysis }: { theme: Palette; analysis: Analysis }) {
  const { online, viewer } = useFeatureApp();
  const feed = officialFeedStatus(analysis.bundle.official, analysis.bundle.event.is_manual);
  const notices = [
    offlineDataLabel(online, viewer?.demo, analysis.bundle.downloadedAt),
    feed.state === "error" ? feed.message : null,
    analysis.localUnsynced
      ? `${analysis.localUnsynced} report${analysis.localUnsynced === 1 ? "" : "s"} on this device not uploaded yet, included below`
      : null,
  ].filter(Boolean) as string[];
  if (!notices.length) return null;
  return (
    <View style={{ gap: 8 }}>
      {notices.map((text) => (
        <Notice key={text} theme={theme} tone="warning">
          {text}
        </Notice>
      ))}
    </View>
  );
}

function PhotoPager({
  theme,
  photos,
  label,
  index,
  onIndex,
}: {
  theme: Palette;
  photos: { id: string; uri: string }[];
  label: string;
  index: number;
  onIndex: (index: number) => void;
}) {
  const [width, setWidth] = useState(0);
  const { height } = useLayout();
  const scroller = useRef<ScrollView>(null);
  useEffect(() => {
    if (width) scroller.current?.scrollTo({ x: index * width, animated: false });
  }, [width]);
  return (
    <View onLayout={(event) => setWidth(event.nativeEvent.layout.width)} style={{ gap: 8 }}>
      <ScrollView
        ref={scroller}
        horizontal
        pagingEnabled
        showsHorizontalScrollIndicator={false}
        scrollEnabled={photos.length > 1}
        onMomentumScrollEnd={(event) =>
          width && onIndex(Math.round(event.nativeEvent.contentOffset.x / width))
        }
        style={{ borderRadius: 16 }}
      >
        {photos.map((photo, position) => (
          <Image
            key={photo.id}
            source={{ uri: photo.uri }}
            accessibilityLabel={`${label} ${position + 1} of ${photos.length}`}
            resizeMode="contain"
            style={{
              width: width || "100%",
              height: Math.min(((width || 320) * 3) / 4, height * 0.55),
              backgroundColor: theme.panel,
            }}
          />
        ))}
      </ScrollView>
      {photos.length > 1 ? (
        <View style={{ flexDirection: "row", justifyContent: "center", gap: 6 }}>
          {photos.map((photo, position) => (
            <View
              key={photo.id}
              style={{
                width: position === index ? 18 : 7,
                height: 7,
                borderRadius: 4,
                backgroundColor: position === index ? theme.tint : theme.line,
              }}
            />
          ))}
        </View>
      ) : null}
    </View>
  );
}

// ------------------------------------------------------------------ summary

function SummaryView({ analysis, theme }: { analysis: Analysis; theme: Palette }) {
  const router = useRouter();
  const stats = useStatsByTeam(analysis, "competitive");
  const groups = useMemo(() => metricGroups(analysis.season.stats.summaryGroups), [analysis.season]);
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
  const [preScoutOpen, setPreScoutOpen] = useState<string | null>(null);
  const [layout, setLayout] = useState("table");
  const active = groups.find((item) => item.id === group) ?? groups[0];
  // OPR is the usual starting order. Without it (offline, or before TBA posts it) use the first column that has numbers.
  const defaultSort = useMemo(() => {
    const has = (id: string) =>
      analysis.bundle.teams.some(
        (team) =>
          Number(metricValue(stats.get(team.id) ?? analysis.noStats, officialValues.get(team.id)!, id)) > 0,
      );
    return (
      [STRATEGY_DEFAULT_SORT, ...groups[0].metrics.filter(heatable).map((metric) => metric.id)].find(has) ??
      STRATEGY_DEFAULT_SORT
    );
  }, [analysis, groups, stats, officialValues]);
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
  const { large, wide, compactHeight } = useLayout();

  return (
    <Screen theme={theme} fill={!compactHeight}>
      {compactHeight ? null : <SourceNotice theme={theme} analysis={analysis} />}
      <View
        style={{ flexDirection: wide ? "row" : "column", alignItems: wide ? "center" : "stretch", gap: 12 }}
      >
        <View style={{ flexDirection: "row", width: wide ? 180 : undefined }}>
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
              borderRadius: 12,
              paddingHorizontal: 14,
              fontSize: 16,
              color: theme.text,
              backgroundColor: theme.surface,
              borderColor: theme.line,
            }}
          />
        </View>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          style={{ flexGrow: 0, flexShrink: wide ? 1 : 0 }}
          contentContainerStyle={{ gap: 8, alignItems: "center" }}
        >
          {[
            ["table", "Table"],
            ["cards", "Cards"],
            ["prescout", "Pre-scout"],
          ].map(([id, label]) => (
            <Choice
              key={id}
              theme={theme}
              label={label}
              selected={layout === id}
              onPress={() => setLayout(id)}
            />
          ))}
          {layout !== "prescout" ? (
            <View style={{ width: 1, height: 28, backgroundColor: theme.line, marginHorizontal: 4 }} />
          ) : null}
          {layout !== "prescout"
            ? groups.map((item) => (
                <Choice
                  key={item.id}
                  theme={theme}
                  label={item.label}
                  selected={group === item.id}
                  onPress={() => setGroup(item.id)}
                />
              ))
            : null}
        </ScrollView>
      </View>
      {layout === "table" ? (
        <View
          style={{
            flex: compactHeight ? undefined : 1,
            height: compactHeight ? 300 : undefined,
            borderWidth: 1,
            borderColor: theme.line,
            borderRadius: 14,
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
              <Text numberOfLines={1} style={{ color: theme.tint, fontWeight: "800", fontSize: 16 }}>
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
                  ? rgba(heatColor(value, columnValues.get(metric.id) ?? [], metric.better === "lower"))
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
                  borderWidth: 1,
                  borderColor: theme.line,
                  borderRadius: 16,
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
                        ? rgba(heatColor(raw, columnValues.get(metric.id) ?? [], metric.better === "lower"))
                        : undefined;
                    return (
                      <View
                        key={metric.id}
                        style={{
                          minWidth: "30%",
                          flexGrow: 1,
                          padding: 8,
                          borderRadius: 10,
                          backgroundColor: background ?? theme.panel,
                        }}
                      >
                        <Text style={{ color: theme.muted, fontSize: 12 }}>{metric.label}</Text>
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
            borderWidth: 1,
            borderColor: theme.line,
            borderRadius: 14,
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

// ------------------------------------------------------------------ compare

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
          minWidth: 64,
          paddingHorizontal: 14,
          borderRadius: 12,
          borderWidth: 1,
          borderColor: picked ? TEAM_COLORS[slot] : theme.line,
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

function CompareView({ analysis, theme }: { analysis: Analysis; theme: Palette }) {
  const app = useFeatureApp();
  const router = useRouter();
  const stats = useStatsByTeam(analysis, "competitive");
  const [selected, setSelected] = useState<string[]>([]);
  const [picking, setPicking] = useState(true);
  const groups = useMemo(() => metricGroups(analysis.season.stats.compareGroups), [analysis.season]);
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
          <Tabs
            theme={theme}
            value={group}
            onChange={setGroup}
            items={groups.map((item) => ({ id: item.id, label: item.label }))}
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
              {active.metrics.map((metric) => {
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

// ------------------------------------------------------------------ picklist

function PicklistView({ analysis, theme }: { analysis: Analysis; theme: Palette }) {
  const app = useFeatureApp();
  const router = useRouter();
  const stats = useStatsByTeam(analysis, "competitive");
  const { bundle } = analysis;
  const [activeTags, setActiveTags] = useState<string[]>([]);
  const [expanded, setExpanded] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ text: string; error: boolean } | null>(null);
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [manage, setManage] = useState<"category" | "tag" | null>(null);
  const [newName, setNewName] = useState("");
  const [newColor, setNewColor] = useState<string>(META_COLORS[0]);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [historyLimit, setHistoryLimit] = useState(15);
  const [openRevision, setOpenRevision] = useState<string | null>(null);
  const rowHeights = useRef(new Map<string, number>());
  const headerHeights = useRef(new Map<string, number>());
  const [liftTier, setLiftTier] = useState<string | null>(null);
  // Note being edited (focused) and whether the user typed during this focus; local text never outlives the edit.
  const noteFocus = useRef<{ teamId: string; edited: boolean } | null>(null);
  const [pendingOffline, setPendingOffline] = useState<{ count: number; error: string | null } | null>(null);

  const roleCanEdit = canEditPicklistRole(app.viewer?.role);
  const writer = app.savePicklistRanking;
  const bulkWriter = app.savePicklistRankings;
  const canEdit = roleCanEdit && typeof writer === "function";

  const rankings = useMemo(
    () => new Map(bundle.rankings.map((ranking) => [ranking.team_id, ranking])),
    [bundle.rankings],
  );
  const orderedTeams = useMemo(
    () =>
      bundle.teams
        .map((team) => ({
          ...team,
          opr: officialForTeam(bundle.official, team.number, team.displayNumber).opr ?? 0,
        }))
        .sort((a, b) => b.opr - a.opr || a.number - b.number),
    [bundle],
  );
  const categories = useMemo(
    () => [...bundle.categories].sort((a, b) => a.sort_order - b.sort_order || a.name.localeCompare(b.name)),
    [bundle.categories],
  );
  const tags = useMemo(
    () => [...bundle.tags].sort((a, b) => a.sort_order - b.sort_order || a.name.localeCompare(b.name)),
    [bundle.tags],
  );
  const tiers: { id: string; name: string; color: string }[] = useMemo(
    () => [
      { id: UNSORTED, name: "Unsorted", color: "#64748b" },
      ...categories.map((category: Category) => ({
        id: category.id,
        name: category.name,
        color: category.color,
      })),
    ],
    [categories],
  );
  const tierOrders = useMemo(
    () =>
      Object.fromEntries(
        tiers.map((tier) => [
          tier.id,
          teamsInTier(orderedTeams, rankings, tier.id).map((team) => ({
            teamId: team.id,
            rank: rankings.get(team.id)?.rank ?? null,
          })),
        ]),
      ),
    [tiers, orderedTeams, rankings],
  );
  const tierIds = tiers.map((tier) => tier.id);
  const revisions = useMemo(() => groupRevisions(bundle.picklistHistory ?? []), [bundle.picklistHistory]);
  // A teammate's note (or our own saved one) arrived: drop stale local text except the note being typed.
  useEffect(() => {
    setNotes((current) => {
      const keep = noteFocus.current?.edited ? noteFocus.current.teamId : null;
      if (!Object.keys(current).some((id) => id !== keep)) return current;
      return keep !== null && keep in current ? { [keep]: current[keep] } : {};
    });
  }, [bundle.rankings]);
  // Offline picklist edits still waiting on this device for this event.
  useEffect(() => {
    let active = true;
    if (app.viewer?.demo || !bundle.scope) {
      setPendingOffline(null);
      return;
    }
    void picklistQueue(bundle.scope)
      .pendingFor(bundle.event.id)
      .then((batch) => {
        if (active) setPendingOffline(batch ? { count: batch.intents.length, error: batch.error } : null);
      })
      .catch(() => {
        if (active) setPendingOffline(null);
      });
    return () => {
      active = false;
    };
  }, [bundle.scope, bundle.event.id, bundle.rankings, app.viewer?.demo, app.syncing]);

  if (!bundle.canViewPicklist) {
    return (
      <Screen theme={theme}>
        <Notice theme={theme} tone="warning">
          Picklist access is restricted for your account.
        </Notice>
      </Screen>
    );
  }

  async function write(patches: { teamId: string; patch: Partial<PicklistRanking> }[], success: string) {
    if (!writer || !patches.length) return false;
    setBusy(patches[0]?.teamId ?? "all");
    setNotice(null);
    try {
      await bulkWriter(patches);
      setNotice({ text: success, error: false });
      return true;
    } catch (error) {
      setNotice({
        text: friendlyError(error, "That change was not saved. Check your connection and role, then retry."),
        error: true,
      });
      return false;
    } finally {
      setBusy(null);
    }
  }
  function saveNote(teamId: string, displayNumber: string, saved: string) {
    const focus = noteFocus.current;
    noteFocus.current = null;
    const text = notes[teamId];
    const clear = () =>
      setNotes((current) => {
        const { [teamId]: _, ...rest } = current;
        return rest;
      });
    // Only write what the user typed during this focus, so a stale copy never overwrites a teammate's note.
    if (focus?.teamId !== teamId || !focus.edited || text === undefined || text.trim() === saved) {
      clear();
      return;
    }
    void write([{ teamId, patch: { note: text.trim() } }], `Note saved for ${displayNumber}.`).then((ok) => {
      if (ok) clear();
    });
  }
  function discardOffline() {
    Alert.alert(
      "Discard your offline picklist changes?",
      "Edits on this phone that have not uploaded yet are deleted. Changes already on the shared picklist stay.",
      [
        { text: "Keep them", style: "cancel" },
        {
          text: "Discard",
          style: "destructive",
          onPress: () =>
            void guarded(async () => {
              await app.discardPendingPicklist();
              setPendingOffline(null);
              setNotes({});
            }, "Offline picklist changes discarded."),
        },
      ],
    );
  }

  /** Drag-to-reorder: turn the finger's final position into a tier and an index, across tiers. */
  function dropTeam(teamId: string, tierId: string, dy: number) {
    if (Math.abs(dy) < 12) return;
    let y = 0;
    let draggedMid = 0;
    const spans: { tier: string; start: number; end: number; rows: { id: string; mid: number }[] }[] = [];
    for (const tier of tiers) {
      const start = y;
      y += (headerHeights.current.get(tier.id) ?? 28) + 16;
      const rows: { id: string; mid: number }[] = [];
      for (const team of teamsInTier(orderedTeams, rankings, tier.id).filter((item) => visible(item.id))) {
        const height = (rowHeights.current.get(team.id) ?? 76) + 8;
        if (team.id === teamId) draggedMid = y + height / 2;
        rows.push({ id: team.id, mid: y + height / 2 });
        y += height;
      }
      spans.push({ tier: tier.id, start, end: y, rows });
    }
    const pointer = draggedMid + dy;
    const span =
      spans.find((item) => pointer >= item.start && pointer < item.end) ??
      (pointer < 0 ? spans[0] : spans[spans.length - 1]);
    const dest = span.tier;
    const index = span.rows.filter((row) => row.id !== teamId && row.mid < pointer).length;
    const order = tierOrders[dest] ?? [];
    const others = order.filter((item) => item.teamId !== teamId);
    const team = orderedTeams.find((item) => item.id === teamId);
    if (dest === tierId && order.findIndex((item) => item.teamId === teamId) === index) return;
    const destName = tiers.find((item) => item.id === dest)?.name ?? "tier";
    const note =
      dest === tierId
        ? `${team?.displayNumber ?? "Team"} moved.`
        : `${team?.displayNumber ?? "Team"} moved to ${destName}.`;
    // planInsert renumbers the destination tier whenever a rank there is missing (website rule).
    void write(toPatches(planInsert(teamId, others, index, dest)), note);
  }
  const metaWriter = app.savePicklistMeta;
  const metaDeleter = app.deletePicklistMeta;
  const canManage = canEdit && typeof metaWriter === "function" && typeof metaDeleter === "function";
  const nameOf = (id: string) => analysis.teamsById.get(id)?.displayNumber ?? "Team";
  const categoryName = (id: unknown) =>
    typeof id === "string" ? (categories.find((item) => item.id === id)?.name ?? "Unsorted") : "Unsorted";
  const tagName = (id: string) => tags.find((item) => item.id === id)?.name;

  async function guarded(task: () => Promise<void>, success: string) {
    setBusy("meta");
    setNotice(null);
    try {
      await task();
      setNotice({ text: success, error: false });
    } catch (error) {
      setNotice({ text: friendlyError(error, "That change was not saved."), error: true });
    } finally {
      setBusy(null);
    }
  }
  async function addMeta(kind: "category" | "tag") {
    if (!metaWriter) return;
    const list = kind === "category" ? categories : tags;
    const problem = validateMetaName(
      newName,
      list.map((item) => item.name),
    );
    if (problem) {
      setNotice({ text: problem, error: true });
      return;
    }
    if (!isHexColor(newColor)) {
      setNotice({ text: "Choose a color.", error: true });
      return;
    }
    const name = newName.trim();
    await guarded(
      async () => {
        await metaWriter(kind, { name, color: newColor, sort_order: nextSortOrder(list) });
        setNewName("");
      },
      `${name} ${kind === "category" ? "tier" : "tag"} added.`,
    );
  }
  async function moveTier(id: string, direction: -1 | 1) {
    if (!metaWriter) return;
    // Renumber every tier 0..n so duplicate or gapped sort orders can never turn a swap into a no-op.
    const plan = planTierOrder(categories, id, direction);
    if (!plan.length) return;
    await guarded(async () => {
      for (const { item, sort_order } of plan)
        await metaWriter("category", { id: item.id, name: item.name, color: item.color, sort_order });
    }, "Tier order saved.");
  }
  function confirmRemoveTier(id: string) {
    const plan = planRemoveTier(id, tierIds, tierOrders);
    if (!plan.fallback) {
      setNotice({ text: "Keep at least one tier.", error: true });
      return;
    }
    if (!app.online && !app.viewer?.demo) {
      setNotice({ text: "Deleting a tier needs internet.", error: true });
      return;
    }
    const count = (tierOrders[id] ?? []).length;
    Alert.alert(
      `Delete the ${categoryName(id)} tier?`,
      `Tiers are shared by your whole organization, so this removes it for every event and every teammate. ${count ? `Its ${count} team${count === 1 ? "" : "s"} in this event move to ${categoryName(plan.fallback)}.` : "No teams in this event use it."}`,
      [
        { text: "Keep tier", style: "cancel" },
        { text: "Delete tier", style: "destructive", onPress: () => void removeTier(id) },
      ],
    );
  }
  async function removeTier(id: string) {
    if (!metaDeleter || !writer) return;
    const plan = planRemoveTier(id, tierIds, tierOrders);
    if (!plan.fallback) {
      setNotice({ text: "Keep at least one tier.", error: true });
      return;
    }
    const name = categoryName(id);
    const originals = (tierOrders[id] ?? []).map((item) => ({
      teamId: item.teamId,
      rank: item.rank,
      category_id: id,
    }));
    await guarded(
      async () => {
        if (plan.patches.length) {
          const moved = await bulkWriter(toPatches(plan.patches));
          // A failed upload stays on this phone instead of throwing. Only delete once the moves are on the server.
          if (!app.viewer?.demo && !moved.uploaded)
            throw Error(
              `The ${name} tier was not deleted because its teams have not reached the shared picklist yet. Sync, then try again.`,
            );
        }
        try {
          await metaDeleter("category", id);
        } catch (error) {
          // Deleting failed (for example only the creator or an admin may delete a tier): put the teams back.
          try {
            await bulkWriter(
              originals.map((original) => ({
                teamId: original.teamId,
                patch: { rank: original.rank, category_id: original.category_id },
              })),
            );
          } catch {
            /* best effort; original failure remains visible */
          }
          throw error;
        }
      },
      `${name} tier removed; its teams moved to ${categoryName(plan.fallback)}.`,
    );
  }
  async function removeTag(id: string) {
    if (!metaDeleter) return;
    const name = tagName(id) ?? "Tag";
    await guarded(async () => {
      await metaDeleter("tag", id);
      setActiveTags((current) => current.filter((item) => item !== id));
    }, `${name} tag removed.`);
  }
  async function restore(index: number) {
    if (!writer) return;
    const current = new Map<string, FullRanking>(
      bundle.rankings.map((ranking) => [
        ranking.team_id,
        {
          rank: ranking.rank,
          category_id: ranking.category_id,
          note: ranking.note ?? "",
          selected: ranking.selected,
          tag_ids: ranking.tag_ids,
        },
      ]),
    );
    const order = orderedTeams.map((team) => team.id);
    const plan = planRestore(current, revisions, index, order);
    if (!plan.length) {
      setNotice({ text: "The picklist already matches this version.", error: false });
      return;
    }
    await guarded(
      async () => {
        await bulkWriter(plan.map((item) => ({ teamId: item.teamId, patch: item.state })));
      },
      `Restored ${plan.length} team${plan.length === 1 ? "" : "s"} to the ${shortDateTime(revisions[index].createdAt)} version.`,
    );
  }
  const toPatches = (plan: RankPatch[]) =>
    plan.map((item) => ({ teamId: item.teamId, patch: { rank: item.rank, category_id: item.category_id } }));
  const visible = (teamId: string) =>
    !activeTags.length || (rankings.get(teamId)?.tag_ids ?? []).some((id) => activeTags.includes(id));
  const overallByTeam = new Map(
    tierIds.flatMap((id) => tierOrders[id].map((item) => item.teamId)).map((id, index) => [id, index + 1]),
  );

  return (
    <Screen theme={theme}>
      {!canEdit ? (
        <Notice theme={theme}>
          {roleCanEdit
            ? "View only in this version of the app."
            : "View only. A strategist or admin can change the picklist."}
        </Notice>
      ) : null}
      {!app.online && canEdit ? <Notice theme={theme}>Offline · changes upload later</Notice> : null}
      {canEdit && pendingOffline ? (
        <View style={{ gap: 8 }}>
          <Notice
            theme={theme}
            tone={pendingOffline.error ? "danger" : "warning"}
          >{`${pendingOffline.count} picklist change${pendingOffline.count === 1 ? "" : "s"} on this phone not uploaded yet.${pendingOffline.error ? ` ${pendingOffline.error}` : ""}`}</Notice>
          <Button
            theme={theme}
            secondary
            title="Discard my offline picklist changes"
            disabled={busy === "meta"}
            onPress={discardOffline}
          />
        </View>
      ) : null}
      {notice ? (
        <Notice theme={theme} tone={notice.error ? "danger" : "success"}>
          {notice.text}
        </Notice>
      ) : null}

      {tags.length ? (
        <View style={{ gap: 6 }}>
          <Text style={{ color: theme.text, fontWeight: "600" }}>Filter by tag</Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
            {tags.map((tag) => (
              <Choice
                key={tag.id}
                theme={theme}
                label={tag.name}
                selected={activeTags.includes(tag.id)}
                onPress={() =>
                  setActiveTags((current) =>
                    current.includes(tag.id) ? current.filter((id) => id !== tag.id) : [...current, tag.id],
                  )
                }
              />
            ))}
            {activeTags.length ? (
              <Choice theme={theme} label="Clear" selected={false} onPress={() => setActiveTags([])} />
            ) : null}
          </ScrollView>
        </View>
      ) : null}

      {tiers.map((tier) => {
        const members = teamsInTier(orderedTeams, rankings, tier.id);
        const shown = members.filter((team) => visible(team.id));
        const header = (
          <View
            key={`${tier.id}-head`}
            onLayout={(event) => {
              headerHeights.current.set(tier.id, event.nativeEvent.layout.height);
            }}
            style={{ flexDirection: "row", alignItems: "center", gap: 10, marginTop: 8 }}
          >
            <View style={{ width: 12, height: 28, borderRadius: 6, backgroundColor: tier.color }} />
            <Text
              accessibilityRole="header"
              style={{ color: theme.text, fontSize: 24, fontFamily: DISPLAY_BOLD }}
            >
              {tier.name}
            </Text>
            <Text style={{ color: theme.muted }}>
              {activeTags.length ? `${shown.length} of ${members.length}` : members.length} teams
            </Text>
          </View>
        );
        return (
          <View key={tier.id} style={{ gap: 8, zIndex: liftTier === tier.id ? 50 : 0 }}>
            {header}
            {shown.length ? (
              shown.map((team) => {
                const overall = overallByTeam.get(team.id) ?? 0;
                const ranking = rankings.get(team.id);
                const value = stats.get(team.id) ?? analysis.noStats;
                const open = expanded === team.id;
                const teamTags = tags.filter((tag) => ranking?.tag_ids.includes(tag.id));
                const position = tierOrders[tier.id].findIndex((item) => item.teamId === team.id);
                const saving = busy === team.id;
                return (
                  <DragRow
                    key={team.id}
                    enabled={canEdit && !open && !activeTags.length}
                    color={theme.muted}
                    onLayoutHeight={(height) => {
                      rowHeights.current.set(team.id, height);
                    }}
                    onLift={(lifted) => setLiftTier(lifted ? tier.id : null)}
                    onDrop={(dy) => dropTeam(team.id, tier.id, dy)}
                    style={{
                      backgroundColor: ranking?.selected ? theme.selection : theme.surface,
                      borderRadius: 14,
                      padding: 12,
                      gap: 8,
                      borderLeftWidth: 5,
                      borderLeftColor: tier.color,
                    }}
                  >
                    {(handle) => (
                      <>
                        <Pressable
                          accessibilityRole="button"
                          accessibilityLabel={`Team ${team.displayNumber} ${team.name}, position ${overall}${ranking?.selected ? ", selected" : ""}. ${open ? "Collapse" : "Expand"} controls`}
                          accessibilityState={{ expanded: open }}
                          onPress={() => setExpanded(open ? null : team.id)}
                          style={{ minHeight: 48, justifyContent: "center", gap: 4 }}
                        >
                          <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
                            <Text style={{ color: theme.muted, width: 28 }}>{overall}</Text>
                            <Text
                              style={{ color: theme.text, fontSize: 17, fontWeight: "700", flex: 1 }}
                              numberOfLines={1}
                            >
                              {team.displayNumber} · {team.name}
                            </Text>
                            {ranking?.selected ? (
                              <Badge theme={theme} inline tone="success" text="Selected" />
                            ) : null}
                            {handle}
                          </View>
                          {value.matches ? (
                            <Text style={{ color: theme.muted, fontSize: 13, paddingLeft: 38 }}>
                              {analysis.season.stats.picklist.line(value)}
                            </Text>
                          ) : null}
                          {teamTags.length ? (
                            <Text style={{ color: theme.tint, fontSize: 13, paddingLeft: 38 }}>
                              {teamTags.map((tag) => tag.name).join(" · ")}
                            </Text>
                          ) : null}
                          {!open && ranking?.note ? (
                            <Text
                              style={{ color: theme.text, fontSize: 14, paddingLeft: 38 }}
                              numberOfLines={2}
                            >
                              {ranking.note}
                            </Text>
                          ) : null}
                        </Pressable>
                        {open ? (
                          <View style={{ gap: 10 }}>
                            {canEdit ? (
                              <>
                                <TextInput
                                  accessibilityLabel={`Notes for team ${team.displayNumber}`}
                                  value={notes[team.id] ?? ranking?.note ?? ""}
                                  onFocus={() => {
                                    noteFocus.current = { teamId: team.id, edited: false };
                                  }}
                                  onChangeText={(text) => {
                                    noteFocus.current = { teamId: team.id, edited: true };
                                    setNotes((current) => ({ ...current, [team.id]: text }));
                                  }}
                                  onBlur={() => saveNote(team.id, team.displayNumber, ranking?.note ?? "")}
                                  editable={!saving}
                                  multiline
                                  maxLength={2000}
                                  placeholder="Notes"
                                  placeholderTextColor={theme.muted}
                                  style={{
                                    minHeight: 72,
                                    borderWidth: 1,
                                    borderColor: theme.line,
                                    borderRadius: 12,
                                    padding: 12,
                                    color: theme.text,
                                    backgroundColor: theme.bg,
                                    fontSize: 15,
                                    textAlignVertical: "top",
                                  }}
                                />
                                <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
                                  <Choice
                                    theme={theme}
                                    label={ranking?.selected ? "Selected ✓" : "Mark selected"}
                                    selected={Boolean(ranking?.selected)}
                                    onPress={() =>
                                      void write(
                                        [{ teamId: team.id, patch: { selected: !ranking?.selected } }],
                                        ranking?.selected
                                          ? `${team.displayNumber} unselected.`
                                          : `${team.displayNumber} selected.`,
                                      )
                                    }
                                  />
                                  <Choice
                                    theme={theme}
                                    label="Move up"
                                    selected={false}
                                    onPress={() =>
                                      void write(
                                        toPatches(planMove(team.id, tierIds, tierOrders, tier.id, -1)),
                                        `${team.displayNumber} moved.`,
                                      )
                                    }
                                  />
                                  <Choice
                                    theme={theme}
                                    label="Move down"
                                    selected={false}
                                    onPress={() =>
                                      void write(
                                        toPatches(planMove(team.id, tierIds, tierOrders, tier.id, 1)),
                                        `${team.displayNumber} moved.`,
                                      )
                                    }
                                  />
                                </View>
                                <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
                                  {tiers.map((option) => (
                                    <Choice
                                      key={option.id}
                                      theme={theme}
                                      label={option.name}
                                      selected={option.id === tier.id}
                                      onPress={() =>
                                        option.id !== tier.id &&
                                        void write(
                                          toPatches(planMoveToTier(team.id, tierOrders, option.id)),
                                          `${team.displayNumber} moved to ${option.name}.`,
                                        )
                                      }
                                    />
                                  ))}
                                </View>
                                {tags.length ? (
                                  <>
                                    <Text style={{ color: theme.muted, fontSize: 13 }}>Tags</Text>
                                    <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
                                      {tags.map((tag) => {
                                        const on = ranking?.tag_ids.includes(tag.id) ?? false;
                                        return (
                                          <Choice
                                            key={tag.id}
                                            theme={theme}
                                            label={tag.name}
                                            selected={on}
                                            onPress={() =>
                                              void write(
                                                [
                                                  {
                                                    teamId: team.id,
                                                    patch: {
                                                      tag_ids: on
                                                        ? (ranking?.tag_ids ?? []).filter(
                                                            (id) => id !== tag.id,
                                                          )
                                                        : [...(ranking?.tag_ids ?? []), tag.id],
                                                    },
                                                  },
                                                ],
                                                `Tags saved for ${team.displayNumber}.`,
                                              )
                                            }
                                          />
                                        );
                                      })}
                                    </View>
                                  </>
                                ) : null}
                                {saving ? (
                                  <Text style={{ color: theme.muted, fontSize: 12 }}>Saving…</Text>
                                ) : null}
                              </>
                            ) : (
                              <Text style={{ color: theme.text, fontSize: 15 }}>
                                {ranking?.note || "No notes."}
                              </Text>
                            )}
                            <Button
                              theme={theme}
                              secondary
                              title="Open team profile"
                              onPress={() => goTeam(router, team.id)}
                            />
                          </View>
                        ) : null}
                      </>
                    )}
                  </DragRow>
                );
              })
            ) : (
              <Text style={{ color: theme.muted }}>
                {activeTags.length ? "No teams match these tags." : "No teams in this tier."}
              </Text>
            )}
          </View>
        );
      })}

      {canEdit ? (
        <Section theme={theme} title="Manage tiers and tags">
          {!canManage ? null : (
            <>
              <View style={{ flexDirection: "row", gap: 8 }}>
                <Choice
                  theme={theme}
                  label="Tiers"
                  selected={manage === "category"}
                  onPress={() => setManage(manage === "category" ? null : "category")}
                />
                <Choice
                  theme={theme}
                  label="Tags"
                  selected={manage === "tag"}
                  onPress={() => setManage(manage === "tag" ? null : "tag")}
                />
              </View>
              {manage ? (
                <Card theme={theme}>
                  {(manage === "category" ? categories : tags).map((item, index, list) => (
                    <View
                      key={item.id}
                      style={{ flexDirection: "row", alignItems: "center", gap: 8, minHeight: 52 }}
                    >
                      <View style={{ width: 14, height: 14, borderRadius: 7, backgroundColor: item.color }} />
                      <Text style={{ color: theme.text, flex: 1, fontSize: 16 }}>{item.name}</Text>
                      {manage === "category" ? (
                        <Choice
                          theme={theme}
                          label="↑"
                          selected={false}
                          onPress={() => index > 0 && void moveTier(item.id, -1)}
                        />
                      ) : null}
                      {manage === "category" ? (
                        <Choice
                          theme={theme}
                          label="↓"
                          selected={false}
                          onPress={() => index < list.length - 1 && void moveTier(item.id, 1)}
                        />
                      ) : null}
                      <Choice
                        theme={theme}
                        label="Delete"
                        selected={false}
                        onPress={() =>
                          manage === "category" ? confirmRemoveTier(item.id) : void removeTag(item.id)
                        }
                      />
                    </View>
                  ))}
                  <Input
                    theme={theme}
                    label={manage === "category" ? "New tier name" : "New tag name"}
                    value={newName}
                    onChangeText={setNewName}
                    maxLength={48}
                  />
                  <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
                    {META_COLORS.map((color) => (
                      <Pressable
                        key={color}
                        accessibilityRole="button"
                        accessibilityLabel={`Color ${color}`}
                        accessibilityState={{ selected: newColor === color }}
                        onPress={() => setNewColor(color)}
                        style={{
                          width: 48,
                          height: 48,
                          borderRadius: 24,
                          backgroundColor: color,
                          borderWidth: newColor === color ? 4 : 0,
                          borderColor: theme.text,
                        }}
                      />
                    ))}
                  </View>
                  <Button
                    theme={theme}
                    title={manage === "category" ? "Add tier" : "Add tag"}
                    disabled={!newName.trim() || busy === "meta" || !app.online}
                    onPress={() => {
                      void addMeta(manage);
                    }}
                  />
                </Card>
              ) : null}
            </>
          )}
        </Section>
      ) : null}

      <Section theme={theme} title="History">
        <Text style={{ color: theme.muted, fontSize: 14 }}>
          {(bundle.picklistHistory ?? []).length} recorded changes in {revisions.length} editing sessions.
        </Text>
        {bundle.picklistHistory === undefined ? (
          <Notice theme={theme}>History is not downloaded in this build.</Notice>
        ) : (
          <>
            <Button
              theme={theme}
              secondary
              title={historyOpen ? "Hide full history" : "View full history"}
              onPress={() => setHistoryOpen((value) => !value)}
            />
            {historyOpen ? (
              <>
                {revisions.slice(0, historyLimit).map((revision, index) => {
                  const teamsTouched = new Set(revision.changes.map((change) => change.team_id)).size;
                  const open = openRevision === revision.id;
                  const editor =
                    (revision.actorUserId && bundle.profiles?.[revision.actorUserId]) || "Unknown member";
                  return (
                    <Card key={revision.id} theme={theme}>
                      <Text style={{ color: theme.text, fontWeight: "700" }}>
                        {revision.changes.length} edit{revision.changes.length === 1 ? "" : "s"} ·{" "}
                        {teamsTouched} team{teamsTouched === 1 ? "" : "s"}
                      </Text>
                      <Text style={{ color: theme.muted, fontSize: 13 }}>
                        {editor} · {shortDateTime(revision.createdAt)}
                      </Text>
                      <View style={{ flexDirection: "row", gap: 8 }}>
                        <Choice
                          theme={theme}
                          label={open ? "Hide edits" : "View edits"}
                          selected={open}
                          onPress={() => setOpenRevision(open ? null : revision.id)}
                        />
                        {canEdit ? (
                          <Choice
                            theme={theme}
                            label="Restore version"
                            selected={false}
                            onPress={() => void restore(index)}
                          />
                        ) : null}
                      </View>
                      {open
                        ? revision.changes.map((change) => (
                            <Text key={change.id} style={{ color: theme.text, fontSize: 14 }}>
                              {nameOf(change.team_id)} — {describeChange(change, categoryName, tagName)}
                            </Text>
                          ))
                        : null}
                    </Card>
                  );
                })}
                {revisions.length > historyLimit ? (
                  <Button
                    theme={theme}
                    secondary
                    title="Show older sessions"
                    onPress={() => setHistoryLimit((value) => value + 15)}
                  />
                ) : null}
              </>
            ) : null}
          </>
        )}
      </Section>
    </Screen>
  );
}

// ------------------------------------------------------------------ match strategy

function MatchStrategyView({ analysis, theme }: { analysis: Analysis; theme: Palette }) {
  const { wide } = useLayout();
  const router = useRouter();
  const app = useFeatureApp();
  const saved = useMemo(() => {
    const mine = (analysis.bundle.strategyDrawings ?? []).find((item) => item.user_id === app.viewer?.userId);
    return parseStrokes(mine?.strokes);
  }, [analysis.bundle.strategyDrawings, app.viewer?.userId]);
  const [strokes, setStrokes] = useState<DrawStroke[]>(saved);
  const [flipped, setFlipped] = useState(false);
  const [lineupOpen, setLineupOpen] = useState(false);
  const [savingDrawing, setSavingDrawing] = useState(false);
  const [drawingNotice, setDrawingNotice] = useState<{ text: string; error: boolean } | null>(null);
  const [dirtyDrawing, setDirtyDrawing] = useState(false);
  const [pendingUpload, setPendingUpload] = useState(false);
  const [draftLoaded, setDraftLoaded] = useState(false);
  const dirtyRef = useRef(false);
  const strokingRef = useRef(false);
  const latestSketch = useRef<DrawStroke[]>(saved);
  const sketchRevision = useRef(0);
  const draftWrites = useRef(Promise.resolve());
  const draftKey = `strategy-sketch:${analysis.bundle.event.id}:${app.viewer?.userId}`;
  useEffect(() => {
    let active = true;
    // Event/user changed: never carry the previous event's strokes or dirty flag across the boundary.
    dirtyRef.current = false;
    sketchRevision.current += 1;
    setDraftLoaded(false);
    setDirtyDrawing(false);
    setDrawingNotice(null);
    setPendingUpload(false);
    latestSketch.current = parseStrokes(
      (analysis.bundle.strategyDrawings ?? []).find((item) => item.user_id === app.viewer?.userId)?.strokes,
    );
    setStrokes(latestSketch.current);
    void getValue<DrawStroke[]>(analysis.bundle.scope, "working-sketch", draftKey).then((draft) => {
      if (!active) return;
      if (draft) {
        latestSketch.current = parseStrokes(draft);
        setStrokes(latestSketch.current);
        setDirtyDrawing(true);
        dirtyRef.current = true;
      }
      setDraftLoaded(true);
    });
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [analysis.bundle.scope, draftKey]);
  useEffect(() => {
    if (draftLoaded && !dirtyRef.current) {
      latestSketch.current = saved;
      setStrokes(saved);
    }
  }, [saved, draftLoaded]);
  function persistSketch(next: DrawStroke[]) {
    const scope = analysis.bundle.scope;
    draftWrites.current = draftWrites.current
      .catch(() => {})
      .then(() => putValue(scope, "working-sketch", draftKey, next));
    void draftWrites.current.catch((error) =>
      setDrawingNotice({ text: `Could not retain this sketch: ${friendlyError(error)}`, error: true }),
    );
  }
  function changeSketch(next: DrawStroke[]) {
    sketchRevision.current += 1;
    dirtyRef.current = true;
    latestSketch.current = next;
    setStrokes(next);
    setDirtyDrawing(true);
    setDrawingNotice(null);
    // While a finger is down the canvas reports every pan update; persist once when the stroke ends.
    if (!strokingRef.current) persistSketch(next);
  }
  function drawingChange(active: boolean) {
    strokingRef.current = active;
    setDrawing(active);
    if (!active && dirtyRef.current) persistSketch(latestSketch.current);
  }
  const writeDrawing = app.saveStrategyDrawing;
  async function saveDrawing() {
    if (!writeDrawing) return;
    setSavingDrawing(true);
    setDrawingNotice(null);
    const revision = sketchRevision.current;
    try {
      await writeDrawing(strokes);
      await draftWrites.current;
      if (revision === sketchRevision.current) {
        await removeValue(analysis.bundle.scope, "working-sketch", draftKey);
        dirtyRef.current = false;
        setDirtyDrawing(false);
      }
      // The context resolves once the drawing is safe on this device; ask the queue whether the upload finished.
      const waiting =
        analysis.bundle.scope && !app.viewer?.demo
          ? (await drawingQueue(analysis.bundle.scope).pending()).some(
              (item) => item.event_id === analysis.bundle.event.id,
            )
          : false;
      setPendingUpload(waiting);
      setDrawingNotice({
        text: waiting
          ? "Drawing saved on this device. It will upload when the connection allows."
          : "Drawing saved.",
        error: false,
      });
    } catch (error) {
      setDrawingNotice({ text: friendlyError(error, "Could not save the drawing."), error: true });
    } finally {
      setSavingDrawing(false);
    }
  }
  const stats = useStatsByTeam(analysis, "auto");
  const [now, setNow] = useState(Date.now);
  const [observedAt, setObservedAt] = useState<Record<string, number>>({});
  const previousStatuses = useRef(new Map(analysis.bundle.matches.map((match) => [match.id, match.status])));
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 30000);
    return () => clearInterval(timer);
  }, []);
  useEffect(() => {
    const newlyPlayed = analysis.bundle.matches.filter(
      (match) => match.status === "played" && previousStatuses.current.get(match.id) !== "played",
    );
    if (newlyPlayed.length)
      setObservedAt((current) => ({
        ...current,
        ...Object.fromEntries(newlyPlayed.map((match) => [match.id, Date.now()])),
      }));
    previousStatuses.current = new Map(analysis.bundle.matches.map((match) => [match.id, match.status]));
  }, [analysis.bundle.matches]);
  const matches = useMemo(
    () => strategyMatchOrder(analysis.bundle.matches, observedAt, now),
    [analysis.bundle.matches, observedAt, now],
  );
  const [matchId, setMatchId] = useState<string | null>(matches[0]?.id ?? null);
  const [query, setQuery] = useState("");
  const [manual, setManual] = useState<string[]>(() => {
    const first = matches[0];
    return [0, 1, 2]
      .map((index) => analysis.teamsById.get(first?.red_teams[index] ?? "")?.displayNumber ?? "")
      .concat(
        [0, 1, 2].map((index) => analysis.teamsById.get(first?.blue_teams[index] ?? "")?.displayNumber ?? ""),
      );
  });
  const [overrides, setOverrides] = useState<string[] | null>(null);
  const [error, setError] = useState("");
  const [drawing, setDrawing] = useState(false);

  const selected = matches.find((match) => match.id === matchId);
  const label = (match: Match) => matchLabel(match);
  const lineup = (match: Match) =>
    `${match.red_teams.map((id) => analysis.teamsById.get(id)?.displayNumber ?? "—").join(" ")} vs ${match.blue_teams.map((id) => analysis.teamsById.get(id)?.displayNumber ?? "—").join(" ")}`;
  const results = matches.filter((match) =>
    `${label(match)} ${lineup(match)}`.toLowerCase().includes(query.trim().toLowerCase()),
  );

  const slotIds = (match: Match | undefined) =>
    [0, 1, 2].map((i) => match?.red_teams[i] ?? "").concat([0, 1, 2].map((i) => match?.blue_teams[i] ?? ""));
  const effective = overrides ?? slotIds(selected);

  function chooseMatch(match: Match) {
    setMatchId(match.id);
    setOverrides(null);
    setError("");
    setManual(slotIds(match).map((id) => analysis.teamsById.get(id)?.displayNumber ?? ""));
  }
  function applyLineup() {
    const byLabel = new Map<string, Team>();
    for (const team of analysis.bundle.teams) {
      byLabel.set(String(team.number).toLowerCase(), team);
      byLabel.set(team.displayNumber.toLowerCase(), team);
    }
    const picked: string[] = [];
    for (const input of manual) {
      const team = byLabel.get(input.trim().toLowerCase());
      if (!team) {
        setError(`Team ${input.trim() || "—"} is not in this event.`);
        return;
      }
      picked.push(team.id);
    }
    if (new Set(picked).size !== picked.length) {
      setError("Each robot in the lineup must be different.");
      return;
    }
    setError("");
    setOverrides(picked);
  }

  const alliance = (name: "Red" | "Blue", ids: string[]) => {
    const teams = ids.map((id) => analysis.teamsById.get(id)).filter((team): team is Team => Boolean(team));
    const { phases } = analysis.season.stats.alliance;
    const scouted = teams.some((team) => (stats.get(team.id)?.matches ?? 0) > 0);
    // A dash, not zero: nobody scouted is not the same as scoring nothing.
    const total = (id: string) =>
      scouted
        ? formatStat(
            teams.reduce((sum, team) => sum + ((stats.get(team.id) ?? analysis.noStats)[id] ?? 0), 0),
          )
        : "—";
    return (
      <Card theme={theme} style={{ gap: 4, flex: wide ? 1 : undefined }}>
        <Text
          accessibilityRole="header"
          style={{ color: name === "Red" ? theme.red : theme.blue, fontSize: 20, fontFamily: DISPLAY_BOLD }}
        >
          {name} alliance{teams.length < 3 ? ` · ${teams.length} of 3 teams` : ""}
        </Text>
        <View style={{ flexDirection: "row", gap: 12, paddingBottom: 8 }}>
          {phases.map((phase) => (
            <View
              key={phase.label}
              accessible
              accessibilityLabel={`${name} ${phase.label} average ${total(phase.avg)}, peak ${total(phase.peak)}`}
              style={{ flex: 1 }}
            >
              <Text style={{ color: theme.text, fontSize: 30, lineHeight: 36, fontFamily: DISPLAY_BOLD }}>
                {total(phase.avg)}
              </Text>
              <Text style={{ color: theme.muted, fontSize: 13 }}>
                {phase.label} average{scouted ? ` · peak ${total(phase.peak)}` : ""}
              </Text>
            </View>
          ))}
        </View>
        {teams.map((team) => {
          const value = stats.get(team.id) ?? analysis.noStats;
          const basis = analysis.playedQualification.has(team.id) ? "competitive" : "practice";
          return (
            <Pressable
              key={team.id}
              accessibilityRole="button"
              accessibilityLabel={`Open team ${team.displayNumber}`}
              onPress={() => goTeam(router, team.id)}
              style={{
                minHeight: 60,
                flexDirection: "row",
                alignItems: "center",
                gap: 12,
                borderTopWidth: 1,
                borderColor: theme.line,
              }}
            >
              <TeamTag
                theme={theme}
                label={team.displayNumber}
                alliance={name === "Red" ? "red" : "blue"}
                size="md"
                style={{ width: 80 }}
              />
              <View style={{ flex: 1, gap: 2 }}>
                <Text numberOfLines={1} style={{ color: theme.text, fontWeight: "600", fontSize: 16 }}>
                  {team.name}
                </Text>
                <Text style={{ color: theme.muted, fontSize: 13 }}>
                  {value.matches
                    ? `${phases.map((phase) => `${phase.label} ${formatStat(value[phase.avg])}`).join(" · ")} · ${value.matches} match${value.matches === 1 ? "" : "es"}${basis === "practice" ? " (practice)" : ""}`
                    : "Not scouted yet"}
                </Text>
              </View>
            </Pressable>
          );
        })}
      </Card>
    );
  };

  return (
    <Screen theme={theme} scrollEnabled={!drawing}>
      <SourceNotice theme={theme} analysis={analysis} />
      {matches.length > 10 ? (
        <TextInput
          accessibilityLabel="Find a match or team"
          value={query}
          onChangeText={setQuery}
          placeholder="Find a match or team"
          placeholderTextColor={theme.muted}
          autoCorrect={false}
          autoCapitalize="none"
          style={{
            minHeight: 48,
            borderWidth: 1,
            borderRadius: 12,
            paddingHorizontal: 14,
            fontSize: 16,
            color: theme.text,
            backgroundColor: theme.surface,
            borderColor: theme.line,
          }}
        />
      ) : null}
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={{ gap: 8 }}
        style={{ flexGrow: 0 }}
      >
        {results.map((match) => (
          <Choice
            key={match.id}
            theme={theme}
            label={`${label(match)}${match.status === "played" ? " ✓" : ""}`}
            selected={selected?.id === match.id && !overrides}
            onPress={() => chooseMatch(match)}
          />
        ))}
      </ScrollView>
      {!matches.length ? <Notice theme={theme}>No matches are downloaded for this event.</Notice> : null}

      {draftLoaded ? (
        <>
          <Pressable
            accessibilityRole="button"
            accessibilityState={{ expanded: lineupOpen || Boolean(overrides) }}
            onPress={() => setLineupOpen((open) => !open)}
            style={{
              minHeight: 48,
              flexDirection: "row",
              alignItems: "center",
              justifyContent: "space-between",
            }}
          >
            <Text style={{ color: theme.tint, fontWeight: "700", fontSize: 15 }}>
              {overrides ? "Custom lineup" : "Edit lineup"}
            </Text>
            <View style={{ transform: [{ rotate: lineupOpen || overrides ? "-90deg" : "90deg" }] }}>
              <AppIcon name="chevron" color={theme.muted} size={18} />
            </View>
          </Pressable>
          {lineupOpen || overrides ? (
            <Section theme={theme}>
              <View style={{ flexDirection: "row", gap: 8 }}>
                {[0, 1, 2].map((i) => (
                  <TextInput
                    key={`r${i}`}
                    accessibilityLabel={`Red alliance team ${i + 1}`}
                    value={manual[i]}
                    onChangeText={(text) =>
                      setManual((current) =>
                        current.map((item, index) => (index === i ? text.replace(/[^0-9a-z]/gi, "") : item)),
                      )
                    }
                    maxLength={8}
                    placeholder={`R${i + 1}`}
                    placeholderTextColor={theme.muted}
                    autoCapitalize="characters"
                    style={{
                      flex: 1,
                      minHeight: 52,
                      borderWidth: 2,
                      borderColor: theme.red,
                      borderRadius: 12,
                      textAlign: "center",
                      color: theme.text,
                      backgroundColor: theme.surface,
                      fontSize: 17,
                    }}
                  />
                ))}
              </View>
              <View style={{ flexDirection: "row", gap: 8 }}>
                {[3, 4, 5].map((i) => (
                  <TextInput
                    key={`b${i}`}
                    accessibilityLabel={`Blue alliance team ${i - 2}`}
                    value={manual[i]}
                    onChangeText={(text) =>
                      setManual((current) =>
                        current.map((item, index) => (index === i ? text.replace(/[^0-9a-z]/gi, "") : item)),
                      )
                    }
                    maxLength={8}
                    placeholder={`B${i - 2}`}
                    placeholderTextColor={theme.muted}
                    autoCapitalize="characters"
                    style={{
                      flex: 1,
                      minHeight: 52,
                      borderWidth: 2,
                      borderColor: theme.blue,
                      borderRadius: 12,
                      textAlign: "center",
                      color: theme.text,
                      backgroundColor: theme.surface,
                      fontSize: 17,
                    }}
                  />
                ))}
              </View>
              {error ? (
                <Notice theme={theme} tone="danger">
                  {error}
                </Notice>
              ) : null}
              <View style={{ flexDirection: "row", gap: 10 }}>
                <Button theme={theme} title="Use lineup" onPress={applyLineup} style={{ flex: 1 }} />
                {overrides ? (
                  <Button
                    theme={theme}
                    secondary
                    title="Use scheduled"
                    onPress={() => {
                      setOverrides(null);
                      setError("");
                      setManual(
                        slotIds(selected).map((id) => analysis.teamsById.get(id)?.displayNumber ?? ""),
                      );
                    }}
                    style={{ flex: 1 }}
                  />
                ) : null}
              </View>
            </Section>
          ) : null}
          <View style={{ flexDirection: wide ? "row" : "column", gap: 12 }}>
            {alliance("Red", effective.slice(0, 3).filter(Boolean))}
            {alliance("Blue", effective.slice(3).filter(Boolean))}
          </View>

          <Section theme={theme} title="Strategy drawing">
            <StrategyCanvas
              theme={theme}
              strokes={strokes}
              flipped={flipped}
              onChange={changeSketch}
              fieldArt={FIELD_ART[analysis.season.fieldArt.file]}
              onDrawingChange={drawingChange}
            />
            <View style={{ flexDirection: "row", gap: 10 }}>
              <Button
                theme={theme}
                secondary
                title={flipped ? "Alliance view: flipped" : "Flip alliance view"}
                onPress={() => setFlipped((value) => !value)}
                style={{ flex: 1 }}
              />
              <Button
                theme={theme}
                title={savingDrawing ? "Saving…" : dirtyDrawing ? "Save drawing" : "Saved"}
                disabled={!writeDrawing || savingDrawing || !dirtyDrawing}
                onPress={() => {
                  void saveDrawing();
                }}
                style={{ flex: 1 }}
              />
            </View>
            {!app.online ? (
              <Notice theme={theme}>Offline · will upload when connected</Notice>
            ) : pendingUpload ? (
              <Notice theme={theme} tone="warning">
                Waiting to upload
              </Notice>
            ) : null}
            {drawingNotice ? (
              <Notice theme={theme} tone={drawingNotice.error ? "danger" : "success"}>
                {drawingNotice.text}
              </Notice>
            ) : null}
          </Section>
        </>
      ) : null}
    </Screen>
  );
}

// ------------------------------------------------------------------ payload display

const LABELS: Record<string, string> = {
  ...Object.fromEntries(PRE_SCOUT_TEXT_FIELDS.map((field) => [field.id, field.label])),
  ...Object.fromEntries(Object.values(PIT_TEXT_FIELDS).map((field) => [field.id, field.label])),
  average_pieces: "Average game pieces scored",
  driver_experience: "Driver experience",
  operator_experience: "Operator experience",
  drivetrain_length: "Drivetrain length (in)",
  drivetrain_width: "Drivetrain width (in)",
  dimensions: "Drivetrain dimensions",
  robot_weight: "Robot weight (lb)",
  hopper_capacity: "Maximum hopper capacity (fuel)",
  traversal: "Traversal",
  auto_routines_notes: "Auton notes",
};
const titleCase = (key: string) => key.replace(/_/g, " ").replace(/\b\w/g, (letter) => letter.toUpperCase());

function PayloadList({ theme, payload }: { theme: Palette; payload: Record<string, unknown> }) {
  const drawing = typeof payload.auto_routines_drawing === "string" ? payload.auto_routines_drawing : "";
  const entries = Object.entries(payload).filter(
    ([key, value]) =>
      key !== "auto_routines_drawing" && value !== null && value !== undefined && value !== "",
  );
  return (
    <View style={{ gap: 8 }}>
      {entries.map(([key, value]) => (
        <View key={key} style={{ gap: 2 }}>
          <Text style={{ color: theme.muted, fontSize: 13, fontWeight: "600" }}>
            {LABELS[key] ?? titleCase(key)}
          </Text>
          <Text style={{ color: theme.text, fontSize: 15, lineHeight: 21 }}>
            {typeof value === "object"
              ? JSON.stringify(value)
              : key === "traversal" &&
                  typeof value === "string" &&
                  /^(bump|trench)(,(bump|trench))?$/.test(value)
                ? value
                    .split(",")
                    .map((item) => item[0].toUpperCase() + item.slice(1))
                    .join(", ")
                : String(value)}
          </Text>
        </View>
      ))}
      {drawing.includes("<svg") ? (
        <View style={{ gap: 4 }}>
          <Text style={{ color: theme.muted, fontSize: 13, fontWeight: "600" }}>Autonomous routes</Text>
          <View
            style={{
              aspectRatio: 1380 / 674,
              borderRadius: 12,
              overflow: "hidden",
              backgroundColor: theme.panel,
            }}
          >
            <SvgXml xml={drawing} width="100%" height="100%" />
          </View>
        </View>
      ) : null}
      {!entries.length && !drawing ? (
        <Text style={{ color: theme.muted }}>No field values were saved.</Text>
      ) : null}
    </View>
  );
}

// ------------------------------------------------------------------ team profile

export function TeamProfileScreen({ teamId }: { teamId: string }) {
  const { wide } = useLayout();
  const app = useFeatureApp();
  const { theme } = app;
  const router = useRouter();
  const analysis = useAnalysis();
  const [scope, setScope] = useState<"competitive" | "practice" | "all">("competitive");
  const [openMatch, setOpenMatch] = useState<string | null>(null);
  const [photoIndex, setPhotoIndex] = useState(0);
  const [editRobot, setEditRobot] = useState(false);
  const [robotNotice, setRobotNotice] = useState<{ text: string; error: boolean } | null>(null);
  const [sourceBusy, setSourceBusy] = useState<string | null>(null);
  const [sourceNotice, setSourceNotice] = useState<{ text: string; error: boolean } | null>(null);
  const [chartMetrics, setChartMetrics] = useState<string[] | null>(null);
  if (!analysis) return <NoEvent theme={theme} />;
  const { season } = analysis;
  const shownMetrics = chartMetrics ?? season.stats.timeline.defaultSeries;
  const team = analysis.teamsById.get(teamId);
  if (!team)
    return (
      <Screen theme={theme}>
        <Notice theme={theme} tone="warning">
          That team is not part of the downloaded event.
        </Notice>
      </Screen>
    );

  const value = teamStats(analysis, teamId, "competitive");
  const mine = matchEntries(analysis).filter((entry) => entry.team_id === teamId);
  const sources = analysis.bundle.reportSources.filter((source) => source.team_id === teamId);

  // Timeline: scheduled matches the team plays, then manual reports with no scheduled slot.
  type Slot = {
    key: string;
    label: string;
    short: string;
    type: string;
    alliance: "red" | "blue" | null;
    status: string;
    order: number;
    reports: NativeEntry[];
    outcome?: "win" | "loss" | "tie" | "pending";
    score?: string;
  };
  const slots: Slot[] = [];
  const byKey = new Map<string, NativeEntry[]>();
  mine.forEach((entry, index) => {
    const key = matchReportKey(entry, index);
    byKey.set(key, [...(byKey.get(key) ?? []), entry]);
  });
  for (const match of analysis.bundle.matches.filter((item) =>
    [...item.red_teams, ...item.blue_teams].includes(teamId),
  )) {
    const key = `scheduled:${match.id}`;
    const result = matchOutcome(match as ScoredMatch, teamId);
    slots.push({
      key,
      label: matchLabel(match),
      short: shortMatchLabel(match),
      type: match.match_type,
      alliance: match.red_teams.includes(teamId) ? "red" : "blue",
      status: match.status,
      order: 0,
      reports: byKey.get(key) ?? [],
      outcome: result.outcome,
      score: result.score,
    });
    byKey.delete(key);
  }
  slots.sort(
    (a, b) =>
      analysis.matchesById.size &&
      compareMatches(
        analysis.bundle.matches.find((match) => `scheduled:${match.id}` === a.key) ?? {
          match_number: 0,
          match_type: a.type,
        },
        analysis.bundle.matches.find((match) => `scheduled:${match.id}` === b.key) ?? {
          match_number: 0,
          match_type: b.type,
        },
      ),
  );
  for (const [key, reports] of byKey) {
    const manual = asRecord(reports[0].payload.manual_match);
    const stage = typeof manual.stage === "string" ? manual.stage.trim().toLowerCase() : "other";
    slots.push({
      key,
      label: manualMatchLabel(manual),
      short: manualMatchLabel(manual)
        .replace("Qualification ", "Q")
        .replace("Practice ", "P")
        .replace("Semifinal ", "SF")
        .replace("Final ", "F"),
      type:
        stage === "qualification" || stage === "practice"
          ? stage
          : ["quarterfinal", "semifinal", "final", "playoff"].includes(stage)
            ? "playoff"
            : "other",
      alliance: manual.alliance === "blue" ? "blue" : manual.alliance === "red" ? "red" : null,
      status: "manual",
      order: 1,
      reports,
    });
  }
  const round = (slot: Slot) =>
    slot.type === "practice"
      ? 0
      : slot.type === "qualification"
        ? 1
        : slot.label.startsWith("Semifinal")
          ? 3
          : slot.label.startsWith("Final")
            ? 4
            : slot.label.startsWith("Tiebreaker")
              ? 5
              : slot.type === "playoff"
                ? 2
                : 6;
  slots.sort((a, b) => round(a) - round(b) || a.label.localeCompare(b.label, undefined, { numeric: true }));
  const visibleSlots = slots.filter(
    (slot) =>
      scope === "all" ||
      (scope === "practice"
        ? slot.type === "practice"
        : slot.type === "qualification" || slot.type === "playoff"),
  );
  const timelineMetrics = season.stats.timeline.series;
  /** The counted reports of a match combined; null when nobody scouted it. */
  const slotValues = (slot: Slot) => {
    const reports = selectedMatchReportEntries(slot.reports, sources);
    return reports.length
      ? combineReports(
          season,
          reports.map((report) => report.payload),
        )
      : null;
  };

  const entriesFor = (kind: "pit" | "pre_scout") =>
    eventEntries(analysis.bundle, app.records).filter(
      (entry) => entry.entry_type === kind && entry.team_id === teamId && entry.status === "submitted",
    );
  const pit = entriesFor("pit");
  const pre = entriesFor("pre_scout");
  const localPhotos = app.photos.filter((photo) => photo.team_id === teamId);
  const localPhotoIds = new Set(localPhotos.map((photo) => photo.id));
  // An uploaded photo is both on this phone and in the bundle under the same id; show it once (like app/photos.tsx).
  const photos = [
    ...localPhotos.map((photo) => ({
      id: photo.id,
      uri: photo.localUri,
      pending: photo.status !== "synced",
    })),
    ...analysis.bundle.photos
      .filter(
        (photo) =>
          photo.team_id === teamId && !localPhotoIds.has(photo.id) && (photo.signedUrl || photo.localUri),
      )
      .map((photo) => ({ id: photo.id, uri: (photo.localUri ?? photo.signedUrl)!, pending: false })),
  ];
  const scoredMatches = analysis.bundle.matches.filter((match) =>
    [...match.red_teams, ...match.blue_teams].includes(teamId),
  ) as ScoredMatch[];
  const playedMatches = scoredMatches.filter(
    (match) => match.status === "played" && match.match_type !== "practice",
  );
  const record = teamRecord(scoredMatches, teamId);
  const tbaTeam = officialForTeam(analysis.bundle.official, team.number, team.displayNumber);
  const robot = analysis.bundle.robotProfiles[teamId];
  const current = photos[Math.min(photoIndex, Math.max(0, photos.length - 1))];
  const drivetrain = typeof robot?.drivetrain_type === "string" ? robot.drivetrain_type : null;
  const shooter = typeof robot?.shooter_type === "string" ? robot.shooter_type : null;
  // Any organization member may edit; the server route and database policy are the real gate.
  const canEditRobot = typeof app.saveRobotProfile === "function" && Boolean(app.viewer);
  async function saveRobot(next: { drivetrain_type: string | null; shooter_type: string | null }) {
    if (!app.saveRobotProfile) return;
    setRobotNotice(null);
    try {
      await app.saveRobotProfile(teamId, next);
      setRobotNotice({ text: "Robot profile saved.", error: false });
    } catch (error) {
      setRobotNotice({ text: friendlyError(error, "Could not save the robot profile."), error: true });
    }
  }

  const tiles: { label: string; value: string; detail: string }[] = [
    {
      label: "Scouted matches",
      value: String(value.matches),
      detail: value.entries ? `${value.entries} report${value.entries === 1 ? "" : "s"}` : "",
    },
    ...season.stats.appTiles(value),
    {
      label: "TBA rank",
      value: tbaTeam.rank ? `#${tbaTeam.rank}` : "—",
      detail: tbaTeam.record
        ? `${tbaTeam.record} record${tbaTeam.opr !== null ? ` · OPR ${formatStat(tbaTeam.opr)}` : ""}`
        : analysis.bundle.official?.apiError
          ? "Not available"
          : "Not published",
    },
    {
      label: "Official record",
      value: `${record.wins}-${record.losses}-${record.ties}`,
      detail: "Wins, losses, ties",
    },
    ...season.stats.officialTiles(
      season.stats.officialStats({ matches: playedMatches, teamId, sort: tbaTeam.sort }),
    ),
  ];

  return (
    <Screen theme={theme}>
      <View
        accessible
        accessibilityRole="header"
        accessibilityLabel={`Team ${team.displayNumber}, ${team.name}`}
        style={{ flexDirection: "row", alignItems: "center", gap: 14 }}
      >
        <TeamTag theme={theme} label={team.displayNumber} size="lg" />
        <Text
          numberOfLines={2}
          style={{ flex: 1, color: theme.text, fontSize: 28, lineHeight: 32, fontFamily: DISPLAY_BOLD }}
        >
          {team.name}
        </Text>
      </View>
      {team.displayNumber !== String(team.number) ? (
        <Text style={{ color: theme.muted }}>Team {team.number}</Text>
      ) : null}

      {current ? (
        <View style={{ gap: 8 }}>
          <PhotoPager
            theme={theme}
            photos={photos}
            label={`Team ${team.displayNumber} robot photo`}
            index={photoIndex}
            onIndex={setPhotoIndex}
          />
          {current.pending ? <Badge theme={theme} tone="warning" text="Photo not uploaded yet" /> : null}
        </View>
      ) : null}

      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 10 }}>
        {tiles.map((tile) => (
          <Card
            key={tile.label}
            theme={theme}
            style={{ flexBasis: wide ? "22%" : "45%", flexGrow: 1, padding: 14, gap: 2 }}
          >
            <Text style={{ color: theme.muted, fontSize: 12, fontWeight: "600" }}>{tile.label}</Text>
            <Text style={{ color: theme.text, fontSize: 24, lineHeight: 30, fontFamily: DISPLAY_BOLD }}>
              {tile.value}
            </Text>
            {tile.detail ? <Text style={{ color: theme.muted, fontSize: 12 }}>{tile.detail}</Text> : null}
          </Card>
        ))}
      </View>

      <SourceNotice theme={theme} analysis={analysis} />

      <Section theme={theme} title="Robot">
        <Card theme={theme}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
            {[
              ["Drivetrain", drivetrain],
              [season.robotMechanism.label, shooter],
            ].map(([label, current]) => (
              <View key={label} style={{ flex: 1, gap: 2 }}>
                <Text style={{ color: theme.muted, fontSize: 12, fontWeight: "600" }}>{label}</Text>
                <Text style={{ color: current ? theme.text : theme.muted, fontSize: 16, fontWeight: "600" }}>
                  {current ?? "Unknown"}
                </Text>
              </View>
            ))}
            {canEditRobot ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={editRobot ? "Finish editing robot" : "Edit robot"}
                accessibilityState={{ expanded: editRobot }}
                onPress={() => setEditRobot((open) => !open)}
                style={({ pressed }) => ({
                  minHeight: 44,
                  paddingHorizontal: 16,
                  borderRadius: 12,
                  justifyContent: "center",
                  backgroundColor: theme.panel,
                  opacity: pressed ? 0.8 : 1,
                })}
              >
                <Text style={{ color: theme.text, fontWeight: "700", fontSize: 15 }}>
                  {editRobot ? "Done" : "Edit"}
                </Text>
              </Pressable>
            ) : null}
          </View>
          {canEditRobot && editRobot ? (
            <>
              <Text style={{ color: theme.text, fontWeight: "600" }}>Drivetrain</Text>
              <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
                {["", ...DRIVETRAINS].map((option) => (
                  <Choice
                    key={option || "unknown"}
                    theme={theme}
                    label={option || "Unknown"}
                    selected={(drivetrain ?? "") === option}
                    onPress={() => void saveRobot({ drivetrain_type: option || null, shooter_type: shooter })}
                  />
                ))}
              </View>
              <Text style={{ color: theme.text, fontWeight: "600" }}>{season.robotMechanism.label}</Text>
              <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
                {["", ...season.robotMechanism.options].map((option) => (
                  <Choice
                    key={option || "unknown"}
                    theme={theme}
                    label={option || "Unknown"}
                    selected={(shooter ?? "") === option}
                    onPress={() =>
                      void saveRobot({ drivetrain_type: drivetrain, shooter_type: option || null })
                    }
                  />
                ))}
              </View>
              {robotNotice ? (
                <Notice theme={theme} tone={robotNotice.error ? "danger" : "success"}>
                  {robotNotice.text}
                </Notice>
              ) : null}
            </>
          ) : null}
        </Card>
      </Section>

      <Section theme={theme} title="Match timeline">
        <Tabs
          theme={theme}
          value={scope}
          onChange={(id) => {
            setScope(id as typeof scope);
            setOpenMatch(null);
          }}
          items={[
            { id: "competitive", label: "Qualifications + playoffs" },
            { id: "practice", label: "Practice" },
            { id: "all", label: "All" },
          ]}
        />
        <Text style={{ color: theme.muted }}>
          {visibleSlots.filter((slot) => slot.reports.length).length} / {visibleSlots.length} scouted
        </Text>
        {visibleSlots.some((slot) => slot.reports.length) ? (
          <>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              style={{ flexGrow: 0 }}
              contentContainerStyle={{ gap: 8 }}
            >
              {timelineMetrics.map((metric) => {
                const on = shownMetrics.includes(metric.id);
                return (
                  <Pressable
                    key={metric.id}
                    accessibilityRole="button"
                    accessibilityLabel={`${metric.label} line`}
                    accessibilityState={{ selected: on }}
                    onPress={() =>
                      setChartMetrics(
                        on
                          ? shownMetrics.length === 1
                            ? shownMetrics
                            : shownMetrics.filter((id) => id !== metric.id)
                          : [...shownMetrics, metric.id].slice(-4),
                      )
                    }
                    style={{
                      minHeight: 44,
                      paddingHorizontal: 14,
                      borderRadius: 12,
                      borderWidth: 1,
                      borderColor: on ? theme.muted : theme.line,
                      backgroundColor: on ? theme.surface : "transparent",
                      flexDirection: "row",
                      alignItems: "center",
                      gap: 8,
                    }}
                  >
                    <View
                      style={{
                        width: 10,
                        height: 10,
                        borderRadius: 5,
                        borderWidth: 2,
                        borderColor: metric.color,
                        backgroundColor: on ? metric.color : "transparent",
                      }}
                    />
                    <Text style={{ color: on ? theme.text : theme.muted, fontSize: 15, fontWeight: "600" }}>
                      {metric.label}
                    </Text>
                  </Pressable>
                );
              })}
            </ScrollView>
            <MetricChart
              theme={theme}
              labels={visibleSlots.map((slot) => slot.short)}
              series={timelineMetrics
                .filter((metric) => shownMetrics.includes(metric.id))
                .map((metric) => ({
                  label: metric.label,
                  color: metric.color,
                  values: visibleSlots.map((slot) => slotValues(slot)?.[metric.id] ?? null),
                }))}
            />
          </>
        ) : (
          <Text style={{ color: theme.muted }}>No submitted reports yet.</Text>
        )}
        {sourceNotice ? (
          <Notice theme={theme} tone={sourceNotice.error ? "danger" : "success"}>
            {sourceNotice.text}
          </Notice>
        ) : null}
        {visibleSlots.length ? (
          visibleSlots.map((slot) => {
            const selectedId = sources.find((source) => source.match_key === slot.key)?.selected_entry_id;
            const values = slotValues(slot);
            const open = openMatch === slot.key;
            return (
              <View
                key={slot.key}
                style={{
                  backgroundColor: theme.surface,
                  borderRadius: 14,
                  padding: 12,
                  gap: 6,
                  borderLeftWidth: 5,
                  borderLeftColor:
                    slot.alliance === "blue" ? theme.blue : slot.alliance === "red" ? theme.red : theme.line,
                }}
              >
                <Pressable
                  accessibilityRole="button"
                  accessibilityState={{ expanded: open }}
                  accessibilityLabel={`${slot.label}, ${slot.reports.length ? `${slot.reports.length} reports` : "missing"}`}
                  onPress={() => slot.reports.length && setOpenMatch(open ? null : slot.key)}
                  style={{ minHeight: 48, justifyContent: "center", gap: 2 }}
                >
                  <View
                    style={{
                      flexDirection: "row",
                      justifyContent: "space-between",
                      alignItems: "center",
                      gap: 8,
                    }}
                  >
                    <Text style={{ color: theme.text, fontWeight: "700", fontSize: 16, flex: 1 }}>
                      {slot.label}
                    </Text>
                    <Badge
                      theme={theme}
                      inline
                      tone={slot.reports.length ? "success" : "muted"}
                      text={slot.reports.length ? `Scouted · ${slot.reports.length}` : "Missing"}
                    />
                  </View>
                  <Text style={{ color: theme.muted, fontSize: 13 }}>
                    {slot.alliance ? `${slot.alliance === "red" ? "Red" : "Blue"} alliance · ` : ""}
                    {slot.outcome && slot.outcome !== "pending"
                      ? `${slot.outcome === "win" ? "Won" : slot.outcome === "loss" ? "Lost" : "Tied"} ${slot.score}`
                      : slot.status === "played"
                        ? "played"
                        : slot.status === "manual"
                          ? "manual report"
                          : slot.status}
                    {values ? ` · ${season.stats.timeline.line(values)}` : ""}
                  </Text>
                  {selectedId ? (
                    <Text style={{ color: theme.tint, fontSize: 12 }}>
                      Admin selected one report for this match.
                    </Text>
                  ) : null}
                </Pressable>
                {(() => {
                  const tbaKey = slot.key.startsWith("scheduled:")
                    ? analysis.matchesById.get(slot.key.slice("scheduled:".length))?.tba_match_key
                    : null;
                  if (!tbaKey || tbaKey.startsWith("manual_") || (!open && slot.reports.length)) return null;
                  return (
                    <Text
                      accessibilityRole="link"
                      onPress={() =>
                        void Linking.openURL(`https://www.thebluealliance.com/match/${tbaKey}`).catch(
                          () => undefined,
                        )
                      }
                      style={{ color: theme.tint, fontSize: 13, fontWeight: "600" }}
                    >
                      View on The Blue Alliance ↗
                    </Text>
                  );
                })()}
                {app.viewer?.role === "admin" && slot.reports.length > 1 ? (
                  <View style={{ gap: 6 }}>
                    <Text style={{ color: theme.muted, fontSize: 12, fontWeight: "600" }}>
                      Data source for this match
                    </Text>
                    <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
                      {[
                        { id: null as string | null, label: "Combined" },
                        ...slot.reports.map((report) => ({
                          id: report.id as string | null,
                          label: (analysis.bundle.profiles?.[report.scout_user_id] ?? "Scout").split(" ")[0],
                        })),
                      ].map((option) => (
                        <Choice
                          key={option.id ?? "combined"}
                          theme={theme}
                          label={option.label}
                          selected={(selectedId ?? null) === option.id}
                          onPress={() => {
                            if (sourceBusy || (selectedId ?? null) === option.id) return;
                            setSourceBusy(slot.key);
                            setSourceNotice(null);
                            app
                              .saveReportSource(teamId, slot.key, option.id)
                              .then(() =>
                                setSourceNotice({
                                  text: option.id ? "Selected report saved." : "Using combined reports.",
                                  error: false,
                                }),
                              )
                              .catch((error: unknown) =>
                                setSourceNotice({
                                  text: friendlyError(error, "Could not save the selected report."),
                                  error: true,
                                }),
                              )
                              .finally(() => setSourceBusy(null));
                          }}
                        />
                      ))}
                    </View>
                    {sourceBusy === slot.key ? (
                      <Text style={{ color: theme.muted, fontSize: 12 }}>Saving…</Text>
                    ) : null}
                  </View>
                ) : null}
                {open
                  ? slot.reports.map((report, index) => {
                      const payload = report.payload;
                      const reportStats = season.stats.reportValues(payload);
                      const issues = breakageIssues(payload);
                      const defended = Array.isArray(payload.defended_teams)
                        ? payload.defended_teams
                            .map((id) => analysis.teamsById.get(String(id))?.displayNumber ?? "?")
                            .join(", ")
                        : "";
                      return (
                        <View
                          key={report.id}
                          style={{ gap: 4, paddingTop: 8, borderTopWidth: 1, borderColor: theme.line }}
                        >
                          <Text style={{ color: theme.text, fontWeight: "600" }}>
                            Report {index + 1} of {slot.reports.length}
                            {analysis.bundle.profiles?.[report.scout_user_id]
                              ? ` · ${analysis.bundle.profiles[report.scout_user_id]}`
                              : ""}
                            {report.id === selectedId ? " · selected" : ""}
                          </Text>
                          {payload.no_show === true ? (
                            <Badge theme={theme} tone="danger" text="No show" />
                          ) : null}
                          <Text style={{ color: theme.text }}>
                            Start: {readableSpot(payload.starting_spot)}
                          </Text>
                          {season.report.phases.map((phase) => (
                            <Text key={phase.key} style={{ color: theme.text }}>
                              {phase.shortLabel} —{" "}
                              {phase.values
                                .map((item) => `${item.label.toLowerCase()} ${reportStats[item.stat]}`)
                                .join(" · ")}
                            </Text>
                          ))}
                          <Text style={{ color: theme.text }}>
                            Fouls {String(payload.fouls ?? 0)} · Defense{" "}
                            {payload.defense === true
                              ? `level ${String(payload.defense_level ?? "—")}/10${defended ? ` vs ${defended}` : ""}`
                              : "not played"}
                          </Text>
                          <Text style={{ color: issues.length ? theme.danger : theme.text }}>
                            Broken:{" "}
                            {issues.length
                              ? issues
                                  .map(
                                    (issue) =>
                                      `${issue.issue}${issue.timestamp ? ` (${issue.timestamp})` : ""}`,
                                  )
                                  .join(" · ")
                              : payload.robot_broke === true
                                ? "Yes"
                                : "No"}
                          </Text>
                          {typeof payload.comments === "string" && payload.comments.trim() ? (
                            <Text style={{ color: theme.text }}>“{payload.comments.trim()}”</Text>
                          ) : null}
                          <Button
                            theme={theme}
                            secondary
                            title="Open report"
                            onPress={() => router.push(`/submission/${report.id}` as never)}
                          />
                        </View>
                      );
                    })
                  : null}
              </View>
            );
          })
        ) : (
          <Text style={{ color: theme.muted }}>
            No matches have been published for this team in this view.
          </Text>
        )}
      </Section>

      <Section theme={theme} title="Scouting research">
        {[
          { title: "Pit scouting", list: pit },
          { title: "Pre-scouting", list: pre },
        ].map((group) => (
          <Card key={group.title} theme={theme}>
            <Text style={{ color: theme.text, fontSize: 17, fontWeight: "700" }}>{group.title}</Text>
            {group.list.length ? (
              group.list.map((entry) => (
                <View
                  key={entry.id}
                  style={{ gap: 8, paddingVertical: 6, borderTopWidth: 1, borderColor: theme.line }}
                >
                  <Text style={{ color: theme.muted, fontSize: 13 }}>
                    {analysis.bundle.profiles?.[entry.scout_user_id]
                      ? `${analysis.bundle.profiles[entry.scout_user_id]} · `
                      : ""}
                    {entry.status === "submitted"
                      ? entry.submitted_at
                        ? shortDateTime(entry.submitted_at)
                        : "Submitted"
                      : "Draft"}
                  </Text>
                  <PayloadList theme={theme} payload={entry.payload} />
                  <Button
                    theme={theme}
                    secondary
                    title="Open report"
                    onPress={() => router.push(`/submission/${entry.id}` as never)}
                  />
                </View>
              ))
            ) : (
              <Text style={{ color: theme.muted }}>Not scouted yet.</Text>
            )}
          </Card>
        ))}
      </Section>
    </Screen>
  );
}

// ------------------------------------------------------------------ entry point

export function StrategyScreen({ mode }: { mode: "summary" | "compare" | "picklist" | "strategy" }) {
  const { theme } = useFeatureApp();
  const analysis = useAnalysis();
  if (!analysis) return <NoEvent theme={theme} />;
  if (mode === "compare") return <CompareView analysis={analysis} theme={theme} />;
  if (mode === "picklist") return <PicklistView analysis={analysis} theme={theme} />;
  if (mode === "strategy")
    return (
      <MatchStrategyView
        key={`${analysis.bundle.scope}:${analysis.bundle.event.id}`}
        analysis={analysis}
        theme={theme}
      />
    );
  return <SummaryView analysis={analysis} theme={theme} />;
}

export default StrategyScreen;
