import { Player } from "@remotion/player";
import { useEffect, useMemo, useState } from "react";
import {
  DEFAULT_LAYOUT,
  ORDERED_TIMING,
  REEL_FPS,
  REEL_HEIGHT,
  REEL_WIDTH,
  SHUFFLED_TIMING,
  type OutfitRecapConfig,
} from "../reel/config";
import { assetUrl } from "../reel/fonts";
import { OutfitRecapReel } from "../reel/OutfitRecapReel";
import { About } from "./About";
import { ExportPanel } from "./ExportPanel";
import { getDurationInFrames } from "./exportReel";
import { PhotoPicker } from "./PhotoPicker";
import { decodeImage, getLabel, getSamplePhotos, loadPhoto, MAX_PHOTOS, MIN_PHOTOS, releasePhoto, sortPhotos, type Photo } from "./photos";

const SAMPLES = getSamplePhotos();
const BACKGROUND = assetUrl("backgrounds/aerial.jpg");
const LIGHTWEIGHT_PREVIEW = window.matchMedia("(pointer: coarse), (max-width: 760px)").matches;

function buildConfig(photos: Photo[], title: string, shuffled: boolean, seed: number): OutfitRecapConfig {
  return {
    title,
    backgroundSrc: BACKGROUND,
    timing: shuffled ? SHUFFLED_TIMING : ORDERED_TIMING,
    shuffle: { enabled: shuffled, seed, minScrollCards: 4 },
    layout: DEFAULT_LAYOUT,
    slots: photos.map((photo, i) => {
      const { original } = photo;
      return {
        src: photo.src,
        previewSrc: photo.previewSrc,
        label: getLabel(photos, i),
        loadOriginal: original ? () => decodeImage(original) : undefined,
      };
    }),
  };
}

function getBlocker(count: number, loading: boolean): string | null {
  if (loading) return "Your photos are still loading.";
  if (count >= MIN_PHOTOS) return null;
  const missing = MIN_PHOTOS - count;
  return `Add ${missing} more photo${missing === 1 ? "" : "s"} to create your video.`;
}

function isAboutRoute(): boolean {
  return window.location.hash === "#/about";
}

