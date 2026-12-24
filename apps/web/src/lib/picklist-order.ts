// Pure ordering helpers for the shared picklist board. Ranks are sparse
// integers (1024 apart) so most moves touch one row. A team without a saved
// rank sorts after every ranked team in its tier, ordered by OPR. Whenever a
// move cannot be expressed against real saved ranks (an unranked neighbor, no
// gap left, or a rank that would fall below the database minimum of 1), the
// whole tier is renumbered so the saved order always equals the displayed one.

export const RANK_STEP = 1024;
export const MIN_RANK = 1;

export type RankedTeam = { id: string; team_number: number; opr?: number };
export type RankUpdate = { teamId: string; rank: number };
type RankLookup = (teamId: string) => number | null | undefined;

export function compareTierTeams(rankOf: RankLookup) {
  return (left: RankedTeam, right: RankedTeam) =>
    (rankOf(left.id) ?? Number.MAX_SAFE_INTEGER) - (rankOf(right.id) ?? Number.MAX_SAFE_INTEGER) ||
    (right.opr ?? 0) - (left.opr ?? 0) ||
    left.team_number - right.team_number;
}

export function renumberTier(orderedTeamIds: string[]): RankUpdate[] {
  return orderedTeamIds.map((teamId, index) => ({ teamId, rank: (index + 1) * RANK_STEP }));
}

const hasRank = (rank: number | null | undefined): rank is number =>
  typeof rank === "number" && Number.isFinite(rank);

/** Swap a team with its neighbor inside one tier. Returns null when the neighbor is outside the tier. */
export function planMoveWithinTier(
  orderedTeamIds: string[],
  rankOf: RankLookup,
  teamId: string,
  direction: -1 | 1,
): RankUpdate[] | null {
  const index = orderedTeamIds.indexOf(teamId);
  const neighbor = index + direction;
  if (index < 0 || neighbor < 0 || neighbor >= orderedTeamIds.length) return null;
  const next = [...orderedTeamIds];
  [next[index], next[neighbor]] = [next[neighbor], next[index]];
  const movingRank = rankOf(teamId);
  const neighborRank = rankOf(orderedTeamIds[neighbor]);
  if (hasRank(movingRank) && hasRank(neighborRank) && movingRank !== neighborRank) {
    return [
      { teamId, rank: neighborRank },
      { teamId: orderedTeamIds[neighbor], rank: movingRank },
    ];
  }
  return renumberTier(next);
}

/**
 * Insert one team into a tier before `beforeTeamId` (or at the end). The
 * team's own id must not be in `orderedTeamIds`.
 */
export function planInsertIntoTier(
  orderedTeamIds: string[],
  rankOf: RankLookup,
  teamId: string,
  beforeTeamId?: string,
): RankUpdate[] {
  const target = beforeTeamId ? orderedTeamIds.indexOf(beforeTeamId) : orderedTeamIds.length;
  const insertAt = target < 0 ? orderedTeamIds.length : target;
  const next = [...orderedTeamIds];
  next.splice(insertAt, 0, teamId);
  if (!orderedTeamIds.every((id) => hasRank(rankOf(id)))) return renumberTier(next);
  const beforeRank = insertAt > 0 ? (rankOf(orderedTeamIds[insertAt - 1]) as number) : undefined;
  const afterRank =
    insertAt < orderedTeamIds.length ? (rankOf(orderedTeamIds[insertAt]) as number) : undefined;
  const rank =
    beforeRank === undefined
      ? afterRank === undefined
        ? RANK_STEP
        : afterRank - RANK_STEP
      : afterRank === undefined
        ? beforeRank + RANK_STEP
        : Math.floor((beforeRank + afterRank) / 2);
  const fitsBetween =
    rank >= MIN_RANK &&
    (beforeRank === undefined || rank > beforeRank) &&
    (afterRank === undefined || rank < afterRank);
  return fitsBetween ? [{ teamId, rank }] : renumberTier(next);
}

