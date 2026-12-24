import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  EXTRA_ANSWERS_KEY,
  CURRENT_SEASON,
  activeExtraQuestions,
  combineReports,
  extraStatColumns,
  finishExtraAnswers,
  missingExtraAnswers,
  readExtraAnswers,
  setExtraAnswer,
  summarizeExtraAnswers,
  teamStatsFor,
  withExtraColumns,
  type ExtraAnswer,
  type ExtraQuestion,
} from "@wildcard/shared/src/seasons";
import { extraFormSchema, type FormDefinition } from "@wildcard/shared";

const question = (
  id: string,
  type: ExtraQuestion["type"],
  more: Partial<ExtraQuestion> = {},
): ExtraQuestion => ({
  id,
  label: `Q ${id}`,
  type,
  required: false,
  section: "notes",
  ...more,
});
const form = (
  version: number,
  fields: ExtraQuestion[],
  more: Partial<FormDefinition> = {},
  form_type = "match",
) => ({
  version,
  form_type,
  definition: { kind: "extra" as const, title: "Extra", gameYear: 2026, fields, ...more },
});
const answered = (...answers: ExtraAnswer[]) => ({ [EXTRA_ANSWERS_KEY]: answers });
const tip = (value: boolean): ExtraAnswer => ({ id: "tip", label: "Tipped?", type: "boolean", value });

describe("which extra questions scouts see", () => {
  const a = question("a", "counter"),
    b = question("b", "boolean");
  it("uses the newest version for this kind and game", () => {
    assert.deepEqual(activeExtraQuestions([form(1, [a]), form(2, [b])], "match", 2026), [b]);
    assert.deepEqual(activeExtraQuestions([form(1, [a])], "pit", 2026), []);
    assert.deepEqual(activeExtraQuestions([form(1, [a], { gameYear: 2025 })], "match", 2026), []);
  });
  it("ignores forms published before extra questions existed", () => {
    assert.deepEqual(activeExtraQuestions([form(1, [a], { kind: undefined })], "match", 2026), []);
  });
});

describe("answering", () => {
  const questions = [question("n", "counter"), question("t", "boolean", { required: true })];
  it("records an untouched count as zero on a new report only", () => {
    assert.deepEqual(finishExtraAnswers(questions, [], { newReport: true }), [
      { id: "n", label: "Q n", type: "counter", value: 0 },
    ]);
    assert.deepEqual(finishExtraAnswers(questions, [], { newReport: false }), []);
  });
  it("accepts No as an answer to a required question", () => {
    assert.equal(missingExtraAnswers(questions, []), "Still to answer: Q t");
    assert.equal(missingExtraAnswers(questions, setExtraAnswer([], questions[1], false)), null);
  });
  it("keeps answers to questions that were removed", () => {
    assert.deepEqual(finishExtraAnswers(questions, [tip(true)], { newReport: false }), [tip(true)]);
  });
  it("skips malformed saved answers", () => {
    assert.deepEqual(
      readExtraAnswers({ [EXTRA_ANSWERS_KEY]: [null, { id: "x" }, { ...tip(true), value: "yes" }] }),
      [],
    );
    assert.deepEqual(readExtraAnswers({ [EXTRA_ANSWERS_KEY]: "bad" }), []);
  });
});

describe("extra numbers for strategy", () => {
  it("averages only the matches where the question was answered", () => {
    const matches = [answered(tip(true)), {}, answered(tip(false))].map((payload) =>
      combineReports(CURRENT_SEASON, [payload]),
    );
    assert.equal(teamStatsFor(CURRENT_SEASON, matches, 3)["extra:tip"], 50);
    assert.equal(teamStatsFor(CURRENT_SEASON, [], 0)["extra:tip"], undefined);
  });
  it("adds a table tab only when there are answers", () => {
    const groups = CURRENT_SEASON.stats.summaryGroups;
    assert.equal(withExtraColumns(groups, extraStatColumns([{}])), groups);
    const extra = withExtraColumns(groups, extraStatColumns([answered(tip(true))])).at(-1);
    assert.deepEqual(
      extra?.columns.map((column) => column.id),
      ["team", "extra:tip"],
    );
  });
  it("sums up yes/no and pick-one answers in words", () => {
    const pick = (value: string): ExtraAnswer => ({ id: "p", label: "Speed", type: "select", value });
    assert.deepEqual(
      summarizeExtraAnswers([answered(tip(true), pick("Fast")), answered(tip(false), pick("Fast"))]),
      [
        { id: "tip", label: "Tipped?", value: "1 of 2", detail: "Said yes" },
        { id: "p", label: "Speed", value: "Fast", detail: "2 reports" },
      ],
    );
  });
});

describe("publishing", () => {
  const publish = (fields: ExtraQuestion[]) => extraFormSchema.safeParse(form(1, fields).definition).success;
  it("needs question text and real choices", () => {
    assert.equal(publish([question("a", "counter")]), true);
    assert.equal(publish([question("a", "counter", { label: "  " })]), false);
    assert.equal(publish([question("a", "select", { options: ["One", ""] })]), false);
    assert.equal(publish([question("a", "counter"), question("a", "notes", { label: "Other" })]), false);
  });
});
