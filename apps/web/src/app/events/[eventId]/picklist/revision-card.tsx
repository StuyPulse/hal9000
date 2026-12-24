"use client";

import { teamNumberLabel } from "@/lib/tba-team-identity";
import { RotateCcw } from "lucide-react";
import { LocalDateTime } from "@/components/local-date-time";
import type {
  Revision,
  Category,
  PicklistTag,
  ChangePositions,
  Change,
  TierPosition,
} from "./picklist-types";

export function RevisionCard({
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
