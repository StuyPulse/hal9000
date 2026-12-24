import test from "node:test";
import assert from "node:assert/strict";
import { manualFormKeys } from "@wildcard/shared/src/seasons/manual-form-types";
import { REBUILT_2026_MANUAL_FORMS } from "@wildcard/shared/src/seasons/rebuilt-2026/manual-forms";
import { reviewRows, unknownKeys, validateManual } from "./manualFields";

// Payload keys the hand-written version-2 forms used before the shared definition.
// Saved reports and dashboards read these; the shared form must keep every one, in order.
const PIT_V2_KEYS = [
  "driver_experience",
  "operator_experience",
  "contact_info",
  "drivetrain_length",
  "drivetrain_width",
  "dimensions",
  "robot_weight",
  "hopper_capacity",
  "teleop_active_hub",
  "teleop_inactive_hub",
  "offseason",
  "scoring_area",
  "traversal",
  "comments",
  "auto_routines_drawing",
  "auto_routines_notes",
];
const PRE_SCOUT_V2_KEYS = [
  "average_pieces",
  "autos",
  "active_shift",
  "inactive_shift",
  "traversal",
  "with_them",
  "against_them",
  "notes",
];

test("2026 manual forms keep the version-2 payload keys", () => {
  assert.deepEqual([...manualFormKeys(REBUILT_2026_MANUAL_FORMS.pit)].sort(), [...PIT_V2_KEYS].sort());
  assert.deepEqual([...manualFormKeys(REBUILT_2026_MANUAL_FORMS.pre_scout)], PRE_SCOUT_V2_KEYS);
  assert.equal(REBUILT_2026_MANUAL_FORMS.pit.formVersion, 2);
  assert.equal(REBUILT_2026_MANUAL_FORMS.pre_scout.formVersion, 2);
  for (const form of Object.values(REBUILT_2026_MANUAL_FORMS)) {
    const sections = new Set(form.sections.map((section) => section.id));
    for (const field of form.fields)
      assert.ok(sections.has(field.section), `${field.id} has a known section`);
  }
});

test("review rows and labels match the version-2 screens", () => {
  const pit = reviewRows("pit", {
    driver_experience: "1",
    operator_experience: "none",
    dimensions: "30 in × 28 in (116 in perimeter)",
    robot_weight: "120",
    hopper_capacity: "40",
    traversal: "trench,bump",
    auto_routines_notes: "Red",
  });
  assert.deepEqual(
    pit.map((row) => row.id),
    [
      "driver_experience",
      "operator_experience",
      "contact_info",
      "dimensions",
      "robot_weight",
      "hopper_capacity",
      "teleop_active_hub",
      "teleop_inactive_hub",
      "offseason",
      "scoring_area",
      "traversal",
      "comments",
      "auto_routines_notes",
    ],
  );
  const value = (id: string) => pit.find((row) => row.id === id)!;
  assert.equal(value("driver_experience").value, "1 year");
  assert.equal(value("operator_experience").value, "No operator");
  assert.deepEqual(value("dimensions"), {
    id: "dimensions",
    label: "Drivetrain dimensions",
    value: "30 in × 28 in (116 in perimeter)",
  });
  assert.equal(value("robot_weight").value, "120 lb");
  assert.equal(value("hopper_capacity").value, "40 fuel");
  assert.equal(value("traversal").value, "Trench, Bump");
  assert.equal(value("auto_routines_notes").label, "Auton notes");
  assert.equal(value("contact_info").value, "Not recorded");
  assert.equal(reviewRows("pre_scout", {})[0].label, "Average game pieces scored");
  assert.deepEqual(validateManual("pre_scout", "t", { average_pieces: "x" }).errors, [
    "Average game pieces scored must be a whole number up to 999.",
  ]);
  assert.deepEqual(validateManual("pit", "t", { drivetrain_length: "30", drivetrain_width: "30" }).warnings, [
    "Perimeter is 120 in; the limit is 110 in.",
  ]);
  assert.deepEqual(
    unknownKeys("pit", { comments: "a", legacy_field: "b", auto_routines_drawing: "<svg/>" }),
    ["legacy_field"],
  );
});

test("free text saved in a multi-choice question is shown, not hidden", () => {
  const traversal = reviewRows("pit", { traversal: "either side" }).find((row) => row.id === "traversal");
  assert.equal(traversal?.value, "either side");
});
