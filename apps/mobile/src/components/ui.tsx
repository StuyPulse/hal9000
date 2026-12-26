import React from "react";
import {
  Platform,
  Pressable,
  StyleSheet,
  View,
  useWindowDimensions,
  type TextInputProps,
  type ViewStyle,
  type ColorValue,
} from "react-native";
import { Text, TextInput } from "./AppText";
import { Ionicons, MaterialIcons } from "@expo/vector-icons";
import type { Palette } from "../core/types";

export function AppIcon({ name, color, size = 22 }: { name: string; color: ColorValue; size?: number }) {
  const names: Record<string, [string, string]> = {
    home: ["home-outline", "home"],
    schedule: ["calendar-outline", "calendar-today"],
    outbox: ["cloud-upload-outline", "cloud-upload"],
    more: ["grid-outline", "apps"],
    team: ["people-outline", "groups"],
    camera: ["camera-outline", "photo-camera"],
    qr: ["qr-code-outline", "qr-code"],
    scan: ["scan-outline", "qr-code-scanner"],
    back: ["chevron-back", "arrow-back"],
    chevron: ["chevron-forward", "chevron-right"],
    check: ["checkmark-circle-outline", "check-circle-outline"],
    stats: ["stats-chart-outline", "bar-chart"],
    settings: ["settings-outline", "settings"],
    undo: ["arrow-undo-outline", "undo"],
    edit: ["create-outline", "edit"],
    add: ["add", "add"],
    error: ["alert-circle-outline", "error-outline"],
    sync: ["sync-outline", "sync"],
    search: ["search-outline", "search"],
    list: ["list-outline", "list"],
    trophy: ["trophy-outline", "emoji-events"],
    clipboard: ["clipboard-outline", "assignment"],
    document: ["document-text-outline", "description"],
    images: ["images-outline", "photo-library"],
    swap: ["swap-horizontal-outline", "compare-arrows"],
    flag: ["flag-outline", "flag"],
    shield: ["shield-outline", "admin-panel-settings"],
    mail: ["mail-outline", "mail-outline"],
  };
  const selected = names[name] ?? names.more;
  return Platform.OS === "android" ? (
    <MaterialIcons name={selected[1] as never} size={size} color={color} />
  ) : (
    <Ionicons name={selected[0] as never} size={size} color={color} />
  );
}

/** Scoreboard face for numbers and titles. Set fontFamily only: a fontWeight would make Android fall back to the system font. */
export const DISPLAY = "BigShoulders_900Black",
  DISPLAY_BOLD = "BigShoulders_800ExtraBold";
/** Alliance colours stay fixed in both themes, like the bumpers they copy. */
export const ALLIANCE_FILL = { red: "#d5001f", blue: "#0a4bdc" } as const;
const TAG_SIZES = {
  sm: { font: 18, height: 28, pad: 8, width: 48 },
  md: { font: 24, height: 36, pad: 10, width: 66 },
  lg: { font: 38, height: 52, pad: 12, width: 90 },
  xl: { font: 60, height: 78, pad: 16, width: 112 },
} as const;

/** Width of one digit in the display font, letter spacing included, as a share of the font size. */
const DISPLAY_DIGIT_WIDTH = 0.5;

/**
 * The largest size, up to `size`, at which a display-font number fits in `room`. Use this instead of
 * adjustsFontSizeToFit, which sometimes measures before layout on iOS and leaves the digits tiny.
 */
export const fitNumber = (size: number, text: string, room: number, textScale: number) =>
  Math.min(size, room / (Math.max(text.length, 1) * DISPLAY_DIGIT_WIDTH * textScale));

const TAG_MAX_TEXT_SCALE = 1.4;

/** A team number drawn as a padded bumper. Colour only when the team is on that alliance. */
export function TeamTag({
  label,
  alliance = null,
  size = "md",
  theme,
  style,
}: {
  label: string;
  alliance?: "red" | "blue" | null;
  size?: keyof typeof TAG_SIZES;
  theme: Palette;
  style?: ViewStyle;
}) {
  const s = TAG_SIZES[size],
    textScale = Math.min(useWindowDimensions().fontScale, TAG_MAX_TEXT_SCALE),
    room = typeof style?.width === "number" ? style.width - s.pad * 2 : Infinity,
    fontSize = fitNumber(s.font, label, room, textScale);
  return (
    <View
      accessible
      accessibilityLabel={`Team ${label}${alliance ? `, ${alliance} alliance` : ""}`}
      style={[
        {
          minHeight: s.height,
          minWidth: s.width,
          paddingHorizontal: s.pad,
          borderRadius: Math.round(s.height * 0.26),
          backgroundColor: alliance ? ALLIANCE_FILL[alliance] : theme.graphite,
          alignItems: "center",
          justifyContent: "center",
          borderTopWidth: size === "sm" ? 1.5 : 2,
          borderBottomWidth: size === "sm" ? 2.5 : 4,
          borderTopColor: "rgba(255,255,255,.3)",
          borderBottomColor: "rgba(0,0,0,.28)",
        },
        style,
      ]}
    >
      <Text
        maxFontSizeMultiplier={TAG_MAX_TEXT_SCALE}
        numberOfLines={1}
        style={{
          color: "#fff",
          fontSize,
          lineHeight: Math.round(fontSize * 1.05),
          fontFamily: DISPLAY,
          fontVariant: ["tabular-nums"],
          letterSpacing: 0.3,
          includeFontPadding: false,
          transform: [{ translateY: Platform.OS === "ios" ? Math.round(fontSize * 0.08) : 0 }],
        }}
      >
        {label}
      </Text>
    </View>
  );
}

