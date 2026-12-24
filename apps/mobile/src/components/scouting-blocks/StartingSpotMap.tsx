import React from "react";
import { Image, View, type ImageSourcePropType } from "react-native";
import type { StartingSpot } from "@wildcard/shared/src/seasons";
import { Text } from "../AppText";
import { Choice } from "../ui";
import type { Palette } from "../../core/types";

/**
 * Bundled field art by season fieldArt.file. React Native needs a static
 * require per image, so a new season adds its file here and in assets/.
 */
export const FIELD_ART: Record<string, ImageSourcePropType> = {
  "2026-field-map.png": require("../../../assets/2026-field-map.png"),
};

export type FieldArt = { file: string; width: number; height: number };

/** Field box that keeps the art's proportions and leaves room for controls on short windows. */
export function fieldBox(
  availableWidth: number,
  windowHeight: number,
  art: { width: number; height: number },
) {
  const aspect = art.width / art.height;
  const maxHeight = windowHeight < 500 ? Math.max(140, windowHeight * 0.48) : 360;
  const width = Math.max(1, Math.min(availableWidth, maxHeight * aspect));
  return { width, height: width / aspect };
}

/** Choice that flips the field map to the far side's view. */
export function MirrorToggle({
  mirror,
  onChange,
  theme,
}: {
  mirror: boolean;
  onChange: (mirror: boolean) => void;
  theme: Palette;
}) {
  return <Choice label="Mirror field" selected={mirror} theme={theme} onPress={() => onChange(!mirror)} />;
}

/**
 * Field art with numbered starting spots, plus the spots as a list of
 * choices. Tapping the chosen spot again clears it. Blue alliance rotates the
 * art; `mirror` flips it and moves each spot to its mirror position.
 */
export function StartingSpotMap({
  spots,
  fieldArt,
  alliance,
  mirror,
  value,
  onChange,
  fill,
  theme,
  availableWidth,
  windowHeight,
}: {
  spots: readonly StartingSpot[];
  fieldArt: FieldArt;
  alliance: "red" | "blue";
  mirror: boolean;
  value: string | null | undefined;
  onChange: (spot: string | null) => void;
  fill: string;
  theme: Palette;
  availableWidth: number;
  windowHeight: number;
}) {
  // Wide windows (tablets, landscape) put the choices beside the field, so both and the scoring below stay in view.
  const beside = availableWidth >= 700,
    listWidth = windowHeight < 500 ? 300 : 260;
  const field = fieldBox(beside ? availableWidth - listWidth - 12 : availableWidth, windowHeight, fieldArt);
  return (
    <View
      style={
        beside
          ? { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 12 }
          : { gap: 12 }
      }
    >
      <View
        style={{
          ...field,
          maxWidth: "100%",
          alignSelf: "center",
          backgroundColor: "#fff",
          borderRadius: 14,
          overflow: "hidden",
        }}
      >
        <Image
          source={FIELD_ART[fieldArt.file]}
          accessibilityLabel={alliance + " alliance field"}
          style={{
            position: "absolute",
            width: "100%",
            height: "100%",
            resizeMode: "stretch",
            transform: [{ rotate: alliance === "blue" ? "180deg" : "0deg" }, { scaleX: mirror ? -1 : 1 }],
          }}
        />
        {spots.map((spot, index) => {
          const on = value === spot.id;
          return (
            <View
              key={spot.id}
              pointerEvents="none"
              style={{
                position: "absolute",
                left: ((mirror ? spot.mx : spot.x) + "%") as `${number}%`,
                top: ((mirror ? spot.my : spot.y) + "%") as `${number}%`,
                width: 24,
                height: 24,
                transform: [{ translateX: -12 }, { translateY: -12 }],
                borderRadius: 12,
                backgroundColor: on ? fill : "#fff",
                borderWidth: 2,
                borderColor: on ? "#fff" : fill,
                justifyContent: "center",
              }}
            >
              <Text
                maxFontSizeMultiplier={1}
                style={{
                  color: on ? "#fff" : "#14171c",
                  fontSize: 12,
                  textAlign: "center",
                  fontWeight: "800",
                }}
              >
                {index + 1}
              </Text>
            </View>
          );
        })}
      </View>
      <View
        style={{
          flexDirection: "row",
          flexWrap: "wrap",
          gap: 8,
          ...(beside ? { flex: 1, minWidth: listWidth } : null),
        }}
      >
        {spots.map((spot, index) => (
          <View key={spot.id} style={{ width: beside && windowHeight >= 500 ? "100%" : "48%", flexGrow: 1 }}>
            <Choice
              label={`${index + 1}  ${spot.label}`}
              selected={value === spot.id}
              theme={theme}
              onPress={() => onChange(value === spot.id ? null : spot.id)}
            />
          </View>
        ))}
      </View>
    </View>
  );
}
