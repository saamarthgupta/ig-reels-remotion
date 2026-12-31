import { Player } from "@remotion/player";
import { useMemo } from "react";
import { REEL_FPS, REEL_HEIGHT, REEL_WIDTH, type OutfitRecapConfig } from "../reel/config";
import { OutfitRecapReel } from "../reel/OutfitRecapReel";
import { getDurationInFrames } from "./exportReel";

/** Only used by browsers without WebGL 2. */
export default function FallbackPreview({ config, lightweight }: { config: OutfitRecapConfig; lightweight: boolean }) {
  const inputProps = useMemo(() => ({ config, lightweight }), [config, lightweight]);
  return (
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
  );
}
