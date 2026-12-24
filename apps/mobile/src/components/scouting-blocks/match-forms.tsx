import React from "react";
import { CURRENT_SEASON } from "@wildcard/shared/src/seasons";
import { RebuiltMatchForm } from "./rebuilt-2026/RebuiltMatchForm";

/**
 * Season ids that have a match form. Add a season here and a case below when
 * its season module is added; old seasons stay so archived reports still edit.
 */
const SEASONS_WITH_FORMS = ["rebuilt-2026"] as const;
type FormSeasonId = (typeof SEASONS_WITH_FORMS)[number];

/** The season whose form to show; an unknown season gets the current season's form. */
export function matchFormSeason(seasonId: string | null | undefined): FormSeasonId {
  const known = (value: string | null | undefined): value is FormSeasonId =>
    SEASONS_WITH_FORMS.includes(value as FormSeasonId);
  return known(seasonId)
    ? seasonId
    : known(CURRENT_SEASON.id)
      ? CURRENT_SEASON.id
      : SEASONS_WITH_FORMS[SEASONS_WITH_FORMS.length - 1];
}

/** The match scouting form for a season. The route passes seasonForEvent(bundle.event).id. */
export function SeasonMatchForm({ seasonId }: { seasonId: string | null | undefined }) {
  switch (matchFormSeason(seasonId)) {
    case "rebuilt-2026":
    default:
      return <RebuiltMatchForm />;
  }
}
