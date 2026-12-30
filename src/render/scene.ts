import { REEL_FPS, REEL_HEIGHT, REEL_WIDTH, type OutfitRecapConfig } from "../reel/config";
import { smoothstep } from "../reel/math";
import { BLUR_LEVELS } from "../reel/MotionBlur";
import { getCardPose, getDeckSize, type CardPose } from "../reel/pose";
import { buildTimeline, getDeckState, type DeckState, type Timeline } from "../reel/timeline";
import { Painter } from "./gl";
import * as art from "./textures";

const SHUTTER_SECONDS = 1 / 60;
const IDENTITY = new DOMMatrix().toFloat32Array();
const INK: [number, number, number] = [244 / 255, 247 / 255, 250 / 255];
const EDGE: [number, number, number] = [244 / 255, 242 / 255, 236 / 255];
const RULER_HEIGHT = 440;
const SUB_TICKS = 3;

type CardTextures = { face: WebGLTexture; label: WebGLTexture };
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
  readonly painter = new Painter();
  readonly frameCount: number;
  private timeline: Timeline;
  private background!: WebGLTexture;
  private tint!: WebGLTexture;
  private title!: WebGLTexture;
  private shadow!: WebGLTexture;
  private cards: CardTextures[] = [];
  private markers: WebGLTexture[] = [];

  constructor(private config: OutfitRecapConfig) {
    this.timeline = buildTimeline(config);
    this.frameCount = Math.ceil(this.timeline.duration * REEL_FPS);
  }

  async load() {
    const { painter, config } = this;
    this.background = painter.texture(art.drawBackground(await art.loadImage(config.backgroundSrc)));
    this.tint = painter.texture(art.drawBackgroundTint());
    this.title = painter.texture(art.drawTitle(config.title));
    this.shadow = painter.texture(art.drawCardShadow(config.layout));
    for (let i = 0; i < config.slots.length; i++) {
      const slot = config.slots[i];
      this.cards.push({
        face: painter.texture(art.drawCard(await art.loadImage(slot.src), config.layout), true),
        label: painter.texture(art.drawLabel(slot.label, config.layout), true),
      });
      this.markers.push(painter.texture(art.drawMarker(i + 1)));
    }
  }

  drawFrame(frame: number) {
    const { painter, config, timeline } = this;
    const seconds = frame / REEL_FPS;
    const earlier = Math.max(0, seconds - SHUTTER_SECONDS);
    const state = getDeckState(seconds, timeline);
    const previousState = getDeckState(earlier, timeline);

    const zoom = 1.04 + (frame / this.frameCount) * 0.06;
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
    const face = isBack ? base.translate(0, 0, -4).rotateSelf(0, 180, 0) : base.translate(0, 0, 4);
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
    this.painter.draw({ ...common, texture: textures.face, x: -w / 2, y: -h / 2, width: w, height: h });
    if (!isBack) {
      this.painter.draw({ ...common, texture: textures.label, x: -w / 2, y: h / 2 - art.LABEL_HEIGHT, width: w, height: art.LABEL_HEIGHT });
    }
    if (Math.abs(pose.yaw) > 20) {
      // Spread the thin edge out and fade it while the card is blurred.
      const edgeWidth = 8 + (blur * 2) / pose.scale;
      this.painter.draw({
        texture: this.painter.white,
        transform: base.rotate(0, 90, 0).translateSelf(0, 0, w / 2).toFloat32Array(),
        x: -edgeWidth / 2,
        y: -h / 2 + 10,
        width: edgeWidth,
        height: h - 20,
        color: EDGE,
        opacity: (pose.opacity * 8) / edgeWidth,
      });
    }
  }

  dispose() {
    this.painter.dispose();
  }
}
