import {
  activeExtraQuestions,
  type EntryKind,
  type ExtraQuestion,
  type Season,
} from "@wildcard/shared/src/seasons";
import { formDefinitionSchema } from "@wildcard/shared";
import type { createClient } from "@/lib/supabase/server";

type Supabase = Awaited<ReturnType<typeof createClient>>;

/** The extra questions scouts answer now, for each kind of report. */
export async function getExtraQuestionForms(
  supabase: Supabase,
  organizationId: string | null | undefined,
  season: Season,
): Promise<Record<EntryKind, ExtraQuestion[]>> {
  const { data } = organizationId
    ? await supabase
        .from("form_definitions")
        .select("form_type,version,schema_json")
        .eq("organization_id", organizationId)
        .eq("is_active", true)
    : { data: [] };
  const forms = (data ?? []).flatMap((row) => {
    const parsed = formDefinitionSchema.safeParse(row.schema_json);
    return parsed.success
      ? [{ form_type: row.form_type, version: row.version, definition: parsed.data }]
      : [];
  });
  const questions = (kind: EntryKind) => activeExtraQuestions(forms, kind, season.year);
  return { match: questions("match"), pit: questions("pit"), pre_scout: questions("pre_scout") };
}
