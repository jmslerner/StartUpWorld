import { describe, expect, it } from "vitest";
import { listingEffects, listingOf, rulesForTurn } from "../engine/career";
import { qualify } from "../engine/careerKit";
import { poachChance, valuationOf } from "../engine/formulas";
import { nextFloat01, STREAM, streamSeed } from "../engine/rng";
import type { Company, CompanyCareer, CompanyId, Exit } from "../engine/types";
import { actionBlocker, actionSeed, applyAction } from "./actions";
import { tilesWithin } from "./hex";
import { campaignCost, openingCost } from "./money";
import { act, endTurns, handMap, MAP_TEST, opened, withMapCompany } from "./testKit";
import type { HandMapSpec } from "./testKit";
import type { MapAction, MapCareerState, MapSettings, YearBook } from "./types";

const ROW = 12;
const WIDTH = 36;
const HEIGHT = 25;
const tileAt = (col: number, row = ROW): number => row * WIDTH + col;
const RULES = rulesForTurn(MAP_TEST, 1);
const OUT: Exit = { turn: 1, reason: "bankrupt", users: 0, headcount: 0 };

const CITIES: HandMapSpec["cities"] = [
  { type: "consumerMetro", col: 2, row: ROW }, // 0: company 0's home
  { type: "techValley", col: 12, row: ROW }, // 1: 10 hexes from company 0's home
  { type: "financeHub", col: 13, row: ROW }, // 2: 11 hexes from company 0's home
  { type: "powerTown", col: 5, row: ROW }, // 3: 3 hexes from company 0's home, in view from the start
  { type: "universityTown", col: 6, row: ROW }, // 4: 4 hexes from company 0's home, seen from the start
  { type: "consumerMetro", col: 30, row: ROW }, // 5: the Incumbent's home
  { type: "offshoreHub", col: 26, row: ROW }, // 6: 4 hexes from the Incumbent's home
];

/** Company 0 at home in city 0 and the Incumbent in city 5, with any other offices given. */
const board = (extra: HandMapSpec["offices"] = []): MapCareerState =>
  handMap({
    width: WIDTH,
    height: HEIGHT,
    cities: CITIES,
    offices: [{ companyId: 0, cityId: 0, hq: true }, { companyId: 3, cityId: 5, hq: true }, ...extra],
  });

/** The year opened on that board, company 0 patched first. Company 0 moves first, then the Incumbent. */
const year = (extra: HandMapSpec["offices"] = [], patch: Partial<Company> = {}): MapCareerState =>
  opened(withMapCompany(board(extra), 0, patch));

/** The Incumbent with a branch in company 0's home: the two share a city. */
const SHARED: HandMapSpec["offices"] = [{ companyId: 3, cityId: 0, hq: false }];

/** The state with every tile of the map at least seen by the company. */
const seeing = (state: MapCareerState, id: CompanyId): MapCareerState => ({
  ...state,
  map: { ...state.map, fog: state.map.fog.map((fog, owner) => (owner === id ? fog.map((level) => Math.max(level, 1)) : fog)) },
});

const company = (state: MapCareerState, id: CompanyId): Company => state.companies[id] as Company;
const book = (state: MapCareerState, id: CompanyId): YearBook => state.map.books[id] as YearBook;

/** The action is blocked with exactly this reason, and applyAction throws it. */
const expectBlocked = (state: MapCareerState, id: CompanyId, action: MapAction, reason: string): void => {
  expect(actionBlocker(state, id, action, MAP_TEST)).toBe(reason);
  expect(() => applyAction(state, id, action, 1, MAP_TEST)).toThrow(reason);
};

const expectAllowed = (state: MapCareerState, id: CompanyId, action: MapAction): void => {
  expect(actionBlocker(state, id, action, MAP_TEST)).toBeNull();
};

const CHOICES: MapSettings = {
  allocation: { product: 2, growth: 1, recruiting: 0 },
  marketing: 25_000,
  price: "premium",
  layoffs: 0,
  hireLimit: 2,
};
const SETTINGS: MapAction = { kind: "settings", ...CHOICES };

/** Company 0's career facts, public since turn 1. */
const listedCareer = (): CompanyCareer => ({
  ...(company(board(), 0).career as CompanyCareer),
  listed: { turn: 1, valuation: 1, amount: 1 },
});

/** The year opened with company 0 qualified to go public. */
const qualifiedYear = (): MapCareerState => {
  const game = board();
  // qualify's default, CAREER_TEST, has MAP_TEST's numbers and career rules.
  return opened({ ...game, companies: qualify(game, 0).companies });
};

