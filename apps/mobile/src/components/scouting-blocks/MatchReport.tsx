import React, { useEffect, useRef, useState } from "react";
import { AppState, Pressable, View } from "react-native";
import * as Haptics from "expo-haptics";
import { useRouter } from "expo-router";
import { Text } from "../AppText";
import { Button, Choice, Fold, Input, Section, Status, TeamTag } from "../ui";
import { useApp } from "../../core/context";
import { friendlyError } from "../../core/friendly-error";
import {
  EXTRA_ANSWERS_KEY,
  activeExtraQuestions,
  finishExtraAnswers,
  missingExtraAnswers,
  readExtraAnswers,
  seasonForEvent,
  type ExtraAnswer,
} from "@wildcard/shared/src/seasons";
import { staleAcknowledgedCopy } from "../../core/sync-model";
import type { Palette, Payload } from "../../core/types";

/**
 * The game-agnostic half of a match form: loading the report, reseeding a
 * stale copy, debounced device saves, flushing on background, and submit.
 * A season's form only arranges blocks and says how to prepare and
 * normalize its payload.
 */
export function useMatchDraft(
  id: string,
  {
    prepare,
    normalize,
  }: { prepare: (payload: Payload) => Payload; normalize: (payload: Payload) => Payload },
) {
  const { records, bundle, saveDraft, claimReport } = useApp();
  const router = useRouter();
  const record = records.find((r) => r.entry.id === id);
  const [payload, setPayload] = useState<Payload | null>(null),
    [saving, setSaving] = useState(false),
    [submitting, setSubmitting] = useState(false),
    [error, setError] = useState(""),
    [reseeded, setReseeded] = useState(false);
  const saveTimer = useRef<ReturnType<typeof setTimeout> | null>(null),
    flushRef = useRef<() => void>(() => undefined);
  const latest = useRef<Payload | null>(null),
    loaded = useRef<string | null>(null),
    reseeding = useRef(false),
    saveVersion = useRef(0);
  // A fully uploaded copy older than the server is reseeded before the form opens. Never
  // once editing has started: that would put the server's base under the screen's older values.
  const stale =
    !reseeded &&
    loaded.current !== id &&
    staleAcknowledgedCopy(
      record,
      bundle?.entries.find((e) => e.id === id),
    );
  useEffect(() => {
    if (!stale || reseeding.current) return;
    reseeding.current = true;
    void claimReport(id)
      .catch(() => undefined)
      .finally(() => {
        reseeding.current = false;
        setReseeded(true);
      });
  }, [stale, id]);
  useEffect(() => {
    if (record && !stale && loaded.current !== id) {
      loaded.current = id;
      const p = prepare(record.entry.payload);
      latest.current = p;
      setPayload(p);
    }
  }, [id, record, stale]);
  // Every edit shows at once; the device copy is written a moment later so quick taps and typing never wait on storage.
  useEffect(() => {
    const sub = AppState.addEventListener("change", (state) => {
      if (state !== "active") flushRef.current();
    });
    return () => {
      sub.remove();
      flushRef.current();
    };
  }, []);
  const editing = record?.entry.status === "submitted";
  const persist = () => {
    if (saveTimer.current) clearTimeout(saveTimer.current);
    saveTimer.current = null;
    const next = latest.current;
    if (!next) return;
    const token = ++saveVersion.current;
    void saveDraft(id, next)
      .then(() => {
        if (token === saveVersion.current) setSaving(false);
      })
      .catch((e) => {
        if (token === saveVersion.current) {
          setSaving(false);
          setError(friendlyError(e));
        }
      });
  };
  flushRef.current = () => {
    if (saveTimer.current) persist();
  };
  const change = (next: Payload) => {
    latest.current = next;
    setPayload(next);
    setSaving(true);
    setError("");
    if (saveTimer.current) clearTimeout(saveTimer.current);
    saveTimer.current = setTimeout(persist, 400);
  };
  const set = (key: string, value: unknown) => change({ ...latest.current!, [key]: value });
  const extraQuestions = activeExtraQuestions(
    bundle?.forms ?? [],
    "match",
    seasonForEvent(bundle?.event).year,
  );
  const changeExtra = (update: (answers: readonly ExtraAnswer[]) => ExtraAnswer[]) =>
    set(EXTRA_ANSWERS_KEY, update(readExtraAnswers(latest.current)));
  // Background autosave must never block Submit: the final save writes the latest values anyway.
  const submit = async () => {
    if (submitting) return;
    const answers = readExtraAnswers(latest.current),
      noShow = latest.current?.no_show === true;
    const missing = noShow ? null : missingExtraAnswers(extraQuestions, answers);
    if (missing) {
      setError(missing);
      return;
    }
    const { [EXTRA_ANSWERS_KEY]: _, ...rest } = normalize(latest.current!);
    const extra = noShow ? [] : finishExtraAnswers(extraQuestions, answers, { newReport: !editing });
    const final: Payload = extra.length ? { ...rest, [EXTRA_ANSWERS_KEY]: extra } : rest;
    setSubmitting(true);
    if (saveTimer.current) clearTimeout(saveTimer.current);
    saveTimer.current = null;
    try {
      await saveDraft(id, final, true);
      setSaving(false);
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => undefined);
      if (editing && router.canGoBack()) router.back();
      else router.replace({ pathname: "/submission/[id]", params: { id } });
    } catch (e) {
      setError(friendlyError(e));
    } finally {
      setSubmitting(false);
    }
  };
  return {
    record,
    bundle,
    payload,
    latest,
    saving,
    submitting,
    error,
    setError,
    editing,
    change,
    set,
    submit,
    extraQuestions,
    changeExtra,
  };
}

