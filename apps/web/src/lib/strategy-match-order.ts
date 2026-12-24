import { compareMatchesChronologically, matchLabel } from "./match-label";

export type StrategyMatch = { id: string; key: string; number: number; type: string; status: string };

const labelFor = (match: StrategyMatch) =>
  matchLabel({ match_number: match.number, match_type: match.type, tba_match_key: match.key });

/** Upcoming matches first (chronologically), then matches already played. */
export function orderStrategyMatches<T extends StrategyMatch>(
  matches: T[],
  isPlayed: (match: T) => boolean,
): T[] {
  return [...matches].sort((left, right) => {
    const leftPlayed = isPlayed(left);
    const rightPlayed = isPlayed(right);
    if (leftPlayed !== rightPlayed) return leftPlayed ? 1 : -1;
    return (
      compareMatchesChronologically(
        { match_number: left.number, match_type: left.type, tba_match_key: left.key },
        { match_number: right.number, match_type: right.type, tba_match_key: right.key },
      ) || labelFor(left).localeCompare(labelFor(right))
    );
  });
}

/** The match a strategist most likely wants: the next one not yet played. */
export function defaultStrategyMatch<T extends StrategyMatch>(matches: T[]): T | undefined {
  const ordered = orderStrategyMatches(matches, (match) => match.status === "played");
  return ordered.find((match) => match.status !== "played") ?? ordered[0];
}
