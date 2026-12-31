import type { OutfitRecapConfig } from "../reel/config";
import { fontsReady } from "../reel/fonts";
import { Scene, type VideoFormat } from "../render/scene";

const START_SECONDS = 1.7;

/** Plays a Scene on one fixed-size canvas, so memory use stays flat however long it runs. */
export class PreviewPlayer {
  private scene: Scene;
  private seconds = START_SECONDS;
  private playing = false;
  private request = 0;
  private lastTick = 0;
  private pending: OutfitRecapConfig | null = null;
  private loading = false;
  private disposed = false;

  constructor(
    config: OutfitRecapConfig,
    private format: VideoFormat,
    private onTime: (seconds: number, duration: number) => void,
    private onError: (error: unknown) => void,
  ) {
    this.scene = new Scene(config, format, true);
    this.scene.painter.canvas.addEventListener("webglcontextlost", this.handleLost);
  }

  get canvas(): HTMLCanvasElement {
    return this.scene.painter.canvas;
  }

  private handleLost = () => {
    if (!this.disposed) this.fail(new Error("The graphics context was lost"));
  };

  private fail(error: unknown) {
    this.pause();
    this.onError(error);
  }

  /** Applies the newest config; edits made while loading are folded into the next pass. */
  async show(config: OutfitRecapConfig) {
    this.pending = config;
    if (this.loading) return;
    this.loading = true;
    try {
      await fontsReady;
      while (this.pending && !this.disposed) {
        const next = this.pending;
        this.pending = null;
        try {
          await this.scene.update(next);
        } catch (error) {
          // A photo removed mid-load fails to open; the newer config no longer needs it.
          if (!this.pending) throw error;
        }
      }
      if (this.disposed) return;
      this.seek(this.seconds % this.scene.duration);
    } catch (error) {
      if (!this.disposed) this.fail(error);
    } finally {
      this.loading = false;
    }
  }

  seek(seconds: number) {
    if (!this.scene.ready) return;
    this.seconds = Math.min(Math.max(0, seconds), this.scene.duration);
    try {
      this.scene.drawAt(this.seconds);
    } catch (error) {
      this.fail(error);
      return;
    }
    this.onTime(this.seconds, this.scene.duration);
  }

  play() {
    if (this.playing) return;
    this.playing = true;
    this.lastTick = performance.now();
    this.request = requestAnimationFrame(this.tick);
  }

  pause() {
    this.playing = false;
    cancelAnimationFrame(this.request);
  }

  private tick = (now: number) => {
    if (!this.playing) return;
    this.request = requestAnimationFrame(this.tick);
    const elapsed = now - this.lastTick;
    // A little slack keeps a 60 Hz screen from skipping every other 30 fps frame.
    if (elapsed < 1000 / this.format.fps - 4) return;
    this.lastTick = now;
    if (!this.scene.ready) return;
    const step = Math.min(elapsed, 250) / 1000;
    this.seek((this.seconds + step) % this.scene.duration);
  };

  dispose() {
    this.disposed = true;
    this.pause();
    this.canvas.removeEventListener("webglcontextlost", this.handleLost);
    this.scene.dispose();
    this.canvas.remove();
  }
}
