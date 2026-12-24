import React from "react";
import { View } from "react-native";
import { Text } from "../../components/AppText";
import { SvgXml } from "react-native-svg";
import type { Palette } from "../../core/types";
import { PIT_TEXT_FIELDS, PRE_SCOUT_TEXT_FIELDS } from "../manualFields";

const LABELS: Record<string, string> = {
  ...Object.fromEntries(PRE_SCOUT_TEXT_FIELDS.map((field) => [field.id, field.label])),
  ...Object.fromEntries(Object.values(PIT_TEXT_FIELDS).map((field) => [field.id, field.label])),
  average_pieces: "Average game pieces scored",
  driver_experience: "Driver experience",
  operator_experience: "Operator experience",
  drivetrain_length: "Drivetrain length (in)",
  drivetrain_width: "Drivetrain width (in)",
  dimensions: "Drivetrain dimensions",
  robot_weight: "Robot weight (lb)",
  hopper_capacity: "Maximum hopper capacity (fuel)",
  traversal: "Traversal",
  auto_routines_notes: "Auton notes",
};

const titleCase = (key: string) => key.replace(/_/g, " ").replace(/\b\w/g, (letter) => letter.toUpperCase());

export function PayloadList({ theme, payload }: { theme: Palette; payload: Record<string, unknown> }) {
  const drawing = typeof payload.auto_routines_drawing === "string" ? payload.auto_routines_drawing : "";
  const entries = Object.entries(payload).filter(
    ([key, value]) =>
      key !== "auto_routines_drawing" && value !== null && value !== undefined && value !== "",
  );
  return (
    <View style={{ gap: 8 }}>
      {entries.map(([key, value]) => (
        <View key={key} style={{ gap: 2 }}>
          <Text style={{ color: theme.muted, fontSize: 13, fontWeight: "600" }}>
            {LABELS[key] ?? titleCase(key)}
          </Text>
          <Text style={{ color: theme.text, fontSize: 15, lineHeight: 21 }}>
            {typeof value === "object"
              ? JSON.stringify(value)
              : key === "traversal" &&
                  typeof value === "string" &&
                  /^(bump|trench)(,(bump|trench))?$/.test(value)
                ? value
                    .split(",")
                    .map((item) => item[0].toUpperCase() + item.slice(1))
                    .join(", ")
                : String(value)}
          </Text>
        </View>
      ))}
      {drawing.includes("<svg") ? (
        <View style={{ gap: 4 }}>
          <Text style={{ color: theme.muted, fontSize: 13, fontWeight: "600" }}>Autonomous routes</Text>
          <View
            style={{
              aspectRatio: 1380 / 674,
              borderRadius: 12,
              overflow: "hidden",
              backgroundColor: theme.panel,
            }}
          >
            <SvgXml xml={drawing} width="100%" height="100%" />
          </View>
        </View>
      ) : null}
      {!entries.length && !drawing ? (
        <Text style={{ color: theme.muted }}>No field values were saved.</Text>
      ) : null}
    </View>
  );
}
