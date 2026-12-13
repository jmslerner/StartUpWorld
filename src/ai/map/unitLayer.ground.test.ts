// The bots' unit step weighs the ground (docs/map-career-rules.md, ruling 44): a place's worth to a dev team is its
// work there plus what the ground there is worth, from one estimate of the market a move. These tests take the choices
// one at a time on testKit's boards: teamBoard, with the player's HQ in the consumer metro on column 6, the tech
// valley on column 13 and the Incumbent's branch in the finance hub on column 9. They run on GROUND, the teams' numbers
// with a team's presence on, and on `G`, which makes the bots weigh the ground as well.

import { describe, expect, it } from "vitest";
import type { CompanyId } from "../../engine/types";
import { refreshView } from "../../map/fog";
import { neighbourTiles } from "../../map/hex";
import type { MarketEstimate } from "../../map/project";
import { act, boardTile, GROUND, teamBoard, TEAMS, withMap, withMapCompany, withTeams } from "../../map/testKit";
import type { TeamSpec } from "../../map/testKit";
import type { MapAction, MapCareerState, TileIndex } from "../../map/types";
import { yearNewUsers } from "../../map/money";
import { presenceOf } from "../../map/reach";
import { disbandChoice, groundGain, groundMarket, hireChoice, walkChoice } from "./unitLayer";
import type { UnitPolicy } from "./unitLayer";

const PLAYER = 0;
const INCUMBENT = 3;
const HQ = boardTile(6);
const VALLEY = boardTile(13);
const HUB = boardTile(9);
const HILLS = boardTile(8);
const WIDTH = 36;
const HEIGHT = 25;
const LAST_YEAR = 49;

/** The bots weigh the ground, 25 to a whole year's new users won. */
const G = withMap({ cpu: { teamGround: 25 } }, GROUND);
/** So high a weight that the ground decides every choice it can tell apart. */
const HEAVY = withMap({ cpu: { teamGround: 1_000_000 } }, GROUND);

/** A policy that asks no runway and never disbands, so that only the count and the place decide. */
const FREE: UnitPolicy = { most: 2, runway: null, disbandBelow: null };

const hire = (cityId: number): MapAction => ({ kind: "hireUnit", unitKind: "devTeam", cityId });
const scout = (tile: TileIndex): MapAction => ({ kind: "scout", tile });
const open = (cityId: number): MapAction => ({ kind: "openOffice", cityId });
const campaign = (cityId: number): MapAction => ({ kind: "campaign", cityId });

/** The state after each of these actions of one company, in this order, on G. */
const after = (state: MapCareerState, id: CompanyId, ...actions: readonly MapAction[]): MapCareerState =>
  actions.reduce((next, action) => act(next, id, action, 1, G), state);

/** The player's fog set by hand to 1, seen and in view nowhere, on every tile. */
const seen = (state: MapCareerState): MapCareerState => ({
  ...state,
  map: { ...state.map, fog: state.map.fog.map((own, id) => (id === PLAYER ? new Uint8Array(own.length).fill(1) : own)) },
});

/** The state with one company's fog replaced on one tile. */
const withFogAt = (state: MapCareerState, id: CompanyId, tile: TileIndex, value: 0 | 1 | 2): MapCareerState => {
  const fog = (state.map.fog[id] as Uint8Array).slice();
  fog[tile] = value;
  return { ...state, map: { ...state.map, fog: state.map.fog.map((own, owner) => (owner === id ? fog : own)) } };
};

/** The company has launched and sold last year: it has a product and a pull. */
const selling = (state: MapCareerState, id: CompanyId, pull: number): MapCareerState =>
  withMapCompany(state, id, { quality: 60, launched: true, lastPull: pull });

/** The state with the company's view worked out from its offices and its teams, as a year opens it. */
const viewed = (state: MapCareerState, id: CompanyId, config = G): MapCareerState => ({ ...state, map: refreshView(state.map, id, config) });

/** A team of the player's: team 1 unless another number is given. */
const team = (tile: TileIndex, number = 1, more: Partial<TeamSpec> = {}): TeamSpec => ({ companyId: PLAYER, number, tile, ...more });
const rival = (tile: TileIndex, number = 1): TeamSpec => ({ companyId: INCUMBENT, number, tile });

