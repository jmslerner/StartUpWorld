import { describe, expect, it } from "vitest";
import { rulesForTurn } from "../engine/career";
import { neighbourTiles, tileDistance } from "./hex";
import { boardTile, handMap, MAP_TEST, teamBoard, TEAMS, TEAMS_DESIGN, teamStrip, withMap, withTeams } from "./testKit";
import type { CityType, MapCareerState, MapState, MapUnit, TileIndex } from "./types";
import {
  crowdingOf,
  nextUnitNumber,
  reachable,
  stepCost,
  talentAt,
  teamsOn,
  teamWorkAt,
  unitCap,
  unitOf,
  unitPrice,
  unitSight,
  unitsOf,
  unitUpkeep,
  unitWork,
  walkCost,
  walkCosts,
} from "./units";
import type { WalkCosts } from "./units";

const INCUMBENT = 3;
const WIDTH = 36;
const HEIGHT = 25;
const TILES = WIDTH * HEIGHT;
const HQ = boardTile(6);

/** The six city types, in the order typesMap stands them on its row. */
const TYPES: readonly CityType[] = ["consumerMetro", "techValley", "financeHub", "universityTown", "powerTown", "offshoreHub"];

/** The tile of typesMap's city: cities 0 to 5 stand on columns 3, 8, 13, 18, 23 and 28 of row 12. */
const cityTile = (cityId: number): TileIndex => boardTile(3 + 5 * cityId);

/**
 * A 36 × 25 map, all land, with one city of each type on row 12: the player's HQ in city 0 (the consumer metro) and
 * its branches in cities 1 to `branches`, and the Incumbent's HQ in city 5 (the offshore hub). Not opened.
 */
const typesMap = (branches = 0, config = TEAMS): MapCareerState =>
  handMap(
    {
      width: WIDTH,
      height: HEIGHT,
      cities: TYPES.map((type, id) => ({ type, col: 3 + 5 * id, row: 12 })),
      offices: [
        { companyId: 0, cityId: 0, hq: true },
        ...Array.from({ length: branches }, (_, at) => ({ companyId: 0, cityId: at + 1, hq: false })),
        { companyId: INCUMBENT, cityId: 5, hq: true },
      ],
    },
    config,
  );

/** The map with the player's fog replaced. */
const withFog = (map: MapState, fog: Uint8Array): MapState => ({ ...map, fog: map.fog.map((own, id) => (id === 0 ? fog : own)) });

/** The map with its ground replaced. */
const withTerrain = (map: MapState, terrain: Uint8Array): MapState => ({ ...map, grid: { ...map.grid, terrain } });

/** The player's fog with one tile set to a level. */
const fogWith = (map: MapState, tile: TileIndex, level: number): Uint8Array => {
  const fog = (map.fog[0] as Uint8Array).slice();
  fog[tile] = level;
  return fog;
};

/** The tiles a sight array marks, ascending. */
const lit = (sight: Uint8Array): TileIndex[] => Array.from(sight).flatMap((mark, tile) => (mark === 1 ? [tile] : []));

/** The tiles of the 36 × 25 board within `radius` of any of the centres, found by measuring every tile. */
const near = (centres: readonly TileIndex[], radius: number): TileIndex[] =>
  Array.from({ length: TILES }, (_, tile) => tile).filter((tile) => centres.some((centre) => tileDistance(centre, tile, WIDTH) <= radius));

/** The player's team 1, as withTeams stood it. */
const teamOne = (state: MapCareerState): MapUnit => unitOf(state.map, 0, 1) as MapUnit;

/** The one tile of roughMap no walk reaches, though it is land the player has seen: water lies all round it. */
const POCKET = boardTile(20, 20);

/**
 * teamBoard's map made rough. By rule, hills in broken diagonals and specks of ground the player never explored, the
 * cities' tiles left as they are. By hand, a wall of water down column 12 with one gap, on row 3, and a ring of water
 * round POCKET. Everything else is seen.
 */
const roughMap = (): MapState => {
  const { map } = teamBoard();
  const terrain = map.grid.terrain.slice();
  const fog = new Uint8Array(TILES).fill(1);
  for (let tile = 0; tile < TILES; tile++) {
    if (map.grid.cityAt[tile] !== -1) continue;
    if (tile % 5 === 2) terrain[tile] = 2;
    if (tile % 13 === 6) fog[tile] = 0;
  }
  for (let row = 0; row < HEIGHT; row++) if (row !== 3) terrain[boardTile(12, row)] = 0;
  for (const tile of neighbourTiles(POCKET, WIDTH, HEIGHT)) terrain[tile] = 0;
  return withFog(withTerrain(map, terrain), fog);
};

