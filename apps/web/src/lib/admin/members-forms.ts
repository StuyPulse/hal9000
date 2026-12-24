"use server";
import { z } from "zod";
import { isAuthorizedEmail } from "@/lib/auth/authorized-email-server";
import { CURRENT_SEASON, formDefinitionSchema, organizationRoleSchema } from "@wildcard/shared";
import { createAdminClient } from "@/lib/supabase/admin";
import { revalidatePath } from "next/cache";
import { adminContext, type ActionState } from "@/lib/admin/shared";
import { SiteUrlError, siteOrigin } from "@/lib/auth/site-url";

type AdminSupabase = Awaited<ReturnType<typeof adminContext>>["supabase"];
/** Publishes a new match-form version and archives every other match-form version, so exactly one stays active. */
async function publishMatchFormVersion(
  supabase: AdminSupabase,
  organizationId: string,
  title: string,
  schema: unknown,
): Promise<ActionState> {
  const { data: latest } = await supabase
    .from("form_definitions")
    .select("version")
    .eq("organization_id", organizationId)
    .eq("name", title)
    .order("version", { ascending: false })
    .limit(1)
    .maybeSingle();
  const version = (latest?.version ?? 0) + 1;
  const { data: created, error } = await supabase
    .from("form_definitions")
    .insert({
      organization_id: organizationId,
      name: title,
      version,
      schema_json: schema,
      is_active: true,
      form_type: "match",
    })
    .select("id")
    .single();
  if (error || !created) return { error: "Couldn’t publish the form." };
  const { error: archiveError } = await supabase
    .from("form_definitions")
    .update({ is_active: false })
    .eq("organization_id", organizationId)
    .eq("form_type", "match")
    .eq("is_active", true)
    .neq("id", created.id);
  revalidatePath("/admin/forms");
  return archiveError
    ? { error: `Published ${title} v${version}, but older versions could not be archived.` }
    : { success: `Published ${title} v${version}. Older versions were archived.` };
}

export async function publishDefaultForm(_: ActionState): Promise<ActionState> {
  try {
    const { supabase, organizationId } = await adminContext();
    return await publishMatchFormVersion(
      supabase,
      organizationId,
      CURRENT_SEASON.defaultForm.title,
      CURRENT_SEASON.defaultForm,
    );
  } catch {
    return { error: "Admin access is required." };
  }
}

export async function publishFormDefinition(_: ActionState, formData: FormData): Promise<ActionState> {
  try {
    const raw = String(formData.get("schema") ?? "");
    let json: unknown;
    try {
      json = JSON.parse(raw);
    } catch {
      return { error: "The form schema must be valid JSON." };
    }
    const form = formDefinitionSchema.safeParse(json);
    if (!form.success) return { error: "The schema needs a title, game year, and valid field definitions." };
    const { supabase, organizationId } = await adminContext();
    return await publishMatchFormVersion(supabase, organizationId, form.data.title, form.data);
  } catch {
    return { error: "Admin access is required." };
  }
}

export async function inviteMember(_: ActionState, formData: FormData): Promise<ActionState> {
  try {
    const { supabase, organizationId } = await adminContext();
    const input = z
      .object({ email: z.string().trim().email().toLowerCase(), role: organizationRoleSchema })
      .safeParse({ email: formData.get("email"), role: formData.get("role") });
    if (!input.success || !(await isAuthorizedEmail(input.data.email)))
      return { error: "Invitees must use an authorized email and a valid role." };
    let origin: string;
    try {
      origin = siteOrigin();
    } catch (error) {
      return {
        error: error instanceof SiteUrlError ? error.message : "Invitations are unavailable right now.",
      };
    }
    const admin = createAdminClient();
    // Invite links carry their session in the URL fragment, which only the browser can read.
    const { data, error } = await admin.auth.admin.inviteUserByEmail(input.data.email, {
      redirectTo: `${origin}/auth/confirm`,
    });
    if (error || !data.user) return { error: "Couldn’t send the invitation." };
    const { error: membershipError } = await supabase
      .from("organization_members")
      .upsert({ organization_id: organizationId, user_id: data.user.id, role: input.data.role });
    return membershipError
      ? { error: "Invitation sent, but the role assignment failed." }
      : { success: `Invitation sent to ${input.data.email}.` };
  } catch {
    return { error: "Admin access or server secret is required." };
  }
}

export async function setMemberRole(_: ActionState, formData: FormData): Promise<ActionState> {
  try {
    const input = z
      .object({ userId: z.string().uuid(), role: organizationRoleSchema })
      .safeParse({ userId: formData.get("userId"), role: formData.get("role") });
    if (!input.success) return { error: "Choose a valid team role." };
    const { supabase, organizationId } = await adminContext();
    const { data: updated, error } = await supabase
      .from("organization_members")
      .update({ role: input.data.role })
      .eq("organization_id", organizationId)
      .eq("user_id", input.data.userId)
      .select("role")
      .maybeSingle();
    if (error || !updated)
      return { error: "Couldn’t update that role. The final admin account cannot be demoted." };
    revalidatePath("/admin/users");
    revalidatePath("/admin/assignments");
    revalidatePath("/dashboard");
    return { success: `Role changed to ${updated.role}.` };
  } catch {
    return { error: "Admin access is required." };
  }
}
