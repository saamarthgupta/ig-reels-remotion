import { useEffect, useRef, useState } from "react";
import { REEL_FPS, type OutfitRecapConfig } from "../reel/config";
import { exportReel, getDurationInFrames, getSupportedFormats, type ExportedVideo, type ExportProgress } from "./exportReel";
import { ExportOptions } from "./ExportOptions";
import { AUTO_CHOICE, describeFormat, getCandidates, type ExportChoice } from "./exportSettings";

type Props = {
  config: OutfitRecapConfig;
  blocker: string | null;
  onBusyChange: (busy: boolean) => void;
  onResultChange: (hasResult: boolean) => void;
};

type Result = ExportedVideo & { url: string; config: OutfitRecapConfig; choice: ExportChoice };

function describeRemaining(remainingMs: number): string {
  if (!remainingMs || !Number.isFinite(remainingMs)) return "Starting…";
  const seconds = Math.ceil(remainingMs / 1000);
  return seconds < 60 ? `About ${seconds}s left` : `About ${Math.ceil(seconds / 60)} min left`;
}

function canShare(file: File): boolean {
  return window.matchMedia("(pointer: coarse)").matches && Boolean(navigator.canShare?.({ files: [file] }));
}

function share(file: File) {
  navigator.share({ files: [file] }).catch(() => undefined);
}

export function ExportPanel({ config, blocker, onBusyChange, onResultChange }: Props) {
  const [formats, setFormats] = useState<Set<string> | null>(null);
  const [choice, setChoice] = useState<ExportChoice>(AUTO_CHOICE);
  const supported = formats && getCandidates(AUTO_CHOICE, formats).length > 0;
  const [progress, setProgress] = useState<ExportProgress | null>(null);
  const [result, setResult] = useState<Result | null>(null);
  const [failed, setFailed] = useState(false);
  const controller = useRef<AbortController | null>(null);

  useEffect(() => {
    getSupportedFormats().then(setFormats);
  }, []);

  useEffect(() => () => {
    if (result) URL.revokeObjectURL(result.url);
  }, [result]);

  const current = result?.config === config && result.choice === choice ? result : null;
  const hasResult = current !== null;

  useEffect(() => {
    onResultChange(hasResult);
  }, [hasResult, onResultChange]);

  async function start() {
    const abort = new AbortController();
    controller.current = abort;
    setFailed(false);
    setResult(null);
    setProgress({ fraction: 0, remainingMs: 0 });
    onBusyChange(true);
    try {
      if (!formats) return;
      const video = await exportReel(config, choice, formats, abort.signal, setProgress);
      setResult({ ...video, url: URL.createObjectURL(video.file), config, choice });
    } catch (error) {
      if (!abort.signal.aborted) {
        console.error(error);
        setFailed(true);
      }
    } finally {
      setProgress(null);
      onBusyChange(false);
    }
  }

  function changeChoice(next: ExportChoice) {
    setChoice(next);
    setFailed(false);
  }


  return (
    <section>
      <h2>3. Save your reel</h2>
      {supported === false && (
        <p className="notice">
          This browser can't create videos. Open this page in an up-to-date Chrome, Edge or Safari. If you came from
          Instagram, use the menu to open it in your browser.
        </p>
      )}
      {supported && progress && (
        <div className="progress">
          <progress max={1} value={progress.fraction} aria-label="Export progress" />
          <p role="status">
            {Math.round(progress.fraction * 100)}% · {describeRemaining(progress.remainingMs)}. Keep this page open.
            {progress.format && <span className="format"> {describeFormat(progress.format)}</span>}
          </p>
          <button onClick={() => controller.current?.abort()}>Cancel</button>
        </div>
      )}
      {supported && !progress && current && (
        <div className="result">
          <video src={`${current.url}#t=0.1`} controls playsInline preload="metadata" />
          <div className="row">
            {canShare(current.file) && (
              <button className="primary" onClick={() => share(current.file)}>
                Save or share
              </button>
            )}
            <a className={canShare(current.file) ? "button" : "button primary"} href={current.url} download={current.file.name}>
              Download video
            </a>
          </div>
          <p className="hint">
            {describeFormat(current.format)} · {Math.max(1, Math.round(current.file.size / 1e6))} MB. Add music in
            Instagram when you post it.
          </p>
        </div>
      )}
      {supported && !progress && !current && (
        <>
          <div className="row">
            <button className="primary" disabled={blocker !== null} onClick={start}>
              Create video
            </button>
          </div>
          <p className="hint">{blocker ?? "Keep this page open while your video is being made."}</p>
          {failed && (
            <p className="notice" role="alert">
              {choice.width !== "auto" || choice.fps !== "auto"
                ? "The video couldn't be created with these settings. Try a lower resolution or frame rate, or switch back to Automatic."
                : "The video couldn't be created. Close other tabs and try again, or use a different browser."}
            </p>
          )}
        </>
      )}
      {supported && !progress && formats && (
        <ExportOptions
          choice={choice}
          supported={formats}
          seconds={getDurationInFrames(config) / REEL_FPS}
          onChange={changeChoice}
        />
      )}
    </section>
  );
}
