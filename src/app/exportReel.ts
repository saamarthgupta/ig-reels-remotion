import { canRenderMediaOnWeb, renderMediaOnWeb } from "@remotion/web-renderer";
import { REEL_FPS, REEL_HEIGHT, REEL_WIDTH, type OutfitRecapConfig } from "../reel/config";
import { fontsReady } from "../reel/fonts";
import { OutfitRecapReel } from "../reel/OutfitRecapReel";
import { buildTimeline } from "../reel/timeline";

// Set VITE_REMOTION_LICENSE_KEY at build time if you need a Remotion company license.
const LICENSE_KEY: string = import.meta.env.VITE_REMOTION_LICENSE_KEY || "free-license";

export type ExportProgress = { fraction: number; remainingMs: number };

export function getDurationInFrames(config: OutfitRecapConfig): number {
  return Math.ceil(buildTimeline(config).duration * REEL_FPS);
}

export async function canExport(): Promise<boolean> {
  try {
    const result = await canRenderMediaOnWeb({
      container: "mp4",
      videoCodec: "h264",
      width: REEL_WIDTH,
      height: REEL_HEIGHT,
      muted: true,
    });
    return result.canRender;
  } catch {
    return false;
  }
}

async function keepScreenAwake(): Promise<WakeLockSentinel | null> {
  try {
    return await navigator.wakeLock.request("screen");
  } catch {
    return null;
  }
}

export async function exportReel(
  config: OutfitRecapConfig,
  signal: AbortSignal,
  onProgress: (progress: ExportProgress) => void,
): Promise<File> {
  const wakeLock = await keepScreenAwake();
  try {
    await fontsReady;
    const { getBlob } = await renderMediaOnWeb({
      composition: {
        id: "outfit-recap",
        component: OutfitRecapReel,
        durationInFrames: getDurationInFrames(config),
        fps: REEL_FPS,
        width: REEL_WIDTH,
        height: REEL_HEIGHT,
        defaultProps: { config },
      },
      inputProps: { config },
      container: "mp4",
      videoCodec: "h264",
      videoBitrate: "high",
      muted: true,
      // Keeping the file in memory avoids relying on temporary browser storage during playback.
      outputTarget: "arraybuffer",
      signal,
      licenseKey: LICENSE_KEY,
      isProduction: import.meta.env.PROD,
      onProgress: ({ progress, renderEstimatedTime }) =>
        onProgress({ fraction: progress, remainingMs: renderEstimatedTime }),
    });
    return new File([await getBlob()], "outfit-recap.mp4", { type: "video/mp4" });
  } finally {
    wakeLock?.release().catch(() => undefined);
  }
}
