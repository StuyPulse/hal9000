import { useEffect, useRef, useState, type ComponentType } from "react";
import { useRouter } from "next/navigation";
import {
  EXTRA_ANSWERS_KEY,
  finishExtraAnswers,
  missingExtraAnswers,
  readExtraAnswers,
  type ExtraAnswer,
  type ExtraQuestion,
} from "@wildcard/shared/src/seasons";
import { AppSelect } from "@/components/app-select";
import { SearchableTeamSelect, type TeamOption } from "@/components/searchable-team-select";
import {
  getQueuedScoutingEntry,
  queueScoutingEntry,
  removeQueuedScoutingEntry,
  tryUpsertScoutingEntry,
} from "@/lib/offline-scouting-queue";
import { updateMatchScoutingEntry } from "@/app/scout/match/[matchId]/actions";
import { chooseMatchEntryId, matchEntryStorageKey } from "@/app/scout/match/[matchId]/entry-key";
import type { DefenseTeam } from "./defense-block";

/**
 * The game-agnostic half of a match form: which report ID to write, the
 * offline queue, manual match details, saving and the action dock. A
 * season's match form only arranges blocks and builds its payload.
 */

/** Props every season's match form accepts. Pages pass these; all serializable. */
export type MatchFormProps = {
  eventId: string;
  organizationId: string;
  scoutUserId: string;
  matchId?: string;
  teamId: string;
  assignmentId?: string;
  alliance?: "red" | "blue" | "manual";
  otherTeams: DefenseTeam[];
  manualMatch?: { stage: string; label?: string; alliance?: "red" | "blue" };
  manualTeams?: TeamOption[];
  editingEntryId?: string;
  /** The viewer's saved draft for this match and team, loaded by the page with its payload in `initialPayload`. */
  draftEntryId?: string;
  /** The viewer's reports for this slot that are already past draft; their IDs are never reused for a new report. */
  submittedEntryIds?: string[];
  initialPayload?: Record<string, unknown>;
  /** Questions an admin added to the match form. */
  extraQuestions?: ExtraQuestion[];
  returnTo?: string;
  /** The page may be an old saved copy, so it cannot know which drafts the server has. */
  mayBeOutdated?: boolean;
};
export type MatchFormBodyProps = Omit<
  MatchFormProps,
  "draftEntryId" | "submittedEntryIds" | "mayBeOutdated"
> & {
  entryId: string;
  storageKey: string | null;
  initiallySubmitted: boolean;
};

const manualStageOptions = [
  { value: "qualification", label: "Qualification" },
  { value: "practice", label: "Practice" },
  { value: "quarterfinal", label: "Quarterfinal" },
  { value: "semifinal", label: "Semifinal" },
  { value: "final", label: "Final" },
  { value: "other", label: "Other / exception" },
];
const asRecord = (value: unknown): Record<string, unknown> =>
  value && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : {};
const manualStageValue = (stage: string | undefined) => {
  const value = stage?.trim().toLowerCase() ?? "";
  return manualStageOptions.some((option) => option.value === value) ? value : "other";
};
const manualStageLabel = (stage: string) =>
  manualStageOptions.find((option) => option.value === stage)?.label ?? "Other / exception";

function readStoredId(key: string | null) {
  try {
    return key ? window.localStorage.getItem(key) : null;
  } catch {
    return null;
  }
}
function writeStoredId(key: string | null, id: string | null) {
  try {
    if (key) {
      if (id) window.localStorage.setItem(key, id);
      else window.localStorage.removeItem(key);
    }
  } catch {
    /* Private browsing can block storage; the server draft still reopens. */
  }
}

/** Alliance colour for tiles and the form's tone class. */
export const allianceTone = (alliance: MatchFormProps["alliance"]): "red" | "blue" | "graphite" =>
  alliance === "red" || alliance === "blue" ? alliance : "graphite";

/**
 * Picks the report's permanent ID (editing, server draft, remembered local ID
 * or a new UUID), then reopens a newer copy waiting in the offline queue, and
 * renders `body` with it.
 */
