"use server";
import { redirect } from "next/navigation";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { isAuthorizedEmail } from "@/lib/auth/authorized-email-server";
import { SiteUrlError, siteOrigin } from "@/lib/auth/site-url";

const credentialsSchema = z.object({
  email: z.string().trim().email().toLowerCase(),
  password: z.string().min(8).max(128),
});
const signupSchema = credentialsSchema.extend({
  firstName: z.string().trim().min(1).max(40),
  lastName: z.string().trim().min(1).max(60),
});
export type AuthState = { error?: string; message?: string };

/** Email links must point at the real site; outside development a missing URL is an error, not localhost. */
function emailLinkOrigin(): { origin: string } | { error: string } {
  try {
    return { origin: siteOrigin() };
  } catch (error) {
    return {
      error: error instanceof SiteUrlError ? error.message : "Email links are unavailable right now.",
    };
  }
}

async function existingAccountMessage(email: string) {
  try {
    const { data } = await createAdminClient().auth.admin.listUsers({ page: 1, perPage: 1000 });
    const user = data.users.find((candidate) => candidate.email?.toLowerCase() === email);
    const providers = new Set(user?.identities?.map((identity) => identity.provider));
    if (providers.has("google"))
      return "This email is already linked to Google. Use Continue with Google to sign in, or use Forgot password if you also set a password.";
    if (user) return "An account already exists for this email. Sign in instead, or use Forgot password.";
  } catch {
    /* Preserve Supabase's safe generic response if the admin client is unavailable. */
  }
  return "That account may already exist. Check your email for a confirmation link, or sign in instead.";
}

export async function signIn(_: AuthState, formData: FormData): Promise<AuthState> {
  const parsed = credentialsSchema.safeParse({
    email: formData.get("email"),
    password: formData.get("password"),
  });
  if (!parsed.success || !(await isAuthorizedEmail(parsed.data.email)))
    return { error: "Use an authorized email and an 8+ character password." };
  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword(parsed.data);
  if (error) return { error: "We couldn't sign you in with those details." };
  redirect("/scout/match");
}

export async function signUp(_: AuthState, formData: FormData): Promise<AuthState> {
  const parsed = signupSchema.safeParse({
    email: formData.get("email"),
    password: formData.get("password"),
    firstName: formData.get("firstName"),
    lastName: formData.get("lastName"),
  });
  if (!parsed.success || !(await isAuthorizedEmail(parsed.data.email)))
    return { error: "Enter your first and last name, an authorized email, and an 8+ character password." };
  const site = emailLinkOrigin();
  if ("error" in site) return { error: site.error };
  const origin = site.origin;
  const supabase = await createClient();
  const { data, error } = await supabase.auth.signUp({
    email: parsed.data.email,
    password: parsed.data.password,
    options: {
      emailRedirectTo: `${origin}/auth/callback`,
      data: {
        first_name: parsed.data.firstName,
        last_name: parsed.data.lastName,
        display_name: `${parsed.data.firstName} ${parsed.data.lastName}`,
      },
    },
  });
  if (error) return { error: "We couldn't create that account. Try a different email." };
  if (data.user?.identities?.length === 0)
    return { message: await existingAccountMessage(parsed.data.email) };
  return { message: "Check your inbox to confirm your account, then sign in." };
}

export async function requestPasswordReset(_: AuthState, formData: FormData): Promise<AuthState> {
  const email = z.string().trim().email().toLowerCase().safeParse(formData.get("email"));
  if (!email.success || !(await isAuthorizedEmail(email.data)))
    return { error: "Enter an authorized email first." };
  const site = emailLinkOrigin();
  if ("error" in site) return { error: site.error };
  const origin = site.origin;
  const supabase = await createClient();
  const { error } = await supabase.auth.resetPasswordForEmail(email.data, {
    redirectTo: `${origin}/auth/callback?next=/auth/reset-password`,
  });
  if (error) return { error: "We couldn't start password recovery. Please try again." };
  return { message: "If an account exists for that email, a password-reset link is on its way." };
}
