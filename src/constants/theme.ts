import { Platform, type TextStyle } from "react-native";

// Stocky's palettes. Status colours only ever describe stock level.
const light = {
  brand: "#5B4FE9",
  brandPressed: "#4B3FD9",
  brandText: "#4B3FD9",
  brandTint: "#EEEDFD",
  brandDisabled: "#B9B4F4",
  lid: "#FFC93C",
  ground: "#f2f2f7",
  card: "#FFFFFF",
  ink: "#1C1C1E",
  inkSecondary: "#6B6B72",
  inkTertiary: "#8E8E93",
  chevron: "#C7C7CC",
  hairline: "#E5E5EA",
  border: "#E0DEEF",
  field: "#E9E9EF",
  track: "#ECECF1",
  dotOff: "#D9D7EE",
  plenty: "#15803D",
  plentyTint: "#E6F6EC",
  soon: "#A15C00",
  soonTint: "#FFF1D6",
  low: "#D93036",
  lowTint: "#FDECEC",
  suggestBg: "#FFF6E5",
  suggestText: "#8A4E00",
  segmentOn: "#FFFFFF",
};

export type Palette = typeof light;

// Dark: iOS-style elevated greys, a lighter indigo for contrast, status colours lifted for black.
const dark: Palette = {
  brand: "#7468FF",
  brandPressed: "#6357F5",
  brandText: "#A8A1FF",
  brandTint: "#26233F",
  brandDisabled: "#3D3870",
  lid: "#FFC93C",
  ground: "#000000",
  card: "#1C1C1E",
  ink: "#FFFFFF",
  inkSecondary: "#AEAEB2",
  inkTertiary: "#8E8E93",
  chevron: "#48484A",
  hairline: "#38383A",
  border: "#38383A",
  field: "#2C2C2E",
  track: "#3A3A3C",
  dotOff: "#3A3A3C",
  plenty: "#32D74B",
  plentyTint: "#10301A",
  soon: "#FFB340",
  soonTint: "#3A2A0A",
  low: "#FF6961",
  lowTint: "#3D1517",
  suggestBg: "#2E2410",
  suggestText: "#FFC46B",
  segmentOn: "#48484A",
};

export const palettes = { light, dark };

export const Radius = {
  field: 14,
  button: 18,
  card: 22,
  sheet: 28,
} as const;

export const Spacing = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
  xxl: 28,
} as const;

// SF Pro Rounded on iOS; Nunito (bundled) on Android so the brand looks the same.
const rounded = (weight: "700" | "800" | "900"): TextStyle =>
  Platform.select<TextStyle>({
    ios: { fontFamily: "ui-rounded", fontWeight: weight },
    default: {
      fontFamily:
        weight === "900"
          ? "Nunito_900Black"
          : weight === "800"
            ? "Nunito_800ExtraBold"
            : "Nunito_700Bold",
    },
  });

export function makeType(c: Palette) {
  return {
    largeTitle: {
      ...rounded("900"),
      fontSize: 34,
      lineHeight: 40,
      letterSpacing: -0.6,
      color: c.ink,
    },
    title: {
      ...rounded("800"),
      fontSize: 22,
      lineHeight: 28,
      letterSpacing: -0.2,
      color: c.ink,
    },
    headline: {
      fontSize: 17,
      lineHeight: 22,
      fontWeight: "600",
      color: c.ink,
    },
    body: { fontSize: 17, lineHeight: 24, color: c.ink },
    callout: { fontSize: 15, lineHeight: 21, color: c.inkSecondary },
    footnote: { fontSize: 13, lineHeight: 18, color: c.inkSecondary },
    label: {
      fontSize: 13,
      lineHeight: 18,
      fontWeight: "600",
      color: c.inkSecondary,
    },
    wordmark: { ...rounded("900"), color: c.brand, letterSpacing: -0.8 },
  } satisfies Record<string, TextStyle>;
}

export type TypeSet = ReturnType<typeof makeType>;
