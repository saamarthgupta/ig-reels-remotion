export function clamp(value: number, min = 0, max = 1): number {
  return Math.min(max, Math.max(min, value));
}

export function mix(from: number, to: number, amount: number): number {
  return from + (to - from) * amount;
}

export function smoothstep(edgeStart: number, edgeEnd: number, value: number): number {
  const t = clamp((value - edgeStart) / (edgeEnd - edgeStart));
  return t * t * (3 - 2 * t);
}

export function easeInOutCubic(t: number): number {
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
}

/** Small overshoot so a lifted card settles with a little bounce. */
export function easeOutBack(t: number, overshoot = 1.2): number {
  const shifted = t - 1;
  return 1 + (overshoot + 1) * shifted ** 3 + overshoot * shifted ** 2;
}

/** Signed distance around a circular deck, in [-total / 2, total / 2). */
export function wrapOffset(distance: number, total: number): number {
  const half = total / 2;
  return ((((distance + half) % total) + total) % total) - half;
}

export function wrapIndex(index: number, total: number): number {
  return ((index % total) + total) % total;
}
