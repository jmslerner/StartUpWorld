// The ground in the year (docs/map-career-rules.md, rulings 41 to 43): a dev team wins its company users where it
// stands, even with no office there. A tile's pool goes to the launched companies that reach it by pull x presence x
// boost, the presence an office's plus a team's; the log counts the users the teams won. Played on GROUND, the test
// numbers with dev teams on and a team's presence at 0.5, and on TEAMS, the same with the presence off.

import { describe, expect, it } from "vitest";
import type { CityBonus } from "../config";
import { defaultPlan } from "../engine/plan";
import type { Company, CompanyId, CompanyReport } from "../engine/types";
import { refreshView } from "./fog";
import { groundOf } from "./ground";
import { neighbourTiles, tilesWithin } from "./hex";
import { privateCandidates } from "./hiring";
import { bonusFactor, citiesInRange, demandReached, hasBonus, sharedCities } from "./reach";
import { boardTile, GROUND, playYear, teamMap, TEAMS, withMapCompany, withTeams } from "./testKit";
import type { TeamSpec } from "./testKit";
import type { MapAction, MapCareerState, MapYearLog, TileIndex } from "./types";
import { unitWork } from "./units";

const PLAYER = 0;
const INCUMBENT = 3;
const WIDTH = 36;
const HEIGHT = 25;
/** The player's HQ, a consumer metro. */
const HQ = boardTile(6);
/** City 1, a tech valley no office reaches. The player has not seen it. */
const VALLEY = boardTile(13);

/** A tile and the six round it (fewer at an edge). */
const roundOf = (tile: TileIndex): TileIndex[] => [tile, ...neighbourTiles(tile, WIDTH, HEIGHT)];

const company = (state: MapCareerState, id: CompanyId): Company => state.companies[id] as Company;
const usersOf = (state: MapCareerState, id: CompanyId): Uint32Array => state.map.tileUsers[id] as Uint32Array;
const heldOn = (state: MapCareerState, id: CompanyId, tiles: readonly TileIndex[]): number =>
  tiles.reduce((sum, tile) => sum + (usersOf(state, id)[tile] as number), 0);
const totalOf = (counts: ArrayLike<number>): number => Array.from(counts).reduce((sum, count) => sum + count, 0);
const pullOf = (state: MapCareerState, id: CompanyId): number => {
  const { lastPull } = company(state, id);
  if (lastPull === null) throw new Error(`company ${id} has no pull`);
  return lastPull;
};

/** A company's report in a year's log; throws for a company that had no desk. */
const reportOf = (log: MapYearLog, id: CompanyId): CompanyReport => {
  const report = log.career.companies[id];
  if (report === null || report === undefined) throw new Error(`company ${id} has no report`);
  return report;
};

/** A launched company with a product of quality 60, so that its pull is above 0. */
const launched = (state: MapCareerState, id: CompanyId): MapCareerState => withMapCompany(state, id, { quality: 60, launched: true });
const team = (companyId: CompanyId, tile: TileIndex, number = 1): TeamSpec => ({ companyId, number, tile });

/** The first test's boards: the player launched, with and without Dev team 1 on the tech valley. */
const valleyBoards = (config = GROUND) => {
  const bare = launched(teamMap(config), PLAYER);
  return { bare, placed: withTeams(bare, [team(PLAYER, VALLEY)], config) };
};

/** The player and the Incumbent launched, and the Incumbent's team on the player's HQ tile, which no office of its reaches. */
const hqBoards = () => {
  const bare = launched(launched(teamMap(GROUND), PLAYER), INCUMBENT);
  return { bare, placed: withTeams(bare, [team(INCUMBENT, HQ)], GROUND) };
};

/** Every seat launched, so that two of them have a pull and no presence anywhere. */
const everySeat = (state: MapCareerState): MapCareerState => [0, 1, 2, 3].reduce(launched, state);

/** The state with the player's fog set by hand: these tiles seen (1) where it had not seen them. */
const withSeen = (state: MapCareerState, tiles: readonly TileIndex[]): MapCareerState => {
  const fog = (state.map.fog[PLAYER] as Uint8Array).slice();
  for (const tile of tiles) if (fog[tile] === 0) fog[tile] = 1;
  return { ...state, map: { ...state.map, fog: state.map.fog.map((own, id) => (id === PLAYER ? fog : own)) } };
};

