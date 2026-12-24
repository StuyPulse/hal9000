/** Chip that marks the robot as a no show. */
export function NoShowToggle({
  value,
  onChange,
  disabled,
}: {
  value: boolean;
  onChange: (value: boolean) => void;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      className={`sc-chip-button${value ? " on" : ""}`}
      disabled={disabled}
      aria-pressed={value}
      onClick={() => onChange(!value)}
    >
      {value ? "Undo no show" : "No show"}
    </button>
  );
}

/** Explains what a no show records; shown only while it is on. */
export function NoShowNote({ show }: { show: boolean }) {
  return show ? (
    <p className="sc-note" role="status">
      No show records all scoring as zero. Comments still save.
    </p>
  ) : null;
}
