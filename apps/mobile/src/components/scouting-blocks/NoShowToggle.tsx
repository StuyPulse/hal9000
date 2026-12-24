import React from "react";
import { Choice } from "../ui";
import type { Palette } from "../../core/types";

/** Choice that marks the robot as a no show. */
export function NoShowToggle({
  value,
  onChange,
  theme,
}: {
  value: boolean;
  onChange: (value: boolean) => void;
  theme: Palette;
}) {
  return <Choice label="No show" selected={value} theme={theme} onPress={() => onChange(!value)} />;
}
