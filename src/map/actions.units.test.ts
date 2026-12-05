import { describe, expect, it } from "vitest";
import type { Company, CompanyId } from "../engine/types";
import { actionBlocker, applyAction } from "./actions";
import { tileDistance, tilesWithin } from "./hex";
import { cityOf, officesOf } from "./reach";
import { act, boardTile, endTurns, MAP_TEST, newMapCareer, opened, teamBoard, TEAMS, withMapCompany, withTeams } from "./testKit";
import type { MapAction, MapCareerState, MapUnit, Office, Terrain, TileIndex } from "./types";
import { reachable, unitCap, unitOf, unitPrice, walkCosts } from "./units";

const INCUMBENT = 3;
const WIDTH = 36;
const HEIGHT = 25;
const HQ = boardTile(6);
/** Two land steps from the HQ, up and to the right. */
const NEAR = boardTile(7, 11);

const hire = (cityId: number): MapAction => ({ kind: "hireUnit", unitKind: "devTeam", cityId });
const move = (unit: number, tile: TileIndex): MapAction => ({ kind: "moveUnit", unit, tile });
const disband = (unit: number): MapAction => ({ kind: "disbandUnit", unit });
/** The finance hub on column 9, three hexes from the player's HQ. */
const OPEN_BRANCH: MapAction = { kind: "openOffice", cityId: 3 };
const CLOSE_BRANCH: MapAction = { kind: "closeOffice", cityId: 3 };

/** The state after each of these actions of one company, in this order, on TEAMS. */
const after = (state: MapCareerState, id: CompanyId, ...actions: readonly MapAction[]): MapCareerState =>
  actions.reduce((next, action) => act(next, id, action, 1, TEAMS), state);

/** The action is blocked with exactly this reason, and applyAction throws it. */
const expectBlocked = (state: MapCareerState, id: CompanyId, action: MapAction, reason: string, config = TEAMS): void => {
  expect(actionBlocker(state, id, action, config)).toBe(reason);
  expect(() => applyAction(state, id, action, 1, config)).toThrow(reason);
};

const company = (state: MapCareerState, id: CompanyId): Company => state.companies[id] as Company;
const team = (state: MapCareerState, id: CompanyId, number: number): MapUnit => unitOf(state.map, id, number) as MapUnit;
/** Who and which team, for reading a list of teams at a glance. */
const named = (state: MapCareerState): [number, number][] => state.map.units.map((unit) => [unit.companyId, unit.number]);

/** The state with a company's orders left set by hand. */
const withOrders = (state: MapCareerState, id: CompanyId, orders: number): MapCareerState => ({
  ...state,
  map: { ...state.map, ordersLeft: state.map.ordersLeft.map((left, owner) => (owner === id ? orders : left)) },
});

/** The state with one tile's ground replaced. */
const withGround = (state: MapCareerState, tile: TileIndex, ground: Terrain): MapCareerState => {
  const terrain = state.map.grid.terrain.slice();
  terrain[tile] = ground;
  return { ...state, map: { ...state.map, grid: { ...state.map.grid, terrain } } };
};

/** The state with these tiles at least seen by the player, by hand. */
const seenByHand = (state: MapCareerState, tiles: readonly TileIndex[]): MapCareerState => {
  const fog = (state.map.fog[0] as Uint8Array).slice();
  for (const tile of tiles) fog[tile] = Math.max(fog[tile] as number, 1);
  return { ...state, map: { ...state.map, fog: state.map.fog.map((own, id) => (id === 0 ? fog : own)) } };
};

/** The state with every mover before this company done, so that it is the one to move. */
const toMove = (state: MapCareerState, id: CompanyId): MapCareerState =>
  endTurns(state, state.map.turnOrder.slice(0, state.map.turnOrder.indexOf(id)));

