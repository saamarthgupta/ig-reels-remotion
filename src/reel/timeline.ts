import type { OutfitRecapConfig, Shuffle, Timing } from "./config";
import { clamp, easeInOutCubic, mix, smoothstep, wrapIndex } from "./math";

const SCROLL_LIFT = 0.3;
const INTRO_LIFT = 0.4;
const MAX_INTRO_CARDS = 12;
const LIFT_DISTANCE = 1.2;

export type DeckState = {
  /** Continuous deck position; whole numbers centre a card. */
  position: number;
  /** How far the centred card rises out of the deck (0 to 1). */
  lift: number;
  /** Progress through the current card's hold (0 to 1). */
  holdProgress: number;
  /** 1 when scrolling forward through the deck, -1 when scrolling back. */
  direction: number;
  activeIndex: number;
  visited: number[];
};

type Stop = {
  from: number;
  to: number;
  scrollStart: number;
  holdStart: number;
  holdEnd: number;
  scrollLift: number;
};

export type Timeline = {
  stops: Stop[];
  total: number;
  duration: number;
};

function nextRandom(state: { seed: number }): number {
  state.seed = (state.seed + 0x6d2b79f5) | 0;
  let value = Math.imul(state.seed ^ (state.seed >>> 15), 1 | state.seed);
  value = (value + Math.imul(value ^ (value >>> 7), 61 | value)) ^ value;
  return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
}

function getOpenOrder(total: number, shuffle: Shuffle | undefined): number[] {
  const order = Array.from({ length: total }, (_, i) => i);
  if (!shuffle?.enabled) {
    return order;
  }
  const generator = { seed: shuffle.seed };
  const picked: number[] = [];
  while (order.length > 0) {
    const previous = picked[picked.length - 1];
    const distant = order.filter(
      (index) => previous === undefined || Math.abs(index - previous) >= shuffle.minScrollCards,
    );
    const choices = distant.length > 0 ? distant : order;
    const choice = choices[Math.floor(nextRandom(generator) * choices.length)];
    picked.push(choice);
    order.splice(order.indexOf(choice), 1);
  }
  return picked;
}

/** Picks a scroll path to the target month, long enough to feel like a fast scroll. */
function getTargetPosition(from: number, target: number, total: number, minCards: number): number {
  const direct = target - wrapIndex(from, total);
  if (Math.abs(direct) >= minCards) {
    return from + direct;
  }
  const wrapped = direct > 0 ? direct - total : direct + total;
  const candidates = [direct, wrapped, direct + total, direct - total].filter(
    (distance) => Math.abs(distance) >= minCards,
  );
  if (candidates.length === 0) {
    return from + direct + Math.ceil(minCards / total) * total;
  }
  candidates.sort((a, b) => Math.abs(a) - Math.abs(b));
  return from + candidates[0];
}

function getScrollSeconds(distance: number, timing: Timing, isShuffled: boolean): number {
  const base = Math.min(timing.transitionSeconds, timing.secondsPerCard);
  if (!isShuffled) {
    return base;
  }
  return base * clamp(0.75 + Math.abs(distance) * 0.05, 0.85, 1.35);
}

export function buildTimeline(config: OutfitRecapConfig): Timeline {
  const { timing, shuffle } = config;
  const total = config.slots.length;
  const isShuffled = Boolean(shuffle?.enabled);
  const order = getOpenOrder(total, shuffle);
  const holdSeconds = Math.max(0.05, timing.secondsPerCard - timing.transitionSeconds);
  const stops: Stop[] = [];

  let clock = 0;
  let from = order[0] - Math.min(total, MAX_INTRO_CARDS);
  for (let i = 0; i < total; i++) {
    const isFirst = i === 0;
    const to = isFirst
      ? order[0]
      : isShuffled && shuffle
        ? getTargetPosition(from, order[i], total, shuffle.minScrollCards)
        : from + 1;
    const scrollSeconds = isFirst
      ? timing.introSeconds
      : getScrollSeconds(to - from, timing, isShuffled);
    const holdStart = clock + scrollSeconds;
    const extra = i === total - 1 ? timing.transitionSeconds + timing.outroSeconds : 0;
    const holdEnd = holdStart + holdSeconds + extra;
    stops.push({
      from,
      to,
      scrollStart: clock,
      holdStart,
      holdEnd,
      scrollLift: isFirst ? INTRO_LIFT : isShuffled ? SCROLL_LIFT : 1,
    });
    clock = holdEnd;
    from = to;
  }
  return { stops, total, duration: clock };
}

function getScrollLift(stop: Stop, position: number, isFirst: boolean): number {
  const remaining = Math.abs(stop.to - position);
  const travelled = isFirst ? Infinity : Math.abs(position - stop.from);
  const nearest = Math.min(remaining, travelled);
  return mix(1, stop.scrollLift, smoothstep(0, LIFT_DISTANCE, nearest));
}

function findStopIndex(stops: Stop[], seconds: number): number {
  for (let i = 0; i < stops.length - 1; i++) {
    if (seconds < stops[i].holdEnd) {
      return i;
    }
  }
  return stops.length - 1;
}

export function getDeckState(seconds: number, timeline: Timeline): DeckState {
  const { stops, total } = timeline;
  const index = findStopIndex(stops, seconds);
  const stop = stops[index];
  const isFirst = index === 0;
  const visited = stops.slice(0, index).map((past) => wrapIndex(past.to, total));
  const direction = stop.to < stop.from ? -1 : 1;

  if (seconds >= stop.holdStart) {
    const activeIndex = wrapIndex(stop.to, total);
    return {
      position: stop.to,
      lift: 1,
      holdProgress: clamp((seconds - stop.holdStart) / (stop.holdEnd - stop.holdStart)),
      direction,
      activeIndex,
      visited: [...visited, activeIndex],
    };
  }

  const progress = clamp((seconds - stop.scrollStart) / (stop.holdStart - stop.scrollStart));
  const eased = isFirst ? 1 - Math.pow(1 - progress, 2) : easeInOutCubic(progress);
  const position = mix(stop.from, stop.to, eased);
  const isLeaving = !isFirst && Math.abs(position - stop.from) < 0.5;
  return {
    position,
    lift: getScrollLift(stop, position, isFirst),
    holdProgress: isLeaving ? 1 : 0,
    direction,
    activeIndex: wrapIndex(Math.round(position), total),
    visited,
  };
}
