"use client";

import { LogOut } from "lucide-react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";

export function SignOutButton() {
  const router = useRouter();
  async function signOut() {
    navigator.serviceWorker?.controller?.postMessage({ type: "hal9000:clear-private-caches" });
    await createClient().auth.signOut({ scope: "local" });
    router.replace("/auth/login");
    router.refresh();
  }
  return (
    <button type="button" className="nav-item sign-out" onClick={signOut}>
      <LogOut size={18} />
      <span>Sign out</span>
    </button>
  );
}
