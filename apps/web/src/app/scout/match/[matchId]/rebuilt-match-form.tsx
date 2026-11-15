"use client";

import { teamNumberLabel } from "@/lib/tba-team-identity";

import { FlipHorizontal2, Plus, Trash2 } from "lucide-react";
import { useEffect, useState, type CSSProperties } from "react";
import { useRouter } from "next/navigation";
import { AppSelect } from "@/components/app-select";
import { SearchableTeamSelect, type TeamOption } from "@/components/searchable-team-select";
import { getQueuedScoutingEntry, queueScoutingEntry, removeQueuedScoutingEntry, tryUpsertScoutingEntry } from "@/lib/offline-scouting-queue";
import { updateMatchScoutingEntry } from "./actions";
import { chooseMatchEntryId, matchEntryStorageKey } from "./entry-key";

type Props = {
  eventId: string;
  organizationId: string;
  scoutUserId: string;
  matchId?: string;
  teamId: string;
  assignmentId?: string;
  alliance?: "red" | "blue" | "manual";
  otherTeams: { id: string; number: number; displayNumber?: string; alliance: "red" | "blue" | "manual" }[];
  manualMatch?: { stage: string; label?: string; alliance?: "red" | "blue" };
  manualTeams?: TeamOption[];
  editingEntryId?: string;
  /** The viewer's saved draft for this match and team, loaded by the page with its payload in `initialPayload`. */
  draftEntryId?: string;
  /** The viewer's reports for this slot that are already past draft; their IDs are never reused for a new report. */
  submittedEntryIds?: string[];
  initialPayload?: Record<string, unknown>;
  returnTo?: string;
};
type BodyProps = Omit<Props, "draftEntryId" | "submittedEntryIds"> & { entryId: string; storageKey: string | null; initiallySubmitted: boolean };
type Score = { shoot: number; ferry: number };
type BreakageIssue = { id: string; timestamp: string; tag: string; otherIssue: string };

const spots = [
  { id: "depot", label: "Depot", allianceLayout: { x: "14.6%", y: "8.5%" }, mirrorLayout: { x: "85.3%", y: "8.5%" } },
  { id: "depot-bump", label: "Depot Bump", allianceLayout: { x: "14.6%", y: "29.2%" }, mirrorLayout: { x: "85.3%", y: "29.6%" } },
  { id: "hub", label: "Hub", allianceLayout: { x: "14.6%", y: "49.8%" }, mirrorLayout: { x: "85.3%", y: "50.7%" } },
  { id: "outpost-bump", label: "Outpost Bump", allianceLayout: { x: "14.6%", y: "70.5%" }, mirrorLayout: { x: "85.3%", y: "71.7%" } },
  { id: "outpost", label: "Outpost", allianceLayout: { x: "14.6%", y: "91.1%" }, mirrorLayout: { x: "85.3%", y: "92.8%" } },
  { id: "depot-trench", label: "Depot Trench", allianceLayout: { x: "28%", y: "7.3%" }, mirrorLayout: { x: "72.6%", y: "7.6%" } },
  { id: "outpost-trench", label: "Outpost Trench", allianceLayout: { x: "28%", y: "92.7%" }, mirrorLayout: { x: "72.6%", y: "92.6%" } },
];
const tags = ["Intake broke", "Shooter broke", "Drive issue", "Electrical", "Other"];
const manualStageOptions = [
  { value: "qualification", label: "Qualification" },
  { value: "practice", label: "Practice" },
  { value: "quarterfinal", label: "Quarterfinal" },
  { value: "semifinal", label: "Semifinal" },
  { value: "final", label: "Final" },
  { value: "other", label: "Other / exception" },
];
const empty = (): Score => ({ shoot: 0, ferry: 0 });
const emptyBreakageIssue = (): BreakageIssue => ({ id: crypto.randomUUID(), timestamp: "", tag: "", otherIssue: "" });

