export const PRIZE_DEFINITIONS = {
  a: { emoji: "🍦", label: "Helado", score: 400 },
  b: { emoji: "🍩", label: "Dónut", score: 600 },
  c: { emoji: "🍰", label: "Pastel", score: 1000 },
  d: { emoji: "🍨", label: "Copa de helado", score: 1500 },
} as const;

export type PrizeMarker = keyof typeof PRIZE_DEFINITIONS;

/**
 * Resolves the collectible definition for a serialized one-cell prize marker.
 */
export function getPrizeDefinition(marker: string) {
  return Object.hasOwn(PRIZE_DEFINITIONS, marker)
    ? PRIZE_DEFINITIONS[marker as PrizeMarker]
    : undefined;
}
