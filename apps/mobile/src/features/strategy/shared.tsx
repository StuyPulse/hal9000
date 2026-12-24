import React from "react";
import { ScrollView, View } from "react-native";
import { useRouter } from "expo-router";
import type { Palette } from "../../core/types";
import { Choice } from "../../components/ui";
import { Notice, Screen, useFeatureApp } from "../common";
import { officialFeedStatus } from "../stats";
import type { Analysis } from "./analysis";

/** "Offline · data from <time>" when this screen is showing the downloaded copy without a connection. */
function offlineDataLabel(online: boolean, demo: boolean | undefined, downloadedAt: string | undefined) {
  if (online || demo) return null;
  const at = downloadedAt ? new Date(downloadedAt) : null;
  return at && Number.isFinite(at.getTime())
    ? `Offline · data from ${at.toLocaleString(undefined, { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" })}`
    : "Offline · showing downloaded data";
}

export const goTeam = (router: ReturnType<typeof useRouter>, id: string) =>
  router.push(`/teams/${id}` as never);

export function NoEvent({ theme }: { theme: Palette }) {
  return (
    <Screen theme={theme}>
      <Notice theme={theme} tone="warning">
        No event downloaded yet.
      </Notice>
    </Screen>
  );
}

export function Tabs({
  theme,
  items,
  value,
  onChange,
}: {
  theme: Palette;
  items: { id: string; label: string }[];
  value: string;
  onChange: (id: string) => void;
}) {
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      style={{ flexGrow: 0, flexShrink: 0 }}
      contentContainerStyle={{ gap: 8 }}
    >
      {items.map((item) => (
        <Choice
          key={item.id}
          theme={theme}
          label={item.label}
          selected={item.id === value}
          onPress={() => onChange(item.id)}
        />
      ))}
    </ScrollView>
  );
}

export function SourceNotice({ theme, analysis }: { theme: Palette; analysis: Analysis }) {
  const { online, viewer } = useFeatureApp();
  const feed = officialFeedStatus(analysis.bundle.official, analysis.bundle.event.is_manual);
  const notices = [
    offlineDataLabel(online, viewer?.demo, analysis.bundle.downloadedAt),
    feed.state === "error" ? feed.message : null,
    analysis.localUnsynced
      ? `${analysis.localUnsynced} report${analysis.localUnsynced === 1 ? "" : "s"} on this device not uploaded yet, included below`
      : null,
  ].filter(Boolean) as string[];
  if (!notices.length) return null;
  return (
    <View style={{ gap: 8 }}>
      {notices.map((text) => (
        <Notice key={text} theme={theme} tone="warning">
          {text}
        </Notice>
      ))}
    </View>
  );
}
