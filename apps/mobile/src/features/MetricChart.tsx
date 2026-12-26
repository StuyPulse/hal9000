import React, { useState } from "react";
import { ScrollView, View } from "react-native";
import { Text } from "../components/AppText";
import Svg, { Circle, Line, Polyline, Text as SvgText } from "react-native-svg";
import type { Palette } from "../core/types";
import { Choice } from "../components/ui";
import { formatStat, type ScoutStats } from "./stats";
import type { Season } from "@wildcard/shared/src/seasons";

/** Website StatsGraph semantics: 1–4 independently selected metrics, normalized bars. */
export function ComparisonStatsGraph({
  theme,
  season,
  series,
}: {
  theme: Palette;
  season: Season;
  series: { label: string; color: string; stats: ScoutStats }[];
}) {
  const { labels, chartDefaults } = season.stats;
  const [keys, setKeys] = useState(chartDefaults);
  const max = Math.max(1, ...series.flatMap((item) => keys.map((key) => item.stats[key])));
  return (
    <View style={{ gap: 12 }}>
      <Text accessibilityRole="header" style={{ color: theme.text, fontWeight: "700", fontSize: 18 }}>
        Stats graph
      </Text>
      <Text style={{ color: theme.muted }}>
        Choose up to four metrics. Bars normalize to the largest selected value.
      </Text>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
        {Object.keys(labels).map((key) => (
          <Choice
            key={key}
            theme={theme}
            label={labels[key]}
            selected={keys.includes(key)}
            onPress={() =>
              setKeys((current) =>
                current.includes(key)
                  ? current.length === 1
                    ? current
                    : current.filter((item) => item !== key)
                  : [...current, key].slice(-4),
              )
            }
          />
        ))}
      </View>
      {keys.map((key) => (
        <View key={key} style={{ gap: 8 }}>
          <Text style={{ color: theme.text, fontWeight: "600" }}>{labels[key]}</Text>
          {series.map((item) => (
            <View
              key={item.label}
              accessible
              accessibilityLabel={`Team ${item.label}, ${labels[key]} ${formatStat(item.stats[key])}`}
              style={{ gap: 4 }}
            >
              <Text style={{ color: theme.text }}>
                {item.label} · {formatStat(item.stats[key])}
              </Text>
              <View style={{ height: 20, backgroundColor: theme.panel, borderRadius: 4 }}>
                <View
                  style={{
                    height: 20,
                    width: `${(Math.max(0, item.stats[key]) / max) * 100}%`,
                    backgroundColor: item.color,
                    borderRadius: 4,
                  }}
                />
              </View>
            </View>
          ))}
        </View>
      ))}
    </View>
  );
}

export type ChartSeries = { label: string; color: string; values: (number | null)[] };
/** A real metric chart, with missing observations left as gaps rather than zeroes. */
export function MetricChart({
  theme,
  labels,
  series,
}: {
  theme: Palette;
  labels: string[];
  series: ChartSeries[];
}) {
  const width = Math.max(320, labels.length * 56 + 64),
    height = 240;
  const finite = series.flatMap((item) =>
    item.values.filter((value): value is number => value !== null && Number.isFinite(value)),
  );
  const max = Math.max(1, ...finite),
    min = Math.min(0, ...finite),
    range = max - min;
  const x = (index: number) => 44 + (index * (width - 68)) / Math.max(1, labels.length - 1);
  const y = (value: number) => 190 - ((value - min) / range) * 168;
  return (
    <View style={{ gap: 8 }}>
      <ScrollView horizontal accessibilityLabel="Metric chart; scroll horizontally to review every match">
        <Svg
          width={width}
          height={height}
          accessibilityRole="image"
          accessibilityLabel={series
            .map(
              (item) =>
                `${item.label}: ${item.values.map((value, index) => `${labels[index]} ${value === null ? "not recorded" : value.toFixed(1)}`).join(", ")}`,
            )
            .join(". ")}
        >
          {[0, 0.5, 1].map((fraction) => (
            <React.Fragment key={fraction}>
              <Line
                x1={44}
                x2={width - 24}
                y1={y(min + range * fraction)}
                y2={y(min + range * fraction)}
                stroke={theme.line}
              />
              <SvgText
                x={38}
                y={y(min + range * fraction) + 4}
                textAnchor="end"
                fill={theme.muted}
                fontSize={11}
              >
                {(min + range * fraction).toFixed(0)}
              </SvgText>
            </React.Fragment>
          ))}
          {labels.map((label, index) => (
            <SvgText
              key={`${index}:${label}`}
              x={x(index)}
              y={215}
              textAnchor="middle"
              fill={theme.muted}
              fontSize={10}
            >
              {label}
            </SvgText>
          ))}
          {series.map((item) => {
            const segments: string[][] = [[]];
            item.values.forEach((value, index) => {
              if (value === null || !Number.isFinite(value)) {
                if (segments[segments.length - 1].length) segments.push([]);
              } else segments[segments.length - 1].push(`${x(index)},${y(value)}`);
            });
            return (
              <React.Fragment key={item.label}>
                {segments
                  .filter((segment) => segment.length > 1)
                  .map((segment, index) => (
                    <Polyline
                      key={index}
                      points={segment.join(" ")}
                      fill="none"
                      stroke={item.color}
                      strokeWidth={2.5}
                    />
                  ))}
                {item.values.map((value, index) =>
                  value === null || !Number.isFinite(value) ? null : (
                    <Circle key={index} cx={x(index)} cy={y(value)} r={3} fill={item.color} />
                  ),
                )}
              </React.Fragment>
            );
          })}
        </Svg>
      </ScrollView>
    </View>
  );
}

/** One number per match as bars, with the average marked, so a hot streak or a slump shows at a glance. */
export function TrendBars({
  theme,
  label,
  points,
}: {
  theme: Palette;
  label: string;
  points: { label: string; value: number }[];
}) {
  // More than a dozen bars are too thin to read on a phone; the full history is in the match timeline.
  const shown = points.slice(-12);
  const max = Math.max(1, ...shown.map((point) => point.value));
  const average = shown.reduce((sum, point) => sum + point.value, 0) / shown.length;
  const height = 84;
  return (
    <View
      accessible
      accessibilityLabel={`${label}: ${shown.map((point) => `${point.label} ${formatStat(point.value)}`).join(", ")}`}
      style={{ gap: 6 }}
    >
      <View style={{ height, flexDirection: "row", alignItems: "flex-end", gap: 5 }}>
        {shown.map((point, index) => (
          <View
            key={`${index}:${point.label}`}
            style={{
              flex: 1,
              maxWidth: 40,
              height: Math.max(3, (point.value / max) * height),
              borderRadius: 5,
              backgroundColor: theme.accent,
              opacity: point.value >= average ? 1 : 0.4,
            }}
          />
        ))}
        <View
          style={{
            position: "absolute",
            left: 0,
            right: 0,
            bottom: (average / max) * height,
            borderTopWidth: 1,
            borderStyle: "dashed",
            borderColor: theme.muted,
          }}
        />
      </View>
      <View style={{ flexDirection: "row", gap: 5 }}>
        {shown.map((point, index) => (
          <Text
            key={`${index}:${point.label}`}
            numberOfLines={1}
            maxFontSizeMultiplier={1}
            style={{ flex: 1, maxWidth: 40, textAlign: "center", color: theme.muted, fontSize: 10 }}
          >
            {point.label}
          </Text>
        ))}
      </View>
    </View>
  );
}
