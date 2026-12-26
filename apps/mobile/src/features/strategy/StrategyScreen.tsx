import React from "react";
import { useFeatureApp } from "../common";
import { useAnalysis } from "./analysis";
import { NoEvent } from "./shared";
import { CompareView } from "./CompareView";
import { PicklistView } from "./PicklistView";
import { MatchStrategyView } from "./MatchStrategyView";
import { SummaryView } from "./SummaryView";

export function StrategyScreen({
  mode,
  title,
}: {
  mode: "summary" | "compare" | "picklist" | "strategy";
  title?: string;
}) {
  const { theme } = useFeatureApp();
  const analysis = useAnalysis();
  if (!analysis) return <NoEvent theme={theme} />;
  if (mode === "compare") return <CompareView analysis={analysis} theme={theme} />;
  if (mode === "picklist") return <PicklistView analysis={analysis} theme={theme} />;
  if (mode === "strategy")
    return (
      <MatchStrategyView
        key={`${analysis.bundle.scope}:${analysis.bundle.event.id}`}
        analysis={analysis}
        theme={theme}
      />
    );
  return <SummaryView analysis={analysis} theme={theme} title={title} />;
}
