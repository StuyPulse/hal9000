"use server";
import { createClient } from "@/lib/supabase/server";
import { isAuthorizedEmail } from "@/lib/auth/authorized-email-server";

/** Same gate as the OAuth callback: a confirmed session must belong to an authorized email. */
export async function verifyConfirmedSession(): Promise<{ ok: boolean }> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (user?.email && (await isAuthorizedEmail(user.email))) return { ok: true };
  await supabase.auth.signOut({ scope: "local" });
  return { ok: false };
}
