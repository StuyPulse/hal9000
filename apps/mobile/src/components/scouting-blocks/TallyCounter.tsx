import React, { useMemo, useRef, useState } from "react";
import { PanResponder, Platform, Pressable, View } from "react-native";
import * as Haptics from "expo-haptics";
import { Text, TextInput } from "../AppText";
import { DISPLAY, DISPLAY_BOLD } from "../ui";
import { useLayout } from "../layout";
import { SLIDE_START, slideDelta } from "../../core/slide-count";
import type { Palette } from "../../core/types";

const tick = () => void Haptics.selectionAsync().catch(() => undefined);

/** A form section title. */
export function SectionHeading({ text, theme }: { text: string; theme: Palette }) {
  return (
    <Text
      accessibilityRole="header"
      style={{ color: theme.text, fontSize: 26, fontFamily: DISPLAY_BOLD, marginTop: 14 }}
    >
      {text}
    </Text>
  );
}

/** Tap the tile to add one, slide across it to add or take back many, or type an exact count. */
export function Counter({
  label,
  value,
  onStep,
  onSet,
  theme,
  fill,
}: {
  label: string;
  value: number;
  onStep: (delta: number) => void;
  onSet: (value: number) => void;
  theme: Palette;
  fill: string;
}) {
  const { largeText } = useLayout();
  const [preview, setPreview] = useState<number | null>(null),
    [held, setHeld] = useState(false),
    [typing, setTyping] = useState(false),
    [draft, setDraft] = useState("");
  // Taps can outrun a render, so the parent applies each step to its latest payload.
  const latest = useRef({ value, onStep, onSet });
  latest.current = { value, onStep, onSet };
  const pending = useRef(0);
  const step = (delta: number) => {
    tick();
    onStep(delta);
  };
  const responder = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => true,
        // Android: let the page's scroll view take the touch back when the finger moves up or down.
        onShouldBlockNativeResponder: () => false,
        onMoveShouldSetPanResponder: (_, g) => Math.abs(g.dx) > Math.abs(g.dy),
        // Let the page scroll unless the finger is already sliding sideways.
        onPanResponderTerminationRequest: (_, g) => Math.abs(g.dx) < SLIDE_START,
        onPanResponderGrant: () => {
          pending.current = 0;
          setHeld(true);
        },
        onPanResponderMove: (_, g) => {
          const d = slideDelta(g.dx, latest.current.value);
          if (d !== pending.current) {
            pending.current = d;
            tick();
          }
          setPreview(Math.abs(g.dx) >= SLIDE_START ? d : null);
        },
        onPanResponderRelease: (_, g) => {
          const d = pending.current;
          pending.current = 0;
          setHeld(false);
          setPreview(null);
          if (Math.abs(g.dx) < SLIDE_START && Math.abs(g.dy) < SLIDE_START) {
            tick();
            latest.current.onStep(1);
          } else if (d) latest.current.onStep(d);
        },
        onPanResponderTerminate: () => {
          pending.current = 0;
          setHeld(false);
          setPreview(null);
        },
      }),
    [],
  );
  // Typed counts apply on every keystroke, so leaving with the Android back button never loses one.
  const typed = (text: string) => {
    const digits = text.replace(/\D/g, "");
    setDraft(digits);
    if (digits) latest.current.onSet(Math.min(100000, Number(digits)));
  };
  const commit = () => setTyping(false);
  const shown = value + (preview ?? 0);
  const small = (delta: number) => (
    <Pressable
      key={delta}
      accessibilityRole="button"
      accessibilityLabel={(delta > 0 ? "Add " : "Take back ") + Math.abs(delta) + " " + label}
      disabled={delta < 0 && value === 0}
      onPress={() => step(delta)}
      style={({ pressed }) => ({
        flex: 1,
        minHeight: 50,
        borderRadius: 12,
        alignItems: "center",
        justifyContent: "center",
        backgroundColor: pressed ? theme.line : theme.panel,
        opacity: delta < 0 && value === 0 ? 0.4 : 1,
      })}
    >
      <Text style={{ color: theme.text, fontSize: 22, fontFamily: DISPLAY_BOLD }}>
        {delta > 0 ? "+" : "−"}
        {Math.abs(delta)}
      </Text>
    </Pressable>
  );
  return (
    <View style={{ gap: 8 }}>
      <View
        {...responder.panHandlers}
        accessible
        accessibilityRole="adjustable"
        accessibilityLabel={label}
        accessibilityValue={{ text: String(value) }}
        accessibilityHint="Tap to add one, or slide right to add more"
        accessibilityActions={[{ name: "increment" }, { name: "decrement" }, { name: "activate" }]}
        onAccessibilityAction={(e) => {
          const n = e.nativeEvent.actionName;
          if (n === "decrement") {
            if (value > 0) step(-1);
          } else step(1);
        }}
        style={{
          minHeight: largeText ? 120 : 96,
          borderRadius: 20,
          backgroundColor: fill,
          paddingHorizontal: 18,
          flexDirection: largeText ? "column" : "row",
          alignItems: largeText ? "flex-start" : "center",
          justifyContent: "space-between",
          borderTopWidth: 2,
          borderBottomWidth: 5,
          borderTopColor: "rgba(255,255,255,.28)",
          borderBottomColor: "rgba(0,0,0,.25)",
          transform: [{ scale: held && preview === null ? 0.98 : 1 }],
        }}
      >
        <View style={{ gap: 2 }}>
          <Text style={{ color: "#fff", fontSize: 28, fontFamily: DISPLAY_BOLD }}>{label}</Text>
          {preview !== null ? (
            <Text style={{ color: "#fff", fontSize: 24, fontFamily: DISPLAY_BOLD, opacity: 0.9 }}>
              {preview >= 0 ? "+" : "−"}
              {Math.abs(preview)}
            </Text>
          ) : value === 0 ? (
            <Text style={{ color: "rgba(255,255,255,.75)", fontSize: 14, fontWeight: "600" }}>
              Tap, or slide → for more
            </Text>
          ) : null}
        </View>
        <Text
          maxFontSizeMultiplier={1.2}
          style={{
            color: "#fff",
            fontSize: 68,
            lineHeight: 72,
            fontFamily: DISPLAY,
            fontVariant: ["tabular-nums"],
            includeFontPadding: false,
            transform: [{ translateY: Platform.OS === "ios" ? 6 : 0 }],
          }}
        >
          {shown}
        </Text>
      </View>
      {typing ? (
        <View style={{ flexDirection: "row", gap: 8 }}>
          <TextInput
            autoFocus
            accessibilityLabel={`Type ${label} count`}
            keyboardType="number-pad"
            returnKeyType="done"
            selectTextOnFocus
            value={draft}
            onChangeText={typed}
            onSubmitEditing={commit}
            onBlur={commit}
            style={{
              flex: 3,
              minHeight: 50,
              borderRadius: 12,
              borderWidth: 2,
              borderColor: theme.text,
              backgroundColor: theme.surface,
              color: theme.text,
              fontSize: 26,
              fontFamily: DISPLAY_BOLD,
              textAlign: "center",
            }}
          />
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Save ${label} count`}
            onPress={commit}
            style={{
              flex: 1,
              minHeight: 50,
              borderRadius: 12,
              alignItems: "center",
              justifyContent: "center",
              backgroundColor: theme.tint,
            }}
          >
            <Text style={{ color: theme.onTint, fontSize: 16, fontWeight: "800" }}>Done</Text>
          </Pressable>
        </View>
      ) : (
        <View style={{ flexDirection: "row", gap: 8 }}>
          {small(-1)}
          {small(5)}
          {small(10)}
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Type a number for ${label}`}
            onPress={() => {
              setDraft(value ? String(value) : "");
              setTyping(true);
            }}
            style={({ pressed }) => ({
              flex: 1,
              minHeight: 50,
              borderRadius: 12,
              alignItems: "center",
              justifyContent: "center",
              backgroundColor: pressed ? theme.line : theme.panel,
            })}
          >
            <Text style={{ color: theme.text, fontSize: 22, fontFamily: DISPLAY_BOLD }}>123</Text>
          </Pressable>
        </View>
      )}
    </View>
  );
}

