import { describe, expect, it } from "vitest";
import { splitByWeights } from "../engine/formulas";
import { resolveMarket } from "../engine/market";
import { nextFloat01, streamSeed } from "../engine/rng";
import { spreadByWeights, splitTileMarket, takeFromTiles, yearSplit } from "./market";

const sum = (values: ArrayLike<number>): number => {
  let total = 0;
  for (let i = 0; i < values.length; i += 1) total += values[i];
  return total;
};

/** A fixed chain of draws: each call returns the next number in [0, 1). */
const drawer = (seed: number): (() => number) => {
  let rng = streamSeed(seed, 0, 0);
  return () => {
    const draw = nextFloat01(rng);
    rng = draw.rng;
    return draw.value;
  };
};

const filled = (length: number, value: number): Float64Array => new Float64Array(length).fill(value);

/** One tile, any number of companies: the company's pull, presence and boost on it. */
const oneTile = (pool: number, pull: number[], presence: number[], boost: number[] = pull.map(() => 1)) =>
  splitTileMarket({
    pools: Uint32Array.of(pool),
    pull,
    presence: presence.map((p) => Float64Array.of(p)),
    boost: boost.map((b) => Float64Array.of(b)),
  });

describe("spreadByWeights", () => {
  it("hands out every unit in proportion", () => {
    const next = drawer(1);
    for (let run = 0; run < 100; run += 1) {
      const weights = Float64Array.from({ length: 1 + Math.floor(next() * 40) }, () => (next() < 0.2 ? 0 : next() * 10));
      const total = Math.floor(next() * 5000);
      const spread = spreadByWeights(total, weights);
      expect(spread).toBeInstanceOf(Uint32Array);
      expect(spread.length).toBe(weights.length);
      expect(Array.from(spread)).toEqual(splitByWeights(total, Array.from(weights)));
      if (weights.some((w) => w > 0)) expect(sum(spread)).toBe(total);
    }
  });

  it("gives nothing when no weight is positive", () => {
    expect(Array.from(spreadByWeights(50, Float64Array.of(0, 0, 0)))).toEqual([0, 0, 0]);
    expect(Array.from(spreadByWeights(50, Float64Array.of(0, -1, Number.NaN)))).toEqual([0, 0, 0]);
    expect(Array.from(spreadByWeights(0, Float64Array.of(1, 2)))).toEqual([0, 0]);
    expect(spreadByWeights(10, new Float64Array(0)).length).toBe(0);
  });

  it("gives a tie to the lower index", () => {
    expect(Array.from(spreadByWeights(2, Float64Array.of(1, 1, 1)))).toEqual([1, 1, 0]);
  });
});

describe("yearSplit", () => {
  /** A map's worth of demand: 900 tiles, a fifth of them with none. */
  const demandOf = (seed: number): Float64Array => {
    const next = drawer(seed);
    return Float64Array.from({ length: 900 }, () => (next() < 0.2 ? 0 : next()));
  };

  it("is spreadByWeights, asked once or many times", () => {
    const demand = demandOf(11);
    for (const total of [0, 1, 7, 899, 900, 901, 20_000, 400_000, 123_456_789]) {
      const expected = spreadByWeights(total, demand);
      for (let call = 0; call < 3; call += 1) {
        const split = yearSplit(total, demand);
        expect(split).toBeInstanceOf(Uint32Array);
        expect(split).toEqual(expected);
      }
    }
  });

  it("hands each caller an array of its own", () => {
    const demand = demandOf(12);
    const expected = spreadByWeights(50_000, demand);
    const first = yearSplit(50_000, demand);
    const second = yearSplit(50_000, demand);
    expect(second).not.toBe(first);
    first.fill(7);
    second[0] += 1;
    expect(yearSplit(50_000, demand)).toEqual(expected);
    // The first answer for a total is the caller's own too.
    yearSplit(60_000, demand).fill(9);
    expect(yearSplit(60_000, demand)).toEqual(spreadByWeights(60_000, demand));
  });

  it("splits a different total afresh, and an earlier one again", () => {
    const demand = demandOf(13);
    for (const total of [30_000, 30_001, 30_000, 0, 30_000]) expect(yearSplit(total, demand)).toEqual(spreadByWeights(total, demand));
  });

  it("splits by the array it is given: another one with the same numbers, and one with different numbers", () => {
    const demand = demandOf(14);
    const expected = spreadByWeights(70_000, demand);
    expect(yearSplit(70_000, demand)).toEqual(expected);

    const twin = demand.slice();
    yearSplit(70_000, twin).fill(3);
    expect(yearSplit(70_000, twin)).toEqual(expected);
    expect(yearSplit(70_000, demand)).toEqual(expected);

    const other = demandOf(15);
    const theirs = spreadByWeights(70_000, other);
    expect(theirs).not.toEqual(expected);
    expect(yearSplit(70_000, other)).toEqual(theirs);
    expect(yearSplit(70_000, demand)).toEqual(expected);
  });

  it("gives nothing when no demand is positive, and writes nothing into the demand", () => {
    const none = new Float64Array(5);
    expect(Array.from(yearSplit(100, none))).toEqual([0, 0, 0, 0, 0]);
    expect(Array.from(yearSplit(100, none))).toEqual([0, 0, 0, 0, 0]);

    const demand = demandOf(16);
    const before = demand.slice();
    yearSplit(1_000, demand);
    yearSplit(1_000, demand);
    expect(demand).toEqual(before);
  });
});

