---
name: HAL9000 native
description: Current native scouting interface, extracted from implementation
colors:
  light-bg: "#f2f3f6"
  light-surface: "#fff"
  light-panel: "#e4e6eb"
  light-thumb: "#fff"
  light-accent: "#6b4eff"
  light-text: "#14171c"
  light-muted: "#5d6470"
  light-line: "#e0e3e8"
  light-tint: "#14171c"
  light-on-tint: "#fff"
  light-selection: "#e1e5ea"
  light-success: "#007a3d"
  light-warning: "#9a5b00"
  light-danger: "#c4122f"
  light-red: "#d5001f"
  light-blue: "#0a4bdc"
  light-graphite: "#2b3038"
  dark-bg: "#0c0d10"
  dark-surface: "#191b20"
  dark-panel: "#25282f"
  dark-thumb: "#474c57"
  dark-accent: "#a08bff"
  dark-text: "#f2f4f7"
  dark-muted: "#9aa3b0"
  dark-line: "#2e333b"
  dark-tint: "#f2f4f7"
  dark-on-tint: "#14171c"
  dark-selection: "#2e333b"
  dark-success: "#4cc38a"
  dark-warning: "#f0b45a"
  dark-danger: "#ff7a8a"
  dark-red: "#ff5c6c"
  dark-blue: "#7aa2ff"
  dark-graphite: "#3a404a"
typography:
  heading:
    fontFamily: system
    fontSize: "20px"
    fontWeight: 700
    letterSpacing: "-0.3px"
  body:
    fontFamily: system
    fontSize: "15px"
    lineHeight: "22px"
  button:
    fontFamily: system
    fontSize: "16px"
    fontWeight: 700
rounded:
  input-choice: "12px"
  button: "16px"
  card: "20px"
spacing:
  small: "8px"
  group: "12px"
  control: "14px"
  card: "16px"
  screen: "20px"
components:
  button-primary-light:
    backgroundColor: "{colors.light-tint}"
    textColor: "{colors.light-on-tint}"
    typography: "{typography.button}"
    padding: "14px"
  button-secondary-light:
    backgroundColor: "{colors.light-panel}"
    textColor: "{colors.light-tint}"
    typography: "{typography.button}"
    padding: "14px"
  card-light:
    backgroundColor: "{colors.light-surface}"
    rounded: "{rounded.card}"
    padding: "16px"
---

# Design System: HAL9000 native

## Overview

This records the app as built. The source of truth is `src/core/context.tsx` (colors), `src/components/ui.tsx` (controls), `src/components/Screen.tsx` and `src/components/TabFrame.tsx` (page frame).

A scout reads these screens at arm's length in the stands, so the next thing to do is the largest thing on the page. Everything else stays quiet.

## Colors

- `red` and `blue` mean an alliance and nothing else.
- `tint` (near-black, or near-white in dark mode) is the action color.
- `accent` (violet) marks data: heat washes, bars, ranks and progress.
- `success`, `warning` and `danger` are for status only.

The app follows the phone's light or dark setting, or a choice in Settings. QR codes always sit on white so they scan.

## Typography

System fonts only (`fontFamily` is unset). Text scales with the phone's setting; titles, team tags and large totals have a cap so they do not split or collide at accessibility sizes.

## Layout

Four destinations: Home, Matches, Data and More. iOS uses the system tab bar (Liquid Glass on iOS 26, at the top on iPad); Android uses a bottom bar. Other pages open in native stacks. Phones and tablets work upright and sideways, and content widens into columns at 700 and 1000 points, adjusted for text size.

The match form keeps Robot broke and Submit pinned at the bottom on upright phones and tablets. On short sideways windows forms scroll as one page.

## Controls

- `Button`: at least 48 high. The main action is `tint`; a disabled one uses the quiet panel style.
- `Segments`: switches between two to four views.
- `Dropdown`: picks one of many, in the platform's own menu.
- `Fold`: hides details that most people do not need.
- `Choice`: an answer on a form. Its selected state is spoken as well as shown.
- `TeamTag`: a team number, colored only when the team is on an alliance. Small tags are soft; large ones are solid.
- `List` and `ListRow`: grouped rows with hairline dividers.

Cards are flat, with a 20 point corner and no shadow.

## Rules

- Reuse `Palette` roles and the shared controls instead of one-off colors.
- Keep scored and ferried separate, and never change a report's ID.
- Say plainly where work is: saved on this device, waiting to upload, or uploaded.
- Never show raw error text. Pass it through `friendlyError`.
- Do not use a WebView.
- Do not claim camera, QR or live sync works from a screenshot. Test the real thing.
