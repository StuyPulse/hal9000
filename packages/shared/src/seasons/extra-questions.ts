import type { FormDefinition } from "../index";
import type { StatColumn, StatGroup, StatValues } from "./stats-types";
import type { EntryKind } from "./types";

/**
 * Questions an admin adds between events, without a new build. They sit after a
 * season's built-in form on both platforms. Each answer is saved with its own
 * question text, so a report still reads correctly after the question changes.
 */
export type ExtraQuestion = FormDefinition["fields"][number];
export type ExtraAnswerValue = number | boolean | string;
export type ExtraAnswer = {
  id: string;
  label: string;
  type: ExtraQuestion["type"];
  value: ExtraAnswerValue;
};

/** Payload key holding the answers. */
export const EXTRA_ANSWERS_KEY = "extra_answers";
/** Ratings run from 1 to this. */
export const RATING_MAX = 5;
/** form_definitions.name for each kind; versions count up under this name. */
export const EXTRA_FORM_NAMES: Record<EntryKind, string> = {
  match: "Extra match questions",
  pit: "Extra pit questions",
  pre_scout: "Extra pre-scout questions",
};
export const EXTRA_TYPE_LABELS: Record<ExtraQuestion["type"], string> = {
  counter: "Count",
  boolean: "Yes or no",
  select: "Pick one",
  rating: "Rating 1–5",
  notes: "Short answer",
};

const TYPES = Object.keys(EXTRA_TYPE_LABELS);
const validValue = (type: string, value: unknown): value is ExtraAnswerValue =>
  type === "counter" || type === "rating"
    ? typeof value === "number" && Number.isFinite(value) && value >= 0
    : type === "boolean"
      ? typeof value === "boolean"
      : typeof value === "string" && value.trim().length > 0;

/** The questions scouts see now: the newest active version for this kind of report and game. */
export function activeExtraQuestions(
  forms: readonly { form_type?: string; version: number; definition: FormDefinition }[],
  kind: EntryKind,
  gameYear: number,
): ExtraQuestion[] {
  const newest = forms
    .filter(
      (form) =>
        form.definition.kind === "extra" && form.form_type === kind && form.definition.gameYear === gameYear,
    )
    .sort((a, b) => b.version - a.version)[0];
  return newest?.definition.fields ?? [];
}

/** Saved answers from a payload; anything malformed is skipped. */
export function readExtraAnswers(payload: Record<string, unknown> | null | undefined): ExtraAnswer[] {
  const saved = payload?.[EXTRA_ANSWERS_KEY];
  if (!Array.isArray(saved)) return [];
  return saved.filter(
    (item): item is ExtraAnswer =>
      Boolean(item) &&
      typeof item === "object" &&
      typeof item.id === "string" &&
      typeof item.label === "string" &&
      TYPES.includes(item.type) &&
      validValue(item.type, item.value),
  );
}

/** The saved value for a question, or undefined when it was not answered (or its type changed since). */
export function extraAnswerFor(answers: readonly ExtraAnswer[], question: ExtraQuestion) {
  const answer = answers.find((item) => item.id === question.id && item.type === question.type);
  return answer?.value;
}

/** Set one answer; null clears it. */
export function setExtraAnswer(
  answers: readonly ExtraAnswer[],
  question: ExtraQuestion,
  value: ExtraAnswerValue | null,
): ExtraAnswer[] {
  const others = answers.filter((item) => item.id !== question.id);
  return value === null || value === ""
    ? others
    : [...others, { id: question.id, label: question.label, type: question.type, value }];
}

/**
 * Answers ready to submit, in question order. An untouched count on a new report
 * means zero, like the built-in counters. Answers to questions that were since
 * removed are kept, so editing an old report never loses them.
 */
export function finishExtraAnswers(
  questions: readonly ExtraQuestion[],
  answers: readonly ExtraAnswer[],
  { newReport }: { newReport: boolean },
): ExtraAnswer[] {
  const asked = questions.flatMap((question): ExtraAnswer[] => {
    const value = extraAnswerFor(answers, question);
    if (value !== undefined)
      return [
        {
          id: question.id,
          label: question.label,
          type: question.type,
          value: typeof value === "string" ? value.trim() : value,
        },
      ];
    return newReport && question.type === "counter"
      ? [{ id: question.id, label: question.label, type: question.type, value: 0 }]
      : [];
  });
  const askedIds = new Set(asked.map((answer) => answer.id));
  return [...asked, ...answers.filter((answer) => !askedIds.has(answer.id))].filter((answer) =>
    validValue(answer.type, answer.value),
  );
}

/** A message naming the required questions still blank, or null. */
export function missingExtraAnswers(
  questions: readonly ExtraQuestion[],
  answers: readonly ExtraAnswer[],
): string | null {
  const missing = questions.filter((question) => {
    if (!question.required || question.type === "counter") return false;
    const value = extraAnswerFor(answers, question);
    return value === undefined || (typeof value === "string" && !value.trim());
  });
  return missing.length ? `Still to answer: ${missing.map((question) => question.label).join(", ")}` : null;
}

export function extraAnswerText(answer: ExtraAnswer): string {
  if (answer.type === "boolean") return answer.value ? "Yes" : "No";
  if (answer.type === "rating") return `${answer.value} of ${RATING_MAX}`;
  return String(answer.value);
}