describe("takeFromTiles", () => {
  it("comes off tiles in proportion, and never more than a tile holds", () => {
    const next = drawer(2);
    for (let run = 0; run < 100; run += 1) {
      const users = Uint32Array.from({ length: 1 + Math.floor(next() * 60) }, () => (next() < 0.3 ? 0 : Math.floor(next() * 400)));
      const held = sum(users);
      const taken = takeFromTiles(users, Math.floor(next() * (held + 1)));
      expect(taken.length).toBe(users.length);
      for (let tile = 0; tile < users.length; tile += 1) expect(taken[tile]).toBeLessThanOrEqual(users[tile]);
    }
    const users = Uint32Array.of(10, 0, 30, 60);
    expect(sum(takeFromTiles(users, 37))).toBe(37);
    expect(Array.from(takeFromTiles(users, 37))).toEqual(splitByWeights(37, Array.from(users)));
  });

  it("takes from every tile when the total is everything", () => {
    const next = drawer(3);
    const users = Uint32Array.from({ length: 200 }, () => Math.floor(next() * 1000));
    expect(Array.from(takeFromTiles(users, sum(users)))).toEqual(Array.from(users));
  });

  it("takes nothing when the total is 0", () => {
    expect(Array.from(takeFromTiles(Uint32Array.of(5, 6), 0))).toEqual([0, 0]);
  });
});

