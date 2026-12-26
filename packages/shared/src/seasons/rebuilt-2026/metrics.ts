import { asObject, mean, mostCommon, peak, statNumber, stationOf, allianceOf } from "../stats-engine";
import type { SeasonStats, StatColumn, StatGroup, StatValues } from "../stats-types";

/**
 * 2026 REBUILT strategy numbers. FUEL is counted twice per period: scored into
 * the HUB, and ferried (moved toward the alliance zone). Ferried never counts
 * as fuel. Official data: HUB totals per alliance, TOWER level per robot.
 */

const one = (value: number) => value.toFixed(1);
const whole = (value: number) => value.toFixed(0);
const peakText = (value: number) => (Number.isInteger(value) ? String(value) : value.toFixed(1));

/** One report. `auto.shoot ?? auto_fuel`: legacy v3 rows only have the total. */
function reportValues(payload: Record<string, unknown>): StatValues {
  const auto = asObject(payload.auto),
    teleop = asObject(payload.teleop);
  const autoScored = statNumber(auto.shoot ?? payload.auto_fuel),
    teleopScored = statNumber(teleop.shoot ?? payload.teleop_fuel);
  const autoFerried = statNumber(auto.ferry),
    teleopFerried = statNumber(teleop.ferry);
  return {
    autoScored,
    autoFerried,
    teleopScored,
    teleopFerried,
    autoFuel: autoScored,
    teleopFuel: teleopScored,
    totalFuel: autoScored + teleopScored,
    scored: autoScored + teleopScored,
    ferried: autoFerried + teleopFerried,
    fouls: statNumber(payload.fouls),
    defense: statNumber(payload.defense_level),
    broken: payload.robot_broke ? 1 : 0,
  };
}

function teamStats(matches: StatValues[]): StatValues {
  const col = (id: string) => matches.map((match) => match[id] ?? 0);
  const autoFuel = col("autoFuel"),
    teleopFuel = col("teleopFuel");
  return {
    autoMaxScored: peak(col("autoScored")),
    autoMaxFerried: peak(col("autoFerried")),
    autoAvgScored: mean(col("autoScored")),
    autoAvgFerried: mean(col("autoFerried")),
    teleopMaxScored: peak(col("teleopScored")),
    teleopMaxFerried: peak(col("teleopFerried")),
    teleopAvgScored: mean(col("teleopScored")),
    teleopAvgFerried: mean(col("teleopFerried")),
    avgFouls: mean(col("fouls")),
    defense: mean(col("defense")),
    brokenPercent: matches.length
      ? (matches.filter((match) => match.broken).length / matches.length) * 100
      : 0,
    peakFuel: peak(autoFuel.map((value, index) => value + teleopFuel[index])),
    totalFuel: mean(autoFuel) + mean(teleopFuel),
    autoFuel: mean(autoFuel),
    teleopFuel: mean(teleopFuel),
    autoPeakFuel: peak(autoFuel),
    teleopPeakFuel: peak(teleopFuel),
  };
}

const labels: Record<string, string> = {
  peakFuel: "Peak fuel",
  totalFuel: "Total fuel",
  autoFuel: "Auto fuel",
  teleopFuel: "Teleop fuel",
  autoPeakFuel: "Auto peak fuel",
  teleopPeakFuel: "Teleop peak fuel",
  autoMaxScored: "Auto max scored",
  autoMaxFerried: "Auto max ferried",
  autoAvgScored: "Auto avg scored",
  autoAvgFerried: "Auto avg ferried",
  teleopMaxScored: "Teleop max scored",
  teleopMaxFerried: "Teleop max ferried",
  teleopAvgScored: "Teleop avg scored",
  teleopAvgFerried: "Teleop avg ferried",
  avgFouls: "Avg fouls",
  defense: "Defense",
  brokenPercent: "% broken",
};
const officialLabels: Record<string, string> = {
  tbaTotalFuel: "Alliance fuel",
  tbaAutoFuel: "Alliance auto fuel",
  tbaTeleopFuel: "Alliance teleop fuel",
  tbaTransitionFuel: "Alliance transition fuel",
  tbaEndgameFuel: "Alliance endgame fuel",
  autoClimb: "Typical auto climb",
  autoClimbRate: "Auto climb success",
  endgameClimb: "Typical endgame climb",
  endgameClimbRate: "Endgame climb success",
};