describe("hiring a dev team", () => {
  it("a hire at the HQ: the price from the cash, one order, Dev team 1 on its tile with all its moves", () => {
    const state = teamBoard();
    const step = applyAction(state, 0, hire(0), 1, TEAMS);
    const cost = unitPrice(state, TEAMS);
    expect(cost).toBeGreaterThan(0);
    expect(step.state.companies[0]?.cash).toBe((state.companies[0]?.cash as number) - cost);
    expect(step.state.map.ordersLeft[0]).toBe((state.map.ordersLeft[0] as number) - 1);
    expect(step.state.map.units).toEqual([{ kind: "devTeam", companyId: 0, number: 1, tile: HQ, hiredTurn: 1, movesLeft: 3 }]);
    expect(step.events).toEqual([{ kind: "unitHired", companyId: 0, unit: 1, unitKind: "devTeam", cityId: 0, cost }]);
    expect(step.state.map.books[0]?.paid).toEqual({ offices: 0, campaigns: 0, poaching: 0 });
    // The book holds the action and its event, as it does for every action: the year's end reads the price there.
    expect(step.state.map.books[0]?.actions).toEqual([hire(0)]);
    expect(step.state.map.books[0]?.events).toEqual(step.events);
    // Nobody else's cash, orders or book moved, and the state it was given is left alone.
    expect(step.state.companies.slice(1)).toEqual(state.companies.slice(1));
    expect(step.state.map.ordersLeft.slice(1)).toEqual(state.map.ordersLeft.slice(1));
    expect(step.state.map.books.slice(1)).toEqual(state.map.books.slice(1));
    expect(state.map.units).toEqual([]);
  });

  it("a hire at a branch stands the team on the branch's tile", () => {
    const state = after(teamBoard(), 0, OPEN_BRANCH, hire(3));
    expect(state.map.units).toEqual([
      { kind: "devTeam", companyId: 0, number: 1, tile: boardTile(9), hiredTurn: 1, movesLeft: 3 },
    ]);
  });

  it("the hire's reasons, in order", () => {
    // The switch is off in the design, so in MAP_TEST. With no order left, that is still the first thing said.
    const off = teamBoard(MAP_TEST);
    expectBlocked(withOrders(off, 0, 0), 0, hire(0), "No orders left this year.", MAP_TEST);
    expectBlocked(off, 0, hire(0), "Dev teams are not part of this game.", MAP_TEST);
    expectBlocked(off, 0, hire(1), "Dev teams are not part of this game.", MAP_TEST);

    // City 1 is the tech valley the player has not seen; the map has no city 99. City 3 is the Incumbent's branch.
    const state = teamBoard();
    for (const cityId of [1, 99]) expectBlocked(state, 0, hire(cityId), "That city has not been seen.");
    expectBlocked(state, 0, hire(3), "A dev team is hired at one of the company's own offices.");

    // One team is all the player may hold with no branch. The city is still asked about first.
    const full = after(state, 0, hire(0));
    expect(unitCap(full.map, 0, TEAMS)).toBe(1);
    expectBlocked(full, 0, hire(0), "No room for another dev team: 1 at most with 0 branches.");
    expectBlocked(full, 0, hire(1), "That city has not been seen.");
    expectBlocked(full, 0, hire(3), "A dev team is hired at one of the company's own offices.");

    // The price is checked last, against the cash in hand: one dollar short is refused, the price itself is enough.
    const price = unitPrice(state, TEAMS);
    const words = `Not enough cash: it costs $${price.toLocaleString("en-US")}.`;
    expectBlocked(withMapCompany(state, 0, { cash: price - 1 }), 0, hire(0), words);
    expect(actionBlocker(withMapCompany(state, 0, { cash: price }), 0, hire(0), TEAMS)).toBeNull();
    expectBlocked(withMapCompany(full, 0, { cash: 0 }), 0, hire(0), "No room for another dev team: 1 at most with 0 branches.");

    // And before all of them, the checks every action has.
    expectBlocked(state, INCUMBENT, hire(2), "It is not this company's move.");
  });

  it("a branch makes room for one more team, and the reason counts the branches in words", () => {
    // The Incumbent holds a Dev team 1 already: the player's two go before it in the list, by company and then number.
    const start = withTeams(withOrders(teamBoard(), 0, 8), [{ companyId: INCUMBENT, number: 1, tile: boardTile(30) }]);
    const state = after(start, 0, OPEN_BRANCH, hire(0), hire(3));
    expect(named(state)).toEqual([[0, 1], [0, 2], [INCUMBENT, 1]]);
    expect(team(state, 0, 2).tile).toBe(boardTile(9));
    expectBlocked(state, 0, hire(0), "No room for another dev team: 2 at most with 1 branch.");
  });
});

