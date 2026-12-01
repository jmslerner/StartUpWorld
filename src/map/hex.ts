/**
 * Hex math for the map career's grid: the Red Blob Games "odd-r" layout, pointy-top hexes with odd rows shifted
 * right by half a hex. A tile is `row * width + column`; a hex is an axial pair `{ q, r }` that may lie off the
 * grid. Only +, -, *, / and `Math.sqrt` and `Math.round` are used, so a replay is the same in every runtime.
 */

export type TileIndex = number; // row * width + column

export interface Axial {
  readonly q: number;
  readonly r: number;
}

/** The six neighbours of an axial hex, in the order Red Blob Games walks a ring. */
const DIRECTIONS: readonly Axial[] = [
  { q: 1, r: 0 },
  { q: 1, r: -1 },
  { q: 0, r: -1 },
  { q: -1, r: 0 },
  { q: -1, r: 1 },
  { q: 0, r: 1 },
];

const SQRT3 = Math.sqrt(3);

/** The axial hex of a tile. Odd rows are shifted right. */
export const toAxial = (tile: TileIndex, width: number): Axial => {
  const row = Math.floor(tile / width);
  const column = tile - row * width;
  return { q: column - (row - (row & 1)) / 2, r: row };
};

/** The tile of an axial hex, or -1 when the hex is off the grid. */
export const toTile = (hex: Axial, width: number, height: number): TileIndex => {
  const row = hex.r;
  const column = hex.q + (row - (row & 1)) / 2;
  if (row < 0 || row >= height || column < 0 || column >= width) return -1;
  return row * width + column;
};

/** Steps between two hexes. */
export const distance = (a: Axial, b: Axial): number => {
  const dq = a.q - b.q;
  const dr = a.r - b.r;
  return (Math.abs(dq) + Math.abs(dq + dr) + Math.abs(dr)) / 2;
};

export const tileDistance = (a: TileIndex, b: TileIndex, width: number): number => distance(toAxial(a, width), toAxial(b, width));

/** The hexes at exactly `radius` steps from `hex`, however far off the grid. At radius 0 it is `[hex]`. */
export const ring = (hex: Axial, radius: number): Axial[] => {
  if (radius <= 0) return [hex];
  const found: Axial[] = [];
  const first = DIRECTIONS[4] as Axial;
  let q = hex.q + first.q * radius;
  let r = hex.r + first.r * radius;
  for (const step of DIRECTIONS) {
    for (let i = 0; i < radius; i++) {
      found.push({ q, r });
      q += step.q;
      r += step.r;
    }
  }
  return found;
};

/** The hexes within `radius` steps of `hex`, `hex` included, however far off the grid. */
export const range = (hex: Axial, radius: number): Axial[] => {
  const found: Axial[] = [];
  for (let dq = -radius; dq <= radius; dq++) {
    for (let dr = Math.max(-radius, -dq - radius); dr <= Math.min(radius, -dq + radius); dr++) {
      found.push({ q: hex.q + dq, r: hex.r + dr });
    }
  }
  return found;
};

/** The tiles of the grid within `radius` steps of `tile`, `tile` included. */
export const tilesWithin = (tile: TileIndex, radius: number, width: number, height: number): TileIndex[] => {
  const found: TileIndex[] = [];
  for (const hex of range(toAxial(tile, width), radius)) {
    const other = toTile(hex, width, height);
    if (other >= 0) found.push(other);
  }
  return found;
};

/** The tiles of the grid next to `tile`: 6 inside it, fewer at an edge. */
export const neighbourTiles = (tile: TileIndex, width: number, height: number): TileIndex[] => {
  const found: TileIndex[] = [];
  for (const hex of ring(toAxial(tile, width), 1)) {
    const other = toTile(hex, width, height);
    if (other >= 0) found.push(other);
  }
  return found;
};

/** The centre of a hex, for pointy-top hexes of the given size (centre to corner). */
export const hexToPoint = (hex: Axial, size = 1): { x: number; y: number } => ({
  x: size * SQRT3 * (hex.q + hex.r / 2),
  y: size * 1.5 * hex.r,
});

/** The hex a point falls in, by cube rounding. */
export const pointToHex = (point: { x: number; y: number }, size = 1): Axial => {
  const q = ((SQRT3 / 3) * point.x - (1 / 3) * point.y) / size;
  const r = ((2 / 3) * point.y) / size;
  const s = -q - r;
  let rq = Math.round(q);
  let rr = Math.round(r);
  const rs = Math.round(s);
  const dq = Math.abs(rq - q);
  const dr = Math.abs(rr - r);
  const ds = Math.abs(rs - s);
  if (dq > dr && dq > ds) rq = -rr - rs;
  else if (dr > ds) rr = -rq - rs;
  // + 0 turns a negative zero into a plain one.
  return { q: rq + 0, r: rr + 0 };
};