/** What entering a tile costs the player, read straight off the ground and the fog: hills 2, land 1, else no entry. */
const groundCost = (map: MapState, tile: TileIndex): number | null => {
  if ((map.fog[0] as Uint8Array)[tile] === 0 || map.grid.terrain[tile] === 0) return null;
  return map.grid.terrain[tile] === 2 ? 2 : 1;
};

/** The cheapest cost to every tile by relaxing every tile again and again until nothing changes; -1 where none. */
const slowCosts = (map: MapState, from: TileIndex): number[] => {
  const cost: number[] = Array.from({ length: TILES }, () => Infinity);
  cost[from] = 0;
  for (let changed = true; changed; ) {
    changed = false;
    for (let tile = 0; tile < TILES; tile++) {
      const step = groundCost(map, tile);
      if (step === null || tile === from) continue;
      for (const neighbour of neighbourTiles(tile, WIDTH, HEIGHT)) {
        const through = (cost[neighbour] as number) + step;
        if (through < (cost[tile] as number)) {
          cost[tile] = through;
          changed = true;
        }
      }
    }
  }
  return cost.map((value) => (value === Infinity ? -1 : value));
};

/**
 * Checks a walk's `prev` tile by tile: for a tile reached, the least of its neighbours whose cost is the tile's less
 * the tile's own step; for the start and for a tile not reached, -1. Gives how many tiles the walk reached.
 */
const lowestPrevs = (map: MapState, from: TileIndex, { cost, prev }: WalkCosts): number => {
  let reached = 0;
  for (let tile = 0; tile < TILES; tile++) {
    if (tile === from || cost[tile] === -1) {
      expect([tile, prev[tile]]).toEqual([tile, -1]);
      continue;
    }
    reached += 1;
    const before = (cost[tile] as number) - (stepCost(map, 0, tile, TEAMS) as number);
    const cheaper = neighbourTiles(tile, WIDTH, HEIGHT).filter((neighbour) => cost[neighbour] === before);
    expect([tile, prev[tile]]).toEqual([tile, Math.min(...cheaper)]);
  }
  return reached;
};

describe("the dev teams' test strip", () => {
  it("is a 10 × 1 map, opened: the player's HQ at one end, the Incumbent's at the other, all of it seen", () => {
    const { map, turn } = teamStrip();
    expect([map.grid.width, map.grid.height]).toEqual([10, 1]);
    expect(map.cities.map((city) => [city.type, city.tile])).toEqual([
      ["consumerMetro", 0],
      ["techValley", 9],
    ]);
    expect(map.offices.map((office) => [office.companyId, office.cityId, office.hq])).toEqual([
      [0, 0, true],
      [INCUMBENT, 1, true],
    ]);
    expect(Array.from(map.grid.terrain)).toEqual(Array.from({ length: 10 }, () => 1));
    expect(Array.from(map.fog[0] as Uint8Array)).toEqual(Array.from({ length: 10 }, () => 1));
    expect(turn).toBe(1);
    expect(map.open).toBe(true);
    expect(map.turnOrder[map.mover]).toBe(0);
    expect(map.units).toEqual([]);
    // On one row a tile's neighbours are the tiles left and right of it.
    expect(neighbourTiles(4, 10, 1).sort((a, b) => a - b)).toEqual([3, 5]);
    expect(neighbourTiles(0, 10, 1)).toEqual([1]);
  });

  it("takes water, hills and unexplored ground by column, and changes no other company's fog", () => {
    const plain = teamStrip();
    const { map } = teamStrip({ water: [4], hills: [2, 3], unexplored: [5, 7] });
    expect(Array.from(map.grid.terrain)).toEqual([1, 1, 2, 2, 0, 1, 1, 1, 1, 1]);
    expect(Array.from(map.fog[0] as Uint8Array)).toEqual([1, 1, 1, 1, 1, 0, 1, 0, 1, 1]);
    expect(map.fog.slice(1)).toEqual(plain.map.fog.slice(1));
    // Given a config, the strip is built on it and opened on it: an HQ reaches as far as it says, and the year's
    // orders are its own.
    const other = teamStrip({}, withMap({ reach: { hqRadius: 1 }, orders: { base: 5 } }, TEAMS)).map;
    expect([Array.from(plain.map.fog[INCUMBENT] as Uint8Array).join(""), plain.map.ordersLeft[0]]).toEqual(["0000012222", 3]);
    expect([Array.from(other.fog[INCUMBENT] as Uint8Array).join(""), other.ordersLeft[0]]).toEqual(["0000011122", 5]);
  });
});

