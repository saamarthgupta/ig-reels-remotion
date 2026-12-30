import { REEL_FPS, REEL_WIDTH, REEL_HEIGHT } from "../reel/config";
import type { VideoFormat } from "../render/scene";

export const RESOLUTIONS = [
  { width: 720, height: 1280, name: "720p" },
  { width: 1080, height: 1920, name: "1080p" },
  { width: 1440, height: 2560, name: "1440p" },
  { width: 2160, height: 3840, name: "4K" },
];
export const FRAME_RATES = [24, 30, 60];

/** Best first. Automatic mode never goes above 1080p at 30 fps. */
const AUTO_WIDTHS = [1080, 720];
const AUTO_FRAME_RATES = [30, 24];

/** "auto" lets the exporter choose for this device. */
export type ExportChoice = { width: number | "auto"; fps: number | "auto" };
export const AUTO_CHOICE: ExportChoice = { width: "auto", fps: "auto" };

export function makeFormat(width: number, fps: number): VideoFormat {
  const resolution = RESOLUTIONS.find((option) => option.width === width) ?? RESOLUTIONS[1];
  return { width: resolution.width, height: resolution.height, fps };
}

export function formatKey(format: VideoFormat): string {
  return `${format.width}@${format.fps}`;
}

export function allFormats(): VideoFormat[] {
  return RESOLUTIONS.flatMap((resolution) => FRAME_RATES.map((fps) => makeFormat(resolution.width, fps)));
}

export function describeFormat(format: VideoFormat): string {
  const resolution = RESOLUTIONS.find((option) => option.width === format.width);
  return `${resolution?.name ?? `${format.width}p`} · ${format.fps} fps`;
}

/** 8 Mbps at 1080p30, growing more slowly than the pixel count. */
export function getBitrate(format: VideoFormat): number {
  const pixels = (format.width * format.height) / (REEL_WIDTH * REEL_HEIGHT);
  return Math.round(8_000_000 * Math.pow(pixels, 0.75) * Math.sqrt(format.fps / REEL_FPS));
}

export function isAutomatic(choice: ExportChoice): boolean {
  return choice.width === "auto" || choice.fps === "auto";
}

/** Formats to try, best first. Resolution drops before frame rate does. */
export function getCandidates(choice: ExportChoice, supported: Set<string>): VideoFormat[] {
  const widths = choice.width === "auto" ? AUTO_WIDTHS : [choice.width];
  const rates = choice.fps === "auto" ? AUTO_FRAME_RATES : [choice.fps];
  const ladder: VideoFormat[] = [];
  for (const width of widths) ladder.push(makeFormat(width, rates[0]));
  for (const fps of rates.slice(1)) ladder.push(makeFormat(widths[widths.length - 1], fps));
  return ladder.filter((format) => supported.has(formatKey(format)));
}
