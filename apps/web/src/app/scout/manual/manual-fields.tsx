"use client";

import type { CSSProperties } from "react";
import {
  clampNumber,
  dimensionsLabel,
  parseMultiChoice,
  perimeterOf,
  snapNumber,
  toggleMultiChoice,
  type ManualDimensionsField,
  type ManualField,
  type ManualFormDefinition,
  type ManualNumberField,
  type ManualTextField,
} from "@wildcard/shared/src/seasons/manual-form-types";
import { AppSelect } from "@/components/app-select";
import type { Season } from "@wildcard/shared/src/seasons";
import { AutoPathDrawer } from "@/components/auto-path-drawer";

export type ManualPayload = Record<string, string>;
type SetPayload = (next: (current: ManualPayload) => ManualPayload) => void;

/** HTML id for a payload key: "contact_info" → "contact-info". */
const domId = (id: string) => id.replace(/_/g, "-");

/** Every field of a season's pit or pre-scout form, in list order, rendered by kind. */
export function ManualFields({
  form,
  fieldArt,
  payload,
  setPayload,
}: {
  form: ManualFormDefinition;
  fieldArt: Season["fieldArt"];
  payload: ManualPayload;
  setPayload: SetPayload;
}) {
  const set = (id: string, value: string) => setPayload((current) => ({ ...current, [id]: value }));
  return (
    <>
      {form.fields.map((field) => (
        <ManualFieldInput
          key={field.id}
          fieldArt={fieldArt}
          field={field}
          payload={payload}
          set={set}
          setPayload={setPayload}
        />
      ))}
    </>
  );
}

function ManualFieldInput({
  field,
  fieldArt,
  payload,
  set,
  setPayload,
}: {
  field: ManualField;
  fieldArt: Season["fieldArt"];
  payload: ManualPayload;
  set: (id: string, value: string) => void;
  setPayload: SetPayload;
}) {
  switch (field.kind) {
    case "text":
    case "multiline":
      return (
        <TextInput field={field} value={payload[field.id] ?? ""} onChange={(value) => set(field.id, value)} />
      );
    case "number":
      return field.input === "digits" ? (
        <DigitsInput
          field={field}
          value={payload[field.id] ?? ""}
          onChange={(value) => set(field.id, value)}
        />
      ) : (
        <SliderInput field={field} raw={payload[field.id]} set={(value) => set(field.id, value)} />
      );
    case "choice":
      return (
        <div className="field">
          <label htmlFor={domId(field.id)}>{field.label}</label>
          <AppSelect
            id={domId(field.id)}
            ariaLabel={field.label}
            value={payload[field.id] ?? ""}
            onValueChange={(value) => set(field.id, value)}
            options={[
              { value: "", label: field.placeholder ?? "Choose…" },
              ...field.options.map((option) => ({ value: option.value, label: option.label })),
            ]}
          />
        </div>
      );
    case "multi-choice": {
      const selected = new Set(parseMultiChoice(payload[field.id], field.options));
      return (
        <fieldset className="field pit-traversal">
          <legend>{field.label}</legend>
          {field.help && <p className="field-hint">{field.help}</p>}
          <div className="traversal-options">
            {field.options.map((option) => (
              <button
                key={option.value}
                type="button"
                aria-pressed={selected.has(option.value)}
                className={selected.has(option.value) ? "active" : ""}
                onClick={() =>
                  set(field.id, toggleMultiChoice(payload[field.id], option.value, field.options))
                }
              >
                <strong>{option.label}</strong>
                {option.hint && <small>{option.hint}</small>}
              </button>
            ))}
          </div>
        </fieldset>
      );
    }
    case "dimensions":
      return <DimensionsInput field={field} payload={payload} setPayload={setPayload} />;
    case "drawing":
      return (
        <div className="field auto-path-field">
          <label>{field.label}</label>
          <AutoPathDrawer
            fieldArt={fieldArt}
            value={payload[field.id] ?? ""}
            onChange={(value) => set(field.id, value)}
          />
          {field.notes && (
            <>
              <label className="auto-notes-label" htmlFor={domId(field.notes.id)}>
                {field.notes.label}
              </label>
              <textarea
                id={domId(field.notes.id)}
                value={payload[field.notes.id] ?? ""}
                onChange={(event) => set(field.notes!.id, event.target.value)}
                placeholder={field.notes.placeholder}
                maxLength={field.notes.maxLength}
              />
            </>
          )}
        </div>
      );
  }
}

function TextInput({
  field,
  value,
  onChange,
}: {
  field: ManualTextField;
  value: string;
  onChange: (value: string) => void;
}) {
  const id = domId(field.id);
  return (
    <div className="field">
      <label htmlFor={id}>{field.label}</label>
      {field.help && <p className="field-hint">{field.help}</p>}
      {field.kind === "multiline" ? (
        <textarea
          id={id}
          value={value}
          onChange={(event) => onChange(event.target.value)}
          placeholder={field.placeholder}
          maxLength={field.maxLength}
        />
      ) : (
        <input
          id={id}
          type="text"
          value={value}
          onChange={(event) => onChange(event.target.value)}
          placeholder={field.placeholder}
          maxLength={field.maxLength}
        />
      )}
    </div>
  );
}

