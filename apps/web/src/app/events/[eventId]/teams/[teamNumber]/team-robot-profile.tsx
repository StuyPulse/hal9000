"use client";

import { useState } from "react";
import { AppSelect } from "@/components/app-select";
import { DRIVETRAINS } from "@wildcard/shared/src/seasons";
import { saveTeamRobotProfile } from "@/lib/team-robot-profile-actions";

const choices = (values: readonly string[]) =>
  ["", ...values].map((value) => ({ value, label: value || "Unknown" }));
const drivetrainOptions = choices(DRIVETRAINS);

export function TeamRobotProfile({
  mechanism,
  eventId,
  eventKey,
  teamId,
  teamNumber,
  drivetrainType,
  shooterType,
}: {
  mechanism: { label: string; options: readonly string[] };
  eventId: string;
  eventKey: string;
  teamId: string;
  teamNumber: number;
  drivetrainType: string | null;
  shooterType: string | null;
}) {
  const [drivetrain, setDrivetrain] = useState(drivetrainType ?? "");
  const [mechanismType, setMechanismType] = useState(shooterType ?? "");
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");
  const [messageIsError, setMessageIsError] = useState(false);

  async function save(nextDrivetrain: string, nextMechanism: string) {
    const previous = { drivetrain, mechanismType };
    setDrivetrain(nextDrivetrain);
    setMechanismType(nextMechanism);
    setSaving(true);
    setMessage("");
    setMessageIsError(false);
    const result = await saveTeamRobotProfile({
      eventId,
      eventKey,
      teamId,
      teamNumber,
      drivetrainType: nextDrivetrain as "" | (typeof DRIVETRAINS)[number],
      shooterType: nextMechanism,
    });
    if (result.error) {
      setDrivetrain(previous.drivetrain);
      setMechanismType(previous.mechanismType);
      setMessage(result.error);
    } else setMessage("Robot profile saved.");
    setMessageIsError(Boolean(result.error));
    setSaving(false);
  }

  return (
    <section className="card st-robot">
      <div className="st-card-head">
        <h2>Robot</h2>
        {saving && <span className="st-sub">Saving…</span>}
      </div>
      <div className="st-robot-fields">
        <div className="field">
          <label htmlFor="team-drivetrain">Drivetrain</label>
          <AppSelect
            id="team-drivetrain"
            ariaLabel="Drivetrain"
            value={drivetrain}
            disabled={saving}
            options={drivetrainOptions}
            onValueChange={(value) => void save(value, mechanismType)}
          />
        </div>
        <div className="field">
          <label htmlFor="team-mechanism">{mechanism.label}</label>
          <AppSelect
            id="team-mechanism"
            ariaLabel={mechanism.label}
            value={mechanismType}
            disabled={saving}
            options={choices(mechanism.options)}
            onValueChange={(value) => void save(drivetrain, value)}
          />
        </div>
      </div>
      {message && (
        <p
          role={messageIsError ? "alert" : "status"}
          className={messageIsError ? "error st-msg" : "trend st-msg"}
        >
          {message}
        </p>
      )}
    </section>
  );
}
