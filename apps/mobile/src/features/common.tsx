import React, { createContext, useEffect, useMemo, useRef, useState } from "react";
import { Platform, Pressable, StyleSheet, View } from "react-native";
import { useLayout } from "../components/layout";
import { Text, TextInput } from "../components/AppText";
import type { FeatureContext, Match, Palette, Team } from "../core/types";
import { useApp } from "../core/context";
import { TeamTag } from "../components/ui";
import { Screen as AppScreen } from "../components/Screen";

export type PicklistHistoryRow = {
  id: string;
  team_id: string;
  actor_user_id: string | null;
  action: "baseline" | "created" | "updated" | "deleted";
  before_state: Record<string, unknown> | null;
  after_state: Record<string, unknown> | null;
  created_at: string;
};
/** Raw TBA-derived match fields that Codex is adding to core Match. Optional until then. */
export type ScoredMatch = Match & {
  red_score?: number | null;
  blue_score?: number | null;
  tba_score_breakdown?: Record<string, unknown> | null;
  actual_at?: string | null;
};
/** Bundle fields and context writers that may not exist in core yet; every use checks for presence. */
export type BundleExtras = {
  picklistHistory?: PicklistHistoryRow[];
  profiles?: Record<string, string>;
  strategyDrawings?: { id: string; user_id: string; strokes: unknown }[];
};
/** Core now declares every writer and bundle field; this alias keeps feature imports stable. */
export type FeatureApp = FeatureContext;
export const useFeatureApp = (): FeatureApp => useApp();

/** The screen's scroll view, so drawing canvases can block it while a finger is down on them. */
export const ScrollRefContext = createContext<React.RefObject<unknown> | null>(null);

export function Screen({
  theme,
  children,
  scrollEnabled = true,
  footer,
  fill = false,
  title,
  titleAction,
}: {
  theme: Palette;
  children: React.ReactNode;
  scrollEnabled?: boolean;
  footer?: React.ReactNode;
  fill?: boolean;
  /** Set on a tab, which has no navigation bar. */
  title?: string;
  titleAction?: React.ReactNode;
}) {
  const scrollRef = useRef<unknown>(null);
  return (
    <ScrollRefContext.Provider value={scrollRef}>
      <AppScreen
        scroll={!fill}
        scrollEnabled={scrollEnabled}
        scrollRef={scrollRef}
        footer={footer}
        title={title}
        titleAction={titleAction}
        topInset={Boolean(title)}
      >
        {children}
      </AppScreen>
    </ScrollRefContext.Provider>
  );
}

export function Notice({
  theme,
  tone = "muted",
  children,
}: {
  theme: Palette;
  tone?: "muted" | "warning" | "danger" | "success";
  children: React.ReactNode;
}) {
  const color = tone === "muted" ? theme.muted : theme[tone];
  return (
    <View
      accessibilityRole={tone === "danger" ? "alert" : undefined}
      style={[local.notice, { backgroundColor: theme.surface }]}
    >
      <View style={{ width: 8, height: 8, borderRadius: 4, marginTop: 6, backgroundColor: color }} />
      <Text style={{ color: tone === "danger" ? color : theme.text, fontSize: 14, lineHeight: 20, flex: 1 }}>
        {children}
      </Text>
    </View>
  );
}

/** `inline` centres the badge beside other content in a row; otherwise it hugs the left edge of a column. */
export function Badge({
  theme,
  text,
  tone = "muted",
  inline = false,
}: {
  theme: Palette;
  text: string;
  tone?: "muted" | "success" | "warning" | "danger" | "tint";
  inline?: boolean;
}) {
  const color = tone === "muted" ? theme.muted : tone === "tint" ? theme.tint : theme[tone];
  return (
    <Text style={[local.badge, { color, borderColor: color }, inline && { alignSelf: "center" }]}>
      {text}
    </Text>
  );
}