export function App() {
  const [showAbout, setShowAbout] = useState(isAboutRoute);
  const [photos, setPhotos] = useState<Photo[]>([]);
  const [title, setTitle] = useState("2026 outfit recap:");
  const [shuffled, setShuffled] = useState(true);
  const [seed, setSeed] = useState(10);
  const [loading, setLoading] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [message, setMessage] = useState("");
  const [hasResult, setHasResult] = useState(false);

  const showingSamples = photos.length < MIN_PHOTOS;
  const config = useMemo(
    () => buildConfig(showingSamples ? SAMPLES : photos, title, shuffled, seed),
    [photos, showingSamples, title, shuffled, seed],
  );
  const inputProps = useMemo(() => ({ config, lightweight: LIGHTWEIGHT_PREVIEW }), [config]);

  useEffect(() => {
    const onHashChange = () => {
      setShowAbout(isAboutRoute());
      window.scrollTo(0, 0);
    };
    window.addEventListener("hashchange", onHashChange);
    return () => window.removeEventListener("hashchange", onHashChange);
  }, []);

  // Free the preview's memory on phones while a video is being made or watched.
  const hidePreview = showAbout || (LIGHTWEIGHT_PREVIEW && (exporting || hasResult));

  function updatePhotos(next: Photo[]) {
    for (const photo of photos) {
      if (!next.some((other) => other.id === photo.id)) releasePhoto(photo);
    }
    setPhotos(next);
    setMessage("");
  }

  async function addFiles(files: File[]) {
    if (files.length === 0) return;
    setLoading(true);
    setMessage("");
    const room = MAX_PHOTOS - photos.length;
    const added: Photo[] = [];
    const unreadable: string[] = [];
    for (const file of files.slice(0, room)) {
      try {
        added.push(await loadPhoto(file));
      } catch {
        unreadable.push(file.name);
      }
    }
    setPhotos((existing) => [...existing, ...sortPhotos(added)]);
    const notes: string[] = [];
    if (files.length > room) notes.push(`A reel holds up to ${MAX_PHOTOS} photos, so some were left out.`);
    if (unreadable.length) notes.push(`Couldn't open ${unreadable.join(", ")}. Try a JPG or PNG.`);
    setMessage(notes.join(" "));
    setLoading(false);
  }

  return (
    <main className={showAbout ? "narrow" : undefined}>
      <nav>
        <a href="#/" aria-current={showAbout ? undefined : "page"}>
          Create
        </a>
        <a href="#/about" aria-current={showAbout ? "page" : undefined}>
          About &amp; privacy
        </a>
      </nav>
      {showAbout && <About />}
      {/* Kept mounted so photos and a running export survive a visit to the About page. */}
      <div hidden={showAbout}>
        <header>
          <h1>Outfit recap maker</h1>
          <p>
            Turn your photos into a year-in-review reel. Your photos stay on your device.{" "}
            <a href="#/about">How it works</a>
          </p>
        </header>
        <div className="layout">
          {!hidePreview && (
            <aside>
              <div className="stage">
                <Player
                  component={OutfitRecapReel}
                  inputProps={inputProps}
                  durationInFrames={getDurationInFrames(config)}
                  fps={REEL_FPS}
                  compositionWidth={REEL_WIDTH}
                  compositionHeight={REEL_HEIGHT}
                  initialFrame={Math.round(1.7 * REEL_FPS)}
                  controls
                  loop
                  numberOfSharedAudioTags={0}
                  showVolumeControls={false}
                  acknowledgeRemotionLicense
                  style={{ width: "100%", height: "100%" }}
                />
              </div>
              {showingSamples && <p className="hint">Sample preview. Add {MIN_PHOTOS} or more photos to see yours.</p>}
            </aside>
          )}
          <div className="controls">
            <fieldset disabled={exporting}>
              <PhotoPicker photos={photos} loading={loading} onAdd={addFiles} onChange={updatePhotos} />
              {message && (
                <p className="notice" role="alert">
                  {message}
                </p>
              )}
              <section>
                <h2>2. Make it yours</h2>
                <label className="field">
                  Title
                  <input type="text" maxLength={40} value={title} onChange={(event) => setTitle(event.target.value)} />
                </label>
                <div className="row">
                  <select
                    aria-label="Order cards open in"
                    value={shuffled ? "shuffle" : "ordered"}
                    onChange={(event) => setShuffled(event.target.value === "shuffle")}
                  >
                    <option value="shuffle">Open in random order</option>
                    <option value="ordered">Open in order</option>
                  </select>
                  {shuffled && <button onClick={() => setSeed(Math.floor(Math.random() * 100000))}>Shuffle again</button>}
                </div>
              </section>
            </fieldset>
            <ExportPanel
              config={config}
              blocker={getBlocker(photos.length, loading)}
              onBusyChange={setExporting}
              onResultChange={setHasResult}
            />
            <section className="credits">
              <h2>Credits</h2>
              <p>
                Created by{" "}
                <a href="https://www.instagram.com/art.by.aditi/" target="_blank" rel="noopener noreferrer">
                  @art.by.aditi
                </a>
              </p>
            </section>
          </div>
        </div>
      </div>
      <footer>
        <p className="love">
          Made with <span role="img" aria-label="love">❤️</span> by{" "}
          <a href="https://www.instagram.com/art.by.aditi/" target="_blank" rel="noopener noreferrer">
            @art.by.aditi
          </a>
        </p>
        Built with <a href="https://www.remotion.dev">Remotion</a> · <a href="./licenses/credits.txt">Licenses</a>
      </footer>
    </main>
  );
}
