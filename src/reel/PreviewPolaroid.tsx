import type { CSSProperties } from "react";
import { Img } from "remotion";
import { REEL_WIDTH, type Layout, type OutfitSlot } from "./config";
import { LABEL_FONT } from "./fonts";
import { PHOTO_HEIGHT, PHOTO_WIDTH } from "./Polaroid";
import type { CardPose } from "./pose";

const fill: CSSProperties = { position: "absolute", left: 0, top: 0, width: "100%", height: "100%" };

/**
 * A single flat face per card for live playback. The full card's full-screen
 * wrappers, filters and 3D layers use too much GPU memory on phones.
 */
export function PreviewPolaroid({ slot, pose, layout }: { slot: OutfitSlot; pose: CardPose; layout: Layout }) {
  const { cardWidth, cardHeight } = layout;
  const isBack = pose.yaw < -90;
  const transform = [
    `translate(${pose.x}px, ${pose.y}px)`,
    `scale(${pose.scale})`,
    `rotate(${pose.roll}deg)`,
    "perspective(1800px)",
    `rotateX(${pose.pitch}deg)`,
    `rotateY(${pose.yaw}deg)`,
    isBack ? "rotateY(180deg)" : "",
  ].join(" ");
  const shade = isBack ? Math.max(pose.shade, 0.4) : pose.shade;

  return (
    <div
      style={{
        position: "absolute",
        left: (REEL_WIDTH - cardWidth) / 2,
        top: -cardHeight / 2,
        width: cardWidth,
        height: cardHeight,
        zIndex: pose.zIndex,
        opacity: pose.opacity,
        transform,
        borderRadius: 14,
        backgroundColor: "#f1efe8",
        boxShadow: pose.lift > 0.3 ? "0 24px 40px rgba(5,15,30,0.35)" : "0 0 0 3px rgba(5,15,30,0.18)",
      }}
    >
      <Img
        src={slot.previewSrc ?? slot.src}
        style={{
          position: "absolute",
          left: 40,
          top: 78,
          width: PHOTO_WIDTH,
          height: PHOTO_HEIGHT,
          objectFit: "cover",
          objectPosition: "50% 30%",
          borderRadius: 10,
        }}
      />
      {!isBack && (
        <div
          style={{
            position: "absolute",
            left: 0,
            bottom: 0,
            width: cardWidth,
            height: 196,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            fontFamily: LABEL_FONT,
            fontSize: Math.min(64, 1050 / Math.max(1, slot.label.length)),
            whiteSpace: "nowrap",
            color: "#2a2a2a",
          }}
        >
          {slot.label}
        </div>
      )}
      {shade >= 0.01 && (
        <div style={{ ...fill, borderRadius: 14, backgroundColor: `rgba(18, 22, 28, ${shade})` }} />
      )}
    </div>
  );
}