describe("a dev team's walk", () => {
  it("a walk's costs: land 1, hills 2, never water, never unexplored ground, within the budget", () => {
    const costs = (spec = {}, budget = Infinity) => [...walkCosts(teamStrip(spec).map, 0, 0, budget, TEAMS).cost];
    expect(costs()).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8, 9]);
    expect(costs({}, 3)).toEqual([0, 1, 2, 3, -1, -1, -1, -1, -1, -1]);
    expect(costs({ hills: [2, 3] })).toEqual([0, 1, 3, 5, 6, 7, 8, 9, 10, 11]);
    expect(costs({ water: [4] })).toEqual([0, 1, 2, 3, -1, -1, -1, -1, -1, -1]);
    expect(costs({ unexplored: [5] })).toEqual([0, 1, 2, 3, 4, -1, -1, -1, -1, -1]);
    expect([...walkCosts(teamStrip().map, 0, 0, Infinity, TEAMS).prev]).toEqual([-1, 0, 1, 2, 3, 4, 5, 6, 7, 8]);
  });

  it("a budget cuts the walk off where the next step would pass it, and a budget of 0 goes nowhere", () => {
    const walk = (budget: number) => walkCosts(teamStrip({ hills: [2, 3] }).map, 0, 0, budget, TEAMS);
    // The hills at column 2 cost 2: 1 + 2 = 3 is within 3, and within 4; the hills at column 3 come to 5.
    expect([...walk(2).cost]).toEqual([0, 1, -1, -1, -1, -1, -1, -1, -1, -1]);
    expect([...walk(3).cost]).toEqual([0, 1, 3, -1, -1, -1, -1, -1, -1, -1]);
    expect([...walk(4).cost]).toEqual([0, 1, 3, -1, -1, -1, -1, -1, -1, -1]);
    expect([...walk(5).cost]).toEqual([0, 1, 3, 5, -1, -1, -1, -1, -1, -1]);
    expect([...walk(5).prev]).toEqual([-1, 0, 1, 2, -1, -1, -1, -1, -1, -1]);
    expect([...walk(0).cost]).toEqual([0, -1, -1, -1, -1, -1, -1, -1, -1, -1]);
    expect([...walk(0).prev]).toEqual(Array.from({ length: 10 }, () => -1));
  });

  it("a walk starts where the team stands, and goes both ways from there", () => {
    const { cost, prev } = walkCosts(teamStrip({ hills: [2] }).map, 0, 4, Infinity, TEAMS);
    expect([...cost]).toEqual([5, 4, 3, 1, 0, 1, 2, 3, 4, 5]);
    expect([...prev]).toEqual([1, 2, 3, 4, -1, 4, 5, 6, 7, 8]);
  });

  it("on open land the cost is the hex distance; on hills twice it", () => {
    const seen = withFog(teamBoard().map, new Uint8Array(TILES).fill(1));
    const distances = Array.from({ length: TILES }, (_, tile) => tileDistance(HQ, tile, WIDTH));

    const land = walkCosts(withTerrain(seen, new Uint8Array(TILES).fill(1)), 0, HQ, Infinity, TEAMS);
    expect([...land.cost]).toEqual(distances);

    const hills = walkCosts(withTerrain(seen, new Uint8Array(TILES).fill(2)), 0, HQ, Infinity, TEAMS);
    expect([...hills.cost]).toEqual(distances.map((distance) => 2 * distance));
  });

  it("prev is the lowest-index neighbour one step cheaper, for every tile reached", () => {
    const map = withFog(teamBoard().map, new Uint8Array(TILES).fill(1));
    const { cost, prev } = walkCosts(map, 0, HQ, Infinity, TEAMS);
    expect(cost).toHaveLength(TILES);
    expect(prev).toHaveLength(TILES);
    expect(prev[HQ]).toBe(-1);

    // Every tile but the team's own and the one tile of water.
    expect(lowestPrevs(map, HQ, { cost, prev })).toBe(TILES - 2);
    expect(cost[boardTile(4)]).toBe(-1);

    // And so on rough ground, where a tile is often reached from several sides at one cost.
    const rough = roughMap();
    expect(lowestPrevs(rough, HQ, walkCosts(rough, 0, HQ, Infinity, TEAMS))).toBeGreaterThan(700);
  });

  it("on rough ground every cost is the cheapest there is, and a budget only cuts off the tiles beyond it", () => {
    const map = roughMap();
    const cheapest = slowCosts(map, HQ);
    const whole = walkCosts(map, 0, HQ, Infinity, TEAMS);
    expect([...whole.cost]).toEqual(cheapest);

    // The ground is rough enough to matter. The pocket is walkable and never reached; the tile 8 east of the HQ lies
    // behind the wall, and the way to it through the gap is far longer than 8 steps of hills would be.
    expect(cheapest.flatMap((cost, tile) => (cost === -1 && groundCost(map, tile) !== null ? [tile] : []))).toEqual([POCKET]);
    const east = boardTile(14);
    expect(tileDistance(HQ, east, WIDTH)).toBe(8);
    expect(cheapest[east]).toBeGreaterThan(2 * 8);
    expect(cheapest.filter((cost) => cost > 0).length).toBeGreaterThan(700);

    // The way back from every tile reached, by prev, ends where the walk started and adds up to the tile's cost.
    for (let tile = 0; tile < TILES; tile++) {
      if ((whole.cost[tile] as number) < 1) continue;
      let sum = 0;
      let at = tile;
      for (let steps = 0; at !== HQ && steps < TILES; steps++) {
        sum += groundCost(map, at) as number;
        const back = whole.prev[at] as number;
        expect(neighbourTiles(at, WIDTH, HEIGHT)).toContain(back);
        at = back;
      }
      expect([tile, at, sum]).toEqual([tile, HQ, cheapest[tile]]);
    }

    for (const budget of [0, 1, 2, 3, 6, 11]) {
      const within = walkCosts(map, 0, HQ, budget, TEAMS);
      expect([...within.cost]).toEqual(cheapest.map((cost) => (cost <= budget ? cost : -1)));
      expect([...within.prev]).toEqual(cheapest.map((cost, tile) => (cost <= budget ? whole.prev[tile] : -1)));
    }
  });

  it("an unexplored tile's ground changes no cost", () => {
    const walk = (spec: { water?: number[]; hills?: number[] }) => {
      const { cost, prev } = walkCosts(teamStrip({ ...spec, unexplored: [5] }).map, 0, 0, Infinity, TEAMS);
      return { cost: [...cost], prev: [...prev] };
    };
    const land = walk({});
    expect(land.cost).toEqual([0, 1, 2, 3, 4, -1, -1, -1, -1, -1]);
    expect(walk({ water: [5] })).toEqual(land);
    expect(walk({ hills: [5] })).toEqual(land);
  });

  it("stepCost: land 1, hills 2, water and unexplored ground none", () => {
    const { map } = teamStrip({ hills: [2, 6], water: [4, 7], unexplored: [5, 6, 7] });
    expect(stepCost(map, 0, 1, TEAMS)).toBe(1);
    expect(stepCost(map, 0, 2, TEAMS)).toBe(2);
    expect(stepCost(map, 0, 4, TEAMS)).toBeNull();
    // Unexplored: none, whether it is land, hills or water.
    expect([5, 6, 7].map((tile) => stepCost(map, 0, tile, TEAMS))).toEqual([null, null, null]);
    // A city's tile is ground like any other, and a tile in view costs what a seen one does.
    expect(stepCost(map, 0, 9, TEAMS)).toBe(1);
    expect(stepCost(withFog(map, fogWith(map, 2, 2)), 0, 2, TEAMS)).toBe(2);

    // The fog is the company's own: the Incumbent has not seen the player's end of the strip.
    expect((map.fog[INCUMBENT] as Uint8Array)[1]).toBe(0);
    expect(stepCost(map, INCUMBENT, 1, TEAMS)).toBeNull();
    expect(stepCost(map, INCUMBENT, 8, TEAMS)).toBe(1);

    // Hills cost what the rules say.
    const steep = withMap({ units: { hillsCost: 3 } }, TEAMS);
    expect(stepCost(map, 0, 2, steep)).toBe(3);
    expect(stepCost(map, 0, 1, steep)).toBe(1);
    expect([...walkCosts(teamStrip({ hills: [2] }, steep).map, 0, 0, Infinity, steep).cost]).toEqual([0, 1, 4, 5, 6, 7, 8, 9, 10, 11]);
  });

  it("walkCost: the cheapest way's cost however far, and none where there is no way", () => {
    const { map } = teamStrip({ hills: [2, 3] });
    expect(walkCost(map, 0, 0, 9, TEAMS)).toBe(11);
    expect(walkCost(map, 0, 0, 1, TEAMS)).toBe(1);
    expect(walkCost(map, 0, 0, 0, TEAMS)).toBe(0);
    // Back from the far end: five steps of land, then both hills.
    expect(walkCost(map, 0, 9, 2, TEAMS)).toBe(9);

    const cut = teamStrip({ water: [4], unexplored: [8] }).map;
    expect(walkCost(cut, 0, 0, 3, TEAMS)).toBe(3);
    expect(walkCost(cut, 0, 0, 4, TEAMS)).toBeNull();
    expect(walkCost(cut, 0, 0, 5, TEAMS)).toBeNull();
    expect(walkCost(cut, 0, 5, 7, TEAMS)).toBe(2);
    expect(walkCost(cut, 0, 5, 8, TEAMS)).toBeNull();
    expect(walkCost(cut, 0, 5, 9, TEAMS)).toBeNull();
  });

  it("reachable: the tiles a team's moves left reach, its own tile left out", () => {
    const at = (spec = {}, movesLeft?: number): TileIndex[] => {
      const state = withTeams(teamStrip(spec), [{ companyId: 0, number: 1, tile: 0, movesLeft }]);
      return reachable(state.map, teamOne(state), TEAMS);
    };
    expect(at()).toEqual([1, 2, 3]);
    expect(at({ hills: [2] })).toEqual([1, 2]);
    expect(at({}, 0)).toEqual([]);
    // The moves are the team's own, not the year's: after a walk that spent two, one step is left.
    expect(at({}, 1)).toEqual([1]);
    expect(at({ water: [1] })).toEqual([]);

    // On the board, ascending: every tile within the team's moves, by the walk's costs.
    const board = withTeams(teamBoard(), [{ companyId: 0, number: 1, tile: HQ, movesLeft: 2 }]);
    const { cost } = walkCosts(board.map, 0, HQ, Infinity, TEAMS);
    const within = Array.from(cost).flatMap((moves, tile) => (moves >= 1 && moves <= 2 ? [tile] : []));
    expect(reachable(board.map, teamOne(board), TEAMS)).toEqual(within);
    // The two rings round the HQ, less the water at (4, 12) and the hills at (8, 12), which take 3 moves.
    expect(within).toHaveLength(16);
  });
});

