"use client";

import { teamNumberLabel, resolveTeamLineup } from "@/lib/tba-team-identity";

import Link from "next/link";
import { ChevronDown, ArrowLeftRight, Eraser, Undo2 } from "lucide-react";
import {
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type FormEvent,
  type PointerEvent as ReactPointerEvent,
} from "react";
import type { ScoutStats } from "@/lib/scouting-stats";
import { seasonById } from "@wildcard/shared/src/seasons";
import { matchLabel as formatMatchLabel } from "@/lib/match-label";
import { defaultStrategyMatch, orderStrategyMatches } from "@/lib/strategy-match-order";
import { createClient } from "@/lib/supabase/client";

type Team = { id: string; number: number; displayNumber?: string; name: string; stats: ScoutStats };
type Match = {
  id: string;
  key: string;
  number: number;
  type: string;
  scheduledAt: string | null;
  status: string;
  red: string[];
  blue: string[];
};
type Slot = { id: string; alliance: "red" | "blue"; position: number };
type Point = { x: number; y: number };
type Stroke = { color: string; points: Point[] };

const slots: Slot[] = [
  { id: "red-1", alliance: "red", position: 1 },
  { id: "red-2", alliance: "red", position: 2 },
  { id: "red-3", alliance: "red", position: 3 },
  { id: "blue-1", alliance: "blue", position: 1 },
  { id: "blue-2", alliance: "blue", position: 2 },
  { id: "blue-3", alliance: "blue", position: 3 },
];
const drawingColors = ["#ef4444", "#38bdf8", "#facc15", "#34d399", "#a78bfa", "#fb923c"];
const playedMatchDelayMs = 5 * 60 * 1_000;
const round = (value: number) => value.toFixed(1);
// Peaks are whole numbers unless reports were averaged together.
const peak = (value: number) => (Number.isInteger(value) ? String(value) : value.toFixed(1));
const matchLabel = (match: Match) =>
  formatMatchLabel({ match_number: match.number, match_type: match.type, tba_match_key: match.key });
const matchLineupLabel = (match: Match, teamById: Map<string, Team>) =>
  `${match.red.map((teamId) => teamNumberLabel(teamById.get(teamId))).join(" ")} vs ${match.blue.map((teamId) => teamNumberLabel(teamById.get(teamId))).join(" ")}`;
const matchSearchLabel = (match: Match, teamById: Map<string, Team>) =>
  `${matchLabel(match)} · ${matchLineupLabel(match, teamById)}${match.scheduledAt ? ` · ${new Date(match.scheduledAt).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}` : ""}`;
const lineupNumbersFor = (match: Match | undefined, teams: Map<string, Team>) =>
  Object.fromEntries(
    slots.map((slot) => {
      const id = slot.alliance === "red" ? match?.red[slot.position - 1] : match?.blue[slot.position - 1];
      return [slot.id, id ? teamNumberLabel(teams.get(id)) : ""];
    }),
  );

