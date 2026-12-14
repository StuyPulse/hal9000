"use client";

import { useState, type CSSProperties } from "react";
import { REBUILT_2026 } from "@wildcard/shared/src/seasons";
import { useRouter } from "next/navigation";
import { AppSelect } from "@/components/app-select";
import { AutoPathDrawer } from "@/components/auto-path-drawer";
import { SearchableTeamSelect } from "@/components/searchable-team-select";
import { queueScoutingEntry, removeQueuedScoutingEntry, tryUpsertScoutingEntry } from "@/lib/offline-scouting-queue";
import { updateManualScoutingEntry } from "./actions";

type EntryType = "pre_scout" | "pit";
type Team = { id: string; number: number; displayNumber?: string; name: string };
type Payload = Record<string, string>;

const preScoutFields: [string, string, string][] = [
  ["autos", "Autos: position, estimated fuel, path", "e.g. Position 3 → HUB, 20 fuel"],
  ["active_shift", "Active HUB strategy", "e.g. Scores from depot, then ferries"],
  ["inactive_shift", "Inactive HUB strategy", "e.g. Collects from floor and stages fuel"],
  ["traversal", "Bump / trench preference", "e.g. Uses trench both directions"],
  ["with_them", "Strategy with them", "e.g. Leave depot lane open"],
  ["against_them", "Strategy against them", "e.g. Block their preferred lane"],
  ["notes", "Notes", "Useful scouting observations"],
];
const title: Record<EntryType, string> = { pre_scout: "Pre scouting", pit: "Pit scouting" };
const experienceOptions = [0, 1, 2, 3].map((years) => ({ value: String(years), label: `${years} ${years === 1 ? "year" : "years"}` })).concat({ value: "4+", label: "4+ years" });

function clamp(value: number, minimum: number, maximum: number) {
  return Math.min(maximum, Math.max(minimum, Number.isFinite(value) ? value : minimum));
}

function Field({ id, label, value, placeholder, onChange, helper }: { id: string; label: string; value: string; placeholder: string; onChange: (value: string) => void; helper?: string }) {
  return <div className="field"><label htmlFor={id}>{label}</label>{helper && <p className="field-hint">{helper}</p>}<textarea id={id} value={value} onChange={(event) => onChange(event.target.value)} placeholder={placeholder}/></div>;
}

