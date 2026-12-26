"use client";

import { useEffect, useRef, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { confirmDestination, confirmFailureCode, parseConfirmLink } from "@/lib/auth/confirm-link";
import { verifyConfirmedSession } from "./actions";
import { AuthFrame } from "@/components/auth-frame";

// Admin invites put their session in the URL fragment, which never reaches the
// server, so this page finishes the sign-in in the browser. /auth/callback
// forwards here when it receives no ?code=, and browsers keep the fragment.
export default function ConfirmPage() {
  const [status, setStatus] = useState("Confirming your link…");
  const started = useRef(false);
  useEffect(() => {
    if (started.current) return;
    started.current = true;
    const link = parseConfirmLink(window.location.hash, window.location.search);
    // Remove one-time tokens from the address bar and history before doing anything else.
    window.history.replaceState(null, "", window.location.pathname);
    const fail = () => window.location.replace(`/auth/login?error=${confirmFailureCode(link.type)}`);
    (async () => {
      if (link.kind === "invalid") return fail();
      const supabase = createClient();
      const { error } =
        link.kind === "session"
          ? await supabase.auth.setSession({
              access_token: link.accessToken,
              refresh_token: link.refreshToken,
            })
          : await supabase.auth.verifyOtp({ token_hash: link.tokenHash, type: link.type });
      if (error) return fail();
      setStatus("Checking account access…");
      const { ok } = await verifyConfirmedSession().catch(() => ({ ok: false }));
      if (!ok) {
        await supabase.auth.signOut({ scope: "local" });
        return window.location.replace("/auth/login?error=unauthorized_account");
      }
      window.location.replace(confirmDestination(link.type));
    })().catch(fail);
  }, []);
  return (
    <AuthFrame legal={false}>
      <div className="auth-card auth-form auth-status" role="status" aria-live="polite">
        <span className="auth-spinner" aria-hidden="true" />
        <div className="auth-form-head">
          <h1>One moment</h1>
          <p>{status}</p>
        </div>
      </div>
    </AuthFrame>
  );
}
