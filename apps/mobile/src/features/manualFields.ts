// Pit and pre-scout forms. The field list itself is the season's shared definition
// (packages/shared/src/seasons/<season>/manual-forms.ts), the same one the website renders.
// Every value is stored as a string.
import {
  clampNumber,
  dimensionsLabel as sharedDimensionsLabel,
  findManualField,
  manualFormKeys,
  manualReviewRows,
  parseMultiChoice,
  perimeterOf,
  snapNumber,
  toggleMultiChoice,
  validateManualValues,
  type ManualDimensionsField,
  type ManualFormDefinition,
  type ManualFormKind,
  type ManualMultiChoiceField,
  type ManualNumberField,
  type ManualTextField,
} from "@wildcard/shared/src/seasons/manual-form-types";
import { REBUILT_2026_MANUAL_FORMS } from "@wildcard/shared/src/seasons/rebuilt-2026/manual-forms";
import type { Payload } from "../core/types";

export type ManualKind = ManualFormKind;
export const DEFAULT_MANUAL_FORMS = REBUILT_2026_MANUAL_FORMS;
export const MANUAL_FORM_VERSION = DEFAULT_MANUAL_FORMS.pit.formVersion;
export const MANUAL_TITLES: Record<ManualKind, string> = { pit: "Pit scouting", pre_scout: "Pre-scouting" };

export type TextField = { id: string; label: string; placeholder: string; helper?: string };
const asTextField = (field: ManualTextField): TextField => ({
  id: field.id,
  label: field.label,
  placeholder: field.placeholder ?? "",
  ...(field.help ? { helper: field.help } : {}),
});
const textFieldsOf = (form: ManualFormDefinition) =>
  form.fields
    .filter((field): field is ManualTextField => field.kind === "multiline" || field.kind === "text")
    .map(asTextField);

/** Text fields of the default forms, for screens that label saved payload keys. */
export const PRE_SCOUT_TEXT_FIELDS: TextField[] = textFieldsOf(DEFAULT_MANUAL_FORMS.pre_scout);
export const PIT_TEXT_FIELDS = Object.fromEntries(
  textFieldsOf(DEFAULT_MANUAL_FORMS.pit).map((field) => [field.id, field]),
) as Record<
  "contact_info" | "teleop_active_hub" | "teleop_inactive_hub" | "offseason" | "scoring_area" | "comments",
  TextField
>;

export type NumericSpec = {
  id: string;
  label: string;
  unit: string;
  min: number;
  max: number;
  step: number;
  hint?: string;
};
const numberSpec = (field: ManualNumberField): NumericSpec => ({
  id: field.id,
  label: field.label,
  unit: field.unit ?? "",
  min: field.min,
  max: field.max,
  step: field.step,
  ...(field.help ? { hint: field.help } : {}),
});
const pitNumber = (id: string) =>
  numberSpec(
    DEFAULT_MANUAL_FORMS.pit.fields.find(
      (field): field is ManualNumberField => field.kind === "number" && field.id === id,
    )!,
  );
const PIT_DIMENSIONS = findManualField(DEFAULT_MANUAL_FORMS.pit, "dimensions")!;
const PIT_TRAVERSAL = findManualField(DEFAULT_MANUAL_FORMS.pit, "multi-choice")!;
export const lengthSpec = (field: ManualDimensionsField): NumericSpec => ({
  id: field.lengthId,
  label: field.lengthLabel,
  unit: field.unit,
  min: field.min,
  max: field.max,
  step: field.step,
});
export const widthSpec = (field: ManualDimensionsField): NumericSpec => ({
  id: field.widthId,
  label: field.widthLabel,
  unit: field.unit,
  min: field.min,
  max: field.max,
  step: field.step,
});
export const DRIVETRAIN_LENGTH: NumericSpec = lengthSpec(PIT_DIMENSIONS);
export const DRIVETRAIN_WIDTH: NumericSpec = widthSpec(PIT_DIMENSIONS);
export const ROBOT_WEIGHT: NumericSpec = pitNumber("robot_weight");
export const HOPPER_CAPACITY: NumericSpec = pitNumber("hopper_capacity");
export const PERIMETER_LIMIT = PIT_DIMENSIONS.perimeterLimit ?? Infinity;

export const clamp = clampNumber;
/** Snap to the spec's step, then clamp. 0.5 in for dimensions, 10 fuel for the hopper. */
export const snap = (spec: NumericSpec, value: number) => snapNumber(spec, value);
export { perimeterOf };
/** The derived `dimensions` string is rewritten whenever length or width changes. */
export const dimensionsLabel = (length: number, width: number) =>
  sharedDimensionsLabel(length, width, PIT_DIMENSIONS.unit);

export const parseMulti = (value: string | undefined, field: ManualMultiChoiceField) =>
  parseMultiChoice(value, field.options);
export const toggleMulti = (value: string | undefined, option: string, field: ManualMultiChoiceField) =>
  toggleMultiChoice(value, option, field.options);
export const parseTraversal = (value: string | undefined) => parseMulti(value, PIT_TRAVERSAL);
export const toggleTraversal = (value: string | undefined, option: string) =>
  toggleMulti(value, option, PIT_TRAVERSAL);

/** Only string values are editable; anything else in a loaded payload is preserved on save. */
export function splitPayload(payload: Payload): { fields: Record<string, string>; extras: Payload } {
  const fields: Record<string, string> = {};
  const extras: Payload = {};
  for (const [key, value] of Object.entries(payload)) {
    if (typeof value === "string") fields[key] = value;
    else extras[key] = value;
  }
  return { fields, extras };
}
export const joinPayload = (fields: Record<string, string>, extras: Payload): Payload => ({
  ...extras,
  ...fields,
});
export function mergeManualPayload(saved: Payload, fields: Record<string, string>, extras: Payload): Payload {
  return { ...saved, ...extras, ...fields };
}

export function setDimensions(
  fields: Record<string, string>,
  length: number,
  width: number,
  field: ManualDimensionsField = PIT_DIMENSIONS,
): Record<string, string> {
  const safeLength = snapNumber(field, length);
  const safeWidth = snapNumber(field, width);
  return {
    ...fields,
    [field.lengthId]: String(safeLength),
    [field.widthId]: String(safeWidth),
    [field.id]: sharedDimensionsLabel(safeLength, safeWidth, field.unit),
  };
}

export type ValidationResult = { errors: string[]; warnings: string[] };
export function validateManual(
  kind: ManualKind,
  teamId: string | null,
  fields: Record<string, string>,
  form: ManualFormDefinition = DEFAULT_MANUAL_FORMS[kind],
): ValidationResult {
  const checked = validateManualValues(form, fields);
  return { errors: [...(teamId ? [] : ["Choose a team."]), ...checked.errors], warnings: checked.warnings };
}

/** Label/value rows for the review step, in form order, never dropping a field. */
export function reviewRows(
  kind: ManualKind,
  fields: Record<string, string>,
  form: ManualFormDefinition = DEFAULT_MANUAL_FORMS[kind],
): { id: string; label: string; value: string }[] {
  return manualReviewRows(form, fields);
}

/** Keys present in a saved payload that this build's form does not render. They are preserved untouched. */
export function unknownKeys(
  kind: ManualKind,
  payload: Payload,
  form: ManualFormDefinition = DEFAULT_MANUAL_FORMS[kind],
) {
  const known = manualFormKeys(form);
  return Object.keys(payload).filter((key) => !known.has(key));
}
