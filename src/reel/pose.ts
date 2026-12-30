import type { Layout } from "./config";
import { clamp, easeOutBack, mix, smoothstep, wrapIndex, wrapOffset } from "./math";
import type { DeckState } from "./timeline";

const DECK_SCALE = 0.84;
const LIFT_RANGE = 0.62;
const MIN_DECK_CARDS = 20;
const VISIBLE_RANGE = 8;
const HERO_TILTS = [2.4, -2.2, 1.4, -1.6, 2.8, -2.6];

export type CardPose = {
  x: number;
  y: number;
  scale: number;
  yaw: number;
  pitch: number;
  roll: number;
  lift: number;
  shade: number;
  opacity: number;
  zIndex: number;
};

/** Repeats short decks so the fan always fills the frame. */
export function getDeckSize(total: number): number {
  return total * Math.ceil(MIN_DECK_CARDS / total);
}

function getDeckPose(offset: number, gap: number, layout: Layout): CardPose {
  const distance = Math.abs(offset);
  const side = Math.sign(offset);
  const spread = offset + side * gap * 0.7 * smoothstep(0, 1, distance);
  const spreadDistance = Math.abs(spread);
  const isRight = offset >= 0;
  const yaw = isRight
    ? layout.deckYawDeg + 14 + Math.min(distance, 6) * 1.5
    : layout.deckYawDeg - 22 - Math.min(distance, 6) * 1.5;

  return {
    x: spread * layout.deckSpacing,
    y: layout.deckY + spreadDistance * spreadDistance * 5 + spreadDistance * 8,
    scale: DECK_SCALE - distance * 0.008,
    yaw: mix(layout.deckYawDeg, yaw, smoothstep(0, 1, distance)),
    pitch: 4,
    roll: spread * layout.deckTiltDeg,
    lift: 0,
    shade: isRight ? 0.03 + distance * 0.03 : 0.38 + distance * 0.025,
    opacity: 1 - smoothstep(VISIBLE_RANGE - 1, VISIBLE_RANGE, distance),
    zIndex: Math.round(1000 - distance * 100),
  };
}

export function getCardPose(
  deckIndex: number,
  state: DeckState,
  layout: Layout,
  total: number,
  seconds: number,
): CardPose {
  const offset = wrapOffset(deckIndex - state.position, getDeckSize(total));
  const centredness = 1 - Math.abs(state.position - Math.round(state.position)) * 2;
  const deck = getDeckPose(offset, centredness * state.lift, layout);

  const closeness = clamp(1 - Math.abs(offset) / LIFT_RANGE);
  if (closeness <= 0) {
    return deck;
  }

  const isArriving = offset * state.direction > 0;
  const eased = isArriving ? easeOutBack(closeness) : smoothstep(0, 1, closeness);
  const lift = eased * state.lift;
  const facing = smoothstep(0, 0.85, closeness) * mix(0.8, 1, state.lift);
  const tilt = HERO_TILTS[wrapIndex(deckIndex, HERO_TILTS.length)];
  const drift = isArriving ? 0 : state.holdProgress;
  const sway = Math.sin(seconds * 1.6) * 1.5;

  return {
    x: mix(deck.x, offset * 160, clamp(lift)),
    y: mix(deck.y, layout.heroY - drift * 10, lift),
    scale: mix(deck.scale, 1 + drift * 0.025, lift),
    yaw: mix(deck.yaw, tilt * 1.8 + sway + (drift - 0.5) * 5, facing),
    pitch: mix(deck.pitch, 2, facing),
    roll: mix(deck.roll, tilt, clamp(lift)),
    lift: clamp(lift),
    shade: mix(deck.shade, 0, facing),
    opacity: 1,
    zIndex: 2000 + Math.round(closeness * 1000),
  };
}
