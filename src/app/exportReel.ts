import { BufferTarget, CanvasSource, canEncodeVideo, Mp4OutputFormat, Output, Quality } from "mediabunny";
import { REEL_FPS, type OutfitRecapConfig } from "../reel/config";
import { fontsReady } from "../reel/fonts";
import { buildTimeline } from "../reel/timeline";
import { Scene, type VideoFormat } from "../render/scene";
import { allFormats, formatKey, getBitrate, getCandidates, type ExportChoice } from "./exportSettings";

/** Automatic mode lowers quality when an export is expected to take longer than this. */
const TARGET_MS = 60_000;
/** How long an export runs before its real speed is judged. */
const CHECK_AFTER_MS = 4_000;
const WARMUP_FRAMES = 5;

export type ExportProgress = { fraction: number; remainingMs: number; format?: VideoFormat };
export type ExportedVideo = { file: File; format: VideoFormat };

class TooSlowError extends Error {}

export function getDurationInFrames(config: OutfitRecapConfig): number {
  return Math.ceil(buildTimeline(config).duration * REEL_FPS);
}

function getMaxCanvasSide(): number {
  const gl = document.createElement("canvas").getContext("webgl2");
  if (!gl) return 0;
  const [maxWidth, maxHeight] = gl.getParameter(gl.MAX_VIEWPORT_DIMS) as Int32Array;
  gl.getExtension("WEBGL_lose_context")?.loseContext();
  return Math.min(maxWidth, maxHeight);
}

async function canEncode(format: VideoFormat): Promise<boolean> {
  try {
    return await canEncodeVideo("avc", {
      width: format.width,
      height: format.height,
      frameRate: format.fps,
      quality: new Quality({ bitrate: getBitrate(format) }),
    });
  } catch {
    return false;
  }
}

/** Keys of every resolution and frame rate this device can export. */
export async function getSupportedFormats(): Promise<Set<string>> {
  const maxSide = getMaxCanvasSide();
  const supported = new Set<string>();
  for (const format of allFormats()) {
    if (format.height <= maxSide && (await canEncode(format))) supported.add(formatKey(format));
  }
  return supported;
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

function checkCancelled(signal: AbortSignal) {
  if (signal.aborted) throw new DOMException("Export cancelled", "AbortError");
}

/** Skips formats that the graphics chip alone is too slow to draw. */
function pickStart(scene: Scene, candidates: VideoFormat[]): number {
  for (let i = 0; i < candidates.length - 1; i++) {
    scene.setFormat(candidates[i]);
    if (scene.measureFrameMs() * scene.frameCount <= TARGET_MS) return i;
  }
  return candidates.length - 1;
}

async function encode(
  scene: Scene,
  format: VideoFormat,
  canDowngrade: boolean,
  signal: AbortSignal,
  onProgress: (progress: ExportProgress) => void,
): Promise<File> {
  scene.setFormat(format);
  onProgress({ fraction: 0, remainingMs: 0, format });
  const target = new BufferTarget();
  const output = new Output({ format: new Mp4OutputFormat({ fastStart: "in-memory" }), target });
  const quality = new Quality({ bitrate: getBitrate(format) });
  const source = new CanvasSource(scene.painter.canvas, { codec: "avc", quality, keyFrameInterval: 2 });
  output.addVideoTrack(source, { frameRate: format.fps });
  await output.start();

  const started = performance.now();
  let reported = started;
  let warm = started;
  let checking = canDowngrade;
  try {
    for (let frame = 0; frame < scene.frameCount; frame++) {
      checkCancelled(signal);
      scene.drawFrame(frame);
      await source.add(frame / format.fps, 1 / format.fps);
      const now = performance.now();
      if (frame === WARMUP_FRAMES) warm = now;
      if (checking && frame > WARMUP_FRAMES + 5 && now - warm > CHECK_AFTER_MS) {
        checking = false;
        const expected = ((now - warm) / (frame - WARMUP_FRAMES)) * scene.frameCount;
        if (expected > TARGET_MS * 1.5) throw new TooSlowError();
      }
      if (now - reported > 150) {
        reported = now;
        const fraction = (frame + 1) / scene.frameCount;
        onProgress({ fraction, remainingMs: ((now - started) / fraction) * (1 - fraction), format });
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

async function openScene(config: OutfitRecapConfig, format: VideoFormat): Promise<Scene> {
  const scene = new Scene(config, format);
  try {
    await scene.load();
    return scene;
  } catch (error) {
    scene.dispose();
    throw error;
  }
}

export async function exportReel(
  config: OutfitRecapConfig,
  choice: ExportChoice,
  supported: Set<string>,
  signal: AbortSignal,
  onProgress: (progress: ExportProgress) => void,
): Promise<ExportedVideo> {
  const candidates = getCandidates(choice, supported);
  if (candidates.length === 0) throw new Error("This video format is not supported");
  const wakeLock = await keepScreenAwake();
  let scene: Scene | null = null;
  try {
    await fontsReady;
    let index = 0;
    while (true) {
      checkCancelled(signal);
      try {
        if (!scene) {
          scene = await openScene(config, candidates[index]);
          if (index === 0) index = pickStart(scene, candidates);
        }
        const format = candidates[index];
        const file = await encode(scene, format, index < candidates.length - 1, signal, onProgress);
        return { file, format };
      } catch (error) {
        if (signal.aborted || index >= candidates.length - 1) throw error;
        if (!(error instanceof TooSlowError)) {
          console.warn("Retrying the export at a lower quality", error);
          scene?.dispose();
          scene = null;
        }
        index++;
      }
    }
  } finally {
    scene?.dispose();
    wakeLock?.release().catch(() => undefined);
  }
}