function DigitsInput({
  field,
  value,
  onChange,
}: {
  field: ManualNumberField;
  value: string;
  onChange: (value: string) => void;
}) {
  const digits = String(field.max).length;
  return (
    <div className="field">
      <label htmlFor={domId(field.id)}>{field.label}</label>
      {field.help && <p className="field-hint">{field.help}</p>}
      <input
        id={domId(field.id)}
        type="text"
        value={value}
        onChange={(event) => onChange(event.target.value.replace(/\D/g, "").slice(0, digits))}
        inputMode="numeric"
        pattern="[0-9]*"
        maxLength={digits}
        placeholder={field.placeholder}
      />
    </div>
  );
}

/** Range slider plus a number box; typing is capped at max, blur snaps to step. */
function SliderInput({
  field,
  raw,
  set,
}: {
  field: ManualNumberField;
  raw: string | undefined;
  set: (value: string) => void;
}) {
  const value = clampNumber(Number(raw ?? 0), field.min, field.max);
  const digits = String(field.max).length;
  return (
    <div className="field scouting-range-field">
      <label htmlFor={domId(field.id)}>{field.label}</label>
      {field.help && <p className="field-hint">{field.help}</p>}
      <div className="scouting-range-with-input">
        <input
          id={domId(field.id)}
          className="scouting-slider"
          style={{ "--range-progress": `${(value / field.max) * 100}%` } as CSSProperties}
          type="range"
          min={field.min}
          max={field.max}
          step={field.step}
          value={value}
          onChange={(event) => set(event.target.value)}
        />
        <input
          aria-label={field.label}
          type="number"
          min={field.min}
          max={field.max}
          value={raw === "0" ? "" : (raw ?? "")}
          onChange={(event) => {
            const typed = event.target.value.replace(/\D/g, "").slice(0, digits);
            set(typed ? String(Math.min(field.max, Number(typed))) : "");
          }}
          onBlur={() => set(String(snapNumber(field, Number(raw ?? 0))))}
          inputMode="numeric"
        />
        {field.unit && <span>{field.unit}</span>}
      </div>
    </div>
  );
}

function DimensionsInput({
  field,
  payload,
  setPayload,
}: {
  field: ManualDimensionsField;
  payload: ManualPayload;
  setPayload: SetPayload;
}) {
  const length = clampNumber(Number(payload[field.lengthId] ?? 0), field.min, field.max);
  const width = clampNumber(Number(payload[field.widthId] ?? 0), field.min, field.max);
  const perimeter = perimeterOf(length, width);
  const over = field.perimeterLimit != null && perimeter > field.perimeterLimit;
  function setDimensions(nextLength: number, nextWidth: number) {
    const safeLength = snapNumber(field, nextLength);
    const safeWidth = snapNumber(field, nextWidth);
    setPayload((current) => ({
      ...current,
      [field.lengthId]: String(safeLength),
      [field.widthId]: String(safeWidth),
      [field.id]: dimensionsLabel(safeLength, safeWidth, field.unit),
    }));
  }
  return (
    <div className="field scouting-range-field">
      <label>{field.label}</label>
      <p className={over ? "field-hint range-warning" : "field-hint"}>
        Perimeter:{" "}
        <strong>
          {perimeter} {field.unit}
          {field.perimeterLimit != null ? ` / ${field.perimeterLimit} ${field.unit} max` : ""}
        </strong>
        .
      </p>
      <div className="scouting-range-pair">
        <RangeInput
          id={domId(field.lengthId)}
          label={field.lengthLabel}
          field={field}
          value={length}
          onChange={(value) => setDimensions(value, width)}
        />
        <RangeInput
          id={domId(field.widthId)}
          label={field.widthLabel}
          field={field}
          value={width}
          onChange={(value) => setDimensions(length, value)}
        />
      </div>
    </div>
  );
}

function RangeInput({
  id,
  label,
  field,
  value,
  onChange,
}: {
  id: string;
  label: string;
  field: ManualDimensionsField;
  value: number;
  onChange: (value: number) => void;
}) {
  return (
    <label htmlFor={id}>
      <span>
        {label}{" "}
        <strong>
          {value} {field.unit}
        </strong>
      </span>
      <div className="scouting-range-with-input">
        <input
          id={id}
          className="scouting-slider"
          style={{ "--range-progress": `${(value / field.max) * 100}%` } as CSSProperties}
          type="range"
          min={field.min}
          max={field.max}
          step={field.step}
          value={value}
          onChange={(event) => onChange(Number(event.target.value))}
        />
        <input
          aria-label={`${label} drivetrain dimension`}
          type="number"
          min={field.min}
          max={field.max}
          step={field.step}
          value={value === 0 ? "" : value}
          inputMode="decimal"
          onChange={(event) => onChange(Number(event.currentTarget.value))}
          onBlur={(event) => onChange(snapNumber(field, Number(event.currentTarget.value)))}
        />
        <span>{field.unit}</span>
      </div>
    </label>
  );
}