function PitFields({ payload, setPayload }: { payload: Payload; setPayload: (next: (current: Payload) => Payload) => void }) {
  const length = clamp(Number(payload.drivetrain_length ?? 0), 0, 55);
  const width = clamp(Number(payload.drivetrain_width ?? 0), 0, 55);
  const hopper = clamp(Number(payload.hopper_capacity ?? 0), 0, 500);
  const weight = clamp(Number(payload.robot_weight ?? 0), 0, 135);
  const traversal = new Set((payload.traversal ?? "").split(",").filter((value) => value === "bump" || value === "trench"));
  const perimeter = 2 * (length + width);

  function set(id: string, value: string) {
    setPayload((current) => ({ ...current, [id]: value }));
  }

  function setDimensions(nextLength: number, nextWidth: number) {
    const safeLength = clamp(Math.round(nextLength * 2) / 2, 0, 55);
    const safeWidth = clamp(Math.round(nextWidth * 2) / 2, 0, 55);
    setPayload((current) => ({ ...current, drivetrain_length: String(safeLength), drivetrain_width: String(safeWidth), dimensions: `${safeLength} in × ${safeWidth} in (${2 * (safeLength + safeWidth)} in perimeter)` }));
  }

  function setTraversal(value: "bump" | "trench") {
    const next = new Set(traversal);
    if (next.has(value)) next.delete(value);
    else next.add(value);
    set("traversal", [...next].join(","));
  }

  return <>
    <div className="field"><label htmlFor="driver-experience">Driver experience</label><AppSelect id="driver-experience" ariaLabel="Driver experience" value={payload.driver_experience ?? ""} onValueChange={(value) => set("driver_experience", value)} options={[{ value: "", label: "Choose experience…" }, ...experienceOptions]}/></div>
    <div className="field"><label htmlFor="operator-experience">Operator experience</label><AppSelect id="operator-experience" ariaLabel="Operator experience" value={payload.operator_experience ?? ""} onValueChange={(value) => set("operator_experience", value)} options={[{ value: "", label: "Choose experience…" }, { value: "none", label: "No operator" }, ...experienceOptions]}/></div>
    <Field id="contact-info" label="Team contact info" value={payload.contact_info ?? ""} onChange={(value) => set("contact_info", value)} placeholder="e.g. Avery Chen — student drive coach — achen@example.com" helper="Include the person’s role: student, mentor, coach, or another contact."/>
    <div className="field scouting-range-field"><label>Drivetrain dimensions without bumpers</label><p className={perimeter > 110 ? "field-hint range-warning" : "field-hint"}>Perimeter: <strong>{perimeter} in / 110 in max</strong>.</p><div className="scouting-range-pair"><RangeInput id="drivetrain-length" label="Length" value={length} onChange={(value) => setDimensions(value, width)}/><RangeInput id="drivetrain-width" label="Width" value={width} onChange={(value) => setDimensions(length, value)}/></div></div>
    <div className="field scouting-range-field"><label htmlFor="robot-weight">Robot weight</label><p className="field-hint">Maximum 135 lb.</p><div className="scouting-range-with-input"><input id="robot-weight" className="scouting-slider" style={{ "--range-progress": `${(weight / 135) * 100}%` } as CSSProperties} type="range" min="0" max="135" step="1" value={weight} onChange={(event) => set("robot_weight", event.target.value)}/><input aria-label="Robot weight" type="number" min="0" max="135" value={payload.robot_weight === "0" ? "" : payload.robot_weight ?? ""} onChange={(event) => { const digits = event.target.value.replace(/\D/g, "").slice(0, 3); set("robot_weight", digits ? String(Math.min(135, Number(digits))) : ""); }} onBlur={() => set("robot_weight", String(clamp(Math.round(Number(payload.robot_weight ?? 0)), 0, 135)))} inputMode="numeric"/><span>lb</span></div></div>
    <div className="field scouting-range-field"><label htmlFor="hopper-capacity">Maximum hopper capacity</label><div className="scouting-range-with-input"><input id="hopper-capacity" className="scouting-slider" style={{ "--range-progress": `${(hopper / 500) * 100}%` } as CSSProperties} type="range" min="0" max="500" step="10" value={hopper} onChange={(event) => set("hopper_capacity", event.target.value)}/><input aria-label="Maximum hopper capacity" type="number" min="0" max="500" value={payload.hopper_capacity === "0" ? "" : payload.hopper_capacity ?? ""} onChange={(event) => set("hopper_capacity", event.target.value.replace(/\D/g, "").slice(0, 3))} onBlur={() => set("hopper_capacity", String(clamp(Math.round(Number(payload.hopper_capacity ?? 0) / 10) * 10, 0, 500)))} inputMode="numeric"/><span>fuel</span></div></div>
    <Field id="teleop-active-hub" label="Teleop strategy — active HUB" value={payload.teleop_active_hub ?? ""} onChange={(value) => set("teleop_active_hub", value)} placeholder="e.g. Cycles DEPOT → active HUB"/>
    <Field id="teleop-inactive-hub" label="Teleop strategy — inactive HUB" value={payload.teleop_inactive_hub ?? ""} onChange={(value) => set("teleop_inactive_hub", value)} placeholder="e.g. Collects and stages fuel while inactive"/>
    <Field id="offseason" label="Offseason drive-team plans" value={payload.offseason ?? ""} onChange={(value) => set("offseason", value)} placeholder="e.g. Two events planned before build season"/>
    <Field id="scoring-area" label="Preferred scoring area" value={payload.scoring_area ?? ""} onChange={(value) => set("scoring_area", value)} placeholder="e.g. Near-side HUB"/>
    <fieldset className="field pit-traversal"><legend>Traversal</legend><p className="field-hint">Select every route the robot can use.</p><div className="traversal-options"><button type="button" aria-pressed={traversal.has("bump")} className={traversal.has("bump") ? "active" : ""} onClick={() => setTraversal("bump")}><strong>Bump</strong><small>Can cross the bump</small></button><button type="button" aria-pressed={traversal.has("trench")} className={traversal.has("trench") ? "active" : ""} onClick={() => setTraversal("trench")}><strong>Trench</strong><small>Can use the trench</small></button></div></fieldset>
    <Field id="comments" label="Additional comments" value={payload.comments ?? ""} onChange={(value) => set("comments", value)} placeholder="Anything a strategist should know"/>
    <div className="field auto-path-field"><label>Autonomous routines / paths</label><AutoPathDrawer value={payload.auto_routines_drawing ?? ""} onChange={(value) => set("auto_routines_drawing", value)}/><label className="auto-notes-label" htmlFor="auto-routines-notes">Auton notes</label><textarea id="auto-routines-notes" value={payload.auto_routines_notes ?? ""} onChange={(event) => set("auto_routines_notes", event.target.value)} placeholder={"Red — scores preload, then returns through the trench\nBlue — collects from DEPOT before shooting\nGreen — alternate routine"}/></div>
  </>;
}

