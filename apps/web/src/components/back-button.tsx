"use client";

import { ChevronLeft } from "lucide-react";
import { usePathname, useRouter } from "next/navigation";

export function BackButton() {
  const router = useRouter();
  const pathname = usePathname();
  // Home is the top of the app; there is nowhere to go back to.
  if (pathname === "/dashboard") return null;
  return <button type="button" className="back-button" onClick={() => window.history.length > 1 ? router.back() : router.push("/dashboard")} aria-label="Go back"><ChevronLeft size={18} aria-hidden="true"/></button>;
}