describe("walking a dev team", () => {
  it("a walk is allowed exactly to the tiles reachable gives: before a walk, after one, and at the fog's edge", () => {
    // (Review Focus 1) The first two passes have the hills at (8, 12) and the water at (4, 12) within the team's moves,
    // but no unexplored tile: the HQ's fog reaches 4 hexes and the team 3, then 1. The third pass stands the team on
    // seen ground at the fog's edge, column 10, with all its moves (on this board 21 unexplored tiles lie within 3
    // hexes of it, and its reach is 14 tiles).
    const hired = act(teamBoard(), 0, hire(0), 1, TEAMS);
    const walked = act(hired, 0, move(1, NEAR), 1, TEAMS); // costs 2: 1 move left
    const edge = withTeams(teamBoard(), [{ companyId: 0, number: 1, tile: boardTile(10) }]);
    const fog = edge.map.fog[0] as Uint8Array;
    const hidden = tilesWithin(boardTile(10), 3, WIDTH, HEIGHT).filter((tile) => fog[tile] === 0);
    expect(hidden.length).toBeGreaterThan(0);
    for (const tile of hidden) {
      expect(actionBlocker(edge, 0, move(1, tile), TEAMS)).toBe("That ground has not been seen.");
    }
    for (const state of [hired, walked, edge]) {
      const unit = unitOf(state.map, 0, 1) as MapUnit;
      const allowed = new Set(reachable(state.map, unit, TEAMS));
      expect(allowed.size).toBeGreaterThan(0);
      for (let tile = 0; tile < WIDTH * HEIGHT; tile++) {
        expect(actionBlocker(state, 0, move(1, tile), TEAMS) === null, `tile ${tile}`).toBe(allowed.has(tile));
      }
    }
    // What the three passes cover: the hills and the water inside the moves, then neither, then the fog.
    const reachOf = (state: MapCareerState): TileIndex[] => reachable(state.map, team(state, 0, 1), TEAMS);
    expect(reachOf(hired)).toContain(boardTile(8));
    expect(reachOf(hired)).not.toContain(boardTile(4));
    expect(reachOf(hired)).not.toContain(boardTile(9));
    expect(reachOf(walked)).toHaveLength(5); // six neighbours, one of them the hills at a cost of 2
    expect(hidden).toHaveLength(21);
    expect(reachOf(edge)).toHaveLength(14);
  });

  it("on drawn maps too, from every tile at the edge of the fog: the walks allowed are the reach", () => {
    // (Review Focus 1) The same check on the generator's ground, with its hills and water: a team with all its moves
    // on each tile of ground in the last ring the HQ has seen, 4 hexes out, so that unexplored ground is one step away.
    let hiddenInRange = 0;
    let rough = 0;
    for (const seed of [1, 2, 3]) {
      const start = opened(newMapCareer(seed, TEAMS), seed, TEAMS);
      const { width, height, terrain } = start.map.grid;
      const fog = start.map.fog[0] as Uint8Array;
      const hq = officesOf(start.map, 0).find((office) => office.hq) as Office;
      const home = cityOf(start.map, hq.cityId).tile;
      const ring = tilesWithin(home, 4, width, height).filter(
        (tile) => tileDistance(home, tile, width) === 4 && fog[tile] !== 0 && terrain[tile] !== 0,
      );
      expect(ring.length).toBeGreaterThan(0);
      for (const from of ring) {
        const state = withTeams(start, [{ companyId: 0, number: 1, tile: from }]);
        const allowed = new Set(reachable(state.map, team(state, 0, 1), TEAMS));
        for (let tile = 0; tile < width * height; tile++) {
          const free = actionBlocker(state, 0, move(1, tile), TEAMS) === null;
          expect(free, `seed ${seed}, from ${from}, tile ${tile}`).toBe(allowed.has(tile));
        }
        const near = tilesWithin(from, 3, width, height);
        hiddenInRange += near.filter((tile) => fog[tile] === 0).length;
        rough += near.filter((tile) => fog[tile] !== 0 && terrain[tile] !== 1).length;
      }
    }
    // The passes did meet what they are for: unexplored ground, and seen water or hills, within the teams' moves.
    expect(hiddenInRange).toBeGreaterThan(0);
    expect(rough).toBeGreaterThan(0);
  });

  it("the walk's reasons, in order", () => {
    const state = after(teamBoard(), 0, hire(0));
    // Team 2 is nobody's: said before the tile is looked at.
    expectBlocked(state, 0, move(2, NEAR), "No such dev team.");
    expectBlocked(state, 0, move(2, -1), "No such dev team.");
    for (const tile of [-1, 1.5, WIDTH * HEIGHT]) expectBlocked(state, 0, move(1, tile), "No such tile.");
    expectBlocked(state, 0, move(1, HQ), "Dev team 1 is already there.");
    expectBlocked(state, 0, move(1, boardTile(20)), "That ground has not been seen.");
    expectBlocked(state, 0, move(1, boardTile(4)), "A dev team cannot walk on water.");

    // Column 20 seen by hand, its neighbours still unexplored: seen land that no seen ground leads to.
    const island = seenByHand(state, [boardTile(20)]);
    expectBlocked(island, 0, move(1, boardTile(20)), "No way there over ground the company has seen.");

    // Column 9: the straight way crosses the hills, 1 + 2 + 1; the way round by row 11 is four land steps.
    expectBlocked(state, 0, move(1, boardTile(9)), "Too far this year: it takes 4 moves and Dev team 1 has 3 left.");

    // Walks spending 2 and then 1 leave none: a land neighbour is one move too far, and said in the singular.
    const spent = after(state, 0, move(1, NEAR), move(1, boardTile(8, 11)));
    expect(team(spent, 0, 1).movesLeft).toBe(0);
    expectBlocked(spent, 0, move(1, NEAR), "Too far this year: it takes 1 move and Dev team 1 has 0 left.");

    // And before all of them, the checks every action has.
    expectBlocked(state, INCUMBENT, move(1, NEAR), "It is not this company's move.");
  });

  it("an unexplored tile is refused as not seen, whatever its ground, and the walk's costs do not change with it", () => {
    // (Review Focus 2) Column 20 is far out in the fog; column 11 is the first unexplored tile of the row, next to
    // ground the player has seen, where a walk's costs would be the first to tell.
    const state = after(teamBoard(), 0, hire(0));
    const fog = state.map.fog[0] as Uint8Array;
    for (const tile of [boardTile(20), boardTile(11)]) {
      expect(fog[tile]).toBe(0);
      const grounds: readonly Terrain[] = [0, 1, 2];
      const costs = grounds.map((ground) => {
        const hidden = withGround(state, tile, ground);
        expect(hidden.map.grid.terrain[tile]).toBe(ground);
        expectBlocked(hidden, 0, move(1, tile), "That ground has not been seen.");
        return walkCosts(hidden.map, 0, HQ, Infinity, TEAMS);
      });
      expect(costs[1]).toEqual(costs[0]);
      expect(costs[2]).toEqual(costs[0]);
      expect(costs[0]?.cost[tile]).toBe(-1);
    }
  });

  it("a walk: free, no order, its cost off the moves, its event, and the rest of the moves for later", () => {
    const state = after(teamBoard(), 0, hire(0));
    const step = applyAction(state, 0, move(1, NEAR), 1, TEAMS);
    expect(step.state.map.units).toEqual([{ kind: "devTeam", companyId: 0, number: 1, tile: NEAR, hiredTurn: 1, movesLeft: 1 }]);
    expect(step.state.map.ordersLeft).toEqual(state.map.ordersLeft);
    expect(step.state.companies).toEqual(state.companies);
    expect(step.events).toEqual([{ kind: "unitMoved", companyId: 0, unit: 1, from: HQ, to: NEAR, moves: 2 }]);
    expect(step.state.map.books[0]?.actions).toEqual([hire(0), move(1, NEAR)]);
    expect(step.state.map.books[0]?.events.slice(1)).toEqual(step.events);
    expect(step.state.map.books[0]?.paid).toEqual({ offices: 0, campaigns: 0, poaching: 0 });
    expect(step.state.map.actionsTaken[0]).toBe((state.map.actionsTaken[0] as number) + 1);

    // The move it has left takes it one step on.
    const on = applyAction(step.state, 0, move(1, boardTile(8, 11)), 1, TEAMS);
    expect(team(on.state, 0, 1)).toMatchObject({ tile: boardTile(8, 11), movesLeft: 0 });
    expect(on.events).toEqual([{ kind: "unitMoved", companyId: 0, unit: 1, from: NEAR, to: boardTile(8, 11), moves: 1 }]);
  });

  it("a walk onto hills costs the hills' moves, and other teams and cities are no bar", () => {
    // The player's other team stands on the way, on column 7, and the Incumbent's on the hills themselves.
    const state = withTeams(after(teamBoard(), 0, hire(0)), [
      { companyId: INCUMBENT, number: 1, tile: boardTile(8) },
      { companyId: 0, number: 2, tile: boardTile(7) },
    ]);
    const step = applyAction(state, 0, move(1, boardTile(8)), 1, TEAMS);
    expect(step.events).toEqual([{ kind: "unitMoved", companyId: 0, unit: 1, from: HQ, to: boardTile(8), moves: 3 }]);
    expect(team(step.state, 0, 1)).toMatchObject({ tile: boardTile(8), movesLeft: 0 });
    // The others are where they were, and the list is still in order.
    expect(team(step.state, 0, 2)).toEqual(team(state, 0, 2));
    expect(team(step.state, INCUMBENT, 1)).toEqual(team(state, INCUMBENT, 1));
    expect(named(step.state)).toEqual([[0, 1], [0, 2], [INCUMBENT, 1]]);
    // Two of the player's teams may share a tile, a city's too: the other one walks onto the HQ's, where the first is.
    const together = after(state, 0, move(2, HQ));
    expect([team(together, 0, 1).tile, team(together, 0, 2).tile]).toEqual([HQ, HQ]);
    // And a team may end its walk where a rival's stands.
    expect(team(step.state, INCUMBENT, 1).tile).toBe(team(step.state, 0, 1).tile);
  });
});