const asNumber = (value: unknown, fallback = 0) => typeof value === "number" && Number.isFinite(value) ? Math.max(0, value) : fallback;
const asRecord = (value: unknown): Record<string, unknown> => value && typeof value === "object" && !Array.isArray(value) ? value as Record<string, unknown> : {};
const manualStageValue = (stage: string | undefined) => {
  const value = stage?.trim().toLowerCase() ?? "";
  return manualStageOptions.some((option) => option.value === value) ? value : "other";
};
const manualStageLabel = (stage: string) => manualStageOptions.find((option) => option.value === stage)?.label ?? "Other / exception";

function initialIssues(payload: Record<string, unknown>) {
  const saved = Array.isArray(payload.breakage_issues) ? payload.breakage_issues : [];
  const issues = saved.map((value) => {
    const issue = asRecord(value);
    const issueText = typeof issue.issue === "string" ? issue.issue : "";
    const tag = tags.includes(issueText) ? issueText : issueText ? "Other" : "";
    return { id: crypto.randomUUID(), timestamp: typeof issue.timestamp === "string" ? normalizeMatchTimestamp(issue.timestamp) : "", tag, otherIssue: tag === "Other" ? issueText : "" };
  });
  if (issues.length) return issues;
  const legacyIssue = typeof payload.break_tag === "string" ? payload.break_tag : "";
  const legacyTimestamp = typeof payload.break_timestamp === "string" ? normalizeMatchTimestamp(payload.break_timestamp) : "";
  if (!legacyIssue && !legacyTimestamp) return [];
  const tag = tags.includes(legacyIssue) ? legacyIssue : legacyIssue ? "Other" : "";
  return [{ id: crypto.randomUUID(), timestamp: legacyTimestamp, tag, otherIssue: tag === "Other" ? legacyIssue : "" }];
}

function normalizeMatchTimestamp(value: string) {
  const [rawMinutes = "", rawSeconds = ""] = value.split(":");
  const minutes = rawMinutes.replace(/\D/g, "").slice(0, 1);
  const seconds = rawSeconds.replace(/\D/g, "").slice(0, 2);
  if (!minutes && !seconds) return "";
  return `${minutes || "0"}:${String(Math.min(59, Number(seconds || 0))).padStart(2, "0")}`;
}

function readStoredId(key: string | null) {
  try { return key ? window.localStorage.getItem(key) : null; } catch { return null; }
}
function writeStoredId(key: string | null, id: string | null) {
  try { if (key) { if (id) window.localStorage.setItem(key, id); else window.localStorage.removeItem(key); } } catch { /* Private browsing can block storage; the server draft still reopens. */ }
}

export function RebuiltMatchForm({ draftEntryId, submittedEntryIds, ...props }: Props) {
  const { editingEntryId, scoutUserId, matchId, teamId, manualMatch } = props;
  const storageKey = editingEntryId ? null : matchEntryStorageKey({ scoutUserId, teamId, matchId, manualStage: manualMatch?.stage, manualLabel: manualMatch?.label });
  const [entryId] = useState(() => {
    if (typeof window === "undefined") return "";
    const { id } = chooseMatchEntryId({ editingEntryId, draftEntryId, storedId: readStoredId(storageKey), submittedEntryIds, createId: () => crypto.randomUUID() });
    writeStoredId(storageKey, id);
    return id;
  });
  // A version saved on this device but not uploaded yet is newer than anything the server sent.
  const [queued, setQueued] = useState<{ payload: Record<string, unknown>; submitted: boolean } | null>(null);
  useEffect(() => {
    if (!entryId || editingEntryId) return;
    let cancelled = false;
    getQueuedScoutingEntry(entryId).then((entry) => { if (!cancelled && entry?.entry_type === "match") setQueued({ payload: entry.payload, submitted: entry.status === "submitted" }); }).catch(() => undefined);
    return () => { cancelled = true; };
  }, [entryId, editingEntryId]);
  return <MatchFormBody key={queued ? "queued" : "initial"} {...props} entryId={entryId} storageKey={storageKey} initiallySubmitted={Boolean(queued?.submitted)} initialPayload={queued?.payload ?? props.initialPayload ?? {}}/>;
}

