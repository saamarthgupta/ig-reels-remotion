
const RULER_HEIGHT = 440;
const SUB_TICKS = 3;
const INK = "#f4f7fa";

function Tick({ top, major, visited }: { top: number; major: boolean; visited: boolean }) {
  return (
    <div
      style={{
        position: "absolute",
        right: 8,
        top,
        width: visited ? 44 : major ? 30 : 18,
        height: visited ? 6 : 3,
        backgroundColor: INK,
        opacity: visited ? 1 : major ? 0.7 : 0.4,
      }}
    />
  );
}

export function TimelineRuler({ position, activeIndex, visited, total, top, lightweight }: {
  position: number;
  activeIndex: number;
  visited: number[];
  total: number;
  top: number;
  lightweight?: boolean;
}) {
  const spacing = RULER_HEIGHT / Math.max(1, total - 1);
  const tickCount = (total - 1) * SUB_TICKS + 1;
  const wrapped = ((position % total) + total) % total;
  const markerTop = Math.min(wrapped, total - 1) * spacing;

  return (
    <div style={{ position: "absolute", right: 0, top, width: 200, height: RULER_HEIGHT, filter: lightweight ? undefined : "drop-shadow(0 1px 3px rgba(0,20,40,0.5))" }}>
      {Array.from({ length: tickCount }, (_, i) => (
        <Tick
          key={i}
          top={(i * spacing) / SUB_TICKS}
          major={i % SUB_TICKS === 0}
          visited={i % SUB_TICKS === 0 && visited.includes(i / SUB_TICKS)}
        />
      ))}
      <div
        style={{
          position: "absolute",
          right: 0,
          top: markerTop + 1,
          transform: "translateY(-50%)",
          display: "flex",
          alignItems: "center",
          gap: 14,
          fontFamily: "'Helvetica Neue', Helvetica, Arial, sans-serif",
          fontSize: 34,
          color: INK,
        }}
      >
        {String(activeIndex + 1).padStart(2, "0")}
        <div style={{ width: 84, height: 12, backgroundColor: INK }} />
      </div>
    </div>
  );
}
