// The tile market (docs/map-career-rules.md, B8): three pure functions that split whole users over hex tiles.
// Every split is the career's own `splitByWeights`: largest remainder, a tie to the lower index, weights that are
// not positive and finite count as 0, and nobody gets anything when no weight is positive. Nothing here writes into
// an array it was given.

import { splitByWeights } from "../engine/formulas";

/** `total` whole units handed out over the weights by largest remainder: one count per weight. */
export const spreadByWeights = (total: number, weights: ArrayLike<number>): Uint32Array =>
  Uint32Array.from(splitByWeights(total, Array.from(weights)));

/**
 * How many users to take off each tile so that `total` are taken in all, in proportion to the users on each tile and
 * never more than a tile holds. `total` is at most the users on all the tiles.
 */
export const takeFromTiles = (tileUsers: Uint32Array, total: number): Uint32Array => spreadByWeights(total, tileUsers);

/**
 * Splits each tile's pool between the companies in proportion to `pull × presence × boost`. A tile whose pool is 0
 * gives nobody anything; a tile that no company has a positive weight on adds its whole pool to `unserved`.
 * `won[c]` has one count per tile.
 */
export const splitTileMarket = (input: {
  /** Per tile: new + churned + carried users. */
  readonly pools: Uint32Array;
  /** By company id, per tile; all 0 for a company that is not launched or is out. */
  readonly presence: readonly Float64Array[];
  /** By company id. */
  readonly pull: readonly number[];
  /** By company id, per tile: 1.5 on campaign tiles, else 1. */
  readonly boost: readonly Float64Array[];
}): { readonly won: readonly Uint32Array[]; readonly unserved: number } => {
  const { pools, presence, pull, boost } = input;
  const companies = pull.length;
  const won = Array.from({ length: companies }, () => new Uint32Array(pools.length));
  const weights = new Array<number>(companies).fill(0);
  let unserved = 0;
  for (let tile = 0; tile < pools.length; tile += 1) {
    const pool = pools[tile];
    if (pool === 0) continue;
    let reached = false;
    for (let c = 0; c < companies; c += 1) {
      const weight = pull[c] * presence[c][tile] * boost[c][tile];
      weights[c] = weight;
      if (Number.isFinite(weight) && weight > 0) reached = true;
    }
    if (!reached) {
      unserved += pool;
      continue;
    }
    const shares = splitByWeights(pool, weights);
    for (let c = 0; c < companies; c += 1) won[c][tile] = shares[c];
  }
  return { won, unserved };
};