function MatchFormBody({ eventId, organizationId, scoutUserId, matchId, teamId, assignmentId, alliance = "red", otherTeams, manualMatch, manualTeams, editingEntryId, initialPayload = {}, returnTo, entryId, storageKey, initiallySubmitted }: BodyProps) {
  const router = useRouter();
  const [noShow, setNoShow] = useState(() => Boolean(initialPayload.no_show));
  const [spot, setSpot] = useState<string | undefined>(() => typeof initialPayload.starting_spot === "string" ? initialPayload.starting_spot : undefined);
  const [auto, setAuto] = useState(() => { const score = asRecord(initialPayload.auto); return { shoot: asNumber(score.shoot), ferry: asNumber(score.ferry) }; });
  const [teleop, setTeleop] = useState(() => { const score = asRecord(initialPayload.teleop); return { shoot: asNumber(score.shoot), ferry: asNumber(score.ferry) }; });
  const [fouls, setFouls] = useState(() => asNumber(initialPayload.fouls));
  const [defense, setDefense] = useState(() => Boolean(initialPayload.defense));
  const [level, setLevel] = useState(() => Math.min(10, Math.max(1, asNumber(initialPayload.defense_level, 5))));
  const [defended, setDefended] = useState<string[]>(() => Array.isArray(initialPayload.defended_teams) ? initialPayload.defended_teams.filter((value): value is string => typeof value === "string") : []);
  const [broke, setBroke] = useState(() => Boolean(initialPayload.robot_broke));
  const [breakageIssues, setBreakageIssues] = useState<BreakageIssue[]>(() => initialIssues(initialPayload));
  const [comments, setComments] = useState(() => typeof initialPayload.comments === "string" ? initialPayload.comments : "");
  const [manualStage, setManualStage] = useState<string>(() => manualStageValue(manualMatch?.stage));
  const [manualMatchNumber, setManualMatchNumber] = useState<string>(() => manualMatch?.label ?? "");
  const [message, setMessage] = useState(() => initiallySubmitted ? "This report is submitted and saved on this device. It uploads automatically when you reconnect." : "");
  const [messageIsError, setMessageIsError] = useState(false);
  const [saving, setSaving] = useState(false);
  const [submitted, setSubmitted] = useState(initiallySubmitted);
  const [mirrored, setMirrored] = useState(false);

  const disabled = noShow || saving || submitted;
  const total = (score: Score) => score.shoot + score.ferry;
  // Blue rotates only the field art; each layout keeps its chosen control positions.
  const mapRotated = alliance === "blue";
  const mapMirrored = mirrored;
  const positionFor = (item: (typeof spots)[number]) => mapMirrored ? item.mirrorLayout : item.allianceLayout;

  async function save(finalize: boolean) {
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
    setSaving(true);
    const savedBreakageIssues = broke ? breakageIssues.map(({ timestamp, tag, otherIssue }) => ({ timestamp: normalizeMatchTimestamp(timestamp), issue: tag === "Other" ? otherIssue.trim() || "Other" : tag || null })).filter((issue) => issue.timestamp || issue.issue) : [];
    const existingManualMatch = asRecord(initialPayload.manual_match);
    const playedDefense = !noShow && defense;
    const payload = {
      no_show: noShow, starting_spot: noShow ? null : spot, starting_spot_confirmed: Boolean(!noShow && spot),
      auto: { shoot: auto.shoot, ferry: auto.ferry }, teleop: { shoot: teleop.shoot, ferry: teleop.ferry },
      no_show_reason: noShow ? "No show" : null, auto_fuel: noShow ? 0 : total(auto), teleop_fuel: noShow ? 0 : total(teleop),
      fouls: noShow ? 0 : fouls, defense: playedDefense, defense_level: playedDefense ? level : null,
      defended_teams: playedDefense ? defended : [], robot_broke: noShow ? false : broke, breakage_issues: noShow ? [] : savedBreakageIssues,
      break_timestamp: noShow ? null : savedBreakageIssues[0]?.timestamp ?? null, break_tag: noShow ? null : savedBreakageIssues[0]?.issue ?? null, comments,
      // Keep the original manual label when an automatically linked report is
      // edited from the scheduled-match view.
      report_source: manualMatch || Object.keys(existingManualMatch).length ? "manual" : "scheduled",
      manual_match: manualMatch ? { stage: manualStageLabel(manualStage), label: manualMatchNumber.trim() || null, alliance: manualMatch.alliance ?? alliance } : Object.keys(existingManualMatch).length ? existingManualMatch : null,
    };
    // The page resolved matchId from the URL's stage and number. If the scout
    // changed either, send no match so the database re-links the report.
    const manualIdentityChanged = Boolean(manualMatch && (manualStage !== manualStageValue(manualMatch.stage) || manualMatchNumber.trim() !== (manualMatch.label ?? "").trim()));
    const linkedMatchId = manualIdentityChanged ? null : matchId ?? null;
    const submittedAt = finalize ? new Date().toISOString() : null;
    const entry = {
      id: entryId, organization_id: organizationId, event_id: eventId, team_id: teamId, match_id: linkedMatchId,
      assignment_id: assignmentId ?? null, scout_user_id: scoutUserId, entry_type: "match" as const, form_version: 4, payload,
      status: finalize ? "submitted" as const : "draft" as const, submitted_at: submittedAt,
    };
    let navigate = false;
    try {
      const { error, shouldQueue } = editingEntryId
        ? { error: (await updateMatchScoutingEntry({ entryId: editingEntryId, payload, ...(manualMatch ? { teamId, matchId: linkedMatchId } : {}) })).error ?? null, shouldQueue: false }
        : await tryUpsertScoutingEntry(entry);
      if (shouldQueue) {
        await queueScoutingEntry(entry);
        if (finalize) { setSubmitted(true); writeStoredId(storageKey, null); }
        setMessage(finalize ? "Report saved on this device. It will submit automatically when you reconnect." : "Draft saved on this device. It will sync automatically when you reconnect.");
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
      try { await removeQueuedScoutingEntry(entryId); } catch { /* non-fatal */ }
      if (finalize) { setSubmitted(true); writeStoredId(storageKey, null); }
      setMessage(editingEntryId ? "Changes saved." : finalize ? "Scout report submitted and visible in team history." : "Draft saved.");
      navigate = Boolean(editingEntryId || finalize);
    } catch (reason) {
      setMessage(`Could not save this report${reason instanceof Error && reason.message ? `: ${reason.message}` : ""}. Your entries are still on this screen; try again.`);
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
        const sameOriginReturnTo = previous?.origin === window.location.origin ? `${previous.pathname}${previous.search}${previous.hash}` : "/scout/match";
        window.location.assign(sameOriginReturnTo);
      }
    }
  }

  const tone: "red" | "blue" | "graphite" = alliance === "red" || alliance === "blue" ? alliance : "graphite";
  // A robot can break at any moment, so this stays in the action bar and jumps to the details.
  const reportBreak = () => { if (!broke) { setBroke(true); if (!breakageIssues.length) setBreakageIssues([emptyBreakageIssue()]); } window.requestAnimationFrame(() => document.getElementById("breakage-section")?.scrollIntoView({ behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth", block: "start" })); };
  const setIssue = (id: string, change: Partial<BreakageIssue>) => setBreakageIssues((current) => current.map((item) => item.id === id ? { ...item, ...change } : item));
  const toggleBroke = (next: boolean) => { setBroke(next); if (next && !breakageIssues.length) setBreakageIssues([emptyBreakageIssue()]); };
  const jumps = [["sc-start", "Start"], ["sc-auto", "Auto"], ["sc-teleop", "Teleop"], ["sc-defense", "Defense"], ["breakage-section", "Breakage"], ["sc-comments", "Notes"]] as const;
  return <section className={`sc-form tone-${tone}`}>
    <nav className="sc-jump" aria-label="Form sections">{jumps.map(([id, name]) => <a key={id} href={`#${id}`}>{name}</a>)}</nav>
    {manualMatch && <div className="sc-section manual-match-details"><h2 className="sc-section-title">Match details</h2><div className="sc-fields"><div className="field"><label>Match type</label><AppSelect ariaLabel="Manual match type" value={manualStage} onValueChange={setManualStage} disabled={saving || submitted} options={manualStageOptions}/></div><div className="field"><label htmlFor="manual-match-number">Match # {manualStage === "other" ? "(optional)" : ""}</label><input id="manual-match-number" type="text" disabled={saving || submitted} value={manualMatchNumber} onChange={(event) => setManualMatchNumber(event.target.value)} placeholder={manualStage === "other" ? "Optional label" : "e.g. 18"}/></div>{editingEntryId && manualTeams && <div className="field"><label htmlFor="manual-report-team">Team</label><SearchableTeamSelect id="manual-report-team" value={teamId} teams={manualTeams} emptyLabel="" disabled={saving || submitted} onValueChange={(nextTeamId) => { if (!nextTeamId || nextTeamId === teamId) return; const params = new URLSearchParams({ edit: editingEntryId, team: nextTeamId }); if (returnTo) params.set("returnTo", returnTo); router.replace(`/scout/match/manual?${params.toString()}`); }}/><p className="field-hint">Changing the team re-links the scheduled match when you save.</p></div>}</div></div>}
    <div className="sc-section" id="sc-start">
      <div className="sc-section-head"><h2 className="sc-section-title">Start</h2><div className="sc-section-actions"><button type="button" className={`sc-chip-button${noShow ? " on" : ""}`} disabled={saving || submitted} aria-pressed={noShow} onClick={() => setNoShow(!noShow)}>{noShow ? "Undo no show" : "No show"}</button><button type="button" className="sc-chip-button" disabled={saving || submitted} aria-pressed={mirrored} onClick={() => setMirrored((current) => !current)}><FlipHorizontal2 size={15} aria-hidden="true"/>{mirrored ? "Alliance view" : "Mirror"}</button></div></div>
      {noShow && <p className="sc-note" role="status">No show records all scoring as zero. Comments still save.</p>}
      <fieldset disabled={disabled}><legend className="sr-only">Autonomous starting position</legend><div className={`field-map sc-field-map ${mapRotated ? "rotated" : ""} ${mapMirrored ? "mirrored" : ""}`}><div className="field-map-art" aria-hidden="true"/>{spots.map((item) => <button type="button" key={item.id} aria-label={`Start at ${item.label}`} aria-pressed={spot === item.id} style={{"--spot-x":positionFor(item).x,"--spot-y":positionFor(item).y} as CSSProperties} className={spot === item.id ? `spot ${alliance}` : "spot"} onClick={() => setSpot((current) => current === item.id ? undefined : item.id)}><span>{item.label}</span></button>)}</div></fieldset>
      <div className="sc-spot-list" role="group" aria-label="Starting position by name">{spots.map((item, index) => <button type="button" key={item.id} disabled={disabled} aria-pressed={spot === item.id} className={spot === item.id ? `on ${alliance}` : ""} onClick={() => setSpot((current) => current === item.id ? undefined : item.id)}><b>{index + 1}</b>{item.label}</button>)}</div>
    </div>
    <fieldset className="sc-fieldset" disabled={disabled}><legend className="sr-only">Match scouting details</legend>
      <div className="sc-section bare" id="sc-auto"><h2 className="sc-section-title">Auto</h2><div className="tally-group"><Tally label="Scored" tone={tone} value={auto.shoot} add={(delta) => setAuto((score) => ({ ...score, shoot: Math.max(0, score.shoot + delta) }))} set={(value) => setAuto((score) => ({ ...score, shoot: Math.max(0, value) }))}/><Tally label="Ferried" tone={tone} value={auto.ferry} add={(delta) => setAuto((score) => ({ ...score, ferry: Math.max(0, score.ferry + delta) }))} set={(value) => setAuto((score) => ({ ...score, ferry: Math.max(0, value) }))}/></div></div>
      <div className="sc-section bare" id="sc-teleop"><h2 className="sc-section-title">Teleop</h2><div className="tally-group"><Tally label="Scored" tone={tone} value={teleop.shoot} add={(delta) => setTeleop((score) => ({ ...score, shoot: Math.max(0, score.shoot + delta) }))} set={(value) => setTeleop((score) => ({ ...score, shoot: Math.max(0, value) }))}/><Tally label="Ferried" tone={tone} value={teleop.ferry} add={(delta) => setTeleop((score) => ({ ...score, ferry: Math.max(0, score.ferry + delta) }))} set={(value) => setTeleop((score) => ({ ...score, ferry: Math.max(0, value) }))}/><Tally label="Fouls (whole match)" tone="graphite" wide value={fouls} add={(delta) => setFouls((current) => Math.max(0, current + delta))} set={(value) => setFouls(Math.max(0, value))}/></div></div>
      <div className="sc-section" id="sc-defense"><h2 className="sc-section-title">Defense</h2><label className="sc-switch"><input type="checkbox" checked={defense} onChange={(event) => setDefense(event.target.checked)} /><span>Played defense</span></label>{defense && <div className="sc-reveal"><div className="field sc-range"><label htmlFor="defense-level">Defense level <b>{level}</b><span> / 10</span></label><input id="defense-level" type="range" min="1" max="10" value={level} onChange={(event) => setLevel(Number(event.target.value))} /></div><p className="field-hint">{manualMatch ? "Who did they defend? Up to three." : "Who did they defend?"}</p><div className="sc-team-picks" aria-label={manualMatch ? "Event teams defended against" : "Opposing teams defended against"}>{otherTeams.map((team) => <button type="button" aria-pressed={defended.includes(team.id)} key={team.id} className={defended.includes(team.id) ? `on ${team.alliance}` : ""} onClick={() => setDefended((current) => current.includes(team.id) ? current.filter((id) => id !== team.id) : current.length < 3 ? [...current, team.id] : current)}>{teamNumberLabel(team)}</button>)}</div></div>}</div>
      <div className={`sc-section${broke ? " broke" : ""}`} id="breakage-section"><h2 className="sc-section-title">Breakage</h2><label className="sc-switch warn"><input type="checkbox" checked={broke} onChange={(event) => toggleBroke(event.target.checked)} /><span>Robot broke or was disabled</span></label>{broke && <div className="sc-reveal breakage-issues">{breakageIssues.map((issue, index) => <div className="sc-issue" key={issue.id}><div className="sc-issue-head"><strong>Issue {index + 1}</strong>{breakageIssues.length > 1 && <button type="button" className="sc-icon-button" aria-label={`Remove issue ${index + 1}`} onClick={() => setBreakageIssues((current) => current.filter((item) => item.id !== issue.id))}><Trash2 size={16}/></button>}</div><div className="sc-fields"><div className="field"><label>When (optional)</label><MatchTimestampInput value={issue.timestamp} onChange={(timestamp) => setIssue(issue.id, { timestamp })}/></div><div className="field"><label htmlFor={`break-issue-${issue.id}`}>What broke</label><AppSelect id={`break-issue-${issue.id}`} ariaLabel="Breakage issue" value={issue.tag} onValueChange={(value) => setIssue(issue.id, { tag: value })} options={[{value:"",label:"Choose an issue…"}, ...tags.map((item) => ({value:item,label:item}))]}/></div>{issue.tag === "Other" && <div className="field"><label htmlFor={`break-other-${issue.id}`}>Describe it</label><input id={`break-other-${issue.id}`} type="text" value={issue.otherIssue} onChange={(event) => setIssue(issue.id, { otherIssue: event.target.value })} placeholder="e.g. chain came off" /></div>}</div></div>)}<button type="button" className="button secondary sc-add" onClick={() => setBreakageIssues((current) => [...current, emptyBreakageIssue()])}><Plus size={16} aria-hidden="true"/>Add another issue</button></div>}</div>
    </fieldset>
    <div className="sc-section" id="sc-comments"><h2 className="sc-section-title"><label htmlFor="match-comments">Comments</label></h2><textarea id="match-comments" aria-label="Comments" disabled={saving || submitted} value={comments} onChange={(event) => setComments(event.target.value)} placeholder="What won't the numbers show?" /></div>
    <div className="sc-action-dock">
      {message && <p role={messageIsError ? "alert" : "status"} className={`sc-message${messageIsError ? " error" : ""}`}>{message}</p>}
      <div className={`match-action-bar${editingEntryId ? " editing" : ""}${noShow ? " no-show" : ""}`}>{!noShow && <button type="button" className={`sc-broke${broke ? " on" : ""}`} disabled={disabled} aria-pressed={broke} onClick={reportBreak}>{broke ? "Broke ✓" : "Robot broke"}</button>}{!editingEntryId && <button type="button" className="button secondary" disabled={saving || submitted} onClick={() => save(false)}>Save draft</button>}<button type="button" className="button sc-submit" disabled={saving || submitted} onClick={() => save(true)}>{saving ? "Saving…" : submitted ? "Submitted" : editingEntryId ? "Save changes" : "Submit report"}</button></div>
    </div>
  </section>;
}

function WholeNumberInput({ label, value, setValue }: { label: string; value: number; setValue: (value: number) => void }) {
  return <input aria-label={label} type="text" inputMode="numeric" pattern="[0-9]*" value={value} onChange={(event) => { const next = event.currentTarget.value; if (next === "" || /^\d+$/.test(next)) setValue(next === "" ? 0 : Number(next)); }} />;
}

/** The tile adds one; the steps underneath correct in bigger jumps or take an exact number. */
function Tally({ label, tone, value, add, set, wide = false }: { label: string; tone: "red" | "blue" | "graphite"; value: number; add: (delta: number) => void; set: (value: number) => void; wide?: boolean }) {
  const name = label.toLowerCase().replace(/ \(.*\)$/, "");
  const step = (delta: number) => <button type="button" className="tally-step" aria-label={`${delta > 0 ? "Add" : "Subtract"} ${Math.abs(delta)} ${name}`} disabled={delta < 0 && value === 0} onClick={() => add(delta)}>{delta > 0 ? "+" : "−"}{Math.abs(delta)}</button>;
  return <div className={`tally tone-${tone}${wide ? " wide" : ""}`}>
    <button type="button" className="tally-tile" aria-label={`${label}, ${value}. Add 1`} onClick={() => add(1)}><span className="tally-label">{label}</span><span className="tally-plus" aria-hidden="true">+</span><span className="tally-value" key={value}>{value}</span></button>
    <div className="tally-steps">{step(-1)}{step(5)}{step(10)}{step(-10)}<WholeNumberInput label={`${label} count`} value={value} setValue={set}/></div>
  </div>;
}

function MatchTimestampInput({ value, onChange }: { value: string; onChange: (value: string) => void }) {
  const [minutes = "", seconds = ""] = value.split(":");
  const update = (nextMinutes: string, nextSeconds: string) => onChange(nextMinutes || nextSeconds ? `${nextMinutes}:${nextSeconds}` : "");
  const finish = () => onChange(normalizeMatchTimestamp(value));
  return <div className="match-timestamp" aria-label="Breakage timestamp"><input aria-label="Breakage minute" value={minutes} inputMode="numeric" pattern="[0-9]*" maxLength={1} onChange={(event) => update(event.currentTarget.value.replace(/\D/g, "").slice(0, 1), seconds)} onBlur={finish} placeholder="0"/><span aria-hidden="true">:</span><input aria-label="Breakage seconds" value={seconds} inputMode="numeric" pattern="[0-9]*" maxLength={2} onChange={(event) => update(minutes, event.currentTarget.value.replace(/\D/g, "").slice(0, 2))} onBlur={finish} placeholder="00"/></div>;
}
