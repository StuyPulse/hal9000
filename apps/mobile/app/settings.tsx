import { friendlyError } from "../src/core/friendly-error";
import { isArchivedEvent } from "@wildcard/shared/src/seasons";
import React, { useEffect, useRef, useState } from "react";
import { View, Alert, Linking, Platform } from "react-native";
import { Text } from "../src/components/AppText";
import { useRouter } from "expo-router";
import { useApp } from "../src/core/context";
import { Screen } from "../src/components/Screen";
import {
  Button,
  Card,
  Input,
  Label,
  List,
  ListRow,
  Row,
  Section,
  Choice,
  Status,
} from "../src/components/ui";
import { getMobileCapabilities, type MobileCapabilities } from "../src/core/mobile-api";
import { registerRelayDevice, relayDeviceStatus, revokeRelayDevice } from "../src/core/relay-device";
import { isOfflineReady, readinessChecks } from "../src/core/readiness";
import { picklistQueue } from "../src/core/picklist-sync";
import { useLayout } from "../src/components/layout";
import { safetyQueue } from "../src/core/safety-sync";
import type { QueuedSafetyReport } from "../src/core/safety-queue";

// Matches the server limit in apps/web/src/lib/mobile/device-operations.ts.
const DEVICE_NAME_MAX = 80;

/** The drill from the competition-readiness checklist, one phone at a time. */
const DRILL = [
  "Refresh the event while you are online.",
  "Turn on airplane mode.",
  "Submit a report for a practice match.",
  "Show its QR code from the Outbox and scan it with a master phone.",
  "Turn the connection back on and wait for the report to send.",
  "Check that All reports lists it once.",
];

