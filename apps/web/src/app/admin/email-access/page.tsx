import { notFound } from "next/navigation";
import { AppShell, PageHeader } from "@/components/app-shell";
import { EmailAccessForm } from "@/components/email-access-form";
import { canManageEmailAccess } from "@/lib/auth/email-access";
import { createClient } from "@/lib/supabase/server";

export default async function EmailAccessPage() {
  if (!(await canManageEmailAccess())) notFound();
  const supabase = await createClient();
  const { data: emails, error } = await supabase.from("authorized_emails").select("email").order("email");
  return (
    <AppShell active="Email access">
      <PageHeader eyebrow="StuyPulse addresses always have access" title="Email access" />
      <div className="adm-split">
        <section className="card adm-email-card">
          <div className="card-head adm-head">
            <h2>Allowed outside emails</h2>
            {!error && <span className="adm-count">{emails?.length ?? 0}</span>}
          </div>
          {error ? (
            <p role="alert" className="adm-none error">
              Couldn’t load the list. Refresh to try again.
            </p>
          ) : emails?.length ? (
            <ul className="email-access-list">
              {emails.map(({ email }) => (
                <li key={email}>
                  <span className="adm-avatar sm" aria-hidden="true">
                    {email[0]?.toUpperCase()}
                  </span>
                  <span>{email}</span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="adm-none">
              No outside emails yet. Add one to let a non-StuyPulse teammate sign in.
            </p>
          )}
        </section>
        <aside className="adm-side">
          <EmailAccessForm />
        </aside>
      </div>
    </AppShell>
  );
}
