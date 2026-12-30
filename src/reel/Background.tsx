import { AbsoluteFill, Img } from "remotion";

const GRADIENT =
  "linear-gradient(180deg, rgba(70,120,175,0.45) 0%, rgba(215,228,236,0.5) 14%, rgba(190,210,225,0.3) 22%, rgba(30,65,105,0.3) 32%, rgba(12,35,62,0.5) 50%, rgba(5,18,34,0.75) 75%, rgba(2,10,20,0.95) 100%)";

export function Background({ src, progress }: { src: string; progress: number }) {
  return (
    <AbsoluteFill style={{ backgroundColor: "#0a1a2c" }}>
      <Img
        src={src}
        style={{
          position: "absolute",
          left: 0,
          top: 0,
          width: "100%",
          height: "100%",
          objectFit: "cover",
          transform: `scale(${1.04 + progress * 0.06})`,
        }}
      />
      <AbsoluteFill style={{ backgroundImage: GRADIENT }} />
    </AbsoluteFill>
  );
}
