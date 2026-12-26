import React from "react";
import { DynamicColorIOS, Platform } from "react-native";
import { Tabs, Redirect } from "expo-router";
import { NativeTabs } from "expo-router/unstable-native-tabs";
import { useApp } from "../../src/core/context";
import { AppIcon } from "../../src/components/ui";
import { Loading } from "../../src/components/Screen";

const tabs = [
  { name: "index", title: "Home", icon: "home", symbol: "house" },
  { name: "schedule", title: "Matches", icon: "schedule", symbol: "calendar" },
  { name: "summary", title: "Data", icon: "stats", symbol: "chart.bar" },
  { name: "more", title: "More", icon: "more", symbol: "square.grid.2x2" },
] as const;

export default function TabLayout() {
  const { ready, viewer, theme } = useApp();
  if (!ready) return <Loading />;
  if (!viewer) return <Redirect href="/login" />;
  // The system's own bar: Liquid Glass on iOS 26 and later, and the standard bar before that.
  if (Platform.OS === "ios")
    return (
      <NativeTabs
        tintColor={DynamicColorIOS({ light: "#14171c", dark: "#f2f4f7" })}
        minimizeBehavior="onScrollDown"
      >
        {tabs.map(({ name, title, symbol }) => (
          <NativeTabs.Trigger key={name} name={name} contentStyle={{ backgroundColor: theme.bg }}>
            <NativeTabs.Trigger.Label>{title}</NativeTabs.Trigger.Label>
            <NativeTabs.Trigger.Icon
              sf={
                name === "schedule"
                  ? symbol
                  : ({ default: symbol, selected: `${symbol}.fill` } as {
                      default: "house";
                      selected: "house.fill";
                    })
              }
            />
          </NativeTabs.Trigger>
        ))}
      </NativeTabs>
    );
  // The icon renders bare: React Navigation sizes the icon box itself, and a padded wrapper
  // left Android no room to draw the glyph. Tab labels keep a fixed size so the largest text
  // settings neither truncate them nor push them onto the gesture bar.
  // Android pauses hidden tabs, so turning the phone or a live update only redraws the tab on screen.
  return (
    <Tabs
      screenOptions={{
        freezeOnBlur: true,
        headerShown: false,
        tabBarAllowFontScaling: false,
        tabBarStyle: { backgroundColor: theme.surface, borderTopColor: theme.line },
        tabBarActiveTintColor: theme.tint,
        tabBarInactiveTintColor: theme.muted,
        tabBarLabelStyle: { fontSize: 11, fontWeight: "600" },
      }}
    >
      {tabs.map(({ name, title, icon }) => (
        <Tabs.Screen
          key={name}
          name={name}
          options={{
            title,
            tabBarIcon: ({ color, size }) => <AppIcon name={icon} color={color} size={Math.min(24, size)} />,
          }}
        />
      ))}
    </Tabs>
  );
}