/** This many of one company's teams on one tile, numbered from 1. */
const crowd = (companyId: CompanyId, tile: TileIndex, count: number): TeamSpec[] =>
  Array.from({ length: count }, (_, at) => ({ companyId, number: at + 1, tile }));

/** A tile and the six round it. */
const around = (tile: TileIndex): TileIndex[] => [tile, ...neighbourTiles(tile, WIDTH, HEIGHT)];

/** The users a market holds on these tiles: the year's new users and those waiting, and the rivals' expected churn. */
const poolOf = (market: MarketEstimate, tiles: readonly TileIndex[]): number =>
  tiles.reduce((sum, tile) => sum + (market.base[tile] as number) + (market.rivalChurn[tile] as number), 0);

const marketOf = (state: MapCareerState, id: CompanyId = PLAYER, config = G): MarketEstimate => groundMarket(state, id, config) as MarketEstimate;

/** The player's HQ and a branch in the tech valley, scouted and opened: the HQ's city 0, the valley's city 1. */
const branched = (): MapCareerState => after(teamBoard(G), PLAYER, scout(VALLEY), open(1));

describe("the ground a team would win", () => {
  it("the ground a team would win: nothing before launch, the whole pool where nobody else reaches", () => {
    const board = seen(teamBoard(G));
    const market = groundMarket(board, 0, G) as MarketEstimate;
    expect(groundGain(board, 0, VALLEY, market, null, G)).toBe(0); // not launched: no pull
    const live = selling(board, 0, 10);
    const pool = [VALLEY, ...neighbourTiles(VALLEY, 36, 25)].reduce((sum, tile) => sum + market.base[tile] + market.rivalChurn[tile], 0);
    expect(pool).toBeGreaterThan(0);
    expect(groundGain(live, 0, VALLEY, groundMarket(live, 0, G) as MarketEstimate, null, G)).toBeCloseTo(pool, 6);
  });

  it("a company whose last pull was 0 wins nothing either, and one that never had a pull", () => {
    const board = seen(teamBoard(G));
    const market = marketOf(board);
    expect(groundGain(withMapCompany(board, PLAYER, { launched: true, lastPull: 0 }), PLAYER, VALLEY, market, null, G)).toBe(0);
    expect(groundGain(withMapCompany(board, PLAYER, { launched: true, lastPull: null }), PLAYER, VALLEY, market, null, G)).toBe(0);
  });

  it("only ground the company has seen counts", () => {
    const live = selling(seen(teamBoard(G)), PLAYER, 10);
    const market = marketOf(live);
    const edge = neighbourTiles(VALLEY, WIDTH, HEIGHT)[2] as TileIndex;
    const whole = groundGain(live, PLAYER, VALLEY, market, null, G);
    const less = groundGain(withFogAt(live, PLAYER, edge, 0), PLAYER, VALLEY, market, null, G);
    expect((market.base[edge] as number) + (market.rivalChurn[edge] as number)).toBeGreaterThan(0);
    expect(less).toBeCloseTo(whole - poolOf(market, [edge]), 6);
    // Seen or in view is the same: a tile in view counts too.
    expect(groundGain(withFogAt(live, PLAYER, edge, 2), PLAYER, VALLEY, market, null, G)).toBeCloseTo(whole, 6);
    // And a tile no team stands within reach of adds nothing: the radius is 1.
    expect(groundGain(withFogAt(live, PLAYER, boardTile(16), 0), PLAYER, VALLEY, market, null, G)).toBe(whole);
  });

  it("beside an office the gain is the extra share", () => {
    // Both companies selling, the player's team weighed on the hills: its HQ reaches it, 2 hexes off, and so does the
    // Incumbent's branch in the finance hub, 1 hex off.
    const both = selling(selling(seen(teamBoard(G)), PLAYER, 10), INCUMBENT, 10);
    const market = marketOf(both);
    const tiles = around(HILLS);
    const gain = groundGain(both, PLAYER, HILLS, market, null, G);
    expect(gain).toBeGreaterThan(0);
    expect(gain).toBeLessThan(poolOf(market, tiles));
    expect(tiles.some((tile) => (market.rivalWeight[tile] as number) > 0)).toBe(true);

    // On a board with no rival in sight, the gain on the HQ's own tile is 0: the office already takes those pools whole.
    const alone = selling(seen(teamBoard(G, false)), PLAYER, 10);
    const aloneMarket = marketOf(alone);
    expect(poolOf(aloneMarket, around(HQ))).toBeGreaterThan(0);
    expect(groundGain(alone, PLAYER, HQ, aloneMarket, null, G)).toBe(0);
    // A rival's office over some of those tiles makes them worth taking.
    expect(groundGain(both, PLAYER, HQ, market, null, G)).toBeGreaterThan(0);
  });

  it("the gain is the share with the team over the share without it, worked by hand on one tile", () => {
    // A team's reach of 0 hexes: only the tile it stands on. The hills, where the HQ's presence is 0.7² = 0.49 and the
    // Incumbent's branch has 0.7.
    const one = withMap({ cpu: { teamGround: 25 }, reach: { teamRadius: 0 } }, GROUND);
    const both = selling(selling(teamBoard(one), PLAYER, 10), INCUMBENT, 10);
    const market = marketOf(both, PLAYER, one);
    // The hills are in the player's view, so the Incumbent's users there are seen, and the pool holds their churn.
    expect((both.map.fog[PLAYER] as Uint8Array)[HILLS]).toBe(2);
    expect(market.rivalChurn[HILLS]).toBeGreaterThan(0);
    const office = presenceOf(both.map, PLAYER, one)[HILLS] as number;
    expect(office).toBeCloseTo(0.49, 12);
    const rivalWeight = market.rivalWeight[HILLS] as number;
    expect(rivalWeight).toBeGreaterThan(0);
    const pool = (market.base[HILLS] as number) + (market.rivalChurn[HILLS] as number);
    const share = (weight: number): number => weight / (weight + rivalWeight);
    expect(groundGain(both, PLAYER, HILLS, market, null, one)).toBeCloseTo(pool * (share(10 * (office + 0.5)) - share(10 * office)), 9);

    // A campaign in the HQ's city lifts both shares: pull 1.5 on the tiles that office reaches.
    const lifted = after(both, PLAYER, campaign(0));
    const boost = one.map.campaign.pull;
    const liftedMarket = marketOf(lifted, PLAYER, one);
    expect(groundGain(lifted, PLAYER, HILLS, liftedMarket, null, one)).toBeCloseTo(
      pool * (share(10 * (office + 0.5) * boost) - share(10 * office * boost)),
      9,
    );
    // The boost is set where the office reaches and nowhere else: the valley, once seen, is the whole pool, boost or no.
    const far = groundGain(withFogAt(lifted, PLAYER, VALLEY, 1), PLAYER, VALLEY, liftedMarket, null, one);
    expect(far).toBeCloseTo((liftedMarket.base[VALLEY] as number) + (liftedMarket.rivalChurn[VALLEY] as number), 6);
  });

  it("a second team where one stands gains nothing there; the team itself, left out, gains", () => {
    const board = withTeams(selling(seen(teamBoard(G)), PLAYER, 10), [team(VALLEY)], G);
    const market = marketOf(board);
    expect(groundGain(board, PLAYER, VALLEY, market, null, G)).toBe(0);
    // Left out of both sides, team 1 is the only one there is: the whole pool, as nobody else reaches it.
    expect(groundGain(board, PLAYER, VALLEY, market, 1, G)).toBeCloseTo(poolOf(market, around(VALLEY)), 6);
    // A team beside it overlaps it on some tiles and adds the rest: the gain is under the pool, over 0.
    const beside = groundGain(board, PLAYER, boardTile(14), market, null, G);
    expect(beside).toBeGreaterThan(0);
    expect(beside).toBeLessThan(poolOf(market, around(boardTile(14))));
    // Leaving out a team that is not there changes nothing.
    expect(groundGain(board, PLAYER, VALLEY, market, 7, G)).toBe(0);
    // A rival's team on the tile does not count among the company's own.
    const crowded = withTeams(board, [rival(VALLEY)], G);
    expect(groundGain(crowded, PLAYER, VALLEY, market, null, G)).toBe(0);
  });

  it("where the tiles are contested too, a second team adds nothing to the first, and a team beside it adds the rest", () => {
    // Both selling; the player's team on the hills, which its HQ and the Incumbent's branch both reach.
    const both = selling(selling(seen(teamBoard(G)), PLAYER, 10), INCUMBENT, 10);
    const stands = withTeams(both, [team(HILLS)], G);
    const market = marketOf(stands);
    const alone = groundGain(both, PLAYER, HILLS, market, null, G);
    expect(alone).toBeGreaterThan(0);
    // With one there, another on the same tile wins none of it: presence counts the highest of a company's teams.
    expect(groundGain(stands, PLAYER, HILLS, market, null, G)).toBe(0);
    // Left out, the team is what the one there would win.
    expect(groundGain(stands, PLAYER, HILLS, market, 1, G)).toBeCloseTo(alone, 9);
    // A team beside it adds on the tiles only it reaches, and less than it would win with no team there.
    const next = boardTile(9, 11);
    const beside = groundGain(stands, PLAYER, next, market, null, G);
    expect(beside).toBeGreaterThanOrEqual(0);
    expect(beside).toBeLessThanOrEqual(groundGain(both, PLAYER, next, market, null, G));
  });

  it("no estimate with a switch off", () => {
    const board = teamBoard(G);
    expect(groundMarket(board, PLAYER, G)).not.toBeNull();
    // The weight is 0: GROUND is the last build's step with a team's presence in the year.
    expect(groundMarket(board, PLAYER, GROUND)).toBeNull();
    expect(groundMarket(board, PLAYER, withMap({ reach: { teamPresence: 0 } }, G))).toBeNull();
    // No team can stand: the map with teams off.
    expect(groundMarket(board, PLAYER, withMap({ units: { cap: { ...G.map.units.cap, max: 0 } } }, G))).toBeNull();
    expect(groundMarket(board, PLAYER, TEAMS)).toBeNull();
  });

  it("a rival's team seen only through the company's own team is not in the estimate", () => {
    // The player's team on column 10, the Incumbent's on column 12: in the team's sight (2 hexes) and 6 hexes from the
    // HQ, which reaches 3. The Incumbent is selling, so that a team of its would weigh on the tiles it reaches.
    const start = selling(selling(teamBoard(G), PLAYER, 10), INCUMBENT, 10);
    const stands = viewed(withTeams(start, [team(boardTile(10))], G), PLAYER);
    const far = boardTile(12);
    expect((stands.map.fog[PLAYER] as Uint8Array)[far]).toBe(2);
    expect(presenceOf(stands.map, PLAYER, G)[far]).toBe(0);
    const withRival = withTeams(stands, [rival(far)], G);
    // In the player's view the team is there, and the estimate leaves it out: it is the one without that team.
    expect(withRival.map.units.some((unit) => unit.companyId === INCUMBENT)).toBe(true);
    expect(groundMarket(withRival, PLAYER, G)).toEqual(groundMarket(stands, PLAYER, G));

    // On a tile the HQ reaches, in view, the same team weighs on the estimate: rivalWeight there is higher with it.
    const home = withTeams(stands, [rival(boardTile(7))], G);
    expect((home.map.fog[PLAYER] as Uint8Array)[boardTile(7)]).toBe(2);
    expect(presenceOf(home.map, PLAYER, G)[boardTile(7)]).toBeGreaterThan(0);
    const withTeam = marketOf(home);
    const without = marketOf(stands);
    expect(withTeam.rivalWeight[boardTile(7)]).toBeGreaterThan(without.rivalWeight[boardTile(7)] as number);
    // Where it stands, 1 hex off it too: a team gives presence on the six round it.
    expect(withTeam.rivalWeight[boardTile(7, 11)]).toBeGreaterThanOrEqual(without.rivalWeight[boardTile(7, 11)] as number);
    // Out of the player's view, the same team on the same tile weighs nothing.
    const hidden = marketOf(withFogAt(home, PLAYER, boardTile(7), 1));
    expect(hidden.rivalWeight).toEqual(without.rivalWeight);
  });
});

