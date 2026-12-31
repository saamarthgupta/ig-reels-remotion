export const CARD_RADIUS = 14;
export const CARD_THICKNESS = 8;

export type RimPiece = {
  x: number;
  y: number;
  /** Outward direction in the card plane. 0 faces right, positive turns downward. */
  angleDeg: number;
  length: number;
};

const CORNER_SEGMENTS = 6;
const CORNER_OVERLAP = 2.2;
const CORNER_OUTSET = 0.6;

function cornerPieces(centerX: number, centerY: number, startDeg: number, endDeg: number): RimPiece[] {
  const pieces: RimPiece[] = [];
  const sweep = endDeg - startDeg;
  const arc = (Math.abs(sweep) * Math.PI) / 180 * CARD_RADIUS;
  const length = arc / CORNER_SEGMENTS + CORNER_OVERLAP;
  for (let index = 0; index < CORNER_SEGMENTS; index++) {
    const angleDeg = startDeg + (sweep * (index + 0.5)) / CORNER_SEGMENTS;
    const radians = (angleDeg * Math.PI) / 180;
    pieces.push({
      x: centerX + (CARD_RADIUS + CORNER_OUTSET) * Math.cos(radians),
      y: centerY + (CARD_RADIUS + CORNER_OUTSET) * Math.sin(radians),
      angleDeg,
      length,
    });
  }
  return pieces;
}

/** Side walls and rounded corners that give the card a finished edge. */
export function getRimPieces(width: number, height: number): RimPiece[] {
  const halfWidth = width / 2;
  const halfHeight = height / 2;
  const radius = CARD_RADIUS;
  return [
    { x: halfWidth, y: 0, angleDeg: 0, length: height - radius * 2 },
    { x: -halfWidth, y: 0, angleDeg: 180, length: height - radius * 2 },
    { x: 0, y: -halfHeight, angleDeg: -90, length: width - radius * 2 },
    { x: 0, y: halfHeight, angleDeg: 90, length: width - radius * 2 },
    ...cornerPieces(halfWidth - radius, -halfHeight + radius, 0, -90),
    ...cornerPieces(-halfWidth + radius, -halfHeight + radius, -90, -180),
    ...cornerPieces(-halfWidth + radius, halfHeight - radius, 180, 90),
    ...cornerPieces(halfWidth - radius, halfHeight - radius, 90, 0),
  ];
}

export function rimMatrix(base: DOMMatrix, piece: RimPiece): Float32Array {
  return base
    .translate(piece.x, piece.y, 0)
    .rotateSelf(0, 0, piece.angleDeg)
    .rotateSelf(0, 90, 0)
    .toFloat32Array();
}

/** True when this wall turns toward the camera and should sit on top of the face. */
export function rimFacesCamera(pose: { yaw: number; pitch: number; roll: number }, piece: RimPiece): boolean {
  const rotation = new DOMMatrix()
    .rotateSelf(0, 0, pose.roll)
    .rotateSelf(pose.pitch, 0, 0)
    .rotateSelf(0, pose.yaw, 0);
  const radians = (piece.angleDeg * Math.PI) / 180;
  const normal = rotation.transformPoint(new DOMPoint(Math.cos(radians), Math.sin(radians), 0));
  return normal.z > 0.05;
}