export function Button({
  title,
  onPress,
  theme,
  secondary = false,
  disabled = false,
  style,
  icon,
  accessibilityLabel,
}: {
  title: string;
  /** Say more than the title when several buttons share one. */
  accessibilityLabel?: string;
  onPress: () => void;
  theme: Palette;
  secondary?: boolean;
  disabled?: boolean;
  style?: ViewStyle;
  icon?: string;
}) {
  const color = secondary ? theme.text : theme.onTint;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? title}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      android_ripple={{ color: theme.text + "22" }}
      style={({ pressed }) => [
        styles.button,
        {
          backgroundColor: secondary ? theme.panel : theme.tint,
          opacity: disabled ? 0.4 : pressed ? 0.82 : 1,
          transform: [{ scale: pressed && !disabled ? 0.985 : 1 }],
        },
        style,
      ]}
    >
      {icon && <AppIcon name={icon} color={color} size={20} />}
      <Text maxFontSizeMultiplier={1.4} style={[styles.buttonText, { color }]}>
        {title}
      </Text>
    </Pressable>
  );
}
export function Section({
  title,
  children,
  theme,
}: {
  title?: string;
  children: React.ReactNode;
  theme: Palette;
}) {
  return (
    <View style={styles.section}>
      {title && (
        <Text accessibilityRole="header" style={[styles.heading, { color: theme.text }]}>
          {title}
        </Text>
      )}
      {children}
    </View>
  );
}
export function GroupLabel({ children, theme }: { children: React.ReactNode; theme: Palette }) {
  return (
    <Text
      accessibilityRole="header"
      style={{ color: theme.text, fontSize: 22, fontFamily: DISPLAY_BOLD, marginTop: 10 }}
    >
      {children}
    </Text>
  );
}
export function Card({
  children,
  theme,
  style,
}: {
  children: React.ReactNode;
  theme: Palette;
  style?: ViewStyle;
}) {
  return <View style={[styles.card, { backgroundColor: theme.surface }, style]}>{children}</View>;
}
/** A rounded panel of rows separated by hairlines. */
export function List({ children, theme }: { children: React.ReactNode; theme: Palette }) {
  return (
    <View style={{ backgroundColor: theme.surface, borderRadius: 16, overflow: "hidden" }}>
      {React.Children.toArray(children)
        .filter(Boolean)
        .map((child, index) => (
          <View
            key={index}
            style={{ borderTopWidth: index ? StyleSheet.hairlineWidth : 0, borderTopColor: theme.line }}
          >
            {child}
          </View>
        ))}
    </View>
  );
}
export function ListRow({
  title,
  detail,
  lead,
  tail,
  onPress,
  theme,
  accessibilityLabel,
}: {
  title: string;
  detail?: string | null;
  lead?: React.ReactNode;
  tail?: React.ReactNode;
  onPress?: () => void;
  theme: Palette;
  accessibilityLabel?: string;
}) {
  const content = (
    <>
      {lead}
      <View style={{ flex: 1, gap: 2, minWidth: 0 }}>
        <Text numberOfLines={2} style={{ color: theme.text, fontSize: 16, fontWeight: "600" }}>
          {title}
        </Text>
        {detail ? (
          <Text numberOfLines={2} style={{ color: theme.muted, fontSize: 14 }}>
            {detail}
          </Text>
        ) : null}
      </View>
      {tail}
      {onPress ? <AppIcon name="chevron" color={theme.muted} size={18} /> : null}
    </>
  );
  const style = {
    minHeight: 56,
    paddingHorizontal: 14,
    paddingVertical: 10,
    flexDirection: "row" as const,
    alignItems: "center" as const,
    gap: 12,
  };
  return onPress ? (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? title}
      onPress={onPress}
      style={({ pressed }) => [style, { backgroundColor: pressed ? theme.panel : "transparent" }]}
    >
      {content}
    </Pressable>
  ) : (
    <View style={style}>{content}</View>
  );
}
export function Label({
  children,
  theme,
  muted = false,
}: {
  children: React.ReactNode;
  theme: Palette;
  muted?: boolean;
}) {
  return (
    <Text style={{ color: muted ? theme.muted : theme.text, fontSize: 15, lineHeight: 22 }}>{children}</Text>
  );
}
export function Input({
  label,
  theme,
  hideLabel = false,
  ...props
}: TextInputProps & {
  label: string;
  theme: Palette;
  /** For a search box beside other controls; screen readers still hear the label. */ hideLabel?: boolean;
}) {
  return (
    <View style={{ gap: 6, marginVertical: hideLabel ? 0 : 4 }}>
      {hideLabel ? null : <Text style={{ color: theme.text, fontSize: 14, fontWeight: "600" }}>{label}</Text>}
      <TextInput
        accessibilityLabel={label}
        placeholderTextColor={theme.muted}
        selectionColor={theme.tint}
        {...props}
        style={[
          styles.input,
          {
            color: theme.text,
            backgroundColor: theme.surface,
            borderColor: theme.line,
            minHeight: props.multiline ? 96 : 52,
          },
          props.style,
        ]}
      />
    </View>
  );
}
export function Choice({
  label,
  selected,
  onPress,
  theme,
}: {
  label: string;
  selected: boolean;
  onPress: () => void;
  theme: Palette;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected }}
      accessibilityLabel={label}
      onPress={onPress}
      android_ripple={{ color: theme.text + "22" }}
      style={({ pressed }) => [
        styles.choice,
        {
          backgroundColor: selected ? theme.tint : theme.surface,
          borderColor: selected ? theme.tint : theme.line,
          opacity: pressed ? 0.85 : 1,
        },
      ]}
    >
      <Text
        style={{
          color: selected ? theme.onTint : theme.text,
          fontSize: 15,
          fontWeight: "600",
          textAlign: "center",
        }}
      >
        {label}
      </Text>
    </Pressable>
  );
}
/** Short status text with a coloured dot, for lists. */
export function Status({
  label,
  tone,
  theme,
}: {
  label: string;
  tone: "ok" | "warn" | "bad" | "quiet";
  theme: Palette;
}) {
  const color =
    tone === "ok"
      ? theme.success
      : tone === "warn"
        ? theme.warning
        : tone === "bad"
          ? theme.danger
          : theme.muted;
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 6, flexShrink: 0 }}>
      <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: color }} />
      <Text
        maxFontSizeMultiplier={1.4}
        style={{ color: tone === "quiet" ? theme.muted : color, fontSize: 13, fontWeight: "700" }}
      >
        {label}
      </Text>
    </View>
  );
}
export function Row({
  title,
  subtitle,
  onPress,
  theme,
  tail,
}: {
  title: string;
  subtitle?: string;
  onPress?: () => void;
  theme: Palette;
  tail?: React.ReactNode;
}) {
  const content = (
    <>
      <View style={{ flex: 1, gap: 4 }}>
        <Text style={{ color: theme.text, fontSize: 16, fontWeight: "600" }}>{title}</Text>
        {subtitle && <Text style={{ color: theme.muted, fontSize: 14, lineHeight: 19 }}>{subtitle}</Text>}
      </View>
      {tail}
    </>
  );
  return onPress ? (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={title}
      onPress={onPress}
      style={[styles.row, { borderColor: theme.line }]}
    >
      {content}
    </Pressable>
  ) : (
    <View style={[styles.row, { borderColor: theme.line }]}>{content}</View>
  );
}
export const styles = StyleSheet.create({
  button: {
    minHeight: 54,
    paddingVertical: 14,
    paddingHorizontal: 18,
    borderRadius: 14,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
  },
  buttonText: { fontSize: 16, fontWeight: "700", flexShrink: 1, textAlign: "center" },
  section: { marginTop: 18, gap: 12 },
  heading: { fontSize: 24, fontFamily: DISPLAY_BOLD, letterSpacing: 0.2 },
  card: { padding: 16, borderRadius: 16, gap: 12 },
  input: {
    minHeight: 52,
    borderWidth: 1,
    borderRadius: 12,
    padding: 14,
    fontSize: 16,
    textAlignVertical: "top",
  },
  choice: {
    minHeight: 50,
    flexGrow: 1,
    paddingVertical: 12,
    paddingHorizontal: 14,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  row: {
    minHeight: 60,
    paddingVertical: 12,
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
});
