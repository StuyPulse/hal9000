import React from "react";
import { Pressable, View } from "react-native";
import { Text } from "../AppText";
import { Button, Choice, Input } from "../ui";
import { normalizeMatchTimestamp } from "../../core/breakage";
import type { Palette } from "../../core/types";

export type BreakageIssue = { timestamp: string; issue: string | null };

/**
 * "Robot broke" choice with a list of issues, each a tag from `tags` (a tag
 * named "Other", or any untagged text, asks what happened) and an optional
 * match time. `onLayoutY` reports where the block sits so the footer's
 * "Robot broke" button can scroll to it.
 */
export function BreakageBlock({
  broke,
  onBrokeChange,
  issues,
  onIssuesChange,
  tags,
  theme,
  heading,
  onLayoutY,
}: {
  broke: boolean;
  onBrokeChange: (broke: boolean) => void;
  issues: readonly BreakageIssue[];
  onIssuesChange: (next: BreakageIssue[]) => void;
  tags: readonly string[];
  theme: Palette;
  heading: React.ReactNode;
  onLayoutY?: (y: number) => void;
}) {
  const issueChange = (i: number, key: "timestamp" | "issue", value: string) =>
    onIssuesChange(issues.map((item, j) => (j === i ? { ...item, [key]: value } : item)));
  return (
    <View onLayout={(e) => onLayoutY?.(e.nativeEvent.layout.y)} style={{ gap: 12 }}>
      {heading}
      <Choice
        label="Robot broke or was disabled"
        selected={broke}
        theme={theme}
        onPress={() => onBrokeChange(!broke)}
      />
      {broke && (
        <>
          {issues.map((item, i) => {
            const other = item.issue === "Other" || (Boolean(item.issue) && !tags.includes(item.issue!));
            return (
              <View key={i} style={{ gap: 8, backgroundColor: theme.surface, borderRadius: 16, padding: 14 }}>
                <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
                  <Text style={{ color: theme.text, fontSize: 16, fontWeight: "700" }}>Issue {i + 1}</Text>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={"Remove issue " + (i + 1)}
                    onPress={() => onIssuesChange(issues.filter((_, j) => j !== i))}
                    style={{ minHeight: 44, justifyContent: "center", paddingHorizontal: 6 }}
                  >
                    <Text style={{ color: theme.danger, fontWeight: "700" }}>Remove</Text>
                  </Pressable>
                </View>
                <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
                  {tags.map((tag) => (
                    <Choice
                      key={tag}
                      label={tag}
                      theme={theme}
                      selected={tag === "Other" ? other : item.issue === tag}
                      onPress={() => issueChange(i, "issue", tag)}
                    />
                  ))}
                </View>
                {other && (
                  <Input
                    label="What happened"
                    theme={theme}
                    value={item.issue === "Other" ? "" : (item.issue ?? "")}
                    onChangeText={(v) => issueChange(i, "issue", v)}
                  />
                )}
                <Input
                  label="Match time (optional)"
                  placeholder="1:20"
                  theme={theme}
                  keyboardType="numbers-and-punctuation"
                  maxLength={4}
                  value={item.timestamp}
                  onChangeText={(v) => issueChange(i, "timestamp", v.replace(/[^\d:]/g, ""))}
                  onBlur={() => issueChange(i, "timestamp", normalizeMatchTimestamp(item.timestamp))}
                />
              </View>
            );
          })}
          <Button
            title="Add issue"
            icon="add"
            secondary
            theme={theme}
            onPress={() => onIssuesChange([...issues, { timestamp: "", issue: null }])}
          />
        </>
      )}
    </View>
  );
}
