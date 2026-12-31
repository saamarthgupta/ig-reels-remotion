import { REEL_HEIGHT, REEL_WIDTH, type OutfitRecapConfig, type OutfitSlot } from "../reel/config";
import { releaseImage } from "../reel/images";
import { smoothstep } from "../reel/math";
import { BLUR_LEVELS } from "../reel/MotionBlur";
import { getCardPose, getDeckSize, type CardPose } from "../reel/pose";
import { CARD_THICKNESS, getRimPieces, rimFacesCamera, rimMatrix, type RimPiece } from "../reel/rim";
import { buildTimeline, getDeckState, type DeckState, type Timeline } from "../reel/timeline";
import { Painter } from "./gl";
import * as art from "./textures";

const SHUTTER_SECONDS = 1 / 60;
const IDENTITY = new DOMMatrix().toFloat32Array();
const INK: [number, number, number] = [244 / 255, 247 / 255, 250 / 255];
const RULER_HEIGHT = 440;
const SUB_TICKS = 3;
/** Memory limit for card textures, counted in 1080p-sized cards (about 140 MB). */
const CARD_BUDGET = 48;

export type VideoFormat = { width: number; height: number; fps: number };

/** Sharper textures above 1080p, limited so that a long reel still fits in memory. */
function getCardScale(format: VideoFormat, count: number): number {
  const wanted = format.width / REEL_WIDTH;
  if (wanted <= 1) return 1;
  return Math.max(1, Math.min(wanted, Math.sqrt(CARD_BUDGET / count)));
}

async function loadPhoto(slot: OutfitSlot, scale: number): Promise<HTMLImageElement> {
  if (scale > 1 && slot.loadOriginal) {
    try {
      return await slot.loadOriginal();
    } catch {
      // The original may have moved since it was added; the stored copy still works.
    }
  }
  return art.loadImage(slot.src);
}

type CardTextures = { face: WebGLTexture; label: WebGLTexture };

/** Smaller textures for the live preview, reduced further for long reels. */
function getPreviewCardScale(format: VideoFormat, count: number): number {
  const limit = count > 12 ? 0.35 : 0.6;
  return Math.min(limit, (format.width / REEL_WIDTH) * 1.2);
}
type VisibleCard = { index: number; pose: CardPose; blur: number };

function backToFront(a: VisibleCard, b: VisibleCard): number {
  return a.pose.zIndex - b.pose.zIndex;
}

function getBlur(current: CardPose, previous: CardPose): number {
  const travel = Math.hypot(current.x - previous.x, current.y - previous.y) + Math.abs(current.yaw - previous.yaw) * 4;
  let level = 0;
  for (const amount of BLUR_LEVELS) if (travel * 0.18 >= amount * 0.75) level = amount;
  return level;
}

/** The same transform chain the CSS version of the card uses. */
function cardMatrix(pose: CardPose): DOMMatrix {
  const perspective = new DOMMatrix();
  perspective.m34 = -1 / 1800;
  return new DOMMatrix()
    .translateSelf(REEL_WIDTH / 2 + pose.x, pose.y)
    .scaleSelf(pose.scale, pose.scale, 1)
    .rotateSelf(0, 0, pose.roll)
    .multiplySelf(perspective)
    .rotateSelf(pose.pitch, 0, 0)
    .rotateSelf(0, pose.yaw, 0);
}

export class Scene {
  readonly painter: Painter;
  frameCount: number;
  private timeline: Timeline;
  private background!: WebGLTexture;
  private tint!: WebGLTexture;
  private title!: WebGLTexture;
  private shadow!: WebGLTexture;
  private edge!: WebGLTexture;
  private rim: RimPiece[] = [];
  private cards: CardTextures[] = [];
  private markers: WebGLTexture[] = [];
  private faces = new Map<string, WebGLTexture>();
  private disposed = false;

  constructor(
    private config: OutfitRecapConfig,
    private format: VideoFormat,
    private preview = false,
  ) {
    this.timeline = buildTimeline(config);
    this.frameCount = Math.ceil(this.timeline.duration * format.fps);
    this.painter = new Painter(format.width, format.height, preview);
  }

  get duration(): number {
    return this.timeline.duration;
  }

  get ready(): boolean {
    return this.cards.length > 0;
  }

  /** Switches to a lower format while keeping the textures already loaded. */
  setFormat(format: VideoFormat) {
    this.format = format;
    this.frameCount = Math.ceil(this.timeline.duration * format.fps);
    this.painter.resize(format.width, format.height);
  }

