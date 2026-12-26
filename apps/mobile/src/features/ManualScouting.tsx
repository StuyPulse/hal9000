import {
  EXTRA_ANSWERS_KEY,
  activeExtraQuestions,
  extraAnswerText,
  finishExtraAnswers,
  missingExtraAnswers,
  readExtraAnswers,
  seasonForEvent,
} from "@wildcard/shared/src/seasons";
import { ExtraQuestions } from "../components/scouting-blocks/ExtraQuestions";
import { FIELD_ART } from "../components/scouting-blocks/StartingSpotMap";
import { friendlyError } from "../core/friendly-error";
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { BackHandler, Image, View } from "react-native";
import { Text } from "../components/AppText";
import { shortDateTime } from "../core/format-date";
import { useRouter } from "expo-router";
import { PhotoSubmissionQueue } from "../components/PhotoSubmissionQueue";
import { SvgXml } from "react-native-svg";
import type { LocalSubmission, Payload } from "../core/types";
import { Button, Card, Choice, Input, List, ListRow, Section, TeamTag } from "../components/ui";
import { AutoPathCanvas } from "./AutoPathCanvas";
import { Badge, Notice, Screen, Stepper, TeamPicker, useFeatureApp } from "./common";
import { prescoutBlocked, prescoutCoordination } from "./stats";
import {
  findManualField,
  manualSections,
  type ManualField,
  type ManualTextField,
} from "@wildcard/shared/src/seasons/manual-form-types";
import {
  MANUAL_TITLES,
  joinPayload,
  lengthSpec,
  parseMulti,
  perimeterOf,
  reviewRows,
  setDimensions,
  splitPayload,
  toggleMulti,
  unknownKeys,
  validateManual,
  mergeManualPayload,
  widthSpec,
  type ManualKind,
} from "./manualFields";

type Step = "form" | "review" | "done";
const AUTOSAVE_MS = 700;

