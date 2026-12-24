"use client";

import { ChevronLeft } from "lucide-react";
import { usePathname, useRouter } from "next/navigation";
import { useEffect } from "react";

// Pages this tab has shown since the app loaded. Lives in memory, so a fresh tab or reload starts over.
const visited = new Set<string>();

export function BackButton() {
  const router = useRouter();
  const pathname = usePathname();
  useEffect(() => {
    visited.add(pathname);
  }, [pathname]);
  // Home is the top of the app; there is nowhere to go back to.
  if (pathname === "/dashboard") return null;
  // Only step back through history once this tab has moved between app pages;
  // otherwise Back would leave HAL9000 (or land on a blank tab), so go Home instead.
  const goBack = () => {
    if ([...visited].some((path) => path !== pathname)) router.back();
    else router.push("/dashboard");
  };
  return (
    <button type="button" className="back-button" onClick={goBack} aria-label="Go back">
      <ChevronLeft size={18} aria-hidden="true" />
    </button>
  );
}