// Column helpers. Core ids (team, rank, record, opr, matches, entries) are filled in by the pages.
const c = (id: string, label: string, extra: Partial<StatColumn> = {}): StatColumn => ({
  id,
  label,
  ...extra,
});
const team = c("team", "Team", { better: "none" });
const rank = c("rank", "Rank", { format: "count", better: "lower" });
const fouls = (label: string, longLabel = "Avg fouls") =>
  c("avgFouls", label, { longLabel, better: "lower", digits: 2 });
const defense = (label: string) => c("defense", label, { longLabel: "Defense level", better: "none" });
const broken = (label: string) =>
  c("brokenPercent", label, {
    longLabel: "% matches broken",
    format: "percent",
    better: "lower",
    warn: true,
  });
const phase = (prefix: "auto" | "teleop", name: string): StatColumn[] => [
  c(`${prefix}MaxScored`, "Max scored", { longLabel: `${name} max scored` }),
  c(`${prefix}MaxFerried`, "Max ferried", { longLabel: `${name} max ferried` }),
  c(`${prefix}AvgScored`, "Avg scored", { longLabel: `${name} avg scored` }),
  c(`${prefix}AvgFerried`, "Avg ferried", { longLabel: `${name} avg ferried` }),
];

// The Blue Alliance only counts fuel for the whole alliance, so these say so: a weak robot with strong partners scores high here.
const allianceFuel: StatColumn[] = [
  c("tbaTotalFuel", "Alliance fuel"),
  c("tbaAutoFuel", "Alliance auto"),
  c("tbaTeleopFuel", "Alliance teleop"),
];

const summaryGroups: StatGroup[] = [
  {
    id: "overview",
    label: "Summary",
    columns: [
      team,
      // What this robot does itself comes first; TBA only knows whole alliances, so its numbers go last.
      c("totalFuel", "Avg fuel"),
      c("peakFuel", "Max fuel"),
      c("endgameClimbRate", "Climbed", { format: "percent" }),
      defense("Defense"),
      fouls("Fouls"),
      broken("% broken"),
      ...phase("auto", "Auto"),
      ...phase("teleop", "Teleop"),
      c("opr", "OPR"),
      ...allianceFuel,
    ],
    sections: [
      {
        label: "This robot",
        ids: ["totalFuel", "peakFuel", "endgameClimbRate", "defense", "avgFouls", "brokenPercent"],
      },
      { label: "Auto", ids: ["autoMaxScored", "autoMaxFerried", "autoAvgScored", "autoAvgFerried"] },
      {
        label: "Teleop",
        ids: ["teleopMaxScored", "teleopMaxFerried", "teleopAvgScored", "teleopAvgFerried"],
      },
      { label: "Whole alliance (TBA)", ids: ["opr", "tbaTotalFuel", "tbaAutoFuel", "tbaTeleopFuel"] },
    ],
  },
  {
    id: "performance",
    label: "Performance",
    columns: [
      team,
      rank,
      c("autoClimb", "Auto climb", { format: "text", sortable: false }),
      c("autoClimbRate", "Auto %", { format: "percent" }),
      c("endgameClimb", "End climb", { format: "text", sortable: false }),
      c("endgameClimbRate", "End %", { format: "percent" }),
      c("peakFuel", "Max fuel"),
      c("autoMaxFerried", "Auto ferry"),
      c("teleopMaxFerried", "Tele ferry"),
      fouls("Fouls", "Fouls"),
      defense("Defense"),
      broken("Broken"),
    ],
  },
  { id: "auton", label: "Auton", columns: [team, rank, ...phase("auto", "Auto"), c("autoFuel", "Fuel")] },
  {
    id: "teleop",
    label: "Teleop",
    columns: [team, rank, ...phase("teleop", "Teleop"), c("teleopFuel", "Fuel")],
  },
  {
    id: "reliability",
    label: "Reliability",
    columns: [
      team,
      rank,
      c("matches", "Matches", { longLabel: "Matches scouted", format: "count", better: "none" }),
      c("entries", "Reports", { format: "count", better: "none" }),
      fouls("Fouls"),
      defense("Defense"),
      broken("Broken"),
    ],
  },
];

