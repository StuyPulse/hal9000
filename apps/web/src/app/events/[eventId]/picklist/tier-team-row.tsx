"use client";

import { teamNumberLabel } from "@/lib/tba-team-identity";
import { ArrowDown, ArrowUp, Check, ChevronDown, GripVertical, Layers3, Tag as TagIcon } from "lucide-react";
import { TeamTag } from "@/components/team-tag";
import {
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type DragEvent,
  type PointerEvent as ReactPointerEvent,
} from "react";
import { seasonById } from "@wildcard/shared/src/seasons";
import { type Team, type Ranking, type Category, type PicklistTag, UNSORTED_TIER_ID } from "./picklist-types";

/**
 * Saves when the box loses focus and also when it goes away: closing the row or changing its tier removes it,
 * and a phone does not always send a blur first, which would lose what was typed.
 */
function NoteEditor({
  label,
  saved,
  disabled,
  onSave,
}: {
  label: string;
  saved: string;
  disabled: boolean;
  onSave: (note: string) => void;
}) {
  const [note, setNote] = useState(saved);
  const [seen, setSeen] = useState(saved);
  // Show a teammate's saved note when it arrives through a live refresh.
  if (saved !== seen) {
    setSeen(saved);
    setNote(saved);
  }
  const typed = useRef<string | null>(null);
  const save = useRef(onSave);
  useEffect(() => {
    save.current = onSave;
  });
  const flush = () => {
    if (typed.current === null) return;
    const next = typed.current.trim();
    typed.current = null;
    save.current(next);
  };
  useEffect(() => flush, []);
  return (
    <label className="pk-note">
      <span className="sr-only">{label}</span>
      <textarea
        value={note}
        maxLength={2000}
        disabled={disabled}
        rows={2}
        placeholder="Add a note"
        onChange={(event) => {
          setNote(event.target.value);
          // Nothing to save once the text is back to what is stored.
          typed.current = event.target.value.trim() === saved ? null : event.target.value;
        }}
        onBlur={flush}
      />
    </label>
  );
}

export function TierTeamRow({
  seasonId,
  team,
  eventKey,
  ranking,
  categories,
  tags,
  overallRank,
  tierIndex,
  tierSize,
  open,
  onToggle,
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
  /** Only one row is open at a time, so the list stays one line per team. */
  open: boolean;
  onToggle: () => void;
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
  const [tagPickerOpen, setTagPickerOpen] = useState(false);
  const [tierPickerOpen, setTierPickerOpen] = useState(false);
  if (!open && (tagPickerOpen || tierPickerOpen)) {
    setTagPickerOpen(false);
    setTierPickerOpen(false);
  }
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
  const picklistStats = seasonById(seasonId).stats.picklist;
  const chipClass = {
    secondary: "pk-stat pk-stat-secondary",
    broken: "pk-stat pk-stat-broken is-broken",
    zero: "pk-stat pk-stat-broken is-zero",
  };
  const detailValue = (value: number, format?: string) =>
    format === "percent" ? `${value.toFixed(0)}%` : value.toFixed(1);
  const chips = stats?.matches ? picklistStats.chips(stats) : null;
  const savedNoteText = ranking?.note?.trim();
  const detailsId = `picklist-team-details-${team.id}`;
  const currentTierIndex = categories.findIndex((category) => category.id === currentTier);
  const canMoveUp = tierIndex > 0 || currentTierIndex > 0;
  const canMoveDown =
    tierIndex < tierSize - 1 || (currentTierIndex >= 0 && currentTierIndex < categories.length - 1);
  return (
    <article
      data-picklist-team-id={team.id}
      onDragOver={onDragOver}
      onDrop={onDrop}
      className={`pk-card${dragging ? " dragging" : ""}${dropTarget ? " drop-target" : ""}${selected ? " is-selected" : ""}${open ? " is-open" : ""}`}
    >
      <div
        className="pk-row"
        onClick={(event) => {
          // The whole row opens it; its own controls keep their own jobs.
          if (!(event.target as HTMLElement).closest("a, button, label, input, .pk-drag")) onToggle();
        }}
      >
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
        {chips ? (
          <span className="pk-stats">
            <span className="sr-only">{picklistStats.summary(stats!)}</span>
            {chips.map((chip) => (
              <span
                key={chip.label}
                className={chip.tone ? chipClass[chip.tone] : "pk-stat"}
                title={chip.title}
                aria-hidden="true"
              >
                <b>{chip.value}</b>
                {chip.note ? <i>{chip.note}</i> : null}
              </span>
            ))}
          </span>
        ) : (
          <span className="pk-stats pk-stats-empty">No match data</span>
        )}
        <span className="pk-tag-dots">
          {activeTags.map((tag) => (
            <span
              key={tag.id}
              className="pk-dot"
              style={{ "--tag": tag.color } as CSSProperties}
              title={tag.name}
            >
              <span className="sr-only">{tag.name}</span>
            </span>
          ))}
        </span>
        {savedNoteText && !open ? (
          <span className="pk-note-line" title={savedNoteText}>
            {savedNoteText}
          </span>
        ) : null}
        <span className="pk-row-end">
          {canEdit ? (
            <label className={selected ? "pk-select is-selected" : "pk-select"} title="Mark as picked">
              <input
                type="checkbox"
                checked={selected}
                disabled={saving}
                aria-label={`Team ${label} selected`}
                onChange={(event) => onSelected(event.target.checked)}
              />
              <Check size={15} aria-hidden="true" />
            </label>
          ) : selected ? (
            <span className="pk-select is-selected" title="Selected">
              <Check size={15} aria-hidden="true" />
              <span className="sr-only">Selected</span>
            </span>
          ) : null}
          <button
            type="button"
            className="pk-toggle"
            aria-expanded={open}
            aria-controls={open ? detailsId : undefined}
            aria-label={`${open ? "Close" : "Open"} Team ${label}: ${canEdit ? "note, tags, tier and order" : "details"}`}
            onClick={onToggle}
          >
            <ChevronDown size={16} aria-hidden="true" />
          </button>
        </span>
      </div>
      {open && (
        <div className="pk-open" id={detailsId}>
          {stats?.matches ? (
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
          ) : null}
          <div className="pk-open-side">
            {canEdit ? (
              <NoteEditor
                label={`Notes for Team ${label}`}
                saved={ranking?.note ?? ""}
                disabled={saving}
                onSave={onNote}
              />
            ) : (
              <p className="pk-read-note">{savedNoteText || "No note yet."}</p>
            )}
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
                      Tags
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
                      {categories.find((category) => category.id === currentTier)?.name ?? "Tier"}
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
          </div>
        </div>
      )}
    </article>
  );
}
