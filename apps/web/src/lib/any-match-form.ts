import { manualMatchLabel, matchLabel, type MatchLabelInput } from "./match-label";

/** Everything one page needs to become the match form for any robot at the event, with no connection. */
export type AnyMatchData = {
  matches: (MatchLabelInput & { id: string; red: string[]; blue: string[] })[];
  teams: { id: string; number: number; displayNumber: string; name: string }[];
  /** The viewer's own open assignments. */
  assignments: { id: string; matchId: string; teamId: string }[];
};
export type AnyMatchChoice = {
  matchId?: string;
  teamId: string;
  assignmentId?: string;
  alliance: "red" | "blue";
  otherTeamIds: string[];
  manualMatch?: { stage: string; label?: string; alliance: "red" | "blue" };
  heading: string;
};

const STAGES: Record<string, string> = {
  qualification: "Qualification",
  practice: "Practice",
  quarterfinal: "Quarterfinal",
  semifinal: "Semifinal",
  final: "Final",
};
const matchTypeFor = (stage: string) =>
  stage === "qualification" || stage === "practice" ? stage : STAGES[stage] ? "playoff" : null;

/**
 * Which robot and match the address asks for, by the same rules as the regular
 * form pages; null when it does not name one. `m` is the match id the offline
 * worker carried over from the address the scout opened.
 */
export function chooseAnyMatch(search: string, data: AnyMatchData): AnyMatchChoice | null {
  const params = new URLSearchParams(search);
  const matchId = params.get("m");
  const assignment = data.assignments.find(
    (item) => item.id === params.get("assignment") && item.matchId === matchId,
  );
  const teamId = assignment?.teamId ?? params.get("team");
  if (!teamId || !data.teams.some((team) => team.id === teamId)) return null;
  const allianceLabel = (alliance: string) => `${alliance === "red" ? "Red" : "Blue"} alliance`;

  if (matchId) {
    const match = data.matches.find((item) => item.id === matchId);
    if (!match) return null;
    const alliance = match.red.includes(teamId) ? "red" : match.blue.includes(teamId) ? "blue" : null;
    if (!alliance) return null;
    return {
      matchId,
      teamId,
      assignmentId: assignment?.id,
      alliance,
      otherTeamIds: alliance === "red" ? match.blue : match.red,
      heading: `${matchLabel(match)} · ${allianceLabel(alliance)}`,
    };
  }

  const alliance = params.get("alliance");
  if (alliance !== "red" && alliance !== "blue") return null;
  const stageId = params.get("stage") ?? "";
  const stage = STAGES[stageId] ?? "Other / exception";
  const label = params.get("match") ?? undefined;
  const number = /^\d+$/.test(label?.trim() ?? "") ? Number(label) : null;
  // Link the report to the schedule only when the details fit exactly one real slot.
  const slots = data.matches.filter(
    (match) =>
      number !== null &&
      match.match_type === matchTypeFor(stageId) &&
      match.match_number === number &&
      [...match.red, ...match.blue].includes(teamId),
  );
  const slot = slots.length === 1 ? slots[0] : null;
  return {
    matchId: slot?.id,
    teamId,
    alliance,
    otherTeamIds: slot
      ? slot.red.includes(teamId)
        ? slot.blue
        : slot.red
      : data.teams.filter((team) => team.id !== teamId).map((team) => team.id),
    manualMatch: { stage, label, alliance },
    heading: `${manualMatchLabel({ stage, label })} · ${allianceLabel(alliance)}`,
  };
}
