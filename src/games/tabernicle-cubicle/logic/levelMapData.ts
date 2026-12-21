import type { Direction } from "./types";

export type MapNodeId = "start" | number;

export type IslandBiome =
  | "dock"
  | "training"
  | "firstWorld"
  | "lavaForest"
  | "ashCaves"
  | "floatingIsles"
  | "fireTemple"
  | "volcanoSummit";

export interface MapNodeDef {
  id: MapNodeId;
  artworkIndex?: number;
  xRatio: number;
  yRatio: number;
  biome: IslandBiome;
  label: {
    es: string;
    en: string;
    eu: string;
  };
}

export const START_NODE: MapNodeDef = {
  id: "start",
  artworkIndex: 0,
  xRatio: 0.08,
  yRatio: 0.72,
  biome: "dock",
  label: { es: "Salida", en: "Start", eu: "Irteera" },
};

export const GROUP_ISLANDS: MapNodeDef[] = [
  {
    id: 0,
    artworkIndex: 1,
    xRatio: 0.22,
    yRatio: 0.72,
    biome: "training",
    label: { es: "Aprendizaje", en: "Training", eu: "Ikaskuntza" },
  },
  {
    id: 1,
    artworkIndex: 2,
    xRatio: 0.22,
    yRatio: 0.32,
    biome: "firstWorld",
    label: { es: "Primer mundo", en: "First world", eu: "Lehen mundua" },
  },
  {
    id: 2,
    xRatio: 0.39,
    yRatio: 0.56,
    biome: "lavaForest",
    label: { es: "Bosque de Lava", en: "Lava Forest", eu: "Labako Basoa" },
  },
  {
    id: 3,
    xRatio: 0.54,
    yRatio: 0.3,
    biome: "ashCaves",
    label: { es: "Cuevas de Ceniza", en: "Ash Caves", eu: "Errauts Kobak" },
  },
  {
    id: 4,
    xRatio: 0.69,
    yRatio: 0.64,
    biome: "floatingIsles",
    label: { es: "Islas Flotantes", en: "Floating Isles", eu: "Uharte Hegalariak" },
  },
  {
    id: 5,
    xRatio: 0.83,
    yRatio: 0.32,
    biome: "fireTemple",
    label: { es: "Templo del Fuego", en: "Fire Temple", eu: "Suaren Tenplua" },
  },
  {
    id: 6,
    xRatio: 0.94,
    yRatio: 0.62,
    biome: "volcanoSummit",
    label: { es: "Cumbre del Volcán", en: "Volcano Summit", eu: "Sumendiaren Gailurra" },
  },
];

/**
 * Resolves the next island/node when pressing a direction on the adventure map.
 * From Start: Right enters Training (0), Up skips directly to First World (1).
 */
export function getNextMapNode(
  current: MapNodeId,
  direction: Direction,
  maxUnlockedGroup: number,
): MapNodeId {
  if (current === "start") {
    if (direction === "right") return 0;
    if (direction === "up" && maxUnlockedGroup >= 1) return 1;
    return "start";
  }

  if (current === 0) {
    if (direction === "left") return "start";
    if ((direction === "up" || direction === "right") && maxUnlockedGroup >= 1) return 1;
    return 0;
  }

  if (current === 1) {
    if (direction === "down") return "start";
    if (direction === "left") return 0;
    if (direction === "right" && maxUnlockedGroup >= 2) return 2;
    return 1;
  }

  if (direction === "left") return current - 1;
  if (
    direction === "right" &&
    current + 1 <= maxUnlockedGroup &&
    current + 1 < GROUP_ISLANDS.length
  ) {
    return current + 1;
  }
  return current;
}

/** Converts a node's normalized coordinates into canvas world coordinates. */
export function getNodeCoords(
  nodeId: MapNodeId,
  worldWidth: number,
  height: number,
): { x: number; y: number } {
  const node = nodeId === "start" ? START_NODE : (GROUP_ISLANDS[nodeId] ?? START_NODE);
  return {
    x: node.xRatio * worldWidth,
    y: node.yRatio * height,
  };
}

/** Builds an orthogonal bridge waypoint list between two adjacent map nodes. */
export function getBridgePath(
  fromId: MapNodeId,
  toId: MapNodeId,
  worldWidth: number,
  height: number,
): { x: number; y: number }[] {
  const from = getNodeCoords(fromId, worldWidth, height);
  const to = getNodeCoords(toId, worldWidth, height);
  if (fromId === toId) return [from];

  // Direct vertical/L-shaped shortcut between Start and Group 1
  if ((fromId === "start" && toId === 1) || (fromId === 1 && toId === "start")) {
    const corner = fromId === "start" ? { x: from.x, y: to.y } : { x: to.x, y: from.y };
    return [from, corner, to];
  }

  if (Math.abs(from.y - to.y) < 4) return [from, to];
  if (Math.abs(from.x - to.x) < 4) return [from, to];

  const midX = (from.x + to.x) / 2;
  return [from, { x: midX, y: from.y }, { x: midX, y: to.y }, to];
}

/** Returns the total pixel length of a bridge polyline. */
export function getBridgePathLength(path: { x: number; y: number }[]): number {
  let total = 0;
  for (let i = 0; i < path.length - 1; i++) {
    total += Math.hypot(path[i + 1]!.x - path[i]!.x, path[i + 1]!.y - path[i]!.y);
  }
  return total;
}

/** Interpolates position and facing direction along a bridge path. */
export function getPointAlongBridge(
  path: { x: number; y: number }[],
  progress: number,
): { x: number; y: number; direction: Direction } {
  if (path.length <= 1) {
    return { x: path[0]?.x ?? 0, y: path[0]?.y ?? 0, direction: "down" };
  }

  const clamped = Math.max(0, Math.min(1, progress));
  const lengths = path
    .slice(0, -1)
    .map((pt, i) => Math.hypot(path[i + 1]!.x - pt.x, path[i + 1]!.y - pt.y));
  const total = lengths.reduce((sum, len) => sum + len, 0);
  if (total === 0) {
    return { x: path[0]!.x, y: path[0]!.y, direction: "down" };
  }

  let remaining = total * clamped;
  for (let i = 0; i < lengths.length; i++) {
    const segLen = lengths[i]!;
    if (remaining <= segLen || i === lengths.length - 1) {
      const a = path[i]!;
      const b = path[i + 1]!;
      const t = segLen === 0 ? 1 : remaining / segLen;
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const direction: Direction =
        Math.abs(dx) >= Math.abs(dy) ? (dx >= 0 ? "right" : "left") : dy >= 0 ? "down" : "up";
      return {
        x: a.x + dx * t,
        y: a.y + dy * t,
        direction,
      };
    }
    remaining -= segLen;
  }

  const last = path[path.length - 1]!;
  return { x: last.x, y: last.y, direction: "down" };
}