describe("what a dev team sees", () => {
  it("sight: every tile within 2 of a team", () => {
    const board = teamBoard();
    const inland = boardTile(15, 10);
    // Sight goes by distance alone: this team stands on ground the player never explored.
    expect((board.map.fog[0] as Uint8Array)[inland]).toBe(0);
    const one = unitSight(withTeams(board, [{ companyId: 0, number: 1, tile: inland }]).map, 0, TEAMS);
    expect(one).toBeInstanceOf(Uint8Array);
    expect(one).toHaveLength(TILES);
    expect(lit(one)).toHaveLength(19);
    expect(lit(one)).toEqual(near([inland], 2));
    expect(Array.from(one).every((mark) => mark === 0 || mark === 1)).toBe(true);

    // Two teams: the union. These two stand 3 apart, so their rings overlap.
    const second = boardTile(18, 10);
    const pair = withTeams(board, [
      { companyId: 0, number: 1, tile: inland },
      { companyId: 0, number: 2, tile: second },
      { companyId: INCUMBENT, number: 1, tile: boardTile(30, 3) },
    ]);
    expect(lit(unitSight(pair.map, 0, TEAMS))).toEqual(near([inland, second], 2));
    expect(lit(unitSight(pair.map, 0, TEAMS)).length).toBeLessThan(38);
    // Another company's team is that company's sight, and nobody else's.
    expect(lit(unitSight(pair.map, INCUMBENT, TEAMS))).toEqual(near([boardTile(30, 3)], 2));
    expect(lit(unitSight(pair.map, 1, TEAMS))).toEqual([]);

    // No team: nothing.
    expect(lit(unitSight(board.map, 0, TEAMS))).toEqual([]);
    expect(unitSight(board.map, 0, TEAMS)).toHaveLength(TILES);

    // A team in a corner: only tiles of the grid.
    const corner = unitSight(withTeams(board, [{ companyId: 0, number: 1, tile: 0 }]).map, 0, TEAMS);
    expect(corner).toHaveLength(TILES);
    expect(lit(corner)).toEqual(near([0], 2));
    expect(lit(corner).length).toBeLessThan(19);

    // The sight is the rules' number.
    const keen = withMap({ units: { sight: 1 } }, TEAMS);
    expect(lit(unitSight(pair.map, 0, keen))).toEqual(near([inland, second], 1));
  });
});

