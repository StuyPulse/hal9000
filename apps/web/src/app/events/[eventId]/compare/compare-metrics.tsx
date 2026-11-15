"use client";

import { teamNumberLabel } from "@/lib/tba-team-identity";

import { useState } from "react";
import { formatStat, type ScoutStats } from "@/lib/scouting-stats";
import { StatsGraph } from "@/components/stats-graph";

type TeamData = { number: number; displayNumber?: string; name: string; photoUrl: string | null; color: string; rank: number | null; record: string; opr: number; tbaTotalFuel: number; tbaAutoFuel: number; tbaTransitionFuel: number; tbaTeleopFuel: number; tbaEndgameFuel: number; maxFuel: number; autoClimb: string; autoClimbRate: number; endgameClimb: string; endgameClimbRate: number; stats: ScoutStats };
type View = "overview" | "performance" | "auton" | "teleop" | "reliability";
type Metric = [string, string | number, string | number];
const scout = (team: TeamData, key: keyof ScoutStats) => formatStat(team.stats[key]);
const lowerIsBetter = new Set(["Rank", "Avg fouls", "% broken"]);
// Counts and style metrics: neither side is "better", so no highlight.
const neutral = new Set(["Matches", "Reports", "Defense"]);
const numeric = (value: string | number) => { const parsed = typeof value === "number" ? value : /^-?[0-9.]+%?$/.test(value.trim()) ? Number(value.replace("%", "")) : NaN; return Number.isFinite(parsed) ? parsed : null; };
function better(label: string, a: string | number, b: string | number): "a" | "b" | null { if (neutral.has(label)) return null; const x = numeric(a), y = numeric(b); if (x === null || y === null || x === y) return null; return (lowerIsBetter.has(label) ? x < y : x > y) ? "a" : "b"; }
function barWidths(a: string | number, b: string | number): [number, number] | null { const x = numeric(a), y = numeric(b); if (x === null || y === null) return null; const max = Math.max(x, y); return max > 0 ? [x / max * 100, y / max * 100] : [0, 0]; }