export default function Settings() {
  const { largeText } = useLayout();
  const {
    viewer,
    bundle,
    events,
    records,
    photos,
    theme,
    online,
    appearance,
    setAppearance,
    selectEvent,
    refresh,
    sync,
    syncing,
    signOut,
  } = useApp();
  const [busy, setBusy] = useState(false),
    [message, setMessage] = useState(""),
    [registered, setRegistered] = useState(false),
    [deviceLoaded, setDeviceLoaded] = useState(false),
    [deviceName, setDeviceName] = useState("Scouting phone");
  const [capabilities, setCapabilities] = useState<MobileCapabilities | null>(null),
    [capabilityError, setCapabilityError] = useState(""),
    [checkedAt, setCheckedAt] = useState<string | null>(null);
  const [pendingBoards, setPendingBoards] = useState(0),
    [boardError, setBoardError] = useState<string | null>(null);
  const [pendingSafety, setPendingSafety] = useState(0),
    [failedSafety, setFailedSafety] = useState<QueuedSafetyReport[]>([]);
  // Finished seasons stay downloadable but fold away; the downloaded and active events always show.
  const [showDrill, setShowDrill] = useState(false);
  const [showPast, setShowPast] = useState(false);
  const pastEvents = events.filter(
      (event) => isArchivedEvent(event) && event.status !== "active" && bundle?.event.id !== event.id,
    ),
    currentEvents = events.filter((event) => !pastEvents.includes(event));
  const eventRow = (event: (typeof events)[number]) => {
    const here = bundle?.event.id === event.id;
    return (
      <ListRow
        key={event.id}
        title={event.name}
        detail={
          here
            ? `Downloaded ${new Date(bundle.downloadedAt).toLocaleString(undefined, { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" })}`
            : event.status === "active"
              ? "Active event"
              : "Tap to download"
        }
        tail={here ? <Status label="On this device" tone="ok" theme={theme} /> : null}
        theme={theme}
        onPress={() => {
          if (!busy) void download(event.id);
        }}
      />
    );
  };
  const linkRow = (title: string, onPress: () => void) => (
    <ListRow key={title} title={title} theme={theme} onPress={onPress} />
  );
  const openLink = (url: string) => void Linking.openURL(url).catch((e) => setMessage(friendlyError(e)));
  const router = useRouter(),
    scope = viewer
      ? `${viewer.demo ? "practice" : "live"}:${viewer.userId}:${viewer.organizationId}`
      : "signed-out";
  const current = useRef(scope),
    mounted = useRef(true),
    actionLock = useRef<string | null>(null);
  current.current = scope;
  useEffect(() => {
    let active = true;
    if (!viewer) {
      setPendingBoards(0);
      setBoardError(null);
      return;
    }
    void picklistQueue(scope)
      .pending()
      .then((rows) => {
        if (active) {
          const pending = rows.filter((row) => !row.acknowledged);
          setPendingBoards(pending.length);
          setBoardError(pending.find((row) => row.error)?.error ?? null);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [scope, bundle, syncing]);
  const loadSafety = async (captured: string) => {
    const rows = await safetyQueue(captured).list();
    if (current.current === captured) {
      setPendingSafety(rows.filter((row) => row.status === "pending").length);
      setFailedSafety(rows.filter((row) => row.status === "failed"));
    }
  };
  useEffect(() => {
    setPendingSafety(0);
    setFailedSafety([]);
    if (viewer && !viewer.demo) void loadSafety(scope).catch(() => {});
  }, [scope, bundle, syncing]);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);
  const valid = (captured: string) => mounted.current && current.current === captured;
  const checkServer = async () => {
    const captured = scope;
    if (!viewer || viewer.demo || !online) return;
    try {
      const data = await getMobileCapabilities();
      if (valid(captured)) {
        setCapabilities(data);
        setCapabilityError("");
        setCheckedAt(new Date().toISOString());
      }
    } catch (e) {
      if (valid(captured)) {
        setCapabilities(null);
        setCapabilityError(friendlyError(e));
        setCheckedAt(new Date().toISOString());
      }
    }
  };
  useEffect(() => {
    const captured = scope;
    actionLock.current = null;
    setBusy(false);
    setMessage("");
    setRegistered(false);
    setDeviceLoaded(false);
    setCapabilities(null);
    setCapabilityError("");
    setCheckedAt(null);
    if (!viewer) return;
    relayDeviceStatus(viewer)
      .then((status) => {
        if (valid(captured)) {
          setRegistered(status.registered);
          setDeviceLoaded(true);
        }
      })
      .catch((e) => {
        if (valid(captured)) {
          setMessage(friendlyError(e));
          setDeviceLoaded(true);
        }
      });
    void checkServer();
  }, [scope]);
  const action = async (fn: () => Promise<void>, success?: string) => {
    const captured = scope;
    if (!valid(captured) || actionLock.current === scope || !viewer) return;
    actionLock.current = captured;
    setBusy(true);
    setMessage("");
    try {
      await fn();
      if (valid(captured) && success) setMessage(success);
    } catch (e) {
      if (valid(captured)) setMessage(friendlyError(e));
    } finally {
      if (valid(captured)) {
        if (actionLock.current === captured) actionLock.current = null;
        setBusy(false);
      }
    }
  };
  // Say so when offline instead of reporting a download that never happened.
  const download = (id?: string) =>
    action(async () => {
      if (id) await selectEvent(id);
      else {
        if (!viewer?.demo && !online)
          throw Error(
            "No connection. The event on this phone stays as it is; refresh again once you are online.",
          );
        await refresh();
      }
    }, "Event package saved on this device.");
  const register = () =>
    action(async () => {
      const captured = scope;
      if (!viewer) return;
      if (!deviceName.trim() || deviceName.trim().length > DEVICE_NAME_MAX)
        throw Error(`Enter a device name of 1–${DEVICE_NAME_MAX} characters.`);
      await registerRelayDevice(viewer, deviceName.trim());
      const status = await relayDeviceStatus(viewer);
      if (valid(captured)) setRegistered(status.registered);
    }, "Device registered. New QR exports can carry an authenticated scout signature.");
  const discardSafety = (row: QueuedSafetyReport) => {
    const captured = scope;
    Alert.alert(
      "Discard this safety report?",
      "The server refused it, so retrying cannot deliver it. Discarding removes it from your delivery list. Contact se@stuypulse.com if the problem still needs attention.",
      [
        { text: "Keep", style: "cancel" },
        {
          text: "Discard",
          style: "destructive",
          onPress: () => {
            if (!valid(captured)) return;
            void action(async () => {
              await safetyQueue(captured).discard(row.report.id);
              await loadSafety(captured);
            }, "Safety report discarded.");
          },
        },
      ],
    );
  };
  const revoke = () => {
    const captured = scope;
    Alert.alert(
      "Revoke this relay device?",
      "The signing key is removed only after server confirmation. Previously exported proofs from this device will no longer be accepted. Local reports are kept.",
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Revoke device",
          style: "destructive",
          onPress: () => {
            if (!valid(captured)) return;
            void action(async () => {
              if (!viewer) return;
              await revokeRelayDevice(viewer);
              if (valid(captured)) setRegistered(false);
            }, "Device revoked. Local reports are kept.");
          },
        },
      ],
    );
  };
  const relayAvailable =
    capabilities?.configured === true &&
    capabilities.operations.deviceRegistration === true &&
    capabilities.operations.masterRelay === true;
  const nativeLive = !!viewer && !viewer.demo && Platform.OS !== "web";
  const pendingReports = records.filter(
      (r) => r.entry.status === "submitted" && r.status !== "synced",
    ).length,
    pendingPhotos = photos.filter((p) => p.status !== "synced").length;
  const checks = viewer
    ? readinessChecks({ bundle, viewer, signing: nativeLive && deviceLoaded ? registered : null })
    : [];
  const ready = isOfflineReady(checks);
  const labels: Record<string, string> = {
    masterRelay: "Signed scout-to-Master relay",
    deviceRegistration: "Native device registration",
    reportCorrection: "Submitted report corrections",
    manualReportCorrection: "Pit and pre-scout corrections",
    reportDeletion: "Report deletion",
    robotProfiles: "Robot profile editing",
    memberRoles: "Member roles",
    invitations: "Member invitations",
    emailAccess: "Email authorization",
    eventActivation: "Transactional event activation",
    tbaImport: "TBA event import",
    tbaStats: "Official TBA statistics",
  };
  const down = capabilities
    ? Object.entries(capabilities.operations)
        .filter(([, enabled]) => !enabled)
        .map(([key]) => labels[key] ?? key)
    : [];
  return (
    <Screen>
      {!!message && (
        <Text accessibilityRole="alert" selectable style={{ color: theme.text, lineHeight: 22 }}>
          {message}
        </Text>
      )}
      <Section title="Event" theme={theme}>
        {currentEvents.length > 0 && <List theme={theme}>{currentEvents.map(eventRow)}</List>}
        {pastEvents.length > 0 && (
          <Button
            title={showPast ? "Hide past seasons" : `Past seasons (${pastEvents.length})`}
            secondary
            theme={theme}
            onPress={() => setShowPast((value) => !value)}
          />
        )}
        {showPast && <List theme={theme}>{pastEvents.map(eventRow)}</List>}
        <Button
          title={busy ? "Working…" : "Refresh event"}
          secondary
          theme={theme}
          disabled={busy || (!online && !viewer?.demo)}
          onPress={() => void download()}
        />
      </Section>
      <Section title="Offline check" theme={theme}>
        <Card theme={theme}>
          <Status
            theme={theme}
            tone={ready ? "ok" : "warn"}
            label={ready ? "Offline ready" : "Not ready to work offline"}
          />
          {checks.map((check) => (
            <Row
              key={check.label}
              theme={theme}
              title={check.label}
              subtitle={check.detail}
              tail={
                <Status
                  theme={theme}
                  tone={check.state === "todo" ? "warn" : check.state === "ok" ? "ok" : "quiet"}
                  label={check.state === "todo" ? "To do" : check.state === "ok" ? "Ready" : "Empty"}
                />
              }
            />
          ))}
          <Button
            title={showDrill ? "Hide the test" : "Test this device before the event"}
            secondary
            theme={theme}
            onPress={() => setShowDrill((value) => !value)}
          />
          {showDrill
            ? DRILL.map((step, index) => (
                <Label key={step} theme={theme}>
                  {index + 1}. {step}
                </Label>
              ))
            : null}
        </Card>
      </Section>
      <Section title="Delivery" theme={theme}>
        <Card theme={theme}>
          <Label theme={theme}>
            {pendingReports || pendingPhotos || pendingBoards || pendingSafety
              ? `${pendingReports} report${pendingReports === 1 ? "" : "s"} · ${pendingPhotos} photo${pendingPhotos === 1 ? "" : "s"} · ${pendingBoards} picklist${pendingBoards === 1 ? "" : "s"} · ${pendingSafety} safety report${pendingSafety === 1 ? "" : "s"} to send`
              : "Everything is sent"}
            {online ? "" : " · offline"}
          </Label>
          {boardError ? <Label theme={theme}>{friendlyError(boardError)}</Label> : null}
          {failedSafety.map((row) => (
            <Row
              key={row.report.id}
              theme={theme}
              title="Safety report not accepted"
              subtitle={`${friendlyError(row.error ?? "The server refused this report.")} · ${row.report.id}`}
              tail={
                <Button
                  secondary
                  title="Discard"
                  theme={theme}
                  disabled={busy}
                  onPress={() => discardSafety(row)}
                />
              }
            />
          ))}
          <Button
            title={syncing ? "Syncing…" : "Sync now"}
            theme={theme}
            secondary={!(pendingReports || pendingPhotos)}
            disabled={busy || !online || syncing || viewer?.demo}
            onPress={() => void action(sync)}
          />
        </Card>
      </Section>
      {!viewer?.demo && Platform.OS !== "web" ? (
        <Section title="QR relay signing" theme={theme}>
          <Card theme={theme}>
            {deviceLoaded ? (
              <Status
                theme={theme}
                tone={registered ? "ok" : "warn"}
                label={registered ? "This device is registered" : "This device is not registered"}
              />
            ) : (
              <Label theme={theme} muted>
                Checking…
              </Label>
            )}
            {!registered && (
              <Input
                label="Device name"
                theme={theme}
                value={deviceName}
                onChangeText={setDeviceName}
                maxLength={DEVICE_NAME_MAX}
              />
            )}
            {registered ? (
              <View style={{ flexDirection: largeText ? "column" : "row", gap: 8 }}>
                <Button
                  title="Check again"
                  secondary
                  theme={theme}
                  style={largeText ? undefined : { flex: 1 }}
                  disabled={busy || !online || !nativeLive || !relayAvailable}
                  onPress={() => void register()}
                />
                <Button
                  title="Revoke device"
                  secondary
                  theme={theme}
                  style={largeText ? undefined : { flex: 1 }}
                  disabled={busy || !online || !nativeLive || !relayAvailable}
                  onPress={revoke}
                />
              </View>
            ) : (
              <Button
                title="Register this device"
                theme={theme}
                disabled={busy || !online || !nativeLive || !relayAvailable}
                onPress={() => void register()}
              />
            )}
          </Card>
        </Section>
      ) : null}
      {!viewer?.demo ? (
        <Section title="Server" theme={theme}>
          <Card theme={theme}>
            <Label theme={theme}>
              {capabilities
                ? capabilities.configured && !down.length
                  ? "Ready"
                  : down.length
                    ? `Unavailable: ${down.join(", ")}`
                    : "Configuration incomplete"
                : capabilityError || "Not checked"}
            </Label>
            <Button
              secondary
              title="Check server"
              theme={theme}
              disabled={busy || !online}
              onPress={() => void action(checkServer)}
            />
          </Card>
        </Section>
      ) : null}
      <Section title="Appearance" theme={theme}>
        <View style={{ flexDirection: largeText ? "column" : "row", gap: 8 }}>
          {(["light", "dark", "system"] as const).map((mode) => (
            <View key={mode} style={largeText ? undefined : { flex: 1 }}>
              <Choice
                label={mode[0].toUpperCase() + mode.slice(1)}
                selected={appearance === mode}
                theme={theme}
                onPress={() => setAppearance(mode)}
              />
            </View>
          ))}
        </View>
      </Section>
      <Section title="Help and privacy" theme={theme}>
        <List theme={theme}>
          {linkRow("Content safety and reports", () => router.push("/safety"))}
          {viewer && ["admin", "developer"].includes(viewer.role)
            ? linkRow("Team access safeguards", () => router.push("/admin/safety-access"))
            : null}
          {linkRow("Contact support", () => openLink("mailto:se@stuypulse.com"))}
          {linkRow("Privacy policy", () => openLink("https://hal9000.stuypulse.com/privacy"))}
          {linkRow("Terms of service", () => openLink("https://hal9000.stuypulse.com/terms"))}
          {linkRow("Open-source notice", () =>
            Alert.alert(
              "URI decoder · MIT license",
              require("../../../vendor/decode-uri-component/license.cjs"),
            ),
          )}
        </List>
        <Label theme={theme} muted>
          For help or to report inappropriate content, contact se@stuypulse.com. Include the screen and report
          ID, but never your password or private scouting exports.
        </Label>
      </Section>
      <Section title="Account" theme={theme}>
        <Card theme={theme}>
          <View style={{ gap: 2 }}>
            <Text style={{ color: theme.text, fontSize: 17, fontWeight: "600" }}>{viewer?.displayName}</Text>
            <Text style={{ color: theme.muted, fontSize: 14 }}>
              {viewer?.role ? viewer.role[0].toUpperCase() + viewer.role.slice(1) : ""}
            </Text>
          </View>
          <Button
            title="Sign out"
            theme={theme}
            secondary
            disabled={busy}
            onPress={() => {
              const captured = scope;
              Alert.alert("Sign out?", "Your local reports stay on this phone.", [
                { text: "Keep working", style: "cancel" },
                {
                  text: "Sign out",
                  onPress: () => {
                    if (!valid(captured)) return;
                    void action(async () => {
                      await signOut();
                      if (mounted.current) router.replace("/login");
                    });
                  },
                },
              ]);
            }}
          />
        </Card>
      </Section>
    </Screen>
  );
}
