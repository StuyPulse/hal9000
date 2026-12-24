// Pit and pre-scout forms. The field list itself is the season's shared definition
// (packages/shared/src/seasons/<season>/manual-forms.ts), the same one the website renders.
// Every value is stored as a string.
import {
  clampNumber,
  dimensionsLabel as sharedDimensionsLabel,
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
} from "@wildcard/shared/src/seasons/manual-form-types";
import { CURRENT_SEASON, EXTRA_ANSWERS_KEY } from "@wildcard/shared/src/seasons";
import type { Payload } from "../core/types";

export type ManualKind = ManualFormKind;
export const MANUAL_TITLES: Record<ManualKind, string> = { pit: "Pit scouting", pre_scout: "Pre-scouting" };

export type NumericSpec = {
  id: string;
  label: string;
  unit: string;
  min: number;
  max: number;
  step: number;
  hint?: string;
};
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
export const clamp = clampNumber;
/** Snap to the spec's step, then clamp. */
export const snap = (spec: NumericSpec, value: number) => snapNumber(spec, value);
export { perimeterOf };
export const parseMulti = (value: string | undefined, field: ManualMultiChoiceField) =>
  parseMultiChoice(value, field.options);
export const toggleMulti = (value: string | undefined, option: string, field: ManualMultiChoiceField) =>
  toggleMultiChoice(value, option, field.options);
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
  field: ManualDimensionsField,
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
  form: ManualFormDefinition = CURRENT_SEASON.manualForms[kind],
): ValidationResult {
  const checked = validateManualValues(form, fields);
  return { errors: [...(teamId ? [] : ["Choose a team."]), ...checked.errors], warnings: checked.warnings };
}

/** Label/value rows for the review step, in form order, never dropping a field. */
export function reviewRows(
  kind: ManualKind,
  fields: Record<string, string>,
  form: ManualFormDefinition = CURRENT_SEASON.manualForms[kind],
): { id: string; label: string; value: string }[] {
  return manualReviewRows(form, fields);
}

/** Keys present in a saved payload that this build's form does not render. They are preserved untouched. */
export function unknownKeys(
  kind: ManualKind,
  payload: Payload,
  form: ManualFormDefinition = CURRENT_SEASON.manualForms[kind],
) {
  const known = manualFormKeys(form);
  return Object.keys(payload).filter((key) => key !== EXTRA_ANSWERS_KEY && !known.has(key));
}
