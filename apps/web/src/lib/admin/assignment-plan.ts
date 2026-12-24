// Pure assignment-planning helpers shared by the admin server actions and the
// mobile assignment API. No database access here so the rules stay testable.

export type PlannableMatch = {
  id: string;
  red_teams: string[];
  blue_teams: string[];
  status?: string | null;
};
export type ObjectivePlanRow = {
  match_id: string;
  team_id: string;
  scout_user_id: string;
  assignment_type: "objective";
};
export type ExistingObjectiveAssignment = {
  match_id: string;
  team_id: string;
  scout_user_id?: string | null;
};

/** Matches that already happened (or never will) are not worth scouting. */
export const UNASSIGNABLE_MATCH_STATUSES: ReadonlySet<string> = new Set(["played", "complete", "cancelled"]);

export function isAssignableMatch(match: { status?: string | null }) {
  return !match.status || !UNASSIGNABLE_MATCH_STATUSES.has(match.status);
}

/**
 * Round-robin objective assignments that never give one scout two robots in the
 * same match. Slots already covered by an existing assignment are skipped, and a
 * scout who already holds an assignment in a match is not reused in that match.
 * When the roster is smaller than the number of open robots in a match, the
 * extra robots stay unassigned and are counted in `unfilled`.
 */
export function planObjectiveAssignments(
  matches: PlannableMatch[],
  scouts: string[],
  existing: ExistingObjectiveAssignment[] = [],
) {
  const uniqueScouts = [...new Set(scouts)];
  const occupied = new Set(existing.map((assignment) => `${assignment.match_id}:${assignment.team_id}`));
  const busy = new Set(
    existing
      .filter((assignment) => assignment.scout_user_id)
      .map((assignment) => `${assignment.match_id}:${assignment.scout_user_id}`),
  );
  const assignments: ObjectivePlanRow[] = [];
  let unfilled = 0;
  let skippedMatches = 0;
  let cursor = 0;
  for (const match of matches) {
    if (!isAssignableMatch(match)) {
      skippedMatches += 1;
      continue;
    }
    const usedInMatch = new Set(uniqueScouts.filter((scout) => busy.has(`${match.id}:${scout}`)));
    for (const teamId of [...new Set([...match.red_teams, ...match.blue_teams])]) {
      if (occupied.has(`${match.id}:${teamId}`)) continue;
      let chosen = -1;
      for (let offset = 0; offset < uniqueScouts.length; offset += 1) {
        const index = (cursor + offset) % uniqueScouts.length;
        if (!usedInMatch.has(uniqueScouts[index])) {
          chosen = index;
          break;
        }
      }
      if (chosen < 0) {
        unfilled += 1;
        continue;
      }
      const scout = uniqueScouts[chosen];
      usedInMatch.add(scout);
      cursor = (chosen + 1) % uniqueScouts.length;
      assignments.push({
        match_id: match.id,
        team_id: teamId,
        scout_user_id: scout,
        assignment_type: "objective",
      });
    }
  }
  return { assignments, unfilled, skippedMatches };
}

/** Prescout rows whose scout already submitted a report for that team stay assigned. */
export function prescoutSubmissionKey(row: { team_id: string; scout_user_id: string }) {
  return `${row.team_id}:${row.scout_user_id}`;
}

export function clearablePrescoutAssignments<T extends { team_id: string; scout_user_id: string }>(
  rows: T[],
  submittedKeys: Set<string>,
) {
  return rows.filter((row) => !submittedKeys.has(prescoutSubmissionKey(row)));
}