describe("where the ground sends a bot's team", () => {
  it("a hire weighs the ground beside the work", () => {
    // The player selling, its HQ in the consumer metro and a branch in the tech valley, where a new team works at × 2
    // against the HQ's × 1. The Incumbent is selling too, so that its branch in the finance hub contests the HQ's tiles.
    const board = selling(selling(branched(), PLAYER, 10), INCUMBENT, 10);
    // On GROUND the weight is 0 and the work decides: the tech valley, as the last build's hire does.
    expect(hireChoice(board, PLAYER, FREE, GROUND)).toEqual(hire(1));
    expect(hireChoice(board, PLAYER, FREE, TEAMS)).toEqual(hire(1));

    const market = marketOf(board, PLAYER, HEAVY);
    const hq = groundGain(board, PLAYER, HQ, market, null, HEAVY);
    const valley = groundGain(board, PLAYER, VALLEY, market, null, HEAVY);
    // The branch in the valley takes its pool whole; the HQ's tiles are contested, so a team there wins a share of them.
    expect(valley).toBe(0);
    expect(hq).toBeGreaterThan(valley);
    const larger = hq > valley ? 0 : 1;
    expect(larger).toBe(0);
    // With the weight so high that the ground decides, the hire goes to the city whose gain is larger: the HQ's.
    expect(hireChoice(board, PLAYER, FREE, HEAVY)).toEqual(hire(larger));
    // At the weight the game plays with, 25, the work still decides here: a share of a few tiles is under a year's work.
    expect(hireChoice(board, PLAYER, FREE, G)).toEqual(hire(1));
  });

  it("a walk weighs the ground at a city against the work there", () => {
    // A team on the HQ's tile, with one of the Incumbent's, the tech valley seen and held by a branch of the player's.
    // The finance hub is not seen, so the valley is the one city to walk to. On GROUND the valley's work (47 × 2 + 2 ×
    // 0.5 over 49 × 0.75, for two teams share the HQ's tile) sends the team off.
    const board = contested();
    const toValley = walkChoice(board, PLAYER, 1, GROUND);
    expect(toValley).not.toBeNull();
    expect(walkChoice(board, PLAYER, 1, TEAMS)).toEqual(toValley);
    expect(toValley).toMatchObject({ kind: "moveUnit", unit: 1 });

    // With the weight so high that the ground decides, and the HQ's pool the larger (the rival's team there leaves a
    // share to win; the branch holds the valley's pool whole already), it stays.
    const market = marketOf(board, PLAYER, HEAVY);
    const stay = groundGain(board, PLAYER, HQ, market, 1, HEAVY);
    const go = groundGain(board, PLAYER, VALLEY, market, 1, HEAVY);
    expect(go).toBe(0);
    expect(stay).toBeGreaterThan(go);
    expect(walkChoice(board, PLAYER, 1, HEAVY)).toBeNull();
    // The game's own weight lets the work decide here, as for a hire.
    expect(walkChoice(board, PLAYER, 1, G)).toEqual(toValley);
  });

  it("where nobody serves a pool, a team walks to it, and one that stands there stays", () => {
    // The other way round: with no branch in the valley, the whole of its pool is for the taking, and the ground adds
    // to its work. A team on the HQ's tile walks there on GROUND already; on HEAVY it still does.
    const board = selling(withTeams(seen(teamBoard(G)), [team(HQ, 1, { hiredTurn: 0 })], G), PLAYER, 10);
    const toValley = walkChoice(board, PLAYER, 1, GROUND);
    expect(toValley).not.toBeNull();
    expect(walkChoice(board, PLAYER, 1, HEAVY)).toEqual(toValley);
    // A team already standing in the valley stays there.
    const there = selling(withTeams(seen(teamBoard(G)), [team(VALLEY, 1, { hiredTurn: 0 })], G), PLAYER, 10);
    expect(walkChoice(there, PLAYER, 1, HEAVY)).toBeNull();
  });

  it("a year with no new users weighs work alone", () => {
    // `newUsersScale` 0: the year has no new users to win, and the ground is worth 0 and is not divided by it.
    const none = withMap({ market: { newUsersScale: 0 }, cpu: { teamGround: 1_000_000 } }, GROUND);
    const board = selling(selling(branched(), PLAYER, 10), INCUMBENT, 10);
    expect(yearNewUsers(board, none)).toBe(0);
    expect(hireChoice(board, PLAYER, FREE, none)).toEqual(hire(1));
    const home = withTeams(board, [team(HQ, 1, { hiredTurn: 0 })], G);
    expect(walkChoice(home, PLAYER, 1, none)).toEqual(walkChoice(home, PLAYER, 1, GROUND));
  });
});

