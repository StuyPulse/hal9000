/**
 * Platform-neutral description of the hand-filled (non-match) scouting forms:
 * pit scouting and pre-scouting. A season exports one ManualFormDefinition per
 * kind; the website and the app both loop over `fields` and render by `kind`.
 *
 * Every value is stored in the report payload as a string under the field's `id`
 * (plus the extra keys a `dimensions` or `drawing` field owns). Never rename an id:
 * saved reports and the dashboards read these keys.
 */
export type ManualFormKind = "pit" | "pre_scout";

export type ManualSection = { id: string; title: string };

type ManualFieldBase = {
  /** Payload key. */
  id: string;
  label: string;
  /** Label on review/detail screens when it differs from `label`. */
  reviewLabel?: string;
  /** Section id. The website renders fields in list order; the app groups them by section. */
  section: string;
  placeholder?: string;
  /** Short help shown next to the input. */
  help?: string;
  required?: boolean;
};

/** Free text; `multiline` is a textarea. */
export type ManualTextField = ManualFieldBase & { kind: "text" | "multiline"; maxLength?: number };

/**
 * A whole/decimal number stored as a string. `slider` shows a range plus a number box
 * and is snapped to `step` and clamped on blur; `digits` is a plain digits-only box
 * that must be a whole number with at most String(max).length digits.
 */
export type ManualNumberField = ManualFieldBase & {
  kind: "number";
  input: "slider" | "digits";
  unit?: string;
  min: number;
  max: number;
  step: number;
};

export type ManualChoiceOption = {
  value: string;
  /** Full label (dropdowns, review). */
  label: string;
  /** Compact label for tap chips; defaults to `label`. */
  shortLabel?: string;
  /** One-line explanation shown under/next to the option. */
  hint?: string;
};

/** Pick one. */
export type ManualChoiceField = ManualFieldBase & {
  kind: "choice";
  options: readonly ManualChoiceOption[];
  unit?: string;
};

/** Pick any; stored as option values joined with commas ("bump,trench"). */
export type ManualMultiChoiceField = ManualFieldBase & {
  kind: "multi-choice";
  options: readonly ManualChoiceOption[];
};

/**
 * Robot length × width. Owns three keys: `lengthId`, `widthId` and `id`, which holds
 * a readable label rewritten whenever either side changes.
 */
export type ManualDimensionsField = ManualFieldBase & {
  kind: "dimensions";
  lengthId: string;
  widthId: string;
  lengthLabel: string;
  widthLabel: string;
  unit: string;
  min: number;
  max: number;
  step: number;
  /** Frame perimeter limit; going over is a warning, not an error. */
  perimeterLimit?: number;
};

/** Field-art sketch stored as an SVG string, with an optional notes box under it. */
export type ManualDrawingField = ManualFieldBase & { kind: "drawing"; notes?: ManualTextField };

export type ManualField =
  | ManualTextField
  | ManualNumberField
  | ManualChoiceField
  | ManualMultiChoiceField
  | ManualDimensionsField
  | ManualDrawingField;

export type ManualFormDefinition = {
  kind: ManualFormKind;
  /** form_version stamped on new reports. */
  formVersion: number;
  sections: readonly ManualSection[];
  /** Ordered: this is the website's order and the review order. */
  fields: readonly ManualField[];
};

export type ManualForms = Record<ManualFormKind, ManualFormDefinition>;

// ---------------------------------------------------------------- pure helpers

export const clampNumber = (value: number, minimum: number, maximum: number) =>
  Math.min(maximum, Math.max(minimum, Number.isFinite(value) ? value : minimum));

/** Snap to the spec's step, then clamp. */
export const snapNumber = (spec: { min: number; max: number; step: number }, value: number) =>
  clampNumber(Math.round(value / spec.step) * spec.step, spec.min, spec.max);

export const perimeterOf = (length: number, width: number) => 2 * (length + width);

export function dimensionsLabel(length: number, width: number, unit = "in") {
  return `${length} ${unit} × ${width} ${unit} (${perimeterOf(length, width)} ${unit} perimeter)`;
}

/** Every payload key a field owns. */
export function manualFieldKeys(field: ManualField): string[] {
  if (field.kind === "dimensions") return [field.lengthId, field.widthId, field.id];
  if (field.kind === "drawing") return field.notes ? [field.id, field.notes.id] : [field.id];
  return [field.id];
}

