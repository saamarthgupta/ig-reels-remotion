import { AbsoluteFill, useCurrentFrame, useVideoConfig } from "remotion";
import { Background } from "./Background";
import type { OutfitRecapConfig } from "./config";
import { TITLE_FONT } from "./fonts";
import { smoothstep } from "./math";
import { getBlurFilter, MotionBlurFilters } from "./MotionBlur";
import { getCardPose, getDeckSize, type CardPose } from "./pose";
import { Polaroid } from "./Polaroid";
import { PreviewPolaroid } from "./PreviewPolaroid";
import { buildTimeline, getDeckState } from "./timeline";
import { TimelineRuler } from "./TimelineRuler";

const SHUTTER_SECONDS = 1 / 60;

export type ReelProps = { config: OutfitRecapConfig; lightweight?: boolean };

/** Cards further out than this are mostly off screen. */
const LIGHTWEIGHT_LIMIT = 620;

type VisibleCard = { index: number; pose: CardPose; blur: number };

function getBlurStrength(current: CardPose, previous: CardPose): number {
  const travel =
    Math.hypot(current.x - previous.x, current.y - previous.y) +
    Math.abs(current.yaw - previous.yaw) * 4;
  return travel * 0.18;
}

function backToFront(a: VisibleCard, b: VisibleCard): number {
  return a.pose.zIndex - b.pose.zIndex;
}

export function OutfitRecapReel({ config, lightweight }: ReelProps) {
  const frame = useCurrentFrame();
  const { fps, durationInFrames } = useVideoConfig();
  const seconds = frame / fps;
  const earlier = Math.max(0, seconds - SHUTTER_SECONDS);
  const total = config.slots.length;
  const timeline = buildTimeline(config);
  const state = getDeckState(seconds, timeline);
  const previousState = getDeckState(earlier, timeline);
  const reveal = smoothstep(0, 0.5, seconds);

  // The browser renderer is most reliable when cards are painted in DOM order.
  const cards: VisibleCard[] = [];
  for (let index = 0; index < getDeckSize(total); index++) {
    const pose = getCardPose(index, state, config.layout, total, seconds);
    if (pose.opacity <= 0.01) continue;
    if (lightweight) {
      if (Math.abs(pose.x) < LIGHTWEIGHT_LIMIT) cards.push({ index, pose, blur: 0 });
      continue;
    }
    const previous = getCardPose(index, previousState, config.layout, total, earlier);
    cards.push({ index, pose, blur: getBlurStrength(pose, previous) });
  }
  // Live playback keeps a stable DOM order and stacks with z-index.
  if (!lightweight) cards.sort(backToFront);

  return (
    <AbsoluteFill style={{ overflow: "hidden" }}>
      {!lightweight && <MotionBlurFilters />}
      <Background src={config.backgroundSrc} progress={frame / durationInFrames} />
      <div
        style={{
          position: "absolute",
          left: 0,
          top: config.layout.titleY,
          width: "100%",
          textAlign: "center",
          transform: `translateY(-50%) translateY(${(1 - reveal) * 20}px)`,
          opacity: reveal,
          fontFamily: TITLE_FONT,
          fontSize: Math.min(100, 2300 / Math.max(1, config.title.length)),
          lineHeight: 1.2,
          letterSpacing: 2,
          color: "#121820",
          WebkitTextStroke: "1.5px #121820",
          whiteSpace: "nowrap",
        }}
      >
        {config.title}
      </div>
      <TimelineRuler
        position={state.position}
        activeIndex={state.activeIndex}
        visited={state.visited}
        total={total}
        top={config.layout.titleY + 90}
        lightweight={lightweight}
      />
      <AbsoluteFill style={lightweight ? { isolation: "isolate" } : undefined}>
        {lightweight &&
          cards.map((card) => (
            <PreviewPolaroid key={card.index} slot={config.slots[card.index % total]} pose={card.pose} layout={config.layout} />
          ))}
        {!lightweight &&
          cards.map((card) => (
            <Polaroid
              key={card.index}
              slot={config.slots[card.index % total]}
              pose={card.pose}
              layout={config.layout}
              blurFilter={getBlurFilter(card.blur)}
            />
          ))}
      </AbsoluteFill>
    </AbsoluteFill>
  );
}
