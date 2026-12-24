"use client";

import type { ActionState } from "@/lib/admin/shared";

export const initial: ActionState = {};

export function Message({ state }: { state: ActionState }) {
  return state.error ? (
    <p className="error">{state.error}</p>
  ) : state.success ? (
    <p className="trend">{state.success}</p>
  ) : null;
}
