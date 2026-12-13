import { describe, expect, it } from "vitest";
import { campaignBoostOf, groundOf, teamPresenceOf } from "./ground";
import { neighbourTiles, tilesWithin } from "./hex";
import { presenceOf } from "./reach";
import { act, boardTile, GROUND, TEAMS, teamBoard, withMap, withTeams } from "./testKit";
import type { TileIndex } from "./types";

const WIDTH = 36;
const HEIGHT = 25;
/** The player's HQ, a consumer metro on the board's row of cities. */
const HQ = boardTile(6);
/** Land that no office reaches. */
const FAR = boardTile(20, 5);

const around = (tile: TileIndex, radius: number): TileIndex[] => tilesWithin(tile, radius, WIDTH, HEIGHT);

/** The tiles where two arrays differ, by `Object.is`: so a -0 or a last-bit difference shows. */
const differing = (a: Float64Array, b: Float64Array): number[] =>
  [...a.keys()].filter((tile) => !Object.is(a[tile], b[tile]));

describe("a dev team's presence", () => {
  it("a team's presence: 0.5 on its own tile, 0.35 on the six round it, and nothing beyond", () => {
    const state = withTeams(teamBoard(GROUND), [{ companyId: 0, number: 1, tile: FAR }], GROUND);
    const team = teamPresenceOf(state.map, 0, GROUND);
    const round = neighbourTiles(FAR, 36, 25);
    expect(round).toHaveLength(6);
    expect(team[FAR]).toBe(0.5);
    for (const tile of round) expect(team[tile]).toBe(0.5 * 0.7);
    expect([...team].filter((here) => here > 0)).toHaveLength(7);
    expect([...teamPresenceOf(state.map, 3, GROUND)].every((here) => here === 0)).toBe(true);
  });

  it("two teams of one company: the highest counts, never the sum", () => {
    const next = neighbourTiles(FAR, 36, 25)[0] as TileIndex;
    const state = withTeams(
      teamBoard(GROUND),
      [
        { companyId: 0, number: 1, tile: FAR },
        { companyId: 0, number: 2, tile: next },
      ],
      GROUND,
    );
    const team = teamPresenceOf(state.map, 0, GROUND);
    const near = new Set([...around(FAR, 1), ...around(next, 1)]);
    expect(team[FAR]).toBe(0.5);
    expect(team[next]).toBe(0.5);
    for (const tile of near) if (tile !== FAR && tile !== next) expect(team[tile]).toBe(0.5 * 0.7);
    expect([...team].filter((here) => here > 0)).toHaveLength(near.size);
  });

  it("only a company's own teams give it presence", () => {
    const state = withTeams(
      teamBoard(GROUND),
      [
        { companyId: 1, number: 1, tile: FAR },
        { companyId: 3, number: 1, tile: boardTile(30, 3) },
      ],
      GROUND,
    );
    expect([...teamPresenceOf(state.map, 0, GROUND)].every((here) => here === 0)).toBe(true);
    expect(teamPresenceOf(state.map, 1, GROUND)[FAR]).toBe(0.5);
    expect(teamPresenceOf(state.map, 3, GROUND)[FAR]).toBe(0);
    expect(teamPresenceOf(state.map, 3, GROUND)[boardTile(30, 3)]).toBe(0.5);
  });

  it("at the grid's edge, only tiles of the grid", () => {
    const state = withTeams(teamBoard(GROUND), [{ companyId: 0, number: 1, tile: 0 }], GROUND);
    const team = teamPresenceOf(state.map, 0, GROUND);
    expect([...team].filter((here) => here > 0)).toHaveLength(1 + neighbourTiles(0, 36, 25).length);
    expect(team).toHaveLength(WIDTH * HEIGHT);
  });

  it("a team gives presence on water as on land", () => {
    const water = boardTile(4);
    const beside = boardTile(5);
    const state = withTeams(teamBoard(GROUND), [{ companyId: 0, number: 1, tile: beside }], GROUND);
    expect(state.map.grid.terrain[water]).toBe(0);
    expect(teamPresenceOf(state.map, 0, GROUND)[water]).toBe(0.5 * 0.7);
  });

  it("the radius: 0 is its own tile, 2 is nineteen tiles", () => {
    const own = withMap({ reach: { teamPresence: 0.5, teamRadius: 0 } }, GROUND);
    const alone = teamPresenceOf(withTeams(teamBoard(own), [{ companyId: 0, number: 1, tile: FAR }], own).map, 0, own);
    expect([...alone].filter((here) => here > 0)).toHaveLength(1);
    expect(alone[FAR]).toBe(0.5);

    const wide = withMap({ reach: { teamPresence: 0.5, teamRadius: 2 } }, GROUND);
    const team = teamPresenceOf(withTeams(teamBoard(wide), [{ companyId: 0, number: 1, tile: FAR }], wide).map, 0, wide);
    expect([...team].filter((here) => here > 0)).toHaveLength(19);
    const outer = around(FAR, 2).filter((tile) => !around(FAR, 1).includes(tile));
    expect(outer).toHaveLength(12);
    for (const tile of outer) expect(team[tile]).toBe(0.5 * 0.7 * 0.7);
  });

  it("a teamPresence of 0 or less gives none, whatever the radius", () => {
    for (const teamPresence of [0, -0.5]) {
      const config = withMap({ reach: { teamPresence, teamRadius: 2 } }, GROUND);
      const state = withTeams(teamBoard(config), [{ companyId: 0, number: 1, tile: FAR }], config);
      const team = teamPresenceOf(state.map, 0, config);
      expect(team.every((here) => here === 0)).toBe(true);
      expect(team).toHaveLength(WIDTH * HEIGHT);
    }
  });
});

