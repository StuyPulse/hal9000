import { tbaTeamNumberResolver, type TbaTeamRemaps } from "./tba-team-identity";
import type { OfficialMatch, Season, StatValues, TeamValues } from "@wildcard/shared/src/seasons";

export type TbaRanking = {
  team_key?: string;
  rank?: number;
  record?: { wins: number; losses: number; ties: number };
  sort_orders?: unknown[];
};
export type TbaSortInfo = { name: string };

export const asNumber = (value: unknown) => (Number.isFinite(Number(value)) ? Number(value) : 0);

/** Reads one of TBA's ranking sort-order metrics by matching its display name. */
export function tbaMetric(ranking: TbaRanking | undefined, info: TbaSortInfo[], pattern: RegExp) {
  const index = info.findIndex((metric) => pattern.test(metric.name));
  return index >= 0 ? asNumber(ranking?.sort_orders?.[index]) : 0;
}

/** Everything the data and compare tables show for one team: scout stats, official stats and the core ids. */
export function teamEventValues({
  season,
  stats,
  matches,
  teamId,
  teamNumber,
  ranking,
  sortInfo,
  oprs,
}: {
  season: Season;
  stats: StatValues;
  matches: OfficialMatch[];
  teamId: string;
  teamNumber: number;
  ranking: TbaRanking | undefined;
  sortInfo: TbaSortInfo[];
  oprs: Record<string, number>;
}): TeamValues {
  const record = ranking?.record;
  return {
    ...season.stats.officialStats({
      matches,
      teamId,
      sort: (pattern) => tbaMetric(ranking, sortInfo, pattern),
    }),
    ...stats,
    team: teamNumber,
    rank: ranking?.rank ?? null,
    record: record ? `${record.wins}-${record.losses}-${record.ties}` : "—",
    opr: oprs[`frc${teamNumber}`] ?? null,
  };
}

/** TBA rankings + OPRs for an event, fetched together. `apiError` is empty on success. */
export async function fetchTbaRankings(eventKey: string, remaps: TbaTeamRemaps = {}) {
  let rankings: TbaRanking[] = [];
  let sortInfo: TbaSortInfo[] = [];
  let oprs: Record<string, number> = {};
  let apiError = "";
  if (!process.env.TBA_AUTH_KEY)
    return {
      rankings,
      sortInfo,
      oprs,
      apiError: "Live rankings and OPR from The Blue Alliance are not available right now.",
    };
  try {
    const headers = { "X-TBA-Auth-Key": process.env.TBA_AUTH_KEY };
    const base = `https://www.thebluealliance.com/api/v3/event/${eventKey}`;
    const [rankingsResponse, oprsResponse] = await Promise.all([
      fetch(`${base}/rankings`, { headers, next: { revalidate: 20 } }),
      fetch(`${base}/oprs`, { headers, next: { revalidate: 20 } }),
    ]);
    const [rankingPayload, oprPayload] = await Promise.all([rankingsResponse.json(), oprsResponse.json()]);
    if (rankingsResponse.ok) {
      rankings = rankingPayload?.rankings ?? [];
      sortInfo = rankingPayload?.sort_order_info ?? [];
    } else apiError = `TBA returned HTTP ${rankingsResponse.status}.`;
    if (oprsResponse.ok) oprs = oprPayload?.oprs ?? {};
    else apiError ||= `TBA returned HTTP ${oprsResponse.status} for OPRs.`;
    ({ rankings, oprs } = normalizeTbaTeamStats(rankings, oprs, remaps));
  } catch {
    rankings = [];
    oprs = {};
    apiError = "Could not load TBA team statistics right now.";
  }
  return { rankings, sortInfo, oprs, apiError };
}

/** TBA publishes rankings and OPRs using either demo keys or event aliases. */
export function normalizeTbaTeamStats(
  rankings: TbaRanking[],
  oprs: Record<string, number>,
  remaps: TbaTeamRemaps,
) {
  const numberFromKey = tbaTeamNumberResolver(remaps);
  return {
    rankings: rankings.map((ranking) => ({
      ...ranking,
      team_key: ranking.team_key ? `frc${numberFromKey(ranking.team_key)}` : undefined,
    })),
    oprs: Object.fromEntries(Object.entries(oprs).map(([key, value]) => [`frc${numberFromKey(key)}`, value])),
  };
}
