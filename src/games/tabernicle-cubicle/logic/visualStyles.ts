export const TABERNICLE_VISUAL_STYLES = {
  classic: {
    label: "Clásico",
    floor: ["#5c4333", "#533c2d"],
    floorBorder: "#412f23",
    rough: {
      base: "#3d3d3d",
      top: "#2a2a2a",
      bottom: "#4a4a4a",
      border: "#1a1a1a",
      cracks: "#555555",
    },
    wall: {
      base: "#2a1e17",
      highlight: "#4a3b30",
      shadow: "#170f0a",
      border: "#120a06",
      cracks: "#1a120c",
    },
  },
  sunlit: {
    label: "Solar",
    floor: ["#d9b879", "#cba766"],
    floorBorder: "#a7814b",
    rough: {
      base: "#8f8067",
      top: "#6f634f",
      bottom: "#a79676",
      border: "#554a3a",
      cracks: "#c5b28d",
    },
    wall: {
      base: "#71503a",
      highlight: "#a57850",
      shadow: "#493123",
      border: "#39261b",
      cracks: "#523728",
    },
  },
  moss: {
    label: "Musgo",
    floor: ["#839568", "#708458"],
    floorBorder: "#526443",
    rough: {
      base: "#59634b",
      top: "#414b37",
      bottom: "#77815e",
      border: "#343d2c",
      cracks: "#929b70",
    },
    wall: {
      base: "#4d4734",
      highlight: "#77704a",
      shadow: "#342f24",
      border: "#29261d",
      cracks: "#393426",
    },
  },
  ice: {
    label: "Hielo",
    floor: ["#9ec9d1", "#83b4c1"],
    floorBorder: "#5c8f9e",
    rough: {
      base: "#6f929b",
      top: "#557781",
      bottom: "#91b1b8",
      border: "#405d65",
      cracks: "#b1d1d6",
    },
    wall: {
      base: "#526d79",
      highlight: "#7b9ba6",
      shadow: "#354b55",
      border: "#2c414a",
      cracks: "#3e5660",
    },
  },
  twilight: {
    label: "Crepúsculo",
    floor: ["#a58cb9", "#8d75a6"],
    floorBorder: "#68557e",
    rough: {
      base: "#6c5a75",
      top: "#51435b",
      bottom: "#8d7794",
      border: "#44394b",
      cracks: "#b19ab7",
    },
    wall: {
      base: "#59465c",
      highlight: "#806684",
      shadow: "#382d3e",
      border: "#2d2533",
      cracks: "#47384d",
    },
  },
} as const;

export type TabernicleVisualStyleId = keyof typeof TABERNICLE_VISUAL_STYLES;
export type TabernicleVisualStyle = (typeof TABERNICLE_VISUAL_STYLES)[TabernicleVisualStyleId];

/**
 * Checks whether a value names one of the five supported visual styles.
 */
export function isTabernicleVisualStyleId(value: string): value is TabernicleVisualStyleId {
  return Object.hasOwn(TABERNICLE_VISUAL_STYLES, value);
}

/**
 * Returns a known visual style, falling back to the original palette for legacy levels.
 */
export function getTabernicleVisualStyle(styleId?: string) {
  if (styleId && isTabernicleVisualStyleId(styleId)) {
    return TABERNICLE_VISUAL_STYLES[styleId];
  }
  return TABERNICLE_VISUAL_STYLES.classic;
}
