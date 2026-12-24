"use client";

import Link from "next/link";
import { useMemo, useSyncExternalStore } from "react";
import type { ExtraQuestion } from "@wildcard/shared/src/seasons";
import { SeasonMatchForm } from "@/components/scouting-blocks/match-forms";
import { chooseAnyMatch, type AnyMatchData } from "@/lib/any-match-form";

const noChanges = () => () => undefined;

/** Reads the robot and match from the address, so one saved page covers the whole event offline. */
export function AnyMatchForm({
  data,
  ...form
}: {
  data: AnyMatchData;
  seasonId: string;
  extraQuestions: ExtraQuestion[];
  eventId: string;
  organizationId: string;
  scoutUserId: string;
}) {
  const search = useSyncExternalStore(
    noChanges,
    () => window.location.search,
    () => null,
  );
  const choice = useMemo(() => (search === null ? null : chooseAnyMatch(search, data)), [search, data]);
  if (search === null) return null;
  if (!choice)
    return (
      <section className="card adm-empty">
        <h2>No robot chosen yet</h2>
        <p className="muted">Choose a match and the robot you are scouting.</p>
        <Link className="button" href="/scout/match">
          Pick a robot
        </Link>
      </section>
    );
  const team = data.teams.find((item) => item.id === choice.teamId)!;
  const others = choice.otherTeamIds.map((id) => {
    const other = data.teams.find((item) => item.id === id);
    return {
      id,
      number: other?.number ?? 0,
      displayNumber: other?.displayNumber,
      alliance: choice.matchId
        ? choice.alliance === "red"
          ? ("blue" as const)
          : ("red" as const)
        : ("manual" as const),
    };
  });
  return (
    <>
      <div className={`sc-any-head ${choice.alliance}`}>
        <h2>
          {team.displayNumber} · {team.name}
        </h2>
        <p>{choice.heading}</p>
      </div>
      <SeasonMatchForm
        {...form}
        mayBeOutdated
        matchId={choice.matchId}
        teamId={choice.teamId}
        assignmentId={choice.assignmentId}
        alliance={choice.alliance}
        otherTeams={others}
        manualMatch={choice.manualMatch}
        manualTeams={choice.manualMatch ? data.teams : undefined}
      />
    </>
  );
}
