"use client";

import { teamNumberLabel } from "@/lib/tba-team-identity";

import { useState } from "react";
import type { ExtraQuestion } from "@wildcard/shared/src/seasons";
import { PitPhotoUpload } from "@/components/pit-photo-upload";
import { ManualScouting } from "../manual/manual-scouting";

type Team = { id: string; number: number; displayNumber?: string; name: string };
type Tab = "coverage" | "scouting";

export function PitScoutingTabs({
  seasonId,
  extraQuestions,
  eventId,
  organizationId,
  scoutUserId,
  teams,
  missing,
  photographed,
  scoutedTeamIds,
  editingEntryId,
  initialTeamId,
  initialPayload,
  returnTo,
}: {
  seasonId: string;
  extraQuestions: ExtraQuestion[];
  eventId: string;
  organizationId: string;
  scoutUserId: string;
  teams: Team[];
  missing: Team[];
  photographed: number;
  scoutedTeamIds: string[];
  editingEntryId?: string;
  initialTeamId?: string;
  initialPayload?: Record<string, unknown>;
  returnTo?: string;
}) {
  const [activeTab, setActiveTab] = useState<Tab>("scouting");
  const [photoTeamId, setPhotoTeamId] = useState("");
  const showPhotoUpload = (teamId: string) => {
    setPhotoTeamId(teamId);
    setActiveTab("coverage");
    requestAnimationFrame(() =>
      document.getElementById("pit-photo-upload")?.scrollIntoView({ behavior: "smooth", block: "start" }),
    );
  };
  const tabs: { id: Tab; label: string }[] = [
    { id: "scouting", label: "Pit form" },
    { id: "coverage", label: "Photos" },
  ];
  const percent = teams.length ? Math.round((photographed / teams.length) * 100) : 0;

  return (
    <section className="sc-pit">
      <div className="sc-seg" role="tablist" aria-label="Pit scouting sections">
        {tabs.map((tab) => (
          <button
            key={tab.id}
            id={`pit-tab-${tab.id}`}
            type="button"
            role="tab"
            aria-selected={activeTab === tab.id}
            aria-controls={`pit-panel-${tab.id}`}
            className={activeTab === tab.id ? "on" : ""}
            onClick={() => setActiveTab(tab.id)}
          >
            {tab.label}
            {tab.id === "coverage" && missing.length > 0 && (
              <span className="sc-count" aria-label={`${missing.length} teams need a photo`}>
                {missing.length}
              </span>
            )}
          </button>
        ))}
      </div>
      <div
        id="pit-panel-scouting"
        role="tabpanel"
        aria-labelledby="pit-tab-scouting"
        hidden={activeTab !== "scouting"}
      >
        <ManualScouting
          seasonId={seasonId}
          extraQuestions={extraQuestions}
          eventId={eventId}
          organizationId={organizationId}
          scoutUserId={scoutUserId}
          teams={teams}
          type="pit"
          markedTeamIds={scoutedTeamIds}
          editingEntryId={editingEntryId}
          initialTeamId={initialTeamId}
          initialPayload={initialPayload}
          returnTo={returnTo}
        />
      </div>
      <div
        id="pit-panel-coverage"
        role="tabpanel"
        aria-labelledby="pit-tab-coverage"
        hidden={activeTab !== "coverage"}
      >
        <div className="sc-photo-layout">
          <section className="sc-panel sc-coverage">
            <div className="sc-coverage-top">
              <div>
                <div className="stat-label">Teams with a pit photo</div>
                <div className="sc-coverage-value">
                  <b>{photographed}</b>
                  <span>/ {teams.length}</span>
                </div>
              </div>
              {missing.length ? (
                <span className="tag pending">{missing.length} to go</span>
              ) : (
                <span className="tag complete">All done</span>
              )}
            </div>
            <div
              className="sc-progress"
              role="progressbar"
              aria-label="Pit photo coverage"
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={percent}
            >
              <span style={{ width: `${percent}%` }} />
            </div>
            {missing.length ? (
              <>
                <p className="sc-subtle">Still need a photo. Tap one to upload.</p>
                <div className="sc-chip-grid">
                  {missing.map((team) => (
                    <button
                      type="button"
                      key={team.id}
                      className={photoTeamId === team.id ? "on" : ""}
                      aria-label={`Upload photos for ${teamNumberLabel(team)}, ${team.name}`}
                      onClick={() => showPhotoUpload(team.id)}
                    >
                      <b>{teamNumberLabel(team)}</b>
                      <small>{team.name}</small>
                    </button>
                  ))}
                </div>
              </>
            ) : (
              <p className="sc-subtle" role="status">
                Every team has a pit photo.
              </p>
            )}
          </section>
          <PitPhotoUpload
            eventId={eventId}
            organizationId={organizationId}
            scoutUserId={scoutUserId}
            teams={teams}
            selectedTeamId={photoTeamId}
            onSelectedTeamChange={setPhotoTeamId}
          />
        </div>
      </div>
    </section>
  );
}
