"use client";

import { teamNumberLabel } from "@/lib/tba-team-identity";

/* eslint-disable react-hooks/immutability -- Native color inputs update a mutable draft without rerendering the team board. */

import {
  ArrowDown,
  ArrowUp,
  Check,
  ChevronDown,
  GripVertical,
  Layers3,
  Plus,
  RotateCcw,
  Settings2,
  Tag as TagIcon,
  Trash2,
  X,
} from "lucide-react";
import { TeamTag } from "@/components/team-tag";
import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type DragEvent,
  type FormEvent,
  type PointerEvent as ReactPointerEvent,
} from "react";
import { createPortal } from "react-dom";
import { LocalDateTime } from "@/components/local-date-time";
import { createClient } from "@/lib/supabase/client";
import type { ScoutStats } from "@/lib/scouting-stats";
import { seasonById } from "@wildcard/shared/src/seasons";
import {
  type RankUpdate,
  compareTierTeams,
  mergeFreshRankings,
  planInsertIntoTier,
  planMoveWithinTier,
  planPlaceGroupInTier,
  rankingSnapshotBefore,
} from "@/lib/picklist-order";

type Category = { id: string; name: string; color: string; sort_order: number; created_by?: string | null };
type PicklistTag = { id: string; name: string; color: string; sort_order: number };
type Team = {
  id: string;
  team_number: number;
  displayNumber?: string;
  name: string;
  opr?: number;
  eventRank?: number | null;
  scouting?: ScoutStats | null;
};
type Ranking = {
  id: string;
  team_id: string;
  category_id: string | null;
  rank: number | null;
  note: string;
  selected: boolean;
  tag_ids: string[];
  created_by: string;
  updated_by: string;
  updated_at: string;
};
type RankingChange = Pick<Ranking, "rank" | "category_id" | "note" | "selected" | "tag_ids">;
type Change = {
  id: string;
  team_id: string;
  actor_user_id: string | null;
  action: "baseline" | "created" | "updated" | "deleted";
  before_state: Record<string, unknown> | null;
  after_state: Record<string, unknown> | null;
  created_at: string;
  teams?: { team_number: number; displayNumber?: string; name: string } | null;
  profiles?: { display_name: string } | null;
};
type Revision = {
  id: string;
  createdAt: string;
  oldestAt: string;
  actorUserId: string | null;
  editor: string;
  changes: Change[];
};
type HistoricalRankState = { rank: number; category_id: string | null };
type TierPosition = { categoryId: string | null; position: number; total: number };
type ChangePositions = { before: TierPosition; after: TierPosition };
const EDITING_SESSION_IDLE_MS = 5 * 60 * 1_000;
const UNSORTED_TIER_ID = "__unsorted__";
const unsortedTier: Category = { id: UNSORTED_TIER_ID, name: "Unsorted", color: "#64748b", sort_order: -1 };
const RANKING_COLUMNS = "id,team_id,category_id,rank,note,selected,tag_ids,created_by,updated_by,updated_at";

function useMutableValue(initialValue: string) {
  const valueRef = useRef(initialValue);
  return useMemo(
    () => ({
      get current() {
        return valueRef.current;
      },
      set current(value: string) {
        valueRef.current = value;
      },
    }),
    [],
  );
}

