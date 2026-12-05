import { describe, expect, it } from "vitest";
import type { MapCareerConfig } from "../../config";
import { actionBlocker, unitPrice, unitUpkeep, walkCost } from "../../map";
import type { MapAction, MapCareerState } from "../../map";
import { act, boardTile, MAP_TEST, TEAMS, teamBoard, withMap, withTeams } from "../../map/testKit";
import { draftFor } from "../../state/mapDraft";
import { money } from "../format";
import { offersTeamOrder, ordersView } from "./mapOrders";
import type { OrdersView, TeamsView } from "./mapOrders";

// The team board (src/map/testKit.ts), on row 12: city 0, the player's headquarters, on column 6; water on column 4,
// hills on column 8; city 3, a finance hub with the Incumbent's branch, on column 9; city 1, a tech valley the player
// has not seen, on column 13. The player has columns 3 to 9 in view, has seen 2 and 10, and nothing beyond.

const HQ = boardTile(6);
const CITY3 = boardTile(9);
/** Open land two moves from the headquarters. */
const NEAR = boardTile(7, 11);
const WATER = boardTile(4);
const HILLS = boardTile(8);
const UNEXPLORED = boardTile(20);

const HIRE: MapAction = { kind: "hireUnit", unitKind: "devTeam", cityId: 0 };

const ordersOf = (state: MapCareerState, tile: number | null, config: MapCareerConfig = TEAMS): OrdersView =>
  ordersView(state, draftFor(state, config), tile, config);
const teamsOf = (state: MapCareerState, tile: number | null, config: MapCareerConfig = TEAMS): TeamsView => ordersOf(state, tile, config).teams;
const keys = (state: MapCareerState, tile: number | null): string[] => teamsOf(state, tile).here.map((option) => option.key);
const pick = (state: MapCareerState, tile: number, key: string) => teamsOf(state, tile).here.find((option) => option.key === key);

/** The board after the player hired Dev team 1 at its headquarters. */
const hired = (): MapCareerState => act(teamBoard(), 0, HIRE, 1, TEAMS);
const cityName = (id: number): string => teamBoard().map.cities[id]?.name ?? "";

/** A copy of the state with the player's fog on some tiles set by hand. */
const withFog = (state: MapCareerState, levels: Readonly<Record<number, 0 | 1 | 2>>): MapCareerState => {
  const fog = (state.map.fog[0] as Uint8Array).slice();
  for (const [tile, level] of Object.entries(levels)) fog[Number(tile)] = level;
  return { ...state, map: { ...state.map, fog: state.map.fog.map((own, id) => (id === 0 ? fog : own)) } };
};