describe("splitTileMarket", () => {
  it("gives a lone company on a tile the tile's whole pool", () => {
    const { won, unserved } = oneTile(77, [5, 5], [0.3, 0]);
    expect(won[0][0]).toBe(77);
    expect(won[1][0]).toBe(0);
    expect(unserved).toBe(0);
  });

  it("splits a tile by pull × presence", () => {
    const even = oneTile(100, [30, 10], [1, 1]);
    expect([even.won[0][0], even.won[1][0]]).toEqual([75, 25]);
    const half = oneTile(100, [30, 10], [0.5, 1]);
    expect([half.won[0][0], half.won[1][0]]).toEqual([60, 40]);
  });

  it("shifts a contested tile with a campaign's × 1.5", () => {
    const { won } = oneTile(100, [10, 10], [1, 1], [1.5, 1]);
    expect([won[0][0], won[1][0]]).toEqual([60, 40]);
  });

  it("conserves users", () => {
    const next = drawer(4);
    for (let run = 0; run < 200; run += 1) {
      const tiles = 1 + Math.floor(next() * 30);
      const companies = 1 + Math.floor(next() * 5);
      const pools = Uint32Array.from({ length: tiles }, () => (next() < 0.2 ? 0 : Math.floor(next() * 3000)));
      const pull = Array.from({ length: companies }, () => (next() < 0.15 ? 0 : next() * 50));
      const presence = pull.map(() => Float64Array.from({ length: tiles }, () => (next() < 0.4 ? 0 : next())));
      const boost = pull.map(() => Float64Array.from({ length: tiles }, () => (next() < 0.2 ? 1.5 : 1)));
      const { won, unserved } = splitTileMarket({ pools, presence, pull, boost });
      expect(won.length).toBe(companies);
      for (const row of won) expect(row.length).toBe(tiles);
      expect(sum(pools)).toBe(won.reduce((total, row) => total + sum(row), 0) + unserved);
    }
  });

  it("adds a tile nobody reaches to unserved", () => {
    const pools = Uint32Array.of(40, 25, 10);
    const presence = [Float64Array.of(1, 0, 0), Float64Array.of(1, 0, 0)];
    const { won, unserved } = splitTileMarket({ pools, presence, pull: [3, 1], boost: [filled(3, 1), filled(3, 1)] });
    expect(unserved).toBe(35);
    expect(won[0][0] + won[1][0]).toBe(40);
    expect(sum(won[0]) + sum(won[1])).toBe(40);
  });

  it("gives a company that is not launched (presence all 0) nothing", () => {
    const pools = Uint32Array.of(100, 200);
    const { won, unserved } = splitTileMarket({
      pools,
      pull: [10, 99],
      presence: [filled(2, 1), filled(2, 0)],
      boost: [filled(2, 1), filled(2, 1.5)],
    });
    expect(Array.from(won[0])).toEqual([100, 200]);
    expect(Array.from(won[1])).toEqual([0, 0]);
    expect(unserved).toBe(0);
  });

  it("gives one company left every tile it reaches", () => {
    const pools = Uint32Array.of(10, 20, 30, 40);
    const { won, unserved } = splitTileMarket({
      pools,
      pull: [0.001, 7, 3],
      presence: [filled(4, 0), Float64Array.of(1, 0.01, 0, 0.5), filled(4, 0)],
      boost: [filled(4, 1), filled(4, 1), filled(4, 1)],
    });
    expect(Array.from(won[1])).toEqual([10, 20, 0, 40]);
    expect(Array.from(won[0])).toEqual([0, 0, 0, 0]);
    expect(Array.from(won[2])).toEqual([0, 0, 0, 0]);
    expect(unserved).toBe(30);
  });

  it("gives nobody anything from a pool of 0, and is never NaN", () => {
    const empty = splitTileMarket({
      pools: new Uint32Array(3),
      pull: [4, 6],
      presence: [filled(3, 1), filled(3, 1)],
      boost: [filled(3, 1), filled(3, 1)],
    });
    expect(empty.unserved).toBe(0);
    for (const row of empty.won) expect(Array.from(row)).toEqual([0, 0, 0]);

    const noPull = splitTileMarket({
      pools: Uint32Array.of(10, 20, 30),
      pull: [0, 0],
      presence: [filled(3, 1), filled(3, 1)],
      boost: [filled(3, 1), filled(3, 1)],
    });
    expect(noPull.unserved).toBe(60);
    for (const row of noPull.won) expect(Array.from(row)).toEqual([0, 0, 0]);
    expect(Number.isNaN(noPull.unserved)).toBe(false);

    const nobody = splitTileMarket({ pools: Uint32Array.of(5), pull: [], presence: [], boost: [] });
    expect(nobody.won.length).toBe(0);
    expect(nobody.unserved).toBe(5);
  });

  it("matches splitByWeights tile by tile", () => {
    const next = drawer(5);
    const tiles = 50;
    const pools = Uint32Array.from({ length: tiles }, () => Math.floor(next() * 900));
    const pull = [next() * 20, next() * 20, next() * 20];
    const presence = pull.map(() => Float64Array.from({ length: tiles }, () => next()));
    const boost = pull.map(() => Float64Array.from({ length: tiles }, () => (next() < 0.5 ? 1.5 : 1)));
    const { won } = splitTileMarket({ pools, presence, pull, boost });
    for (let tile = 0; tile < tiles; tile += 1) {
      const expected = splitByWeights(pools[tile], pull.map((p, c) => p * presence[c][tile] * boost[c][tile]));
      expect(won.map((row) => row[tile])).toEqual(expected);
    }
  });

  describe("the anchor", () => {
    const anchorOn = (tiles: number, next: () => number, exactly: boolean): void => {
      const companies = 2 + Math.floor(next() * 4);
      const pull = Array.from({ length: companies }, () => 0.5 + next() * 40);
      const pools = Uint32Array.from({ length: tiles }, () => Math.floor(next() * 600));
      const { won, unserved } = splitTileMarket({
        pools,
        pull,
        presence: pull.map(() => filled(tiles, 1)),
        boost: pull.map(() => filled(tiles, 1)),
      });
      const career = resolveMarket(
        pull.map((p, id) => ({ id, users: 0, churnRate: 0, pull: p })),
        sum(pools),
        0,
      );
      expect(unserved).toBe(0);
      for (let c = 0; c < companies; c += 1) {
        const gap = Math.abs(sum(won[c]) - career.companies[c].won);
        if (exactly) expect(gap).toBe(0);
        else expect(gap).toBeLessThanOrEqual(tiles);
      }
    };

    it("matches the career's market within one user per tile on a 900-tile grid", () => {
      const next = drawer(6);
      for (let run = 0; run < 50; run += 1) anchorOn(900, next, false);
    });

    it("matches it exactly on a one-tile grid", () => {
      const next = drawer(7);
      for (let run = 0; run < 50; run += 1) anchorOn(1, next, true);
    });
  });

  it("writes into no array it was given", () => {
    const next = drawer(8);
    const tiles = 40;
    const pools = Uint32Array.from({ length: tiles }, () => Math.floor(next() * 500));
    const pull = [3, 8];
    const presence = pull.map(() => Float64Array.from({ length: tiles }, () => (next() < 0.3 ? 0 : next())));
    const boost = pull.map(() => Float64Array.from({ length: tiles }, () => 1.5));
    const users = Uint32Array.from({ length: tiles }, () => Math.floor(next() * 500));
    const weights = Float64Array.from({ length: tiles }, () => next());
    const before = {
      pools: pools.slice(),
      presence: presence.map((row) => row.slice()),
      boost: boost.map((row) => row.slice()),
      users: users.slice(),
      weights: weights.slice(),
      pull: pull.slice(),
    };

    splitTileMarket({ pools, presence, pull, boost });
    takeFromTiles(users, Math.floor(sum(users) / 2));
    spreadByWeights(1000, weights);

    expect(pools).toEqual(before.pools);
    expect(presence).toEqual(before.presence);
    expect(boost).toEqual(before.boost);
    expect(users).toEqual(before.users);
    expect(weights).toEqual(before.weights);
    expect(pull).toEqual(before.pull);
  });
});
