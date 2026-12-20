import type { LangSlug } from "@/platform/i18n";
import type { Direction } from "./types";
import {
  GROUP_ISLANDS,
  START_NODE,
  getBridgePath,
  getNodeCoords,
  getPointAlongBridge,
  type IslandBiome,
  type MapNodeDef,
  type MapNodeId,
} from "./levelMapData";

export interface MapCopy {
  start: string;
  locked: string;
  completed: string;
  enter: string;
}

export interface DrawMapParams {
  canvas: HTMLCanvasElement;
  lang: LangSlug;
  fromNode: MapNodeId;
  toNode: MapNodeId;
  moveProgress: number;
  maxUnlockedGroup: number;
  completedGroups: boolean[];
  copy: MapCopy;
  playerImage: HTMLImageElement | null;
  timeSeconds: number;
}

const BIOME_PALETTE: Record<
  IslandBiome,
  { cliff: string; rim: string; top: string; accent: string }
> = {
  dock: { cliff: "#57412d", rim: "#7c5d3f", top: "#a17c55", accent: "#f59e0b" },
  training: { cliff: "#423322", rim: "#3f6212", top: "#65a30d", accent: "#bef264" },
  firstWorld: { cliff: "#5c3317", rim: "#9a3412", top: "#d97706", accent: "#fde047" },
  lavaForest: { cliff: "#2c1a16", rim: "#7c2d12", top: "#991b1b", accent: "#fb923c" },
  ashCaves: { cliff: "#292524", rim: "#44403c", top: "#78716c", accent: "#d6d3d1" },
  floatingIsles: { cliff: "#312e81", rim: "#0e7490", top: "#38bdf8", accent: "#e0f2fe" },
  fireTemple: { cliff: "#450a0a", rim: "#991b1b", top: "#dc2626", accent: "#fef08a" },
  volcanoSummit: { cliff: "#1c1917", rim: "#7f1d1d", top: "#451a03", accent: "#ff5500" },
};

/** Draws the full archipelago level-selection map with islands, bridges, and Taber. */
export function drawIslandMap({
  canvas,
  lang,
  fromNode,
  toNode,
  moveProgress,
  maxUnlockedGroup,
  completedGroups,
  copy,
  playerImage,
  timeSeconds,
}: DrawMapParams): { cameraX: number; worldWidth: number; height: number } {
  const ctx = canvas.getContext("2d");
  if (!ctx) return { cameraX: 0, worldWidth: 1400, height: 600 };

  const width = canvas.clientWidth || canvas.width;
  const height = canvas.clientHeight || canvas.height;
  const worldWidth = Math.max(width, 1360);
  const ratio = window.devicePixelRatio || 1;
  if (canvas.width !== Math.round(width * ratio) || canvas.height !== Math.round(height * ratio)) {
    canvas.width = Math.round(width * ratio);
    canvas.height = Math.round(height * ratio);
  }
  ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
  ctx.clearRect(0, 0, width, height);

  const path = getBridgePath(fromNode, toNode, worldWidth, height);
  const actor = getPointAlongBridge(path, moveProgress);
  const cameraX = Math.max(0, Math.min(worldWidth - width, actor.x - width * 0.45));

  drawOceanBackground(ctx, width, height, cameraX, timeSeconds);
  ctx.save();
  ctx.translate(-cameraX, 0);

  drawAllBridges(ctx, worldWidth, height, maxUnlockedGroup);
  drawIslandNode(ctx, START_NODE, worldWidth, height, {
    selected: toNode === "start",
    available: true,
    completed: false,
    label: copy.start,
    statusText: copy.start,
    timeSeconds,
  });

  const labelLang = lang === "eus" ? "eu" : lang;
  GROUP_ISLANDS.forEach((island, index) => {
    const available = index <= maxUnlockedGroup;
    const completed = completedGroups[index] ?? false;
    drawIslandNode(ctx, island, worldWidth, height, {
      selected: toNode === index,
      available,
      completed,
      label: island.label[labelLang],
      statusText: completed ? copy.completed : available ? copy.enter : copy.locked,
      timeSeconds,
    });
  });

  const isWalking = fromNode !== toNode && moveProgress < 1;
  const frame = isWalking ? Math.floor(timeSeconds * 14) % 8 : 0;
  const facing: Direction = isWalking ? actor.direction : "down";
  drawMapPlayer(ctx, actor.x, actor.y, playerImage, facing, frame, timeSeconds, isWalking);

  ctx.restore();
  return { cameraX, worldWidth, height };
}

