import type { FormDefinition, OrganizationRole } from "@wildcard/shared";
import type { SignedRelayProof } from "@wildcard/shared/src/relay-contract";

export type EntryKind = "match" | "pit" | "pre_scout";
export type Payload = Record<string, unknown>;
export type Viewer = {
  userId: string;
  organizationId: string;
  role: OrganizationRole;
  displayName: string;
  demo: boolean;
  canManageEmailAccess?: boolean;
};
export type Team = { id: string; number: number; displayNumber: string; name: string };
export type Event = {
  id: string;
  organization_id: string;
  name: string;
  event_key: string;
  status: string;
  starts_at?: string | null;
  is_manual?: boolean;
};
export type Match = {
  id: string;
  event_id: string;
  match_number: number;
  match_type: string;
  status: string;
  red_teams: string[];
  blue_teams: string[];
  scheduled_at: string | null;
  tba_match_key?: string | null;
  red_score?: number | null;
  blue_score?: number | null;
  tba_score_breakdown?: Record<string, unknown> | null;
  actual_at?: string | null;
};
export type Assignment = {
  id: string;
  match_id: string;
  team_id: string;
  scout_user_id: string;
  assignment_type: string;
  status: string;
};
export type NativeEntry = {
  id: string;
  organization_id: string;
  event_id: string;
  team_id: string;
  match_id: string | null;
  assignment_id: string | null;
  scout_user_id: string;
  entry_type: EntryKind;
  form_version: number;
  payload: Payload;
  status: "draft" | "submitted";
  submitted_at: string | null;
  updated_at?: string;
  created_at?: string;
  last_edited_by?: string | null;
};
export type LocalSubmission = {
  entry: NativeEntry;
  revision: number;
  acknowledgedRevision: number | null;
  status: "draft" | "pending" | "synced" | "failed" | "received";
  error: string | null;
  origin: "own" | "relay";
  baseUpdatedAt: string | null;
  changedAt: string;
  proof?: SignedRelayProof;
  qrShared?: { revision: number; at: string; entry?: NativeEntry };
  reviewRequired?: boolean;
  acknowledgedAt?: number;
  note?: string | null;
};
export type PhotoRecord = {
  id: string;
  organization_id: string;
  event_id: string;
  team_id: string;
  storage_path: string;
  uploaded_by: string;
  localUri?: string;
  signedUrl?: string;
  status?: "pending" | "synced" | "failed";
  error?: string | null;
};
export type PicklistRanking = {
  id?: string;
  team_id: string;
  rank: number | null;
  category_id: string | null;
  note: string | null;
  selected: boolean;
  tag_ids: string[];
  updated_at?: string;
};
export type Category = { id: string; name: string; color: string; sort_order: number };
export type EventBundle = {
  event: Event;
  teams: Team[];
  matches: Match[];
  assignments: Assignment[];
  forms: {
    id: string;
    version: number;
    name: string;
    /** match, pit or pre_scout; missing on packages downloaded by older builds. */
    form_type?: string;
    definition: FormDefinition;
  }[];
  entries: NativeEntry[];
  photos: PhotoRecord[];
  rankings: PicklistRanking[];
  categories: Category[];
  tags: Category[];
  globalDocument: string | null;
  robotProfiles: Record<string, Payload>;
  reportSources: { team_id: string; match_key: string; selected_entry_id: string | null }[];
  canViewPicklist: boolean;
  downloadedAt: string;
  scope: string;
  rankingSnapshotStartedAt?: number;
  prescoutAssignments?: { event_id: string; team_id: string; scout_user_id: string }[];
  strategyDrawings?: { id: string; user_id: string; strokes: unknown }[];
  picklistHistory?: {
    id: string;
    team_id: string;
    actor_user_id: string | null;
    action: "baseline" | "created" | "updated" | "deleted";
    before_state: Record<string, unknown> | null;
    after_state: Record<string, unknown> | null;
    created_at: string;
  }[];
  profiles?: Record<string, string>;
  official?: {
    rankings: Record<string, unknown>[];
    sortInfo: Record<string, unknown>[];
    oprs: Record<string, number>;
    apiError: string;
  };
};
export type Palette = {
  bg: string;
  surface: string;
  panel: string;
  /** The raised part of a segmented control. */
  thumb: string;
  /** Data: chart bars, ranks and progress. Never an alliance, so never red or blue. */
  accent: string;
  text: string;
  muted: string;
  line: string;
  tint: string;
  onTint: string;
  selection: string;
  success: string;
  warning: string;
  danger: string;
  red: string;
  blue: string;
  graphite: string;
  dark: boolean;
};
/** Stored rows keep `localUri` relative to the document directory; it is resolved when read. */
export type LocalPhoto = PhotoRecord & {
  localUri: string;
  status: "pending" | "synced" | "failed";
  error: string | null;
};
export type FeatureContext = {
  viewer: Viewer | null;
  bundle: EventBundle | null;
  records: LocalSubmission[];
  photos: LocalPhoto[];
  theme: Palette;
  online: boolean;
  syncing: boolean;
  /** No event is on this device yet and one is downloading. */
  firstDownload: boolean;
  error: string | null;
  createDraft: (
    kind: EntryKind,
    teamId: string,
    matchId?: string | null,
    assignmentId?: string | null,
    payload?: Payload,
  ) => Promise<LocalSubmission>;
  saveDraft: (id: string, payload: Payload, finalize?: boolean) => Promise<void>;
  sync: () => Promise<void>;
  refresh: () => Promise<void>;
  addPhoto: (teamId: string, uri: string, selectionId?: string) => Promise<void>;
  savePicklistRanking: (teamId: string, patch: Partial<PicklistRanking>) => Promise<void>;
  savePicklistRankings: (
    patches: { teamId: string; patch: Partial<PicklistRanking> }[],
  ) => Promise<{ uploaded: boolean; error: string | null }>;
  discardPendingPicklist: () => Promise<void>;
  saveStrategyDrawing: (strokes: unknown) => Promise<void>;
  savePicklistMeta: (
    kind: "category" | "tag",
    patch: { id?: string; name: string; color: string; sort_order: number },
  ) => Promise<void>;
  deletePicklistMeta: (kind: "category" | "tag", id: string) => Promise<void>;
  saveRobotProfile: (
    teamId: string,
    profile: { drivetrain_type: string | null; shooter_type: string | null },
  ) => Promise<void>;
  saveReportSource: (teamId: string, matchKey: string, entryId: string | null) => Promise<void>;
};