const campaign = (cityId: number): MapAction => ({ kind: "campaign", cityId });
const move = (unit: number, tile: TileIndex): MapAction => ({ kind: "moveUnit", unit, tile });

describe("dev teams in the year's market", () => {
  it("a team where no office reaches wins a pool that was unserved", () => {
    const bare = launched(teamMap(GROUND), 0);
    const placed = withTeams(bare, [{ companyId: 0, number: 1, tile: VALLEY }], GROUND);
    const without = playYear(bare, {}, 1, GROUND);
    const withTeam = playYear(placed, {}, 1, GROUND);
    const round = [VALLEY, ...neighbourTiles(VALLEY, 36, 25)];
    const gained = round.reduce((sum, tile) => sum + (withTeam.state.map.tileUsers[0] as Uint32Array)[tile], 0);
    expect(gained).toBeGreaterThan(0);
    expect(round.every((tile) => (without.state.map.tileUsers[0] as Uint32Array)[tile] === 0)).toBe(true);
    expect(without.log.map.unserved - withTeam.log.map.unserved).toBe(gained);
    // No office of the player's reaches these tiles, so every user won there is the team's.
    expect(withTeam.log.map.units?.won).toEqual([gained, 0, 0, 0]);
  });

  it("a rival's team splits a tile with an office", () => {
    const { bare, placed } = hqBoards();
    const without = playYear(bare, {}, 1, GROUND);
    const withTeam = playYear(placed, {}, 1, GROUND);
    // With no team the player wins the HQ tile's whole pool: nothing of the Incumbent's reaches it.
    const pool = usersOf(without.state, PLAYER)[HQ] as number;
    expect(pool).toBeGreaterThan(0);
    expect(usersOf(without.state, INCUMBENT)[HQ]).toBe(0);

    const player = usersOf(withTeam.state, PLAYER)[HQ] as number;
    const incumbent = usersOf(withTeam.state, INCUMBENT)[HQ] as number;
    expect(player).toBeLessThan(pool);
    expect(incumbent).toBe(pool - player);
    // The two stand as pull x 1 to pull x 0.5, to within a user.
    const [mine, theirs] = [pullOf(withTeam.state, PLAYER), pullOf(withTeam.state, INCUMBENT) * 0.5];
    expect(Math.abs(player - (pool * mine) / (mine + theirs))).toBeLessThanOrEqual(1);
    expect(Math.abs(incumbent - (pool * theirs) / (mine + theirs))).toBeLessThanOrEqual(1);
  });

  it("two rivals' teams on a city with no office split its pool, and a third company wins nothing there", () => {
    const bare = everySeat(teamMap(GROUND));
    const both = playYear(withTeams(bare, [team(PLAYER, VALLEY), team(INCUMBENT, VALLEY)], GROUND), {}, 1, GROUND);
    const alone = playYear(withTeams(bare, [team(PLAYER, VALLEY)], GROUND), {}, 1, GROUND);
    // The player's team alone wins the tile's whole pool; with the Incumbent's beside it the two share that pool.
    const pool = usersOf(alone.state, PLAYER)[VALLEY] as number;
    expect(pool).toBeGreaterThan(0);
    const player = usersOf(both.state, PLAYER)[VALLEY] as number;
    const incumbent = usersOf(both.state, INCUMBENT)[VALLEY] as number;
    expect(player + incumbent).toBe(pool);
    expect(player).toBeGreaterThan(0);
    expect(incumbent).toBeGreaterThan(0);
    const [mine, theirs] = [pullOf(both.state, PLAYER), pullOf(both.state, INCUMBENT)];
    expect(Math.abs(player - (pool * mine) / (mine + theirs))).toBeLessThanOrEqual(1);
    expect(Math.abs(incumbent - (pool * theirs) / (mine + theirs))).toBeLessThanOrEqual(1);
    // Seats 1 and 2 are launched, with a pull and no presence: they hold no user on the seven tiles, nor anywhere.
    for (const seat of [1, 2]) {
      expect(pullOf(both.state, seat)).toBeGreaterThan(0);
      expect(heldOn(both.state, seat, roundOf(VALLEY))).toBe(0);
      expect(totalOf(usersOf(both.state, seat))).toBe(0);
      expect(both.log.map.units?.won?.[seat]).toBe(0);
    }
  });

  it("users stay when the team walks on, and churn", () => {
    const { placed } = valleyBoards();
    const first = playYear(placed, {}, 1, GROUND);
    const held = usersOf(first.state, PLAYER)[VALLEY] as number;
    expect(held).toBeGreaterThan(0);

    // 1991: the team walks three hexes on, over ground the player has seen (by hand: the start did not show it).
    const there = boardTile(16);
    const next = withSeen(first.state, [13, 14, 15, 16, 17].map((col) => boardTile(col)));
    expect(heldOn(next, PLAYER, roundOf(there))).toBe(0);
    const second = playYear(next, { [PLAYER]: [move(1, there)] }, 1, GROUND);
    expect(second.state.map.units.find((unit) => unit.companyId === PLAYER)?.tile).toBe(there);

    // The users won last year stay on their tiles and churn: some are gone, none were won there.
    const after = usersOf(second.state, PLAYER);
    expect(after[VALLEY]).toBeGreaterThan(0);
    expect(after[VALLEY]).toBeLessThan(held);
    for (const tile of roundOf(VALLEY)) expect(after[tile]).toBeLessThanOrEqual(usersOf(first.state, PLAYER)[tile] as number);
    // The log counts what the team won round its new tile, which no office reaches: the users now standing there.
    const wonThere = heldOn(second.state, PLAYER, roundOf(there));
    expect(wonThere).toBeGreaterThan(0);
    expect(second.log.map.units?.won?.[PLAYER]).toBe(wonThere);
  });

  it("a company that is not launched wins nothing with a team", () => {
    const board = teamMap(GROUND);
    expect(company(board, PLAYER).launched).toBe(false);
    // Left to its default plan the player's three people launch its product in 1990 and it competes that same year. So
    // they all go to Growth: the team's own work, 2 at the tech valley, cannot reach the launch (quality 10).
    const { price, hireLimit } = defaultPlan(company(board, PLAYER));
    const growth: MapAction = { kind: "settings", allocation: { product: 0, growth: company(board, PLAYER).headcount, recruiting: 0 }, marketing: 0, price, layoffs: 0, hireLimit };
    const without = playYear(board, { [PLAYER]: [growth] }, 1, GROUND);
    const withTeam = playYear(withTeams(board, [team(PLAYER, VALLEY)], GROUND), { [PLAYER]: [growth] }, 1, GROUND);
    expect(reportOf(withTeam.log, PLAYER).work.product).toBeGreaterThan(0);
    expect(reportOf(withTeam.log, PLAYER).quality.end).toBeGreaterThan(reportOf(without.log, PLAYER).quality.end);
    expect(company(withTeam.state, PLAYER).launched).toBe(false);
    expect(totalOf(usersOf(withTeam.state, PLAYER))).toBe(0);
    // Nobody else's year is moved by it: the Incumbent, which launches on its own, wins what it won with no team.
    expect(totalOf(usersOf(withTeam.state, INCUMBENT))).toBeGreaterThan(0);
    expect(usersOf(withTeam.state, INCUMBENT)).toEqual(usersOf(without.state, INCUMBENT));
    expect(withTeam.log.map.units?.won).toEqual([0, 0, 0, 0]);
    expect(withTeam.log.map.unserved).toBe(without.log.map.unserved);
  });

  it("a campaign lifts a team's presence only on that office's tiles", () => {
    const base = launched(launched(teamMap(GROUND), PLAYER), INCUMBENT);
    const placed = withTeams(base, [team(PLAYER, boardTile(9))], GROUND);
    const plain = playYear(placed, {}, 1, GROUND);
    const lifted = playYear(placed, { [PLAYER]: [campaign(0)] }, 1, GROUND);
    // Three hexes from the HQ, the tile is its reach's edge: the campaign's boost lifts the team's presence there too.
    const edge = boardTile(9);
    expect(usersOf(plain.state, PLAYER)[edge]).toBeGreaterThan(0);
    expect(usersOf(lifted.state, PLAYER)[edge]).toBeGreaterThan(usersOf(plain.state, PLAYER)[edge] as number);
    // One tile on, the HQ does not reach it: only the team's presence is there, and no boost lifts it.
    const beyond = boardTile(10);
    expect(groundOf(placed.map, PLAYER, GROUND).office[beyond]).toBe(0);
    expect(usersOf(plain.state, PLAYER)[beyond]).toBeGreaterThan(0);
    expect(usersOf(lifted.state, PLAYER)[beyond]).toBe(usersOf(plain.state, PLAYER)[beyond]);
  });

  it("the log's count is the team's share of each tile, rounded once", () => {
    // The player opens with no user, so what stands on a tile at the year's end was won there this year. The team's
    // share of a tile is its presence over the whole presence there; the log's count is the sum of those shares
    // over the team's seven tiles, rounded once. `each` is the same sum with every tile rounded alone.
    const shares = (placed: MapCareerState, state: MapCareerState, tile: TileIndex): { once: number; each: number } => {
      const ground = groundOf(placed.map, PLAYER, GROUND);
      const parts = roundOf(tile).map((here) => ((usersOf(state, PLAYER)[here] as number) * (ground.team[here] as number)) / ((ground.office[here] as number) + (ground.team[here] as number)));
      return { once: Math.round(parts.reduce((sum, part) => sum + part, 0)), each: parts.reduce((sum, part) => sum + Math.round(part), 0) };
    };

    // The year of "a rival's team splits a tile", with the player's own team one hex from its HQ.
    const { bare } = hqBoards();
    const own = boardTile(7);
    const placed = withTeams(bare, [team(PLAYER, own), team(INCUMBENT, HQ)], GROUND);
    const { state, log } = playYear(placed, {}, 1, GROUND);
    const split = shares(placed, state, own);
    expect(log.map.units?.won?.[PLAYER]).toBe(split.once);
    // The team's share is a part of the users on its seven tiles: the HQ's presence won the rest of them.
    expect(split.once).toBeGreaterThan(0);
    expect(split.once).toBeLessThan(heldOn(state, PLAYER, roundOf(own)));
    // The HQ's tile is under the player's team and the Incumbent's too: neither count is the whole of what is there.
    const ground = groundOf(placed.map, PLAYER, GROUND);
    expect(ground.team[HQ]).toBeGreaterThan(0);
    expect(ground.office[HQ]).toBe(1);

    // The Incumbent's team is counted the same way, and no more than the Incumbent won (it opens with users of its own).
    const rival = log.map.units?.won?.[INCUMBENT] as number;
    expect(rival).toBeGreaterThan(0);
    expect(rival).toBeLessThanOrEqual(reportOf(log, INCUMBENT).users.won);
    expect(log.map.units?.won).toEqual([split.once, 0, 0, rival]);

    // Rounded once, not tile by tile: the same team in a year with no rival's team, whose tiles' shares round to
    // another whole number one by one.
    const alone = playYear(withTeams(bare, [team(PLAYER, own)], GROUND), {}, 1, GROUND);
    const parts = shares(withTeams(bare, [team(PLAYER, own)], GROUND), alone.state, own);
    expect(parts.each).not.toBe(parts.once);
    expect(alone.log.map.units?.won?.[PLAYER]).toBe(parts.once);
  });

  it("no count with the ground off, and no block with no team", () => {
    const { placed } = valleyBoards(TEAMS);
    const off = playYear(placed, {}, 1, TEAMS);
    expect("won" in (off.log.map.units ?? {})).toBe(false);
    expect(Object.keys(off.log.map.units ?? {})).toEqual(["work", "upkeep", "hired"]);
    // The ground off, the team's tiles are nobody's: its company wins nothing there.
    expect(heldOn(off.state, PLAYER, roundOf(VALLEY))).toBe(0);

    const { bare } = valleyBoards();
    const none = playYear(bare, {}, 1, GROUND);
    expect("units" in none.log.map).toBe(false);
  });

  it("a team keeps its Product work: the ground changes none of it", () => {
    const { placed } = valleyBoards();
    const onGround = playYear(placed, {}, 1, GROUND);
    const onTeams = playYear(placed, {}, 1, TEAMS);
    expect(onGround.log.map.units?.work).toEqual(onTeams.log.map.units?.work);
    expect(onGround.log.map.units?.work[PLAYER]).toBeGreaterThan(0);
    expect(reportOf(onGround.log, PLAYER).work.product).toBe(reportOf(onTeams.log, PLAYER).work.product);
    expect(unitWork(placed.map, PLAYER, GROUND)).toBe(unitWork(placed.map, PLAYER, TEAMS));
  });

  it("a team gives no reach, no view and no city bonus: only the split reads it", () => {
    const { bare, placed } = valleyBoards();
    const same = (read: (state: MapCareerState) => unknown): void => expect(read(placed)).toEqual(read(bare));
    same((state) => demandReached(state.map, PLAYER, GROUND));
    same((state) => citiesInRange(state.map, PLAYER, GROUND.map.offices.expansionRange));
    same((state) => sharedCities(state.map, PLAYER, INCUMBENT));
    const bonuses: CityBonus[] = ["none", "productWork", "valuation", "research", "compute"];
    // The tech valley holds the team: its bonus is still the offices' alone.
    expect(hasBonus(placed.map, PLAYER, "productWork", GROUND)).toBe(false);
    for (const bonus of bonuses) {
      same((state) => hasBonus(state.map, PLAYER, bonus, GROUND));
      same((state) => bonusFactor(state.map, PLAYER, bonus, GROUND));
    }
    same((state) => privateCandidates(state, PLAYER, GROUND));

    // The fog row: the team sees as it always did (ruling 35), and its presence adds no view of its own. The row is
    // the same with the presence on and off, and off the team's sight it is the same with no team.
    const view = refreshView(placed.map, PLAYER, GROUND).fog[PLAYER] as Uint8Array;
    expect(view).toEqual(refreshView(placed.map, PLAYER, TEAMS).fog[PLAYER]);
    const bareView = refreshView(bare.map, PLAYER, GROUND).fog[PLAYER] as Uint8Array;
    const sight = new Set(tilesWithin(VALLEY, GROUND.map.units.sight, WIDTH, HEIGHT));
    expect(sight.size).toBeGreaterThan(roundOf(VALLEY).length);
    for (let tile = 0; tile < view.length; tile++) if (!sight.has(tile)) expect(view[tile], `tile ${tile}`).toBe(bareView[tile]);

    // Only the presence differs.
    const [withTeam, without] = [groundOf(placed.map, PLAYER, GROUND), groundOf(bare.map, PLAYER, GROUND)];
    expect(withTeam.presence).not.toEqual(without.presence);
    expect(withTeam.office).toEqual(without.office);
    expect(withTeam.boost).toEqual(without.boost);
  });

  it("users are the tiles' sum, for every company, after each of these years", () => {
    const { bare: valley, placed: valleyPlaced } = valleyBoards();
    const { bare: hq, placed: hqPlaced } = hqBoards();
    const crowd = withTeams(everySeat(teamMap(GROUND)), [team(PLAYER, VALLEY), team(INCUMBENT, VALLEY), team(PLAYER, boardTile(7), 2)], GROUND);
    const years = [
      playYear(valley, {}, 1, GROUND),
      playYear(valleyPlaced, {}, 1, GROUND),
      playYear(valleyPlaced, {}, 1, TEAMS),
      playYear(hq, {}, 1, GROUND),
      playYear(hqPlaced, {}, 1, GROUND),
      playYear(crowd, {}, 1, GROUND),
      playYear(withTeams(launched(launched(teamMap(GROUND), PLAYER), INCUMBENT), [team(PLAYER, boardTile(9))], GROUND), { [PLAYER]: [campaign(0)] }, 1, GROUND),
    ];
    // And a second year, after the team has walked on.
    const second = playYear(withSeen(years[1]?.state as MapCareerState, [13, 14, 15, 16].map((col) => boardTile(col))), { [PLAYER]: [move(1, boardTile(16))] }, 1, GROUND);
    for (const { state } of [...years, second]) {
      for (const { id, users } of state.companies) expect(totalOf(usersOf(state, id)), `company ${id}`).toBe(users);
    }
    expect(years.some(({ state }) => company(state, PLAYER).users > 0)).toBe(true);
  });
});