function SearchableMatchSelect({
  matches,
  teams,
  value,
  onValueChange,
}: {
  matches: Match[];
  teams: Team[];
  value: string;
  onValueChange: (value: string) => void;
}) {
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const listId = useId();
  const teamById = useMemo(() => new Map(teams.map((team) => [team.id, team])), [teams]);
  const selected = matches.find((match) => match.id === value);
  const results = matches.filter((match) =>
    matchSearchLabel(match, teamById).toLowerCase().includes(query.trim().toLowerCase()),
  );
  const close = () => {
    setOpen(false);
    setQuery("");
  };
  const choose = (match: Match) => {
    onValueChange(match.id);
    close();
  };

  return (
    <div
      className="searchable-team-select strategy-match-select"
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget as Node | null)) close();
      }}
    >
      <div className="searchable-team-input">
        <input
          id="strategy-match"
          value={open ? query : selected ? matchSearchLabel(selected, teamById) : ""}
          disabled={!matches.length}
          role="combobox"
          aria-autocomplete="list"
          aria-expanded={open}
          aria-controls={listId}
          placeholder={matches.length ? "Search matches or teams…" : "No matches in this event"}
          autoComplete="off"
          onFocus={() => {
            setQuery("");
            setOpen(true);
          }}
          onChange={(event) => {
            setQuery(event.target.value);
            setOpen(true);
          }}
          onKeyDown={(event) => {
            if (event.key === "Escape") close();
            if (event.key === "ArrowDown") setOpen(true);
            if (event.key === "Enter" && results[0]) {
              event.preventDefault();
              choose(results[0]);
            }
          }}
        />
        <button
          type="button"
          disabled={!matches.length}
          aria-label={open ? "Close match choices" : "Show all matches"}
          aria-expanded={open}
          onMouseDown={(event) => event.preventDefault()}
          onClick={() => (open ? close() : (setQuery(""), setOpen(true)))}
        >
          <ChevronDown size={16} aria-hidden="true" />
        </button>
      </div>
      {open && (
        <div id={listId} className="searchable-team-results" role="listbox" aria-label="Matches">
          {results.length ? (
            results.map((match) => (
              <button
                key={match.id}
                type="button"
                role="option"
                aria-selected={match.id === value}
                className={match.id === value ? "selected" : ""}
                onMouseDown={(event) => event.preventDefault()}
                onClick={() => choose(match)}
              >
                <strong>{matchLabel(match)}</strong>
                <span>
                  {matchLineupLabel(match, teamById)}
                  {match.scheduledAt
                    ? ` · ${new Date(match.scheduledAt).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}`
                    : ""}
                </span>
              </button>
            ))
          ) : (
            <p className="muted">No matches match that search.</p>
          )}
        </div>
      )}
    </div>
  );
}

function AllianceOverview({
  seasonId,
  alliance,
  teams,
  eventKey,
}: {
  seasonId: string;
  alliance: "red" | "blue";
  teams: (Team | undefined)[];
  eventKey: string;
}) {
  const filledTeams = teams.filter((team): team is Team => Boolean(team));
  const { phases, expectedLabel, expectedNote } = seasonById(seasonId).stats.alliance;
  const total = (id: string) => filledTeams.reduce((sum, team) => sum + (team.stats[id] ?? 0), 0);
  const title = alliance === "red" ? "Red alliance" : "Blue alliance";
  return (
    <section className={`st-alliance ${alliance}`} aria-label={title}>
      <div className="st-alliance-head">
        <span>{title}</span>
        <small>{filledTeams.length}/3 teams</small>
      </div>
      <div className="st-alliance-totals">
        {phases.map((phase) => (
          <div key={phase.label}>
            <span>{phase.label}</span>
            <strong>{round(total(phase.avg))}</strong>
            <small>peak {peak(total(phase.peak))}</small>
          </div>
        ))}
        <div className={filledTeams.length < 3 ? "partial" : undefined}>
          <span>{expectedLabel}</span>
          <strong>{round(phases.reduce((sum, phase) => sum + total(phase.avg), 0))}</strong>
          <small>
            {filledTeams.length < 3 ? `Partial · ${filledTeams.length} of 3 robots` : expectedNote}
          </small>
        </div>
      </div>
      <ul className="st-alliance-teams">
        {teams.map((team, index) =>
          team ? (
            <li key={team.id}>
              <Link href={`/events/${eventKey}/teams/${teamNumberLabel(team)}`}>
                <span className={`team-tag sm ${alliance}`}>{teamNumberLabel(team)}</span>
                <span className="st-alliance-name">{team.name}</span>
                {phases.map((phase) => (
                  <span className="st-alliance-stat" key={phase.label}>
                    <small>{phase.label}</small>
                    {round(team.stats[phase.avg])}
                    <small className="st-alliance-peak">peak {peak(team.stats[phase.peak])}</small>
                  </span>
                ))}
              </Link>
            </li>
          ) : (
            <li key={`${alliance}-${index}`} className="open">
              <span className="team-tag sm">—</span>
              <span className="st-alliance-name">Open slot</span>
              <span className="st-alliance-hint">Set it in the lineup</span>
            </li>
          ),
        )}
      </ul>
    </section>
  );
}

