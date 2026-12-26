"use client";

import { useState } from "react";
import {
  EXTRA_ANSWERS_KEY,
  finishExtraAnswers,
  missingExtraAnswers,
  readExtraAnswers,
  seasonById,
  type ExtraAnswer,
  type ExtraQuestion,
} from "@wildcard/shared/src/seasons";
import { useRouter } from "next/navigation";
import { ExtraQuestions } from "@/components/scouting-blocks/extra-questions";
import { SearchableTeamSelect } from "@/components/searchable-team-select";
import { needsConnection } from "@/lib/connection";
import { removeQueuedScoutingEntry, saveScoutingEntry } from "@/lib/offline-scouting-queue";
import { updateManualScoutingEntry } from "./actions";
import { ManualFields, type ManualPayload } from "./manual-fields";

type EntryType = "pre_scout" | "pit";
type Team = { id: string; number: number; displayNumber?: string; name: string };
type Payload = ManualPayload;

const title: Record<EntryType, string> = { pre_scout: "Pre-scouting", pit: "Pit scouting" };

function initialPayloadValue(value: Record<string, unknown> | undefined): Payload {
  return Object.fromEntries(
    Object.entries(value ?? {}).filter(([, fieldValue]) => typeof fieldValue === "string"),
  ) as Payload;
}