/**
 * A titled match period (auto, teleop, ...) with one counter per entry in
 * `counters`, in the alliance colour. `children` follow the counters.
 * onStep gets a delta; onSet an exact typed count.
 */
export function PeriodCounters({
  title,
  counters,
  values,
  fill,
  theme,
  onStep,
  onSet,
  children,
}: {
  title: string;
  counters: readonly { key: string; label: string }[];
  values: Record<string, number> | undefined;
  fill: string;
  theme: Palette;
  onStep: (key: string, delta: number) => void;
  onSet: (key: string, value: number) => void;
  children?: React.ReactNode;
}) {
  return (
    <View style={{ gap: 12 }}>
      <SectionHeading text={title} theme={theme} />
      {counters.map(({ key, label }) => (
        <Counter
          key={key}
          label={label}
          value={values?.[key] ?? 0}
          fill={fill}
          theme={theme}
          onStep={(d) => onStep(key, d)}
          onSet={(n) => onSet(key, n)}
        />
      ))}
      {children}
    </View>
  );
}

/** Whole-match foul count in neutral graphite. */
export function FoulsCounter({
  value,
  onStep,
  onSet,
  theme,
  label = "Fouls",
}: {
  value: number;
  onStep: (delta: number) => void;
  onSet: (value: number) => void;
  theme: Palette;
  label?: string;
}) {
  return (
    <Counter label={label} value={value} fill={theme.graphite} theme={theme} onStep={onStep} onSet={onSet} />
  );
}
