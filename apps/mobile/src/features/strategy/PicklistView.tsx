import { friendlyError } from "../../core/friendly-error";
import React, { useEffect, useMemo, useRef, useState } from "react";
import { Alert, Pressable, ScrollView, View } from "react-native";
import { shortDateTime } from "../../core/format-date";
import { Text, TextInput } from "../../components/AppText";
import { useRouter } from "expo-router";
import type { Category, Palette, PicklistRanking } from "../../core/types";
import { DragRow } from "../DragRow";
import { picklistQueue } from "../../core/picklist-sync";
import { Button, Card, Choice, Input, Section, Dropdown, TeamTag, AppIcon } from "../../components/ui";
import { Badge, Notice, Screen, useFeatureApp } from "../common";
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
} from "../picklist";
import { officialForTeam } from "../stats";
import { type Analysis, useStatsByTeam } from "./analysis";
import { goTeam } from "./shared";

export function PicklistView({ analysis, theme }: { analysis: Analysis; theme: Palette }) {
  const app = useFeatureApp();
  const router = useRouter();
  const stats = useStatsByTeam(analysis, "competitive");
  const { bundle } = analysis;
  const [closed, setClosed] = useState<string[]>([]);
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
      "Edits on this device that have not uploaded yet are deleted. Changes already on the shared picklist stay.",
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
          >{`${pendingOffline.count} picklist change${pendingOffline.count === 1 ? "" : "s"} on this device not uploaded yet.${pendingOffline.error ? ` ${pendingOffline.error}` : ""}`}</Notice>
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
          <Pressable
            key={`${tier.id}-head`}
            accessibilityRole="button"
            accessibilityLabel={`${tier.name}, ${members.length} teams`}
            accessibilityState={{ expanded: !closed.includes(tier.id) }}
            onPress={() =>
              setClosed((ids) =>
                ids.includes(tier.id) ? ids.filter((id) => id !== tier.id) : [...ids, tier.id],
              )
            }
            onLayout={(event) => {
              headerHeights.current.set(tier.id, event.nativeEvent.layout.height);
            }}
            style={{ flexDirection: "row", alignItems: "center", gap: 10, marginTop: 8, minHeight: 44 }}
          >
            <View style={{ width: 12, height: 28, borderRadius: 6, backgroundColor: tier.color }} />
            <Text accessibilityRole="header" style={{ color: theme.text, fontSize: 20, fontWeight: "700" }}>
              {tier.name}
            </Text>
            <Text style={{ color: theme.muted, flex: 1 }}>
              {activeTags.length ? `${shown.length} of ${members.length}` : members.length} teams
            </Text>
            <View style={{ transform: [{ rotate: closed.includes(tier.id) ? "0deg" : "180deg" }] }}>
              <AppIcon name="down" color={theme.muted} size={20} />
            </View>
          </Pressable>
        );
        return (
          <View key={tier.id} style={{ gap: 8, zIndex: liftTier === tier.id ? 50 : 0 }}>
            {header}
            {closed.includes(tier.id) ? null : shown.length ? (
              shown.map((team) => {
                const overall = overallByTeam.get(team.id) ?? 0;
                const ranking = rankings.get(team.id);
                const value = stats.get(team.id) ?? analysis.noStats;
                const open = expanded === team.id;
                const teamTags = tags.filter((tag) => ranking?.tag_ids.includes(tag.id));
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
                      borderRadius: 18,
                      borderCurve: "continuous",
                      paddingVertical: 6,
                      paddingHorizontal: 12,
                      gap: 8,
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
                            <Text
                              maxFontSizeMultiplier={1.3}
                              style={{
                                color: theme.muted,
                                fontSize: 14,
                                fontVariant: ["tabular-nums"],
                                minWidth: 20,
                              }}
                            >
                              {overall}
                            </Text>
                            <TeamTag label={team.displayNumber} theme={theme} style={{ width: 76 }} />
                            <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
                              <Text
                                style={{ color: theme.text, fontSize: 16, fontWeight: "600" }}
                                numberOfLines={1}
                              >
                                {team.name}
                              </Text>
                              {value.matches ? (
                                <Text style={{ color: theme.muted, fontSize: 13 }}>
                                  {analysis.season.stats.picklist.line(value)}
                                </Text>
                              ) : null}
                              {teamTags.length ? (
                                <Text style={{ color: theme.accent, fontSize: 13, fontWeight: "600" }}>
                                  {teamTags.map((tag) => tag.name).join(", ")}
                                </Text>
                              ) : null}
                              {!open && ranking?.note ? (
                                <Text style={{ color: theme.text, fontSize: 14 }} numberOfLines={2}>
                                  {ranking.note}
                                </Text>
                              ) : null}
                            </View>
                            {ranking?.selected ? (
                              <Badge theme={theme} inline tone="success" text="Selected" />
                            ) : null}
                            {handle}
                          </View>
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
                                <Dropdown
                                  theme={theme}
                                  label="Tier"
                                  style={{ backgroundColor: theme.panel }}
                                  options={tiers.map((option) => [option.id, option.name] as const)}
                                  value={tier.id}
                                  onChange={(id) =>
                                    void write(
                                      toPatches(planMoveToTier(team.id, tierOrders, id)),
                                      `${team.displayNumber} moved to ${tiers.find((option) => option.id === id)?.name}.`,
                                    )
                                  }
                                />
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