/** Draws the volcanic archipelago sea with animated wave crests. */
function drawOceanBackground(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  cameraX: number,
  t: number,
): void {
  const grad = ctx.createLinearGradient(0, 0, 0, height);
  grad.addColorStop(0, "#0c1b2e");
  grad.addColorStop(0.55, "#122940");
  grad.addColorStop(1, "#091422");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, width, height);

  ctx.strokeStyle = "rgba(125, 211, 252, 0.14)";
  ctx.lineWidth = 2;
  ctx.lineCap = "round";
  for (let row = 0; row < 7; row++) {
    const y = (row + 0.6) * (height / 7);
    for (let col = -1; col < 10; col++) {
      const waveX = ((col * 170 - cameraX * 0.4 + t * 18 + row * 55) % (width + 200)) - 100;
      ctx.beginPath();
      ctx.moveTo(waveX, y);
      ctx.quadraticCurveTo(waveX + 20, y - 6, waveX + 40, y);
      ctx.quadraticCurveTo(waveX + 60, y + 6, waveX + 80, y);
      ctx.stroke();
    }
  }
}

/** Draws all connecting bridges between Start and the 7 world islands. */
function drawAllBridges(
  ctx: CanvasRenderingContext2D,
  worldWidth: number,
  height: number,
  maxUnlockedGroup: number,
): void {
  drawBridgeSegment(ctx, getBridgePath("start", 0, worldWidth, height), true, false);
  drawBridgeSegment(
    ctx,
    getBridgePath("start", 1, worldWidth, height),
    maxUnlockedGroup >= 1,
    true,
  );
  drawBridgeSegment(ctx, getBridgePath(0, 1, worldWidth, height), maxUnlockedGroup >= 1, false);

  for (let i = 1; i < GROUP_ISLANDS.length - 1; i++) {
    drawBridgeSegment(
      ctx,
      getBridgePath(i, i + 1, worldWidth, height),
      i + 1 <= maxUnlockedGroup,
      false,
    );
  }
}

/** Renders a wooden plank bridge (solid when unlocked, dashed ghost when locked). */
function drawBridgeSegment(
  ctx: CanvasRenderingContext2D,
  path: { x: number; y: number }[],
  unlocked: boolean,
  isShortcut: boolean,
): void {
  ctx.save();
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  if (!unlocked) ctx.setLineDash([10, 10]);

  ctx.strokeStyle = unlocked ? (isShortcut ? "#9a3412" : "#5c3317") : "rgba(120, 113, 108, 0.35)";
  ctx.lineWidth = unlocked ? 16 : 8;
  tracePath(ctx, path);
  ctx.stroke();

  if (unlocked) {
    ctx.strokeStyle = isShortcut ? "#f59e0b" : "#d97706";
    ctx.lineWidth = 9;
    tracePath(ctx, path);
    ctx.stroke();
  }
  ctx.restore();
}

/** Traces a polyline onto the canvas context. */
function tracePath(ctx: CanvasRenderingContext2D, path: { x: number; y: number }[]): void {
  if (path.length === 0) return;
  ctx.beginPath();
  ctx.moveTo(path[0]!.x, path[0]!.y);
  for (let i = 1; i < path.length; i++) {
    ctx.lineTo(path[i]!.x, path[i]!.y);
  }
}