describe("the ground: offices and teams together", () => {
  it("a team's presence is added to an office's", () => {
    const state = withTeams(teamBoard(GROUND), [{ companyId: 0, number: 1, tile: HQ }], GROUND);
    const ground = groundOf(state.map, 0, GROUND);
    const [one] = neighbourTiles(HQ, 36, 25) as [TileIndex];
    expect(ground.presence[HQ]).toBe(1.5);
    expect(ground.presence[one]).toBe(0.7 + 0.5 * 0.7);
    // Three hexes out is the HQ's last ring: the office's alone, the team's reach being one hex.
    const three = around(HQ, 3).find((tile) => !around(HQ, 2).includes(tile)) as TileIndex;
    expect(ground.presence[three]).toBe(0.7 * 0.7 * 0.7);
    expect(ground.team[three]).toBe(0);
    expect(differing(ground.office, presenceOf(state.map, 0, GROUND))).toEqual([]);
    expect(differing(ground.team, teamPresenceOf(state.map, 0, GROUND))).toEqual([]);
    for (let tile = 0; tile < ground.presence.length; tile++) {
      expect(ground.presence[tile]).toBe((ground.office[tile] as number) + (ground.team[tile] as number));
    }
  });

  it("a team away from every office adds its presence where no office reaches", () => {
    const state = withTeams(teamBoard(GROUND), [{ companyId: 0, number: 1, tile: FAR }], GROUND);
    const ground = groundOf(state.map, 0, GROUND);
    expect(ground.office[FAR]).toBe(0);
    expect(ground.presence[FAR]).toBe(0.5);
    for (const tile of around(FAR, 1)) {
      expect(ground.office[tile]).toBe(0);
      expect(ground.presence[tile]).toBe(ground.team[tile]);
    }
  });

  it("with teamPresence 0 the presence is the offices', bit for bit", () => {
    const state = withTeams(teamBoard(), [
      { companyId: 0, number: 1, tile: HQ },
      { companyId: 0, number: 2, tile: FAR },
      { companyId: 3, number: 1, tile: boardTile(30, 5) },
    ]);
    expect(state.map.units).toHaveLength(3);
    expect(TEAMS.map.reach.teamPresence).toBe(0);
    expect(state.companies).toHaveLength(4);
    for (const { id } of state.companies) {
      const ground = groundOf(state.map, id, TEAMS);
      expect(differing(ground.presence, presenceOf(state.map, id, TEAMS))).toEqual([]);
      expect(differing(ground.office, presenceOf(state.map, id, TEAMS))).toEqual([]);
      expect(ground.team.every((here) => here === 0)).toBe(true);
    }
  });

  it("the boost: the campaign's pull on its office's tiles, set once", () => {
    const state = act(teamBoard(GROUND), 0, { kind: "campaign", cityId: 0 }, 1, GROUND);
    expect(state.map.campaigns).toEqual([{ companyId: 0, cityId: 0 }]);
    const { pull } = GROUND.map.campaign;
    const reached = new Set(around(HQ, 3));
    const boost = campaignBoostOf(state.map, 0, GROUND);
    expect(boost).toHaveLength(WIDTH * HEIGHT);
    for (let tile = 0; tile < boost.length; tile++) expect(boost[tile]).toBe(reached.has(tile) ? pull : 1);
    for (const other of [1, 2, 3]) expect(campaignBoostOf(state.map, other, GROUND).every((here) => here === 1)).toBe(true);
    expect(groundOf(state.map, 0, GROUND).boost).toEqual(boost);

    const twice = { ...state, map: { ...state.map, campaigns: [...state.map.campaigns, ...state.map.campaigns] } };
    expect(twice.map.campaigns).toHaveLength(2);
    expect(campaignBoostOf(twice.map, 0, GROUND)).toEqual(boost);

    const nowhere = { ...state, map: { ...state.map, campaigns: [{ companyId: 0, cityId: 1 }] } };
    expect(campaignBoostOf(nowhere.map, 0, GROUND).every((here) => here === 1)).toBe(true);
  });
});
