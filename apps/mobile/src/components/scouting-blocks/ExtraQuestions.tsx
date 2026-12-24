import React from "react";
import { View } from "react-native";
import {
  RATING_MAX,
  extraAnswerFor,
  setExtraAnswer,
  type ExtraAnswer,
  type ExtraAnswerValue,
  type ExtraQuestion,
} from "@wildcard/shared/src/seasons";
import { Text } from "../AppText";
import { Choice, Input } from "../ui";
import { Counter, SectionHeading } from "./TallyCounter";
import type { Palette } from "../../core/types";

/** The questions an admin added for this season, after the built-in form. Renders nothing without any. */
export function ExtraQuestions({
  questions,
  answers,
  onChange,
  theme,
}: {
  questions: readonly ExtraQuestion[];
  answers: readonly ExtraAnswer[];
  /** Receives an updater so quick taps never lose a count. */
  onChange: (update: (answers: readonly ExtraAnswer[]) => ExtraAnswer[]) => void;
  theme: Palette;
}) {
  if (!questions.length) return null;
  return (
    <View style={{ gap: 18 }}>
      <SectionHeading text="Extra questions" theme={theme} />
      {questions.map((question) => {
        const value = extraAnswerFor(answers, question);
        const set = (next: ExtraAnswerValue | null) =>
          onChange((current) => setExtraAnswer(current, question, next));
        const hint = question.helpText ? (
          <Text style={{ color: theme.muted, fontSize: 14 }}>{question.helpText}</Text>
        ) : null;
        if (question.type === "counter")
          return (
            <View key={question.id} style={{ gap: 8 }}>
              <Counter
                label={question.label}
                value={Number(value ?? 0)}
                theme={theme}
                fill={theme.graphite}
                onStep={(delta) =>
                  onChange((current) =>
                    setExtraAnswer(
                      current,
                      question,
                      Math.max(0, Number(extraAnswerFor(current, question) ?? 0) + delta),
                    ),
                  )
                }
                onSet={set}
              />
              {hint}
            </View>
          );
        const label = question.required ? `${question.label} (required)` : question.label;
        if (question.type === "notes")
          return (
            <View key={question.id} style={{ gap: 4 }}>
              <Input
                label={label}
                theme={theme}
                multiline
                maxLength={2000}
                value={String(value ?? "")}
                onChangeText={set}
              />
              {hint}
            </View>
          );
        const choices: { value: ExtraAnswerValue; label: string }[] =
          question.type === "boolean"
            ? [
                { value: true, label: "Yes" },
                { value: false, label: "No" },
              ]
            : question.type === "rating"
              ? Array.from({ length: RATING_MAX }, (_, index) => ({
                  value: index + 1,
                  label: String(index + 1),
                }))
              : (question.options ?? []).map((option) => ({ value: option, label: option }));
        const even = question.type !== "select";
        return (
          <View key={question.id} style={{ gap: 8 }}>
            <Text style={{ color: theme.text, fontSize: 16, fontWeight: "600" }}>{label}</Text>
            {hint}
            <View style={{ flexDirection: "row", flexWrap: even ? "nowrap" : "wrap", gap: 8 }}>
              {choices.map((choice) => (
                <View key={choice.label} style={even ? { flex: 1 } : undefined}>
                  <Choice
                    label={choice.label}
                    theme={theme}
                    selected={value === choice.value}
                    // Tapping the chosen answer again clears it.
                    onPress={() => set(value === choice.value ? null : choice.value)}
                  />
                </View>
              ))}
            </View>
          </View>
        );
      })}
    </View>
  );
}
