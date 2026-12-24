const keyPrefix = "hal9000:match-entry";
const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

type KeyInput = {
  scoutUserId: string;
  teamId: string;
  matchId?: string | null;
  manualStage?: string | null;
  manualLabel?: string | null;
};

/** One local key per scout and report slot. A known match always wins over the
 * manual label so scheduled and manual entry for the same slot share one ID.
 * Unlabeled manual reports have no slot and always start a new report. */
export function matchEntryStorageKey({ scoutUserId, teamId, matchId, manualStage, manualLabel }: KeyInput) {
  if (!scoutUserId || !teamId) return null;
  if (matchId) return `${keyPrefix}:${scoutUserId}:${matchId}:${teamId}`;
  const label = manualLabel?.trim();
  if (!label) return null;
  return `${keyPrefix}:${scoutUserId}:manual:${(manualStage ?? "other").trim().toLowerCase()}:${label.toLowerCase()}:${teamId}`;
}

type ChooseInput = {
  editingEntryId?: string;
  draftEntryId?: string;
  storedId: string | null;
  submittedEntryIds?: string[];
  createId: () => string;
};

/** Editing and a saved server draft keep their ID. A remembered local ID is reused
 * only while it is not a report the server already has as submitted. */
export function chooseMatchEntryId({
  editingEntryId,
  draftEntryId,
  storedId,
  submittedEntryIds = [],
  createId,
}: ChooseInput) {
  if (editingEntryId) return { id: editingEntryId, source: "editing" as const };
  if (draftEntryId) return { id: draftEntryId, source: "draft" as const };
  if (storedId && uuidPattern.test(storedId) && !submittedEntryIds.includes(storedId))
    return { id: storedId, source: "stored" as const };
  return { id: createId(), source: "new" as const };
}
