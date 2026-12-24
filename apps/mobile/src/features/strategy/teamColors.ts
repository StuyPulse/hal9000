export const rgba = (rgb: [number, number, number] | null) =>
  rgb ? `rgba(${rgb[0]},${rgb[1]},${rgb[2]},0.32)` : undefined;

/** Colours for compared teams, the same as on the website. Never red or blue: those mean alliances. */
/** Text on a filled team color: white only reads on the purple. */
export const onTeamColor = (slot: number) => (slot === 0 ? "#fff" : "#101114");

export const TEAM_COLORS = ["#7c5cff", "#14b8a6", "#f59e0b", "#ec4899"];