/** Pit scouting and pre-scouting, rendered from the season's shared form definition (same as the website). */
export function ManualScoutingScreen({ kind, entryId }: { kind: ManualKind; entryId?: string }) {
  const app = useFeatureApp();
  const { theme, bundle, viewer, records } = app;
  const season = seasonForEvent(bundle?.event);
  const form = season.manualForms[kind];
  const extraQuestions = useMemo(
    () => activeExtraQuestions(bundle?.forms ?? [], kind, season.year),
    [bundle?.forms, kind, season.year],
  );
  const fieldArt = FIELD_ART[season.fieldArt.file];
  const router = useRouter();

  const [teamId, setTeamId] = useState<string | null>(null);
  const [fields, setFields] = useState<Record<string, string>>({});
  const [extras, setExtras] = useState<Payload>({});
  const [step, setStep] = useState<Step>("form");
  const [recordId, setRecordId] = useState<string | null>(null);
  const [savedAt, setSavedAt] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [drawing, setDrawing] = useState(false);
  // Kept here because the canvas is rebuilt when the first line creates the draft.
  const [drawingOn, setDrawingOn] = useState(false);
  const [photoTeamId, setPhotoTeamId] = useState<string | null>(null);
  const [photoMessage, setPhotoMessage] = useState<{ text: string; error: boolean } | null>(null);

  // Latest values for the debounced writer; state alone would be stale inside timers.
  const latest = useRef({ teamId, fields, extras });
  latest.current = { teamId, fields, extras };
  const recordIdRef = useRef<string | null>(null);
  const creating = useRef<Promise<string> | null>(null);
  const dirty = useRef(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const loadedEntry = useRef<string | null>(null);
  const basePayload = useRef<Payload>({});

  const title = MANUAL_TITLES[kind];
  const eventId = bundle?.event.id;
  const privileged =
    viewer?.role === "admin" || viewer?.role === "developer" || viewer?.role === "global_scout";

  const adoptRecord = useCallback((record: LocalSubmission) => {
    const split = splitPayload(record.entry.payload);
    basePayload.current = record.entry.payload;
    recordIdRef.current = record.entry.id;
    creating.current = Promise.resolve(record.entry.id);
    setRecordId(record.entry.id);
    setDrawingOn(false);
    setTeamId(record.entry.team_id);
    setPhotoTeamId(record.entry.team_id);
    setFields(split.fields);
    setExtras(split.extras);
    dirty.current = false;
    setSavedAt(
      new Date(record.changedAt).toLocaleTimeString([], {
        hour: "numeric",
        minute: "2-digit",
        second: "2-digit",
      }),
    );
  }, []);

  useEffect(() => {
    if (!entryId || loadedEntry.current === entryId) return;
    const found = records.find((record) => record.entry.id === entryId && record.entry.entry_type === kind);
    if (found) {
      loadedEntry.current = entryId;
      adoptRecord(found);
    }
  }, [entryId, records, kind, adoptRecord]);

  const persist = useCallback(
    async (finalize: boolean) => {
      const { teamId: team, fields: current, extras } = latest.current;
      if (!team) return null;
      const other = finalize
        ? {
            ...extras,
            [EXTRA_ANSWERS_KEY]: finishExtraAnswers(extraQuestions, readExtraAnswers(extras), {
              newReport: !entryId,
            }),
          }
        : extras;
      const payload = joinPayload(current, other);
      try {
        if (!recordIdRef.current) {
          // createDraft returns an existing own draft for this team. Keep its saved fields as the base
          // so starting a fresh form never silently erases earlier work.
          const existing = app.records.find(
            (item) =>
              item.origin === "own" &&
              item.entry.scout_user_id === app.viewer?.userId &&
              item.entry.entry_type === kind &&
              item.entry.team_id === team &&
              item.entry.event_id === eventId &&
              item.entry.status === "draft",
          );
          const base = existing
            ? joinPayload(
                { ...splitPayload(existing.entry.payload).fields, ...current },
                { ...splitPayload(existing.entry.payload).extras, ...other },
              )
            : payload;
          creating.current ??= app.createDraft(kind, team, null, null, base).then((created) => {
            basePayload.current = created.entry.payload;
            recordIdRef.current = created.entry.id;
            setRecordId(created.entry.id);
            return created.entry.id;
          });
        }
        const id = await creating.current!;
        const next = mergeManualPayload(basePayload.current, current, other);
        await app.saveDraft(id, next, finalize);
        basePayload.current = next;
        dirty.current = false;
        setSaveError(null);
        setSavedAt(
          new Date().toLocaleTimeString([], { hour: "numeric", minute: "2-digit", second: "2-digit" }),
        );
        return id;
      } catch (error) {
        creating.current = recordIdRef.current ? creating.current : null;
        setSaveError(friendlyError(error, "Could not save on this device."));
        return null;
      }
    },
    [app, kind, extraQuestions, entryId],
  );

  // Autosave: every edit is written through the context to local storage after a short pause.
  // The context object may change identity on every render, so timers go through a ref.
  const persistRef = useRef(persist);
  persistRef.current = persist;
  const schedule = useCallback(() => {
    dirty.current = true;
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => {
      void persistRef.current(false);
    }, AUTOSAVE_MS);
  }, []);
  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current);
      if (dirty.current) void persistRef.current(false);
    },
    [],
  );

  const setField = (id: string, value: string) => {
    setFields((current) => ({ ...current, [id]: value }));
    schedule();
  };
  const patchFields = (next: Record<string, string>) => {
    setFields(next);
    schedule();
  };

  const markedTeamIds = useMemo(() => {
    const submitted = new Set<string>();
    for (const entry of bundle?.entries ?? [])
      if (entry.entry_type === kind && entry.status === "submitted" && entry.event_id === eventId)
        submitted.add(entry.team_id);
    for (const record of records)
      if (
        record.entry.entry_type === kind &&
        record.entry.status === "submitted" &&
        record.entry.event_id === eventId
      )
        submitted.add(record.entry.team_id);
    return [...submitted];
  }, [bundle?.entries, records, kind, eventId]);

  const drafts = useMemo(
    () =>
      records.filter(
        (record) =>
          record.entry.entry_type === kind &&
          record.entry.event_id === eventId &&
          record.entry.status === "draft" &&
          record.origin === "own" &&
          record.entry.scout_user_id === viewer?.userId &&
          record.entry.id !== recordId,
      ),
    [records, kind, eventId, recordId, viewer?.userId],
  );
  const chooseTeam = (id: string) => {
    const existing = drafts.find((item) => item.entry.team_id === id);
    if (existing) adoptRecord(existing);
    else {
      setTeamId(id);
      setPhotoTeamId(id);
    }
  };

  const photoCoverage = useMemo(() => {
    const photographed = new Set<string>();
    for (const photo of bundle?.photos ?? []) if (photo.event_id === eventId) photographed.add(photo.team_id);
    for (const photo of app.photos) if (photo.event_id === eventId) photographed.add(photo.team_id);
    return photographed;
  }, [bundle?.photos, app.photos, eventId]);

  // Android Back on the review step returns to editing, like the "Back to edit" button.
  useEffect(() => {
    if (step !== "review") return;
    const sub = BackHandler.addEventListener("hardwareBackPress", () => {
      setStep("form");
      return true;
    });
    return () => sub.remove();
  }, [step]);

  const missingEntry =
    Boolean(entryId) && !loadedEntry.current && !records.some((item) => item.entry.id === entryId);
  if (bundle && viewer && missingEntry) {
    return (
      <Screen theme={theme}>
        <Notice theme={theme} tone="warning">
          Edit this report on the phone that made it, or on the website.
        </Notice>
      </Screen>
    );
  }
  if (!bundle || !viewer) {
    return (
      <Screen theme={theme}>
        <Notice theme={theme} tone="warning">
          Download the active event before filling out {title.toLowerCase()} reports.
        </Notice>
      </Screen>
    );
  }

  const teamName = (id: string) => {
    const team = bundle.teams.find((item) => item.id === id);
    return team ? `${team.displayNumber} · ${team.name}` : "Unknown team";
  };
  const validation = validateManual(kind, teamId, fields, form);
  const missingExtra = missingExtraAnswers(extraQuestions, readExtraAnswers(extras));
  if (missingExtra && teamId) validation.errors.push(missingExtra);
  const rows = [
    ...reviewRows(kind, fields, form),
    ...finishExtraAnswers(extraQuestions, readExtraAnswers(extras), { newReport: !entryId }).map(
      (answer) => ({ id: answer.id, label: answer.label, value: extraAnswerText(answer) }),
    ),
  ];
  const drawingField = findManualField(form, "drawing");
  const unknown = unknownKeys(kind, joinPayload(fields, extras), form);
  const record = records.find((item) => item.entry.id === recordId);
  const editing = Boolean(entryId);
  const coordination = prescoutCoordination(bundle.prescoutAssignments, viewer.userId);
  const assignedHere = Boolean(teamId && coordination.mine.has(teamId));
  const preScoutBlocked =
    kind === "pre_scout" &&
    prescoutBlocked({
      privileged,
      teamId,
      eventActive: bundle.event.status === "active",
      eventTeamIds: bundle.teams.map((item) => item.id),
      assignedTeamIds: coordination.mine,
    });
  const preScoutNote = preScoutBlocked
    ? bundle.event.status !== "active"
      ? "This event is not the active event and this team is not assigned to you, so the server would reject the report. Ask an admin to assign the team or activate the event."
      : "This team is not registered to the active event and is not assigned to you, so the server would reject the report."
    : null;
  const blocked = validation.errors.length > 0 || preScoutBlocked;

  async function submit() {
    if (blocked || submitting) return;
    setSubmitting(true);
    if (timer.current) clearTimeout(timer.current);
    const id = await persist(true);
    setSubmitting(false);
    if (id) setStep("done");
  }

  async function startAnother() {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
    // Save the pending autosave first; a failed save keeps this report open with its error.
    if (dirty.current && latest.current.teamId && !(await persist(false))) return;
    recordIdRef.current = null;
    creating.current = null;
    dirty.current = false;
    loadedEntry.current = null;
    basePayload.current = {};
    setRecordId(null);
    setDrawingOn(false);
    setTeamId(null);
    setFields({});
    setExtras({});
    setSavedAt(null);
    setSaveError(null);
    setStep("form");
  }

  // ---- done ----
  if (step === "done") {
    return (
      <Screen theme={theme}>
        <Card theme={theme}>
          <Text accessibilityRole="header" style={{ color: theme.text, fontSize: 22, fontWeight: "700" }}>
            {editing ? "Changes saved" : `${title} saved`}
          </Text>
          <Text style={{ color: theme.muted, fontSize: 15, lineHeight: 22 }}>
            {teamId ? teamName(teamId) : ""}
          </Text>
          <Badge
            theme={theme}
            tone={
              record?.status === "synced" ? "success" : record?.status === "failed" ? "danger" : "warning"
            }
            text={
              record?.status === "synced"
                ? "Uploaded"
                : record?.status === "failed"
                  ? "Upload failed — will retry"
                  : "Saved on this device · waiting to upload"
            }
          />
          {record?.error ? (
            <Notice theme={theme} tone="danger">
              {record.error}
            </Notice>
          ) : null}
        </Card>
        {recordId ? (
          <Button
            theme={theme}
            title="View report"
            icon="check"
            onPress={() => router.push(`/submission/${recordId}` as never)}
          />
        ) : null}
        <Button
          theme={theme}
          secondary
          title={kind === "pit" ? "Scout another robot" : "Start another report"}
          onPress={() => void startAnother()}
        />
      </Screen>
    );
  }

  // ---- review ----
  if (step === "review") {
    return (
      <Screen
        theme={theme}
        footer={
          <>
            <Button
              theme={theme}
              title={submitting ? "Saving…" : editing ? "Save changes" : `Submit ${title.toLowerCase()}`}
              disabled={submitting || blocked}
              onPress={() => {
                void submit();
              }}
            />
            <Button theme={theme} secondary title="Back to edit" onPress={() => setStep("form")} />
          </>
        }
      >
        <Section theme={theme} title={`Review ${title.toLowerCase()}`}>
          <Card theme={theme}>
            <Text style={{ color: theme.text, fontSize: 18, fontWeight: "700" }}>
              {teamId ? teamName(teamId) : "No team"}
            </Text>
            {rows.map((row) => (
              <View key={row.id} style={{ gap: 2 }}>
                <Text style={{ color: theme.muted, fontSize: 13, fontWeight: "600" }}>{row.label}</Text>
                <Text
                  style={{ color: row.value === "Not recorded" ? theme.muted : theme.text, fontSize: 16 }}
                >
                  {row.value}
                </Text>
              </View>
            ))}
            {drawingField ? (
              <View style={{ gap: 6 }}>
                <Text style={{ color: theme.muted, fontSize: 13, fontWeight: "600" }}>
                  {drawingField.reviewLabel ?? drawingField.label}
                </Text>
                {fields[drawingField.id] ? (
                  <View
                    style={{
                      aspectRatio: 1380 / 674,
                      borderRadius: 12,
                      overflow: "hidden",
                      backgroundColor: theme.panel,
                    }}
                  >
                    <SvgXml xml={fields[drawingField.id]} width="100%" height="100%" />
                  </View>
                ) : (
                  <Text style={{ color: theme.muted }}>Not recorded</Text>
                )}
              </View>
            ) : null}
            {unknown.length ? (
              <Text style={{ color: theme.muted, fontSize: 13 }}>
                Also keeping fields this version does not show: {unknown.join(", ")}.
              </Text>
            ) : null}
          </Card>
        </Section>
        {validation.errors.map((message) => (
          <Notice key={message} theme={theme} tone="danger">
            {message}
          </Notice>
        ))}
        {validation.warnings.map((message) => (
          <Notice key={message} theme={theme} tone="warning">
            {message}
          </Notice>
        ))}
        {saveError ? (
          <Notice theme={theme} tone="danger">
            {saveError} Your edits are still on screen; try again.
          </Notice>
        ) : null}
      </Screen>
    );
  }

  // ---- form ----
  const textField = (field: ManualTextField) => (
    <View key={field.id}>
      <Input
        theme={theme}
        label={field.label}
        value={fields[field.id] ?? ""}
        onChangeText={(value) => setField(field.id, value)}
        placeholder={field.placeholder}
        multiline={field.kind === "multiline"}
        maxLength={field.maxLength}
      />
      {field.help ? <Text style={{ color: theme.muted, fontSize: 13 }}>{field.help}</Text> : null}
    </View>
  );
  const renderField = (field: ManualField) => {
    switch (field.kind) {
      case "text":
      case "multiline":
        return textField(field);
      case "number":
        if (field.input === "digits") {
          const digits = String(field.max).length;
          return (
            <Input
              key={field.id}
              theme={theme}
              label={field.label}
              value={fields[field.id] ?? ""}
              onChangeText={(value) => setField(field.id, value.replace(/\D/g, "").slice(0, digits))}
              keyboardType="number-pad"
              maxLength={digits}
              placeholder={field.placeholder}
            />
          );
        }
        return (
          <Stepper
            key={field.id}
            theme={theme}
            label={field.label}
            unit={field.unit ?? ""}
            hint={field.help}
            min={field.min}
            max={field.max}
            step={field.step}
            value={Number(fields[field.id] ?? 0)}
            emptyWhenZero
            onChange={(value) => setField(field.id, String(value))}
          />
        );
      case "choice":
        return (
          <React.Fragment key={field.id}>
            <Text style={{ color: theme.text, fontWeight: "600" }}>
              {field.unit ? `${field.label} (${field.unit})` : field.label}
            </Text>
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
              {field.options.map((option) => (
                <Choice
                  key={option.value}
                  theme={theme}
                  label={option.shortLabel ?? option.label}
                  selected={fields[field.id] === option.value}
                  onPress={() => setField(field.id, option.value)}
                />
              ))}
            </View>
          </React.Fragment>
        );
      case "multi-choice": {
        const selected = parseMulti(fields[field.id], field);
        return (
          <React.Fragment key={field.id}>
            <Text style={{ color: theme.text, fontWeight: "600" }}>{field.label}</Text>
            {field.help ? <Text style={{ color: theme.muted, fontSize: 13 }}>{field.help}</Text> : null}
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
              {field.options.map((option) => (
                <Choice
                  key={option.value}
                  theme={theme}
                  label={option.label}
                  selected={selected.includes(option.value)}
                  onPress={() => setField(field.id, toggleMulti(fields[field.id], option.value, field))}
                />
              ))}
            </View>
          </React.Fragment>
        );
      }
      case "dimensions": {
        const length = Number(fields[field.lengthId] ?? 0);
        const width = Number(fields[field.widthId] ?? 0);
        const perimeter = perimeterOf(length, width);
        const over = field.perimeterLimit != null && perimeter > field.perimeterLimit;
        const lengthStep = lengthSpec(field);
        const widthStep = widthSpec(field);
        return (
          <React.Fragment key={field.id}>
            <Text style={{ color: theme.text, fontWeight: "600" }}>{field.label}</Text>
            <Text style={{ color: over ? theme.warning : theme.muted, fontSize: 14 }}>
              Perimeter: {perimeter} {field.unit}
              {field.perimeterLimit != null ? ` / ${field.perimeterLimit} ${field.unit} max` : ""}.
            </Text>
            <Stepper
              theme={theme}
              label={lengthStep.label}
              unit={field.unit}
              min={lengthStep.min}
              max={lengthStep.max}
              step={lengthStep.step}
              value={length}
              emptyWhenZero
              onChange={(value) => patchFields(setDimensions(fields, value, width, field))}
            />
            <Stepper
              theme={theme}
              label={widthStep.label}
              unit={field.unit}
              min={widthStep.min}
              max={widthStep.max}
              step={widthStep.step}
              value={width}
              emptyWhenZero
              onChange={(value) => patchFields(setDimensions(fields, length, value, field))}
            />
          </React.Fragment>
        );
      }
      case "drawing":
        return (
          <React.Fragment key={field.id}>
            <AutoPathCanvas
              key={`${field.id}-${recordId ?? "new"}`}
              theme={theme}
              value={fields[field.id] ?? ""}
              fieldArt={fieldArt}
              drawingOn={drawingOn}
              onDrawingOnChange={setDrawingOn}
              onDrawingChange={setDrawing}
              onChange={(svg) => setField(field.id, svg)}
            />
            {field.notes ? textField(field.notes) : null}
          </React.Fragment>
        );
    }
  };
  const photoTarget = photoTeamId ?? teamId;
  const teamPhotos = app.photos.filter(
    (photo) => photo.team_id === photoTarget && photo.event_id === eventId,
  );
  const syncedPhotos = (bundle.photos ?? []).filter(
    (photo) => photo.team_id === photoTarget && photo.event_id === eventId,
  );
  const missing = bundle.teams
    .filter((team) => !photoCoverage.has(team.id))
    .sort((a, b) => a.number - b.number);

  return (
    <Screen
      theme={theme}
      scrollEnabled={!drawing}
      footer={
        teamId ? (
          <Button
            theme={theme}
            title="Review report"
            icon="check"
            disabled={blocked}
            onPress={() => {
              if (timer.current) clearTimeout(timer.current);
              void persist(false);
              setStep("review");
            }}
          />
        ) : undefined
      }
    >
      {editing ? <Notice theme={theme}>Team and event can't change.</Notice> : null}
      {preScoutNote ? (
        <Notice theme={theme} tone="warning">
          {preScoutNote}
        </Notice>
      ) : null}
      {!app.online ? <Notice theme={theme}>Offline · saved on this device</Notice> : null}

      {!editing && !recordId && drafts.length ? (
        <Section theme={theme} title="Resume a draft">
          <List theme={theme}>
            {drafts.slice(0, 4).map((draft) => {
              const team = bundle.teams.find((item) => item.id === draft.entry.team_id);
              return (
                <ListRow
                  key={draft.entry.id}
                  theme={theme}
                  title={team?.name ?? "Unknown team"}
                  detail={`Saved ${shortDateTime(draft.changedAt)}`}
                  accessibilityLabel={`Resume ${teamName(draft.entry.team_id)}`}
                  lead={
                    <TeamTag
                      theme={theme}
                      label={team?.displayNumber ?? "?"}
                      size="sm"
                      style={{ width: 80 }}
                    />
                  }
                  onPress={() => {
                    loadedEntry.current = draft.entry.id;
                    adoptRecord(draft);
                  }}
                />
              );
            })}
          </List>
        </Section>
      ) : null}

      {kind === "pre_scout" && !editing && !recordId && coordination.mine.size ? (
        <View style={{ gap: 8 }}>
          <Text style={{ color: theme.text, fontSize: 14, fontWeight: "600" }}>Assigned to you</Text>

          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
            {bundle.teams
              .filter((team) => coordination.mine.has(team.id))
              .sort((a, b) => a.number - b.number)
              .map((team) => (
                <Choice
                  key={team.id}
                  theme={theme}
                  label={`${team.displayNumber}${markedTeamIds.includes(team.id) ? " ✓" : ""}`}
                  selected={teamId === team.id}
                  onPress={() => chooseTeam(team.id)}
                />
              ))}
          </View>
        </View>
      ) : null}
      <TeamPicker
        theme={theme}
        teams={bundle.teams}
        value={teamId}
        disabled={editing || Boolean(recordId)}
        markedIds={markedTeamIds}
        markedLabel={kind === "pit" ? "Pit reported" : "Pre-scouted"}
        onChange={chooseTeam}
      />
      {recordId && !editing ? (
        <Button theme={theme} secondary title="Scout another team" onPress={() => void startAnother()} />
      ) : null}
      {kind === "pre_scout" && teamId
        ? (() => {
            const scouts = coordination.byTeam.get(teamId) ?? [];
            const names = scouts
              .filter((id) => id !== viewer.userId)
              .map((id) => bundle.profiles?.[id] ?? "A scout");
            return (
              <Text style={{ color: theme.muted, fontSize: 13 }}>
                {assignedHere
                  ? `Assigned to you${names.length ? ` and ${names.join(", ")}` : ""}.`
                  : names.length
                    ? `Assigned to ${names.join(", ")}. You can still submit a report.`
                    : "No one is assigned to this team; anyone can report it."}
              </Text>
            );
          })()
        : null}

      {teamId ? (
        <>
          {manualSections(form).map(({ section, fields: sectionFields }) => (
            <Section key={section.id} theme={theme} title={section.title}>
              {sectionFields.map(renderField)}
            </Section>
          ))}

          <ExtraQuestions
            questions={extraQuestions}
            answers={readExtraAnswers(extras)}
            theme={theme}
            onChange={(update) => {
              setExtras((current) => ({
                ...current,
                [EXTRA_ANSWERS_KEY]: update(readExtraAnswers(current)),
              }));
              schedule();
            }}
          />

          {validation.errors.map((message) => (
            <Notice key={message} theme={theme} tone="danger">
              {message}
            </Notice>
          ))}
          {saveError ? <Text style={{ color: theme.danger, fontSize: 13 }}>{saveError}</Text> : null}
        </>
      ) : null}

      {kind === "pit" ? (
        <Section theme={theme} title="Photos and coverage">
          <PhotoSubmissionQueue initialTeamId={photoTarget} />
          {photoMessage ? (
            <Notice theme={theme} tone={photoMessage.error ? "danger" : "success"}>
              {photoMessage.text}
            </Notice>
          ) : null}
          {teamPhotos.length || syncedPhotos.length ? (
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 10 }}>
              {teamPhotos.map((photo) => (
                <View key={photo.id} style={{ width: 96, gap: 4 }}>
                  <Image
                    accessibilityLabel="Pit photo saved on this device"
                    source={{ uri: photo.localUri }}
                    style={{ width: 96, height: 96, borderRadius: 10, backgroundColor: theme.panel }}
                  />
                  <Badge
                    theme={theme}
                    tone={
                      photo.status === "synced" ? "success" : photo.status === "failed" ? "danger" : "warning"
                    }
                    text={
                      photo.status === "synced"
                        ? "Uploaded"
                        : photo.status === "failed"
                          ? "Failed"
                          : "Pending"
                    }
                  />
                </View>
              ))}
              {syncedPhotos
                .filter((photo) => photo.signedUrl)
                .map((photo) => (
                  <Image
                    key={photo.id}
                    accessibilityLabel="Pit photo"
                    source={{ uri: photo.signedUrl }}
                    style={{ width: 96, height: 96, borderRadius: 10, backgroundColor: theme.panel }}
                  />
                ))}
            </View>
          ) : null}
          <Text accessibilityRole="header" style={{ color: theme.text, fontSize: 16, fontWeight: "700" }}>
            {bundle.teams.length - missing.length} of {bundle.teams.length} teams have a pit photo
          </Text>
          {missing.length ? (
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
              {missing.slice(0, 60).map((team) => (
                <Choice
                  key={team.id}
                  theme={theme}
                  label={team.displayNumber}
                  selected={photoTarget === team.id}
                  onPress={() => setPhotoTeamId(team.id)}
                />
              ))}
            </View>
          ) : (
            <Notice theme={theme} tone="success">
              Every team has a pit photo.
            </Notice>
          )}
        </Section>
      ) : null}
    </Screen>
  );
}

export default ManualScoutingScreen;