/**
 * The player's HQ and a branch in the tech valley, both selling with the Incumbent, and a team of each on the HQ's
 * tile; the finance hub not seen, so that the valley is the one other city a team of the player's can walk to.
 */
function contested(): MapCareerState {
  const hubless = withFogAt(after(teamBoard(G, false), PLAYER, scout(VALLEY), open(1)), PLAYER, HUB, 0);
  return selling(selling(withTeams(hubless, [team(HQ, 1, { hiredTurn: 0 }), rival(HQ)], G), PLAYER, 10), INCUMBENT, 10);
}

/** A dozen boards of the tests above, for the player's choices under different weights. */
const boards = (): MapCareerState[] => {
  const live = (state: MapCareerState): MapCareerState => selling(state, PLAYER, 10);
  const both = (state: MapCareerState): MapCareerState => selling(live(state), INCUMBENT, 10);
  const base = seen(teamBoard(G));
  const held = (...teams: TeamSpec[]): MapCareerState => withTeams(base, teams, G);
  return [
    held(team(HQ, 1, { hiredTurn: 0 })),
    live(held(team(HQ, 1, { hiredTurn: 0 }))),
    live(held(team(VALLEY, 1, { hiredTurn: 0 }))),
    both(held(team(HUB, 1, { hiredTurn: 0 }))),
    both(held(team(HQ, 1, { hiredTurn: 0 }), team(HILLS, 2, { hiredTurn: 0 }))),
    live({ ...held(team(HQ, 1, { hiredTurn: 0 })), turn: LAST_YEAR }),
    both(withTeams(branched(), [team(HQ, 1, { hiredTurn: 0 })], G)),
    both(withTeams(seen(branched()), [team(HQ, 1, { hiredTurn: 0 }), rival(VALLEY)], G)),
    live(withTeams(base, [team(HQ, 1, { hiredTurn: 0 }), ...crowd(INCUMBENT, VALLEY, 3)], G)),
    live(held(team(HILLS, 1, { hiredTurn: 0 }))),
    live(base),
    both(branched()),
    contested(),
    live(held(team(HQ, 1, { hiredTurn: 0, movesLeft: 1 }))),
    live(held(team(boardTile(30), 1, { hiredTurn: 0 }))),
  ];
};

