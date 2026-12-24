"use client";

import { useState } from "react";
import { type ScoutStats, formatStat } from "@/lib/scouting-stats";
import { seasonById } from "@wildcard/shared/src/seasons";
export function StatsGraph({
  seasonId,
  series,
}: {
  seasonId: string;
  series: { label: string; color: string; stats: ScoutStats }[];
}) {
  const { labels, chartDefaults } = seasonById(seasonId).stats;
  const [keys, setKeys] = useState(chartDefaults);
  const max = Math.max(1, ...series.flatMap((item) => keys.map((key) => item.stats[key])));
  function toggle(key: string) {
    setKeys((current) =>
      current.includes(key)
        ? current.length === 1
          ? current
          : current.filter((item) => item !== key)
        : [...current, key].slice(-4),
    );
  }
  return (
    <section className="card st-graph">
      <div className="st-card-head">
        <div>
          <h2>Stats graph</h2>
          <p className="st-sub">Pick up to four metrics</p>
        </div>
        <div className="st-graph-legend">
          {series.map((item) => (
            <span key={item.label}>
              <i style={{ background: item.color }} aria-hidden="true" />
              {item.label}
            </span>
          ))}
        </div>
      </div>
      <div className="st-graph-picker" role="group" aria-label="Graph metrics">
        {Object.keys(labels).map((key) => (
          <label key={key} className={keys.includes(key) ? "on" : ""}>
            <input type="checkbox" checked={keys.includes(key)} onChange={() => toggle(key)} />
            {labels[key]}
          </label>
        ))}
      </div>
      <div className="st-graph-rows">
        {keys.map((key) => (
          <div className="st-graph-row" key={key}>
            <strong>{labels[key]}</strong>
            <div className="st-graph-bars">
              {series.map((item) => (
                <div className="st-graph-bar" key={item.label}>
                  <span className="st-graph-track">
                    <i style={{ width: `${(item.stats[key] / max) * 100}%`, backgroundColor: item.color }} />
                  </span>
                  <b>{formatStat(item.stats[key])}</b>
                  <small>{item.label}</small>
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}
