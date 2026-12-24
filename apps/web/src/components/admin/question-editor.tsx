"use client";

import { ArrowDown, ArrowUp, Plus, Trash2 } from "lucide-react";
import { useState, useTransition } from "react";
import {
  EXTRA_QUESTIONS_MAX,
  EXTRA_TYPE_LABELS,
  sameQuestions,
  type EntryKind,
  type ExtraQuestion,
} from "@wildcard/shared";
import { AppSelect } from "@/components/app-select";
import { publishExtraQuestions } from "@/lib/admin/members-forms";
import type { ActionState } from "@/lib/admin/shared";
import { Message } from "./form-message";

export type QuestionVersion = {
  id: string;
  kind: EntryKind;
  version: number;
  active: boolean;
  createdAt: string;
  questions: ExtraQuestion[];
};

const KINDS: { id: EntryKind; label: string }[] = [
  { id: "match", label: "Match" },
  { id: "pit", label: "Pit" },
  { id: "pre_scout", label: "Pre-scout" },
];
const typeOptions = Object.entries(EXTRA_TYPE_LABELS).map(([value, label]) => ({ value, label }));

/** Tabs for the three forms, each with its own list of extra questions. */
export function QuestionEditor({ versions, canEdit }: { versions: QuestionVersion[]; canEdit: boolean }) {
  const [kind, setKind] = useState<EntryKind>("match");
  const active = (item: EntryKind) => versions.find((version) => version.kind === item && version.active);
  return (
    <div className="adm-stack">
      <div className="st-seg" role="tablist" aria-label="Form to edit">
        {KINDS.map((item) => {
          const count = active(item.id)?.questions.length ?? 0;
          return (
            <button
              key={item.id}
              type="button"
              role="tab"
              aria-selected={kind === item.id}
              onClick={() => setKind(item.id)}
            >
              {item.label}
              {count > 0 && ` (${count})`}
            </button>
          );
        })}
      </div>
      {/* Every form stays mounted so switching tabs never drops unpublished edits. */}
      {KINDS.map((item) => (
        <div key={item.id} hidden={kind !== item.id}>
          <KindEditor
            kind={item.id}
            label={item.label.toLowerCase()}
            canEdit={canEdit}
            published={active(item.id)?.questions ?? []}
            versions={versions.filter((version) => version.kind === item.id)}
          />
        </div>
      ))}
    </div>
  );
}