describe("a dev team's work", () => {
  it("talent by city type, open ground off a city", () => {
    const { map } = typesMap();
    expect(map.cities.map((city) => [city.type, city.tile])).toEqual(TYPES.map((type, id) => [type, cityTile(id)]));
    expect(TYPES.map((_, id) => talentAt(map, cityTile(id), TEAMS))).toEqual([1, 2, 1, 1.5, 0.75, 1.25]);
    expect(talentAt(map, boardTile(5), TEAMS)).toBe(0.5);
    expect(talentAt(map, 0, TEAMS)).toBe(0.5);

    // Hills are open ground too.
    const board = teamBoard().map;
    expect(board.grid.terrain[boardTile(8)]).toBe(2);
    expect(talentAt(board, boardTile(8), TEAMS)).toBe(0.5);
    expect(talentAt(board, boardTile(13), TEAMS)).toBe(2);

    // The numbers are the rules'.
    const devTeam = { ...TEAMS.map.units.devTeam, openGround: 0.25, talent: { ...TEAMS.map.units.devTeam.talent, powerTown: 3 } };
    const other = withMap({ units: { devTeam } }, TEAMS);
    expect(talentAt(map, cityTile(4), other)).toBe(3);
    expect(talentAt(map, boardTile(5), other)).toBe(0.25);
  });

  it("crowding: 1, 0.75, 0.6, 0.5, and the last for more", () => {
    expect([1, 2, 3, 4].map((crowd) => crowdingOf(crowd, TEAMS))).toEqual([1, 0.75, 0.6, 0.5]);
    expect(crowdingOf(5, TEAMS)).toBe(0.5);
    expect(crowdingOf(9, TEAMS)).toBe(0.5);

    const short = withMap({ units: { devTeam: { ...TEAMS.map.units.devTeam, crowding: [1, 0.9] } } }, TEAMS);
    expect([1, 2, 3].map((crowd) => crowdingOf(crowd, short))).toEqual([1, 0.9, 0.9]);
  });

  it("a team's work: two in a tech valley each do a university town's work", () => {
    const { map } = typesMap();
    const [techValley, universityTown] = [cityTile(1), cityTile(3)];
    expect(teamWorkAt(map, techValley, 1, TEAMS)).toBe(2);
    expect(teamWorkAt(map, techValley, 2, TEAMS)).toBe(1.5);
    expect(teamWorkAt(map, universityTown, 1, TEAMS)).toBe(1.5);
    expect(teamWorkAt(map, boardTile(5), 1, TEAMS)).toBe(0.5);

    // `work` scales it all.
    const double = withMap({ units: { devTeam: { ...TEAMS.map.units.devTeam, work: 2 } } }, TEAMS);
    expect(teamWorkAt(map, techValley, 2, double)).toBe(3);
  });

  it("a company's work counts every company's teams on each of its tiles", () => {
    const techValley = cityTile(1);
    const { map } = withTeams(typesMap(), [
      { companyId: 0, number: 1, tile: techValley },
      { companyId: 0, number: 2, tile: techValley },
      { companyId: INCUMBENT, number: 1, tile: techValley },
    ]);
    // Three teams on the tile: each does 1 × 2 × 0.6.
    expect(unitWork(map, 0, TEAMS)).toBeCloseTo(2.4, 12);
    expect(unitWork(map, INCUMBENT, TEAMS)).toBeCloseTo(1.2, 12);
    expect(unitWork(map, 1, TEAMS)).toBe(0);
    expect(unitWork(typesMap().map, 0, TEAMS)).toBe(0);

    // Through a fog: the Incumbent's team counts while the player has the tile in view, and not when it has only seen it.
    expect(unitWork(map, 0, TEAMS, fogWith(map, techValley, 2))).toBeCloseTo(2.4, 12);
    expect(unitWork(map, 0, TEAMS, fogWith(map, techValley, 1))).toBe(3);
    expect(unitWork(map, 0, TEAMS, fogWith(map, techValley, 0))).toBe(3);
    // The fog given is read as the asking company's: with the tile only seen, the Incumbent counts its own team alone.
    expect(unitWork(map, INCUMBENT, TEAMS, fogWith(map, techValley, 1))).toBe(2);

    // Each team works where it stands: one more in the university town, alone, and one on open ground.
    const spread = withTeams({ ...typesMap(), map }, [
      { companyId: 0, number: 3, tile: cityTile(3) },
      { companyId: 0, number: 4, tile: boardTile(5) },
    ]).map;
    expect(unitWork(spread, 0, TEAMS)).toBeCloseTo(2.4 + 1.5 + 0.5, 12);
    expect(unitWork(spread, INCUMBENT, TEAMS)).toBeCloseTo(1.2, 12);
  });

  it("teamsOn with a viewer counts others only in its view", () => {
    const board = teamBoard();
    const fog = board.map.fog[0] as Uint8Array;
    const [inView, seen, unexplored] = [boardTile(9), boardTile(10), boardTile(20)];
    expect([fog[inView], fog[seen], fog[unexplored]]).toEqual([2, 1, 0]);
    const { map } = withTeams(board, [
      { companyId: INCUMBENT, number: 1, tile: seen },
      { companyId: INCUMBENT, number: 2, tile: inView },
      { companyId: INCUMBENT, number: 3, tile: unexplored },
      { companyId: 0, number: 1, tile: inView },
      { companyId: 0, number: 2, tile: seen },
      { companyId: 0, number: 3, tile: unexplored },
      { companyId: 0, number: 4, tile: unexplored },
    ]);
    const player = { companyId: 0, fog };

    // The Incumbent's team on a tile the player has only seen.
    expect(teamsOn(map, seen)).toBe(2);
    expect(teamsOn(map, seen, player)).toBe(1);
    // In view: every team. Unexplored: the player's own two, and not the Incumbent's.
    expect(teamsOn(map, inView)).toBe(2);
    expect(teamsOn(map, inView, player)).toBe(2);
    expect(teamsOn(map, unexplored)).toBe(3);
    expect(teamsOn(map, unexplored, player)).toBe(2);
    // No team, no count.
    expect(teamsOn(map, HQ)).toBe(0);
    expect(teamsOn(map, HQ, player)).toBe(0);

    // With only the Incumbent's team there, the player counts none.
    const alone = withTeams(board, [{ companyId: INCUMBENT, number: 1, tile: seen }]).map;
    expect(teamsOn(alone, seen)).toBe(1);
    expect(teamsOn(alone, seen, player)).toBe(0);
  });
});

