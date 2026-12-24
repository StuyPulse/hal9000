import React from "react";
import { FormBuilder } from "../FormBuilder";
import type { AdminToolsState } from "../useAdminTools";

export function FormsPanel({ tools }: { tools: AdminToolsState }) {
  const { bundle, theme, busy, publish } = tools;
  return <FormBuilder theme={theme} forms={bundle.forms} busy={busy} onPublish={publish} />;
}
