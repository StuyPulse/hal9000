import type { ManualChoiceOption, ManualFormDefinition, ManualForms } from "../manual-form-types";

/**
 * 2026 REBUILT pit and pre-scout forms (form_version 2). The ids are the payload keys
 * reports have used since version 2; never rename them.
 */

const years = (value: string) => `${value} ${value === "1" ? "year" : "years"}`;
const EXPERIENCE: ManualChoiceOption[] = ["0", "1", "2", "3", "4+"].map((value) => ({
  value,
  label: years(value),
  shortLabel: value,
}));

export const REBUILT_2026_PIT_FORM: ManualFormDefinition = {
  kind: "pit",
  formVersion: 2,
  sections: [
    { id: "drive_team", title: "Drive team" },
    { id: "robot", title: "Robot" },
    { id: "strategy", title: "Strategy" },
    { id: "auto", title: "Auto paths" },
  ],
  fields: [
    {
      id: "driver_experience",
      kind: "choice",
      section: "drive_team",
      label: "Driver experience",
      unit: "years",
      placeholder: "Choose experience…",
      options: EXPERIENCE,
    },
    {
      id: "operator_experience",
      kind: "choice",
      section: "drive_team",
      label: "Operator experience",
      unit: "years",
      placeholder: "Choose experience…",
      options: [{ value: "none", label: "No operator", shortLabel: "None" }, ...EXPERIENCE],
    },
    {
      id: "contact_info",
      kind: "multiline",
      section: "drive_team",
      label: "Team contact info",
      placeholder: "e.g. Avery Chen — student drive coach — achen@example.com",
      help: "Include the person’s role: student, mentor, coach, or another contact.",
    },
    {
      id: "dimensions",
      kind: "dimensions",
      section: "robot",
      label: "Drivetrain dimensions without bumpers",
      reviewLabel: "Drivetrain dimensions",
      lengthId: "drivetrain_length",
      widthId: "drivetrain_width",
      lengthLabel: "Length",
      widthLabel: "Width",
      unit: "in",
      min: 0,
      max: 55,
      step: 0.5,
      perimeterLimit: 110,
    },
    {
      id: "robot_weight",
      kind: "number",
      input: "slider",
      section: "robot",
      label: "Robot weight",
      unit: "lb",
      min: 0,
      max: 135,
      step: 1,
      help: "Maximum 135 lb.",
    },
    {
      id: "hopper_capacity",
      kind: "number",
      input: "slider",
      section: "robot",
      label: "Maximum hopper capacity",
      unit: "fuel",
      min: 0,
      max: 500,
      step: 10,
    },
    {
      id: "teleop_active_hub",
      kind: "multiline",
      section: "strategy",
      label: "Teleop strategy — active HUB",
      placeholder: "e.g. Cycles DEPOT → active HUB",
    },
    {
      id: "teleop_inactive_hub",
      kind: "multiline",
      section: "strategy",
      label: "Teleop strategy — inactive HUB",
      placeholder: "e.g. Collects and stages fuel while inactive",
    },
    {
      id: "offseason",
      kind: "multiline",
      section: "drive_team",
      label: "Offseason drive-team plans",
      placeholder: "e.g. Two events planned before build season",
    },
    {
      id: "scoring_area",
      kind: "multiline",
      section: "strategy",
      label: "Preferred scoring area",
      placeholder: "e.g. Near-side HUB",
    },
    {
      id: "traversal",
      kind: "multi-choice",
      section: "robot",
      label: "Traversal",
      help: "Select every route the robot can use.",
      options: [
        { value: "bump", label: "Bump", hint: "Can cross the bump" },
        { value: "trench", label: "Trench", hint: "Can use the trench" },
      ],
    },
    {
      id: "comments",
      kind: "multiline",
      section: "strategy",
      label: "Additional comments",
      placeholder: "Anything a strategist should know",
    },
    {
      id: "auto_routines_drawing",
      kind: "drawing",
      section: "auto",
      label: "Autonomous routines / paths",
      reviewLabel: "Autonomous routes",
      notes: {
        id: "auto_routines_notes",
        kind: "multiline",
        section: "auto",
        label: "Auton notes",
        placeholder:
          "Red — scores preload, then returns through the trench\nBlue — collects from DEPOT before shooting\nGreen — alternate routine",
      },
    },
  ],
};

export const REBUILT_2026_PRE_SCOUT_FORM: ManualFormDefinition = {
  kind: "pre_scout",
  formVersion: 2,
  sections: [{ id: "plan", title: "Plan" }],
  fields: [
    {
      id: "average_pieces",
      kind: "number",
      input: "digits",
      section: "plan",
      label: "Average game pieces scored",
      placeholder: "e.g. 35",
      min: 0,
      max: 999,
      step: 1,
    },
    {
      id: "autos",
      kind: "multiline",
      section: "plan",
      label: "Autos: position, estimated fuel, path",
      placeholder: "e.g. Position 3 → HUB, 20 fuel",
    },
    {
      id: "active_shift",
      kind: "multiline",
      section: "plan",
      label: "Active HUB strategy",
      placeholder: "e.g. Scores from depot, then ferries",
    },
    {
      id: "inactive_shift",
      kind: "multiline",
      section: "plan",
      label: "Inactive HUB strategy",
      placeholder: "e.g. Collects from floor and stages fuel",
    },
    {
      id: "traversal",
      kind: "multiline",
      section: "plan",
      label: "Bump / trench preference",
      placeholder: "e.g. Uses trench both directions",
    },
    {
      id: "with_them",
      kind: "multiline",
      section: "plan",
      label: "Strategy with them",
      placeholder: "e.g. Leave depot lane open",
    },
    {
      id: "against_them",
      kind: "multiline",
      section: "plan",
      label: "Strategy against them",
      placeholder: "e.g. Block their preferred lane",
    },
    {
      id: "notes",
      kind: "multiline",
      section: "plan",
      label: "Notes",
      placeholder: "Useful scouting observations",
    },
  ],
};

export const REBUILT_2026_MANUAL_FORMS: ManualForms = {
  pit: REBUILT_2026_PIT_FORM,
  pre_scout: REBUILT_2026_PRE_SCOUT_FORM,
};
