import { CURRENT_SEASON } from "@wildcard/shared/src/seasons";
import { AppShell, PageHeader } from "@/components/app-shell";
import { createClient } from "@/lib/supabase/server";
import { FormPublisher } from "@/components/admin/form-publisher";
import { LocalDateTime } from "@/components/local-date-time";

export default async function FormsPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  const { data: member } = user
    ? await supabase
        .from("organization_members")
        .select("role")
        .eq("user_id", user.id)
        .in("role", ["admin", "developer"])
        .limit(1)
        .maybeSingle()
    : { data: null };
  const { data } = await supabase
    .from("form_definitions")
    .select("name,version,is_active,schema_json,created_at")
    .order("version", { ascending: false });
  const versions = (data ?? []) as any[];
  return (
    <AppShell active="Form versions">
      <PageHeader eyebrow="Season fields live in versioned JSON" title="Form versions" />
      <div className="adm-notice" role="note">
        <span className="adm-notice-dot" aria-hidden="true" />
        <p>
          <strong>Heads up:</strong> scouts still use the built-in {CURRENT_SEASON.name} match form.
          Publishing here saves a new version but does not change the live form yet.
        </p>
      </div>
      <div className={member ? "adm-split" : "adm-stack"}>
        {member && (
          <section className="card adm-publisher">
            <div className="card-head adm-head">
              <div>
                <h2>Publish a form version</h2>
                <p className="muted">
                  Each publish makes a new, locked version. Older match-form versions are archived.
                </p>
              </div>
            </div>
            <FormPublisher />
          </section>
        )}
        <section className={`card adm-versions${member ? " adm-side" : ""}`}>
          <div className="card-head adm-head">
            <h2>Versions</h2>
            {versions.length > 0 && <span className="adm-count">{versions.length}</span>}
          </div>
          {versions.length ? (
            <div className="adm-version-list">
              {versions.map((form, index) => (
                <div className={`adm-version${form.is_active ? " is-active" : ""}`} key={index}>
                  <span className="adm-version-num">v{form.version}</span>
                  <div className="adm-version-copy">
                    <strong>{form.name}</strong>
                    <span>
                      {Array.isArray(form.schema_json?.fields)
                        ? `${form.schema_json.fields.length} fields`
                        : "Schema pending"}
                      {form.created_at ? (
                        <>
                          {" "}
                          · <LocalDateTime value={form.created_at} format="date" />
                        </>
                      ) : null}
                    </span>
                  </div>
                  <span className={`tag ${form.is_active ? "complete" : ""}`}>
                    {form.is_active ? "Active" : "Archived"}
                  </span>
                </div>
              ))}
            </div>
          ) : (
            <p className="adm-none">
              No versions yet.{" "}
              {member ? "Publish the game form to start." : "Ask an admin to publish the game form."}
            </p>
          )}
        </section>
      </div>
    </AppShell>
  );
}
