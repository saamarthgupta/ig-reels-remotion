import { REEL_HEIGHT, REEL_WIDTH, type Layout } from "../reel/config";
import { LABEL_FONT, TITLE_FONT } from "../reel/fonts";
import { loadImage } from "../reel/images";
import { CARD_RADIUS } from "../reel/rim";

export { CARD_RADIUS };
export const SHADOW_MARGIN = 120;
export const SHADOW_SCALE = 0.25;
export const LABEL_HEIGHT = 196;
export const TITLE_HEIGHT = 200;
export const RULER_FONT = "34px 'Helvetica Neue', Helvetica, Arial, sans-serif";
export const RULER_INK = "#f4f7fa";
export const MARKER_WIDTH = 200;
export const MARKER_HEIGHT = 60;

const PHOTO = { x: 40, y: 78, width: 500, height: 686, radius: 10 };

/** A canvas that is drawn in layout units and stored at `scale` pixels per unit. */
export function createCanvas(width: number, height: number, scale = 1): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement("canvas");
  canvas.width = Math.ceil(width * scale);
  canvas.height = Math.ceil(height * scale);
  const context = canvas.getContext("2d");
  if (!context) throw new Error("Canvas is unavailable");
  context.scale(canvas.width / width, canvas.height / height);
  return [canvas, context];
}

export { loadImage };

function roundedRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

/** Matches a CSS linear-gradient(angle) over the given box. */
function cssGradient(ctx: CanvasRenderingContext2D, angle: number, x: number, y: number, w: number, h: number) {
  const radians = (angle * Math.PI) / 180;
  const dx = Math.sin(radians);
  const dy = -Math.cos(radians);
  const half = (Math.abs(w * dx) + Math.abs(h * dy)) / 2;
  const cx = x + w / 2;
  const cy = y + h / 2;
  return ctx.createLinearGradient(cx - dx * half, cy - dy * half, cx + dx * half, cy + dy * half);
}

function drawCover(ctx: CanvasRenderingContext2D, image: HTMLImageElement, x: number, y: number, w: number, h: number, focusY: number) {
  const scale = Math.max(w / image.naturalWidth, h / image.naturalHeight);
  const width = image.naturalWidth * scale;
  const height = image.naturalHeight * scale;
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(image, x + (w - width) / 2, y + (h - height) * focusY, width, height);
}

export function drawBackground(image: HTMLImageElement, scale: number): HTMLCanvasElement {
  const [canvas, ctx] = createCanvas(REEL_WIDTH, REEL_HEIGHT, scale);
  ctx.fillStyle = "#0a1a2c";
  ctx.fillRect(0, 0, REEL_WIDTH, REEL_HEIGHT);
  drawCover(ctx, image, 0, 0, REEL_WIDTH, REEL_HEIGHT, 0.5);
  return canvas;
}

export function drawBackgroundTint(): HTMLCanvasElement {
  const [canvas, ctx] = createCanvas(4, REEL_HEIGHT);
  const gradient = ctx.createLinearGradient(0, 0, 0, REEL_HEIGHT);
  gradient.addColorStop(0, "rgba(70,120,175,0.45)");
  gradient.addColorStop(0.14, "rgba(215,228,236,0.5)");
  gradient.addColorStop(0.22, "rgba(190,210,225,0.3)");
  gradient.addColorStop(0.32, "rgba(30,65,105,0.3)");
  gradient.addColorStop(0.5, "rgba(12,35,62,0.5)");
  gradient.addColorStop(0.75, "rgba(5,18,34,0.75)");
  gradient.addColorStop(1, "rgba(2,10,20,0.95)");
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, 4, REEL_HEIGHT);
  return canvas;
}

function drawPhotoInset(ctx: CanvasRenderingContext2D, scale: number) {
  const { x, y, width, height, radius } = PHOTO;
  ctx.save();
  roundedRect(ctx, x, y, width, height, radius);
  ctx.clip();
  const gloss = cssGradient(ctx, 125, x, y, width, height);
  gloss.addColorStop(0, "rgba(255,255,255,0.14)");
  gloss.addColorStop(0.38, "rgba(255,255,255,0)");
  ctx.fillStyle = gloss;
  ctx.fillRect(x, y, width, height);

  const away = 4000;
  ctx.beginPath();
  ctx.rect(x - 100 - away, y - 100, width + 200, height + 200);
  ctx.rect(x - away, y, width, height);
  ctx.shadowColor = "rgba(0,0,0,0.22)";
  // Canvas shadows ignore the transform, so they are given in real pixels.
  ctx.shadowBlur = 18 * scale;
  ctx.shadowOffsetX = away * scale;
  ctx.shadowOffsetY = 6 * scale;
  ctx.fillStyle = "#000";
  ctx.fill("evenodd");
  ctx.restore();

  roundedRect(ctx, x + 1, y + 1, width - 2, height - 2, radius - 1);
  ctx.lineWidth = 2;
  ctx.strokeStyle = "rgba(0,0,0,0.18)";
  ctx.stroke();
}

/** Soft paper edge, lighter on the front lip and a little darker toward the back. */
export function drawCardEdge(): HTMLCanvasElement {
  const [canvas, ctx] = createCanvas(32, 8);
  const edge = ctx.createLinearGradient(0, 0, 32, 0);
  edge.addColorStop(0, "#f7f5ef");
  edge.addColorStop(0.42, "#efece4");
  edge.addColorStop(1, "#d5d0c6");
  ctx.fillStyle = edge;
  ctx.fillRect(0, 0, 32, 8);
  return canvas;
}