const compareGroups: StatGroup[] = [
  {
    id: "overview",
    label: "Summary",
    // The robot's own numbers first. Whole-alliance numbers come last: strong partners lift a weak robot there.
    columns: [
      c("totalFuel", "Scored per match"),
      c("autoAvgScored", "Auto scored"),
      c("teleopAvgScored", "Teleop scored"),
      c("peakFuel", "Best match"),
      c("endgameClimbRate", "Endgame climb", { format: "percent" }),
      broken("Broken down"),
      rank,
      c("record", "W–L–T", { format: "text", sortable: false, better: "none" }),
      c("opr", "OPR"),
      allianceFuel[0]!,
      allianceFuel[1]!,
      allianceFuel[2]!,
      c("matches", "Matches scouted", { format: "count", better: "none" }),
    ],
  },
  {
    id: "performance",
    label: "Performance",
    columns: [
      c("autoClimb", "Typical auto climb", { format: "text", sortable: false }),
      c("autoClimbRate", "Auto climb success", { format: "percent" }),
      c("endgameClimb", "Typical endgame climb", { format: "text", sortable: false }),
      c("endgameClimbRate", "Endgame climb success", { format: "percent" }),
      c("peakFuel", "Max fuel scored"),
      c("autoMaxFerried", "Auto max ferried"),
      c("teleopMaxFerried", "Teleop max ferried"),
      fouls("Avg fouls"),
      defense("Defense"),
      broken("% broken"),
    ],
  },
  { id: "auton", label: "Auton", columns: [...phase("auto", "Auto"), c("autoFuel", "Avg total fuel")] },
  {
    id: "teleop",
    label: "Teleop",
    columns: [...phase("teleop", "Teleop"), c("teleopFuel", "Avg total fuel")],
  },
  {
    id: "reliability",
    label: "Reliability",
    columns: [
      c("matches", "Matches", { format: "count", better: "none" }),
      c("entries", "Reports", { format: "count", better: "none" }),
      fouls("Avg fouls"),
      defense("Defense"),
      broken("% broken"),
    ],
  },
];

function teamCards(stats: StatValues): ReturnType<SeasonStats["teamCards"]> {
  const brokenMatches = Math.round((stats.brokenPercent * stats.matches) / 100);
  const reliability = stats.matches ? 100 - stats.brokenPercent : null;
  return [
    {
      label: "Fuel per match",
      stat: "totalFuel",
      headline: true,
      value: stats.matches ? one(stats.totalFuel) : "—",
      detail: stats.matches ? `Peak ${whole(stats.peakFuel)}` : "No match data yet",
    },
    {
      label: "Auto scored",
      stat: "autoAvgScored",
      value: stats.matches ? one(stats.autoAvgScored) : "—",
      detail: stats.matches
        ? `Peak ${whole(stats.autoMaxScored)} · ferried ${one(stats.autoAvgFerried)}`
        : "Average per match",
    },
    {
      label: "Teleop scored",
      stat: "teleopAvgScored",
      value: stats.matches ? one(stats.teleopAvgScored) : "—",
      detail: stats.matches
        ? `Peak ${whole(stats.teleopMaxScored)} · ferried ${one(stats.teleopAvgFerried)}`
        : "Average per match",
    },
    {
      label: "Reliability",
      stat: "brokenPercent",
      better: "lower",
      headline: true,
      value: reliability === null ? "—" : `${Math.round(reliability)}%`,
      detail:
        reliability === null
          ? "No match data yet"
          : brokenMatches
            ? `Broke in ${brokenMatches} of ${stats.matches}`
            : `No breakdowns in ${stats.matches}`,
      warn: brokenMatches > 0,
    },
  ];
}