/** Company 0's poach roll in turn 1: keyed by the seed, the year and the company (ruling 21). */
const roll = (seed: number): number => nextFloat01(streamSeed(seed, 1, STREAM.mapAction, 0)).value;
/** What company 0's roll in turn 1 would be under B2's key, by the count of its actions before it. */
const indexedRoll = (seed: number, index: number): number => nextFloat01(actionSeed(seed, 1, 0, index)).value;
/** Company 0 (hype 10) poaching the Incumbent (hype 20). */
const CHANCE = poachChance(10, 20, RULES);
const seedWhere = (wanted: (seed: number) => boolean): number => {
  for (let seed = 1; seed < 1_000; seed++) if (wanted(seed)) return seed;
  throw new Error("no such seed");
};

describe("actionBlocker: each reason, in the table's order", () => {
  it("the game is over", () => {
    const over: MapCareerState = { ...year(), outcome: { kind: "ipo", turn: 1, winnerId: 3 } };
    expectBlocked(over, 0, { kind: "endTurn" }, "The game is over.");
    expectBlocked({ ...over, map: { ...over.map, open: false } }, 0, { kind: "endTurn" }, "The game is over.");
  });

  it("the year has not been opened", () => {
    expectBlocked(board(), 0, { kind: "endTurn" }, "The year has not been opened.");
  });

  it("the company is out", () => {
    const state = opened(withMapCompany(board(), 1, { out: OUT }));
    expectBlocked(state, 1, { kind: "endTurn" }, "This company is out of the game.");
  });

  it("it is not the company's move", () => {
    const state = year();
    expectBlocked(state, 3, { kind: "endTurn" }, "It is not this company's move.");
    expectBlocked(state, 7, { kind: "endTurn" }, "It is not this company's move.");
    const allMoved = endTurns(state, state.map.turnOrder);
    expectBlocked(allMoved, 0, { kind: "endTurn" }, "It is not this company's move.");
  });

  it("a raise that is not on offer", () => {
    expectBlocked(year([], { users: 1_000 }), 0, { kind: "raise", percent: 15 }, "A raise of 15% is not on offer.");
  });

  it("a raise the career's rules refuse", () => {
    const listed = year([], { users: 1_000, career: listedCareer() });
    expectBlocked(listed, 0, { kind: "raise", percent: 10 }, "A public company cannot raise privately.");
    expectBlocked(year([], { users: 999 }), 0, { kind: "raise", percent: 10 }, "A raise needs 1,000 users.");
    const recent = year([], { users: 1_000, lastRaise: { turn: 0, percent: 10, amount: 1 } });
    expectBlocked(recent, 0, { kind: "raise", percent: 10 }, "The last raise was too recent.");
  });

  it("going public in the year it raised", () => {
    const qualified = qualifiedYear();
    const raised = act(qualified, 0, { kind: "raise", percent: 10 });
    expectBlocked(raised, 0, { kind: "goPublic" }, "A company cannot go public in the year it raised.");
  });

  it("going public as the career's rules refuse", () => {
    const listed = year([], { career: listedCareer() });
    expectBlocked(listed, 0, { kind: "goPublic" }, "The company is already public.");
    const bar = RULES.ipo.users.toLocaleString("en-US");
    expect(bar).toBe("250,000");
    expectBlocked(year(), 0, { kind: "goPublic" }, `Going public takes a year that closes with ${bar} users and a profit.`);
    expectBlocked(year([], { users: RULES.ipo.users }), 0, { kind: "goPublic" }, "No year has yet closed at the bar with a profit.");
  });

  it("an order with no orders left", () => {
    const scout: MapAction = { kind: "scout", tile: tileAt(8) };
    // A branch: 4 orders.
    const state = year([...SHARED, { companyId: 0, cityId: 4, hq: false }]);
    const spent = [1, 2, 3, 4].reduce((next) => act(next, 0, scout), state);
    expect(spent.map.ordersLeft[0]).toBe(0);
    for (const action of [
      scout,
      { kind: "openOffice", cityId: 3 },
      { kind: "campaign", cityId: 0 },
      { kind: "poach", targetId: 3 },
    ] as const) {
      expectBlocked(spent, 0, action, "No orders left this year.");
    }
    // What takes no order still can be done.
    for (const action of [SETTINGS, { kind: "closeOffice", cityId: 4 }, { kind: "endTurn" }] as const) {
      expectAllowed(spent, 0, action);
    }
  });

  it("with no orders left, an order aimed at a city not seen or a tile off the grid still gives no orders left", () => {
    const scout: MapAction = { kind: "scout", tile: tileAt(8) };
    const spent = [1, 2, 3].reduce((next) => act(next, 0, scout), year(SHARED));
    expect(spent.map.ordersLeft[0]).toBe(0);
    for (const action of [
      { kind: "scout", tile: -1 },
      { kind: "scout", tile: WIDTH * HEIGHT },
      { kind: "openOffice", cityId: 1 },
      { kind: "openOffice", cityId: 99 },
      { kind: "campaign", cityId: 1 },
    ] as const) {
      expectBlocked(spent, 0, action, "No orders left this year.");
    }
  });

  it("a scout off the grid or out of reach", () => {
    const state = year();
    for (const tile of [-1, WIDTH * HEIGHT, 1.5]) expectBlocked(state, 0, { kind: "scout", tile }, "No such tile.");
    expectBlocked(state, 0, { kind: "scout", tile: tileAt(11) }, "Too far: a scout reaches 8 hexes from an office.");
    expectAllowed(state, 0, { kind: "scout", tile: tileAt(10) });
  });

  it("a city not seen, or no such city", () => {
    const state = year();
    for (const cityId of [1, 99, -1]) {
      for (const kind of ["openOffice", "closeOffice", "campaign"] as const) {
        expectBlocked(state, 0, { kind, cityId }, "That city has not been seen.");
      }
    }
  });

  it("an office the rules refuse", () => {
    const state = seeing(year(), 0);
    expectBlocked(state, 0, { kind: "openOffice", cityId: 0 }, "The company already has an office there.");
    expectBlocked(state, 0, { kind: "openOffice", cityId: 2 }, "Too far: a branch opens within 10 hexes of an office.");
    const crowded = seeing(year([{ companyId: 0, cityId: 3, hq: false }, { companyId: 0, cityId: 4, hq: false }]), 0);
    expectBlocked(crowded, 0, { kind: "openOffice", cityId: 1 }, "Nobody would be left to work: a branch takes one person.");
  });

  it("closing an office the company does not have, or its HQ", () => {
    const state = year();
    expectBlocked(state, 0, { kind: "closeOffice", cityId: 3 }, "The company has no office there.");
    expectBlocked(state, 0, { kind: "closeOffice", cityId: 0 }, "The headquarters cannot close.");
  });

  it("a campaign where the company has no office, or a second one", () => {
    const state = year();
    expectBlocked(state, 0, { kind: "campaign", cityId: 3 }, "The company has no office there.");
    const once = act(state, 0, { kind: "campaign", cityId: 0 });
    expectBlocked(once, 0, { kind: "campaign", cityId: 0 }, "That city already has a campaign this year.");
  });

  it("a poach the rules refuse", () => {
    const state = opened(withMapCompany(board(SHARED), 1, { out: OUT }));
    for (const targetId of [0, 1, 9]) {
      expectBlocked(state, 0, { kind: "poach", targetId }, "That company cannot be poached from.");
    }
    expectBlocked(year(), 0, { kind: "poach", targetId: 3 }, "No city where both companies have an office.");
    const once = act(state, 0, { kind: "poach", targetId: 3 });
    expectBlocked(once, 0, { kind: "poach", targetId: 3 }, "One poach a year.");
    expectBlocked(year(SHARED, { headcount: 150 }), 0, { kind: "poach", targetId: 3 }, "The campus is full.");
    const small = opened(withMapCompany(board(SHARED), 3, { headcount: 1 }));
    expectBlocked(small, 0, { kind: "poach", targetId: 3 }, "Nimbus is too small to lose anyone.");
  });

  it("a cost above the cash in hand", () => {
    const state = year(SHARED, { cash: 1_000 });
    expectBlocked(state, 0, { kind: "openOffice", cityId: 3 }, "Not enough cash: it costs $40,000.");
    expectBlocked(state, 0, { kind: "campaign", cityId: 0 }, "Not enough cash: it costs $20,000.");
    expectBlocked(state, 0, { kind: "poach", targetId: 3 }, "Not enough cash: it costs $50,000.");
  });

  it("an action that breaks a rule and costs more than the cash in hand gives the rule's reason", () => {
    const state = seeing(year(SHARED, { cash: 1_000 }), 0);
    expectBlocked(state, 0, { kind: "openOffice", cityId: 0 }, "The company already has an office there.");
    expectBlocked(state, 0, { kind: "openOffice", cityId: 2 }, "Too far: a branch opens within 10 hexes of an office.");
    expectBlocked(state, 0, { kind: "campaign", cityId: 3 }, "The company has no office there.");
    expectBlocked(state, 0, { kind: "poach", targetId: 0 }, "That company cannot be poached from.");
    const once = act(year(SHARED), 0, { kind: "poach", targetId: 3 });
    const broke = withMapCompany(once, 0, { cash: 0 });
    expectBlocked(broke, 0, { kind: "poach", targetId: 3 }, "One poach a year.");
  });
});

