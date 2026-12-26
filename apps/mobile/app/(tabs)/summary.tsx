import React from "react";
import { TabFrame } from "../../src/components/TabFrame";
import { StrategyScreen } from "../../src/features/strategy/StrategyScreen";

export default function SummaryTab() {
  return (
    <TabFrame>
      <StrategyScreen mode="summary" title="Data" />
    </TabFrame>
  );
}
