import { describe, expect, it } from "vitest";
import { refreshView } from "../map/fog";
import type { MapCareerState, Terrain, TileIndex } from "../map/index";
import { handMap, MAP_TEST, newMapCareer, oneTileCareer, withMap } from "../map/testKit";
import type { HandMapSpec } from "../map/testKit";
import type { MapScene } from "../world/types/map";
import { mapSceneFor, sameMapScene } from "./mapScene";

const ROW = 12;
const WIDTH = 36;
const tileAt = (col: number): TileIndex => ROW * WIDTH + col;
const INCUMBENT = 3;

/**
 * mapViewFor's board (src/map/view.test.ts), on row 12 of a 36 × 25 map: city 0 is a consumer metro on column 6, the
 * player's home; city 1 a tech valley on column 20, which the player has never seen; city 2 a consumer metro on
 * column 30, the Incumbent's home; and city 3 a finance hub on column 9, where the Incumbent has a branch. On one row
 * the distance is the difference of columns: the player sees columns 2 to 10 and has 3 to 9 in view. All land, unless
 * told otherwise.
 */
const board = (terrain: Pick<HandMapSpec, "water" | "hills"> = {}): MapCareerState => {
  const game = handMap({
    width: WIDTH,
    height: 25,
    cities: [
      { type: "consumerMetro", col: 6, row: ROW },
      { type: "techValley", col: 20, row: ROW },
      { type: "consumerMetro", col: 30, row: ROW },
      { type: "financeHub", col: 9, row: ROW },
    ],
    offices: [
      { companyId: 0, cityId: 0, hq: true },
      { companyId: 3, cityId: 2, hq: true },
      { companyId: 3, cityId: 3, hq: false },
    ],
    ...terrain,
  });
  return { ...game, map: refreshView(game.map, 3, MAP_TEST) };
};

const scene = (state: MapCareerState): MapScene => mapSceneFor({ state, seed: 7 });

/** A copy of the state with one company's users on one tile set: that company's row is copied, no other. */
const withTileUsers = (state: MapCareerState, seat: number, tile: TileIndex, users: number): MapCareerState => {
  const tileUsers = state.map.tileUsers.map((row, id) => {
    if (id !== seat) return row;
    const changed = row.slice();
    changed[tile] = users;
    return changed;
  });
  return { ...state, map: { ...state.map, tileUsers } };
};

/** A copy of the state with one company's fog on one tile set: that company's fog is copied, no other. */
const withFog = (state: MapCareerState, seat: number, tile: TileIndex, level: 0 | 1 | 2): MapCareerState => {
  const fog = state.map.fog.map((row, id) => {
    if (id !== seat) return row;
    const changed = row.slice();
    changed[tile] = level;
    return changed;
  });
  return { ...state, map: { ...state.map, fog } };
};

/** A copy of the state with one tile's terrain set: the grid's terrain is copied. */
const withTerrain = (state: MapCareerState, tile: TileIndex, terrain: Terrain): MapCareerState => {
  const changed = state.map.grid.terrain.slice();
  changed[tile] = terrain;
  return { ...state, map: { ...state.map, grid: { ...state.map.grid, terrain: changed } } };
};

