import type { GameState } from "../types";

/** Splits help text into lines that fit within the speech bubble. */
function wrapText(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string[] {
  const words = text.trim().split(/\s+/);
  const lines: string[] = [];
  let line = "";

  for (const word of words) {
    const candidate = line ? `${line} ${word}` : word;
    if (line && ctx.measureText(candidate).width > maxWidth) {
      lines.push(line);
      line = word;
    } else {
      line = candidate;
    }
  }
  if (line) lines.push(line);
  return lines;
}

/**
 * Draws a comic-style help bubble whose tail points toward the player.
 */
export function renderHelpBubble(
  ctx: CanvasRenderingContext2D,
  state: GameState,
  text: string,
  width: number,
  height: number,
  cellW: number,
  cellH: number,
): void {
  const fontSize = Math.max(10, Math.min(cellW, cellH) * 0.46);
  const paddingX = Math.max(8, cellW * 0.28);
  const paddingY = Math.max(6, cellH * 0.2);
  const maxBubbleWidth = Math.min(width - 12, Math.max(cellW * 5, width * 0.68));
  const maxTextWidth = maxBubbleWidth - paddingX * 2;
  const lineHeight = fontSize * 1.28;

  ctx.save();
  ctx.font = `bold ${fontSize}px Coiny, sans-serif`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  const lines = wrapText(ctx, text, maxTextWidth);
  const bubbleWidth = Math.min(
    maxBubbleWidth,
    Math.max(cellW * 2.4, ...lines.map((line) => ctx.measureText(line).width + paddingX * 2)),
  );
  const bubbleHeight = lines.length * lineHeight + paddingY * 2;
  const playerCenterX = (state.player.x + 0.5) * cellW;
  const playerTopY = state.player.y * cellH;
  const tailHeight = Math.max(7, cellH * 0.34);
  const gap = Math.max(2, cellH * 0.08);
  const spaceAbove = playerTopY - 4;
  const spaceBelow = height - playerTopY - cellH - 4;
  const placeAbove = spaceAbove >= bubbleHeight + tailHeight + gap || spaceAbove >= spaceBelow;
  const rawX = playerCenterX - bubbleWidth / 2;
  const bubbleX = Math.max(4, Math.min(width - bubbleWidth - 4, rawX));
  const desiredBubbleY = placeAbove
    ? playerTopY - bubbleHeight - tailHeight - gap
    : playerTopY + cellH + gap;
  const bubbleY = Math.max(4, Math.min(height - bubbleHeight - tailHeight - 4, desiredBubbleY));
  const tailX = Math.max(
    bubbleX + cellW * 0.45,
    Math.min(bubbleX + bubbleWidth - cellW * 0.45, playerCenterX),
  );
  const tailBaseY = placeAbove ? bubbleY + bubbleHeight : bubbleY;
  const tailTipY = placeAbove ? tailBaseY + tailHeight : tailBaseY - tailHeight;
  const radius = Math.min(12, fontSize * 0.65);

  ctx.shadowColor = "rgba(0, 0, 0, 0.45)";
  ctx.shadowBlur = Math.max(3, cellH * 0.16);
  ctx.fillStyle = "#fffdf2";
  ctx.strokeStyle = "#3b2415";
  ctx.lineWidth = Math.max(2, cellH * 0.08);
  ctx.beginPath();
  ctx.roundRect(bubbleX, bubbleY, bubbleWidth, bubbleHeight, radius);
  ctx.fill();
  ctx.stroke();
  ctx.shadowColor = "transparent";
  ctx.shadowBlur = 0;

  ctx.beginPath();
  ctx.moveTo(tailX - cellW * 0.23, tailBaseY);
  ctx.lineTo(playerCenterX, tailTipY);
  ctx.lineTo(tailX + cellW * 0.23, tailBaseY);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = "#fffdf2";
  ctx.fillRect(tailX - cellW * 0.2, tailBaseY - ctx.lineWidth / 2, cellW * 0.4, ctx.lineWidth);

  ctx.fillStyle = "#2b211b";
  const textStartY = bubbleY + paddingY + lineHeight / 2;
  lines.forEach((line, index) => {
    ctx.fillText(line, bubbleX + bubbleWidth / 2, textStartY + index * lineHeight);
  });
  ctx.restore();
}
