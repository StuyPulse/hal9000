import React from "react";
import { useRouter } from "expo-router";
import { useApp } from "../src/core/context";
import { Screen } from "../src/components/Screen";
import { Button, Label } from "../src/components/ui";

/** Shown for an old or mistyped link instead of the router's developer page. */
export default function NotFound() {
  const { theme } = useApp();
  const router = useRouter();
  return (
    <Screen>
      <Label theme={theme}>This link doesn't lead anywhere in the app. Your reports are safe.</Label>
      <Button title="Go to Home" theme={theme} onPress={() => router.replace("/")} />
    </Screen>
  );
}
