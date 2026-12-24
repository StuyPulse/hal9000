import { AppShell, PageHeader } from "@/components/app-shell";
import { InviteMemberForm, OrganizationMemberList } from "@/components/admin/member-forms";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { AccessNeeded } from "@/components/admin-ui";

const memberRoleOrder: [string, string][] = [
  ["admin", "admins"],
  ["developer", "developers"],
  ["strategist", "strategists"],
  ["master", "masters"],
  ["global_scout", "global scouts"],
  ["scout", "scouts"],
];

export default async function UsersPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  const { data: admin } = user
    ? await supabase
        .from("organization_members")
        .select("organization_id")
        .eq("user_id", user.id)
        .in("role", ["admin", "developer"])
        .limit(1)
        .maybeSingle()
    : { data: null };
  if (!admin)
    return (
      <AppShell active="Users and roles">
        <PageHeader eyebrow="Administration" title="Users and roles" />
        <AccessNeeded>Only admins can view and manage team accounts.</AccessNeeded>
      </AppShell>
    );
  const [{ data: members }, authResult] = await Promise.all([
    supabase
      .from("organization_members")
      .select("user_id,role,created_at,profiles(display_name)")
      .eq("organization_id", admin.organization_id)
      .order("created_at"),
    createAdminClient().auth.admin.listUsers({ page: 1, perPage: 1000 }),
  ]);
  const usersById = new Map(authResult.data.users.map((account) => [account.id, account]));
  const memberRows = (members ?? []).map((member) => {
    const profile = member.profiles as unknown as { display_name: string } | null;
    const account = usersById.get(member.user_id);
    return {
      userId: member.user_id,
      name: profile?.display_name ?? "Unnamed member",
      email: account?.email ?? "Email unavailable",
      providers: [...new Set(account?.identities?.map((identity) => identity.provider) ?? [])].join(" + "),
      role: member.role,
    };
  });
  const roleCounts = memberRoleOrder
    .map(([role, label]) => ({
      role,
      label,
      count: memberRows.filter((member) => member.role === role).length,
    }))
    .filter((row) => row.count > 0);
  return (
    <AppShell active="Users and roles">
      <PageHeader
        eyebrow={`${members?.length ?? 0} members · roles are enforced in the database`}
        title="Users and roles"
      />
      <div className="adm-split">
        <section className="card adm-members">
          <div className="card-head adm-head">
            <h2>Members</h2>
            <div className="adm-role-counts" aria-label="Members by role">
              {roleCounts.map((row) => (
                <span key={row.role}>
                  <b>{row.count}</b> {row.label}
                </span>
              ))}
            </div>
          </div>
          {memberRows.length ? (
            <OrganizationMemberList members={memberRows} />
          ) : (
            <p className="adm-none">No members yet. Send an invitation to add your first teammate.</p>
          )}
        </section>
        <aside className="adm-side">
          <InviteMemberForm />
        </aside>
      </div>
    </AppShell>
  );
}