describe("disbanding a dev team", () => {
  it("a disband: free, the team gone, its number free again", () => {
    const two = after(withOrders(teamBoard(), 0, 8), 0, OPEN_BRANCH, hire(0), hire(0));
    expect(two.map.units.map((unit) => unit.number)).toEqual([1, 2]);

    const step = applyAction(two, 0, disband(1), 1, TEAMS);
    expect(step.state.map.units).toEqual([{ kind: "devTeam", companyId: 0, number: 2, tile: HQ, hiredTurn: 1, movesLeft: 3 }]);
    expect(step.events).toEqual([{ kind: "unitDisbanded", companyId: 0, unit: 1, tile: HQ }]);
    expect(step.state.map.ordersLeft).toEqual(two.map.ordersLeft);
    expect(step.state.companies).toEqual(two.companies);
    expect(step.state.map.books[0]?.actions.at(-1)).toEqual(disband(1));
    expect(step.state.map.books[0]?.events.at(-1)).toEqual(step.events[0]);

    // The next hire takes the lowest free number, and stands before Dev team 2 in the list.
    const again = applyAction(step.state, 0, hire(3), 1, TEAMS);
    expect(again.events[0]).toMatchObject({ kind: "unitHired", unit: 1, cityId: 3 });
    expect(again.state.map.units.map((unit) => [unit.number, unit.tile])).toEqual([
      [1, boardTile(9)],
      [2, HQ],
    ]);

    expectBlocked(again.state, 0, disband(5), "No such dev team.");
    expectBlocked(again.state, INCUMBENT, disband(1), "It is not this company's move.");
  });

  it("a team disbanded where it walked to gives its event that tile", () => {
    const state = after(teamBoard(), 0, hire(0), move(1, NEAR));
    const { events } = applyAction(state, 0, disband(1), 1, TEAMS);
    expect(events).toEqual([{ kind: "unitDisbanded", companyId: 0, unit: 1, tile: NEAR }]);
  });
});

