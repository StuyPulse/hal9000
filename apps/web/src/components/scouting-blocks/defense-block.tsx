import { teamNumberLabel } from "@/lib/tba-team-identity";

export type DefenseTeam = {
  id: string;
  number: number;
  displayNumber?: string;
  alliance: "red" | "blue" | "manual";
};

/**
 * "Played defense" switch that reveals a 1-10 strength slider and up to
 * `maxTeams` defended teams. `teamScope` only changes the hint copy:
 * "opponents" for a scheduled match, "event" when any event team is offered.
 */
export function DefenseBlock({
  played,
  onPlayedChange,
  level,
  onLevelChange,
  teams,
  defended,
  onDefendedChange,
  teamScope = "opponents",
  maxTeams = 3,
  id = "sc-defense",
}: {
  played: boolean;
  onPlayedChange: (played: boolean) => void;
  level: number;
  onLevelChange: (level: number) => void;
  teams: readonly DefenseTeam[];
  defended: readonly string[];
  onDefendedChange: (update: (current: string[]) => string[]) => void;
  teamScope?: "opponents" | "event";
  maxTeams?: number;
  id?: string;
}) {
  const event = teamScope === "event";
  return (
    <div className="sc-section" id={id}>
      <h2 className="sc-section-title">Defense</h2>
      <label className="sc-switch">
        <input type="checkbox" checked={played} onChange={(event) => onPlayedChange(event.target.checked)} />
        <span>Played defense</span>
      </label>
      {played && (
        <div className="sc-reveal">
          <div className="field sc-range">
            <label htmlFor="defense-level">
              Defense level <b>{level}</b>
              <span> / 10</span>
            </label>
            <input
              id="defense-level"
              type="range"
              min="1"
              max="10"
              value={level}
              onChange={(event) => onLevelChange(Number(event.target.value))}
            />
          </div>
          <p className="field-hint">{event ? "Who did they defend? Up to three." : "Who did they defend?"}</p>
          <div
            className="sc-team-picks"
            aria-label={event ? "Event teams defended against" : "Opposing teams defended against"}
          >
            {teams.map((team) => (
              <button
                type="button"
                aria-pressed={defended.includes(team.id)}
                key={team.id}
                className={defended.includes(team.id) ? `on ${team.alliance}` : ""}
                onClick={() =>
                  onDefendedChange((current) =>
                    current.includes(team.id)
                      ? current.filter((value) => value !== team.id)
                      : current.length < maxTeams
                        ? [...current, team.id]
                        : current,
                  )
                }
              >
                {teamNumberLabel(team)}
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
