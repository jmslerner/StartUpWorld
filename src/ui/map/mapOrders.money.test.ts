import { describe, expect, it } from "vitest";
import { MAP_CAREER } from "../../config";
import type { MapCareerConfig } from "../../config";
import { rulesForTurn } from "../../engine/career";
import { cityOf, unitPrice, unitUpkeep } from "../../map";
import type { MapCareerState, TileIndex } from "../../map";
import { opening, withMap, withTeams } from "../../map/testKit";
import { draftFor } from "../../state/mapDraft";
import { PLAYER_ID } from "../../state/player";
import { ordersView } from "./mapOrders";
import type { OrderOption, TeamsView } from "./mapOrders";

// A dev team's price and upkeep, as the Orders panel writes them: to the tenth of a thousand, so an upkeep of $12,500
// a year reads "$12.5K" and not "$13K". The first block reads the game's own numbers (MAP_CAREER, 1990) from the
// rules' functions, so the tuning may move them. The second block fixes a price and an upkeep by construction: should
// the tuning ever land on whole thousands, the first block checks nothing, and this one still does.

/** The dollars a figure like "$12.5K" or "$1.23M" says. */
const read = (text: string): number => {
  const [, digits, unit] = /^\$([\d.]+)([KM]?)$/.exec(text) ?? [];
  if (digits === undefined) throw new Error(`not a money figure: ${text}`);
  return Math.round(Number(digits) * (unit === "K" ? 1e3 : unit === "M" ? 1e6 : 1));
};

/** Every dollar figure in the words, in order, as dollars. */
const figuresIn = (words: string): number[] => (words.match(/\$[\d.]+[KM]?/g) ?? []).map(read);

/** Each figure is within a twentieth of a thousand of the amount it stands for: written to the tenth of a thousand. */
const expectFigures = (words: string, amounts: readonly number[]): void => {
  const figures = figuresIn(words);
  expect(figures, words).toHaveLength(amounts.length);
  amounts.forEach((amount, index) => expect(Math.abs((figures[index] as number) - amount), `${words}: ${amount}`).toBeLessThanOrEqual(50));
};

/** The tile of the player's headquarters. */
const hqTile = (state: MapCareerState): TileIndex => {
  const office = state.map.offices.find((own) => own.companyId === PLAYER_ID && own.hq);
  return cityOf(state.map, office?.cityId as number).tile;
};

const teamsOf = (state: MapCareerState, tile: TileIndex | null, config: MapCareerConfig): TeamsView =>
  ordersView(state, draftFor(state, config), tile, config).teams;

const teamAt = (state: MapCareerState, number: number, tile: TileIndex, config: MapCareerConfig): MapCareerState =>
  withTeams(state, [{ companyId: PLAYER_ID, number, tile }], config);

const OPENING = opening();

/** The game's own numbers with a team's price and upkeep fixed, in the dollars of the opening year; room for two teams. */
const priced = (price: number, upkeep: number): MapCareerConfig => {
  const salary = rulesForTurn(MAP_CAREER, OPENING.turn).salary;
  return withMap(
    {
      units: {
        cap: { ...MAP_CAREER.map.units.cap, base: 2 },
        devTeam: { ...MAP_CAREER.map.units.devTeam, priceSalaryYears: price / salary, upkeepSalaryYears: upkeep / salary },
      },
    },
    MAP_CAREER,
  );
};

const hireOf = (state: MapCareerState, config: MapCareerConfig): OrderOption => {
  const hire = teamsOf(state, hqTile(state), config).here.find((option) => option.action.kind === "hireUnit");
  if (hire === undefined) throw new Error("no hire offered on the headquarters");
  return hire;
};

describe("a dev team's price and upkeep in the orders, on the game's own numbers", () => {
  const state = OPENING;
  const price = unitPrice(state, MAP_CAREER);
  const upkeep = unitUpkeep(state, MAP_CAREER);

  it("the hire says the price and the upkeep to the tenth of a thousand", () => {
    const hire = hireOf(state, MAP_CAREER);
    expectFigures(hire.detail, [price, upkeep]);
    expectFigures(hire.confirm as string, [price, upkeep]);
  });

  it("the disband's question says the price of a new team", () => {
    const placed = teamAt(state, 1, hqTile(state), MAP_CAREER);
    const disband = teamsOf(placed, hqTile(placed), MAP_CAREER).here.find((option) => option.action.kind === "disbandUnit");
    expectFigures(disband?.confirm as string, [price]);
  });

  it("the summary says the upkeep of one team and of two", () => {
    const tile = hqTile(state);
    const one = teamAt(state, 1, tile, MAP_CAREER);
    expectFigures(teamsOf(one, null, MAP_CAREER).summary as string, [upkeep]);
    const two = teamAt(one, 2, tile, MAP_CAREER);
    expectFigures(teamsOf(two, null, MAP_CAREER).summary as string, [2 * upkeep]);
  });
});

describe("a dev team's price and upkeep in the orders, on fixed numbers", () => {
  const state = OPENING;
  const tile = hqTile(state);

  it("a price of $25,000 and an upkeep of $12,500 read $25K now, then $12.5K a year", () => {
    const config = priced(25_000, 12_500);
    expect(unitPrice(state, config)).toBe(25_000);
    expect(unitUpkeep(state, config)).toBe(12_500);
    const hire = hireOf(state, config);
    expect(hire.detail.startsWith("$25K now, then $12.5K a year. ")).toBe(true);
    expect(hire.confirm).toContain(" for $25K? It costs $12.5K a year to keep. ");
  });

  it("the summary reads $12.5K a year for one team and $25K a year for two", () => {
    const config = priced(25_000, 12_500);
    const one = teamAt(state, 1, tile, config);
    expect(teamsOf(state, null, config).summary).toBe("0 of 2 dev teams · $0 a year");
    expect(teamsOf(one, null, config).summary).toBe("1 of 2 dev teams · $12.5K a year");
    expect(teamsOf(teamAt(one, 2, tile, config), null, config).summary).toBe("2 of 2 dev teams · $25K a year");
  });

  it("a price that is not a whole thousand is said to the tenth of a thousand, in the hire and the disband alike", () => {
    const config = priced(37_500, 18_750);
    expect(hireOf(state, config).detail.startsWith("$37.5K now, then $18.8K a year. ")).toBe(true);
    expect(hireOf(state, config).confirm).toContain(" for $37.5K? It costs $18.8K a year to keep. ");
    const placed = teamAt(state, 1, tile, config);
    const disband = teamsOf(placed, tile, config).here.find((option) => option.action.kind === "disbandUnit");
    expect(disband?.confirm).toContain(" a new team costs $37.5K. ");
  });

  it("whole thousands read as they always did", () => {
    const config = priced(40_000, 20_000);
    expect(hireOf(state, config).detail.startsWith("$40K now, then $20K a year. ")).toBe(true);
    expect(teamsOf(teamAt(state, 1, tile, config), null, config).summary).toBe("1 of 2 dev teams · $20K a year");
  });
});