describe("a company's dev teams", () => {
  it("the cap: one, one more for each branch, at most four; none with the switch off", () => {
    expect(unitCap(typesMap(0).map, 0, TEAMS)).toBe(1);
    expect(unitCap(typesMap(2).map, 0, TEAMS)).toBe(3);
    expect(unitCap(typesMap(5).map, 0, TEAMS)).toBe(4);
    expect(unitCap(typesMap(5, MAP_TEST).map, 0, MAP_TEST)).toBe(0);
    // The branches are the company's own, and an HQ is not one.
    expect(unitCap(typesMap(5).map, INCUMBENT, TEAMS)).toBe(1);
    expect(unitCap(typesMap(5).map, 1, TEAMS)).toBe(1);

    const roomy = withMap({ units: { cap: { base: 2, perBranch: 2, max: 9 } } }, TEAMS);
    expect(unitCap(typesMap(2).map, 0, roomy)).toBe(6);
    expect(unitCap(typesMap(5).map, 0, roomy)).toBe(9);
  });

  it("the price and the upkeep: shares of the year's salary, whole dollars", () => {
    const state = teamBoard();
    const { salary } = rulesForTurn(TEAMS, state.turn);
    expect(unitPrice(state, TEAMS)).toBe(Math.round(0.5 * salary));
    expect(unitUpkeep(state, TEAMS)).toBe(Math.round(1 * salary));
    expect([unitPrice(state, TEAMS), unitUpkeep(state, TEAMS)]).toEqual([20_000, 40_000]);

    // The year's salary: on the design's numbers a later era pays more.
    const late = { ...teamBoard(TEAMS_DESIGN), turn: 40 };
    const [first, later] = [rulesForTurn(TEAMS_DESIGN, 1).salary, rulesForTurn(TEAMS_DESIGN, 40).salary];
    expect(later).toBeGreaterThan(first);
    expect(unitPrice(late, TEAMS_DESIGN)).toBe(Math.round(0.5 * later));
    expect(unitUpkeep(late, TEAMS_DESIGN)).toBe(Math.round(1 * later));

    // Whole dollars, and each from its own share.
    const devTeam = { ...TEAMS.map.units.devTeam, priceSalaryYears: 0.33333, upkeepSalaryYears: 0.77777 };
    const odd = withMap({ units: { devTeam } }, TEAMS);
    expect(unitPrice(state, odd)).toBe(13_333);
    expect(unitUpkeep(state, odd)).toBe(31_111);
  });

  it("numbers: the lowest free one from 1", () => {
    const board = teamBoard();
    const holding = (numbers: readonly number[]): MapState =>
      withTeams(board, [
        ...numbers.map((number) => ({ companyId: 0, number, tile: HQ })),
        { companyId: INCUMBENT, number: 1, tile: boardTile(30) },
        { companyId: INCUMBENT, number: 2, tile: boardTile(30) },
        { companyId: INCUMBENT, number: 3, tile: boardTile(30) },
      ]).map;
    expect(nextUnitNumber(board.map, 0)).toBe(1);
    expect(nextUnitNumber(holding([]), 0)).toBe(1);
    expect(nextUnitNumber(holding([1, 2]), 0)).toBe(3);
    expect(nextUnitNumber(holding([2]), 0)).toBe(1);
    expect(nextUnitNumber(holding([1, 3]), 0)).toBe(2);
    expect(nextUnitNumber(holding([1, 2, 3, 4]), 0)).toBe(5);
    // Another company's numbers do not count, and it has its own.
    expect(nextUnitNumber(holding([1, 3]), INCUMBENT)).toBe(4);
    expect(nextUnitNumber(holding([1, 3]), 1)).toBe(1);
  });

  it("a company's teams by number, and one by its number", () => {
    const { map } = withTeams(teamBoard(), [
      { companyId: INCUMBENT, number: 1, tile: boardTile(30) },
      { companyId: 0, number: 3, tile: boardTile(7) },
      { companyId: 0, number: 1, tile: HQ },
    ]);
    expect(unitsOf(map, 0).map((unit) => [unit.companyId, unit.number, unit.tile])).toEqual([
      [0, 1, HQ],
      [0, 3, boardTile(7)],
    ]);
    expect(unitsOf(map, INCUMBENT).map((unit) => unit.number)).toEqual([1]);
    expect(unitsOf(map, 1)).toEqual([]);

    expect(unitOf(map, 0, 3)).toBe(map.units[1]);
    expect(unitOf(map, INCUMBENT, 1)?.tile).toBe(boardTile(30));
    expect(unitOf(map, 0, 2)).toBeNull();
    expect(unitOf(map, INCUMBENT, 3)).toBeNull();
    expect(unitOf(map, 1, 1)).toBeNull();

    // By number, even from a list that is out of order, as a save written by hand may be.
    const shuffled = { ...map, units: [...map.units].reverse() };
    expect(unitsOf(shuffled, 0).map((unit) => unit.number)).toEqual([1, 3]);
    expect(shuffled.units.map((unit) => [unit.companyId, unit.number])).toEqual([[INCUMBENT, 1], [0, 3], [0, 1]]);
    expect(nextUnitNumber(shuffled, 0)).toBe(2);

    // The list is a new one each time: changing it changes nothing in the map.
    unitsOf(map, 0).pop();
    expect(unitsOf(map, 0)).toHaveLength(2);
    expect(map.units).toHaveLength(3);
  });
});
