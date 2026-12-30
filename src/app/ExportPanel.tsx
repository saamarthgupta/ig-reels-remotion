import { useEffect, useRef, useState } from "react";
import type { OutfitRecapConfig } from "../reel/config";
import { canExport, exportReel, type ExportProgress } from "./exportReel";

type Props = {
  config: OutfitRecapConfig;
  blocker: string | null;
  onBusyChange: (busy: boolean) => void;
  onResultChange: (hasResult: boolean) => void;
};

type Result = { file: File; url: string; config: OutfitRecapConfig };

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
  const [supported, setSupported] = useState<boolean | null>(null);
  const [progress, setProgress] = useState<ExportProgress | null>(null);
  const [result, setResult] = useState<Result | null>(null);
  const [failed, setFailed] = useState(false);
  const controller = useRef<AbortController | null>(null);

  useEffect(() => {
    canExport().then(setSupported);
  }, []);

  useEffect(() => () => {
    if (result) URL.revokeObjectURL(result.url);
  }, [result]);

  const current = result?.config === config ? result : null;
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
      const file = await exportReel(config, abort.signal, setProgress);
      setResult({ file, url: URL.createObjectURL(file), config });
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
          <p className="hint">Add music in Instagram when you post it.</p>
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
              The video couldn't be created. Close other tabs and try again, or use a different browser.
            </p>
          )}
        </>
      )}
    </section>
  );
}