// ---------------------------------------------------------------- strategy numbers

const STAT_PREFIX = "extra:";
const isNumeric = (type: string) => type === "counter" || type === "rating" || type === "boolean";
export const isExtraStat = (id: string) => id.startsWith(STAT_PREFIX);

/** One report's extra answers as stat values. Yes/no becomes 100 or 0, so averages read as a percent. */
export function extraStatValues(payload: Record<string, unknown>): StatValues {
  return Object.fromEntries(
    readExtraAnswers(payload)
      .filter((answer) => isNumeric(answer.type))
      .map((answer) => [
        STAT_PREFIX + answer.id,
        typeof answer.value === "boolean" ? (answer.value ? 100 : 0) : Number(answer.value),
      ]),
  );
}

/** Average each extra stat over only the sets that have it: not asked is not the same as zero. */
export function averageExtraStats(sets: readonly StatValues[]): StatValues {
  const totals = new Map<string, { sum: number; count: number }>();
  for (const set of sets)
    for (const [id, value] of Object.entries(set)) {
      if (!isExtraStat(id)) continue;
      const total = totals.get(id) ?? { sum: 0, count: 0 };
      totals.set(id, { sum: total.sum + value, count: total.count + 1 });
    }
  return Object.fromEntries([...totals].map(([id, { sum, count }]) => [id, sum / count]));
}

/** A column per number, rating or yes/no question answered in these reports. */
export function extraStatColumns(
  payloads: Iterable<Record<string, unknown> | null | undefined>,
): StatColumn[] {
  const columns = new Map<string, StatColumn>();
  for (const payload of payloads)
    for (const answer of readExtraAnswers(payload)) {
      const id = STAT_PREFIX + answer.id;
      if (!isNumeric(answer.type) || columns.has(id)) continue;
      columns.set(id, {
        id,
        label: answer.label,
        longLabel: answer.label,
        format: answer.type === "boolean" ? "percent" : "number",
        // Only the team knows whether more is better.
        better: "none",
      });
    }
  return [...columns.values()];
}

/** Table groups plus an "Extra questions" tab when there is something in it. */
export function withExtraColumns(groups: StatGroup[], columns: StatColumn[]): StatGroup[] {
  if (!columns.length) return groups;
  const team = groups[0]?.columns.find((column) => column.id === "team");
  return [...groups, { id: "extra", label: "Extra questions", columns: team ? [team, ...columns] : columns }];
}

export type ExtraSummary = { id: string; label: string; value: string; detail: string };

/** Every extra question about one team in one line each. Short answers stay in their reports. */
export function summarizeExtraAnswers(
  payloads: readonly (Record<string, unknown> | null | undefined)[],
): ExtraSummary[] {
  const byQuestion = new Map<string, ExtraAnswer[]>();
  for (const payload of payloads)
    for (const answer of readExtraAnswers(payload)) {
      if (answer.type === "notes") continue;
      const list = byQuestion.get(answer.id) ?? [];
      // A question whose type changed cannot be averaged with its old answers.
      if (!list.length || list[0].type === answer.type) byQuestion.set(answer.id, [...list, answer]);
    }
  return [...byQuestion].map(([id, answers]) => {
    const { label, type } = answers[0];
    const reports = `${answers.length} report${answers.length === 1 ? "" : "s"}`;
    if (type === "boolean") {
      const yes = answers.filter((answer) => answer.value === true).length;
      return { id, label, value: `${yes} of ${answers.length}`, detail: "Said yes" };
    }
    if (type === "select") {
      const counts = new Map<string, number>();
      for (const answer of answers)
        counts.set(String(answer.value), (counts.get(String(answer.value)) ?? 0) + 1);
      const ranked = [...counts].sort((a, b) => b[1] - a[1]);
      return {
        id,
        label,
        value: ranked[0][0],
        detail:
          ranked.length === 1 ? reports : ranked.map(([option, count]) => `${option} ${count}`).join(", "),
      };
    }
    const average = answers.reduce((sum, answer) => sum + Number(answer.value), 0) / answers.length;
    return {
      id,
      label,
      value: average.toFixed(1),
      detail: type === "rating" ? `Average out of ${RATING_MAX}, ${reports}` : `Average, ${reports}`,
    };
  });
}

/** Questions as they are published: trimmed, with blank choice lines dropped. */
export const cleanQuestions = (questions: readonly ExtraQuestion[]): ExtraQuestion[] =>
  questions.map(({ options, ...question }) => ({
    ...question,
    label: question.label.trim(),
    // A count always has an answer, so requiring one means nothing.
    required: question.type !== "counter" && question.required,
    ...(question.type === "select"
      ? { options: (options ?? []).map((option) => option.trim()).filter(Boolean) }
      : {}),
  }));

/** Whether two question lists ask the same things; the database does not keep key order. */
export function sameQuestions(a: readonly ExtraQuestion[], b: readonly ExtraQuestion[]) {
  const plain = (list: readonly ExtraQuestion[]) =>
    JSON.stringify(
      cleanQuestions(list).map((item) => [
        item.id,
        item.label,
        item.type,
        item.required,
        item.options ?? null,
        item.helpText ?? "",
      ]),
    );
  return plain(a) === plain(b);
}
