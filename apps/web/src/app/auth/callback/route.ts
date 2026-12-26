import { createServerClient } from "@supabase/ssr";
import type { NextRequest } from "next/server";
import { isAuthorizedEmail } from "@/lib/auth/authorized-email-server";
import { authRedirect } from "@/lib/auth/redirect-response";
import type { LoginErrorCode } from "@/lib/auth/login-errors";
export async function GET(request: NextRequest) {
  const code = request.nextUrl.searchParams.get("code");
  const next = request.nextUrl.searchParams.get("next");
  const isReset = next === "/auth/reset-password";
  const failure = (fallback: LoginErrorCode): LoginErrorCode => (isReset ? "reset_link_invalid" : fallback);
  if (!code) {
    if (request.nextUrl.searchParams.has("error"))
      return authRedirect(request, "/auth/login", undefined, failure("oauth_failed"));
    // Implicit-flow links (admin invites, older emails) carry their tokens in the URL
    // fragment, which the server never sees. Browsers keep the fragment across this
    // redirect, so the client confirm page can finish the sign-in.
    return authRedirect(request, "/auth/confirm");
  }
  const response = authRedirect(request, isReset ? next : "/scout/match");
  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
    {
      cookies: {
        getAll: () => request.cookies.getAll(),
        setAll: (items) =>
          items.forEach(({ name, value, options }) => response.cookies.set(name, value, options)),
      },
    },
  );
  const { error } = await supabase.auth.exchangeCodeForSession(code);
  if (error) {
    return authRedirect(request, "/auth/login", response, failure("oauth_failed"));
  }
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user?.email || !(await isAuthorizedEmail(user.email))) {
    await supabase.auth.signOut({ scope: "local" });
    return authRedirect(request, "/auth/login", response, "unauthorized_account");
  }
  return response;
}