/** Renders one island with water foam, cliff base, biome top, landmark, and label. */
function drawIslandNode(
  ctx: CanvasRenderingContext2D,
  node: MapNodeDef,
  worldWidth: number,
  height: number,
  opts: {
    selected: boolean;
    available: boolean;
    completed: boolean;
    label: string;
    statusText: string;
    timeSeconds: number;
  },
): void {
  const { x, y } = getNodeCoords(node.id, worldWidth, height);
  const palette = BIOME_PALETTE[node.biome];
  const rx = opts.selected ? 56 : 48;
  const ry = opts.selected ? 36 : 31;

  // Water foam ring
  const foamPulse = Math.sin(opts.timeSeconds * 3 + x * 0.01) * 2.5;
  ctx.strokeStyle = opts.selected ? "rgba(253, 224, 71, 0.75)" : "rgba(186, 230, 253, 0.35)";
  ctx.lineWidth = opts.selected ? 4 : 2;
  ctx.beginPath();
  ctx.ellipse(x, y + 10, rx + 7 + foamPulse, ry + 5 + foamPulse * 0.6, 0, 0, Math.PI * 2);
  ctx.stroke();

  // Island cliff base
  ctx.fillStyle = opts.available ? palette.cliff : "#1c1917";
  ctx.beginPath();
  ctx.ellipse(x, y + 12, rx, ry, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = "#0c0a09";
  ctx.lineWidth = 3;
  ctx.stroke();

  // Island upper plateau
  ctx.fillStyle = opts.available ? palette.top : "#292524";
  ctx.beginPath();
  ctx.ellipse(x, y, rx * 0.94, ry * 0.86, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = opts.available ? palette.rim : "#44403c";
  ctx.lineWidth = 3;
  ctx.stroke();

  if (opts.available) {
    drawBiomeLandmark(ctx, node.biome, x, y - 6, palette.accent);
  }

  drawIslandBadge(ctx, node.id, x, y + 4, opts.available, opts.selected);
  drawIslandCaption(
    ctx,
    x,
    y + ry + 26,
    opts.label,
    opts.statusText,
    opts.available,
    opts.completed,
  );
}

/** Draws a small landmark icon characterizing each island's biome. */
function drawBiomeLandmark(
  ctx: CanvasRenderingContext2D,
  biome: IslandBiome,
  x: number,
  y: number,
  accent: string,
): void {
  ctx.save();
  if (biome === "dock") {
    ctx.fillStyle = "#92400e";
    ctx.fillRect(x - 24, y + 4, 16, 10);
    ctx.fillStyle = accent;
    ctx.beginPath();
    ctx.arc(x + 20, y - 4, 6, 0, Math.PI * 2);
    ctx.fill();
  } else if (biome === "training") {
    ctx.fillStyle = "#15803d";
    ctx.beginPath();
    ctx.arc(x - 22, y - 6, 10, 0, Math.PI * 2);
    ctx.arc(x + 22, y - 4, 8, 0, Math.PI * 2);
    ctx.fill();
  } else if (biome === "firstWorld" || biome === "volcanoSummit") {
    ctx.fillStyle = "#451a03";
    ctx.beginPath();
    ctx.moveTo(x + 12, y + 8);
    ctx.lineTo(x + 24, y - 14);
    ctx.lineTo(x + 36, y + 8);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = accent;
    ctx.beginPath();
    ctx.arc(x + 24, y - 12, 4, 0, Math.PI * 2);
    ctx.fill();
  } else {
    ctx.fillStyle = accent;
    ctx.beginPath();
    ctx.arc(x - 20, y - 6, 5, 0, Math.PI * 2);
    ctx.arc(x + 20, y - 6, 5, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

/** Draws the node number/start pill on top of the island. */
function drawIslandBadge(
  ctx: CanvasRenderingContext2D,
  id: MapNodeId,
  x: number,
  y: number,
  available: boolean,
  selected: boolean,
): void {
  ctx.fillStyle = selected
    ? "#f59e0b"
    : available
      ? "rgba(28, 25, 23, 0.85)"
      : "rgba(28, 25, 23, 0.9)";
  ctx.beginPath();
  ctx.arc(x, y, 15, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = selected ? "#fef08a" : "#78350f";
  ctx.lineWidth = 2.5;
  ctx.stroke();

  ctx.fillStyle = selected ? "#1c1917" : available ? "#fef3c7" : "#78716c";
  ctx.font = "900 13px sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(id === "start" ? "S" : `${id + 1}`, x, y + 1);
}

/** Draws the island's title and status pill below the cliff. */
function drawIslandCaption(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  label: string,
  statusText: string,
  available: boolean,
  completed: boolean,
): void {
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.font = "900 13px sans-serif";
  ctx.fillStyle = "rgba(12, 10, 9, 0.85)";
  const pillW = Math.max(92, ctx.measureText(label).width + 20);
  ctx.beginPath();
  ctx.roundRect(x - pillW / 2, y - 12, pillW, 38, 10);
  ctx.fill();
  ctx.strokeStyle = available ? "rgba(245, 158, 11, 0.45)" : "rgba(87, 83, 78, 0.4)";
  ctx.lineWidth = 1.5;
  ctx.stroke();

  ctx.fillStyle = available ? "#fef3c7" : "#a8a29e";
  ctx.fillText(label, x, y - 1);

  ctx.font = "700 10px sans-serif";
  ctx.fillStyle = completed ? "#86efac" : available ? "#fbbf24" : "#78716c";
  ctx.fillText(statusText, x, y + 14);
}

/** Draws Taber on the map standing or walking in the 4 cardinal directions. */
function drawMapPlayer(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  image: HTMLImageElement | null,
  direction: Direction,
  frame: number,
  t: number,
  isWalking: boolean,
): void {
  const bob = isWalking ? 0 : Math.sin(t * 4) * 2;
  ctx.fillStyle = "rgba(0, 0, 0, 0.35)";
  ctx.beginPath();
  ctx.ellipse(x, y + 4, 15, 6, 0, 0, Math.PI * 2);
  ctx.fill();

  if (image?.complete && image.naturalWidth > 0) {
    const frameW = image.naturalWidth / 8;
    const frameH = image.naturalHeight / 4;
    const row = direction === "down" ? 0 : direction === "up" ? 1 : direction === "left" ? 2 : 3;
    ctx.drawImage(
      image,
      frame * frameW,
      row * frameH,
      frameW,
      frameH,
      x - 26,
      y - 46 + bob,
      52,
      52,
    );
    return;
  }

  ctx.fillStyle = "#fbbf24";
  ctx.beginPath();
  ctx.arc(x, y - 14 + bob, 13, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = "#1c1917";
  ctx.lineWidth = 2.5;
  ctx.stroke();
}