describe("applyAction: what each action does", () => {
  it("each action is written into the mover's book with its events, and counts toward its rolls", () => {
    const step = applyAction(year(), 0, { kind: "campaign", cityId: 0 }, 1, MAP_TEST);
    expect(step.events).toEqual([{ kind: "campaign", companyId: 0, cityId: 0, cost: 20_000 }]);
    expect(book(step.state, 0).actions).toEqual([{ kind: "campaign", cityId: 0 }]);
    expect(book(step.state, 0).events).toEqual(step.events);
    expect(step.state.map.actionsTaken).toEqual([1, 0, 0, 0]);
    const next = applyAction(step.state, 0, SETTINGS, 1, MAP_TEST);
    expect(book(next.state, 0).actions).toHaveLength(2);
    expect(book(next.state, 0).events).toEqual([...step.events, ...next.events]);
    expect(next.state.map.actionsTaken).toEqual([2, 0, 0, 0]);
  });

  it("settings can be set as often as wanted and cost no order", () => {
    const state = year();
    const first = applyAction(state, 0, SETTINGS, 1, MAP_TEST);
    expect(first.events).toEqual([{ kind: "settings", companyId: 0 }]);
    const second = act(first.state, 0, { kind: "settings", ...CHOICES, marketing: 0, price: "budget" });
    expect(book(second, 0).settings).toEqual({ ...CHOICES, marketing: 0, price: "budget" });
    expect(book(second, 0).actions).toHaveLength(2);
    expect(second.map.ordersLeft).toEqual(state.map.ordersLeft);
    expect(company(second, 0)).toEqual(company(state, 0));
  });

  it("a raise is at the opening valuation: cash in, equity and seats change, and it cannot be taken twice", () => {
    const state = year([], { users: 1_000 });
    const before = company(state, 0);
    const step = applyAction(state, 0, { kind: "raise", percent: 20 }, 1, MAP_TEST);
    const valuation = valuationOf(1_000, before.hype, 1, RULES);
    expect(valuation).toBe(165_000);
    const amount = 33_000;
    const after = company(step.state, 0);
    expect(after.cash).toBe(before.cash + amount);
    expect(after.founderEquity).toBe(0.8);
    expect(after.investorSeats).toBe(before.investorSeats + 1);
    expect(after.lastRaise).toEqual({ turn: 1, percent: 20, amount });
    expect(after.hype).toBe(before.hype);
    expect(book(step.state, 0).raise).toEqual({ percent: 20, valuation, amount });
    expect(step.events).toEqual([{ kind: "raised", companyId: 0, percent: 20, valuation, amount }]);
    expect(step.state.map.ordersLeft).toEqual(state.map.ordersLeft);
    expectBlocked(step.state, 0, { kind: "raise", percent: 10 }, "The last raise was too recent.");
  });

  it("a raise's cash pays for an office opened after it in the same turn", () => {
    const state = year([], { users: 1_000, cash: 30_000 });
    expectBlocked(state, 0, { kind: "openOffice", cityId: 3 }, "Not enough cash: it costs $40,000.");
    const raised = act(state, 0, { kind: "raise", percent: 10 });
    expect(company(raised, 0).cash).toBe(30_000 + 16_500);
    const office = act(raised, 0, { kind: "openOffice", cityId: 3 });
    expect(company(office, 0).cash).toBe(30_000 + 16_500 - 40_000);
  });

  it("a company that raised cannot go public that year, nor a public one raise", () => {
    const qualified = qualifiedYear();
    const raised = act(qualified, 0, { kind: "raise", percent: 10 });
    expectBlocked(raised, 0, { kind: "goPublic" }, "A company cannot go public in the year it raised.");
    const listed = act(qualified, 0, { kind: "goPublic" });
    expectBlocked(listed, 0, { kind: "raise", percent: 10 }, "A public company cannot raise privately.");
    expectBlocked(listed, 0, { kind: "goPublic" }, "The company is already public.");
  });

  it("going public brings its cash, equity and seats at once", () => {
    const qualified = qualifiedYear();
    const before = company(qualified, 0);
    const listing = listingOf(before, 1, RULES);
    const effects = listingEffects(before, RULES);
    const step = applyAction(qualified, 0, { kind: "goPublic" }, 1, MAP_TEST);
    const after = company(step.state, 0);
    expect(after.cash).toBe(before.cash + listing.amount);
    expect(after.founderEquity).toBe(effects.equity);
    expect(after.investorSeats).toBe(effects.investorSeats);
    expect(after.career?.listed).toEqual({ turn: 1, valuation: listing.valuation, amount: listing.amount });
    // Its hype waits for the year's end.
    expect(after.hype).toBe(before.hype);
    expect(book(step.state, 0).listing).toEqual(listing);
    expect(step.events).toEqual([{ kind: "listed", companyId: 0, ...listing }]);
    expect(step.state.map.ordersLeft).toEqual(qualified.map.ordersLeft);
  });

  it("a finance hub office raises at 1.1 times the valuation", () => {
    const patch = { users: 1_001, hype: 11 };
    const hub = year([{ companyId: 0, cityId: 2, hq: false }], patch);
    const raised = act(hub, 0, { kind: "raise", percent: 10 });
    const valuation = book(raised, 0).raise?.valuation;
    // Rounded once: the climate handed to valuationOf is × 1.1.
    expect(valuation).toBe(valuationOf(1_001, 11, 1.1, RULES));
    expect(valuation).toBe(183_333);
    expect(Math.round(valuationOf(1_001, 11, 1, RULES) * 1.1)).toBe(183_334);
    // The climate multiplies in too.
    const cold = { ...hub, climate: { multiplier: 0.5, turnsLeft: 1 } };
    expect(book(act(cold, 0, { kind: "raise", percent: 10 }), 0).raise?.valuation).toBe(valuationOf(1_001, 11, 0.5 * 1.1, RULES));
  });

  it("a finance hub branch opened this turn does not lift a raise or a listing taken after it", () => {
    // A tech valley branch puts the finance hub, city 2, in range; a team of five has the people for a second branch.
    const TECH = [{ companyId: 0, cityId: 1, hq: false }];
    const HUB = { kind: "openOffice", cityId: 2 } as const;
    const patch = { users: 1_001, hype: 11, headcount: 5 };
    const raiseAfter = act(act(seeing(year(TECH, patch), 0), 0, HUB), 0, { kind: "raise", percent: 10 });
    expect(book(raiseAfter, 0).actions).toEqual([HUB, { kind: "raise", percent: 10 }]);
    expect(book(raiseAfter, 0).raise?.valuation).toBe(valuationOf(1_001, 11, 1, RULES));
    // Closing the branch again changes nothing, and a hub branch from the start still counts.
    const closed = act(act(seeing(year(TECH, patch), 0), 0, HUB), 0, { kind: "closeOffice", cityId: 2 });
    expect(book(act(closed, 0, { kind: "raise", percent: 10 }), 0).raise?.valuation).toBe(valuationOf(1_001, 11, 1, RULES));
    const fromStart = year([...TECH, { companyId: 0, cityId: 2, hq: false }], patch);
    expect(book(act(fromStart, 0, { kind: "raise", percent: 10 }), 0).raise?.valuation).toBe(valuationOf(1_001, 11, 1.1, RULES));

    // The same for a listing.
    const game = withMapCompany(board(TECH), 0, { headcount: 5 });
    const qualified = seeing(opened({ ...game, companies: qualify(game, 0).companies }), 0);
    const before = company(qualified, 0);
    const listed = act(act(qualified, 0, HUB), 0, { kind: "goPublic" });
    expect(book(listed, 0).listing).toEqual(listingOf(before, 1, RULES));
    expect(listingOf(before, 1.1, RULES).valuation).toBeGreaterThan(listingOf(before, 1, RULES).valuation);
  });

  it("a scout reveals the tiles round its target and takes an order", () => {
    const state = year();
    const step = applyAction(state, 0, { kind: "scout", tile: tileAt(10) }, 1, MAP_TEST);
    const before = state.map.fog[0] as Uint8Array;
    const fog = step.state.map.fog[0] as Uint8Array;
    const around = tilesWithin(tileAt(10), 3, WIDTH, HEIGHT);
    for (const tile of around) expect(fog[tile]).toBeGreaterThanOrEqual(1);
    const revealed = around.filter((tile) => before[tile] === 0).length;
    expect(revealed).toBeGreaterThan(0);
    expect(step.events).toEqual([{ kind: "scouted", companyId: 0, tile: tileAt(10), revealed }]);
    expect(step.state.map.ordersLeft[0]).toBe(2);
    expect(company(step.state, 0)).toEqual(company(state, 0));
  });

  it("an office 11 hexes away is blocked, and one 10 away opens", () => {
    const state = seeing(year(), 0);
    expectBlocked(state, 0, { kind: "openOffice", cityId: 2 }, "Too far: a branch opens within 10 hexes of an office.");
    const step = applyAction(state, 0, { kind: "openOffice", cityId: 1 }, 1, MAP_TEST);
    const { map } = step.state;
    expect(map.offices).toContainEqual({ companyId: 0, cityId: 1, hq: false, openedTurn: 1 });
    expect(company(step.state, 0).cash).toBe(company(state, 0).cash - 40_000);
    expect(book(step.state, 0).paid).toEqual({ offices: 40_000, campaigns: 0, poaching: 0 });
    expect(map.ordersLeft[0]).toBe(2);
    expect(step.events).toEqual([{ kind: "officeOpened", companyId: 0, cityId: 1, cost: 40_000 }]);
    // Its reach is in view at once.
    for (const tile of tilesWithin(tileAt(12), 2, WIDTH, HEIGHT)) expect((map.fog[0] as Uint8Array)[tile]).toBe(2);
    // And from the new branch, city 2 is in range; the next office costs 1.5 salaries.
    expect(openingCost(step.state, 0, MAP_TEST)).toBe(60_000);
    expectAllowed(step.state, 0, { kind: "openOffice", cityId: 2 });
  });

  it("a second office in the same city is blocked", () => {
    const state = act(year(), 0, { kind: "openOffice", cityId: 3 });
    expectBlocked(state, 0, { kind: "openOffice", cityId: 3 }, "The company already has an office there.");
  });

  it("an office that would leave nobody to work is blocked", () => {
    const branches = [{ companyId: 0, cityId: 3, hq: false }, { companyId: 0, cityId: 4, hq: false }];
    const three = seeing(year(branches), 0);
    expect(company(three, 0).headcount).toBe(3);
    expectBlocked(three, 0, { kind: "openOffice", cityId: 1 }, "Nobody would be left to work: a branch takes one person.");
    const four = seeing(year(branches, { headcount: 4, users: 1_000 }), 0);
    expectAllowed(four, 0, { kind: "openOffice", cityId: 1 });
    // The person raising is off work too.
    const raised = act(four, 0, { kind: "raise", percent: 10 });
    expectBlocked(raised, 0, { kind: "openOffice", cityId: 1 }, "Nobody would be left to work: a branch takes one person.");
  });

  it("a cost comes from cash in hand and never takes it below $0", () => {
    const short = year([], { cash: 39_999 });
    expect(openingCost(short, 0, MAP_TEST)).toBe(40_000);
    expectBlocked(short, 0, { kind: "openOffice", cityId: 3 }, "Not enough cash: it costs $40,000.");
    const exact = act(year([], { cash: 40_000 }), 0, { kind: "openOffice", cityId: 3 });
    expect(company(exact, 0).cash).toBe(0);
  });

  it("closing a branch is free, refunds nothing, keeps its users and lapses its campaign", () => {
    const state = endTurns(year([{ companyId: 3, cityId: 6, hq: false }]), [0]);
    const campaigned = act(state, 3, { kind: "campaign", cityId: 6 });
    expect(campaigned.map.campaigns).toEqual([{ companyId: 3, cityId: 6 }]);
    const step = applyAction(campaigned, 3, { kind: "closeOffice", cityId: 6 }, 1, MAP_TEST);
    const closed = step.state;
    expect(company(closed, 3)).toEqual(company(campaigned, 3));
    expect(closed.map.tileUsers[3]).toEqual(campaigned.map.tileUsers[3]);
    expect(closed.map.offices.filter((office) => office.companyId === 3)).toEqual([
      { companyId: 3, cityId: 5, hq: true, openedTurn: 1 },
    ]);
    expect(closed.map.campaigns).toEqual([]);
    expect(book(closed, 3).closedBranches).toBe(1);
    expect(book(closed, 3).paid).toEqual({ offices: 0, campaigns: 20_000, poaching: 0 });
    expect(closed.map.ordersLeft[3]).toBe(campaigned.map.ordersLeft[3]);
    expect(step.events).toEqual([{ kind: "officeClosed", companyId: 3, cityId: 6 }]);
    // The branch's reach drops out of view: seen, no longer in view.
    expect((campaigned.map.fog[3] as Uint8Array)[tileAt(24)]).toBe(2);
    expect((closed.map.fog[3] as Uint8Array)[tileAt(24)]).toBe(1);
  });

  it("the HQ cannot close", () => {
    expectBlocked(year(), 0, { kind: "closeOffice", cityId: 0 }, "The headquarters cannot close.");
  });

  it("a campaign needs an office there, and one a city a year", () => {
    const state = year();
    expectBlocked(state, 0, { kind: "campaign", cityId: 3 }, "The company has no office there.");
    const step = applyAction(state, 0, { kind: "campaign", cityId: 0 }, 1, MAP_TEST);
    expect(campaignCost(state, MAP_TEST)).toBe(20_000);
    expect(company(step.state, 0).cash).toBe(company(state, 0).cash - 20_000);
    expect(book(step.state, 0).paid).toEqual({ offices: 0, campaigns: 20_000, poaching: 0 });
    expect(step.state.map.campaigns).toEqual([{ companyId: 0, cityId: 0 }]);
    expect(step.state.map.ordersLeft[0]).toBe(2);
    expectBlocked(step.state, 0, { kind: "campaign", cityId: 0 }, "That city already has a campaign this year.");
    // A city with a new branch may have one.
    const branch = act(step.state, 0, { kind: "openOffice", cityId: 3 });
    expectAllowed(branch, 0, { kind: "campaign", cityId: 3 });
  });

  it("actionSeed is the action's own stream", () => {
    expect(actionSeed(7, 3, 2, 5)).toBe(streamSeed(streamSeed(7, 3, STREAM.mapAction, 2), 5, STREAM.mapAction));
    expect(actionSeed(7, 3, 2, 5)).not.toBe(actionSeed(7, 3, 2, 6));
    expect(actionSeed(7, 3, 2, 5)).not.toBe(actionSeed(7, 3, 1, 5));
  });

  it("a poach needs a shared city, and is allowed once a year", () => {
    expectBlocked(year(), 0, { kind: "poach", targetId: 3 }, "No city where both companies have an office.");
    const state = year(SHARED);
    const poached = act(state, 0, { kind: "poach", targetId: 3 });
    expect(poached.map.poached).toEqual([0]);
    expectBlocked(poached, 0, { kind: "poach", targetId: 3 }, "One poach a year.");
  });

  it("a poach rolls the same when replayed", () => {
    expect(CHANCE).toBe(0.45);
    const poach: MapAction = { kind: "poach", targetId: 3 };
    const state = year(SHARED);
    for (const seed of [1, 2, 3]) {
      const first = applyAction(state, 0, poach, seed, MAP_TEST);
      const again = applyAction(state, 0, poach, seed, MAP_TEST);
      expect(again).toEqual(first);
      expect(book(first.state, 0).poach).toEqual({ targetId: 3, chance: CHANCE, success: roll(seed) < CHANCE });
    }
  });

  it("a poach rolls the same whatever the company did earlier in the turn", () => {
    const poach: MapAction = { kind: "poach", targetId: 3 };
    for (const works of [true, false]) {
      // A seed where B2's key, the count of actions before the poach, would have changed the outcome.
      const seed = seedWhere((s) => roll(s) < CHANCE === works && [1, 3].some((index) => indexedRoll(s, index) < CHANCE !== works));
      const outcomes = [0, 1, 3].map((settings) => {
        let state = year(SHARED);
        for (let n = 0; n < settings; n++) state = act(state, 0, SETTINGS, seed);
        expect(state.map.actionsTaken[0]).toBe(settings);
        return book(applyAction(state, 0, poach, seed, MAP_TEST).state, 0).poach;
      });
      expect(outcomes).toEqual([0, 1, 3].map(() => ({ targetId: 3, chance: CHANCE, success: works })));
    }
  });

  it("a poach that works takes the person at once", () => {
    const seed = seedWhere((s) => roll(s) < CHANCE);
    const state = year(SHARED);
    const step = applyAction(state, 0, { kind: "poach", targetId: 3 }, seed, MAP_TEST);
    expect(company(step.state, 3).headcount).toBe(company(state, 3).headcount - 1);
    expect(book(step.state, 3).poachedOut).toBe(1);
    expect(company(step.state, 0).headcount).toBe(company(state, 0).headcount);
    expect(book(step.state, 0).poach).toEqual({ targetId: 3, chance: CHANCE, success: true });
    expect(step.events).toEqual([{ kind: "poachWon", companyId: 0, targetId: 3, chance: CHANCE, cost: 50_000 }]);
    expect(step.state.map.ordersLeft[0]).toBe(2);
  });

  it("a poach is paid for whether or not it works", () => {
    const state = year(SHARED);
    for (const works of [true, false]) {
      const seed = seedWhere((s) => roll(s) < CHANCE === works);
      const step = applyAction(state, 0, { kind: "poach", targetId: 3 }, seed, MAP_TEST);
      expect(company(step.state, 0).cash).toBe(company(state, 0).cash - RULES.poach.cost);
      expect(book(step.state, 0).paid).toEqual({ offices: 0, campaigns: 0, poaching: 50_000 });
      expect(book(step.state, 0).poach?.success).toBe(works);
      expect(company(step.state, 3).headcount).toBe(company(state, 3).headcount - (works ? 1 : 0));
      expect(book(step.state, 3).poachedOut).toBe(works ? 1 : 0);
      expect(step.events[0]?.kind).toBe(works ? "poachWon" : "poachLost");
    }
  });

  it("no poach from a team under the floor, nor by a full campus", () => {
    const small = opened(withMapCompany(board(SHARED), 3, { headcount: 1 }));
    expectBlocked(small, 0, { kind: "poach", targetId: 3 }, "Nimbus is too small to lose anyone.");
    expectAllowed(opened(withMapCompany(board(SHARED), 3, { headcount: 2 })), 0, { kind: "poach", targetId: 3 });
    expectBlocked(year(SHARED, { headcount: 150 }), 0, { kind: "poach", targetId: 3 }, "The campus is full.");
    expectAllowed(year(SHARED, { headcount: 149 }), 0, { kind: "poach", targetId: 3 });
  });

  it("ending the turn records the cash and passes the move", () => {
    const state = act(year(), 0, { kind: "campaign", cityId: 0 });
    const step = applyAction(state, 0, { kind: "endTurn" }, 1, MAP_TEST);
    expect(book(step.state, 0).cashAtEndTurn).toBe(company(state, 0).cash);
    expect(step.state.map.mover).toBe(1);
    expect(step.events).toEqual([{ kind: "turnEnded", companyId: 0 }]);
    expectBlocked(step.state, 0, { kind: "endTurn" }, "It is not this company's move.");
    expectAllowed(step.state, 3, { kind: "endTurn" });
  });

  it("with cash at $0 every order with a cost is blocked with its reason, while settings, scouting, closing an office, a raise and ending the turn still work", () => {
    let state = year([...SHARED, { companyId: 0, cityId: 4, hq: false }], { cash: 0, users: 1_000 });
    state = act(state, 0, SETTINGS);
    state = act(state, 0, { kind: "scout", tile: tileAt(8) });
    state = act(state, 0, { kind: "closeOffice", cityId: 4 });
    expect(company(state, 0).cash).toBe(0);
    expectBlocked(state, 0, { kind: "openOffice", cityId: 3 }, "Not enough cash: it costs $40,000.");
    expectBlocked(state, 0, { kind: "campaign", cityId: 0 }, "Not enough cash: it costs $20,000.");
    expectBlocked(state, 0, { kind: "poach", targetId: 3 }, "Not enough cash: it costs $50,000.");
    state = act(state, 0, { kind: "raise", percent: 10 });
    expect(company(state, 0).cash).toBe(16_500);
    state = act(state, 0, { kind: "endTurn" });
    expect(book(state, 0).cashAtEndTurn).toBe(16_500);
  });

  it("nothing can be done out of turn, before the year opens, by a company that is out, or once the game is over", () => {
    const actions: MapAction[] = [{ kind: "endTurn" }, SETTINGS, { kind: "scout", tile: tileAt(8) }, { kind: "raise", percent: 10 }];
    const fresh = withMapCompany(board(SHARED), 0, { users: 1_000 });
    const open = opened(fresh);
    const out = opened(withMapCompany(fresh, 1, { out: OUT }));
    const over: MapCareerState = { ...open, outcome: { kind: "lastStanding", turn: 1, winnerId: 0 } };
    for (const action of actions) {
      expectAllowed(open, 0, action);
      expectBlocked(open, 3, action, "It is not this company's move.");
      expectBlocked(fresh, 0, action, "The year has not been opened.");
      expectBlocked(out, 1, action, "This company is out of the game.");
      expectBlocked(over, 0, action, "The game is over.");
    }
  });

  it("an action writes into no array it was given", () => {
    const steps: [CompanyId, MapAction][] = [
      [0, SETTINGS],
      [0, { kind: "raise", percent: 10 }],
      [0, { kind: "scout", tile: tileAt(8) }],
      [0, { kind: "openOffice", cityId: 3 }],
      [0, { kind: "campaign", cityId: 3 }],
      [0, { kind: "poach", targetId: 3 }],
      [0, { kind: "closeOffice", cityId: 4 }],
      [0, { kind: "endTurn" }],
      [3, { kind: "endTurn" }],
    ];
    // A seed on which the poach works, so the target's book changes too.
    const seed = seedWhere((s) => roll(s) < CHANCE);
    let state = year([...SHARED, { companyId: 0, cityId: 4, hq: false }], { users: 1_000, headcount: 5 });
    for (const [id, action] of steps) {
      const copy = structuredClone(state);
      const next = act(state, id, action, seed);
      expect(state).toEqual(copy);
      state = next;
    }
    expect(company(state, 3).headcount).toBe(7);
  });
});
