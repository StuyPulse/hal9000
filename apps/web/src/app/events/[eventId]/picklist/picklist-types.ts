import type { ScoutStats } from "@/lib/scouting-stats";

export type Category = {
  id: string;
  name: string;
  color: string;
  sort_order: number;
  created_by?: string | null;
};

export type PicklistTag = { id: string; name: string; color: string; sort_order: number };

export type Team = {
  id: string;
  team_number: number;
  displayNumber?: string;
  name: string;
  opr?: number;
  eventRank?: number | null;
  scouting?: ScoutStats | null;
};

export type Ranking = {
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

export type RankingChange = Pick<Ranking, "rank" | "category_id" | "note" | "selected" | "tag_ids">;

export type Change = {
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

export type Revision = {
  id: string;
  createdAt: string;
  oldestAt: string;
  actorUserId: string | null;
  editor: string;
  changes: Change[];
};

export type HistoricalRankState = { rank: number; category_id: string | null };

export type TierPosition = { categoryId: string | null; position: number; total: number };

export type ChangePositions = { before: TierPosition; after: TierPosition };

export const UNSORTED_TIER_ID = "__unsorted__";

export const unsortedTier: Category = {
  id: UNSORTED_TIER_ID,
  name: "Unsorted",
  color: "#64748b",
  sort_order: -1,
};
