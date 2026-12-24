"use client";

import { useEffect } from "react";
import { savePagesForOffline } from "@/lib/offline-pages";

/** Saves these pages on the device while the visitor is online. */
export function ScheduleOfflineCache({ path, paths = [] }: { path?: string; paths?: string[] }) {
  const key = [...(path ? [path] : []), ...paths].join("\n");
  useEffect(() => {
    let cancelled = false;
    void savePagesForOffline(key.split("\n").filter(Boolean), () => cancelled);
    return () => {
      cancelled = true;
    };
  }, [key]);
  return null;
}
