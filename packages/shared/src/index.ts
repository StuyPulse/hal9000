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
  label: z.string().min(1).max(160),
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
});
export type FormDefinition = z.infer<typeof formDefinitionSchema>;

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