describe("dev teams and what allowed them", () => {
  it("closing a branch keeps the teams above the cap and refuses the next hire, with its reason", () => {
    // (Review Focus 4)
    const two = after(withOrders(teamBoard(), 0, 8), 0, OPEN_BRANCH, hire(0), hire(3));
    expect(unitCap(two.map, 0, TEAMS)).toBe(2);
    const closed = after(two, 0, CLOSE_BRANCH);
    expect(closed.map.units).toEqual(two.map.units);
    expect(unitCap(closed.map, 0, TEAMS)).toBe(1);
    expectBlocked(closed, 0, hire(0), "No room for another dev team: 1 at most with 0 branches.");

    // Both still walk. It hires no more until it is under its cap: with one team it is at it, with none under it.
    expect(team(after(closed, 0, move(2, boardTile(10))), 0, 2).tile).toBe(boardTile(10));
    const one = after(closed, 0, disband(2));
    expectBlocked(one, 0, hire(0), "No room for another dev team: 1 at most with 0 branches.");
    const none = after(one, 0, disband(1));
    expect(actionBlocker(none, 0, hire(0), TEAMS)).toBeNull();
  });

  it("with cash at $0 a hire is refused for its price, and a walk and a disband still go", () => {
    // (Review Focus 4)
    const broke = withMapCompany(after(teamBoard(), 0, OPEN_BRANCH, hire(0)), 0, { cash: 0 });
    expect(broke.map.ordersLeft[0]).toBe(1);
    expect(unitCap(broke.map, 0, TEAMS)).toBe(2);
    expectBlocked(broke, 0, hire(0), `Not enough cash: it costs $${unitPrice(broke, TEAMS).toLocaleString("en-US")}.`);

    expect(actionBlocker(broke, 0, move(1, NEAR), TEAMS)).toBeNull();
    const walked = applyAction(broke, 0, move(1, NEAR), 1, TEAMS).state;
    expect(team(walked, 0, 1).tile).toBe(NEAR);
    expect(actionBlocker(walked, 0, disband(1), TEAMS)).toBeNull();
    const gone = applyAction(walked, 0, disband(1), 1, TEAMS).state;
    expect(gone.map.units).toEqual([]);
    expect(company(gone, 0).cash).toBe(0);
    expect(gone.map.ordersLeft[0]).toBe(1);
  });

  it("a company's teams are its own", () => {
    // The Incumbent holds a Dev team 2 at its HQ before the player hires its Dev team 1.
    const start = withTeams(teamBoard(), [{ companyId: INCUMBENT, number: 2, tile: boardTile(30) }]);
    const hired = after(start, 0, hire(0));
    expect(named(hired)).toEqual([[0, 1], [INCUMBENT, 2]]);
    expectBlocked(hired, 0, move(2, NEAR), "No such dev team.");
    expectBlocked(hired, 0, disband(2), "No such dev team.");

    // With the Incumbent to move, Dev team 1 is the player's, not its own.
    const theirs = toMove(hired, INCUMBENT);
    expect(theirs.map.turnOrder[theirs.map.mover]).toBe(INCUMBENT);
    expectBlocked(theirs, INCUMBENT, move(1, boardTile(29)), "No such dev team.");
    expectBlocked(theirs, INCUMBENT, disband(1), "No such dev team.");

    // Once it hires, the list is by company, then number; its walk and its disband leave the player's team alone.
    const both = after(theirs, INCUMBENT, hire(2));
    expect(named(both)).toEqual([[0, 1], [INCUMBENT, 1], [INCUMBENT, 2]]);
    const walked = after(both, INCUMBENT, move(1, boardTile(29)));
    expect(team(walked, INCUMBENT, 1).tile).toBe(boardTile(29));
    expect(team(walked, 0, 1)).toEqual(team(hired, 0, 1));
    const gone = after(walked, INCUMBENT, disband(1));
    expect(named(gone)).toEqual([[0, 1], [INCUMBENT, 2]]);
    expect(company(gone, 0).cash).toBe(company(hired, 0).cash);
  });

  it("with the switch off a walk and a disband find no team", () => {
    const off = teamBoard(MAP_TEST);
    expectBlocked(off, 0, move(1, NEAR), "No such dev team.", MAP_TEST);
    expectBlocked(off, 0, disband(1), "No such dev team.", MAP_TEST);
  });
});