/** Team tag, match name, alliance and save status. */
export function MatchHeader({
  teamLabel,
  alliance,
  title,
  editing,
  saving,
  error,
  theme,
}: {
  teamLabel: string;
  alliance: "red" | "blue";
  title: string;
  editing: boolean;
  saving: boolean;
  error: string;
  theme: Palette;
}) {
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 14 }}>
      <TeamTag label={teamLabel} alliance={alliance} size="lg" theme={theme} />
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text
          numberOfLines={2}
          maxFontSizeMultiplier={1.5}
          style={{ color: theme.text, fontSize: 20, fontWeight: "700" }}
        >
          {title}
        </Text>
        <Text
          numberOfLines={1}
          maxFontSizeMultiplier={1.5}
          style={{ color: alliance === "red" ? theme.red : theme.blue, fontSize: 14, fontWeight: "700" }}
        >
          {alliance === "red" ? "Red" : "Blue"} alliance{editing ? " · editing" : ""}
        </Text>
      </View>
      <Status
        label={saving ? "Saving" : error ? "Not saved" : "Saved"}
        tone={saving ? "quiet" : error ? "bad" : "ok"}
        theme={theme}
      />
    </View>
  );
}

export type ManualMatch = { stage: string; label: string | null; alliance: "red" | "blue" };

/** Stage and match number for a manual report; once submitted, a button to correct them instead. */
export function ManualMatchDetails({
  metadata,
  editing,
  onChange,
  onCorrect,
  theme,
}: {
  metadata: ManualMatch;
  editing: boolean;
  onChange: (next: ManualMatch) => void;
  onCorrect: () => void;
  theme: Palette;
}) {
  if (editing) return <Button title="Correct match details" secondary theme={theme} onPress={onCorrect} />;
  // The round and number were just picked and show in the header, so this stays closed unless something is missing.
  return (
    <Fold
      title="Match details"
      summary={metadata.label ? "Change" : undefined}
      theme={theme}
      initiallyOpen={!metadata.label && metadata.stage !== "Other / exception"}
    >
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
        {["Qualification", "Practice", "Quarterfinal", "Semifinal", "Final", "Other / exception"].map(
          (stage) => (
            <Choice
              key={stage}
              label={stage === "Other / exception" ? "Other" : stage}
              theme={theme}
              selected={metadata.stage === stage}
              onPress={() => onChange({ ...metadata, stage })}
            />
          ),
        )}
      </View>
      <Input
        label={metadata.stage === "Other / exception" ? "Label (optional)" : "Match number"}
        theme={theme}
        keyboardType={metadata.stage === "Other / exception" ? "default" : "numbers-and-punctuation"}
        value={metadata.label ?? ""}
        onChangeText={(label) => onChange({ ...metadata, label: label || null })}
      />
    </Fold>
  );
}

/** Pinned footer: error, an optional "Robot broke" shortcut, and Submit / Save changes. */
export function MatchFooter({
  error,
  editing,
  submitting,
  onSubmit,
  compactHeight,
  theme,
  broke,
  onReportBreak,
}: {
  error: string;
  editing: boolean;
  submitting: boolean;
  onSubmit: () => void;
  compactHeight: boolean;
  theme: Palette;
  broke?: boolean;
  onReportBreak?: () => void;
}) {
  return (
    <>
      {error ? (
        <Text accessibilityRole="alert" style={{ color: theme.danger }}>
          {error}
        </Text>
      ) : null}
      <View style={{ flexDirection: "row", gap: 8 }}>
        {onReportBreak ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={broke ? "Robot broke. Go to breakage details" : "Robot broke"}
            onPress={onReportBreak}
            style={({ pressed }) => ({
              flex: 1,
              minHeight: compactHeight ? 46 : 54,
              borderRadius: 14,
              alignItems: "center",
              justifyContent: "center",
              borderWidth: 2,
              borderColor: theme.warning,
              backgroundColor: broke ? theme.warning : pressed ? theme.panel : "transparent",
            })}
          >
            <Text
              maxFontSizeMultiplier={1.4}
              style={{ color: broke ? theme.bg : theme.warning, fontSize: 16, fontWeight: "800" }}
            >
              {broke ? "Broke ✓" : "Robot broke"}
            </Text>
          </Pressable>
        ) : null}
        <Button
          title={submitting ? "Saving…" : editing ? "Save changes" : "Submit report"}
          theme={theme}
          disabled={submitting}
          onPress={onSubmit}
          style={{ flex: 1.6, minHeight: compactHeight ? 46 : 54, paddingVertical: compactHeight ? 8 : 14 }}
        />
      </View>
    </>
  );
}
