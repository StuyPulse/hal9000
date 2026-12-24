import React, { useEffect } from "react";
import { Stack, useRouter } from "expo-router";
import { Keyboard, Platform, Pressable, TextInput, useWindowDimensions } from "react-native";
import { Text } from "../src/components/AppText";
import { Ionicons } from "@expo/vector-icons";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { StatusBar } from "expo-status-bar";
import { AppProvider, useApp } from "../src/core/context";
import { useFonts, BigShoulders_800ExtraBold, BigShoulders_900Black } from "@expo-google-fonts/big-shoulders";
function BackButton({ canGoBack, tint }: { canGoBack?: boolean; tint: string }) {
  const router = useRouter();
  const { fontScale } = useWindowDimensions();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={canGoBack ? "Back" : "Home"}
      onPress={() => (canGoBack && router.canGoBack() ? router.back() : router.replace("/(tabs)"))}
      style={{ flexDirection: "row", alignItems: "center", minHeight: 48, minWidth: 48, paddingRight: 12 }}
    >
      <Ionicons name={canGoBack ? "chevron-back" : "home-outline"} size={26} color={tint} />
      {fontScale < 1.3 ? (
        <Text style={{ color: tint, fontSize: 17 }}>{canGoBack ? "Back" : "Home"}</Text>
      ) : null}
    </Pressable>
  );
}
// Android's back button hides the keyboard without blurring the field, so fields that save on blur
// never would. Blur whatever is focused once the keyboard goes away.
function useBlurOnKeyboardHide() {
  useEffect(() => {
    if (Platform.OS !== "android") return;
    const sub = Keyboard.addListener("keyboardDidHide", () =>
      TextInput.State.currentlyFocusedInput()?.blur(),
    );
    return () => sub.remove();
  }, []);
}
function Navigation() {
  const { theme } = useApp();
  useBlurOnKeyboardHide();
  return (
    <>
      <StatusBar style={theme.dark ? "light" : "dark"} />
      <Stack
        screenOptions={{
          freezeOnBlur: Platform.OS === "android",
          headerStyle: { backgroundColor: theme.bg },
          headerTintColor: theme.tint,
          headerTitleStyle: { color: theme.text },
          contentStyle: { backgroundColor: theme.bg },
          headerShadowVisible: false,
          headerBackTitle: "Back",
          headerLeft: ({ canGoBack }) => <BackButton canGoBack={canGoBack} tint={theme.tint} />,
        }}
      >
        <Stack.Screen name="index" options={{ headerShown: false }} />
        <Stack.Screen name="login" options={{ headerShown: false }} />
        <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
        <Stack.Screen
          name="match/[id]"
          options={{ title: "Match report", gestureEnabled: false, fullScreenGestureEnabled: false }}
        />
        <Stack.Screen name="submission/[id]" options={{ title: "Report" }} />
        <Stack.Screen name="teams/[id]" options={{ title: "Team" }} />
        <Stack.Screen name="scanner" options={{ title: "Scan reports", presentation: "modal" }} />
        <Stack.Screen name="pit" options={{ title: "Pit scouting", headerBackTitle: "Back" }} />
        <Stack.Screen name="pre-scout" options={{ title: "Pre-scouting", headerBackTitle: "Back" }} />
        <Stack.Screen name="search" options={{ title: "Search" }} />
        <Stack.Screen name="share-qr" options={{ title: "Share by QR", headerBackTitle: "Back" }} />
        <Stack.Screen name="outbox" options={{ title: "Outbox", headerBackTitle: "Back" }} />
        <Stack.Screen name="teams/index" options={{ title: "Teams", headerBackTitle: "Back" }} />
        <Stack.Screen name="submissions" options={{ title: "Reports", headerBackTitle: "Back" }} />
        <Stack.Screen name="photos" options={{ title: "Photos and coverage", headerBackTitle: "Back" }} />
        <Stack.Screen name="global" options={{ title: "Global notes", headerBackTitle: "Back" }} />
        <Stack.Screen name="settings" options={{ title: "Settings" }} />
        <Stack.Screen name="admin" options={{ title: "Organization setup" }} />
        <Stack.Screen name="admin/email-access" options={{ title: "Email access" }} />
        <Stack.Screen name="edit-manual" options={{ title: "Correct manual match" }} />
        <Stack.Screen name="leaderboard" options={{ title: "Leaderboard", headerBackTitle: "Back" }} />
        <Stack.Screen name="strategy/[mode]" options={{ title: "Strategy", headerBackTitle: "Back" }} />
      </Stack>
    </>
  );
}
// The display face ships inside the app, so it loads offline; a failure falls back to the system font.
export default function Root() {
  const [fontsLoaded, fontError] = useFonts({ BigShoulders_800ExtraBold, BigShoulders_900Black });
  if (!fontsLoaded && !fontError) return null;
  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <SafeAreaProvider>
        <AppProvider>
          <Navigation />
        </AppProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}
