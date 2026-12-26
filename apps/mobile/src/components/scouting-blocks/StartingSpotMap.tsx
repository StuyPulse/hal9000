import React from "react";
import { Image, Pressable, View, type ImageSourcePropType } from "react-native";
import type { StartingSpot } from "@wildcard/shared/src/seasons";
import { Text } from "../AppText";
import { Choice, Dropdown } from "../ui";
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
  tallest = 360,
) {
  const aspect = art.width / art.height;
  const maxHeight = windowHeight < 500 ? Math.max(140, windowHeight * 0.48) : tallest;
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

/** Marker size on the field art: as large as the spacing between neighbouring spots allows on a phone. */
const MARKER = 32;

/**
 * Field art with numbered starting spots to tap. Phones also get the spots as
 * a dropdown; wide windows list them beside the field. Tapping the chosen spot again clears it. Blue alliance rotates the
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
    listWidth = 300;
  const field = fieldBox(
    beside ? availableWidth - listWidth - 12 : availableWidth,
    windowHeight,
    fieldArt,
    // Beside the list the map only needs its height, which keeps the scoring pads on screen.
    beside ? 260 : undefined,
  );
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
            <Pressable
              key={spot.id}
              accessibilityRole="button"
              accessibilityLabel={spot.label}
              accessibilityState={{ selected: on }}
              onPress={() => onChange(on ? null : spot.id)}
              hitSlop={{ left: 12, right: 12, top: 2, bottom: 2 }}
              style={{
                position: "absolute",
                left: `${mirror ? spot.mx : spot.x}%`,
                top: `${mirror ? spot.my : spot.y}%`,
                width: MARKER,
                height: MARKER,
                transform: [
                  { translateX: -MARKER / 2 },
                  { translateY: -MARKER / 2 },
                  { scale: on ? 1.12 : 1 },
                ],
                borderRadius: MARKER / 2,
                backgroundColor: on ? fill : "#fff",
                borderWidth: 2.5,
                borderColor: on ? "#fff" : fill,
                justifyContent: "center",
              }}
            >
              <Text
                maxFontSizeMultiplier={1}
                style={{
                  color: on ? "#fff" : "#14171c",
                  fontSize: 15,
                  textAlign: "center",
                  fontWeight: "800",
                }}
              >
                {index + 1}
              </Text>
            </Pressable>
          );
        })}
      </View>
      {beside ? (
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8, flex: 1, minWidth: listWidth }}>
          {spots.map((spot, index) => (
            <View key={spot.id} style={{ width: "48%", flexGrow: 1 }}>
              <Choice
                label={`${index + 1}  ${spot.label}`}
                selected={value === spot.id}
                theme={theme}
                onPress={() => onChange(value === spot.id ? null : spot.id)}
              />
            </View>
          ))}
        </View>
      ) : (
        <Dropdown
          theme={theme}
          label="Starting spot"
          options={[
            ["", "Tap the map or pick a spot"],
            ...spots.map((spot, index) => [spot.id, `${index + 1}  ${spot.label}`] as const),
          ]}
          value={value ?? ""}
          onChange={(spot) => onChange(spot || null)}
        />
      )}
    </View>
  );
}