function StrategyDrawing({
  strokes,
  onChange,
  color,
  flipped,
}: {
  strokes: Stroke[];
  onChange: (strokes: Stroke[]) => void;
  color: string;
  flipped: boolean;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const drawingRef = useRef(false);

  const repaint = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const scale = window.devicePixelRatio || 1;
    canvas.width = Math.round(rect.width * scale);
    canvas.height = Math.round(rect.height * scale);
    const context = canvas.getContext("2d");
    if (!context) return;
    context.setTransform(scale, 0, 0, scale, 0, 0);
    context.clearRect(0, 0, rect.width, rect.height);
    context.lineCap = "round";
    context.lineJoin = "round";
    for (const stroke of strokes) {
      if (!stroke.points.length) continue;
      context.beginPath();
      context.strokeStyle = stroke.color;
      context.lineWidth = 4;
      const first = stroke.points[0];
      context.moveTo(first.x * rect.width, first.y * rect.height);
      for (const point of stroke.points.slice(1)) context.lineTo(point.x * rect.width, point.y * rect.height);
      if (stroke.points.length === 1) context.lineTo(first.x * rect.width + 0.1, first.y * rect.height + 0.1);
      context.stroke();
    }
  }, [strokes]);

  useEffect(() => {
    repaint();
    const canvas = canvasRef.current;
    if (!canvas || !window.ResizeObserver) return;
    const observer = new ResizeObserver(repaint);
    observer.observe(canvas);
    return () => observer.disconnect();
  }, [repaint]);

  const pointFromEvent = (event: ReactPointerEvent<HTMLCanvasElement>): Point => {
    const rect = event.currentTarget.getBoundingClientRect();
    const x = Math.min(1, Math.max(0, (event.clientX - rect.left) / rect.width));
    const y = Math.min(1, Math.max(0, (event.clientY - rect.top) / rect.height));
    return flipped ? { x: 1 - x, y: 1 - y } : { x, y };
  };
  const start = (event: ReactPointerEvent<HTMLCanvasElement>) => {
    if (event.button !== 0) return;
    event.preventDefault();
    drawingRef.current = true;
    event.currentTarget.setPointerCapture(event.pointerId);
    onChange([...strokes, { color, points: [pointFromEvent(event)] }]);
  };
  const move = (event: ReactPointerEvent<HTMLCanvasElement>) => {
    if (!drawingRef.current) return;
    const point = pointFromEvent(event);
    onChange(
      strokes.map((stroke, index) =>
        index === strokes.length - 1 ? { ...stroke, points: [...stroke.points, point] } : stroke,
      ),
    );
  };
  const stop = () => {
    drawingRef.current = false;
  };

  return (
    <canvas
      ref={canvasRef}
      className="strategy-drawing-canvas"
      aria-label="Draw a strategy path on the field"
      onPointerDown={start}
      onPointerMove={move}
      onPointerUp={stop}
      onPointerCancel={stop}
    />
  );
}

