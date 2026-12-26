/**
 * How a season turns scouting reports and official TBA data into the numbers
 * strategists read. The website and the app render every table, comparison and
 * chart from these definitions, so a new game changes data here, not in pages.
 */

/** One numeric observation set: a report, a match (reports combined) or a team. */
export type StatValues = Record<string, number>;

/**
 * Values every season shares. The pages fill these in themselves:
 * team, rank, record (W-L-T), opr, matches (scouted matches), entries (reports).
 */
export const CORE_STAT_IDS = ["team", "rank", "record", "opr", "matches", "entries"] as const;

/** Values the pages show for one team: scout stats, official stats and the core ids. */
export type TeamValues = Record<string, number | string | null>;

export type StatFormat = "number" | "percent" | "count" | "text";

/** A column, comparison row or chart series. */
export type StatColumn = {
  /** A core id, a scout team-stat id, or an official-stat id. */
  id: string;
  label: string;
  /** Fuller label where no section header gives context (cards, phone tables). */
  longLabel?: string;
  format?: StatFormat;
  /** "lower" for fouls or breakdowns; "none" for counts and style metrics. Default "higher". */
  better?: "higher" | "lower" | "none";
  /** Text values can't be sorted. Default true for numbers. */
  sortable?: boolean;
  /** Flag any value above zero, e.g. breakdowns. */
  warn?: boolean;
  /** Decimal places. Defaults to 1, or 0 for percents. */
  digits?: number;
};

export type StatGroup = {
  id: string;
  label: string;
  columns: StatColumn[];
  /** Optional header bands over the columns (summary overview). */
  sections?: { label: string; ids: string[] }[];
};

/** A played match with its official breakdown, as stored in the matches table. */
export type OfficialMatch = {
  red_teams?: string[] | null;
  blue_teams?: string[] | null;
  tba_score_breakdown?: Record<string, unknown> | null;
};

export type SeasonStats = {
  /** Numbers from one report's payload, keyed by this season's value ids. */
  reportValues(payload: Record<string, unknown>): StatValues;
  /** How two scouts' reports of the same match combine; "mean" unless listed. */
  combine?: Partial<Record<string, "mean" | "max">>;
  /** Team stats from that team's per-match values. */
  teamStats(matches: StatValues[]): StatValues;
  /** Label for every team-stat id (chart picker, picklist sort, mobile tables). */
  labels: Record<string, string>;
  /** Team-stat ids that are worse when higher. */
  lowerIsBetter: string[];
  /** Team-stat ids with no better or worse direction. */
  neutral: string[];
  /** Official per-team values from played matches and TBA ranking columns. */
  officialStats(input: {
    matches: OfficialMatch[];
    teamId: string;
    sort: (pattern: RegExp) => number | null | undefined;
  }): Record<string, number | string>;
  /** Labels for the official-stat ids. */
  officialLabels: Record<string, string>;
  /** The event data table's tabs. */
  summaryGroups: StatGroup[];
  /** The team comparison's tabs. */
  compareGroups: StatGroup[];
  /** Series shown first on stats graphs. */
  chartDefaults: string[];
  /** Picklist row: chips shown on the collapsed row, details when expanded, and a screen-reader summary. */
  picklist: {
    chips(stats: StatValues): PicklistChip[];
    /** Expanded rows: an average and an optional peak stat. */
    details: { label: string; avg: string; peak?: string; format?: StatFormat }[];
    summary(stats: StatValues): string;
    /** One short line for the app's collapsed row. */
    line(stats: StatValues): string;
  };
  /** A team's match timeline: chart series over per-match values, and each match row's text. */
  timeline: {
    series: (StatColumn & { color: string })[];
    defaultSeries: string[];
    /** Big number at the end of a match row. */
    headline: string;
    /** Short text for a scouted match row, e.g. "Scored 12 · ferried 3". */
    line(values: StatValues): string;
  };
  /** Team-page headline cards. */
  teamCards(stats: StatValues & { matches: number }): TeamCard[];
  /** App team-screen tiles from scout stats, and from official values. */
  appTiles(stats: StatValues): TeamCard[];
  officialTiles(official: Record<string, number | string>): TeamCard[];
  /** Match strategy alliance totals: each phase's average and peak, plus their sum. */
  alliance: {
    phases: { label: string; avg: string; peak: string }[];
    expectedLabel: string;
    expectedNote: string;
  };
};

export type PicklistChip = {
  value: string;
  label: string;
  note?: string;
  title?: string;
  tone?: "secondary" | "broken" | "zero";
};
export type TeamCard = {
  label: string;
  value: string;
  detail: string;
  warn?: boolean;
  /** The one or two numbers that decide a pick; the app shows these largest. */
  headline?: boolean;
  /** The team stat behind this number, so the app can show where the team places at the event. */
  stat?: string;
  better?: "higher" | "lower";
};
