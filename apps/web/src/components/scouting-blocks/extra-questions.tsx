import {
  RATING_MAX,
  extraAnswerFor,
  setExtraAnswer,
  type ExtraAnswer,
  type ExtraAnswerValue,
  type ExtraQuestion,
} from "@wildcard/shared/src/seasons";
import { TallyCounter } from "./tally-counter";

type Update = (update: (answers: ExtraAnswer[]) => ExtraAnswer[]) => void;

/** The questions an admin added for this event season, after the built-in form. Renders nothing without any. */
export function ExtraQuestions({
  questions,
  answers,
  onChange,
  disabled = false,
  id = "sc-extra",
}: {
  questions: readonly ExtraQuestion[];
  answers: readonly ExtraAnswer[];
  /** Receives an updater so quick taps never lose a count. */
  onChange: Update;
  disabled?: boolean;
  id?: string;
}) {
  if (!questions.length) return null;
  return (
    <fieldset className="sc-section xq" id={id} disabled={disabled}>
      <h2 className="sc-section-title">Extra questions</h2>
      {questions.map((question) => (
        <Question key={question.id} question={question} answers={answers} onChange={onChange} />
      ))}
    </fieldset>
  );
}

function Question({
  question,
  answers,
  onChange,
}: {
  question: ExtraQuestion;
  answers: readonly ExtraAnswer[];
  onChange: Update;
}) {
  const value = extraAnswerFor(answers, question);
  const set = (next: ExtraAnswerValue | null) =>
    onChange((current) => setExtraAnswer(current, question, next));
  if (question.type === "counter")
    return (
      <div className="xq-item">
        <TallyCounter
          label={question.label}
          tone="graphite"
          wide
          value={Number(value ?? 0)}
          add={(delta) =>
            onChange((current) =>
              setExtraAnswer(
                current,
                question,
                Math.max(0, Number(extraAnswerFor(current, question) ?? 0) + delta),
              ),
            )
          }
          set={(next) => set(Math.max(0, next))}
        />
        {question.helpText && <p className="field-hint">{question.helpText}</p>}
      </div>
    );
  const labelId = `extra-${question.id}`;
  const heading = (
    <>
      <span className="xq-label" id={labelId}>
        {question.label}
        {question.required && <em> Required</em>}
      </span>
      {question.helpText && <p className="field-hint">{question.helpText}</p>}
    </>
  );
  if (question.type === "notes")
    return (
      <div className="xq-item">
        {heading}
        <textarea
          aria-labelledby={labelId}
          rows={2}
          maxLength={2000}
          value={String(value ?? "")}
          onChange={(event) => set(event.target.value)}
        />
      </div>
    );
  const choices: { value: ExtraAnswerValue; label: string }[] =
    question.type === "boolean"
      ? [
          { value: true, label: "Yes" },
          { value: false, label: "No" },
        ]
      : question.type === "rating"
        ? Array.from({ length: RATING_MAX }, (_, index) => ({ value: index + 1, label: String(index + 1) }))
        : (question.options ?? []).map((option) => ({ value: option, label: option }));
  return (
    <div className="xq-item">
      {heading}
      <div className={`xq-choices ${question.type}`} role="group" aria-labelledby={labelId}>
        {choices.map((choice) => (
          <button
            key={choice.label}
            type="button"
            aria-pressed={value === choice.value}
            // Tapping the chosen answer again clears it.
            onClick={() => set(value === choice.value ? null : choice.value)}
          >
            {choice.label}
          </button>
        ))}
      </div>
    </div>
  );
}