function RangeInput({ id, label, value, onChange }: { id: string; label: string; value: number; onChange: (value: number) => void }) {
  return <label htmlFor={id}><span>{label} <strong>{value} in</strong></span><div className="scouting-range-with-input"><input id={id} className="scouting-slider" style={{ "--range-progress": `${(value / 55) * 100}%` } as CSSProperties} type="range" min="0" max="55" step="0.5" value={value} onChange={(event) => onChange(Number(event.target.value))}/><input aria-label={`${label} drivetrain dimension`} type="number" min="0" max="55" step="0.5" value={value === 0 ? "" : value} inputMode="decimal" onChange={(event) => onChange(Number(event.currentTarget.value))} onBlur={(event) => onChange(Math.round(clamp(Number(event.currentTarget.value), 0, 55) * 2) / 2)}/><span>in</span></div></label>;
}

function initialPayloadValue(value: Record<string, unknown> | undefined): Payload {
  return Object.fromEntries(Object.entries(value ?? {}).filter(([, fieldValue]) => typeof fieldValue === "string")) as Payload;
}

export function ManualScouting({ eventId, organizationId, scoutUserId, teams, type = "pre_scout", restricted = false, markedTeamIds = [], editingEntryId, initialTeamId = "", initialPayload, returnTo }: { eventId: string; organizationId: string; scoutUserId: string; teams: Team[]; type?: EntryType; restricted?: boolean; markedTeamIds?: string[]; editingEntryId?: string; initialTeamId?: string; initialPayload?: Record<string, unknown>; returnTo?: string }) {
  const router = useRouter();
  const [teamId, setTeamId] = useState(initialTeamId);
  const [payload, setPayload] = useState<Payload>(() => initialPayloadValue(initialPayload));
  const [message, setMessage] = useState("");
  const [messageIsError, setMessageIsError] = useState(false);
  const [entryId, setEntryId] = useState(() => editingEntryId || (typeof window === "undefined" ? "" : crypto.randomUUID()));
  const [saving, setSaving] = useState(false);
  const sorted = [...teams].sort((a, b) => a.number - b.number);
  const set = (id: string, value: string) => setPayload((current) => ({ ...current, [id]: value }));
  // Every new report gets its own permanent ID; reusing one would overwrite the report just sent.
  const resetForNewReport = (nextMessage: string) => {
    setTeamId("");
    setPayload({});
    setEntryId(crypto.randomUUID());
    setMessage(nextMessage);
  };

  async function submit() {
    if (saving) return;
    setMessage("");
    setMessageIsError(true);
    if (!teamId) return setMessage("Choose a team.");
    if (!entryId || !organizationId || !scoutUserId) return setMessage("Sign in again before submitting.");
    const entry = { id: entryId, organization_id: organizationId, event_id: eventId, team_id: teamId, match_id: null, assignment_id: null, scout_user_id: scoutUserId, entry_type: type, form_version: REBUILT_2026.formVersions[type], payload, status: "submitted" as const, submitted_at: new Date().toISOString() };
    setSaving(true);
    try {
      const { error, shouldQueue } = editingEntryId
        ? { error: (await updateManualScoutingEntry({ entryId: editingEntryId, entryType: type, payload })).error, shouldQueue: false }
        : await tryUpsertScoutingEntry(entry);
      if (shouldQueue) {
        await queueScoutingEntry(entry);
        setMessageIsError(false);
        if (!editingEntryId) return resetForNewReport(`${title[type]} saved on this device and will upload automatically when you reconnect. Start the next report when you are ready.`);
        return setMessage(`${title[type]} saved on this device and will upload automatically when you reconnect.`);
      }
      if (error) return setMessage(error);
      // The report is on the server; an older local copy re-sending the same ID later is harmless.
      try { await removeQueuedScoutingEntry(entryId); } catch { /* non-fatal */ }
      setMessageIsError(false);
      if (type === "pit" && !editingEntryId) return resetForNewReport("Pit scouting saved. Start a new report when you are ready.");
      if (!editingEntryId) resetForNewReport(`${title[type]} saved to this team’s record. Choose the next team when you are ready.`);
      else setMessage("Changes saved.");
      if (returnTo) router.replace(returnTo);
    } catch (reason) {
      setMessageIsError(true);
      setMessage(`Could not save this report${reason instanceof Error && reason.message ? `: ${reason.message}` : ""}. Your entries are still on this screen; try again.`);
    } finally {
      setSaving(false);
    }
  }

  const selectedTeam = sorted.find((team) => team.id === teamId);
  const introMessage = editingEntryId ? "This report stays with its original team and event." : restricted ? "An admin assigns your teams. Pick one to begin." : null;
  const submitLabel = type === "pit" ? "Submit pit report" : "Submit pre-scout report";
  if (restricted && !sorted.length) return <section className="sc-panel sc-empty"><h2 className="sc-empty-title">No teams assigned yet</h2><p className="muted">Ask an admin to assign you pre-scout teams.</p></section>;
  return <section className={`sc-entry ${type === "pit" ? "pit" : "pre-scout"}`}>
    <div className="sc-panel sc-entry-team">
      <div className="sc-panel-head"><div><h2>{editingEntryId ? "Edit report" : "Team"}</h2>{introMessage && <p className="muted">{introMessage}</p>}</div>{selectedTeam && <span className="team-tag lg" aria-hidden="true">{selectedTeam.displayNumber ?? selectedTeam.number}</span>}</div>
      <div className="field">{editingEntryId ? <div className="sc-selection" aria-label="Selected team">{selectedTeam ? <><b>{selectedTeam.displayNumber ?? selectedTeam.number}</b><span>{selectedTeam.name}</span></> : "Team unavailable"}</div> : <><label htmlFor="team" className="sr-only">Team</label><SearchableTeamSelect id="team" value={teamId} onValueChange={setTeamId} teams={sorted} markedTeamIds={markedTeamIds} markedTeamLabel={type === "pit" ? "Pit report submitted" : "Pre-scout report submitted"}/></>}</div>
    </div>
    <div className="sc-panel">
      <div className="sc-fields">{type === "pre_scout" && <><div className="field"><label htmlFor="average-pieces">Average game pieces scored</label><input id="average-pieces" type="text" value={payload.average_pieces ?? ""} onChange={(event) => set("average_pieces", event.target.value.replace(/\D/g, "").slice(0, 3))} inputMode="numeric" pattern="[0-9]*" maxLength={3} placeholder="e.g. 35"/></div>{preScoutFields.map(([id, label, placeholder]) => <Field key={id} id={id} label={label} value={payload[id] ?? ""} onChange={(value) => set(id, value)} placeholder={placeholder}/>)}</>}{type === "pit" && <PitFields payload={payload} setPayload={setPayload}/>}</div>
    </div>
    <div className="sc-action-dock">
      {message && <p role={messageIsError ? "alert" : "status"} className={`sc-message${messageIsError ? " error" : ""}`}>{message}</p>}
      <div className="match-action-bar single"><button type="button" className="button sc-submit" disabled={saving} onClick={submit}>{saving ? "Saving…" : editingEntryId ? "Save changes" : submitLabel}</button></div>
    </div>
  </section>;
}