export function drawCard(image: HTMLImageElement, layout: Layout, scale: number): HTMLCanvasElement {
  const { cardWidth: w, cardHeight: h } = layout;
  const [canvas, ctx] = createCanvas(w, h, scale);
  const paper = cssGradient(ctx, 160, 0, 0, w, h);
  paper.addColorStop(0, "#f8f6f0");
  paper.addColorStop(0.55, "#f1efe8");
  paper.addColorStop(1, "#e2dfd6");
  roundedRect(ctx, 0, 0, w, h, CARD_RADIUS);
  ctx.fillStyle = paper;
  ctx.fill();
  ctx.save();
  roundedRect(ctx, PHOTO.x, PHOTO.y, PHOTO.width, PHOTO.height, PHOTO.radius);
  ctx.clip();
  drawCover(ctx, image, PHOTO.x, PHOTO.y, PHOTO.width, PHOTO.height, 0.3);
  ctx.restore();
  drawPhotoInset(ctx, scale);
  return canvas;
}

export function drawCardShadow(layout: Layout): HTMLCanvasElement {
  const [canvas, ctx] = createCanvas(
    (layout.cardWidth + SHADOW_MARGIN * 2) * SHADOW_SCALE,
    (layout.cardHeight + SHADOW_MARGIN * 2) * SHADOW_SCALE,
  );
  const away = 4000;
  ctx.scale(SHADOW_SCALE, SHADOW_SCALE);
  ctx.shadowColor = "rgb(5,15,30)";
  ctx.shadowBlur = 50 * SHADOW_SCALE;
  ctx.shadowOffsetX = away * SHADOW_SCALE;
  roundedRect(ctx, SHADOW_MARGIN - away, SHADOW_MARGIN, layout.cardWidth, layout.cardHeight, CARD_RADIUS);
  ctx.fill();
  return canvas;
}

/** Baseline that centres a line of text the way CSS does. */
function centeredBaseline(ctx: CanvasRenderingContext2D, centerY: number, size: number): number {
  const metrics = ctx.measureText("Hg");
  const ascent = metrics.fontBoundingBoxAscent ?? size * 0.8;
  const descent = metrics.fontBoundingBoxDescent ?? size * 0.2;
  return centerY + (ascent - descent) / 2;
}

export function drawLabel(label: string, layout: Layout, scale: number): HTMLCanvasElement {
  const [canvas, ctx] = createCanvas(layout.cardWidth, LABEL_HEIGHT, scale);
  const size = Math.min(64, 1050 / Math.max(1, label.length));
  ctx.font = `${size}px ${LABEL_FONT}`;
  ctx.textAlign = "center";
  ctx.fillStyle = "#2a2a2a";
  ctx.fillText(label, layout.cardWidth / 2, centeredBaseline(ctx, LABEL_HEIGHT / 2, size));
  return canvas;
}

function drawSpacedText(ctx: CanvasRenderingContext2D, text: string, centerX: number, baseline: number, spacing: number) {
  const letters = Array.from(text);
  if (/[^\u0000-\u024f\u2000-\u206f]/.test(text)) {
    // Scripts that join letters, and emoji, have to be drawn as one run.
    const x = centerX - ctx.measureText(text).width / 2;
    ctx.fillText(text, x, baseline);
    ctx.strokeText(text, x, baseline);
    return;
  }
  const total = ctx.measureText(text).width + spacing * letters.length;
  const start = centerX - total / 2;
  let prefix = "";
  letters.forEach((letter, i) => {
    const x = start + ctx.measureText(prefix).width + spacing * i;
    ctx.fillText(letter, x, baseline);
    ctx.strokeText(letter, x, baseline);
    prefix += letter;
  });
}

export function drawTitle(title: string, scale: number): HTMLCanvasElement {
  const [canvas, ctx] = createCanvas(REEL_WIDTH, TITLE_HEIGHT, scale);
  const size = Math.min(100, 2300 / Math.max(1, title.length));
  ctx.font = `${size}px ${TITLE_FONT}`;
  ctx.fillStyle = "#121820";
  ctx.strokeStyle = "#121820";
  ctx.lineWidth = 1.5;
  drawSpacedText(ctx, title, REEL_WIDTH / 2, centeredBaseline(ctx, TITLE_HEIGHT / 2, size), 2);
  return canvas;
}

export function drawMarker(number: number, scale: number): HTMLCanvasElement {
  const [canvas, ctx] = createCanvas(MARKER_WIDTH, MARKER_HEIGHT, scale);
  const centerY = MARKER_HEIGHT / 2;
  ctx.shadowColor = "rgba(0,20,40,0.5)";
  ctx.shadowBlur = 6 * scale;
  ctx.shadowOffsetY = scale;
  ctx.fillStyle = RULER_INK;
  ctx.fillRect(MARKER_WIDTH - 84, centerY - 6, 84, 12);
  ctx.font = RULER_FONT;
  ctx.textAlign = "right";
  ctx.fillText(String(number).padStart(2, "0"), MARKER_WIDTH - 98, centeredBaseline(ctx, centerY, 34));
  return canvas;
}
