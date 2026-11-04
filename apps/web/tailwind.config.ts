import type { Config } from "tailwindcss";

const config: Config = {
  content: ["./src/**/*.{js,ts,jsx,tsx,mdx}"],
  theme: {
    extend: {
      colors: {
        stuypulse: {
          bg: "rgb(var(--sp-bg) / <alpha-value>)",
          surface: "rgb(var(--sp-surface) / <alpha-value>)",
          elevated: "rgb(var(--sp-elevated) / <alpha-value>)",
          red: "rgb(var(--sp-red) / <alpha-value>)",
          redHover: "rgb(var(--sp-redHover) / <alpha-value>)",
          redPressed: "rgb(var(--sp-redPressed) / <alpha-value>)",
          text: "rgb(var(--sp-text) / <alpha-value>)",
          textMuted: "rgb(var(--sp-textMuted) / <alpha-value>)",
          textFaint: "rgb(var(--sp-textFaint) / <alpha-value>)",
          successText: "rgb(var(--sp-successText) / <alpha-value>)",
          warningText: "rgb(var(--sp-warningText) / <alpha-value>)",
          redSoft: "rgb(var(--sp-redSoft) / <alpha-value>)",
          blueSoft: "rgb(var(--sp-blueSoft) / <alpha-value>)",
          border: "rgb(var(--sp-border) / <alpha-value>)",
          success: "rgb(var(--sp-success) / <alpha-value>)",
          warning: "rgb(var(--sp-warning) / <alpha-value>)",
          error: "rgb(var(--sp-error) / <alpha-value>)",
          onRed: "rgb(var(--sp-onRed) / <alpha-value>)",
          allianceRed: "rgb(var(--sp-allianceRed) / <alpha-value>)",
          allianceBlue: "rgb(var(--sp-allianceBlue) / <alpha-value>)",
          redText: "rgb(var(--sp-redText) / <alpha-value>)",
          blueText: "rgb(var(--sp-blueText) / <alpha-value>)",
          brand: "rgb(var(--sp-brand) / <alpha-value>)",
        },
      },
      borderRadius: { panel: "20px" },
      boxShadow: {
        panel: "var(--sp-shadow)",
        elevated: "var(--sp-shadow-float)",
        status: "0 0 0 3px rgb(63 166 90 / 0.18)",
      },
    },
  },
  plugins: [],
};

export default config;