export const REBUILT_2026_STATS: SeasonStats = {
  reportValues,
  // A robot was broken in the match if any observer reported it.
  combine: { broken: "max" },
  teamStats,
  labels,
  lowerIsBetter: ["avgFouls", "brokenPercent"],
  neutral: ["defense"],
  officialLabels,
  officialStats({ matches, teamId, sort }) {
    // TBA publishes HUB FUEL per alliance, not per robot: average the alliance totals.
    const hubs: { total: number; auto: number; teleop: number }[] = [];
    const autoTower: string[] = [],
      endTower: string[] = [];
    for (const match of matches) {
      const side = allianceOf(match, teamId),
        slot = stationOf(match, teamId);
      const breakdown = side ? asObject(match.tba_score_breakdown?.[side]) : {};
      if (!side || !Object.keys(breakdown).length) continue;
      const hub = asObject(breakdown.hubScore);
      if (Object.keys(hub).length)
        hubs.push({
          total: statNumber(hub.totalCount ?? hub.totalPoints),
          auto: statNumber(hub.autoCount ?? hub.autoPoints),
          teleop: statNumber(hub.teleopCount ?? hub.teleopPoints),
        });
      if (slot) {
        autoTower.push(String(breakdown[`autoTowerRobot${slot}`] ?? "None"));
        endTower.push(String(breakdown[`endGameTowerRobot${slot}`] ?? "None"));
      }
    }
    const climbed = (values: string[]) =>
      values.length
        ? (values.filter((value) => value !== "None" && value !== "").length / values.length) * 100
        : 0;
    const hubMean = (key: "total" | "auto" | "teleop") =>
      hubs.length ? mean(hubs.map((hub) => hub[key])) : null;
    return {
      tbaTotalFuel: hubMean("total") ?? sort(/total.*fuel|avg.*match/i) ?? 0,
      tbaAutoFuel: hubMean("auto") ?? sort(/auto.*fuel/i) ?? 0,
      tbaTeleopFuel: hubMean("teleop") ?? sort(/teleop.*fuel/i) ?? 0,
      tbaTransitionFuel: sort(/transition.*fuel/i) ?? 0,
      tbaEndgameFuel: sort(/endgame.*fuel/i) ?? 0,
      officialScoringMatches: hubs.length,
      autoClimb: mostCommon(autoTower),
      autoClimbRate: climbed(autoTower),
      endgameClimb: mostCommon(endTower),
      endgameClimbRate: climbed(endTower),
      officialEndgameMatches: Math.max(autoTower.length, endTower.length),
    };
  },
  summaryGroups,
  compareGroups,
  chartDefaults: ["totalFuel", "autoAvgScored", "teleopAvgScored"],
  picklist: {
    chips: (stats) => [
      { value: one(stats.autoAvgScored), label: "auto", note: `peak ${peakText(stats.autoMaxScored)}` },
      { value: one(stats.teleopAvgScored), label: "teleop", note: `peak ${peakText(stats.teleopMaxScored)}` },
      {
        value: one(stats.autoAvgFerried + stats.teleopAvgFerried),
        label: "ferried",
        title: "Average fuel ferried per match, auto plus teleop",
        tone: "secondary",
      },
      {
        value: `${whole(stats.brokenPercent)}%`,
        label: "broken",
        title: `Broken in ${whole(stats.brokenPercent)}% of matches`,
        tone: stats.brokenPercent > 0 ? "broken" : "zero",
      },
    ],
    details: [
      { label: "Auto scored", avg: "autoAvgScored", peak: "autoMaxScored" },
      { label: "Auto ferried", avg: "autoAvgFerried", peak: "autoMaxFerried" },
      { label: "Teleop scored", avg: "teleopAvgScored", peak: "teleopMaxScored" },
      { label: "Teleop ferried", avg: "teleopAvgFerried", peak: "teleopMaxFerried" },
      { label: "Broken", avg: "brokenPercent", format: "percent" },
    ],
    line: (stats) =>
      `Auto ${one(stats.autoAvgScored)} · Teleop ${one(stats.teleopAvgScored)} · ${whole(stats.brokenPercent)}% broken`,
    summary: (stats) =>
      `auto ${one(stats.autoAvgScored)} average, peak ${peakText(stats.autoMaxScored)}; teleop ${one(stats.teleopAvgScored)} average, peak ${peakText(stats.teleopMaxScored)}; ferried ${one(stats.autoAvgFerried + stats.teleopAvgFerried)} average; broken ${whole(stats.brokenPercent)}%`,
  },
  timeline: {
    series: [
      { id: "totalFuel", label: "Avg fuel", color: "#7c5cff" },
      { id: "autoFuel", label: "Auto fuel", color: "#14b8a6" },
      { id: "teleopFuel", label: "Teleop fuel", color: "#ec4899" },
      { id: "ferried", label: "Avg ferried", color: "#64748b" },
      { id: "autoFerried", label: "Auto ferried", color: "#0891b2" },
      { id: "teleopFerried", label: "Teleop ferried", color: "#d946ef" },
      { id: "fouls", label: "Fouls", color: "#a16207", better: "lower" },
      { id: "defense", label: "Defense", color: "#65a30d", better: "none" },
      { id: "broken", label: "Broken", color: "#f97316", better: "lower" },
    ],
    defaultSeries: ["totalFuel", "autoFuel", "teleopFuel"],
    headline: "totalFuel",
    line: (values) => `Scored ${peakText(values.scored)} · ferried ${peakText(values.ferried)}`,
  },
  teamCards,
  // Same words and numbers as the website's team page, plus fouls and defense.
  appTiles: (stats) => [
    ...teamCards(stats),
    ...(stats.matches
      ? [
          {
            label: "Fouls",
            stat: "avgFouls",
            better: "lower" as const,
            value: stats.avgFouls.toFixed(2),
            detail: "Average per match",
          },
          { label: "Defense", stat: "defense", value: one(stats.defense), detail: "Average, out of 10" },
        ]
      : []),
  ],
  officialTiles(official) {
    const plural = (count: number) => `${count} match${count === 1 ? "" : "es"}`;
    const scoring = Number(official.officialScoringMatches ?? 0),
      endgame = Number(official.officialEndgameMatches ?? 0);
    return [
      ...(scoring
        ? [
            {
              label: "Official alliance fuel",
              value: one(Number(official.tbaTotalFuel)),
              detail: `Auto ${one(Number(official.tbaAutoFuel))} · teleop ${one(Number(official.tbaTeleopFuel))}`,
            },
          ]
        : []),
      ...(endgame
        ? [
            {
              label: "Official climb",
              value: String(official.endgameClimb),
              detail: `Climbed in ${whole(Number(official.endgameClimbRate))}% of ${plural(endgame)}${Number(official.autoClimbRate) > 0 ? ` · auto ${whole(Number(official.autoClimbRate))}%` : ""}`,
            },
          ]
        : []),
    ];
  },
  alliance: {
    phases: [
      { label: "Auto", avg: "autoAvgScored", peak: "autoMaxScored" },
      { label: "Teleop", avg: "teleopAvgScored", peak: "teleopMaxScored" },
    ],
    expectedLabel: "Expected fuel",
    expectedNote: "avg scored",
  },
};