/** Every payload key the form renders; anything else in a saved payload is preserved untouched. */
export function manualFormKeys(form: ManualFormDefinition): Set<string> {
  return new Set(form.fields.flatMap(manualFieldKeys));
}

/** Sections in order with their fields in list order; empty sections are dropped. */
export function manualSections(
  form: ManualFormDefinition,
): { section: ManualSection; fields: ManualField[] }[] {
  return form.sections
    .map((section) => ({ section, fields: form.fields.filter((field) => field.section === section.id) }))
    .filter((group) => group.fields.length > 0);
}

export function findManualField<K extends ManualField["kind"]>(
  form: ManualFormDefinition,
  kind: K,
): Extract<ManualField, { kind: K }> | undefined {
  return form.fields.find((field) => field.kind === kind) as Extract<ManualField, { kind: K }> | undefined;
}

/** Selected values of a multi-choice string, keeping only known options. */
export function parseMultiChoice(value: string | undefined, options: readonly ManualChoiceOption[]) {
  const known = new Set(options.map((option) => option.value));
  return (value ?? "").split(",").filter((item) => known.has(item));
}

export function toggleMultiChoice(
  value: string | undefined,
  option: string,
  options: readonly ManualChoiceOption[],
) {
  const next = new Set(parseMultiChoice(value, options));
  if (next.has(option)) next.delete(option);
  else next.add(option);
  return [...next].join(",");
}

export type ManualReviewRow = { id: string; label: string; value: string };
export const NOT_RECORDED = "Not recorded";

/**
 * Label/value rows for review and detail screens, in form order, never dropping a field.
 * A drawing contributes only its notes row; the sketch itself is shown by the platform.
 */
export function manualReviewRows(
  form: ManualFormDefinition,
  values: Record<string, string>,
): ManualReviewRow[] {
  const rows: ManualReviewRow[] = [];
  const add = (id: string, label: string, value?: string) =>
    rows.push({ id, label, value: value && value.length ? value : NOT_RECORDED });
  for (const field of form.fields) {
    const label = field.reviewLabel ?? field.label;
    const raw = values[field.id];
    switch (field.kind) {
      case "text":
      case "multiline":
      case "dimensions":
        add(field.id, label, raw);
        break;
      case "number":
        add(field.id, label, raw ? (field.unit ? `${raw} ${field.unit}` : raw) : undefined);
        break;
      case "choice":
        add(
          field.id,
          label,
          raw ? (field.options.find((option) => option.value === raw)?.label ?? raw) : undefined,
        );
        break;
      case "multi-choice": {
        const labels = parseMultiChoice(raw, field.options).map(
          (value) => field.options.find((option) => option.value === value)!.label,
        );
        // Older reports may hold free text here; show it rather than hide it.
        add(field.id, label, labels.join(", ") || raw);
        break;
      }
      case "drawing":
        if (field.notes)
          add(field.notes.id, field.notes.reviewLabel ?? field.notes.label, values[field.notes.id]);
        break;
    }
  }
  return rows;
}

export type ManualValidation = { errors: string[]; warnings: string[] };

/** Field checks shared by every platform (team choice is checked by the caller). */
export function validateManualValues(
  form: ManualFormDefinition,
  values: Record<string, string>,
): ManualValidation {
  const errors: string[] = [];
  const warnings: string[] = [];
  for (const field of form.fields) {
    const raw = values[field.id];
    if (field.required && field.kind !== "dimensions" && !raw) errors.push(`${field.label} is required.`);
    if (field.kind === "number" && field.input === "digits" && raw) {
      const digits = String(field.max).length;
      if (!new RegExp(`^[0-9]{1,${digits}}$`).test(raw) || Number(raw) > field.max || Number(raw) < field.min)
        errors.push(`${field.label} must be a whole number up to ${field.max}.`);
    }
    if (field.kind === "dimensions" && field.perimeterLimit != null) {
      const perimeter = perimeterOf(Number(values[field.lengthId] ?? 0), Number(values[field.widthId] ?? 0));
      if (perimeter > field.perimeterLimit)
        warnings.push(
          `Perimeter is ${perimeter} ${field.unit}; the limit is ${field.perimeterLimit} ${field.unit}.`,
        );
    }
  }
  return { errors, warnings };
}
