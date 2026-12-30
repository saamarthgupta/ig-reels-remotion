export const REEL_WIDTH = 1080;
export const REEL_HEIGHT = 1920;
export const REEL_FPS = 30;

export type OutfitSlot = {
  label: string;
  /** Absolute or blob URL of the photo. */
  src: string;
  /** Smaller copy used for live playback on phones. */
  previewSrc?: string;
  /** Opens the full-size original, used only when exporting above 1080p. */
  loadOriginal?: () => Promise<HTMLImageElement>;
};

export type Timing = {
  introSeconds: number;
  secondsPerCard: number;
  transitionSeconds: number;
  outroSeconds: number;
};

export type Shuffle = {
  enabled: boolean;
  /** Change this number to get a different order. */
  seed: number;
  minScrollCards: number;
};

export type Layout = {
  cardWidth: number;
  cardHeight: number;
  titleY: number;
  heroY: number;
  deckY: number;
  deckSpacing: number;
  deckYawDeg: number;
  deckTiltDeg: number;
};

export type OutfitRecapConfig = {
  title: string;
  backgroundSrc: string;
  timing: Timing;
  shuffle: Shuffle;
  layout: Layout;
  slots: OutfitSlot[];
};

export const SHUFFLED_TIMING: Timing = {
  introSeconds: 1.3,
  secondsPerCard: 1.35,
  transitionSeconds: 0.65,
  outroSeconds: 0.6,
};

export const ORDERED_TIMING: Timing = {
  introSeconds: 1.3,
  secondsPerCard: 0.95,
  transitionSeconds: 0.36,
  outroSeconds: 0.6,
};

export const DEFAULT_LAYOUT: Layout = {
  cardWidth: 580,
  cardHeight: 960,
  titleY: 300,
  heroY: 850,
  deckY: 1380,
  deckSpacing: 92,
  deckYawDeg: -82,
  deckTiltDeg: 3.6,
};
