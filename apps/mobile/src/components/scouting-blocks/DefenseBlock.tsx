import React from "react";
import { View } from "react-native";
import { Choice, Label } from "../ui";
import type { Palette } from "../../core/types";

/**
 * "Played defense" choice that reveals a 1-10 strength row and up to
 * `maxTeams` defended teams. Starts with its own section heading.
 */
export function DefenseBlock({
  played,
  onPlayedChange,
  level,
  onLevelChange,
  teams,
  defended,
  onDefendedChange,
  theme,
  maxTeams = 3,
  heading,
}: {
  played: boolean;
  onPlayedChange: (played: boolean) => void;
  level: unknown;
  onLevelChange: (level: number) => void;
  teams: readonly { id: string; label: string }[];
  defended: readonly string[];
  onDefendedChange: (next: string[]) => void;
  theme: Palette;
  maxTeams?: number;
  heading: React.ReactNode;
}) {
  return (
    <>
      {heading}
      <Choice
        label="Played defense"
        theme={theme}
        selected={played}
        onPress={() => onPlayedChange(!played)}
      />
      {played && (
        <>
          <Label theme={theme} muted>
            How strong, 1 to 10
          </Label>
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
            {Array.from({ length: 10 }, (_, i) => (
              <View key={i} style={{ width: "18%", flexGrow: 1 }}>
                <Choice
                  label={String(i + 1)}
                  selected={level === i + 1}
                  onPress={() => onLevelChange(i + 1)}
                  theme={theme}
                />
              </View>
            ))}
          </View>
          <Label theme={theme} muted>
            Who they defended, up to 3
          </Label>
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
            {teams.map((t) => (
              <Choice
                key={t.id}
                label={t.label}
                selected={defended.includes(t.id)}
                theme={theme}
                onPress={() => {
                  if (!defended.includes(t.id) && defended.length >= maxTeams) return;
                  onDefendedChange(
                    defended.includes(t.id) ? defended.filter((v) => v !== t.id) : [...defended, t.id],
                  );
                }}
              />
            ))}
          </View>
        </>
      )}
    </>
  );
}
