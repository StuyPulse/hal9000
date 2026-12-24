import { z } from "zod";
export type { Database } from "./database.types";

export const organizationRoleSchema = z.enum([
  "admin",
  "scout",
  "global_scout",
  "strategist",
  "master",
  "developer",
]);
export type OrganizationRole = z.infer<typeof organizationRoleSchema>;

export const matchTypeSchema = z.enum(["qualification", "playoff", "practice"]);
export const submissionStatusSchema = z.enum(["draft", "submitted", "corrected", "invalid"]);
export const assignmentTypeSchema = z.enum(["objective", "subjective", "pit", "strategist"]);
export const assignmentStatusSchema = z.enum(["pending", "in_progress", "complete", "skipped"]);

export const formFieldSchema = z.object({
  id: z.string().min(1).max(100),
  label: z.string().min(1, "Every question needs its text.").max(160),
  type: z.enum(["counter", "boolean", "select", "rating", "notes"]),
  required: z.boolean().default(false),
  options: z.array(z.string().max(80)).optional(),
  section: z.enum(["auto", "teleop", "notes"]),
  helpText: z.string().max(300).optional(),
});

export const formDefinitionSchema = z.object({
  title: z.string().min(1).max(100),
  gameYear: z.number().int().min(2020).max(2100),
  fields: z.array(formFieldSchema).min(1).max(100),
  /** "extra" marks questions scouts really see; older published forms were never shown to anyone. */
  kind: z.literal("extra").optional(),
});
export type FormDefinition = z.infer<typeof formDefinitionSchema>;

/** Most extra questions allowed on one form: every extra tap costs a data point. */
export const EXTRA_QUESTIONS_MAX = 12;
/** What an admin may publish as extra questions. */
export const extraFormSchema = formDefinitionSchema
  .extend({
    kind: z.literal("extra"),
    fields: z.array(formFieldSchema).min(1).max(EXTRA_QUESTIONS_MAX),
  })
  .superRefine((form, ctx) => {
    const ids = new Set<string>(),
      labels = new Set<string>();
    form.fields.forEach((field, index) => {
      const fail = (message: string) => ctx.addIssue({ code: "custom", path: ["fields", index], message });
      const label = field.label.trim().toLowerCase();
      if (!label) fail(`Question ${index + 1} needs its text.`);
      else if (labels.has(label)) fail(`"${field.label.trim()}" is asked twice.`);
      if (ids.has(field.id)) fail("Two questions share an id. Remove one and add it again.");
      ids.add(field.id);
      labels.add(label);
      if (field.type === "select") {
        const options = (field.options ?? []).map((option) => option.trim());
        if (options.length < 2 || options.some((option) => !option))
          fail(`"${field.label.trim()}" needs at least two choices.`);
        else if (new Set(options).size !== options.length)
          fail(`"${field.label.trim()}" lists the same choice twice.`);
      }
    });
  });

export const matchSubmissionSchema = z.object({
  id: z.string().uuid(),
  eventId: z.string().uuid(),
  matchId: z.string().uuid(),
  teamId: z.string().uuid(),
  assignmentId: z.string().uuid().nullable(),
  formVersion: z.number().int().positive(),
  payload: z.record(z.string(), z.unknown()),
  status: submissionStatusSchema,
  revision: z.number().int().nonnegative(),
});
export type MatchSubmission = z.infer<typeof matchSubmissionSchema>;

export * from "./seasons";
