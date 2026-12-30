import { BufferTarget, CanvasSource, canEncodeVideo, Mp4OutputFormat, Output, Quality } from "mediabunny";
import { REEL_FPS, REEL_HEIGHT, REEL_WIDTH, type OutfitRecapConfig } from "../reel/config";
import { fontsReady } from "../reel/fonts";
import { buildTimeline } from "../reel/timeline";
import { Scene } from "../render/scene";

const QUALITY = new Quality({ bitrate: 8_000_000 });

export type ExportProgress = { fraction: number; remainingMs: number };

export function getDurationInFrames(config: OutfitRecapConfig): number {
  return Math.ceil(buildTimeline(config).duration * REEL_FPS);
}

function hasWebGl(): boolean {
  const gl = document.createElement("canvas").getContext("webgl2");
  gl?.getExtension("WEBGL_lose_context")?.loseContext();
  return Boolean(gl);
}

export async function canExport(): Promise<boolean> {
  try {
    return hasWebGl() && (await canEncodeVideo("avc", { width: REEL_WIDTH, height: REEL_HEIGHT, quality: QUALITY }));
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

function nextTick(): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, 0));
}

async function encode(scene: Scene, signal: AbortSignal, onProgress: (progress: ExportProgress) => void): Promise<File> {
  await scene.load();
  const target = new BufferTarget();
  const output = new Output({ format: new Mp4OutputFormat({ fastStart: "in-memory" }), target });
  const source = new CanvasSource(scene.painter.canvas, { codec: "avc", quality: QUALITY, keyFrameInterval: 2 });
  output.addVideoTrack(source, { frameRate: REEL_FPS });
  await output.start();

  const started = performance.now();
  let reported = started;
  try {
    for (let frame = 0; frame < scene.frameCount; frame++) {
      if (signal.aborted) throw new DOMException("Export cancelled", "AbortError");
      scene.drawFrame(frame);
      await source.add(frame / REEL_FPS, 1 / REEL_FPS);
      const now = performance.now();
      if (now - reported > 150) {
        reported = now;
        const fraction = (frame + 1) / scene.frameCount;
        onProgress({ fraction, remainingMs: ((now - started) / fraction) * (1 - fraction) });
        await nextTick();
      }
    }
    await output.finalize();
  } catch (error) {
    await output.cancel().catch(() => undefined);
    throw error;
  }
  return new File([target.buffer!], "outfit-recap.mp4", { type: "video/mp4" });
}

export async function exportReel(
  config: OutfitRecapConfig,
  signal: AbortSignal,
  onProgress: (progress: ExportProgress) => void,
): Promise<File> {
  const wakeLock = await keepScreenAwake();
  let scene: Scene | null = null;
  try {
    await fontsReady;
    scene = new Scene(config);
    return await encode(scene, signal, onProgress);
  } finally {
    scene?.dispose();
    wakeLock?.release().catch(() => undefined);
  }
}