export function MatchEntryLoader({
  body: Body,
  draftEntryId,
  submittedEntryIds,
  mayBeOutdated,
  ...props
}: MatchFormProps & { body: ComponentType<MatchFormBodyProps> }) {
  const { editingEntryId, scoutUserId, matchId, teamId, manualMatch } = props;
  const storageKey = editingEntryId
    ? null
    : matchEntryStorageKey({
        scoutUserId,
        teamId,
        matchId,
        manualStage: manualMatch?.stage,
        manualLabel: manualMatch?.label,
      });
  const [entryId, setEntryId] = useState(() => {
    if (typeof window === "undefined") return "";
    const { id } = chooseMatchEntryId({
      editingEntryId,
      draftEntryId,
      storedId: readStoredId(storageKey),
      submittedEntryIds,
      createId: () => crypto.randomUUID(),
    });
    writeStoredId(storageKey, id);
    return id;
  });
  const checkedStoredId = useRef(false);
  // A version saved on this device but not uploaded yet is newer than anything the server sent.
  const [queued, setQueued] = useState<{ payload: Record<string, unknown>; submitted: boolean } | null>(null);
  useEffect(() => {
    if (!entryId || editingEntryId) return;
    let cancelled = false;
    getQueuedScoutingEntry(entryId)
      .then((entry) => {
        if (cancelled) return;
        if (entry?.entry_type === "match")
          setQueued({ payload: entry.payload, submitted: entry.status === "submitted" });
        else if (mayBeOutdated && !checkedStoredId.current) {
          // This ID may belong to a draft only the server has; saving a blank form under it would erase that draft.
          const id = crypto.randomUUID();
          writeStoredId(storageKey, id);
          setEntryId(id);
        }
        checkedStoredId.current = true;
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [entryId, editingEntryId, mayBeOutdated, storageKey]);
  return (
    <Body
      key={queued ? "queued" : entryId}
      {...props}
      entryId={entryId}
      storageKey={storageKey}
      initiallySubmitted={Boolean(queued?.submitted)}
      initialPayload={queued?.payload ?? props.initialPayload ?? {}}
    />
  );
}

/**
 * Saving for a match form. `save(finalize, buildPayload)` validates manual
 * match details, adds report_source and manual_match to the season payload,
 * uploads by entry ID (or queues offline), and navigates away when done.
 */
export function useMatchReport(props: MatchFormBodyProps, formVersion: number) {
  const {
    eventId,
    organizationId,
    scoutUserId,
    matchId,
    teamId,
    assignmentId,
    alliance = "red",
    manualMatch,
    editingEntryId,
    initialPayload = {},
    extraQuestions = [],
    returnTo,
    entryId,
    storageKey,
    initiallySubmitted,
  } = props;
  const [manualStage, setManualStage] = useState<string>(() => manualStageValue(manualMatch?.stage));
  const [manualMatchNumber, setManualMatchNumber] = useState<string>(() => manualMatch?.label ?? "");
  const [message, setMessage] = useState(() =>
    initiallySubmitted
      ? "This report is submitted and saved on this device. It uploads automatically when you reconnect."
      : "",
  );
  const [messageIsError, setMessageIsError] = useState(false);
  const [extraAnswers, setExtraAnswers] = useState<ExtraAnswer[]>(() => readExtraAnswers(initialPayload));
  const [saving, setSaving] = useState(false);
  const [submitted, setSubmitted] = useState(initiallySubmitted);

  async function save(finalize: boolean, buildPayload: () => Record<string, unknown>) {
    if (saving || submitted || !entryId) return;
    setMessage("");
    setMessageIsError(false);
    if (!organizationId || !scoutUserId) {
      setMessage("Sign in again before saving.");
      setMessageIsError(true);
      return;
    }
    if (manualMatch && manualStage !== "other" && !manualMatchNumber.trim()) {
      setMessage("Enter a match # for this manual report.");
      setMessageIsError(true);
      return;
    }
    const built = buildPayload();
    const missing = finalize && !built.no_show ? missingExtraAnswers(extraQuestions, extraAnswers) : null;
    if (missing) {
      setMessage(missing);
      setMessageIsError(true);
      return;
    }
    const extra = built.no_show
      ? []
      : finishExtraAnswers(extraQuestions, extraAnswers, { newReport: finalize && !editingEntryId });
    setSaving(true);
    const existingManualMatch = asRecord(initialPayload.manual_match);
    const payload = {
      ...built,
      ...(extra.length ? { [EXTRA_ANSWERS_KEY]: extra } : {}),
      // Keep the original manual label when an automatically linked report is
      // edited from the scheduled-match view.
      report_source: manualMatch || Object.keys(existingManualMatch).length ? "manual" : "scheduled",
      manual_match: manualMatch
        ? {
            stage: manualStageLabel(manualStage),
            label: manualMatchNumber.trim() || null,
            alliance: manualMatch.alliance ?? alliance,
          }
        : Object.keys(existingManualMatch).length
          ? existingManualMatch
          : null,
    };
    // The page resolved matchId from the URL's stage and number. If the scout
    // changed either, send no match so the database re-links the report.
    const manualIdentityChanged = Boolean(
      manualMatch &&
      (manualStage !== manualStageValue(manualMatch.stage) ||
        manualMatchNumber.trim() !== (manualMatch.label ?? "").trim()),
    );
    const linkedMatchId = manualIdentityChanged ? null : (matchId ?? null);
    const submittedAt = finalize ? new Date().toISOString() : null;
    const entry = {
      id: entryId,
      organization_id: organizationId,
      event_id: eventId,
      team_id: teamId,
      match_id: linkedMatchId,
      assignment_id: assignmentId ?? null,
      scout_user_id: scoutUserId,
      entry_type: "match" as const,
      form_version: formVersion,
      payload,
      status: finalize ? ("submitted" as const) : ("draft" as const),
      submitted_at: submittedAt,
    };
    let navigate = false;
    try {
      const { error, shouldQueue } = editingEntryId
        ? {
            error:
              (
                await updateMatchScoutingEntry({
                  entryId: editingEntryId,
                  payload,
                  ...(manualMatch ? { teamId, matchId: linkedMatchId } : {}),
                })
              ).error ?? null,
            shouldQueue: false,
          }
        : await tryUpsertScoutingEntry(entry);
      if (shouldQueue) {
        await queueScoutingEntry(entry);
        if (finalize) {
          setSubmitted(true);
          writeStoredId(storageKey, null);
        }
        setMessage(
          finalize
            ? "Report saved on this device. It will submit automatically when you reconnect."
            : "Draft saved on this device. It will sync automatically when you reconnect.",
        );
        return;
      }
      if (error) {
        setMessage(error);
        setMessageIsError(true);
        return;
      }
      // The report is on the server. A failed cleanup of an older local copy
      // only means the queue re-sends the same ID later, which is safe.
      // The database completes the matching assignment on submitted match reports.
      // That also covers reports opened from the scheduled-match picker.
      try {
        await removeQueuedScoutingEntry(entryId);
      } catch {
        /* non-fatal */
      }
      if (finalize) {
        setSubmitted(true);
        writeStoredId(storageKey, null);
      }
      setMessage(
        editingEntryId
          ? "Changes saved."
          : finalize
            ? "Scout report submitted and visible in team history."
            : "Draft saved.",
      );
      navigate = Boolean(editingEntryId || finalize);
    } catch (reason) {
      setMessage(
        `Could not save this report${reason instanceof Error && reason.message ? `: ${reason.message}` : ""}. Your entries are still on this screen; try again.`,
      );
      setMessageIsError(true);
    } finally {
      setSaving(false);
    }
    if (navigate) {
      // Assignment cards are Server Components. A full navigation here makes
      // their completed state visible immediately instead of restoring a stale
      // client-side route from history.
      if (returnTo) window.location.assign(returnTo);
      else if (assignmentId) window.location.assign("/dashboard");
      else {
        const previous = document.referrer ? new URL(document.referrer) : null;
        const sameOriginReturnTo =
          previous?.origin === window.location.origin
            ? `${previous.pathname}${previous.search}${previous.hash}`
            : "/scout/match";
        window.location.assign(sameOriginReturnTo);
      }
    }
  }

  return {
    manualStage,
    setManualStage,
    manualMatchNumber,
    setManualMatchNumber,
    message,
    messageIsError,
    saving,
    submitted,
    extraQuestions,
    extraAnswers,
    setExtraAnswers,
    save,
  };
}

export type MatchReport = ReturnType<typeof useMatchReport>;

/** Stage, match number and (when editing) team for a manual report. Renders nothing for scheduled matches. */
export function ManualMatchDetails({ props, report }: { props: MatchFormBodyProps; report: MatchReport }) {
  const router = useRouter();
  const { manualMatch, editingEntryId, manualTeams, teamId, returnTo } = props;
  const { manualStage, setManualStage, manualMatchNumber, setManualMatchNumber, saving, submitted } = report;
  if (!manualMatch) return null;
  return (
    <div className="sc-section manual-match-details">
      <h2 className="sc-section-title">Match details</h2>
      <div className="sc-fields">
        <div className="field">
          <label>Match type</label>
          <AppSelect
            ariaLabel="Manual match type"
            value={manualStage}
            onValueChange={setManualStage}
            disabled={saving || submitted}
            options={manualStageOptions}
          />
        </div>
        <div className="field">
          <label htmlFor="manual-match-number">Match # {manualStage === "other" ? "(optional)" : ""}</label>
          <input
            id="manual-match-number"
            type="text"
            disabled={saving || submitted}
            value={manualMatchNumber}
            onChange={(event) => setManualMatchNumber(event.target.value)}
            placeholder={manualStage === "other" ? "Optional label" : "e.g. 18"}
          />
        </div>
        {editingEntryId && manualTeams && (
          <div className="field">
            <label htmlFor="manual-report-team">Team</label>
            <SearchableTeamSelect
              id="manual-report-team"
              value={teamId}
              teams={manualTeams}
              emptyLabel=""
              disabled={saving || submitted}
              onValueChange={(nextTeamId) => {
                if (!nextTeamId || nextTeamId === teamId) return;
                const params = new URLSearchParams({ edit: editingEntryId, team: nextTeamId });
                if (returnTo) params.set("returnTo", returnTo);
                router.replace(`/scout/match/manual?${params.toString()}`);
              }}
            />
            <p className="field-hint">Changing the team re-links the scheduled match when you save.</p>
          </div>
        )}
      </div>
    </div>
  );
}

/**
 * Sticky save bar: status message, an optional "Robot broke" shortcut,
 * Save draft (new reports only) and Submit / Save changes.
 */
export function MatchActionDock({
  report,
  editing,
  noShow,
  onSave,
  broke,
  onReportBreak,
}: {
  report: MatchReport;
  editing: boolean;
  noShow: boolean;
  onSave: (finalize: boolean) => void;
  broke?: boolean;
  onReportBreak?: () => void;
}) {
  const { message, messageIsError, saving, submitted } = report;
  const disabled = noShow || saving || submitted;
  return (
    <div className="sc-action-dock">
      {message && (
        <p
          role={messageIsError ? "alert" : "status"}
          className={`sc-message${messageIsError ? " error" : ""}`}
        >
          {message}
        </p>
      )}
      <div className={`match-action-bar${editing ? " editing" : ""}${noShow ? " no-show" : ""}`}>
        {!noShow && onReportBreak && (
          <button
            type="button"
            className={`sc-broke${broke ? " on" : ""}`}
            disabled={disabled}
            aria-pressed={Boolean(broke)}
            onClick={onReportBreak}
          >
            {broke ? "Broke ✓" : "Robot broke"}
          </button>
        )}
        {!editing && (
          <button
            type="button"
            className="button secondary"
            disabled={saving || submitted}
            onClick={() => onSave(false)}
          >
            Save draft
          </button>
        )}
        <button
          type="button"
          className="button sc-submit"
          disabled={saving || submitted}
          onClick={() => onSave(true)}
        >
          {saving ? "Saving…" : submitted ? "Submitted" : editing ? "Save changes" : "Submit report"}
        </button>
      </div>
    </div>
  );
}
