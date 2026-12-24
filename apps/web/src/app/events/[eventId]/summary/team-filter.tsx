"use client";

import { createContext, useContext, useState, type ReactNode } from "react";

/** One team filter shared by the Data table and the Pre-scout sheet, so both show the same teams. */
const TeamFilterContext = createContext<[string, (value: string) => void] | null>(null);

export function TeamFilterProvider({ children }: { children: ReactNode }) {
  const state = useState("");
  return <TeamFilterContext.Provider value={state}>{children}</TeamFilterContext.Provider>;
}

export function useTeamFilter(): [string, (value: string) => void] {
  const shared = useContext(TeamFilterContext);
  const local = useState("");
  return shared ?? local;
}

export const matchesTeamFilter = (filter: string, ...parts: (string | number)[]) =>
  parts.join(" ").toLowerCase().includes(filter.trim().toLowerCase());