export function PicklistBoard({
  seasonId,
  organizationId,
  eventId,
  eventKey,
  userId,
  canEdit,
  canDeleteAnyTier,
  categories: initialCategories,
  tags: initialTags,
  teams,
  rankings: initialRankings,
  changes,
}: {
  seasonId: string;
  organizationId: string;
  eventId: string;
  eventKey: string;
  userId: string;
  canEdit: boolean;
  canDeleteAnyTier: boolean;
  categories: Category[];
  tags: PicklistTag[];
  teams: Team[];
  rankings: Ranking[];
  changes: Change[];
}) {
  const [categories, setCategories] = useState(initialCategories);
  const [tags, setTags] = useState(initialTags);
  const [rankings, setRankings] = useState(initialRankings);
  // LiveRefresh re-renders the server page with fresh props after any shared
  // edit. Adopt them so later saves and restores start from teammates' work.
  const [syncedProps, setSyncedProps] = useState({
    categories: initialCategories,
    tags: initialTags,
    rankings: initialRankings,
  });
  if (
    syncedProps.categories !== initialCategories ||
    syncedProps.tags !== initialTags ||
    syncedProps.rankings !== initialRankings
  ) {
    setSyncedProps({ categories: initialCategories, tags: initialTags, rankings: initialRankings });
    if (syncedProps.categories !== initialCategories) setCategories(initialCategories);
    if (syncedProps.tags !== initialTags) setTags(initialTags);
    if (syncedProps.rankings !== initialRankings)
      setRankings((current) => mergeFreshRankings(current, initialRankings));
  }
  const [savingIds, setSavingIds] = useState<string[]>([]);
  const [notice, setNotice] = useState("");
  const [newTierName, setNewTierName] = useState("");
  const newTierColor = useMutableValue("#64748b");
  const [newTagName, setNewTagName] = useState("");
  const newTagColor = useMutableValue("#60a5fa");
  const [managerOpen, setManagerOpen] = useState<"tiers" | "tags" | null>(null);
  // Escape closes the tier and tag manager, like the other popovers.
  useEffect(() => {
    if (!managerOpen) return;
    const close = (event: KeyboardEvent) => {
      if (event.key === "Escape") setManagerOpen(null);
    };
    window.addEventListener("keydown", close);
    return () => window.removeEventListener("keydown", close);
  }, [managerOpen]);
  const [activeTagIds, setActiveTagIds] = useState<string[]>([]);
  const [draggingId, setDraggingId] = useState<string | null>(null);
  const [dropTargetId, setDropTargetId] = useState<string | null>(null);
  const pointerDragTeamId = useRef<string | null>(null);
  const autoScrollDirection = useRef(0);
  const autoScrollFrame = useRef<number | null>(null);
  useEffect(
    () => () => {
      if (autoScrollFrame.current !== null) window.cancelAnimationFrame(autoScrollFrame.current);
    },
    [],
  );
  const [restoringRevisionId, setRestoringRevisionId] = useState<string | null>(null);
  const [historyOpen, setHistoryOpen] = useState(false);
  const orderedCategories = useMemo(
    () =>
      [...categories].sort(
        (left, right) => left.sort_order - right.sort_order || left.name.localeCompare(right.name),
      ),
    [categories],
  );
  const orderedTags = useMemo(
    () =>
      [...tags].sort(
        (left, right) => left.sort_order - right.sort_order || left.name.localeCompare(right.name),
      ),
    [tags],
  );
  const byTeam = useMemo(() => new Map(rankings.map((ranking) => [ranking.team_id, ranking])), [rankings]);
  const visibleTeamIds = useMemo(
    () =>
      new Set(
        teams
          .filter(
            (team) =>
              !activeTagIds.length ||
              (byTeam.get(team.id)?.tag_ids ?? []).some((tagId) => activeTagIds.includes(tagId)),
          )
          .map((team) => team.id),
      ),
    [activeTagIds, byTeam, teams],
  );
  const revisions = useMemo<Revision[]>(() => {
    const sessions: Revision[] = [];
    for (const change of changes) {
      const current = sessions.at(-1);
      const idleFor = current
        ? new Date(current.oldestAt).getTime() - new Date(change.created_at).getTime()
        : Number.POSITIVE_INFINITY;
      if (
        current &&
        current.actorUserId === change.actor_user_id &&
        idleFor >= 0 &&
        idleFor <= EDITING_SESSION_IDLE_MS
      ) {
        current.changes.push(change);
        current.oldestAt = change.created_at;
      } else {
        sessions.push({
          id: change.id,
          createdAt: change.created_at,
          oldestAt: change.created_at,
          actorUserId: change.actor_user_id,
          editor: change.profiles?.display_name ?? "Unknown member",
          changes: [change],
        });
      }
    }
    return sessions;
  }, [changes]);
  const changePositions = useMemo(() => {
    const defaults = new Map<string, HistoricalRankState>(
      teams.map((team, index) => [team.id, { rank: (index + 1) * 1024, category_id: null }]),
    );
    const states = new Map(defaults);
    for (const ranking of rankings)
      states.set(ranking.team_id, {
        rank: ranking.rank ?? defaults.get(ranking.team_id)?.rank ?? Number.MAX_SAFE_INTEGER,
        category_id: ranking.category_id,
      });
    const positionFor = (teamId: string): TierPosition => {
      const state = states.get(teamId) ?? defaults.get(teamId)!;
      const inTier = teams
        .filter((team) => (states.get(team.id) ?? defaults.get(team.id))?.category_id === state.category_id)
        .sort(
          (left, right) =>
            ((states.get(left.id) ?? defaults.get(left.id))?.rank ?? Number.MAX_SAFE_INTEGER) -
              ((states.get(right.id) ?? defaults.get(right.id))?.rank ?? Number.MAX_SAFE_INTEGER) ||
            left.team_number - right.team_number,
        );
      return {
        categoryId: state.category_id,
        position:
          Math.max(
            0,
            inTier.findIndex((team) => team.id === teamId),
          ) + 1,
        total: inTier.length,
      };
    };
    const stateFrom = (
      snapshot: Record<string, unknown> | null,
      fallback: HistoricalRankState,
    ): HistoricalRankState => ({
      rank: typeof snapshot?.rank === "number" ? snapshot.rank : fallback.rank,
      category_id:
        typeof snapshot?.category_id === "string"
          ? snapshot.category_id
          : snapshot?.category_id === null
            ? null
            : fallback.category_id,
    });
    const positions = new Map<string, ChangePositions>();
    for (const change of changes) {
      const fallback: HistoricalRankState = defaults.get(change.team_id) ?? {
        rank: Number.MAX_SAFE_INTEGER,
        category_id: null,
      };
      const after =
        change.action === "deleted"
          ? fallback
          : stateFrom(change.after_state, states.get(change.team_id) ?? fallback);
      states.set(change.team_id, after);
      const afterPosition = positionFor(change.team_id);
      const before = stateFrom(change.before_state, fallback);
      states.set(change.team_id, before);
      positions.set(change.id, { before: positionFor(change.team_id), after: afterPosition });
    }
    return positions;
  }, [changes, rankings, teams]);
  const tierCategories = [unsortedTier, ...orderedCategories];
  const databaseCategoryId = (tierId: string) => (tierId === UNSORTED_TIER_ID ? null : tierId);
  const rankOf = (teamId: string) => byTeam.get(teamId)?.rank;
  const allTeamsInTier = (tierId: string) => {
    const categoryId = databaseCategoryId(tierId);
    return teams
      .filter((team) => (byTeam.get(team.id)?.category_id ?? null) === categoryId)
      .sort(compareTierTeams(rankOf));
  };
  const teamsInTier = (tierId: string) =>
    allTeamsInTier(tierId).filter((team) => visibleTeamIds.has(team.id));
  const overallRankByTeam = useMemo(
    () =>
      new Map(
        tierCategories
          .flatMap((category) => allTeamsInTier(category.id))
          .map((team, index) => [team.id, index + 1]),
      ),
    [byTeam, teams, tierCategories],
  );

  // Only the columns this action changes are sent, so an upsert never writes
  // back stale values for fields a teammate edited (on conflict, PostgREST
  // updates exactly the columns present). created_by is required for a new row.
  const rankingPayload = (team: Team, changes: Partial<RankingChange>) => {
    const changed = Object.fromEntries(
      (["rank", "category_id", "note", "selected", "tag_ids"] as const)
        .filter((field) => Object.prototype.hasOwnProperty.call(changes, field))
        .map((field) => [field, changes[field]]),
    );
    return {
      organization_id: organizationId,
      event_id: eventId,
      team_id: team.id,
      created_by: byTeam.get(team.id)?.created_by ?? userId,
      updated_by: userId,
      ...changed,
    };
  };

  async function persistTeams(
    next: { team: Team; changes: Partial<RankingChange> }[],
    successMessage: string,
  ): Promise<Ranking[] | null> {
    if (!canEdit || !next.length) return null;
    const ids = next.map((item) => item.team.id);
    setSavingIds((currentIds) => [...new Set([...currentIds, ...ids])]);
    const supabase: any = createClient();
    // A bulk upsert sends one column list for every row, so rows that change
    // different fields are saved in separate requests.
    const groups = new Map<string, ReturnType<typeof rankingPayload>[]>();
    for (const item of next) {
      const payload = rankingPayload(item.team, item.changes);
      const key = Object.keys(payload).sort().join(",");
      groups.set(key, [...(groups.get(key) ?? []), payload]);
    }
    const results = await Promise.all(
      [...groups.values()].map((rows) =>
        supabase
          .from("shared_picklist_rankings")
          .upsert(rows, { onConflict: "event_id,team_id" })
          .select(RANKING_COLUMNS),
      ),
    );
    setSavingIds((currentIds) => currentIds.filter((id) => !ids.includes(id)));
    const savedRankings = results.flatMap((result: any) => (result.data ?? []) as Ranking[]);
    if (savedRankings.length)
      setRankings((currentRankings) => {
        const saved = new Map(savedRankings.map((ranking) => [ranking.team_id, ranking]));
        return currentRankings.filter((ranking) => !saved.has(ranking.team_id)).concat(savedRankings);
      });
    if (results.some((result: any) => result.error)) {
      setNotice("Could not save that change. Try again.");
      return null;
    }
    if (successMessage) setNotice(successMessage);
    return savedRankings;
  }

  const teamById = useMemo(() => new Map(teams.map((team) => [team.id, team])), [teams]);
  const rankUpdatesFor = (updates: RankUpdate[], categoryId: string | null) =>
    updates.flatMap(({ teamId, rank }) => {
      const team = teamById.get(teamId);
      return team ? [{ team, changes: { category_id: categoryId, rank } }] : [];
    });

  async function moveWithinTier(teamId: string, tierId: string, direction: -1 | 1) {
    const updates = planMoveWithinTier(
      allTeamsInTier(tierId).map((team) => team.id),
      rankOf,
      teamId,
      direction,
    );
    if (!updates) {
      const currentTierIndex = tierCategories.findIndex((category) => category.id === tierId);
      const destinationTier = tierCategories[currentTierIndex + direction];
      if (!destinationTier) return;
      const destinationTeams = allTeamsInTier(destinationTier.id);
      await moveToTier(teamId, destinationTier.id, direction > 0 ? destinationTeams[0]?.id : undefined);
      return;
    }
    await persistTeams(rankUpdatesFor(updates, databaseCategoryId(tierId)), "Order saved.");
  }

  async function moveToTier(teamId: string, tierId: string, beforeTeamId?: string) {
    const team = teamById.get(teamId);
    if (!team) return;
    const updates = planInsertIntoTier(
      allTeamsInTier(tierId)
        .filter((item) => item.id !== teamId)
        .map((item) => item.id),
      rankOf,
      teamId,
      beforeTeamId,
    );
    await persistTeams(
      rankUpdatesFor(updates, databaseCategoryId(tierId)),
      `${teamNumberLabel(team)} moved.`,
    );
  }

  async function addTier(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const name = newTierName.trim();
    if (!name || !canEdit) return;
    if (orderedCategories.some((category) => category.name.toLowerCase() === name.toLowerCase())) {
      setNotice("That tier already exists.");
      return;
    }
    const supabase: any = createClient();
    const { data, error } = await supabase
      .from("picklist_categories")
      .insert({
        organization_id: organizationId,
        name,
        color: newTierColor.current,
        sort_order: orderedCategories.length,
        created_by: userId,
      })
      .select("id,name,color,sort_order")
      .single();
    if (error) {
      setNotice("Could not add that tier. Try again.");
      return;
    }
    setCategories((current) => [...current, data]);
    setNewTierName("");
    setNotice(`${name} tier added.`);
  }

  async function moveTier(categoryId: string, direction: -1 | 1) {
    const index = orderedCategories.findIndex((category) => category.id === categoryId);
    const neighbor = index + direction;
    if (!canEdit || neighbor < 0 || neighbor >= orderedCategories.length) return;
    const next = [...orderedCategories];
    [next[index], next[neighbor]] = [next[neighbor], next[index]];
    const supabase: any = createClient();
    const { error } = await Promise.all(
      next.map((category, sortOrder) =>
        supabase.from("picklist_categories").update({ sort_order: sortOrder }).eq("id", category.id),
      ),
    ).then((results) => ({ error: results.find((result) => result.error)?.error }));
    if (error) {
      setNotice("Could not reorder tiers. Try again.");
      return;
    }
    setCategories(next.map((category, sortOrder) => ({ ...category, sort_order: sortOrder })));
    setNotice("Tier order saved.");
  }

  // Database policy: a tier can be deleted by its creator, admins, developers and global scouts.
  const canRemoveTier = (category: Category) =>
    canEdit && (canDeleteAnyTier || category.created_by === userId);

  async function removeTier(categoryId: string) {
    const index = orderedCategories.findIndex((category) => category.id === categoryId);
    if (!canEdit || orderedCategories.length <= 1 || index < 0) return;
    const category = orderedCategories[index];
    const fallbackBelow = orderedCategories[index + 1];
    const fallback = fallbackBelow ?? orderedCategories[index - 1];
    const affected = allTeamsInTier(categoryId);
    if (
      !window.confirm(
        `Remove the ${category.name} tier for your whole organization? Tiers are shared by every event. Its teams in this event move to ${fallback.name}; teams in other events become Unsorted.`,
      )
    )
      return;
    // Delete first and confirm a row was actually removed: RLS silently filters
    // a delete the viewer may not perform, which returns no error.
    const supabase: any = createClient();
    const { data: deleted, error } = await supabase
      .from("picklist_categories")
      .delete()
      .eq("id", categoryId)
      .select("id");
    if (error || !deleted?.length) {
      setNotice(
        error
          ? "Could not remove that tier. Try again."
          : `Only the tier's creator or an admin can remove ${category.name}.`,
      );
      return;
    }
    setCategories((current) => current.filter((item) => item.id !== categoryId));
    // Keep the overall order: teams join the top of the tier below, or the end
    // of the tier above when the last tier is removed.
    const updates = planPlaceGroupInTier(
      allTeamsInTier(fallback.id).map((team) => team.id),
      rankOf,
      affected.map((team) => team.id),
      fallbackBelow ? "start" : "end",
    );
    if (updates.length && !(await persistTeams(rankUpdatesFor(updates, fallback.id), ""))) {
      setNotice(
        `${category.name} tier removed, but its teams could not be moved to ${fallback.name}; they are in Unsorted.`,
      );
      return;
    }
    setNotice(
      affected.length
        ? `${category.name} tier removed. Its teams moved to ${fallback.name}.`
        : `${category.name} tier removed.`,
    );
  }

  async function addTag(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const name = newTagName.trim();
    if (!name || !canEdit) return;
    if (orderedTags.some((tag) => tag.name.toLowerCase() === name.toLowerCase())) {
      setNotice("That tag already exists.");
      return;
    }
    const supabase: any = createClient();
    const { data, error } = await supabase
      .from("picklist_tags")
      .insert({
        organization_id: organizationId,
        name,
        color: newTagColor.current.toUpperCase(),
        sort_order: orderedTags.length,
        created_by: userId,
      })
      .select("id,name,color,sort_order")
      .single();
    if (error) {
      setNotice("Could not add that tag. Try again.");
      return;
    }
    setTags((current) => [...current, data]);
    setNewTagName("");
    setNotice(`${name} tag added.`);
  }

  async function removeTag(tag: PicklistTag) {
    if (!canEdit) return;
    const supabase: any = createClient();
    const { error } = await supabase.from("picklist_tags").delete().eq("id", tag.id);
    if (error) {
      setNotice("Could not remove that tag. Try again.");
      return;
    }
    setTags((current) => current.filter((item) => item.id !== tag.id));
    setActiveTagIds((current) => current.filter((id) => id !== tag.id));
    setRankings((current) =>
      current.map((ranking) => ({ ...ranking, tag_ids: ranking.tag_ids.filter((id) => id !== tag.id) })),
    );
    setNotice(`${tag.name} tag removed.`);
  }

  const toggleActiveTag = (tagId: string) =>
    setActiveTagIds((current) =>
      current.includes(tagId) ? current.filter((id) => id !== tagId) : [...current, tagId],
    );
  const stopAutoScroll = () => {
    autoScrollDirection.current = 0;
    if (autoScrollFrame.current !== null) {
      window.cancelAnimationFrame(autoScrollFrame.current);
      autoScrollFrame.current = null;
    }
  };
  const updateAutoScroll = (clientY: number) => {
    const edge = Math.min(120, Math.max(72, window.innerHeight * 0.14));
    const direction =
      clientY < edge
        ? -(1 - clientY / edge)
        : clientY > window.innerHeight - edge
          ? 1 - (window.innerHeight - clientY) / edge
          : 0;
    autoScrollDirection.current = direction;
    if (!direction || autoScrollFrame.current !== null) return;
    const scroll = () => {
      const currentDirection = autoScrollDirection.current;
      if (!currentDirection) {
        autoScrollFrame.current = null;
        return;
      }
      window.scrollBy(0, currentDirection * 18);
      autoScrollFrame.current = window.requestAnimationFrame(scroll);
    };
    autoScrollFrame.current = window.requestAnimationFrame(scroll);
  };
  const startDrag = (event: DragEvent<HTMLElement>, teamId: string) => {
    if (!canEdit) return;
    event.dataTransfer.effectAllowed = "move";
    event.dataTransfer.setData("text/plain", teamId);
    setDraggingId(teamId);
  };
  const finishDrag = () => {
    pointerDragTeamId.current = null;
    stopAutoScroll();
    setDraggingId(null);
    setDropTargetId(null);
  };
  const dropOn = (event: DragEvent<HTMLElement>, categoryId: string, beforeTeamId?: string) => {
    event.preventDefault();
    event.stopPropagation();
    const teamId = event.dataTransfer.getData("text/plain") || draggingId;
    if (teamId) void moveToTier(teamId, categoryId, beforeTeamId);
    finishDrag();
  };
  const pointerDropTarget = (clientX: number, clientY: number) => {
    const element = document
      .elementFromPoint(clientX, clientY)
      ?.closest<HTMLElement>("[data-picklist-team-id], [data-picklist-tier-id]");
    if (!element) return null;
    const row = element.matches("[data-picklist-team-id]")
      ? element
      : element.closest<HTMLElement>("[data-picklist-team-id]");
    const tier = element.closest<HTMLElement>("[data-picklist-tier-id]");
    const categoryId = tier?.dataset.picklistTierId;
    return categoryId ? { categoryId, beforeTeamId: row?.dataset.picklistTeamId } : null;
  };
  const beginPointerDrag = (event: ReactPointerEvent<HTMLSpanElement>, teamId: string) => {
    if (!canEdit || event.pointerType === "mouse") return;
    event.preventDefault();
    event.currentTarget.setPointerCapture(event.pointerId);
    pointerDragTeamId.current = teamId;
    setDraggingId(teamId);
    updateAutoScroll(event.clientY);
  };
  const movePointerDrag = (event: ReactPointerEvent<HTMLSpanElement>) => {
    if (!pointerDragTeamId.current) return;
    event.preventDefault();
    updateAutoScroll(event.clientY);
    const target = pointerDropTarget(event.clientX, event.clientY);
    setDropTargetId(target?.beforeTeamId ?? null);
  };
  const endPointerDrag = (event: ReactPointerEvent<HTMLSpanElement>, shouldDrop = true) => {
    const teamId = pointerDragTeamId.current;
    if (!teamId) return;
    const target = shouldDrop ? pointerDropTarget(event.clientX, event.clientY) : null;
    if (target && target.beforeTeamId !== teamId)
      void moveToTier(teamId, target.categoryId, target.beforeTeamId);
    finishDrag();
  };

  function defaultRankingState(): RankingChange {
    return { rank: null, category_id: null, note: "", selected: false, tag_ids: [] };
  }

  function rankingState(ranking: Ranking): RankingChange {
    return {
      rank: ranking.rank,
      category_id: ranking.category_id,
      note: ranking.note,
      selected: ranking.selected,
      tag_ids: ranking.tag_ids,
    };
  }

  function statesMatch(left: RankingChange, right: RankingChange) {
    return (
      left.rank === right.rank &&
      left.category_id === right.category_id &&
      left.note === right.note &&
      left.selected === right.selected &&
      left.tag_ids.length === right.tag_ids.length &&
      left.tag_ids.every((tagId, index) => tagId === right.tag_ids[index])
    );
  }

  async function loadBoardSince(
    createdAfter: string,
  ): Promise<{ rankings: Ranking[]; changes: Pick<Change, "team_id" | "action" | "before_state">[] } | null> {
    const supabase: any = createClient();
    const { data: freshRankings, error } = await supabase
      .from("shared_picklist_rankings")
      .select(RANKING_COLUMNS)
      .eq("event_id", eventId);
    if (error) return null;
    const freshChanges: Pick<Change, "team_id" | "action" | "before_state">[] = [];
    const pageSize = 1_000;
    for (let start = 0; ; start += pageSize) {
      const { data, error: changeError } = await supabase
        .from("picklist_change_log")
        .select("id,team_id,action,before_state,created_at")
        .eq("event_id", eventId)
        .gt("created_at", createdAfter)
        .order("created_at", { ascending: false })
        .order("id")
        .range(start, start + pageSize - 1);
      if (changeError) return null;
      freshChanges.push(...(data ?? []));
      if ((data ?? []).length < pageSize) break;
    }
    return { rankings: (freshRankings ?? []) as Ranking[], changes: freshChanges };
  }

  async function restoreRevision(revision: Revision) {
    if (!canEdit) return;
    if (!revisions.some((item) => item.id === revision.id)) return;
    // One click rewrites the shared picklist for everyone, so ask first.
    if (
      !window.confirm(
        `Restore the picklist to the ${new Date(revision.createdAt).toLocaleString()} version? This changes the shared picklist for everyone. You can restore a newer version afterwards.`,
      )
    )
      return;
    setRestoringRevisionId(revision.id);
    const fresh = await loadBoardSince(revision.createdAt);
    if (!fresh) {
      setRestoringRevisionId(null);
      setNotice("Could not load the latest picklist. Try again.");
      return;
    }
    setRankings((current) => mergeFreshRankings(current, fresh.rankings));

    // Work backward from the board as it is in the database now through every
    // change newer than the selected revision (including teammates' edits that
    // have not reached this page yet). The result is the board right after it.
    const freshByTeam = new Map(fresh.rankings.map((ranking) => [ranking.team_id, ranking]));
    const snapshot = rankingSnapshotBefore(
      new Map(fresh.rankings.map((ranking) => [ranking.team_id, rankingState(ranking)])),
      fresh.changes,
    );
    const affectedTeamIds = new Set([...freshByTeam.keys(), ...snapshot.keys()]);
    const restores = [...affectedTeamIds].flatMap((teamId) => {
      const team = teamById.get(teamId);
      if (!team) return [];
      // A ranking created after the selected version becomes an empty, unsorted
      // row. That is visually and behaviorally the same as no ranking, while
      // retaining an audit trail for this restore operation.
      const desired: RankingChange = { ...defaultRankingState(), ...(snapshot.get(teamId) ?? {}) };
      const current = freshByTeam.get(teamId);
      return current && statesMatch(rankingState(current), desired) ? [] : [{ team, changes: desired }];
    });
    if (!restores.length) {
      setRestoringRevisionId(null);
      setNotice("The picklist already matches this version.");
      return;
    }
    await persistTeams(
      restores,
      `Restored the picklist to the ${new Date(revision.createdAt).toLocaleString()} version.`,
    );
    setRestoringRevisionId(null);
  }

  const selectedCount = rankings.filter(
    (ranking) => ranking.selected && teamById.has(ranking.team_id),
  ).length;
  return (
    <>
      <section className="card pk-toolbar" aria-label="Picklist navigation and filters">
        <div className="pk-toolbar-row">
          <div className="pk-toolbar-group">
            <span className="pk-toolbar-label">Tiers</span>
            <div className="pk-chip-row">
              {tierCategories.map((category) => (
                <button
                  className="pk-chip pk-tier-jump"
                  key={category.id}
                  type="button"
                  style={{ "--tier": category.color } as CSSProperties}
                  onClick={() =>
                    document
                      .getElementById(`picklist-tier-${category.id}`)
                      ?.scrollIntoView({ behavior: "smooth", block: "start" })
                  }
                >
                  <span className="pk-dot" aria-hidden="true" />
                  {category.name}
                  <span className="pk-chip-count">{allTeamsInTier(category.id).length}</span>
                </button>
              ))}
              {canEdit && (
                <button
                  type="button"
                  className="pk-manage-button"
                  aria-label="Manage tiers"
                  aria-expanded={managerOpen === "tiers"}
                  onClick={() => setManagerOpen((open) => (open === "tiers" ? null : "tiers"))}
                >
                  <Settings2 size={15} aria-hidden="true" />
                </button>
              )}
            </div>
            {canEdit && managerOpen === "tiers" && (
              <div className="pk-popover">
                <p className="pk-popover-title">Tiers</p>
                <div className="pk-popover-list">
                  {orderedCategories.map((category, index) => (
                    <div
                      className="pk-tier-control"
                      style={{ "--tier": category.color } as CSSProperties}
                      key={category.id}
                    >
                      <span className="pk-dot" aria-hidden="true" />
                      <span className="pk-tier-control-name">{category.name}</span>
                      <div className="pk-icon-group">
                        <button
                          type="button"
                          disabled={index === 0}
                          aria-label={`Move ${category.name} tier up`}
                          onClick={() => void moveTier(category.id, -1)}
                        >
                          <ArrowUp size={14} />
                        </button>
                        <button
                          type="button"
                          disabled={index === orderedCategories.length - 1}
                          aria-label={`Move ${category.name} tier down`}
                          onClick={() => void moveTier(category.id, 1)}
                        >
                          <ArrowDown size={14} />
                        </button>
                        {canRemoveTier(category) && (
                          <button
                            type="button"
                            className="pk-remove"
                            disabled={orderedCategories.length <= 1}
                            aria-label={`Remove ${category.name} tier for every event`}
                            title="Tiers are shared by every event in your organization"
                            onClick={() => void removeTier(category.id)}
                          >
                            <Trash2 size={14} />
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                  {!orderedCategories.length && (
                    <p className="muted pk-popover-empty">No tiers yet. Add your first one below.</p>
                  )}
                </div>
                <form className="pk-add-form" onSubmit={addTier}>
                  <label className="sr-only" htmlFor="new-picklist-tier">
                    New tier name
                  </label>
                  <input
                    id="new-picklist-tier"
                    value={newTierName}
                    onChange={(event) => setNewTierName(event.target.value)}
                    maxLength={48}
                    placeholder="New tier"
                  />
                  <label className="sr-only" htmlFor="new-picklist-tier-color">
                    Tier color
                  </label>
                  <input
                    id="new-picklist-tier-color"
                    type="color"
                    defaultValue={newTierColor.current}
                    onChange={(event) => {
                      newTierColor.current = event.target.value;
                    }}
                  />
                  <button type="submit" className="button" disabled={!newTierName.trim()}>
                    <Plus size={15} aria-hidden="true" /> Add
                  </button>
                </form>
              </div>
            )}
          </div>
          <div className="pk-toolbar-group">
            <span className="pk-toolbar-label">Tags</span>
            <div className="pk-chip-row">
              {orderedTags.map((tag) => (
                <button
                  className={`pk-chip pk-tag-filter${activeTagIds.includes(tag.id) ? " active" : ""}`}
                  key={tag.id}
                  type="button"
                  style={{ "--tag": tag.color } as CSSProperties}
                  aria-pressed={activeTagIds.includes(tag.id)}
                  onClick={() => toggleActiveTag(tag.id)}
                >
                  <span className="pk-dot" aria-hidden="true" />
                  {tag.name}
                </button>
              ))}
              {!orderedTags.length && (
                <span className="pk-toolbar-empty">{canEdit ? "No tags yet" : "None"}</span>
              )}
              {activeTagIds.length > 0 && (
                <button className="pk-chip pk-clear-tags" type="button" onClick={() => setActiveTagIds([])}>
                  <X size={13} aria-hidden="true" />
                  Clear
                </button>
              )}
              {canEdit && (
                <button
                  type="button"
                  className="pk-manage-button"
                  aria-label="Manage tags"
                  aria-expanded={managerOpen === "tags"}
                  onClick={() => setManagerOpen((open) => (open === "tags" ? null : "tags"))}
                >
                  <Settings2 size={15} aria-hidden="true" />
                </button>
              )}
            </div>
            {canEdit && managerOpen === "tags" && (
              <div className="pk-popover">
                <p className="pk-popover-title">Tags</p>
                <div className="pk-popover-list pk-popover-tags">
                  {orderedTags.map((tag) => (
                    <span
                      className="pk-managed-tag"
                      style={{ "--tag": tag.color } as CSSProperties}
                      key={tag.id}
                    >
                      <span className="pk-dot" aria-hidden="true" />
                      {tag.name}
                      <button
                        type="button"
                        aria-label={`Remove ${tag.name} tag`}
                        onClick={() => void removeTag(tag)}
                      >
                        <Trash2 size={13} />
                      </button>
                    </span>
                  ))}
                  {!orderedTags.length && (
                    <p className="muted pk-popover-empty">No tags yet. Add your first one below.</p>
                  )}
                </div>
                <form className="pk-add-form" onSubmit={addTag}>
                  <label className="sr-only" htmlFor="new-picklist-tag">
                    New tag name
                  </label>
                  <input
                    id="new-picklist-tag"
                    value={newTagName}
                    onChange={(event) => setNewTagName(event.target.value)}
                    maxLength={48}
                    placeholder="New tag"
                  />
                  <label className="sr-only" htmlFor="new-picklist-tag-color">
                    Tag color
                  </label>
                  <input
                    id="new-picklist-tag-color"
                    type="color"
                    defaultValue={newTagColor.current}
                    onChange={(event) => {
                      newTagColor.current = event.target.value;
                    }}
                  />
                  <button type="submit" className="button" disabled={!newTagName.trim()}>
                    <Plus size={15} aria-hidden="true" /> Add
                  </button>
                </form>
              </div>
            )}
          </div>
          <div className="pk-toolbar-status">
            {selectedCount > 0 && <span className="tag">{selectedCount} selected</span>}
            {!canEdit && <span className="tag pending">View only</span>}
          </div>
        </div>
      </section>

      <section className="pk-board" aria-label="Shared picklist tiers">
        {tierCategories.map((category) => {
          const allTierTeams = allTeamsInTier(category.id);
          const tierTeams = teamsInTier(category.id);
          return (
            <section
              id={`picklist-tier-${category.id}`}
              data-picklist-tier-id={category.id}
              className={`pk-tier${category.id === UNSORTED_TIER_ID ? " is-unsorted" : ""}`}
              style={{ "--tier": category.color } as CSSProperties}
              key={category.id}
              onDragOver={(event) => {
                if (canEdit) {
                  event.preventDefault();
                  updateAutoScroll(event.clientY);
                }
              }}
              onDrop={(event) => dropOn(event, category.id)}
            >
              <header className="pk-tier-head">
                <span className="pk-dot" aria-hidden="true" />
                <h2>{category.name}</h2>
                <span className="pk-tier-count">
                  {activeTagIds.length ? `${tierTeams.length} of ${allTierTeams.length}` : tierTeams.length}
                  <span className="sr-only"> teams</span>
                </span>
              </header>
              <div className="pk-tier-list">
                {tierTeams.map((team) => (
                  <TierTeamRow
                    key={team.id}
                    seasonId={seasonId}
                    team={team}
                    eventKey={eventKey}
                    ranking={byTeam.get(team.id)}
                    categories={tierCategories}
                    tags={orderedTags}
                    overallRank={overallRankByTeam.get(team.id) ?? 0}
                    tierIndex={allTierTeams.findIndex((item) => item.id === team.id)}
                    tierSize={allTierTeams.length}
                    canEdit={canEdit}
                    saving={savingIds.includes(team.id)}
                    dragging={draggingId === team.id}
                    dropTarget={dropTargetId === team.id}
                    onDragStart={(event) => startDrag(event, team.id)}
                    onDragEnd={finishDrag}
                    onDragOver={(event) => {
                      if (canEdit) {
                        event.preventDefault();
                        updateAutoScroll(event.clientY);
                        if (dropTargetId !== team.id) setDropTargetId(team.id);
                      }
                    }}
                    onDrop={(event) => dropOn(event, category.id, team.id)}
                    onPointerDown={(event) => beginPointerDrag(event, team.id)}
                    onPointerMove={movePointerDrag}
                    onPointerUp={endPointerDrag}
                    onPointerCancel={(event) => endPointerDrag(event, false)}
                    onTierChange={(categoryId) => void moveToTier(team.id, categoryId)}
                    onMove={(direction) => void moveWithinTier(team.id, category.id, direction)}
                    onNote={(note) =>
                      void persistTeams(
                        [{ team, changes: { note } }],
                        `Note saved for Team ${teamNumberLabel(team)}.`,
                      )
                    }
                    onSelected={(selected) =>
                      void persistTeams(
                        [{ team, changes: { selected } }],
                        selected
                          ? `Team ${teamNumberLabel(team)} selected.`
                          : `Team ${teamNumberLabel(team)} unselected.`,
                      )
                    }
                    onTags={(tagIds) =>
                      void persistTeams(
                        [{ team, changes: { tag_ids: tagIds } }],
                        `Tags saved for Team ${teamNumberLabel(team)}.`,
                      )
                    }
                  />
                ))}
              </div>
              {!tierTeams.length && (
                <p className="pk-tier-empty">
                  {activeTagIds.length
                    ? "No teams match these tags."
                    : canEdit
                      ? "Drop a team here."
                      : "No teams yet."}
                </p>
              )}
            </section>
          );
        })}
      </section>

      <section className="card pk-history" role="region" aria-label="Picklist version history">
        <div className="pk-history-head">
          <div>
            <h2>History</h2>
            <span className="muted">
              {revisions.length} editing {revisions.length === 1 ? "session" : "sessions"} · {changes.length}{" "}
              {changes.length === 1 ? "change" : "changes"}
            </span>
          </div>
          <button
            type="button"
            className="button secondary"
            aria-expanded={historyOpen}
            onClick={() => setHistoryOpen((open) => !open)}
          >
            {historyOpen ? "Hide" : "Show"} history
          </button>
        </div>
        {historyOpen && (
          <div className="pk-history-list">
            {revisions.length ? (
              revisions.map((revision) => (
                <RevisionCard
                  key={revision.id}
                  revision={revision}
                  categories={orderedCategories}
                  tags={orderedTags}
                  positions={changePositions}
                  canRestore={canEdit}
                  restoring={restoringRevisionId === revision.id}
                  onRestore={() => void restoreRevision(revision)}
                />
              ))
            ) : (
              <p className="muted">No shared edits yet. Changes to the board show up here.</p>
            )}
          </div>
        )}
      </section>
      {notice &&
        createPortal(
          <p className="pk-notice" aria-live="polite">
            {notice}
          </p>,
          document.querySelector(".pk-toolbar-row") ?? document.body,
        )}
    </>
  );
}

function TierTeamRow({
  seasonId,
  team,
  eventKey,
  ranking,
  categories,
  tags,
  overallRank,
  tierIndex,
  tierSize,
  canEdit,
  saving,
  dragging,
  dropTarget,
  onDragStart,
  onDragEnd,
  onDragOver,
  onDrop,
  onPointerDown,
  onPointerMove,
  onPointerUp,
  onPointerCancel,
  onTierChange,
  onMove,
  onNote,
  onSelected,
  onTags,
}: {
  seasonId: string;
  team: Team;
  eventKey: string;
  ranking?: Ranking;
  categories: Category[];
  tags: PicklistTag[];
  overallRank: number;
  tierIndex: number;
  tierSize: number;
  canEdit: boolean;
  saving: boolean;
  dragging: boolean;
  dropTarget: boolean;
  onDragStart: (event: DragEvent<HTMLElement>) => void;
  onDragEnd: () => void;
  onDragOver: (event: DragEvent<HTMLElement>) => void;
  onDrop: (event: DragEvent<HTMLElement>) => void;
  onPointerDown: (event: ReactPointerEvent<HTMLSpanElement>) => void;
  onPointerMove: (event: ReactPointerEvent<HTMLSpanElement>) => void;
  onPointerUp: (event: ReactPointerEvent<HTMLSpanElement>) => void;
  onPointerCancel: (event: ReactPointerEvent<HTMLSpanElement>) => void;
  onTierChange: (categoryId: string) => void;
  onMove: (direction: -1 | 1) => void;
  onNote: (note: string) => void;
  onSelected: (selected: boolean) => void;
  onTags: (tagIds: string[]) => void;
}) {
  const [note, setNote] = useState(ranking?.note ?? "");
  const [savedNote, setSavedNote] = useState(ranking?.note ?? "");
  // Show a teammate's saved note when it arrives through a live refresh.
  if ((ranking?.note ?? "") !== savedNote) {
    setSavedNote(ranking?.note ?? "");
    setNote(ranking?.note ?? "");
  }
  const [tagPickerOpen, setTagPickerOpen] = useState(false);
  const [tierPickerOpen, setTierPickerOpen] = useState(false);
  const tagPickerRef = useRef<HTMLDivElement>(null);
  const currentTier = ranking?.category_id ?? UNSORTED_TIER_ID;
  const selected = ranking?.selected ?? false;
  const tagIds = ranking?.tag_ids ?? [];
  const activeTags = tags.filter((tag) => tagIds.includes(tag.id));
  useEffect(() => {
    if (!tagPickerOpen && !tierPickerOpen) return;
    const closeWhenOutside = (event: PointerEvent) => {
      if (!tagPickerRef.current?.contains(event.target as Node)) {
        setTagPickerOpen(false);
        setTierPickerOpen(false);
      }
    };
    document.addEventListener("pointerdown", closeWhenOutside);
    return () => document.removeEventListener("pointerdown", closeWhenOutside);
  }, [tagPickerOpen, tierPickerOpen]);
  const label = teamNumberLabel(team);
  const stats = team.scouting;
  const tagDots = activeTags.length ? (
    <span className="pk-tag-dots" aria-hidden="true">
      {activeTags.map((tag) => (
        <span
          key={tag.id}
          className="pk-dot"
          style={{ "--tag": tag.color } as CSSProperties}
          title={tag.name}
        />
      ))}
    </span>
  ) : null;
  const picklistStats = seasonById(seasonId).stats.picklist;
  const chipClass = {
    ferried: "pk-stat pk-stat-ferried",
    broken: "pk-stat pk-stat-broken is-broken",
    zero: "pk-stat pk-stat-broken is-zero",
  };
  const detailValue = (value: number, format?: string) =>
    format === "percent" ? `${value.toFixed(0)}%` : value.toFixed(1);
  const scoutingMetrics = stats?.matches ? (
    <details className="pk-stats">
      <summary aria-label={`Scouting data for Team ${label}: ${picklistStats.summary(stats)}. Show more`}>
        {picklistStats.chips(stats).map((chip) => (
          <span key={chip.label} className={chip.tone ? chipClass[chip.tone] : "pk-stat"} title={chip.title}>
            <b>{chip.value}</b>
            {chip.note ? (
              <span>
                {chip.label} <i>· {chip.note}</i>
              </span>
            ) : (
              chip.label
            )}
          </span>
        ))}
        <span className="pk-spacer" />
        {tagDots}
        <ChevronDown className="pk-stats-chevron" size={14} aria-hidden="true" />
      </summary>
      <dl className="pk-stats-detail" aria-label={`Scouting data for Team ${label}`}>
        <div className="pk-stats-detail-head" aria-hidden="true">
          <span />
          <span>Avg</span>
          <span>Peak</span>
        </div>
        {picklistStats.details.map((detail) => (
          <div key={detail.label}>
            <dt>{detail.label}</dt>
            <dd>{detailValue(stats[detail.avg], detail.format)}</dd>
            <dd>{detail.peak ? detailValue(stats[detail.peak], detail.format) : null}</dd>
          </div>
        ))}
      </dl>
    </details>
  ) : (
    <div className="pk-stats pk-stats-empty">
      <span>No qual or playoff data</span>
      <span className="pk-spacer" />
      {tagDots}
    </div>
  );
  const hasNote = Boolean(note.trim());
  const currentTierIndex = categories.findIndex((category) => category.id === currentTier);
  const canMoveUp = tierIndex > 0 || currentTierIndex > 0;
  const canMoveDown =
    tierIndex < tierSize - 1 || (currentTierIndex >= 0 && currentTierIndex < categories.length - 1);
  return (
    <article
      data-picklist-team-id={team.id}
      onDragOver={onDragOver}
      onDrop={onDrop}
      className={`pk-card${dragging ? " dragging" : ""}${dropTarget ? " drop-target" : ""}${selected ? " is-selected" : ""}${canEdit ? " can-edit" : ""}`}
    >
      <div className="pk-card-head">
        {canEdit && (
          <span
            className="pk-drag"
            draggable
            onDragStart={(event) => onDragStart(event as unknown as DragEvent<HTMLElement>)}
            onDragEnd={onDragEnd}
            onPointerDown={onPointerDown}
            onPointerMove={onPointerMove}
            onPointerUp={onPointerUp}
            onPointerCancel={onPointerCancel}
            aria-label={`Drag Team ${label} to reorder`}
          >
            <GripVertical size={16} aria-hidden="true" />
          </span>
        )}
        <span className="pk-pos" aria-label={`Position ${overallRank}`}>
          {overallRank}
        </span>
        <TeamTag
          number={label}
          size="sm"
          href={`/events/${eventKey}/teams/${label}`}
          label={`Open Team ${label} summary`}
        />
        <span className="pk-name" title={team.name}>
          {team.name}
        </span>
        {team.eventRank ? (
          <span className="pk-rank" aria-label={`Event rank ${team.eventRank}`}>
            #{team.eventRank}
          </span>
        ) : null}
        {!canEdit && selected && (
          <span className="pk-selected-badge">
            <Check size={12} aria-hidden="true" />
            Selected
          </span>
        )}
      </div>
      {scoutingMetrics}
      {!canEdit && activeTags.length > 0 && (
        <div className="pk-read-tags">
          {activeTags.map((tag) => (
            <span key={tag.id} style={{ "--tag": tag.color } as CSSProperties}>
              <span className="pk-dot" aria-hidden="true" />
              {tag.name}
            </span>
          ))}
        </div>
      )}
      {canEdit ? (
        <label className={hasNote ? "pk-note" : "pk-note is-empty"}>
          <span className="sr-only">Notes for Team {label}</span>
          <textarea
            value={note}
            maxLength={2000}
            disabled={saving}
            rows={1}
            placeholder="Add a note"
            onChange={(event) => setNote(event.target.value)}
            onBlur={() => {
              if (note.trim() !== (ranking?.note ?? "")) onNote(note.trim());
            }}
          />
        </label>
      ) : ranking?.note ? (
        <p className="pk-read-note">{ranking.note}</p>
      ) : null}
      {canEdit && (
        <div className="pk-card-actions">
          <div className="pk-pickers" ref={tagPickerRef}>
            <div className="pk-picker">
              <button
                type="button"
                className={`pk-icon-button${tagIds.length ? " has-value" : ""}`}
                disabled={saving}
                title="Tags"
                aria-label={`Manage tags for Team ${label}${activeTags.length ? `; tags: ${activeTags.map((tag) => tag.name).join(", ")}` : ""}`}
                aria-expanded={tagPickerOpen}
                aria-controls={`picklist-team-tags-${team.id}`}
                onClick={() => {
                  setTagPickerOpen((open) => !open);
                  setTierPickerOpen(false);
                }}
              >
                <TagIcon size={15} aria-hidden="true" />
                {tagIds.length > 0 && (
                  <span className="pk-icon-count" aria-hidden="true">
                    {activeTags.length}
                  </span>
                )}
              </button>
              {tagPickerOpen && (
                <div
                  id={`picklist-team-tags-${team.id}`}
                  className="pk-menu"
                  aria-label={`Tags for Team ${label}`}
                >
                  {tags.map((tag) => (
                    <button
                      key={tag.id}
                      type="button"
                      disabled={saving}
                      style={{ "--tag": tag.color } as CSSProperties}
                      className={tagIds.includes(tag.id) ? "active" : ""}
                      aria-pressed={tagIds.includes(tag.id)}
                      onClick={() =>
                        onTags(
                          tagIds.includes(tag.id)
                            ? tagIds.filter((id) => id !== tag.id)
                            : [...tagIds, tag.id],
                        )
                      }
                    >
                      <span className="pk-dot" aria-hidden="true" />
                      {tag.name}
                      {tagIds.includes(tag.id) && (
                        <Check className="pk-menu-check" size={14} aria-hidden="true" />
                      )}
                    </button>
                  ))}
                  {!tags.length && (
                    <p className="pk-menu-empty">No tags yet. Add them with the tag settings above.</p>
                  )}
                </div>
              )}
            </div>
            <div className="pk-picker">
              <button
                type="button"
                className="pk-icon-button"
                disabled={saving}
                title="Tier"
                aria-label={`Move Team ${label} to another tier`}
                aria-expanded={tierPickerOpen}
                aria-controls={`picklist-team-tier-${team.id}`}
                onClick={() => {
                  setTierPickerOpen((open) => !open);
                  setTagPickerOpen(false);
                }}
              >
                <Layers3 size={15} aria-hidden="true" />
              </button>
              {tierPickerOpen && (
                <div
                  id={`picklist-team-tier-${team.id}`}
                  className="pk-menu"
                  aria-label={`Choose a tier for Team ${label}`}
                >
                  {categories.map((category) => (
                    <button
                      key={category.id}
                      type="button"
                      disabled={saving}
                      style={{ "--tier": category.color } as CSSProperties}
                      className={category.id === currentTier ? "active" : ""}
                      aria-pressed={category.id === currentTier}
                      onClick={() => {
                        onTierChange(category.id);
                        setTierPickerOpen(false);
                      }}
                    >
                      <span className="pk-dot" aria-hidden="true" />
                      {category.name}
                      {category.id === currentTier && (
                        <Check className="pk-menu-check" size={14} aria-hidden="true" />
                      )}
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>
          <label className={selected ? "pk-select is-selected" : "pk-select"} title="Selected">
            <input
              type="checkbox"
              checked={selected}
              disabled={saving}
              onChange={(event) => onSelected(event.target.checked)}
            />
            <Check size={15} aria-hidden="true" />
            <span className="pk-select-text">{selected ? "Selected" : "Select"}</span>
          </label>
          <span className="pk-spacer" />
          <div className="pk-order">
            <button
              type="button"
              className="pk-icon-button"
              disabled={saving || !canMoveUp}
              aria-label={`Move Team ${label} up`}
              onClick={() => onMove(-1)}
            >
              <ArrowUp size={15} />
            </button>
            <button
              type="button"
              className="pk-icon-button"
              disabled={saving || !canMoveDown}
              aria-label={`Move Team ${label} down`}
              onClick={() => onMove(1)}
            >
              <ArrowDown size={15} />
            </button>
          </div>
        </div>
      )}
    </article>
  );
}

function RevisionCard({
  revision,
  categories,
  tags,
  positions,
  canRestore,
  restoring,
  onRestore,
}: {
  revision: Revision;
  categories: Category[];
  tags: PicklistTag[];
  positions: Map<string, ChangePositions>;
  canRestore: boolean;
  restoring: boolean;
  onRestore: () => void;
}) {
  const teamCount = new Set(revision.changes.map((change) => change.team_id)).size;
  return (
    <article className="pk-revision">
      <div className="pk-revision-head">
        <div>
          <strong>
            {revision.changes.length} {revision.changes.length === 1 ? "edit" : "edits"} · {teamCount}{" "}
            {teamCount === 1 ? "team" : "teams"}
          </strong>
          <span>
            {revision.editor} · <LocalDateTime value={revision.createdAt} />
            {revision.oldestAt !== revision.createdAt && (
              <>
                {" "}
                · began <LocalDateTime value={revision.oldestAt} format="time" />
              </>
            )}
          </span>
        </div>
        {canRestore && (
          <button
            type="button"
            className="button secondary pk-restore"
            disabled={restoring}
            onClick={onRestore}
          >
            <RotateCcw size={13} aria-hidden="true" />
            {restoring ? "Restoring…" : "Restore version"}
          </button>
        )}
      </div>
      <details className="pk-revision-details">
        <summary>
          {revision.changes.length === 1 ? "View edit" : `View ${revision.changes.length} edits`}
        </summary>
        <div>
          {revision.changes.map((change) => (
            <ChangeRow
              key={change.id}
              change={change}
              categories={categories}
              tags={tags}
              positions={positions.get(change.id)}
            />
          ))}
        </div>
      </details>
    </article>
  );
}

function ChangeRow({
  change,
  categories,
  tags,
  positions,
}: {
  change: Change;
  categories: Category[];
  tags: PicklistTag[];
  positions?: ChangePositions;
}) {
  const before = change.before_state ?? {};
  const after = change.after_state ?? {};
  const category = (id: unknown) =>
    typeof id === "string" ? (categories.find((item) => item.id === id)?.name ?? "Unsorted") : "Unsorted";
  const placement = (position: TierPosition) => `${category(position.categoryId)} #${position.position}`;
  const moved =
    positions && (before.rank !== after.rank || before.category_id !== after.category_id)
      ? before.category_id !== after.category_id
        ? `Moved from ${placement(positions.before)} to ${placement(positions.after)}`
        : positions.before.position !== positions.after.position
          ? `Order in ${category(positions.after.categoryId)}: #${positions.before.position} → #${positions.after.position}`
          : `Order updated in ${placement(positions.after)}`
      : null;
  const beforeTagIds = Array.isArray(before.tag_ids)
    ? before.tag_ids.filter((id): id is string => typeof id === "string")
    : [];
  const afterTagIds = Array.isArray(after.tag_ids)
    ? after.tag_ids.filter((id): id is string => typeof id === "string")
    : [];
  const addedTags = afterTagIds
    .filter((id) => !beforeTagIds.includes(id))
    .map((id) => tags.find((tag) => tag.id === id)?.name)
    .filter((name): name is string => Boolean(name));
  const removedTags = beforeTagIds
    .filter((id) => !afterTagIds.includes(id))
    .map((id) => tags.find((tag) => tag.id === id)?.name)
    .filter((name): name is string => Boolean(name));
  const tagChange = [
    ...(addedTags.length ? [`Added tag${addedTags.length === 1 ? "" : "s"}: ${addedTags.join(", ")}`] : []),
    ...(removedTags.length
      ? [`Removed tag${removedTags.length === 1 ? "" : "s"}: ${removedTags.join(", ")}`]
      : []),
  ].join(" · ");
  const details =
    change.action === "baseline"
      ? positions
        ? `Initial placement: ${placement(positions.after)}`
        : "Adopted as the initial shared ranking"
      : change.action === "created"
        ? positions
          ? `Added to ${placement(positions.after)}`
          : `Added to ${category(after.category_id)}`
        : [
            moved,
            before.note !== after.note && "Updated note",
            before.selected !== after.selected &&
              (after.selected ? "Marked selected" : "Marked not selected"),
            tagChange,
          ]
            .filter(Boolean)
            .join(" · ") || "Updated shared ranking";
  return (
    <div className="pk-change">
      <div>
        <strong>{change.teams ? `${teamNumberLabel(change.teams)} · ${change.teams.name}` : "Team"}</strong>
        <span>{details}</span>
      </div>
    </div>
  );
}
