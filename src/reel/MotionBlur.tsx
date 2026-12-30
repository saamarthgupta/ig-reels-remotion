
export const BLUR_LEVELS = [0, 3, 5, 8, 11, 15];

export function getBlurFilter(strength: number): string {
  let level = 0;
  for (let i = 1; i < BLUR_LEVELS.length; i++) {
    if (strength >= BLUR_LEVELS[i] * 0.75) {
      level = i;
    }
  }
  return level === 0 ? "none" : `url(#motion-blur-${level})`;
}

export function MotionBlurFilters() {
  return (
    <svg width={0} height={0} style={{ position: "absolute" }}>
      <defs>
        {BLUR_LEVELS.map((amount, i) => (
          <filter key={i} id={`motion-blur-${i}`} x="-10%" y="-10%" width="120%" height="120%">
            <feGaussianBlur stdDeviation={`${amount * 0.7} ${amount}`} />
          </filter>
        ))}
      </defs>
    </svg>
  );
}