describe("with the weight at 0, and with an estimate handed in", () => {
  it("with the weight at 0 the choices are the last build's", () => {
    const states = boards();
    expect(states.length).toBeGreaterThanOrEqual(12);
    let ground = 0;
    for (const [at, state] of states.entries()) {
      const where = `board ${at}`;
      const policy: UnitPolicy = { most: 2, runway: null, disbandBelow: 1_000 };
      expect(disbandChoice(state, PLAYER, policy, GROUND), where).toEqual(disbandChoice(state, PLAYER, policy, TEAMS));
      expect(hireChoice(state, PLAYER, FREE, GROUND), where).toEqual(hireChoice(state, PLAYER, FREE, TEAMS));
      for (const unit of [1, 2]) expect(walkChoice(state, PLAYER, unit, GROUND), where).toEqual(walkChoice(state, PLAYER, unit, TEAMS));
      // The weight on does move some of them, so the comparison is not between two copies of one thing.
      if (JSON.stringify(walkChoice(state, PLAYER, 1, HEAVY)) !== JSON.stringify(walkChoice(state, PLAYER, 1, TEAMS))) ground += 1;
      if (JSON.stringify(hireChoice(state, PLAYER, FREE, HEAVY)) !== JSON.stringify(hireChoice(state, PLAYER, FREE, TEAMS))) ground += 1;
    }
    expect(ground).toBeGreaterThan(0);
  });

  it("handed an estimate, a choice is the one it makes alone", () => {
    for (const [at, state] of boards().entries()) {
      for (const config of [G, HEAVY]) {
        const where = `board ${at}`;
        const market = groundMarket(state, PLAYER, config);
        expect(market, where).not.toBeNull();
        expect(hireChoice(state, PLAYER, FREE, config, market), where).toEqual(hireChoice(state, PLAYER, FREE, config));
        for (const unit of [1, 2]) expect(walkChoice(state, PLAYER, unit, config, market), where).toEqual(walkChoice(state, PLAYER, unit, config));
        // `null` is no estimate: work alone, the choice with the weight at 0.
        expect(hireChoice(state, PLAYER, FREE, config, null), where).toEqual(hireChoice(state, PLAYER, FREE, TEAMS));
        for (const unit of [1, 2]) expect(walkChoice(state, PLAYER, unit, config, null), where).toEqual(walkChoice(state, PLAYER, unit, TEAMS));
      }
    }
  });
});

