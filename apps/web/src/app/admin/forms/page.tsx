import { formDefinitionSchema } from "@wildcard/shared";
import { CURRENT_SEASON, type EntryKind } from "@wildcard/shared/src/seasons";
import { AppShell, PageHeader } from "@/components/app-shell";
import { QuestionEditor, type QuestionVersion } from "@/components/admin/question-editor";
import { createClient } from "@/lib/supabase/server";
import { getViewerContext } from "@/lib/viewer-context";

export default async function FormsPage() {
  const [supabase, viewer] = await Promise.all([createClient(), getViewerContext()]);
  const { data } = viewer?.organizationId
    ? await supabase
        .from("form_definitions")
        .select("id,form_type,version,is_active,schema_json,created_at")
        .eq("organization_id", viewer.organizationId)
        .order("version", { ascending: false })
    : { data: [] };
  const versions = (data ?? []).flatMap((row): QuestionVersion[] => {
    const parsed = formDefinitionSchema.safeParse(row.schema_json);
    // Forms published before extra questions existed were never shown to scouts, so they are not listed.
    if (!parsed.success || parsed.data.kind !== "extra" || parsed.data.gameYear !== CURRENT_SEASON.year)
      return [];
    return [
      {
        id: row.id,
        kind: row.form_type as EntryKind,
        version: row.version,
        active: row.is_active,
        createdAt: row.created_at,
        questions: parsed.data.fields,
      },
    ];
  });
  return (
    <AppShell active="Form questions">
      <PageHeader eyebrow={`${CURRENT_SEASON.year} ${CURRENT_SEASON.name}`} title="Form questions" />
      <p className="qe-intro">
        Add your own questions to the end of a scouting form. Counts, ratings and yes/no answers also get a
        column on the Data and Compare pages.
      </p>
      <QuestionEditor
        versions={versions}
        canEdit={viewer?.role === "admin" || viewer?.role === "developer"}
      />
    </AppShell>
  );
}
