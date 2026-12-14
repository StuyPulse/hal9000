import { CURRENT_SEASON, type Season } from "@wildcard/shared/src/seasons";

type OfficialMatch = {
  red_teams?: string[];
  blue_teams?: string[];
  tba_score_breakdown?: Record<string, unknown> | null;
};

type FuelAverages = { totalFuel: number; autoFuel: number; teleopFuel: number };

/**
 * TBA publishes scoring totals per alliance, not per robot. For each team, use the
 * average official alliance total from the played matches it appeared in.
 */
export function officialFuelAverages(matches: OfficialMatch[], teamId: string, season: Season = CURRENT_SEASON): FuelAverages | null {
  const samples: FuelAverages[] = [];

  for (const match of matches) {
    const alliance = match.red_teams?.includes(teamId) ? "red" : match.blue_teams?.includes(teamId) ? "blue" : null;
    if (!alliance) continue;

    const breakdown = match.tba_score_breakdown?.[alliance] as Record<string, unknown> | undefined;
    const scoring = season.tba.allianceScoring(breakdown);
    if (!scoring) continue;
    samples.push({ totalFuel: scoring.total, autoFuel: scoring.auto, teleopFuel: scoring.teleop });
  }

  if (!samples.length) return null;
  const average = (key: keyof FuelAverages) => samples.reduce((total, sample) => total + sample[key], 0) / samples.length;
  return { totalFuel: average("totalFuel"), autoFuel: average("autoFuel"), teleopFuel: average("teleopFuel") };
}
