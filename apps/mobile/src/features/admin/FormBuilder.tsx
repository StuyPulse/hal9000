import * as Crypto from "expo-crypto";
import React, { useState } from "react";
import { Switch, View } from "react-native";
import { EXTRA_QUESTIONS_MAX, type FormDefinition } from "@wildcard/shared";
import {
  EXTRA_TYPE_LABELS,
  activeExtraQuestions,
  sameQuestions,
  type EntryKind,
  type ExtraQuestion,
} from "@wildcard/shared/src/seasons";
import { Button, Choice, Input, Label, Section } from "../../components/ui";
import { extraFormFor } from "../../core/setup-model";
import { friendlyError } from "../../core/friendly-error";
import type { EventBundle, Palette } from "../../core/types";

const KINDS: { id: EntryKind; label: string }[] = [
  { id: "match", label: "Match" },
  { id: "pit", label: "Pit" },
  { id: "pre_scout", label: "Pre-scout" },
];
const TYPES = Object.entries(EXTRA_TYPE_LABELS) as [ExtraQuestion["type"], string][];
const newId = () => `q_${Crypto.randomUUID().slice(0, 8)}`;

/** Extra questions for each scouting form, the same ones the website edits. */
export function FormBuilder({
  theme,
  forms,
  gameYear,
  busy,
  onPublish,
}: {
  theme: Palette;
  forms: EventBundle["forms"];
  gameYear: number;
  busy: boolean;
  onPublish: (kind: EntryKind, form: FormDefinition | null) => Promise<void>;
}) {
  const [kind, setKind] = useState<EntryKind>("match");
  // Unpublished edits per form, so switching between forms never drops them.
  const [drafts, setDrafts] = useState<Partial<Record<EntryKind, ExtraQuestion[]>>>({});
  const [error, setError] = useState("");
  const published = activeExtraQuestions(forms, kind, gameYear);
  const questions = drafts[kind] ?? published;
  const changed = !sameQuestions(questions, published);
  const edit = (next: ExtraQuestion[]) => {
    setDrafts((current) => ({ ...current, [kind]: next }));
    setError("");
  };
  const patch = (index: number, value: Partial<ExtraQuestion>) =>
    edit(questions.map((question, at) => (at === index ? { ...question, ...value } : question)));
  const move = (index: number, delta: number) => {
    const next = [...questions];
    [next[index], next[index + delta]] = [next[index + delta], next[index]];
    edit(next);
  };
  const publish = async () => {
    try {
      const form = questions.length ? extraFormFor(kind, gameYear, questions) : null;
      setError("");
      await onPublish(kind, form);
    } catch (e) {
      setError(friendlyError(e));
    }
  };
  return (
    <Section title="Extra questions" theme={theme}>
      <Label theme={theme} muted>
        Add your own questions to the end of a scouting form. Phones get them the next time they refresh the
        event.
      </Label>
      <View style={{ flexDirection: "row", gap: 8 }}>
        {KINDS.map((item) => (
          <View key={item.id} style={{ flex: 1 }}>
            <Choice
              theme={theme}
              label={item.label}
              selected={kind === item.id}
              onPress={() => {
                setKind(item.id);
                setError("");
              }}
            />
          </View>
        ))}
      </View>
      {questions.map((question, index) => (
        <View
          key={question.id}
          style={{ backgroundColor: theme.surface, borderRadius: 16, padding: 14, gap: 12 }}
        >
          <Input
            label={`Question ${index + 1}`}
            theme={theme}
            value={question.label}
            maxLength={160}
            placeholder="Did it tip over?"
            onChangeText={(label) => patch(index, { label })}
          />
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
            {TYPES.map(([type, label]) => (
              <Choice
                key={type}
                theme={theme}
                label={label}
                selected={question.type === type}
                onPress={() => {
                  if (type === question.type) return;
                  patch(index, {
                    type,
                    // A different kind of answer is a different question to the statistics.
                    id: published.some((item) => item.id === question.id) ? newId() : question.id,
                    options: type === "select" ? (question.options ?? []) : undefined,
                  });
                }}
              />
            ))}
          </View>
          {question.type === "select" ? (
            <Input
              label="Choices, one per line"
              multiline
              theme={theme}
              value={(question.options ?? []).join("\n")}
              onChangeText={(value) => patch(index, { options: value.split("\n") })}
            />
          ) : null}
          {question.type !== "counter" ? (
            <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
              <Label theme={theme}>Required</Label>
              <Switch
                accessibilityLabel={`Question ${index + 1} required`}
                value={question.required}
                onValueChange={(required) => patch(index, { required })}
              />
            </View>
          ) : null}
          <View style={{ flexDirection: "row", gap: 8 }}>
            <Button
              secondary
              title="Up"
              accessibilityLabel={`Move question ${index + 1} up`}
              theme={theme}
              disabled={index === 0}
              onPress={() => move(index, -1)}
              style={{ flex: 1 }}
            />
            <Button
              secondary
              title="Down"
              accessibilityLabel={`Move question ${index + 1} down`}
              theme={theme}
              disabled={index === questions.length - 1}
              onPress={() => move(index, 1)}
              style={{ flex: 1 }}
            />
            <Button
              secondary
              title="Remove"
              accessibilityLabel={`Remove question ${index + 1}`}
              theme={theme}
              onPress={() => edit(questions.filter((_, at) => at !== index))}
              style={{ flex: 1.3 }}
            />
          </View>
        </View>
      ))}
      {!questions.length ? (
        <Label theme={theme} muted>
          No extra questions on this form.
        </Label>
      ) : null}
      <Button
        secondary
        title={
          questions.length >= EXTRA_QUESTIONS_MAX ? `${EXTRA_QUESTIONS_MAX} is the most` : "Add a question"
        }
        theme={theme}
        disabled={questions.length >= EXTRA_QUESTIONS_MAX}
        onPress={() =>
          edit([...questions, { id: newId(), label: "", type: "boolean", required: false, section: "notes" }])
        }
      />
      {error ? <Label theme={theme}>{error}</Label> : null}
      {changed ? (
        <Button secondary title="Undo changes" theme={theme} onPress={() => edit(published)} />
      ) : null}
      <Button
        title={busy ? "Publishing…" : "Publish to scouts"}
        theme={theme}
        disabled={busy || !changed}
        onPress={() => void publish()}
      />
    </Section>
  );
}
