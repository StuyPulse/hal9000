import type { ReactNode } from "react";

/** Colour of a counter tile: the scout's alliance, or neutral graphite. */
export type TallyTone = "red" | "blue" | "graphite";

function WholeNumberInput({
  label,
  value,
  setValue,
}: {
  label: string;
  value: number;
  setValue: (value: number) => void;
}) {
  return (
    <input
      aria-label={label}
      type="text"
      inputMode="numeric"
      pattern="[0-9]*"
      value={value}
      onChange={(event) => {
        const next = event.currentTarget.value;
        if (next === "" || /^\d+$/.test(next)) setValue(next === "" ? 0 : Number(next));
      }}
    />
  );
}

/** One counter. The tile adds one; the steps underneath correct in bigger jumps or take an exact number. */
export function TallyCounter({
  label,
  tone,
  value,
  add,
  set,
  wide = false,
}: {
  label: string;
  tone: TallyTone;
  value: number;
  add: (delta: number) => void;
  set: (value: number) => void;
  wide?: boolean;
}) {
  const name = label.toLowerCase().replace(/ \(.*\)$/, "");
  const step = (delta: number) => (
    <button
      type="button"
      className="tally-step"
      aria-label={`${delta > 0 ? "Add" : "Subtract"} ${Math.abs(delta)} ${name}`}
      disabled={delta < 0 && value === 0}
      onClick={() => add(delta)}
    >
      {delta > 0 ? "+" : "−"}
      {Math.abs(delta)}
    </button>
  );
  return (
    <div className={`tally tone-${tone}${wide ? " wide" : ""}`}>
      <button
        type="button"
        className="tally-tile"
        aria-label={`${label}, ${value}. Add 1`}
        onClick={() => add(1)}
      >
        <span className="tally-label">{label}</span>
        <span className="tally-plus" aria-hidden="true">
          +
        </span>
        <span className="tally-value" key={value}>
          {value}
        </span>
      </button>
      <div className="tally-steps">
        {step(-1)}
        {step(5)}
        {step(10)}
        {step(-10)}
        <WholeNumberInput label={`${label} count`} value={value} setValue={set} />
      </div>
    </div>
  );
}

export type Counts = Record<string, number>;

/**
 * A titled match period (auto, teleop, ...) with one counter per entry in
 * `counters`. Values never go below zero. `children` render after the
 * counters in the same grid, e.g. a whole-match counter.
 */
export function PeriodTallies({
  id,
  title,
  tone,
  counters,
  values,
  onChange,
  children,
}: {
  id: string;
  title: string;
  tone: TallyTone;
  counters: readonly { key: string; label: string }[];
  values: Counts;
  /** Receives an updater so quick taps never lose a count. */
  onChange: (update: (values: Counts) => Counts) => void;
  children?: ReactNode;
}) {
  return (
    <div className="sc-section bare" id={id}>
      <h2 className="sc-section-title">{title}</h2>
      <div className="tally-group">
        {counters.map(({ key, label }) => (
          <TallyCounter
            key={key}
            label={label}
            tone={tone}
            value={values[key] ?? 0}
            add={(delta) =>
              onChange((current) => ({ ...current, [key]: Math.max(0, (current[key] ?? 0) + delta) }))
            }
            set={(value) => onChange((current) => ({ ...current, [key]: Math.max(0, value) }))}
          />
        ))}
        {children}
      </div>
    </div>
  );
}

/** Whole-match foul count, shown as a wide neutral counter. */
export function FoulsCounter({
  value,
  onChange,
  label = "Fouls (whole match)",
}: {
  value: number;
  onChange: (update: (value: number) => number) => void;
  label?: string;
}) {
  return (
    <TallyCounter
      label={label}
      tone="graphite"
      wide
      value={value}
      add={(delta) => onChange((current) => Math.max(0, current + delta))}
      set={(next) => onChange(() => Math.max(0, next))}
    />
  );
}
