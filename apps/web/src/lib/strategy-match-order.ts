import { compareMatchesChronologically, matchLabel, splitOpenMatches } from "./match-label";

export type StrategyMatch = { id: string; key: string; number: number; type: string; status: string };

const labelFor = (match: StrategyMatch) =>
  matchLabel({ match_number: match.number, match_type: match.type, tba_match_key: match.key });

/** Matches still to come first, then open ones the event has moved past, then matches already played. */
export function orderStrategyMatches<T extends StrategyMatch>(
  matches: T[],
  isPlayed: (match: T) => boolean,
): T[] {
  const sorted = [...matches].sort(
    (left, right) =>
      compareMatchesChronologically(
        { match_number: left.number, match_type: left.type, tba_match_key: left.key },
        { match_number: right.number, match_type: right.type, tba_match_key: right.key },
      ) || labelFor(left).localeCompare(labelFor(right)),
  );
  const { coming, skipped, done } = splitOpenMatches(sorted, isPlayed);
  return [...coming, ...skipped, ...done];
}

/** The match a strategist most likely wants: the next one not yet played. */
export function defaultStrategyMatch<T extends StrategyMatch>(matches: T[]): T | undefined {
  return orderStrategyMatches(matches, (match) => match.status === "played")[0];
}