  /** Average milliseconds the graphics chip needs for one frame, sampled across the reel. */
  measureFrameMs(): number {
    this.drawFrame(0);
    this.painter.finish();
    const started = performance.now();
    let samples = 0;
    while (samples < 8 && (samples < 2 || performance.now() - started < 400)) {
      this.drawFrame(Math.floor(((samples + 0.37) / 8) * this.frameCount));
      this.painter.finish();
      samples++;
    }
    return (performance.now() - started) / samples;
  }

  async load() {
    this.painter.resize(this.format.width, this.format.height);
    await this.update(this.config);
  }

  /** Loads what `config` needs and reuses photos that are already loaded. */
  async update(config: OutfitRecapConfig) {
    const { painter } = this;
    const ratio = this.format.width / REEL_WIDTH;
    const scale = this.preview ? Math.min(1, ratio * 1.5) : Math.max(1, ratio);
    const count = config.slots.length;
    const cardScale = this.preview ? getPreviewCardScale(this.format, count) : getCardScale(this.format, count);

    if (!this.background) {
      const image = await art.loadImage(config.backgroundSrc);
      if (this.disposed) return;
      this.background = painter.texture(art.drawBackground(image, this.preview ? ratio : 1));
      this.tint = painter.texture(art.drawBackgroundTint());
      this.shadow = painter.texture(art.drawCardShadow(config.layout));
      this.edge = painter.texture(art.drawCardEdge());
      this.rim = getRimPieces(config.layout.cardWidth, config.layout.cardHeight);
    }

    const faces: WebGLTexture[] = [];
    const used = new Set<string>();
    for (const slot of config.slots) {
      const src = (this.preview && slot.previewSrc) || slot.src;
      const key = `${cardScale.toFixed(2)} ${src}`;
      used.add(key);
      let face = this.faces.get(key);
      if (!face) {
        const image = await loadPhoto({ ...slot, src }, cardScale);
        if (this.disposed) return;
        const card = art.drawCard(image, config.layout, cardScale);
        if (image.src !== src) URL.revokeObjectURL(image.src);
        releaseImage(image);
        face = painter.texture(card, true);
        this.faces.set(key, face);
      }
      faces.push(face);
    }
    painter.checkAlive();

    // Swap everything at once so a frame never mixes old and new content.
    for (const card of this.cards) painter.release(card.label);
    if (this.title) painter.release(this.title);
    for (const [key, face] of this.faces) {
      if (used.has(key)) continue;
      painter.release(face);
      this.faces.delete(key);
    }
    this.title = painter.texture(art.drawTitle(config.title, scale));
    this.cards = config.slots.map((slot, i) => ({
      face: faces[i],
      label: painter.texture(art.drawLabel(slot.label, config.layout, cardScale), true),
    }));
    while (this.markers.length < count) {
      this.markers.push(painter.texture(art.drawMarker(this.markers.length + 1, scale)));
    }
    this.config = config;
    this.timeline = buildTimeline(config);
    this.frameCount = Math.ceil(this.timeline.duration * this.format.fps);
  }

  drawFrame(frame: number) {
    this.drawAt(frame / this.format.fps);
  }

  drawAt(seconds: number) {
    const { painter, config, timeline } = this;
    const earlier = Math.max(0, seconds - SHUTTER_SECONDS);
    const state = getDeckState(seconds, timeline);
    const previousState = getDeckState(earlier, timeline);

    const zoom = 1.04 + (seconds / (this.frameCount / this.format.fps)) * 0.06;
    const width = REEL_WIDTH * zoom;
    const height = REEL_HEIGHT * zoom;
    painter.draw({ texture: this.background, transform: IDENTITY, x: (REEL_WIDTH - width) / 2, y: (REEL_HEIGHT - height) / 2, width, height });
    painter.draw({ texture: this.tint, transform: IDENTITY, x: 0, y: 0, width: REEL_WIDTH, height: REEL_HEIGHT });

    const reveal = smoothstep(0, 0.5, seconds);
    painter.draw({
      texture: this.title,
      transform: IDENTITY,
      x: 0,
      y: config.layout.titleY - art.TITLE_HEIGHT / 2 + (1 - reveal) * 20,
      width: REEL_WIDTH,
      height: art.TITLE_HEIGHT,
      opacity: reveal,
    });
    this.drawRuler(state);

    const total = config.slots.length;
    const visible: VisibleCard[] = [];
    for (let index = 0; index < getDeckSize(total); index++) {
      const pose = getCardPose(index, state, config.layout, total, seconds);
      if (pose.opacity <= 0.01) continue;
      if (this.preview) {
        visible.push({ index, pose, blur: 0 });
        continue;
      }
      const previous = getCardPose(index, previousState, config.layout, total, earlier);
      visible.push({ index, pose, blur: getBlur(pose, previous) });
    }
    visible.sort(backToFront);
    for (const card of visible) this.drawCard(card);
    painter.checkAlive();
  }

