import type { CSSProperties } from "react";
import { Img } from "remotion";
import { REEL_WIDTH, type Layout, type OutfitSlot } from "./config";
import { LABEL_FONT } from "./fonts";
import type { CardPose } from "./pose";
import { CARD_RADIUS, CARD_THICKNESS, getRimPieces, rimFacesCamera, type RimPiece } from "./rim";

const SIDE_PADDING = 40;
const TOP_PADDING = 78;
const BOTTOM_PADDING = 196;
export const PHOTO_WIDTH = 500;
export const PHOTO_HEIGHT = 686;

const fill: CSSProperties = { position: "absolute", left: 0, top: 0, width: "100%", height: "100%" };

const faceStyle: CSSProperties = {
  ...fill,
  borderRadius: CARD_RADIUS,
  backgroundImage: "linear-gradient(160deg, #f8f6f0 0%, #f1efe8 55%, #e2dfd6 100%)",
  backfaceVisibility: "hidden",
  overflow: "hidden",
};

function PhotoWindow({ src }: { src: string }) {
  return (
    <div
      style={{
        position: "absolute",
        left: SIDE_PADDING,
        top: TOP_PADDING,
        width: PHOTO_WIDTH,
        height: PHOTO_HEIGHT,
        overflow: "hidden",
        borderRadius: 10,
        backgroundColor: "#c9cdd1",
      }}
    >
      <Img src={src} style={{ ...fill, objectFit: "cover", objectPosition: "50% 30%" }} />
      <div
        style={{
          ...fill,
          borderRadius: 10,
          boxShadow: "inset 0 0 0 2px rgba(0,0,0,0.18), inset 0 6px 18px rgba(0,0,0,0.22)",
          backgroundImage:
            "linear-gradient(125deg, rgba(255,255,255,0.14) 0%, rgba(255,255,255,0) 38%)",
        }}
      />
    </div>
  );
}

function Shade({ amount }: { amount: number }) {
  if (amount < 0.01) return null;
  return <div style={{ ...fill, backgroundColor: `rgba(18, 22, 28, ${amount})` }} />;
}

function rimPieceStyle(piece: RimPiece, shade: number): CSSProperties {
  return {
    position: "absolute",
    left: "50%",
    top: "50%",
    width: CARD_THICKNESS,
    height: piece.length,
    marginLeft: -CARD_THICKNESS / 2,
    marginTop: -piece.length / 2,
    backgroundImage: "linear-gradient(90deg, #f7f5ef 0%, #efece4 42%, #d5d0c6 100%)",
    transform: `translate(${piece.x}px, ${piece.y}px) rotateZ(${piece.angleDeg}deg) rotateY(90deg)`,
    filter: shade > 0.01 ? `brightness(${1 - shade * 0.72})` : undefined,
  };
}

function CardRim({
  width,
  height,
  shade,
  pose,
  frontOnly,
}: {
  width: number;
  height: number;
  shade: number;
  pose: CardPose;
  frontOnly: boolean;
}) {
  return (
    <>
      {getRimPieces(width, height).map((piece) =>
        frontOnly && !rimFacesCamera(pose, piece) ? null : (
          <div key={`${piece.x}:${piece.y}:${piece.angleDeg}`} style={rimPieceStyle(piece, shade)} />
        ),
      )}
    </>
  );
}

type PolaroidProps = {
  slot: OutfitSlot;
  pose: CardPose;
  layout: Layout;
  blurFilter: string;
};

export function Polaroid({ slot, pose, layout, blurFilter }: PolaroidProps) {
  const { cardWidth, cardHeight } = layout;
  // Skipping the face turned away from the camera makes exporting faster.
  const showFront = pose.yaw > -95;
  const showBack = pose.yaw < -85;
  const transform = [
    `translate3d(${pose.x}px, ${pose.y}px, 0)`,
    `scale(${pose.scale})`,
    `rotateZ(${pose.roll}deg)`,
    "perspective(1800px)",
    `rotateX(${pose.pitch}deg)`,
    `rotateY(${pose.yaw}deg)`,
  ].join(" ");

  return (
    <div style={{ ...fill, opacity: pose.opacity, filter: blurFilter }}>
      <div
        style={{
          position: "absolute",
          left: (REEL_WIDTH - cardWidth) / 2,
          top: -cardHeight / 2,
          width: cardWidth,
          height: cardHeight,
          transform,
          transformStyle: "preserve-3d",
        }}
      >
        <CardRim width={cardWidth} height={cardHeight} shade={pose.shade} pose={pose} frontOnly={false} />
        {showFront && (
          <div
            style={{
              ...faceStyle,
              transform: `translateZ(${CARD_THICKNESS / 2}px)`,
              boxShadow: `0 ${10 + 25 * pose.lift}px ${40 + 50 * pose.lift}px rgba(5,15,30,${0.3 + 0.15 * pose.lift})`,
            }}
          >
            <PhotoWindow src={slot.src} />
            <div
              style={{
                position: "absolute",
                left: 0,
                width: cardWidth,
                bottom: 0,
                height: BOTTOM_PADDING,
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
            <Shade amount={pose.shade} />
          </div>
        )}
        {showBack && (
          <div
            style={{
              ...faceStyle,
              transform: `translateZ(${-CARD_THICKNESS / 2}px) rotateY(180deg)`,
              boxShadow: "0 10px 40px rgba(5,15,30,0.35)",
            }}
          >
            <PhotoWindow src={slot.src} />
            <Shade amount={Math.max(pose.shade, 0.4)} />
          </div>
        )}
        <CardRim width={cardWidth} height={cardHeight} shade={pose.shade} pose={pose} frontOnly={true} />
      </div>
    </div>
  );
}