/**
 * Place a group of teams (in their current order) at the start or end of a
 * tier, e.g. when the tier they were in is removed.
 */
export function planPlaceGroupInTier(
  orderedTeamIds: string[],
  rankOf: RankLookup,
  movingTeamIds: string[],
  placement: "start" | "end",
): RankUpdate[] {
  if (!movingTeamIds.length) return [];
  const existing = orderedTeamIds.filter((id) => !movingTeamIds.includes(id));
  const combined = placement === "start" ? [...movingTeamIds, ...existing] : [...existing, ...movingTeamIds];
  if (!existing.every((id) => hasRank(rankOf(id)))) return renumberTier(combined);
  if (placement === "end") {
    const lastRank = existing.length ? Math.max(...existing.map((id) => rankOf(id) as number)) : 0;
    return movingTeamIds.map((teamId, index) => ({ teamId, rank: lastRank + (index + 1) * RANK_STEP }));
  }
  const firstRank = existing.length
    ? Math.min(...existing.map((id) => rankOf(id) as number))
    : (movingTeamIds.length + 1) * RANK_STEP;
  const ranks = movingTeamIds.map((teamId, index) => ({
    teamId,
    rank: firstRank - (movingTeamIds.length - index) * RANK_STEP,
  }));
  return ranks[0].rank >= MIN_RANK ? ranks : renumberTier(combined);
}

type TimestampedRanking = { team_id: string; updated_at: string };

/**
 * Merge freshly loaded server rankings into local state. Server rows win unless
 * this browser already holds a newer save of the same row (a refresh that was
 * fetched just before our own write finished). The board never deletes ranking
 * rows, so a local row the refresh does not include yet is kept.
 */
export function mergeFreshRankings<T extends TimestampedRanking>(local: T[], server: T[]): T[] {
  const localByTeam = new Map(local.map((ranking) => [ranking.team_id, ranking]));
  const serverTeamIds = new Set(server.map((ranking) => ranking.team_id));
  return server
    .map((ranking) => {
      const mine = localByTeam.get(ranking.team_id);
      return mine && new Date(mine.updated_at).getTime() > new Date(ranking.updated_at).getTime()
        ? mine
        : ranking;
    })
    .concat(local.filter((ranking) => !serverTeamIds.has(ranking.team_id)));
}

export type RankingFields = {
  rank: number | null;
  category_id: string | null;
  note: string;
  selected: boolean;
  tag_ids: string[];
};
type LoggedChange = { team_id: string; action: string; before_state: Record<string, unknown> | null };

export function restoreRankingState(state: Record<string, unknown> | null): Partial<RankingFields> | null {
  if (!state) return null;
  const restored: Partial<RankingFields> = {};
  if (typeof state.rank === "number" || state.rank === null) restored.rank = state.rank;
  if (typeof state.category_id === "string" || state.category_id === null)
    restored.category_id = state.category_id;
  if (typeof state.note === "string") restored.note = state.note;
  if (typeof state.selected === "boolean") restored.selected = state.selected;
  if (Array.isArray(state.tag_ids) && state.tag_ids.every((tagId) => typeof tagId === "string"))
    restored.tag_ids = state.tag_ids;
  return Object.keys(restored).length ? restored : null;
}

/**
 * Walk backward from the current board through every change newer than the
 * restore point (`newerChanges`, newest first). The result is each team's
 * state immediately after the restore point; teams absent from the map had no
 * ranking row then.
 */
export function rankingSnapshotBefore(
  current: Map<string, Partial<RankingFields>>,
  newerChanges: LoggedChange[],
): Map<string, Partial<RankingFields>> {
  const snapshot = new Map(current);
  for (const change of newerChanges) {
    const before = restoreRankingState(change.before_state);
    if (change.action === "created" && !before) snapshot.delete(change.team_id);
    else if (before) snapshot.set(change.team_id, { ...(snapshot.get(change.team_id) ?? {}), ...before });
  }
  return snapshot;
}