function KindEditor({
  kind,
  label,
  canEdit,
  published,
  versions,
}: {
  kind: EntryKind;
  label: string;
  canEdit: boolean;
  published: ExtraQuestion[];
  versions: QuestionVersion[];
}) {
  const [questions, setQuestions] = useState(published);
  const [state, setState] = useState<ActionState>({});
  const [pending, startTransition] = useTransition();
  const changed = !sameQuestions(questions, published);
  const edit = (next: ExtraQuestion[]) => {
    setQuestions(next);
    setState({});
  };
  const patch = (index: number, value: Partial<ExtraQuestion>) =>
    edit(questions.map((question, at) => (at === index ? { ...question, ...value } : question)));
  const move = (index: number, delta: number) => {
    const next = [...questions];
    [next[index], next[index + delta]] = [next[index + delta], next[index]];
    edit(next);
  };
  const add = () =>
    edit([
      ...questions,
      {
        id: `q_${crypto.randomUUID().slice(0, 8)}`,
        label: "",
        type: "boolean",
        required: false,
        section: "notes",
      },
    ]);
  const publish = () =>
    startTransition(async () => {
      try {
        setState(await publishExtraQuestions({ kind, questions }));
      } catch {
        setState({ error: "Couldn’t reach the server. Your questions are still here; try again." });
      }
    });
  if (!canEdit)
    return (
      <section className="card qe">
        {published.length ? (
          <ol className="qe-read">
            {published.map((question) => (
              <li key={question.id}>
                <b>{question.label}</b> <span className="muted">{EXTRA_TYPE_LABELS[question.type]}</span>
              </li>
            ))}
          </ol>
        ) : (
          <p className="adm-none">No extra questions on the {label} form.</p>
        )}
      </section>
    );
  const older = versions.filter((version) => !version.active);
  return (
    <section className="card qe">
      {questions.length ? (
        <ol className="qe-list">
          {questions.map((question, index) => (
            <li key={question.id} className="qe-item">
              <div className="qe-main">
                <div className="field">
                  <label htmlFor={`${kind}-${question.id}`}>Question {index + 1}</label>
                  <input
                    id={`${kind}-${question.id}`}
                    type="text"
                    maxLength={160}
                    value={question.label}
                    placeholder="e.g. Did it tip over?"
                    onChange={(event) => patch(index, { label: event.target.value })}
                  />
                </div>
                <div className="field qe-type">
                  <label>Answer</label>
                  <AppSelect
                    ariaLabel={`Answer type for question ${index + 1}`}
                    value={question.type}
                    options={typeOptions}
                    onValueChange={(type) =>
                      patch(index, {
                        type: type as ExtraQuestion["type"],
                        // A different kind of answer is a different question to the statistics.
                        id: published.some((item) => item.id === question.id)
                          ? `q_${crypto.randomUUID().slice(0, 8)}`
                          : question.id,
                        options: type === "select" ? (question.options ?? []) : undefined,
                      })
                    }
                  />
                </div>
              </div>
              {question.type === "select" && (
                <div className="field">
                  <label htmlFor={`${kind}-${question.id}-options`}>Choices, one per line</label>
                  <textarea
                    id={`${kind}-${question.id}-options`}
                    rows={3}
                    value={(question.options ?? []).join("\n")}
                    onChange={(event) => patch(index, { options: event.target.value.split("\n") })}
                  />
                </div>
              )}
              <div className="qe-foot">
                {question.type === "counter" ? (
                  <span className="muted">Starts at 0</span>
                ) : (
                  <label className="qe-required">
                    <input
                      type="checkbox"
                      checked={question.required}
                      onChange={(event) => patch(index, { required: event.target.checked })}
                    />
                    Required
                  </label>
                )}
                <div className="qe-actions">
                  <button
                    type="button"
                    aria-label={`Move question ${index + 1} up`}
                    disabled={index === 0}
                    onClick={() => move(index, -1)}
                  >
                    <ArrowUp size={16} aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    aria-label={`Move question ${index + 1} down`}
                    disabled={index === questions.length - 1}
                    onClick={() => move(index, 1)}
                  >
                    <ArrowDown size={16} aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    aria-label={`Remove question ${index + 1}`}
                    onClick={() => edit(questions.filter((_, at) => at !== index))}
                  >
                    <Trash2 size={16} aria-hidden="true" />
                  </button>
                </div>
              </div>
            </li>
          ))}
        </ol>
      ) : (
        <p className="adm-none">No extra questions on the {label} form.</p>
      )}
      <button
        type="button"
        className="button secondary qe-add"
        disabled={questions.length >= EXTRA_QUESTIONS_MAX}
        onClick={add}
      >
        <Plus size={16} aria-hidden="true" />
        {questions.length >= EXTRA_QUESTIONS_MAX ? `${EXTRA_QUESTIONS_MAX} is the most` : "Add a question"}
      </button>
      <div className="qe-publish">
        <button type="button" className="button" disabled={pending || !changed} onClick={publish}>
          {pending ? "Publishing…" : "Publish to scouts"}
        </button>
        {changed && !pending && (
          <button type="button" className="button secondary" onClick={() => edit(published)}>
            Undo changes
          </button>
        )}
        <Message state={state} />
      </div>
      {older.length > 0 && (
        <details className="qe-older">
          <summary>Earlier versions ({older.length})</summary>
          <ul>
            {older.map((version) => (
              <li key={version.id}>
                <span>
                  Version {version.version}: {version.questions.map((question) => question.label).join(", ")}
                </span>
                <button type="button" className="st-link-btn" onClick={() => edit(version.questions)}>
                  Use again
                </button>
              </li>
            ))}
          </ul>
        </details>
      )}
    </section>
  );
}
