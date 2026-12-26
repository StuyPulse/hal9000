import React, { useState } from "react";
import {
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  StyleSheet,
  View,
  useWindowDimensions,
  type TextInputProps,
  type ViewStyle,
  type ColorValue,
  ScrollView,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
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
    down: ["chevron-down", "expand-more"],
    tick: ["checkmark", "check"],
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

/** Alliance colours stay fixed in both themes, like the bumpers they copy. */
export const ALLIANCE_FILL = { red: "#d5001f", blue: "#0a4bdc" } as const;
const ALLIANCE_TINT = {
  light: { red: "#fdecee", blue: "#e9effd" },
  dark: { red: "#3a1c22", blue: "#1c2742" },
} as const;
const TAG_SIZES = {
  sm: { font: 15, height: 30, pad: 6, width: 50 },
  md: { font: 18, height: 38, pad: 8, width: 68 },
  lg: { font: 28, height: 56, pad: 10, width: 92 },
  xl: { font: 44, height: 78, pad: 14, width: 116 },
} as const;

/** Width of one bold system-font digit, as a share of the font size. */
const DIGIT_WIDTH = 0.66;

/**
 * The largest size, up to `size`, at which a bold number fits in `room`. Use this instead of
 * adjustsFontSizeToFit, which sometimes measures before layout on iOS and leaves the digits tiny.
 */
export const fitNumber = (size: number, text: string, room: number, textScale: number) =>
  Math.min(size, room / (Math.max(text.length, 1) * DIGIT_WIDTH * textScale));

const TAG_MAX_TEXT_SCALE = 1.4;

/** A team number on a bumper-coloured plate. Colour only when the team is on that alliance. */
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
    // Five-digit numbers can outgrow a stretched tag, so those are measured once laid out.
    [laidOutWidth, setLaidOutWidth] = useState(Infinity),
    measured = label.length > 4 && typeof style?.width !== "number",
    room = (typeof style?.width === "number" ? style.width : measured ? laidOutWidth : Infinity) - s.pad * 2,
    fontSize = fitNumber(s.font, label, room, textScale),
    // Lists hold dozens of these, so the small ones are tints; solid colour marks the robot being scouted.
    solid = size === "lg" || size === "xl";
  return (
    <View
      accessible
      accessibilityLabel={`Team ${label}${alliance ? `, ${alliance} alliance` : ""}`}
      onLayout={measured ? (event) => setLaidOutWidth(event.nativeEvent.layout.width) : undefined}
      style={[
        {
          minHeight: s.height,
          minWidth: s.width,
          paddingHorizontal: s.pad,
          borderRadius: Math.round(s.height * 0.26),
          borderCurve: "continuous",
          backgroundColor: solid
            ? alliance
              ? ALLIANCE_FILL[alliance]
              : theme.graphite
            : alliance
              ? ALLIANCE_TINT[theme.dark ? "dark" : "light"][alliance]
              : theme.panel,
          alignItems: "center",
          justifyContent: "center",
        },
        style,
      ]}
    >
      <Text
        maxFontSizeMultiplier={TAG_MAX_TEXT_SCALE}
        numberOfLines={1}
        style={{
          color: solid ? "#fff" : alliance ? theme[alliance] : theme.text,
          fontSize,
          lineHeight: Math.round(fontSize * 1.2),
          fontWeight: solid ? "800" : "700",
          fontVariant: ["tabular-nums"],
          letterSpacing: -0.2,
          includeFontPadding: false,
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
  // A main button that can't be pressed yet drops back to the quiet style, so it never reads as the thing to tap.
  const quiet = secondary || disabled;
  const color = quiet ? theme.text : theme.onTint;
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
          backgroundColor: quiet ? theme.panel : theme.tint,
          opacity: disabled ? 0.5 : pressed ? 0.82 : 1,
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
      style={{ color: theme.text, fontSize: 19, fontWeight: "700", marginTop: 10 }}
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
    <View
      style={{
        backgroundColor: theme.surface,
        borderRadius: 20,
        borderCurve: "continuous",
        overflow: "hidden",
      }}
    >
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
/** One choice out of a few that switches what is shown. Answers in a form use Choice, which is a bigger target. */
export function Segments<T extends string>({
  options,
  value,
  onChange,
  theme,
  label,
  style,
  fit = false,
  scroll = false,
}: {
  options: readonly (readonly [id: T, label: string])[];
  value: T;
  onChange: (id: T) => void;
  theme: Palette;
  /** What the choice controls, for screen readers. */
  label: string;
  style?: ViewStyle;
  /** Only as wide as its labels, for a spot beside other things. */
  fit?: boolean;
  /** For more labels than a phone is wide: they slide sideways. */
  scroll?: boolean;
}) {
  const track = (
    <View
      accessibilityRole="tablist"
      accessibilityLabel={label}
      style={[
        {
          flexDirection: "row",
          padding: 3,
          borderRadius: 14,
          borderCurve: "continuous",
          backgroundColor: theme.panel,
        },
        fit ? { alignSelf: "flex-start" } : null,
        scroll ? { flexGrow: 1 } : null,
        scroll ? null : style,
      ]}
    >
      {options.map(([id, title]) => {
        const selected = id === value;
        return (
          <Pressable
            key={id}
            accessibilityRole="tab"
            accessibilityState={{ selected }}
            accessibilityLabel={title}
            onPress={() => onChange(id)}
            hitSlop={{ top: 4, bottom: 4 }}
            style={{
              flexGrow: fit ? 0 : 1,
              minHeight: Platform.OS === "android" ? 44 : 38,
              paddingHorizontal: 10,
              paddingVertical: 6,
              borderRadius: 11,
              borderCurve: "continuous",
              alignItems: "center",
              justifyContent: "center",
              backgroundColor: selected ? theme.thumb : "transparent",
              boxShadow: selected ? "0 1px 3px rgba(0,0,0,.14)" : undefined,
            }}
          >
            <Text
              maxFontSizeMultiplier={1.5}
              numberOfLines={1}
              style={{
                color: selected ? theme.text : theme.muted,
                fontSize: 15,
                fontWeight: selected ? "600" : "500",
              }}
            >
              {title}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
  if (!scroll) return track;
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      style={[{ flexGrow: 0, flexShrink: 0, borderRadius: 14, borderCurve: "continuous" }, style]}
      contentContainerStyle={{ minWidth: "100%" }}
    >
      {track}
    </ScrollView>
  );
}
/** One choice out of many: a pill that opens a list. Long lists get a search box. */
export function Dropdown<T extends string>({
  options,
  value,
  onChange,
  theme,
  label,
  current,
  style,
}: {
  options: readonly (readonly [id: T, label: string])[];
  value: T;
  onChange: (id: T) => void;
  theme: Palette;
  /** Names the choice for screen readers and as the title of the list. */
  label: string;
  /** Shorter text for the pill when the list entries are long. */
  current?: string;
  style?: ViewStyle;
}) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const { height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const shown = current ?? options.find(([id]) => id === value)?.[1] ?? label;
  const q = query.trim().toLowerCase();
  const close = () => {
    setOpen(false);
    setQuery("");
  };
  return (
    <>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${label}: ${shown}`}
        accessibilityHint="Opens a list"
        accessibilityState={{ expanded: open }}
        onPress={() => setOpen(true)}
        style={({ pressed }) => [
          {
            flexDirection: "row",
            alignItems: "center",
            justifyContent: "space-between",
            gap: 6,
            minHeight: 44,
            paddingLeft: 14,
            paddingRight: 10,
            borderRadius: 14,
            borderCurve: "continuous",
            backgroundColor: pressed ? theme.panel : theme.surface,
          },
          style,
        ]}
      >
        <Text numberOfLines={1} style={{ color: theme.text, fontSize: 15, fontWeight: "600", flexShrink: 1 }}>
          {shown}
        </Text>
        <AppIcon name="down" color={theme.muted} size={18} />
      </Pressable>
      <Modal
        visible={open}
        transparent
        animationType="fade"
        onRequestClose={close}
        supportedOrientations={["portrait", "landscape"]}
      >
        <KeyboardAvoidingView
          behavior="padding"
          style={{ flex: 1, justifyContent: "flex-end", alignItems: "center" }}
        >
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Close list"
            onPress={close}
            style={[StyleSheet.absoluteFill, { backgroundColor: "rgba(0,0,0,.4)" }]}
          />
          <View
            accessibilityViewIsModal
            style={{
              width: "100%",
              maxWidth: 520,
              maxHeight: Math.min(560, height * 0.75),
              paddingBottom: Math.max(12, insets.bottom),
              borderTopLeftRadius: 28,
              borderTopRightRadius: 28,
              borderCurve: "continuous",
              overflow: "hidden",
              backgroundColor: theme.surface,
            }}
          >
            <Text
              accessibilityRole="header"
              style={{ color: theme.text, fontSize: 20, fontWeight: "700", padding: 20, paddingBottom: 10 }}
            >
              {label}
            </Text>
            {options.length > 12 ? (
              <TextInput
                accessibilityLabel={`Search ${label.toLowerCase()}`}
                placeholder="Search"
                placeholderTextColor={theme.muted}
                autoCorrect={false}
                autoCapitalize="none"
                value={query}
                onChangeText={setQuery}
                style={{
                  marginHorizontal: 16,
                  marginBottom: 8,
                  minHeight: 44,
                  paddingHorizontal: 14,
                  borderRadius: 14,
                  fontSize: 16,
                  color: theme.text,
                  backgroundColor: theme.panel,
                }}
              />
            ) : null}
            <ScrollView keyboardShouldPersistTaps="handled">
              {options
                .filter(([, title]) => !q || title.toLowerCase().includes(q))
                .map(([id, title]) => (
                  <Pressable
                    key={id}
                    accessibilityRole="menuitem"
                    accessibilityState={{ selected: id === value }}
                    accessibilityLabel={title}
                    onPress={() => {
                      close();
                      if (id !== value) onChange(id);
                    }}
                    style={({ pressed }) => ({
                      flexDirection: "row",
                      alignItems: "center",
                      gap: 12,
                      minHeight: 50,
                      paddingHorizontal: 20,
                      backgroundColor: pressed ? theme.panel : "transparent",
                    })}
                  >
                    <Text
                      style={{
                        flex: 1,
                        color: theme.text,
                        fontSize: 17,
                        fontWeight: id === value ? "700" : "400",
                      }}
                    >
                      {title}
                    </Text>
                    {id === value ? <AppIcon name="tick" color={theme.accent} size={20} /> : null}
                  </Pressable>
                ))}
            </ScrollView>
          </View>
        </KeyboardAvoidingView>
      </Modal>
    </>
  );
}
/** A panel that folds open, for details most people only look up now and then. */
export function Fold({
  title,
  summary,
  theme,
  children,
  initiallyOpen = false,
}: {
  title: string;
  /** The one thing worth knowing while it is closed. */
  summary?: string;
  theme: Palette;
  children: React.ReactNode;
  initiallyOpen?: boolean;
}) {
  const [open, setOpen] = useState(initiallyOpen);
  return (
    <View
      style={{
        backgroundColor: theme.surface,
        borderRadius: 20,
        borderCurve: "continuous",
        overflow: "hidden",
      }}
    >
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        accessibilityLabel={summary ? `${title}, ${summary}` : title}
        onPress={() => setOpen((value) => !value)}
        style={({ pressed }) => ({
          flexDirection: "row",
          alignItems: "center",
          gap: 10,
          minHeight: 56,
          paddingHorizontal: 16,
          backgroundColor: pressed ? theme.panel : "transparent",
        })}
      >
        <Text style={{ color: theme.text, fontSize: 17, fontWeight: "600" }}>{title}</Text>
        <Text numberOfLines={1} style={{ flex: 1, color: theme.muted, fontSize: 15, textAlign: "right" }}>
          {open ? "" : summary}
        </Text>
        <View style={{ transform: [{ rotate: open ? "180deg" : "0deg" }] }}>
          <AppIcon name="down" color={theme.muted} size={20} />
        </View>
      </Pressable>
      {open ? <View style={{ paddingHorizontal: 16, paddingBottom: 16, gap: 12 }}>{children}</View> : null}
    </View>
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
    minHeight: 52,
    paddingVertical: 14,
    paddingHorizontal: 18,
    borderRadius: 16,
    borderCurve: "continuous",
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
  },
  buttonText: { fontSize: 17, fontWeight: "600", flexShrink: 1, textAlign: "center" },
  section: { marginTop: 18, gap: 12 },
  heading: { fontSize: 20, fontWeight: "700", letterSpacing: -0.2 },
  card: { padding: 16, borderRadius: 20, borderCurve: "continuous", gap: 12 },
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