/** Large +/- with direct numeric entry; commits clamped values on blur. */
export function Stepper({
  theme,
  label,
  value,
  min,
  max,
  step,
  unit,
  hint,
  onChange,
  emptyWhenZero = false,
}: {
  theme: Palette;
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  unit: string;
  hint?: string;
  onChange: (value: number) => void;
  emptyWhenZero?: boolean;
}) {
  const [text, setText] = useState(emptyWhenZero && value === 0 ? "" : String(value));
  useEffect(() => {
    setText(emptyWhenZero && value === 0 ? "" : String(value));
  }, [value, emptyWhenZero]);
  const commit = (next: number) => onChange(Math.min(max, Math.max(min, Math.round(next / step) * step)));
  return (
    <View style={{ gap: 6 }}>
      <Text style={{ color: theme.text, fontSize: 14, fontWeight: "600" }}>{label}</Text>
      {hint ? <Text style={{ color: theme.muted, fontSize: 13 }}>{hint}</Text> : null}
      <View style={local.stepper}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Decrease ${label}`}
          disabled={value <= min}
          onPress={() => commit(value - step)}
          style={[local.stepButton, { backgroundColor: theme.panel, opacity: value <= min ? 0.4 : 1 }]}
        >
          <Text style={{ color: theme.tint, fontSize: 24, fontWeight: "700" }}>−</Text>
        </Pressable>
        <TextInput
          accessibilityLabel={`${label} in ${unit}`}
          value={text}
          onChangeText={(raw) => setText(raw.replace(step % 1 ? /[^0-9.]/g : /[^0-9]/g, ""))}
          onEndEditing={() => (text === "" ? commit(min) : commit(Number(text)))}
          onBlur={() => (text === "" ? commit(min) : commit(Number(text)))}
          keyboardType={step % 1 ? "decimal-pad" : "number-pad"}
          placeholder="0"
          placeholderTextColor={theme.muted}
          style={[
            local.stepInput,
            { color: theme.text, backgroundColor: theme.surface, borderColor: theme.line },
          ]}
        />
        <Text style={{ color: theme.muted, fontSize: 15, minWidth: 34 }}>{unit}</Text>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Increase ${label}`}
          disabled={value >= max}
          onPress={() => commit(value + step)}
          style={[local.stepButton, { backgroundColor: theme.panel, opacity: value >= max ? 0.4 : 1 }]}
        >
          <Text style={{ color: theme.tint, fontSize: 24, fontWeight: "700" }}>+</Text>
        </Pressable>
      </View>
    </View>
  );
}

/** Searchable team chooser; matches permanent number, event alias and name. */
/** Event teams in number order, as dropdown options. */
export const teamOptions = (teams: Team[]): (readonly [string, string])[] =>
  [...teams]
    .sort((a, b) => a.number - b.number)
    .map((team) => [team.id, `${team.displayNumber}  ${team.name}`] as const);