export function MatchStrategyPanel({
  seasonId,
  matches,
  teams,
  eventId,
  eventKey,
  organizationId,
  userId,
  requestedMatchId,
  initialStrokes,
}: {
  seasonId: string;
  matches: Match[];
  teams: Team[];
  eventId: string;
  eventKey: string;
  organizationId: string;
  userId: string | null;
  /** From a link such as home's "Open match plan". */
  requestedMatchId?: string;
  initialStrokes: Stroke[];
}) {
  const teamById = useMemo(() => new Map(teams.map((team) => [team.id, team])), [teams]);
  // Open on the match the link asked for, or the next unplayed match, the first entry of orderedMatches below.
  const firstMatch = () =>
    matches.find((match) => match.id === requestedMatchId) ?? defaultStrategyMatch(matches);
  const [matchId, setMatchId] = useState(() => firstMatch()?.id ?? "");
  const [overrides, setOverrides] = useState<Record<string, string>>({});
  const [manualNumbers, setManualNumbers] = useState<Record<string, string>>(() =>
    lineupNumbersFor(firstMatch(), teamById),
  );
  const [manualError, setManualError] = useState("");
  const [flipped, setFlipped] = useState(false);
  const [strokes, setStrokes] = useState<Stroke[]>(initialStrokes);
  const [saving, setSaving] = useState(false);
  const [saveState, setSaveState] = useState("");
  const [color, setColor] = useState(drawingColors[0]);
  const [now, setNow] = useState(() => Date.now());
  const [playedObservedAt, setPlayedObservedAt] = useState<Record<string, number>>({});
  const previousStatuses = useRef(new Map(matches.map((match) => [match.id, match.status])));
  // Mirrors the ref for rendering: ids that were already played before the current render.
  const [previouslyPlayed, setPreviouslyPlayed] = useState(
    () => new Set(matches.filter((match) => match.status === "played").map((match) => match.id)),
  );
  const selectedMatch = matches.find((match) => match.id === matchId);
  const teamIdFor = (slot: Slot) =>
    overrides[slot.id] ??
    (slot.alliance === "red"
      ? selectedMatch?.red[slot.position - 1]
      : selectedMatch?.blue[slot.position - 1]) ??
    "";
  const redAlliance = slots
    .filter((slot) => slot.alliance === "red")
    .map((slot) => teamById.get(teamIdFor(slot)));
  const blueAlliance = slots
    .filter((slot) => slot.alliance === "blue")
    .map((slot) => teamById.get(teamIdFor(slot)));

  useEffect(() => {
    const interval = window.setInterval(() => setNow(Date.now()), 30_000);
    return () => window.clearInterval(interval);
  }, []);

  useEffect(() => {
    const currentStatuses = new Map(matches.map((match) => [match.id, match.status]));
    const newlyPlayed = matches.filter(
      (match) => match.status === "played" && previousStatuses.current.get(match.id) !== "played",
    );
    if (newlyPlayed.length)
      setPlayedObservedAt((current) => ({
        ...current,
        ...Object.fromEntries(newlyPlayed.map((match) => [match.id, Date.now()])),
      }));
    previousStatuses.current = currentStatuses;
    setPreviouslyPlayed(
      new Set(matches.filter((match) => match.status === "played").map((match) => match.id)),
    );
  }, [matches]);

  const hasPlayedDelayElapsed = (match: Match) => {
    if (match.status !== "played") return false;
    const observedAt = playedObservedAt[match.id];
    if (!observedAt) return previouslyPlayed.has(match.id);
    return now >= observedAt + playedMatchDelayMs;
  };

  const orderedMatches = useMemo(
    () => orderStrategyMatches(matches, hasPlayedDelayElapsed),
    [matches, now, playedObservedAt, previouslyPlayed],
  );

  function chooseMatch(nextMatchId: string) {
    const next = matches.find((match) => match.id === nextMatchId);
    setMatchId(nextMatchId);
    setOverrides({});
    setManualNumbers(lineupNumbersFor(next, teamById));
    setManualError("");
  }

  function applyManualLineup(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    try {
      const requestedTeams = resolveTeamLineup(
        slots.map((slot) => manualNumbers[slot.id] ?? ""),
        teams,
      );
      setOverrides(Object.fromEntries(slots.map((slot, index) => [slot.id, requestedTeams[index].id])));
    } catch (error) {
      setManualError(error instanceof Error ? error.message : "Enter valid event team numbers.");
      return;
    }
    setManualError("");
  }

  async function saveDrawing() {
    if (!userId) {
      setSaveState("Sign in to save your drawing.");
      return;
    }
    setSaving(true);
    setSaveState("");
    const supabase = createClient();
    const { error } = await (supabase as any)
      .from("strategy_drawings")
      .upsert(
        { organization_id: organizationId, event_id: eventId, user_id: userId, strokes },
        { onConflict: "event_id,user_id" },
      );
    setSaving(false);
    setSaveState(error ? "Could not save the drawing." : "Drawing saved.");
  }

  const matchName = selectedMatch ? matchLabel(selectedMatch) : "Selected";
  return (
    <div className="st-plan">
      <section className="card st-plan-controls">
        <label className="st-plan-match">
          <span>Match</span>
          <SearchableMatchSelect
            matches={orderedMatches}
            teams={teams}
            value={matchId}
            onValueChange={chooseMatch}
          />
        </label>
        <form className="st-lineup" onSubmit={applyManualLineup}>
          <span className="st-lineup-label">
            Lineup{Object.keys(overrides).length > 0 && <em> · custom</em>}
          </span>
          <div className="st-lineup-row">
            <div className="st-lineup-side red">
              {slots
                .filter((slot) => slot.alliance === "red")
                .map((slot) => (
                  <input
                    key={slot.id}
                    aria-label={`Red alliance team ${slot.position}`}
                    value={manualNumbers[slot.id] ?? ""}
                    pattern="[0-9]+[A-Za-z]*"
                    maxLength={8}
                    inputMode="text"
                    placeholder={`R${slot.position}`}
                    onChange={(event) => {
                      setManualNumbers((current) => ({
                        ...current,
                        [slot.id]: event.target.value.replace(/[^0-9a-z]/gi, ""),
                      }));
                      setManualError("");
                    }}
                  />
                ))}
            </div>
            <span className="st-lineup-vs" aria-hidden="true">
              vs
            </span>
            <div className="st-lineup-side blue">
              {slots
                .filter((slot) => slot.alliance === "blue")
                .map((slot) => (
                  <input
                    key={slot.id}
                    aria-label={`Blue alliance team ${slot.position}`}
                    value={manualNumbers[slot.id] ?? ""}
                    pattern="[0-9]+[A-Za-z]*"
                    maxLength={8}
                    inputMode="text"
                    placeholder={`B${slot.position}`}
                    onChange={(event) => {
                      setManualNumbers((current) => ({
                        ...current,
                        [slot.id]: event.target.value.replace(/[^0-9a-z]/gi, ""),
                      }));
                      setManualError("");
                    }}
                  />
                ))}
            </div>
            <div className="st-lineup-actions">
              <button type="submit" className="button secondary">
                Use lineup
              </button>
              {Object.keys(overrides).length > 0 && (
                <button
                  type="button"
                  className="button secondary"
                  onClick={() => {
                    setOverrides({});
                    setManualNumbers(lineupNumbersFor(selectedMatch, teamById));
                    setManualError("");
                  }}
                >
                  Use scheduled
                </button>
              )}
            </div>
          </div>
          {manualError && (
            <span className="error st-lineup-error" role="alert">
              {manualError}
            </span>
          )}
        </form>
      </section>
      <div className="st-alliances" aria-label="Alliance scouting comparison">
        <AllianceOverview seasonId={seasonId} alliance="red" teams={redAlliance} eventKey={eventKey} />
        <AllianceOverview seasonId={seasonId} alliance="blue" teams={blueAlliance} eventKey={eventKey} />
      </div>
      <section className="card st-field-card">
        <div className="st-field-toolbar">
          <div className="st-pens" role="group" aria-label="Drawing color">
            {drawingColors.map((value) => (
              <button
                key={value}
                type="button"
                className={color === value ? "on" : ""}
                aria-pressed={color === value}
                aria-label={`Use ${value} drawing color`}
                onClick={() => setColor(value)}
              >
                <i style={{ backgroundColor: value }} />
              </button>
            ))}
          </div>
          <div className="st-field-tools">
            <button
              type="button"
              className="st-icon-btn"
              disabled={!strokes.length}
              onClick={() => {
                setStrokes((current) => current.slice(0, -1));
                setSaveState("");
              }}
            >
              <Undo2 size={15} aria-hidden="true" />
              <span>Undo</span>
            </button>
            <button
              type="button"
              className="st-icon-btn"
              disabled={!strokes.length}
              onClick={() => {
                setStrokes([]);
                setSaveState("");
              }}
            >
              <Eraser size={15} aria-hidden="true" />
              <span>Clear</span>
            </button>
            <button
              type="button"
              className="st-icon-btn"
              aria-pressed={flipped}
              onClick={() => setFlipped((current) => !current)}
            >
              <ArrowLeftRight size={15} aria-hidden="true" />
              <span>Flip alliance view</span>
            </button>
          </div>
          <div className="st-field-save">
            {saveState && (
              <span className="st-save-state" role="status">
                {saveState}
              </span>
            )}
            <button type="button" className="button" disabled={!userId || saving} onClick={saveDrawing}>
              {saving ? "Saving…" : "Save drawing"}
            </button>
          </div>
        </div>
        <div
          className={`strategy-field st-field${flipped ? " flip-alliance-view" : ""}`}
          aria-label={`${matchName} strategy field`}
        >
          <div
            className="strategy-field-art"
            style={{ backgroundImage: `url("/${seasonById(seasonId).fieldArt.file}")` }}
            aria-hidden="true"
          />
          <StrategyDrawing
            strokes={strokes}
            onChange={(next) => {
              setStrokes(next);
              setSaveState("");
            }}
            color={color}
            flipped={flipped}
          />
        </div>
      </section>
    </div>
  );
}
