import type { Palette } from "../../core/types";
import type { statHeat } from "../stats";

/** Background for a shaded number, or undefined to leave it plain. */
export const heatWash = (theme: Palette, heat: ReturnType<typeof statHeat>) => {
  if (!heat) return undefined;
  if (heat.tone === "strong")
    return `rgba(${theme.dark ? "160,139,255" : "107,78,255"},${(heat.strength * 0.26 + 0.05).toFixed(3)})`;
  return `rgba(${theme.dark ? "240,180,90" : "200,120,0"},${(heat.strength * 0.17 + 0.05).toFixed(3)})`;
};

/** Colours for compared teams, the same as on the website. Never red or blue: those mean alliances. */
/** Text on a filled team color: white only reads on the purple. */
export const onTeamColor = (slot: number) => (slot === 0 ? "#fff" : "#101114");

export const TEAM_COLORS = ["#7c5cff", "#14b8a6", "#f59e0b", "#ec4899"];