  private drawRuler(state: DeckState) {
    const total = this.timeline.total;
    const top = this.config.layout.titleY + 90;
    const spacing = RULER_HEIGHT / Math.max(1, total - 1);
    for (let i = 0; i <= (total - 1) * SUB_TICKS; i++) {
      const major = i % SUB_TICKS === 0;
      const visited = major && state.visited.includes(i / SUB_TICKS);
      const width = visited ? 44 : major ? 30 : 18;
      this.painter.draw({
        texture: this.painter.white,
        transform: IDENTITY,
        x: REEL_WIDTH - 8 - width,
        y: top + (i * spacing) / SUB_TICKS,
        width,
        height: visited ? 6 : 3,
        color: INK,
        opacity: visited ? 1 : major ? 0.7 : 0.4,
      });
    }
    const wrapped = ((state.position % total) + total) % total;
    this.painter.draw({
      texture: this.markers[state.activeIndex],
      transform: IDENTITY,
      x: REEL_WIDTH - art.MARKER_WIDTH,
      y: top + Math.min(wrapped, total - 1) * spacing + 1 - art.MARKER_HEIGHT / 2,
      width: art.MARKER_WIDTH,
      height: art.MARKER_HEIGHT,
    });
  }

  private drawCard({ index, pose, blur }: VisibleCard) {
    const { cardWidth: w, cardHeight: h } = this.config.layout;
    const textures = this.cards[index % this.cards.length];
    const isBack = pose.yaw < -90;
    const base = cardMatrix(pose);
    const halfThickness = CARD_THICKNESS / 2;
    const face = isBack
      ? base.translate(0, 0, -halfThickness).rotateSelf(0, 180, 0)
      : base.translate(0, 0, halfThickness);
    const transform = face.toFloat32Array();

    // The blur is measured on screen, so widen it across a card turned sideways.
    const facing = Math.max(0.3, Math.abs(Math.cos((pose.yaw * Math.PI) / 180)));
    const common = {
      transform,
      opacity: pose.opacity,
      shade: isBack ? Math.max(pose.shade, 0.4) : pose.shade,
      blurX: (blur * 0.7) / pose.scale / facing,
      blurY: blur / pose.scale,
    };

    const lift = isBack ? 0 : pose.lift;
    const margin = art.SHADOW_MARGIN;
    this.painter.draw({
      texture: this.shadow,
      transform,
      x: -w / 2 - margin,
      y: -h / 2 - margin + 10 + 25 * lift,
      width: w + margin * 2,
      height: h + margin * 2,
      opacity: pose.opacity * (isBack ? 0.35 : 0.3 + 0.15 * lift),
    });
    this.drawCardRim(base, pose, blur, facing, false);
    this.painter.draw({ ...common, texture: textures.face, x: -w / 2, y: -h / 2, width: w, height: h });
    if (!isBack) {
      this.painter.draw({ ...common, texture: textures.label, x: -w / 2, y: h / 2 - art.LABEL_HEIGHT, width: w, height: art.LABEL_HEIGHT });
    }
    this.drawCardRim(base, pose, blur, facing, true);
  }

  private drawCardRim(base: DOMMatrix, pose: CardPose, blur: number, facing: number, frontOnly: boolean) {
    const rimBlur = blur / pose.scale;
    for (const piece of this.rim) {
      if (frontOnly && !rimFacesCamera(pose, piece)) continue;
      this.painter.draw({
        texture: this.edge,
        transform: rimMatrix(base, piece),
        x: -CARD_THICKNESS / 2,
        y: -piece.length / 2,
        width: CARD_THICKNESS,
        height: piece.length,
        opacity: pose.opacity,
        shade: pose.shade,
        blurX: rimBlur,
        blurY: (rimBlur * 0.7) / facing,
      });
    }
  }

  dispose() {
    this.disposed = true;
    this.cards = [];
    this.painter.dispose();
  }
}
