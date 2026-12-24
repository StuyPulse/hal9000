import { z } from "zod";
import { CURRENT_SEASON, seasonForForm } from "./seasons";

export { rebuiltPayloadSchema } from "./seasons/rebuilt-2026";
export const nativeEntrySchema = z.object({
  id: z.string().uuid(),
  organization_id: z.string().uuid(),
  event_id: z.string().uuid(),
  team_id: z.string().uuid(),
  match_id: z.string().uuid().nullable(),
  assignment_id: z.string().uuid().nullable(),
  scout_user_id: z.string().uuid(),
  entry_type: z.enum(["match", "pit", "pre_scout"]),
  form_version: z.number().int().positive(),
  payload: z.record(z.string(), z.unknown()),
  status: z.enum(["draft", "submitted"]),
  submitted_at: z.string().datetime({ offset: true }).nullable(),
  updated_at: z.string().optional(),
});
export const manualMatchMetadataSchema = z
  .object({
    stage: z.enum(["Qualification", "Practice", "Quarterfinal", "Semifinal", "Final", "Other / exception"]),
    label: z.string().trim().max(30).nullable(),
    alliance: z.enum(["red", "blue"]),
  })
  .strict()
  .superRefine((value, ctx) => {
    if (value.stage !== "Other / exception" && !value.label?.trim())
      ctx.addIssue({ code: "custom", message: "Enter a match number or label.", path: ["label"] });
  });
export function normalizeNativePayload(
  kind: "match" | "pit" | "pre_scout",
  payload: Record<string, unknown>,
) {
  if (kind === "pre_scout" && payload.average_pieces === "") {
    const { average_pieces: _, ...rest } = payload;
    return rest;
  }
  return payload;
}
export function validateNativeEntry(value: unknown) {
  const entry = nativeEntrySchema.parse(value);
  const season = seasonForForm(entry.entry_type, entry.form_version);
  // Unknown versions (a newer app build) still get the current season's key bans.
  const rejected = (season ?? CURRENT_SEASON).rejectedKeys[entry.entry_type].filter((key) =>
    Object.hasOwn(entry.payload, key),
  );
  if (rejected.length)
    throw Error(
      `This scouting form does not support the ${rejected.join(" or ")} field${rejected.length === 1 ? "" : "s"}.`,
    );
  if (entry.entry_type === "match") {
    if (season) {
      season.matchPayloadSchema.parse(entry.payload);
      if (entry.status === "submitted" && entry.payload.manual_match)
        manualMatchMetadataSchema.parse(entry.payload.manual_match);
    }
  } else {
    if (
      entry.entry_type === "pre_scout" &&
      Object.hasOwn(entry.payload, "average_pieces") &&
      !/^[0-9]{1,3}$/.test(String(entry.payload.average_pieces ?? ""))
    )
      throw Error("Average game pieces must be a whole number up to 999, or left unrecorded.");
    for (const value of Object.values(entry.payload))
      if (typeof value === "string" && value.length > 200000)
        throw Error("A scouting text field exceeds the supported length.");
  }
  return entry;
}