export function TeamPicker({
  theme,
  teams,
  value,
  onChange,
  markedIds = [],
  markedLabel,
  disabled = false,
  label = "Team",
  searchOnly = false,
}: {
  theme: Palette;
  teams: Team[];
  value: string | null;
  onChange: (teamId: string) => void;
  markedIds?: string[];
  markedLabel?: string;
  disabled?: boolean;
  label?: string;
  /** List teams only once something is typed, for screens that already show every team. */ searchOnly?: boolean;
}) {
  const [query, setQuery] = useState("");
  const [changing, setChanging] = useState(false);
  const { columns } = useLayout();
  const cell = columns === 3 ? "33.33%" : columns === 2 ? "50%" : "100%";
  const marked = useMemo(() => new Set(markedIds), [markedIds]);
  const sorted = useMemo(() => [...teams].sort((a, b) => a.number - b.number), [teams]);
  const selected = sorted.find((team) => team.id === value);
  const results = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return sorted.filter(
      (team) =>
        (!needle && !searchOnly) ||
        (!!needle && `${team.number} ${team.displayNumber} ${team.name}`.toLowerCase().includes(needle)),
    );
  }, [query, sorted, searchOnly]);
  return (
    <View style={{ gap: 8 }}>
      <Text style={{ color: theme.text, fontSize: 14, fontWeight: "600" }}>{label}</Text>
      {selected ? (
        <View
          style={{
            flexDirection: "row",
            alignItems: "center",
            gap: 10,
            backgroundColor: theme.surface,
            borderRadius: 14,
            paddingLeft: 14,
            paddingRight: 6,
            minHeight: 56,
          }}
        >
          <TeamTag label={selected.displayNumber} theme={theme} style={{ width: 76 }} />
          <Text style={{ color: theme.text, fontSize: 17, fontWeight: "600", flex: 1 }} numberOfLines={1}>
            {selected.name}
          </Text>
          {marked.has(selected.id) && markedLabel ? (
            <Badge theme={theme} inline tone="success" text={markedLabel} />
          ) : null}
          {!disabled ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={changing ? "Keep this team" : "Change team"}
              onPress={() => setChanging((value) => !value)}
              style={{ minHeight: 48, paddingHorizontal: 12, justifyContent: "center" }}
            >
              <Text style={{ color: theme.tint, fontWeight: "700", fontSize: 15 }}>
                {changing ? "Keep" : "Change"}
              </Text>
            </Pressable>
          ) : null}
        </View>
      ) : null}
      {!disabled && (!selected || changing) ? (
        <>
          <TextInput
            accessibilityLabel={`Search ${label.toLowerCase()} by number or name`}
            value={query}
            onChangeText={setQuery}
            placeholder="Number or name"
            placeholderTextColor={theme.muted}
            autoCorrect={false}
            autoCapitalize="none"
            style={[
              local.search,
              { color: theme.text, backgroundColor: theme.surface, borderColor: theme.line },
            ]}
          />
          {searchOnly && !query.trim() ? null : results.length ? (
            <View
              style={{
                flexDirection: "row",
                flexWrap: "wrap",
                borderRadius: 20,
                borderCurve: "continuous",
                overflow: "hidden",
                backgroundColor: theme.surface,
              }}
            >
              {results.map((team, index) => (
                <Pressable
                  key={team.id}
                  accessibilityRole="button"
                  accessibilityState={{ selected: team.id === value }}
                  accessibilityLabel={`Team ${team.displayNumber} ${team.name}${marked.has(team.id) && markedLabel ? `, ${markedLabel}` : ""}`}
                  onPress={() => {
                    onChange(team.id);
                    setQuery("");
                    setChanging(false);
                  }}
                  style={({ pressed }) => ({
                    width: cell,
                    flexDirection: "row",
                    alignItems: "center",
                    gap: 12,
                    minHeight: 56,
                    paddingHorizontal: 12,
                    borderTopWidth: index < columns ? 0 : StyleSheet.hairlineWidth,
                    borderColor: theme.line,
                    backgroundColor: pressed || team.id === value ? theme.selection : "transparent",
                  })}
                >
                  <TeamTag label={team.displayNumber} theme={theme} style={{ width: 76 }} />
                  <Text style={{ color: theme.text, flex: 1, fontSize: 16 }} numberOfLines={1}>
                    {team.name}
                  </Text>
                  {marked.has(team.id) && markedLabel ? (
                    <Badge theme={theme} inline tone="success" text="Reported" />
                  ) : null}
                </Pressable>
              ))}
            </View>
          ) : (
            <Text style={{ color: theme.muted }}>No event teams match that search.</Text>
          )}
        </>
      ) : null}
    </View>
  );
}

const local = StyleSheet.create({
  notice: { flexDirection: "row", gap: 10, borderRadius: 12, paddingVertical: 10, paddingHorizontal: 14 },
  badge: {
    borderWidth: 1,
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 3,
    fontSize: 12,
    fontWeight: "700",
    overflow: "hidden",
    alignSelf: "flex-start",
  },
  stepper: { flexDirection: "row", alignItems: "center", gap: 8 },
  stepButton: {
    minWidth: 52,
    minHeight: 52,
    borderRadius: Platform.OS === "android" ? 26 : 12,
    alignItems: "center",
    justifyContent: "center",
  },
  stepInput: {
    flex: 1,
    minHeight: 52,
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 12,
    fontSize: 18,
    fontWeight: "600",
    textAlign: "center",
  },
  search: { minHeight: 52, borderWidth: 1, borderRadius: 12, paddingHorizontal: 14, fontSize: 16 },
});
