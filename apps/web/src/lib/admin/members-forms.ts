"use server";
import { z } from "zod";
import { isAuthorizedEmail } from "@/lib/auth/authorized-email-server";
import {
  CURRENT_SEASON,
  EXTRA_FORM_NAMES,
  cleanQuestions,
  extraFormSchema,
  formFieldSchema,
  organizationRoleSchema,
  type EntryKind,
  type ExtraQuestion,
} from "@wildcard/shared";
import { createAdminClient } from "@/lib/supabase/admin";
import { revalidatePath } from "next/cache";
import { adminContext, type ActionState } from "@/lib/admin/shared";
import { SiteUrlError, siteOrigin } from "@/lib/auth/site-url";

const extraQuestionsInput = z.object({
  kind: z.enum(["match", "pit", "pre_scout"]),
  questions: z.array(formFieldSchema.extend({ label: z.string().max(160) })),
});

/**
 * Publishes an admin's extra questions for one kind of report. Scouts see the newest active
 * version; an empty list takes the extra questions off the form. Saved reports never change.
 */
export async function publishExtraQuestions(input: {
  kind: EntryKind;
  questions: ExtraQuestion[];
}): Promise<ActionState> {
  try {
    const parsed = extraQuestionsInput.safeParse(input);
    if (!parsed.success) return { error: "Those questions are not valid." };
    const { kind, questions } = parsed.data;
    const { supabase, organizationId } = await adminContext();
    let publishedId: string | null = null;
    if (questions.length) {
      const name = EXTRA_FORM_NAMES[kind];
      const form = extraFormSchema.safeParse({
        kind: "extra",
        title: name,
        gameYear: CURRENT_SEASON.year,
        fields: cleanQuestions(questions),
      });
      if (!form.success) return { error: form.error.issues[0]?.message ?? "Those questions are not valid." };
      const { data: latest, error: readError } = await supabase
        .from("form_definitions")
        .select("version")
        .eq("organization_id", organizationId)
        .eq("name", name)
        .order("version", { ascending: false })
        .limit(1)
        .maybeSingle();
      if (readError) return { error: "Couldn’t publish the questions. Check your connection and try again." };
      const { data: created, error } = await supabase
        .from("form_definitions")
        .insert({
          organization_id: organizationId,
          name,
          version: (latest?.version ?? 0) + 1,
          schema_json: form.data,
          is_active: true,
          form_type: kind,
        })
        .select("id")
        .single();
      if (error || !created)
        return { error: "Couldn’t publish the questions. Reload the page and try again." };
      publishedId = created.id;
    }
    let archive = supabase
      .from("form_definitions")
      .update({ is_active: false })
      .eq("organization_id", organizationId)
      .eq("form_type", kind)
      .eq("is_active", true);
    if (publishedId) archive = archive.neq("id", publishedId);
    const { error: archiveError } = await archive;
    revalidatePath("/admin/forms");
    // Scouts already get the newest version, so a leftover older one only matters when removing them all.
    if (archiveError && !publishedId) return { error: "Couldn’t remove the questions. Try again." };
    return {
      success: questions.length
        ? `Published ${questions.length} question${questions.length === 1 ? "" : "s"}. Scouts see them the next time they open the form.`
        : "Extra questions removed. Saved answers are kept.",
    };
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
