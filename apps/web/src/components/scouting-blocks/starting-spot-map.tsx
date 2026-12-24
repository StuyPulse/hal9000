import { FlipHorizontal2 } from "lucide-react";
import type { CSSProperties } from "react";
import type { StartingSpot } from "@wildcard/shared/src/seasons";

export type FieldArt = { file: string; width: number; height: number };

/** Chip that flips the field map to the far side's view. */
export function MirrorToggle({
  mirrored,
  onChange,
  disabled,
}: {
  mirrored: boolean;
  onChange: (update: (mirrored: boolean) => boolean) => void;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      className="sc-chip-button"
      disabled={disabled}
      aria-pressed={mirrored}
      onClick={() => onChange((current) => !current)}
    >
      <FlipHorizontal2 size={15} aria-hidden="true" />
      {mirrored ? "Alliance view" : "Mirror"}
    </button>
  );
}

/**
 * Field art with one tappable button per starting spot, plus the same spots
 * as a numbered list. Tapping the chosen spot again clears it. Blue alliance
 * rotates only the art; `mirrored` moves each spot to its mirror position.
 * `fieldArt.file` is served from /public.
 */
export function StartingSpotMap({
  spots,
  fieldArt,
  alliance,
  mirrored,
  value,
  onChange,
  disabled,
}: {
  spots: readonly StartingSpot[];
  fieldArt: FieldArt;
  alliance: "red" | "blue" | "manual";
  mirrored: boolean;
  value: string | undefined;
  onChange: (update: (current: string | undefined) => string | undefined) => void;
  disabled: boolean;
}) {
  const rotated = alliance === "blue";
  const toggle = (id: string) => onChange((current) => (current === id ? undefined : id));
  const position = (spot: StartingSpot) =>
    mirrored ? { x: `${spot.mx}%`, y: `${spot.my}%` } : { x: `${spot.x}%`, y: `${spot.y}%` };
  return (
    <>
      <fieldset disabled={disabled}>
        <legend className="sr-only">Autonomous starting position</legend>
        <div
          className={`field-map sc-field-map ${rotated ? "rotated" : ""} ${mirrored ? "mirrored" : ""}`}
          style={{ aspectRatio: `${fieldArt.width} / ${fieldArt.height}` }}
        >
          <div
            className="field-map-art"
            aria-hidden="true"
            style={{ backgroundImage: `url('/${fieldArt.file}')` }}
          />
          {spots.map((item) => (
            <button
              type="button"
              key={item.id}
              aria-label={`Start at ${item.label}`}
              aria-pressed={value === item.id}
              style={{ "--spot-x": position(item).x, "--spot-y": position(item).y } as CSSProperties}
              className={value === item.id ? `spot ${alliance}` : "spot"}
              onClick={() => toggle(item.id)}
            >
              <span>{item.label}</span>
            </button>
          ))}
        </div>
      </fieldset>
      <div className="sc-spot-list" role="group" aria-label="Starting position by name">
        {spots.map((item, index) => (
          <button
            type="button"
            key={item.id}
            disabled={disabled}
            aria-pressed={value === item.id}
            className={value === item.id ? `on ${alliance}` : ""}
            onClick={() => toggle(item.id)}
          >
            <b>{index + 1}</b>
            {item.label}
          </button>
        ))}
      </div>
    </>
  );
}
