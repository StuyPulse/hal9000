import React from "react";
import { View } from "react-native";
import { Text } from "../../src/components/AppText";
import { useRouter } from "expo-router";
import { useApp } from "../../src/core/context";
import { useLayout } from "../../src/components/layout";
import { Screen } from "../../src/components/Screen";
import { TabFrame } from "../../src/components/TabFrame";
import { AppIcon, GroupLabel, List, ListRow } from "../../src/components/ui";
import { canOpenEmailAccess } from "../../src/core/setup-model";
import type { Viewer } from "../../src/core/types";

type Route = [label: string, path: string, icon: string, show?: (viewer: Viewer | null) => boolean];
const setupRole = (viewer: Viewer | null) => !!viewer && ["admin", "developer"].includes(viewer.role);
const groups: { title: string; routes: Route[]; roles?: string[] }[] = [
  {
    title: "Reports",
    routes: [
      ["All reports", "/submissions", "list"],
      ["Outbox", "/outbox", "outbox"],
      ["Search", "/search", "search"],
      ["Leaderboard", "/leaderboard", "trophy"],
    ],
  },
  {
    title: "Scouting",
    routes: [
      ["Pit scouting", "/pit", "camera"],
      ["Pre-scouting", "/pre-scout", "clipboard"],
      ["Photos and coverage", "/photos", "images"],
      ["Global notes", "/global", "document"],
    ],
  },
  {
    title: "Strategy",
    routes: [
      ["Compare teams", "/strategy/compare", "swap"],
      ["Picklist", "/strategy/picklist", "list"],
      ["Match plan", "/strategy/strategy", "flag"],
      ["Teams", "/teams", "team"],
    ],
  },
  {
    title: "QR handoff",
    routes: [["Scan reports", "/scanner", "scan"]],
    roles: ["master", "admin", "developer", "strategist"],
  },
  // Email access follows the server's can_manage_email_access check, not the admin role.
  {
    title: "Admin",
    routes: [
      ["Event setup", "/admin", "shield", setupRole],
      ["Email access", "/admin/email-access", "mail", canOpenEmailAccess],
    ],
  },
  { title: "Device", routes: [["Settings and event download", "/settings", "settings"]] },
];
export default function MoreTab() {
  return (
    <TabFrame>
      <More />
    </TabFrame>
  );
}
function More() {
  const { theme, viewer } = useApp();
  const router = useRouter();
  const { wide } = useLayout();
  const row = ([label, path, icon]: Route) => (
    <ListRow
      key={path}
      theme={theme}
      title={label}
      lead={<AppIcon name={icon} color={theme.muted} size={20} />}
      onPress={() => router.push(path as never)}
    />
  );
  const visible = groups
    .filter((g) => !g.roles || g.roles.includes(viewer?.role ?? ""))
    .map((group) => ({ ...group, routes: group.routes.filter(([, , , show]) => !show || show(viewer)) }))
    .filter((group) => group.routes.length);
  // Tablets and landscape fit two columns, split so the first two groups stay together.
  const columns = wide ? [visible.slice(0, 2), visible.slice(2)] : [visible];
  return (
    <Screen title="More" topInset>
      <List theme={theme}>
        <ListRow
          theme={theme}
          title={viewer?.displayName ?? "Signed in"}
          detail={
            viewer?.role ? `${viewer.role[0].toUpperCase() + viewer.role.slice(1)} · Settings` : "Settings"
          }
          lead={
            <View
              style={{
                width: 40,
                height: 40,
                borderRadius: 20,
                backgroundColor: theme.graphite,
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              <Text maxFontSizeMultiplier={1.2} style={{ color: "#fff", fontSize: 17, fontWeight: "800" }}>
                {(viewer?.displayName ?? "?").trim()[0]?.toUpperCase()}
              </Text>
            </View>
          }
          accessibilityLabel="Settings"
          onPress={() => router.push("/settings")}
        />
      </List>
      {/* A new key per layout: Android keeps the old column width when flex is added to a view already on screen. */}
      <View
        key={wide ? "two" : "one"}
        style={{
          flexDirection: wide ? "row" : "column",
          gap: wide ? 20 : 12,
          alignItems: wide ? "flex-start" : undefined,
        }}
      >
        {columns.map((column, index) => (
          <View key={index} style={{ flex: wide ? 1 : undefined, gap: 12 }}>
            {column.map((group) => (
              <View key={group.title} style={{ gap: 8 }}>
                <GroupLabel theme={theme}>{group.title}</GroupLabel>
                <List theme={theme}>{group.routes.map(row)}</List>
              </View>
            ))}
          </View>
        ))}
      </View>
    </Screen>
  );
}
