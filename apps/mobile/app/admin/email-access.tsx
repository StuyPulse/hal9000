import { friendlyError } from "../../src/core/friendly-error";
import React, { useEffect, useRef, useState } from "react";
import { Text } from "../../src/components/AppText";
import * as Crypto from "expo-crypto";
import { useApp } from "../../src/core/context";
import { apiRequest } from "../../src/core/mobile-api";
import { inviteInput } from "../../src/core/setup-model";
import { getValue, putValue } from "../../src/core/storage";
import { scopedIdentity } from "../../src/core/sync-model";
import { Screen } from "../../src/components/Screen";
import { Button, Input, Label, Row, Section } from "../../src/components/ui";

export default function EmailAccess() {
  const { viewer, theme, online } = useApp();
  const [emails, setEmails] = useState<string[]>([]),
    [email, setEmail] = useState(""),
    [allowed, setAllowed] = useState(false),
    [busy, setBusy] = useState(false),
    [message, setMessage] = useState("");
  const scope = viewer ? scopedIdentity(viewer.userId, viewer.organizationId, viewer.demo) : null;
  const currentScope = useRef(scope);
  currentScope.current = scope;
  useEffect(() => {
    let active = true;
    setAllowed(false);
    setEmails([]);
    setMessage("");
    if (!viewer || !scope) return;
    const identity = { expectedUserId: viewer.userId, expectedOrganizationId: viewer.organizationId };
    const load = async () => {
      if (viewer.demo) {
        const old = await getValue<string[]>(scope, "admin", "standalone-emails");
        if (active) {
          setEmails(old ?? []);
          setAllowed(true);
        }
        return;
      }
      const data = await apiRequest<{ emails: { email: string }[] }>(
        "/api/mobile/admin/email-access",
        "GET",
        undefined,
        identity,
      );
      if (active) {
        setEmails(data.emails.map((e) => e.email));
        setAllowed(true);
      }
    };
    load().catch((e) => {
      if (active) setMessage(friendlyError(e));
    });
    return () => {
      active = false;
    };
  }, [scope]);
  const add = async () => {
    if (!viewer || !scope || currentScope.current !== scope || busy || !allowed) return;
    if (!viewer.demo && !online) {
      setMessage("Connect to authorize an address. Nothing has been sent.");
      return;
    }
    const identity = { expectedUserId: viewer.userId, expectedOrganizationId: viewer.organizationId };
    setBusy(true);
    setMessage("");
    let id: string | null = null;
    try {
      const input = inviteInput.parse({ email, role: "scout" });
      id = Crypto.randomUUID();
      await putValue(scope, "setup-operation", id, {
        id,
        kind: "authorize-email",
        email: input.email,
        status: "pending",
        createdAt: new Date().toISOString(),
      });
      if (currentScope.current !== scope) throw Error("Account changed; the operation was not sent.");
      if (viewer.demo) {
        const next = [...new Set([...emails, input.email])];
        await putValue(scope, "admin", "standalone-emails", next);
        if (currentScope.current !== scope) return;
        setEmails(next);
        setMessage("Practice address recorded locally. No invitation sent.");
      } else {
        await apiRequest("/api/mobile/admin/email-access", "POST", { email: input.email }, identity);
        const data = await apiRequest<{ emails: { email: string }[] }>(
          "/api/mobile/admin/email-access",
          "GET",
          undefined,
          identity,
        );
        if (currentScope.current !== scope) return;
        setEmails(data.emails.map((e) => e.email));
        setMessage("Address authorized. No invitation sent.");
      }
      await putValue(scope, "setup-operation", id, {
        id,
        kind: "authorize-email",
        email: input.email,
        status: "confirmed",
      });
      setEmail("");
    } catch (e) {
      const error = friendlyError(e);
      if (id)
        await putValue(scope, "setup-operation", id, {
          id,
          kind: "authorize-email",
          status: "failed",
          error,
        });
      if (currentScope.current === scope) setMessage(error);
    } finally {
      if (currentScope.current === scope) setBusy(false);
    }
  };
  return (
    <Screen>
      <Text accessibilityRole="header" style={{ color: theme.text, fontSize: 24, fontWeight: "700" }}>
        Email access
      </Text>
      <Label theme={theme} muted>
        Only email-access managers can use this.
      </Label>
      {!!message && (
        <Text accessibilityRole="alert" selectable style={{ color: theme.text, lineHeight: 22 }}>
          {message}
        </Text>
      )}
      {allowed && (
        <Section title="Authorize sign-in" theme={theme}>
          <Input
            label="Email address"
            theme={theme}
            value={email}
            autoCapitalize="none"
            keyboardType="email-address"
            onChangeText={setEmail}
          />
          <Button
            title={busy ? "Authorizing…" : "Authorize email"}
            theme={theme}
            disabled={busy}
            onPress={() => void add()}
          />
          <Section title="Authorized addresses" theme={theme}>
            {emails.map((e) => (
              <Row key={e} title={e} theme={theme} />
            ))}
            {!emails.length && (
              <Label theme={theme} muted>
                No additional addresses are listed.
              </Label>
            )}
          </Section>
        </Section>
      )}
    </Screen>
  );
}
