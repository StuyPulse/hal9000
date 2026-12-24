import { activeExtraQuestions, seasonForEvent } from "@wildcard/shared/src/seasons";
import type { EventBundle, Viewer } from "./types";

export type ReadinessCheck = {
  label: string;
  detail: string;
  /** todo: fix this before trusting the phone offline. note: worth knowing, scouting still works. */
  state: "ok" | "todo" | "note";
};

/** An event package older than this has probably missed schedule or assignment changes. */
const STALE_HOURS = 12;
const count = (number: number, word: string) => `${number} ${word}${number === 1 ? "" : "s"}`;

/** What this phone needs before it can scout a whole event with no connection. */
export function readinessChecks({
  bundle,
  viewer,
  signing,
  now = Date.now(),
}: {
  bundle: EventBundle | null;
  viewer: Pick<Viewer, "userId" | "demo">;
  /** Whether QR reports from this phone can be signed; null where signing does not apply. */
  signing: boolean | null;
  now?: number;
}): ReadinessCheck[] {
  if (!bundle || !bundle.teams.length)
    return [
      { label: "Event", detail: "Download an event above while you have a connection.", state: "todo" },
    ];
  const hours = (now - Date.parse(bundle.downloadedAt)) / 3_600_000;
  const mine = bundle.assignments.filter(
    (item) => item.scout_user_id === viewer.userId && item.status !== "complete",
  ).length;
  const year = seasonForEvent(bundle.event).year;
  const extra = (["match", "pit", "pre_scout"] as const).reduce(
    (total, kind) => total + activeExtraQuestions(bundle.forms, kind, year).length,
    0,
  );
  return [
    // The practice event never changes, so it cannot go stale.
    hours > STALE_HOURS && !viewer.demo
      ? {
          label: "Event",
          detail: `Downloaded ${hours < 48 ? count(Math.round(hours), "hour") : count(Math.round(hours / 24), "day")} ago. Refresh it to get the latest schedule.`,
          state: "todo",
        }
      : {
          label: "Event",
          detail: `${count(bundle.teams.length, "team")} on this device`,
          state: "ok",
        },
    bundle.matches.length
      ? {
          label: "Schedule",
          detail: count(bundle.matches.length, "match").replace("matchs", "matches"),
          state: "ok",
        }
      : {
          label: "Schedule",
          detail: "Not posted yet. You can still scout with a blank form.",
          state: "note",
        },
    mine
      ? { label: "Your assignments", detail: `${mine} to do`, state: "ok" }
      : { label: "Your assignments", detail: "None right now", state: "note" },
    {
      label: "Forms",
      detail: `Match, pit and pre-scout${extra ? `, with ${count(extra, "extra question")}` : ""}`,
      state: "ok",
    },
    ...(signing === null
      ? []
      : [
          signing
            ? ({ label: "QR sharing", detail: "This device signs its reports", state: "ok" } as const)
            : ({
                label: "QR sharing",
                detail: "Register this device below so a master can check who sent each report.",
                state: "todo",
              } as const),
        ]),
  ];
}

export const isOfflineReady = (checks: readonly ReadinessCheck[]) =>
  checks.every((check) => check.state !== "todo");
