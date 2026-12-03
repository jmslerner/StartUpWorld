import { describe, expect, it } from "vitest";
import { actionBlocker, campaignCost, openingCost, orderBudget, projectYear } from "../../map";
import type { MapAction, MapCareerState } from "../../map";
import { act, MAP_TEST, withMapCompany } from "../../map/testKit";
import { draftFor } from "../../state/mapDraft";
import { money } from "../format";
import { ordersView } from "./mapOrders";
import type { OrdersView, OrderOption } from "./mapOrders";
import { board, cityName, tileAt } from "./testBoard";

const ordersOf = (state: MapCareerState, tile: number | null): OrdersView => ordersView(state, draftFor(state, MAP_TEST), tile, MAP_TEST);
const every = (view: OrdersView): OrderOption[] => [...view.here, ...view.funding, ...view.poach];
const opened3 = (): MapCareerState => act(board(), 0, { kind: "openOffice", cityId: 3 }, 1, MAP_TEST);

describe("the orders", () => {
  it("what a tile offers", () => {
    const keys = (tile: number, state = board()): string[] => ordersOf(state, tile).here.map((option) => option.key);
    expect(keys(tileAt(15))).toEqual([`scout:${tileAt(15)}`]);
    expect(keys(tileAt(9))).toEqual([`scout:${tileAt(9)}`, "open:3"]);
    expect(keys(tileAt(6))).toEqual([`scout:${tileAt(6)}`, "campaign:0"]);
    expect(keys(tileAt(9), opened3())).toEqual([`scout:${tileAt(9)}`, "close:3", "campaign:3"]);
    // A city the player has not seen offers nothing but a scout.
    expect(keys(tileAt(20))).toEqual([`scout:${tileAt(20)}`]);
    expect(ordersOf(board(), null).here).toEqual([]);
  });

  it("funding and poaching", () => {
    const view = ordersOf(board(), null);
    expect(view.funding.map((option) => option.key)).toEqual(["raise:10", "raise:20", "raise:30", "list"]);
    expect(view.poach.map((option) => option.key)).toEqual(["poach:1", "poach:2", "poach:3"]);
    expect(view.poach[2]?.label).toBe("Poach from Nimbus");
  });

  it("each order's block is the rules' own words", () => {
    for (const state of [board(), opened3()]) {
      for (const tile of [tileAt(6), tileAt(9), tileAt(20), tileAt(15)]) {
        for (const option of every(ordersOf(state, tile))) {
          expect(option.blocked).toBe(actionBlocker(state, 0, option.action, MAP_TEST));
        }
      }
    }
    expect(ordersOf(board(), null).funding[0]?.blocked).toMatch(/^A raise needs/);
  });

  it("opening costs grow with each branch, and the order says so", () => {
    const before = ordersOf(board(), tileAt(9)).here.find((option) => option.key === "open:3");
    const later = opened3();
    const scouted = act(later, 0, { kind: "scout", tile: tileAt(17) }, 1, MAP_TEST);
    const next = ordersOf(scouted, tileAt(20)).here.find((option) => option.key === "open:1");
    expect(openingCost(scouted, 0, MAP_TEST)).toBeGreaterThan(openingCost(board(), 0, MAP_TEST));
    expect(before?.detail).toContain(money(openingCost(board(), 0, MAP_TEST)));
    expect(next?.detail).toContain(money(openingCost(scouted, 0, MAP_TEST)));
    expect(next?.detail).toContain("costs more with each branch");
    expect(before?.detail).toContain("one person staffs it");
  });

  it("with cash at $0 every order with a cost is blocked with its reason, and scouting is not", () => {
    const broke = withMapCompany(opened3(), 0, { cash: 0 });
    const options = every(ordersOf(broke, tileAt(9)));
    const costing = options.filter((option) => ["openOffice", "campaign", "poach"].includes(option.action.kind));
    expect(costing.length).toBeGreaterThan(0);
    for (const option of costing) {
      expect(option.blocked).not.toBeNull();
      expect(option.blocked).toBe(actionBlocker(broke, 0, option.action, MAP_TEST));
    }
    expect(ordersOf(broke, tileAt(9)).here.find((option) => option.key.startsWith("campaign"))?.blocked).toBe(
      `Not enough cash: it costs $${campaignCost(broke, MAP_TEST).toLocaleString("en-US")}.`,
    );
    expect(ordersOf(broke, tileAt(9)).here.find((option) => option.key.startsWith("scout"))?.blocked).toBeNull();
  });

  it("only orders that cost or cannot be undone ask first", () => {
    const game = opened3();
    const view = ordersOf(game, tileAt(9));
    const city = cityName(3);
    expect(view.here.find((option) => option.key.startsWith("scout"))?.confirm).toBeNull();
    expect(view.here.find((option) => option.key === "campaign:3")?.confirm).toBe(
      `Run a campaign in ${city} for ${money(campaignCost(game, MAP_TEST))}? It cannot be undone.`,
    );
    expect(view.here.find((option) => option.key === "close:3")?.confirm).toBe(
      `Close the ${city} office? It refunds nothing; its person goes back to work next year. It cannot be undone.`,
    );
    const first = ordersOf(board(), tileAt(9)).here.find((option) => option.key === "open:3");
    expect(first?.confirm).toBe(`Open an office in ${city} for ${money(openingCost(board(), 0, MAP_TEST))}? It cannot be undone.`);
    for (const option of [...view.funding, ...view.poach]) expect(option.confirm).not.toBeNull();
    expect(first?.label).toBe(`Open an office in ${city}`);
  });

  it("a plan that ends below $0 warns", () => {
    const game = board();
    expect(ordersOf(game, null).cash.warning).toBeNull();
    const poor = withMapCompany(game, 0, { cash: -1_000_000 });
    const view = ordersOf(poor, null);
    const projected = projectYear(poor, 0, draftFor(poor, MAP_TEST), MAP_TEST).cash;
    expect(view.cash.projected).toBe(projected);
    expect(projected).toBeLessThan(0);
    expect(view.cash.warning).toBe(
      `This plan ends the year at ${money(projected).replace("-", "−")}. Below $0 the company needs its one rescue.`,
    );
  });

  it("orders left and the year's budget, and what was taken", () => {
    const game = board();
    expect(ordersOf(game, null)).toMatchObject({ left: 3, budget: 3, taken: [] });
    const after = act(game, 0, { kind: "scout", tile: tileAt(12) } satisfies MapAction, 1, MAP_TEST);
    expect(ordersOf(after, null)).toMatchObject({ left: 2, budget: 3, taken: ["Scouted round a tile"] });
    const branch = act(after, 0, { kind: "openOffice", cityId: 3 }, 1, MAP_TEST);
    expect(ordersOf(branch, null).taken).toEqual(["Scouted round a tile", `Opened an office in ${cityName(3)}`]);
    expect(ordersOf(branch, null).budget).toBe(orderBudget(branch.map, 0, MAP_TEST));
    expect(ordersOf(branch, null).budget).toBe(4);
  });
});