export function CompareMetrics({ left, right }: { left: TeamData; right: TeamData }) {
  const [view, setView] = useState<View>("overview");
  const groups: Record<View, { label: string; metrics: Metric[] }> = {
    overview: { label: "Summary", metrics: [["Rank", left.rank ?? "—", right.rank ?? "—"], ["W–L–T", left.record, right.record], ["OPR", formatStat(left.opr), formatStat(right.opr)], ["TBA total fuel", formatStat(left.tbaTotalFuel), formatStat(right.tbaTotalFuel)], ["TBA auto fuel", formatStat(left.tbaAutoFuel), formatStat(right.tbaAutoFuel)], ["TBA transition fuel", formatStat(left.tbaTransitionFuel), formatStat(right.tbaTransitionFuel)], ["TBA teleop fuel", formatStat(left.tbaTeleopFuel), formatStat(right.tbaTeleopFuel)], ["TBA endgame fuel", formatStat(left.tbaEndgameFuel), formatStat(right.tbaEndgameFuel)], ["Matches", left.stats.matches, right.stats.matches], ["Reports", left.stats.entries, right.stats.entries], ["Scout total fuel", scout(left, "totalFuel"), scout(right, "totalFuel")]] },
    performance: { label: "Performance", metrics: [["Typical auto climb", left.autoClimb, right.autoClimb], ["Auto climb success", `${formatStat(left.autoClimbRate)}%`, `${formatStat(right.autoClimbRate)}%`], ["Typical endgame climb", left.endgameClimb, right.endgameClimb], ["Endgame climb success", `${formatStat(left.endgameClimbRate)}%`, `${formatStat(right.endgameClimbRate)}%`], ["Max fuel scored", formatStat(left.maxFuel), formatStat(right.maxFuel)], ["Auto max ferried", scout(left, "autoMaxFerried"), scout(right, "autoMaxFerried")], ["Teleop max ferried", scout(left, "teleopMaxFerried"), scout(right, "teleopMaxFerried")], ["Avg fouls", scout(left, "avgFouls"), scout(right, "avgFouls")], ["Defense", scout(left, "defense"), scout(right, "defense")], ["% broken", scout(left, "brokenPercent"), scout(right, "brokenPercent")]] },
    auton: { label: "Auton", metrics: [["Max scored", scout(left, "autoMaxScored"), scout(right, "autoMaxScored")], ["Max ferried", scout(left, "autoMaxFerried"), scout(right, "autoMaxFerried")], ["Avg scored", scout(left, "autoAvgScored"), scout(right, "autoAvgScored")], ["Avg ferried", scout(left, "autoAvgFerried"), scout(right, "autoAvgFerried")], ["Avg total fuel", scout(left, "autoFuel"), scout(right, "autoFuel")]] },
    teleop: { label: "Teleop", metrics: [["Max scored", scout(left, "teleopMaxScored"), scout(right, "teleopMaxScored")], ["Max ferried", scout(left, "teleopMaxFerried"), scout(right, "teleopMaxFerried")], ["Avg scored", scout(left, "teleopAvgScored"), scout(right, "teleopAvgScored")], ["Avg ferried", scout(left, "teleopAvgFerried"), scout(right, "teleopAvgFerried")], ["Avg total fuel", scout(left, "teleopFuel"), scout(right, "teleopFuel")]] },
    reliability: { label: "Reliability", metrics: [["Matches", left.stats.matches, right.stats.matches], ["Reports", left.stats.entries, right.stats.entries], ["Avg fouls", scout(left, "avgFouls"), scout(right, "avgFouls")], ["Defense", scout(left, "defense"), scout(right, "defense")], ["% broken", scout(left, "brokenPercent"), scout(right, "brokenPercent")]] },
  };
  const metrics = groups[view].metrics;
  const teamCard = (team: TeamData, side: "a" | "b") => <div className={`st-cmp-team ${side}`}>
    <div className="st-cmp-photo">{team.photoUrl ? <img src={team.photoUrl} alt={`${teamNumberLabel(team)} robot`} /> : <span>No pit photo</span>}</div>
    <div className="st-cmp-id"><span className="st-cmp-key" style={{ background: team.color }} aria-hidden="true"/><strong>{teamNumberLabel(team)}</strong><small>{team.name}</small><span className="st-cmp-meta">{team.rank ? `Rank ${team.rank}` : "Unranked"} · {team.record} · OPR {formatStat(team.opr)}</span></div>
  </div>;
  return <>
    <section className="card st-cmp">
      <div className="st-cmp-teams">{teamCard(left, "a")}<span className="st-cmp-vs" aria-hidden="true">vs</span>{teamCard(right, "b")}</div>
      <div className="st-cmp-tabs"><div className="st-seg" role="tablist" aria-label="Comparison metric groups">{(Object.entries(groups) as [View, typeof groups[View]][]).map(([key, group]) => <button key={key} type="button" role="tab" aria-selected={view === key} onClick={() => setView(key)}>{group.label}</button>)}</div></div>
      <div className="st-cmp-table" role="table" aria-label={`${groups[view].label} comparison`}>
        <div className="st-cmp-row head" role="row"><strong role="columnheader">{teamNumberLabel(left)}</strong><span role="columnheader">Metric</span><strong role="columnheader">{teamNumberLabel(right)}</strong></div>
        {metrics.map(([label, a, b]) => { const winner = better(String(label), a, b); const lower = lowerIsBetter.has(String(label)); // A longer bar must never mean worse, so lower-is-better rows skip the bars.
          const bars = lower ? null : barWidths(a, b); return <div className={`st-cmp-row${neutral.has(String(label)) ? " neutral" : ""}`} role="row" key={String(label)}>
          <div className={`st-cmp-val a${winner === "a" ? " win" : ""}`} role="cell">{bars && <i style={{ width: `${bars[0]}%`, background: left.color }} aria-hidden="true"/>}<strong data-team={teamNumberLabel(left)}>{a}</strong></div>
          <span className="st-cmp-label" role="rowheader">{label}{lower && <small>lower is better</small>}</span>
          <div className={`st-cmp-val b${winner === "b" ? " win" : ""}`} role="cell">{bars && <i style={{ width: `${bars[1]}%`, background: right.color }} aria-hidden="true"/>}<strong data-team={teamNumberLabel(right)}>{b}</strong></div>
        </div>; })}
      </div>
    </section>
    {view !== "overview" && <StatsGraph series={[{ label: teamNumberLabel(left), color: left.color, stats: left.stats }, { label: teamNumberLabel(right), color: right.color, stats: right.stats }]}/>}
  </>;
}
