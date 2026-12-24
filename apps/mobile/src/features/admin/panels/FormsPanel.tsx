import React from "react";
import { seasonForEvent } from "@wildcard/shared/src/seasons";
import { FormBuilder } from "../FormBuilder";
import type { AdminToolsState } from "../useAdminTools";

export function FormsPanel({ tools }: { tools: AdminToolsState }) {
  const { bundle, theme, busy, publish } = tools;
  return (
    <FormBuilder
      theme={theme}
      forms={bundle.forms}
      gameYear={seasonForEvent(bundle.event).year}
      busy={busy}
      onPublish={publish}
    />
  );
}
