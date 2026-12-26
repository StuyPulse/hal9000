import React from "react";
import { Platform } from "react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";

/** The iOS tab bar floats over the page. Measuring again inside the tab counts the bar as unsafe area. */
export function TabFrame({ children }: { children: React.ReactNode }) {
  return Platform.OS === "ios" ? <SafeAreaProvider>{children}</SafeAreaProvider> : <>{children}</>;
}
/** Android's bar sits below the page, so a pinned button there needs no room of its own. */
export const TAB_FOOTER_INSET = Platform.OS === "ios" ? "tabs" : false;