describe("the orders' dev teams", () => {
  it("each team order's block is the rules' own words", () => {
    let seen = 0;
    for (const state of [teamBoard(), hired()]) {
      for (const tile of [HQ, NEAR, CITY3, WATER, HILLS, UNEXPLORED, boardTile(13)]) {
        for (const option of teamsOf(state, tile).here) {
          expect(option.blocked).toBe(actionBlocker(state, 0, option.action, TEAMS));
          seen += 1;
        }
      }
    }
    expect(seen).toBeGreaterThan(8);

    expect(pick(teamBoard(), HQ, "hire:0")?.blocked).toBeNull();
    expect(pick(teamBoard(), CITY3, "hire:3")?.blocked).toBe("A dev team is hired at one of the company's own offices.");
    expect(pick(hired(), HQ, "hire:0")?.blocked).toBe("No room for another dev team: 1 at most with 0 branches.");
    expect(pick(hired(), NEAR, `move:1:${NEAR}`)?.blocked).toBeNull();
    expect(pick(hired(), CITY3, `move:1:${CITY3}`)?.blocked).toBe("Too far this year: it takes 4 moves and Dev team 1 has 3 left.");
    expect(pick(hired(), WATER, `move:1:${WATER}`)?.blocked).toBe("A dev team cannot walk on water.");
    expect(pick(hired(), UNEXPLORED, `move:1:${UNEXPLORED}`)?.blocked).toBe("That ground has not been seen.");
    expect(pick(hired(), HQ, "disband:1")?.blocked).toBeNull();
  });

  it("the summary and the rows", () => {
    const start = teamsOf(teamBoard(), null);
    expect(start.summary).toBe("0 of 1 dev team · $0 a year");
    expect(start.rows).toEqual([]);

    const game = hired();
    const after = teamsOf(game, null);
    expect(after.summary).toBe(`1 of 1 dev team · ${money(unitUpkeep(game, TEAMS))} a year`);
    expect(after.summary).toBe("1 of 1 dev team · $40K a year");
    expect(after.rows).toEqual([{ number: 1, name: "Dev team 1", place: cityName(0), rate: 1, crowd: null, movesLeft: 3, tile: HQ }]);

    // A branch makes room for a second team, and the summary counts in the plural; two teams cost two upkeeps.
    const branch = act(game, 0, { kind: "openOffice", cityId: 3 }, 1, TEAMS);
    expect(teamsOf(branch, null).summary).toBe("1 of 2 dev teams · $40K a year");
    const two = act(branch, 0, { kind: "hireUnit", unitKind: "devTeam", cityId: 3 }, 1, TEAMS);
    expect(teamsOf(two, null).summary).toBe("2 of 2 dev teams · $80K a year");
    expect(teamsOf(two, null).rows.map((row) => [row.name, row.place, row.tile])).toEqual([
      ["Dev team 1", cityName(0), HQ],
      ["Dev team 2", cityName(3), CITY3],
    ]);
  });

  it("a row's place is its city's name or the ground's, with the moves it has left, and its rate counts the crowd the player can see", () => {
    const walked = act(hired(), 0, { kind: "moveUnit", unit: 1, tile: NEAR }, 1, TEAMS);
    expect(teamsOf(walked, null).rows).toEqual([{ number: 1, name: "Dev team 1", place: "Open land", rate: 0.5, crowd: null, movesLeft: 1, tile: NEAR }]);
    const onHills = act(hired(), 0, { kind: "moveUnit", unit: 1, tile: HILLS }, 1, TEAMS);
    expect(teamsOf(onHills, null).rows).toEqual([{ number: 1, name: "Dev team 1", place: "Hills", rate: 0.5, crowd: null, movesLeft: 0, tile: HILLS }]);

    // Two of the player's own on the headquarters: each works at the place's talent × the crowding for two.
    const pair = withTeams(teamBoard(), [
      { companyId: 0, number: 1, tile: HQ },
      { companyId: 0, number: 2, tile: HQ },
    ]);
    expect(teamsOf(pair, null).rows.map((row) => row.rate)).toEqual([0.75, 0.75]);

    // A rival's team on the tile counts while the player has the tile in view, and not once it is out of view.
    const shared = withTeams(teamBoard(), [
      { companyId: 0, number: 1, tile: CITY3 },
      { companyId: 3, number: 1, tile: CITY3 },
    ]);
    expect(teamsOf(shared, null).rows.map((row) => row.rate)).toEqual([0.75]);
    expect(teamsOf(withFog(shared, { [CITY3]: 1 }), null).rows.map((row) => row.rate)).toEqual([1]);
  });

  it("a row counts the teams on its tile where they lower its rate, as the player can count them, and not where it stands alone", () => {
    // The test sets the crowding it reads: nothing lost with two on a tile, then each at × 0.6, and at × 0.5 from four on.
    const { devTeam } = TEAMS.map.units;
    const config = withMap({ units: { devTeam: { ...devTeam, crowding: [1, 1, 0.6, 0.5] } } }, TEAMS);
    const crowds = (state: MapCareerState, on: MapCareerConfig = config): (number | null)[] => teamsOf(state, null, on).rows.map((row) => row.crowd);
    const own = (count: number, tile: number) => Array.from({ length: count }, (_, index) => ({ companyId: 0 as const, number: index + 1, tile }));
    const incumbents = (count: number, tile: number) => Array.from({ length: count }, (_, index) => ({ companyId: 3 as const, number: index + 1, tile }));

    expect(crowds(withTeams(teamBoard(config), own(1, HQ), config))).toEqual([null]);
    // Two share the headquarters at no cost under this crowding: nothing to say. Three do lose by it.
    expect(crowds(withTeams(teamBoard(config), own(2, HQ), config))).toEqual([null, null]);
    expect(crowds(withTeams(teamBoard(config), own(3, HQ), config))).toEqual([3, 3, 3]);
    // Under the board's own crowding two already do.
    expect(TEAMS.map.units.devTeam.crowding[1]).toBeLessThan(TEAMS.map.units.devTeam.crowding[0]);
    expect(crowds(withTeams(teamBoard(), own(2, HQ)), TEAMS)).toEqual([2, 2]);

    // Rivals' teams count while the player has the tile in view: two of its own and three of the Incumbent's are five.
    const five = withTeams(teamBoard(config), [...own(2, CITY3), ...incumbents(3, CITY3)], config);
    expect(crowds(five)).toEqual([5, 5]);
    expect(teamsOf(five, null, config).rows.map((row) => row.rate)).toEqual([0.5, 0.5]);
    // Out of view the player counts its own two alone, which cost nothing here: the row says nothing of a crowd.
    const unseen = withFog(five, { [CITY3]: 1 });
    expect(crowds(unseen)).toEqual([null, null]);
    expect(teamsOf(unseen, null, config).rows.map((row) => row.rate)).toEqual([1, 1]);
    // Each row counts its own tile.
    const apart = withTeams(teamBoard(config), [...own(1, HQ), { companyId: 0, number: 2, tile: CITY3 }, ...incumbents(2, CITY3)], config);
    expect(crowds(apart)).toEqual([null, 3]);
  });

  it("a row's rate prints as it stands: the product to four decimals, without floating point's last bit", () => {
    // The panel prints "× rate" as the row gives it, and floating point's products are not all round. The test sets every
    // number it reads: the headquarters' type at × 0.75, city 3's at × 1.5, open ground at × 1.25.
    const { devTeam } = TEAMS.map.units;
    const rates = (openGround: number): MapCareerConfig =>
      withMap(
        { units: { devTeam: { ...devTeam, openGround, crowding: [1, 0.75, 0.6, 0.5], talent: { ...devTeam.talent, consumerMetro: 0.75, financeHub: 1.5 } } } },
        TEAMS,
      );
    const config = rates(1.25);
    const printed = (state: MapCareerState, on: MapCareerConfig = config): string[] => teamsOf(state, null, on).rows.map((row) => `× ${row.rate}`);
    expect(`× ${1.5 * 0.6}`).toBe("× 0.8999999999999999");
    expect(`× ${0.75 * 0.6}`).toBe("× 0.44999999999999996");

    // Three teams on the × 1.5 city, one of them a rival's in view: each at × 0.6 of it.
    const three = withTeams(
      teamBoard(config),
      [
        { companyId: 0, number: 1, tile: CITY3 },
        { companyId: 0, number: 2, tile: CITY3 },
        { companyId: 3, number: 1, tile: CITY3 },
      ],
      config,
    );
    expect(teamsOf(three, null, config).rows.map((row) => row.rate)).toEqual([0.9, 0.9]);
    expect(printed(three)).toEqual(["× 0.9", "× 0.9"]);

    // Three of the player's own on the × 0.75 headquarters.
    const home = withTeams(teamBoard(config), [1, 2, 3].map((number) => ({ companyId: 0 as const, number, tile: HQ })), config);
    expect(teamsOf(home, null, config).rows.map((row) => row.rate)).toEqual([0.45, 0.45, 0.45]);
    expect(printed(home)).toEqual(["× 0.45", "× 0.45", "× 0.45"]);

    // Four decimals are kept whole: two numbers of two decimals have a product of no more. Two teams on open ground.
    const pair = withTeams(teamBoard(config), [1, 2].map((number) => ({ companyId: 0 as const, number, tile: NEAR })), config);
    expect(printed(pair)).toEqual(["× 0.9375", "× 0.9375"]);

    // And no more than four are printed: 0.3333 × 0.75 is 0.249975.
    const fine = rates(0.3333);
    const alone = withTeams(teamBoard(fine), [{ companyId: 0, number: 1, tile: NEAR }], fine);
    expect(printed(alone, fine)).toEqual(["× 0.3333"]);
    const both = withTeams(alone, [{ companyId: 0, number: 2, tile: NEAR }], fine);
    expect(printed(both, fine)).toEqual(["× 0.25", "× 0.25"]);
  });

  it("what a tile offers: a hire on a city, a walk for each team not on it, a disband for each on it", () => {
    expect(keys(teamBoard(), HQ)).toEqual(["hire:0"]);
    expect(keys(teamBoard(), NEAR)).toEqual([]);
    expect(keys(teamBoard(), CITY3)).toEqual(["hire:3"]);
    expect(keys(teamBoard(), null)).toEqual([]);

    expect(keys(hired(), HQ)).toEqual(["hire:0", "disband:1"]);
    expect(keys(hired(), NEAR)).toEqual([`move:1:${NEAR}`]);
    expect(keys(hired(), CITY3)).toEqual(["hire:3", `move:1:${CITY3}`]);
    expect(keys(hired(), null)).toEqual([]);

    // Two teams, one on the tile and one off it: the walks by number, then the disbands by number.
    const two = withTeams(hired(), [
      { companyId: 0, number: 2, tile: NEAR },
      { companyId: 0, number: 3, tile: HQ },
    ]);
    expect(keys(two, HQ)).toEqual(["hire:0", `move:2:${HQ}`, "disband:1", "disband:3"]);
    expect(keys(two, NEAR)).toEqual([`move:1:${NEAR}`, `move:3:${NEAR}`, "disband:2"]);

    // A rival's team is nobody's to move or disband.
    const rival = withTeams(teamBoard(), [{ companyId: 3, number: 1, tile: CITY3 }]);
    expect(keys(rival, CITY3)).toEqual(["hire:3"]);

    // A city the player has not seen offers no hire: its tile is only ground to walk to.
    expect(keys(hired(), boardTile(13))).toEqual([`move:1:${boardTile(13)}`]);

    // The tile's own group is as it was.
    expect(ordersOf(hired(), HQ).here.map((option) => option.key)).toEqual([`scout:${HQ}`, "campaign:0"]);
  });

  it("a walk's label gives its cost and the moves left, and none where there is no way", () => {
    const game = hired();
    const near = pick(game, NEAR, `move:1:${NEAR}`);
    expect(near?.label).toBe("Move Dev team 1 here (2 of 3 moves)");
    expect(near?.detail).toBe("Free, and takes no order.");
    expect(near?.action).toEqual({ kind: "moveUnit", unit: 1, tile: NEAR });
    // Too far this year: the label still says what it takes.
    expect(pick(game, CITY3, `move:1:${CITY3}`)?.label).toBe("Move Dev team 1 here (4 of 3 moves)");
    expect(pick(game, HILLS, `move:1:${HILLS}`)?.label).toBe("Move Dev team 1 here (3 of 3 moves)");
    // No way: water, and ground not explored, whatever it is.
    expect(pick(game, WATER, `move:1:${WATER}`)?.label).toBe("Move Dev team 1 here");
    expect(pick(game, UNEXPLORED, `move:1:${UNEXPLORED}`)?.label).toBe("Move Dev team 1 here");
    expect(pick(game, boardTile(13), `move:1:${boardTile(13)}`)?.label).toBe("Move Dev team 1 here");

    // After a walk the label counts the moves left.
    const walked = act(game, 0, { kind: "moveUnit", unit: 1, tile: NEAR }, 1, TEAMS);
    const back = walkCost(walked.map, 0, NEAR, HQ, TEAMS);
    expect(back).toBe(2);
    expect(pick(walked, HQ, `move:1:${HQ}`)?.label).toBe("Move Dev team 1 here (2 of 1 moves)");
  });

  it("a hire and a disband ask first, a walk does not", () => {
    const start = teamBoard();
    const price = money(unitPrice(start, TEAMS));
    const upkeep = money(unitUpkeep(start, TEAMS));
    expect([price, upkeep]).toEqual(["$20K", "$40K"]);

    const hire = pick(start, HQ, "hire:0");
    expect(hire?.action).toEqual(HIRE);
    expect(hire?.label).toBe("Hire a dev team here");
    expect(hire?.detail).toBe(`${price} now, then ${upkeep} a year. A team here works at × 1.`);
    expect(hire?.confirm).toBe(`Hire a dev team in ${cityName(0)} for ${price}? It costs ${upkeep} a year to keep. It cannot be undone.`);

    // The detail's rate is the place's: a tech valley the player has seen.
    const valley = pick(withFog(start, { [boardTile(13)]: 1 }), boardTile(13), "hire:1");
    expect(valley?.detail).toBe(`${price} now, then ${upkeep} a year. A team here works at × 2.`);
    expect(valley?.confirm).toBe(`Hire a dev team in ${cityName(1)} for ${price}? It costs ${upkeep} a year to keep. It cannot be undone.`);

    // It is the place's alone: a team already standing there does not change what the order says.
    const game = hired();
    expect(pick(game, HQ, "hire:0")?.detail).toBe(hire?.detail);

    const disband = pick(game, HQ, "disband:1");
    expect(disband?.action).toEqual({ kind: "disbandUnit", unit: 1 });
    expect(disband?.label).toBe("Disband Dev team 1");
    expect(disband?.detail).toBe("Free. Its upkeep stops.");
    expect(disband?.confirm).toBe(`Disband Dev team 1? Its upkeep stops, and a new team costs ${price}. It cannot be undone.`);

    for (const tile of [NEAR, CITY3, WATER, UNEXPLORED]) expect(pick(game, tile, `move:1:${tile}`)?.confirm).toBeNull();
  });

  it("the group offers a team order to take: a hire or a walk that is not blocked, and never a disband alone", () => {
    const offers = (state: MapCareerState, tile: number | null, config: MapCareerConfig = TEAMS): boolean => offersTeamOrder(teamsOf(state, tile, config));
    // No tile, no order.
    expect(offers(teamBoard(), null)).toBe(false);
    expect(offers(hired(), null)).toBe(false);
    // The headquarters before any hire: the hire can be taken. After it, the hire is blocked and only the disband is left.
    expect(offers(teamBoard(), HQ)).toBe(true);
    expect(keys(hired(), HQ)).toEqual(["hire:0", "disband:1"]);
    expect(pick(hired(), HQ, "disband:1")?.blocked).toBeNull();
    expect(offers(hired(), HQ)).toBe(false);
    // A tile the team can walk to; one too far, on a city where a hire is blocked too; water; ground not seen.
    expect(offers(hired(), NEAR)).toBe(true);
    expect(offers(hired(), CITY3)).toBe(false);
    expect(offers(hired(), WATER)).toBe(false);
    expect(offers(hired(), UNEXPLORED)).toBe(false);
    // Open land with no team: nothing is offered at all.
    expect(keys(teamBoard(), NEAR)).toEqual([]);
    expect(offers(teamBoard(), NEAR)).toBe(false);
    // One of two teams can still walk there: that is enough.
    const two = withTeams(teamBoard(), [
      { companyId: 0, number: 1, tile: HQ, movesLeft: 0 },
      { companyId: 0, number: 2, tile: HQ },
    ]);
    expect(teamsOf(two, NEAR).here.map((option) => option.blocked === null)).toEqual([false, true]);
    expect(offers(two, NEAR)).toBe(true);
    // With the switch off the group is empty.
    expect(offers(teamBoard(MAP_TEST), HQ, MAP_TEST)).toBe(false);
  });

  it("with the switch off there is no Dev teams group", () => {
    const off = teamBoard(MAP_TEST);
    for (const tile of [null, HQ, CITY3, NEAR]) expect(teamsOf(off, tile, MAP_TEST)).toEqual({ summary: null, rows: [], here: [] });
  });

  it("orders taken this year, in words", () => {
    const game = hired();
    expect(ordersOf(game, null).taken).toEqual([`Hired Dev team 1 in ${cityName(0)}`]);
    const walked = act(game, 0, { kind: "moveUnit", unit: 1, tile: NEAR }, 1, TEAMS);
    expect(ordersOf(walked, null).taken).toEqual([`Hired Dev team 1 in ${cityName(0)}`, "Moved Dev team 1"]);
    const branch = act(walked, 0, { kind: "openOffice", cityId: 3 }, 1, TEAMS);
    const two = act(branch, 0, { kind: "hireUnit", unitKind: "devTeam", cityId: 3 }, 1, TEAMS);
    const gone = act(two, 0, { kind: "disbandUnit", unit: 1 }, 1, TEAMS);
    expect(ordersOf(gone, null).taken).toEqual([
      `Hired Dev team 1 in ${cityName(0)}`,
      "Moved Dev team 1",
      `Opened an office in ${cityName(3)}`,
      `Hired Dev team 2 in ${cityName(3)}`,
      "Disbanded Dev team 1",
    ]);
  });
});