export function ManualScouting({
  seasonId,
  extraQuestions = [],
  eventId,
  organizationId,
  scoutUserId,
  teams,
  type = "pre_scout",
  restricted = false,
  markedTeamIds = [],
  editingEntryId,
  initialTeamId = "",
  initialPayload,
  returnTo,
}: {
  seasonId: string;
  extraQuestions?: ExtraQuestion[];
  eventId: string;
  organizationId: string;
  scoutUserId: string;
  teams: Team[];
  type?: EntryType;
  restricted?: boolean;
  markedTeamIds?: string[];
  editingEntryId?: string;
  initialTeamId?: string;
  initialPayload?: Record<string, unknown>;
  returnTo?: string;
}) {
  const season = seasonById(seasonId);
  const form = season.manualForms[type];
  const router = useRouter();
  const [teamId, setTeamId] = useState(initialTeamId);
  const [payload, setPayload] = useState<Payload>(() => initialPayloadValue(initialPayload));
  const [extraAnswers, setExtraAnswers] = useState<ExtraAnswer[]>(() => readExtraAnswers(initialPayload));
  const [message, setMessage] = useState("");
  const [messageIsError, setMessageIsError] = useState(false);
  const [entryId, setEntryId] = useState(
    () => editingEntryId || (typeof window === "undefined" ? "" : crypto.randomUUID()),
  );
  const [saving, setSaving] = useState(false);
  const sorted = [...teams].sort((a, b) => a.number - b.number);
  // Every new report gets its own permanent ID; reusing one would overwrite the report just sent.
  const resetForNewReport = (nextMessage: string) => {
    setTeamId("");
    setPayload({});
    setExtraAnswers([]);
    setEntryId(crypto.randomUUID());
    setMessage(nextMessage);
  };

  async function submit() {
    if (saving) return;
    setMessage("");
    setMessageIsError(true);
    if (!teamId) return setMessage("Choose a team.");
    if (!entryId || !organizationId || !scoutUserId) return setMessage("Sign in again before submitting.");
    const missing = missingExtraAnswers(extraQuestions, extraAnswers);
    if (missing) return setMessage(missing);
    const extra = finishExtraAnswers(extraQuestions, extraAnswers, { newReport: !editingEntryId });
    const fullPayload = { ...payload, ...(extra.length ? { [EXTRA_ANSWERS_KEY]: extra } : {}) };
    const entry = {
      id: entryId,
      organization_id: organizationId,
      event_id: eventId,
      team_id: teamId,
      match_id: null,
      assignment_id: null,
      scout_user_id: scoutUserId,
      entry_type: type,
      form_version: form.formVersion,
      payload: fullPayload,
      status: "submitted" as const,
      submitted_at: new Date().toISOString(),
    };
    setSaving(true);
    try {
      const { error, outcome } = editingEntryId
        ? {
            error: (
              await needsConnection(
                updateManualScoutingEntry({
                  entryId: editingEntryId,
                  entryType: type,
                  payload: fullPayload,
                }),
              )
            ).error,
            outcome: "uploaded" as const,
          }
        : await saveScoutingEntry(entry);
      if (outcome === "queued") {
        setMessageIsError(false);
        if (!editingEntryId)
          return resetForNewReport(
            `${title[type]} saved on this device and will upload automatically when you reconnect. Start the next report when you are ready.`,
          );
        return setMessage(
          `${title[type]} saved on this device and will upload automatically when you reconnect.`,
        );
      }
      if (error) return setMessage(error);
      // An older copy still waiting on this device must not overwrite the edit later.
      if (editingEntryId) await removeQueuedScoutingEntry(entryId).catch(() => undefined);
      setMessageIsError(false);
      if (type === "pit" && !editingEntryId)
        return resetForNewReport("Pit scouting saved. Start a new report when you are ready.");
      if (!editingEntryId)
        resetForNewReport(
          `${title[type]} saved to this team’s record. Choose the next team when you are ready.`,
        );
      else setMessage("Changes saved.");
      if (returnTo) router.replace(returnTo);
    } catch (reason) {
      setMessageIsError(true);
      setMessage(
        `Could not save this report${reason instanceof Error && reason.message ? `: ${reason.message}` : ""}. Your entries are still on this screen; try again.`,
      );
    } finally {
      setSaving(false);
    }
  }

  const selectedTeam = sorted.find((team) => team.id === teamId);
  const introMessage = editingEntryId
    ? "This report stays with its original team and event."
    : restricted
      ? "An admin assigns your teams. Pick one to begin."
      : null;
  const submitLabel = type === "pit" ? "Submit pit report" : "Submit pre-scout report";
  if (restricted && !sorted.length)
    return (
      <section className="sc-panel sc-empty">
        <h2 className="sc-empty-title">No teams assigned yet</h2>
        <p className="muted">Ask an admin to assign you pre-scout teams.</p>
      </section>
    );
  return (
    <section className={`sc-entry ${type === "pit" ? "pit" : "pre-scout"}`}>
      <div className="sc-panel sc-entry-team">
        <div className="sc-panel-head">
          <div>
            <h2>{editingEntryId ? "Edit report" : "Team"}</h2>
            {introMessage && <p className="muted">{introMessage}</p>}
          </div>
          {selectedTeam && (
            <span className="team-tag lg" aria-hidden="true">
              {selectedTeam.displayNumber ?? selectedTeam.number}
            </span>
          )}
        </div>
        <div className="field">
          {editingEntryId ? (
            <div className="sc-selection" aria-label="Selected team">
              {selectedTeam ? (
                <>
                  <b>{selectedTeam.displayNumber ?? selectedTeam.number}</b>
                  <span>{selectedTeam.name}</span>
                </>
              ) : (
                "Team unavailable"
              )}
            </div>
          ) : (
            <>
              <label htmlFor="team" className="sr-only">
                Team
              </label>
              <SearchableTeamSelect
                id="team"
                value={teamId}
                onValueChange={setTeamId}
                teams={sorted}
                markedTeamIds={markedTeamIds}
                markedTeamLabel={type === "pit" ? "Pit report submitted" : "Pre-scout report submitted"}
              />
            </>
          )}
        </div>
      </div>
      <div className="sc-panel">
        <div className="sc-fields">
          <ManualFields form={form} fieldArt={season.fieldArt} payload={payload} setPayload={setPayload} />
        </div>
      </div>
      <ExtraQuestions
        questions={extraQuestions}
        answers={extraAnswers}
        onChange={setExtraAnswers}
        disabled={saving}
      />
      <div className="sc-action-dock">
        {message && (
          <p
            role={messageIsError ? "alert" : "status"}
            className={`sc-message${messageIsError ? " error" : ""}`}
          >
            {message}
          </p>
        )}
        <div className="match-action-bar single">
          <button type="button" className="button sc-submit" disabled={saving} onClick={submit}>
            {saving ? "Saving…" : editingEntryId ? "Save changes" : submitLabel}
          </button>
        </div>
      </div>
    </section>
  );
}
