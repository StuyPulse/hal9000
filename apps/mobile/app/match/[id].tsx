import { seasonForEvent } from "@wildcard/shared/src/seasons";
import React from "react";
import { useApp } from "../../src/core/context";
import { SeasonMatchForm } from "../../src/components/scouting-blocks/match-forms";

/** Match scouting route: shows the match form for the workspace event's season. */
export default function MatchCapture() {
  const { bundle } = useApp();
  return <SeasonMatchForm seasonId={seasonForEvent(bundle?.event).id} />;
}