describe("the map scene", () => {
  it("an unexplored tile carries no ground", () => {
    // Water and hills on columns the player has in view (4, 5), has only seen (2, 10) and has never looked at (15, 16).
    const game = board({ water: [tileAt(4), tileAt(2), tileAt(15)], hills: [tileAt(5), tileAt(10), tileAt(16)] });
    const fog = game.map.fog[0] as Uint8Array;
    const { terrain } = game.map.grid;
    const shown = scene(game);
    expect(Array.from(shown.ground)).toEqual(Array.from(terrain, (ground, tile) => (fog[tile] === 0 ? 3 : ground)));
    expect([4, 5, 2, 10, 15, 16].map((col) => fog[tileAt(col)])).toEqual([2, 2, 1, 1, 0, 0]);
    expect([4, 5, 2, 10, 15, 16].map((col) => shown.ground[tileAt(col)])).toEqual([0, 2, 0, 2, 3, 3]);
    // Whatever lies under the fog, the scene is the same: the water there turned to hills, and the hills to water.
    const swapped = withTerrain(withTerrain(game, tileAt(15), 2), tileAt(16), 0);
    expect(sameMapScene(scene(swapped), shown)).toBe(true);
    expect(sameMapScene(scene(withTerrain(game, tileAt(15), 1)), shown)).toBe(true);
    // A tile the player has looked at is told apart.
    expect(sameMapScene(scene(withTerrain(game, tileAt(10), 0)), shown)).toBe(false);
  });

  it("fogged tiles carry no owner tint", () => {
    const game = board();
    const fog = game.map.fog[0] as Uint8Array;
    const shown = scene(game);
    for (let tile = 0; tile < fog.length; tile++) if (fog[tile] !== 2) expect(shown.owner[tile]).toBe(-1);
    // The Incumbent's users on column 10, which the player has seen but has not in view, tint nothing.
    expect(fog[tileAt(10)]).toBe(1);
    expect((game.map.tileUsers[3] as Uint32Array)[tileAt(10)]).toBeGreaterThan(0);
    expect(shown.owner[tileAt(10)]).toBe(-1);
    // Nor do the player's own users left there, as after a branch closed.
    expect(scene(withTileUsers(game, 0, tileAt(10), 500)).owner[tileAt(10)]).toBe(-1);
  });

  it("each tile in view is tinted for the company with the most users on it, the lower seat on a tie", () => {
    const game = board();
    const fog = game.map.fog[0] as Uint8Array;
    const nine = tileAt(9);
    const theirs = (game.map.tileUsers[INCUMBENT] as Uint32Array)[nine] as number;
    expect(fog[nine]).toBe(2);
    expect(theirs).toBeGreaterThan(0);
    expect((game.map.tileUsers[0] as Uint32Array)[nine]).toBe(0);
    expect(scene(game).owner[nine]).toBe(INCUMBENT);
    expect(scene(withTileUsers(game, 0, nine, theirs)).owner[nine]).toBe(0);
    expect(scene(withTileUsers(game, 0, nine, theirs - 1)).owner[nine]).toBe(INCUMBENT);
    expect(scene(withTileUsers(game, 0, nine, theirs + 1)).owner[nine]).toBe(0);
    // A tie between two rivals goes to the lower seat too.
    expect(scene(withTileUsers(game, 1, nine, theirs)).owner[nine]).toBe(1);
    // A tile in view that no company has users on is tinted for nobody.
    const empty = tileAt(4);
    expect(fog[empty]).toBe(2);
    expect(game.map.tileUsers.every((row) => row[empty] === 0)).toBe(true);
    expect(scene(game).owner[empty]).toBe(-1);
  });

  it("a rival's office shows only in a seen city", () => {
    const game = board();
    const offices = (state: MapCareerState) => scene(state).offices.map((office) => [office.seat, office.cityId]);
    expect(offices(game)).toEqual([[0, 0], [3, 3]]);
    expect(scene(game).cities.map((city) => city.id)).toEqual([0, 3]);
    // Seen is enough: once city 2's tile is seen (fog 1), the city and the Incumbent's HQ in it show as they stand.
    const seen = withFog(game, 0, tileAt(30), 1);
    expect(offices(seen)).toEqual([[0, 0], [3, 2], [3, 3]]);
    expect(scene(seen).cities.map((city) => city.id)).toEqual([0, 2, 3]);
  });

  it("a company that went out tints nothing and has no office", () => {
    const game = board();
    expect(Array.from(scene(game).owner)).toContain(INCUMBENT);
    // As the year's end leaves a company that went out: no office, and no user on any tile.
    const incumbent = game.companies[INCUMBENT];
    const exit = { turn: 1, reason: "bankrupt" as const, users: incumbent.users, headcount: incumbent.headcount };
    const gone: MapCareerState = {
      ...game,
      companies: game.companies.map((company) =>
        company.id === INCUMBENT ? { ...company, out: exit, users: 0, headcount: 0 } : company,
      ),
      map: {
        ...game.map,
        offices: game.map.offices.filter((office) => office.companyId !== INCUMBENT),
        tileUsers: game.map.tileUsers.map((row, id) => (id === INCUMBENT ? new Uint32Array(row.length) : row)),
      },
    };
    const shown = scene(gone);
    expect(shown.companies[INCUMBENT].state).toBe("out");
    expect(shown.offices.filter((office) => office.seat === INCUMBENT)).toEqual([]);
    expect(Array.from(shown.owner)).not.toContain(INCUMBENT);
    // The city its branch stood in is still a city the player has seen.
    expect(shown.cities.map((city) => city.id)).toEqual([0, 3]);
  });

  it("the player's own office shows even in a city its fog has not reached, and so does the city", () => {
    const game = board();
    const own: MapCareerState = {
      ...game,
      map: { ...game.map, offices: [...game.map.offices, { companyId: 0, cityId: 1, hq: false, openedTurn: 1 }] },
    };
    expect((own.map.fog[0] as Uint8Array)[tileAt(20)]).toBe(0);
    const shown = scene(own);
    expect(shown.cities.map((city) => city.id)).toEqual([0, 1, 3]);
    expect(shown.offices.map((office) => [office.seat, office.cityId])).toEqual([[0, 0], [0, 1], [3, 3]]);
    // A city is its id, name, type and tile; an office stands on its city's tile.
    expect(shown.cities[1]).toEqual({ id: 1, name: game.map.cities[1].name, type: "techValley", tile: tileAt(20) });
    expect(shown.offices[1]).toEqual({ seat: 0, cityId: 1, tile: tileAt(20), hq: false, slot: 0 });
  });

  it("offices take slots 0 to 3 in their city, by seat", () => {
    // Listed out of seat order, all four HQs in the one city.
    const crowded = handMap({
      width: 9,
      height: 9,
      cities: [{ type: "consumerMetro", col: 4, row: 4 }],
      offices: [3, 1, 0, 2].map((companyId) => ({ companyId, cityId: 0, hq: true })),
    });
    const shown = scene(crowded);
    expect(shown.offices.map((office) => [office.seat, office.slot])).toEqual([[0, 0], [1, 1], [2, 2], [3, 3]]);
    for (const office of shown.offices) expect([office.cityId, office.tile, office.hq]).toEqual([0, 4 * 9 + 4, true]);
    // The slots count again from 0 in each city.
    const two = handMap({
      width: 9,
      height: 9,
      cities: [
        { type: "consumerMetro", col: 2, row: 4 },
        { type: "techValley", col: 6, row: 4 },
      ],
      offices: [
        { companyId: 3, cityId: 1, hq: true },
        { companyId: 2, cityId: 0, hq: true },
        { companyId: 1, cityId: 1, hq: true },
        { companyId: 0, cityId: 0, hq: true },
      ],
    });
    expect(scene(two).offices.map((office) => [office.seat, office.cityId, office.slot])).toEqual([
      [0, 0, 0],
      [2, 0, 1],
      [1, 1, 0],
      [3, 1, 1],
    ]);
  });

  it("companies are in seat order: the player, then rivals", () => {
    const game = board();
    const shown = scene(game);
    expect(shown.companies.map((company) => company.state)).toEqual(["player", "rival", "rival", "rival"]);
    expect(shown.companies.map((company) => company.name)).toEqual(game.companies.map((company) => company.name));
    expect(shown.companies.map((company) => company.seat)).toEqual([0, 1, 2, 3]);
  });

  it("the run is the seed and the size", () => {
    const game = board();
    expect(scene(game).runId).toBe("7:36x25");
    expect(mapSceneFor({ state: game, seed: 8 }).runId).toBe("8:36x25");
    expect([scene(game).width, scene(game).height]).toEqual([36, 25]);
  });

  it("the same input gives an equal scene, and a changed tile is told apart", () => {
    const game = board();
    const shown = scene(game);
    const again = scene(game);
    expect(again).not.toBe(shown);
    expect(sameMapScene(shown, again)).toBe(true);
    expect(sameMapScene(shown, shown)).toBe(true);
    const owner = shown.owner.slice();
    owner[tileAt(4)] = 1;
    expect(sameMapScene(shown, { ...shown, owner })).toBe(false);
    const offices = shown.offices.map((office, index) => (index === 1 ? { ...office, slot: office.slot + 1 } : office));
    expect(sameMapScene(shown, { ...shown, offices })).toBe(false);
  });

  it("every field of a scene counts in telling two apart", () => {
    const shown = scene(board());
    const [city] = shown.cities;
    const [office] = shown.offices;
    const [company] = shown.companies;
    // Tile 0, in the map's corner, is unexplored: ground 3, fog 0 and no owner.
    expect([shown.ground[0], shown.fog[0], shown.owner[0]]).toEqual([3, 0, -1]);
    const others: MapScene[] = [
      { ...shown, runId: "8:36x25" },
      { ...shown, width: 25, height: 36 },
      { ...shown, width: 37 },
      { ...shown, height: 26 },
      { ...shown, ground: Uint8Array.from(shown.ground, (ground, tile) => (tile === 0 ? 1 : ground)) },
      { ...shown, fog: Uint8Array.from(shown.fog, (fog, tile) => (tile === 0 ? 1 : fog)) },
      { ...shown, owner: Int8Array.from(shown.owner, (owner, tile) => (tile === 0 ? 2 : owner)) },
      { ...shown, ground: shown.ground.slice(1) },
      { ...shown, cities: [{ ...city, name: `${city.name} North` }, ...shown.cities.slice(1)] },
      { ...shown, cities: [{ ...city, type: "powerTown" }, ...shown.cities.slice(1)] },
      { ...shown, cities: [{ ...city, tile: city.tile + 1 }, ...shown.cities.slice(1)] },
      { ...shown, cities: [{ ...city, id: 9 }, ...shown.cities.slice(1)] },
      { ...shown, cities: shown.cities.slice(1) },
      { ...shown, offices: [{ ...office, seat: 2 }, ...shown.offices.slice(1)] },
      { ...shown, offices: [{ ...office, cityId: 2 }, ...shown.offices.slice(1)] },
      { ...shown, offices: [{ ...office, tile: office.tile + 1 }, ...shown.offices.slice(1)] },
      { ...shown, offices: [{ ...office, hq: !office.hq }, ...shown.offices.slice(1)] },
      { ...shown, offices: [...shown.offices, office] },
      { ...shown, companies: [{ ...company, seat: 1 }, ...shown.companies.slice(1)] },
      { ...shown, companies: [{ ...company, name: "Other" }, ...shown.companies.slice(1)] },
      { ...shown, companies: [{ ...company, state: "out" }, ...shown.companies.slice(1)] },
      { ...shown, companies: shown.companies.slice(1) },
    ];
    for (const other of others) {
      expect(sameMapScene(shown, other)).toBe(false);
      expect(sameMapScene(other, shown)).toBe(false);
    }
  });

  it("the state's arrays are never handed out", () => {
    const game = board();
    const before = structuredClone({ fog: game.map.fog, terrain: game.map.grid.terrain });
    const shown = scene(game);
    shown.ground.fill(3);
    shown.fog.fill(2);
    shown.owner.fill(2);
    expect({ fog: game.map.fog, terrain: game.map.grid.terrain }).toEqual(before);
    expect(shown.fog).not.toBe(game.map.fog[0]);
    // The next scene is made afresh from the state.
    expect(sameMapScene(scene(game), scene(board()))).toBe(true);
  });

  it("it makes a 1 x 1 map and a 128 x 80 one", () => {
    const one = scene(oneTileCareer());
    expect([one.width, one.height, one.fog[0], one.owner[0]]).toEqual([1, 1, 2, 3]);
    expect([one.runId, one.ground[0], one.cities.length]).toEqual(["7:1x1", 1, 1]);
    expect(one.offices.map((office) => [office.seat, office.slot])).toEqual([[0, 0], [1, 1], [2, 2], [3, 3]]);

    const big = newMapCareer(1, withMap({ grid: { width: 128, height: 80 } }));
    const fog = big.map.fog[0] as Uint8Array;
    const shown = scene(big);
    expect([shown.width, shown.height, shown.runId]).toEqual([128, 80, "7:128x80"]);
    for (const array of [shown.ground, shown.fog, shown.owner]) expect(array.length).toBe(10_240);
    const seen = big.map.cities.filter((city) => (fog[city.tile] as number) > 0).map((city) => city.id);
    expect(seen.length).toBeGreaterThan(0);
    expect(seen.length).toBeLessThan(big.map.cities.length);
    expect(shown.cities.map((city) => city.id)).toEqual(seen);
  });
});