describe("the ground and the fog", () => {
  it("what the company cannot see changes nothing", () => {
    // The player has scouted round the tech valley, which it has seen and does not have in view, and opened a branch
    // in the finance hub. It holds one team at its HQ, from an earlier year, and sells.
    const seenOnly = selling(
      withMapCompany(
        withTeams(after(teamBoard(G), PLAYER, scout(VALLEY), open(3)), [team(HQ, 1, { hiredTurn: 0 })], G),
        PLAYER,
        { cash: 250_000 },
      ),
      PLAYER,
      10,
    );
    expect((seenOnly.map.fog[PLAYER] as Uint8Array)[VALLEY]).toBe(1);
    expect((seenOnly.map.fog[PLAYER] as Uint8Array)[boardTile(30)]).toBe(0);
    // Hidden from it: three of the Incumbent's teams on the tech valley and a fourth at the Incumbent's HQ; and that
    // HQ's city, which it has never seen, a tech valley too.
    const rivals = [...crowd(INCUMBENT, VALLEY, 3), rival(boardTile(30), 4)];
    const hidden: MapCareerState = {
      ...withTeams(seenOnly, rivals, G),
      map: {
        ...withTeams(seenOnly, rivals, G).map,
        cities: seenOnly.map.cities.map((city) => (city.id === 2 ? { ...city, type: "techValley" as const } : city)),
      },
    };
    const careful: UnitPolicy = { most: 2, runway: 1, disbandBelow: 1 };

    for (const config of [G, HEAVY]) {
      expect(groundMarket(hidden, PLAYER, config)).toEqual(groundMarket(seenOnly, PLAYER, config));
      expect(hireChoice(hidden, PLAYER, careful, config)).toEqual(hireChoice(seenOnly, PLAYER, careful, config));
      expect(walkChoice(hidden, PLAYER, 1, config)).toEqual(walkChoice(seenOnly, PLAYER, 1, config));
      // And the gain a team would win in the valley, the place the hidden teams stand.
      const market = marketOf(hidden, PLAYER, config);
      expect(groundGain(hidden, PLAYER, VALLEY, market, 1, config)).toBe(groundGain(seenOnly, PLAYER, VALLEY, marketOf(seenOnly, PLAYER, config), 1, config));
    }
    expect(hireChoice(seenOnly, PLAYER, careful, G)).not.toBeNull();
    expect(walkChoice(seenOnly, PLAYER, 1, G)).not.toBeNull();

    // The same teams where it can count them do change the estimate, so the lines above could have failed: in the
    // finance hub, where its branch reaches and has them in view, they weigh on the tiles round it.
    const counted = withTeams(seenOnly, crowd(INCUMBENT, HUB, 3), G);
    expect((counted.map.fog[PLAYER] as Uint8Array)[HUB]).toBe(2);
    expect(groundMarket(counted, PLAYER, G)).not.toEqual(groundMarket(seenOnly, PLAYER, G));
    expect(marketOf(counted).rivalWeight[HUB]).toBeGreaterThan(marketOf(seenOnly).rivalWeight[HUB] as number);
  });
});
