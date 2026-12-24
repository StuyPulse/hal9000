import React from "react";
import { View } from "react-native";
import { Text } from "../../components/AppText";
import { SvgXml } from "react-native-svg";
import type { Palette } from "../../core/types";
import { extraAnswerText, readExtraAnswers, type Season } from "@wildcard/shared/src/seasons";
import { NOT_RECORDED } from "@wildcard/shared/src/seasons/manual-form-types";
import { reviewRows, unknownKeys, type ManualKind } from "../manualFields";

const titleCase = (key: string) => key.replace(/_/g, " ").replace(/\b\w/g, (letter) => letter.toUpperCase());

/** The recorded answers of a pit or pre-scout report, labelled by the form that asked for them. */
export function PayloadList({
  theme,
  payload,
  kind,
  season,
}: {
  theme: Palette;
  payload: Record<string, unknown>;
  kind: ManualKind;
  season: Season;
}) {
  const drawing = typeof payload.auto_routines_drawing === "string" ? payload.auto_routines_drawing : "";
  const form = season.manualForms[kind];
  const fields = Object.fromEntries(
    Object.entries(payload)
      .filter(([, value]) => typeof value === "string" || typeof value === "number")
      .map(([key, value]) => [key, String(value)]),
  );
  const entries = [
    ...reviewRows(kind, fields, form).filter((row) => row.value !== NOT_RECORDED),
    ...unknownKeys(kind, payload, form)
      .filter((key) => payload[key] !== null && payload[key] !== undefined && payload[key] !== "")
      .map((key) => ({
        id: key,
        label: titleCase(key),
        value: typeof payload[key] === "object" ? JSON.stringify(payload[key]) : String(payload[key]),
      })),
    ...readExtraAnswers(payload).map((answer) => ({
      id: answer.id,
      label: answer.label,
      value: extraAnswerText(answer),
    })),
  ];
  return (
    <View style={{ gap: 8 }}>
      {entries.map((row) => (
        <View key={row.id} style={{ gap: 2 }}>
          <Text style={{ color: theme.muted, fontSize: 13, fontWeight: "600" }}>{row.label}</Text>
          <Text style={{ color: theme.text, fontSize: 15, lineHeight: 21 }}>{row.value}</Text>
        </View>
      ))}
      {drawing.includes("<svg") ? (
        <View style={{ gap: 4 }}>
          <Text style={{ color: theme.muted, fontSize: 13, fontWeight: "600" }}>Autonomous routes</Text>
          <View
            style={{
              aspectRatio: season.fieldArt.width / season.fieldArt.height,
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
