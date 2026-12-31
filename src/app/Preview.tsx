import { lazy, Suspense, useEffect, useRef, useState } from "react";
import type { OutfitRecapConfig } from "../reel/config";
import type { VideoFormat } from "../render/scene";
import { PreviewPlayer } from "./previewPlayer";

const FallbackPreview = lazy(() => import("./FallbackPreview"));

// The preview always uses these sizes, whatever quality is chosen for export.
const PHONE_FORMAT: VideoFormat = { width: 360, height: 640, fps: 24 };
const DESKTOP_FORMAT: VideoFormat = { width: 540, height: 960, fps: 30 };

type Props = { config: OutfitRecapConfig; lightweight: boolean };

function hasWebGl(): boolean {
  const gl = document.createElement("canvas").getContext("webgl2");
  gl?.getExtension("WEBGL_lose_context")?.loseContext();
  return Boolean(gl);
}

const WEBGL_AVAILABLE = hasWebGl();

function formatTime(seconds: number): string {
  const whole = Math.floor(seconds);
  return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, "0")}`;
}

function CanvasPreview({ config, lightweight }: Props) {
  const host = useRef<HTMLDivElement>(null);
  const player = useRef<PreviewPlayer | null>(null);
  const [playing, setPlaying] = useState(false);
  const [time, setTime] = useState({ seconds: 0, duration: 0 });
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let created: PreviewPlayer;
    try {
      created = new PreviewPlayer(
        config,
        lightweight ? PHONE_FORMAT : DESKTOP_FORMAT,
        (seconds, duration) => setTime({ seconds, duration }),
        (error) => {
          console.error(error);
          setPlaying(false);
          setFailed(true);
        },
      );
    } catch (error) {
      console.error(error);
      setFailed(true);
      return;
    }
    created.canvas.setAttribute("aria-label", "Preview of your reel");
    created.canvas.setAttribute("role", "img");
    host.current!.appendChild(created.canvas);
    player.current = created;
    return () => {
      created.dispose();
      player.current = null;
    };
    // Later config changes go through show() below.
  }, [lightweight, attempt]);

  useEffect(() => {
    player.current?.show(config);
  }, [config, lightweight, attempt]);

  function toggle() {
    if (failed || !player.current) return;
    if (playing) player.current.pause();
    else player.current.play();
    setPlaying(!playing);
  }

  function retry() {
    setFailed(false);
    setAttempt(attempt + 1);
  }

  return (
    <>
      <div ref={host} className="preview-canvas" onClick={toggle} />
      {failed ? (
        <div className="preview-error">
          <p>The preview stopped.</p>
          <button onClick={retry}>Reload preview</button>
        </div>
      ) : (
        <div className="preview-controls">
          <button onClick={toggle} aria-label={playing ? "Pause preview" : "Play preview"}>
            <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" fill="currentColor">
              <path d={playing ? "M6 4h4v16H6zM14 4h4v16h-4z" : "M7 4l13 8-13 8z"} />
            </svg>
          </button>
          <input
            type="range"
            aria-label="Preview position"
            min={0}
            max={time.duration || 1}
            step={0.01}
            value={time.seconds}
            onChange={(event) => player.current?.seek(Number(event.target.value))}
          />
          <span>
            {formatTime(time.seconds)} / {formatTime(time.duration)}
          </span>
        </div>
      )}
    </>
  );
}

export function Preview(props: Props) {
  if (WEBGL_AVAILABLE) return <CanvasPreview {...props} />;
  return (
    <Suspense fallback={null}>
      <FallbackPreview {...props} />
    </Suspense>
  );
}
