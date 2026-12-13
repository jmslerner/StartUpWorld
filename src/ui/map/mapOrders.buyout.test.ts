import { describe, expect, it } from "vitest";
import type { MapCareerConfig } from "../../config";
import type { Company, CompanyId } from "../../engine/types";
import { actionBlocker, buyoutOdds, buyoutPrice } from "../../map";
import type { MapAction, MapCareerState } from "../../map";
import { act, BUYOUTS, buyoutBoard, TEAMS, teamBoard, withMap, withMapCompany } from "../../map/testKit";
import { draftFor } from "../../state/mapDraft";
import { money, percent } from "../format";
import { ordersView } from "./mapOrders";
import type { BuyoutOption, OrdersView } from "./mapOrders";

// buyoutBoard (src/map/testKit.ts): 1991, the player to move, every company with a closed year. Seat 1 is Zipp, a
// Blitzscaler worth about six tenths of the player; seat 2 Oakline, a Bootstrapper worth $0; seat 3 Nimbus, the Incumbent.
// Only Oakline is weak enough to bid for; the player's hype is level with theirs.

const PLAYER = 0;
const ZIPP = 1;
const OAKLINE = 2;
const NIMBUS = 3;

/** The orders panel's view for the board on this config, no tile selected. */
const viewOf = (state: MapCareerState, config: MapCareerConfig = BUYOUTS): OrdersView => ordersView(state, draftFor(state, config), null, config);

/** The bids of a view; the view must have its group. */
const bidsOf = (view: OrdersView): readonly BuyoutOption[] => {
  if (view.buyouts === undefined) throw new Error("the view has no buyouts group");
  return view.buyouts;
};

const bidFor = (view: OrdersView, id: CompanyId): BuyoutOption => {
  const found = bidsOf(view).find((option) => option.key === `buyout:${id}`);
  if (found === undefined) throw new Error(`no bid for ${id}`);
  return found;
};

const bid = (targetId: CompanyId): MapAction => ({ kind: "buyout", targetId });

/** A state's company with its career facts replaced. */
const withCareer = (state: MapCareerState, id: CompanyId, patch: Partial<NonNullable<Company["career"]>>): MapCareerState =>
  withMapCompany(state, id, { career: { ...(state.companies[id]?.career as NonNullable<Company["career"]>), ...patch } });

/** The board's rules with every board's answer decided: always yes (1) or always no (0). */
const deciding = (answer: 0 | 1): MapCareerConfig => withMap({ buyout: { ...BUYOUTS.map.buyout, min: answer, max: answer } }, BUYOUTS);

describe("the orders panel's buyouts", () => {
  it("one bid for each rival in the game, as the poach group lists them", () => {
    const state = buyoutBoard();
    const view = viewOf(state);
    expect(bidsOf(view).map((option) => option.key)).toEqual(["buyout:1", "buyout:2", "buyout:3"]);
    expect(bidsOf(view).map((option) => option.key.replace("buyout", "poach"))).toEqual(view.poach.map((option) => option.key));
    expect(bidsOf(view).map((option) => option.action)).toEqual([bid(ZIPP), bid(OAKLINE), bid(NIMBUS)]);
    expect(bidsOf(view).map((option) => option.label)).toEqual(["Bid for Zipp", "Bid for Oakline", "Bid for Nimbus"]);
    // A rival that is out is not offered, as it is not among the poaches.
    const gone = withMapCompany(state, ZIPP, { out: { turn: 1, reason: "bankrupt", users: 0, headcount: 0 } });
    expect(bidsOf(viewOf(gone)).map((option) => option.key)).toEqual(["buyout:2", "buyout:3"]);
    expect(viewOf(gone).poach.map((option) => option.key)).toEqual(["poach:2", "poach:3"]);
    // The player's own company is never one of them.
    expect(bidsOf(view).some((option) => option.key === "buyout:0")).toBe(false);
  });

  it("each bid's block is the rules' own words", () => {
    const state = buyoutBoard();
    const view = viewOf(state);
    for (const option of bidsOf(view)) expect(option.blocked, option.key).toBe(actionBlocker(state, PLAYER, option.action, BUYOUTS));
    // Oakline may be bid for; Zipp and Nimbus are not weak enough yet.
    expect(bidFor(view, OAKLINE).blocked).toBeNull();
    expect(bidFor(view, ZIPP).blocked).toMatch(/^Zipp is not for sale yet: /);
    expect(bidFor(view, NIMBUS).blocked).toMatch(/^Nimbus is not for sale yet: /);

    // In the first year no company has closed one.
    const first = teamBoard(BUYOUTS);
    for (const option of bidsOf(viewOf(first))) {
      expect(option.blocked, option.key).toBe(actionBlocker(first, PLAYER, option.action, BUYOUTS));
      expect(option.blocked, option.key).toMatch(/ has not closed a year yet\.$/);
    }

    // After a bid, whatever the answer, there is no second.
    const after = act(state, PLAYER, bid(OAKLINE), 1, BUYOUTS);
    for (const option of bidsOf(viewOf(after))) expect(option.blocked, option.key).toBe("One bid a year.");
  });

  it("a bid's price, chance and reasons, in words", () => {
    const board = buyoutBoard();
    // Zipp short of cash and rescued once, and the player's hype above its own: every reason that raises a board's chance.
    const rescued = withCareer(withMapCompany(withMapCompany(board, ZIPP, { cash: 0, hype: 5 }), PLAYER, { hype: 40, cash: 50_000_000 }), ZIPP, { rescue: { turn: 1, reason: "bankrupt" } });
    const zipp = bidFor(viewOf(rescued), ZIPP);
    expect(zipp.reasons).toEqual(["A board starts at 50%", "It is short of cash: +30%", "It has been rescued before: +20%", "Your hype is above its own: +10%"]);
    expect(zipp.price).toBe(buyoutPrice(rescued, ZIPP, BUYOUTS));
    expect(zipp.chance).toBe(0.9);
    expect(zipp.chance).toBe(buyoutOdds(rescued, PLAYER, ZIPP, BUYOUTS).chance);
    expect(zipp.detail).toBe(`${money(zipp.price)} from your cash if its board says yes. 90% likely. A refusal costs only the order.`);
    expect(zipp.blocked).toBeNull();

    // The Bootstrapper's founder means to stay independent.
    const oakline = bidFor(viewOf(board), OAKLINE);
    expect(oakline.reasons).toEqual(["A board starts at 50%", "Its founder means to stay independent: −30%"]);
    expect(oakline.chance).toBe(0.2);
    expect(oakline.price).toBe(buyoutPrice(board, OAKLINE, BUYOUTS));
    expect(oakline.detail).toBe(`${money(oakline.price)} from your cash if its board says yes. 20% likely. A refusal costs only the order.`);

    // A public company's board is harder to move. (A true minus, as the cash warning writes it, never a hyphen.)
    const listed = withCareer(withMapCompany(board, NIMBUS, { hype: 80 }), NIMBUS, { listed: { turn: 1, valuation: 1_000_000, amount: 100_000 } });
    const nimbus = bidFor(viewOf(listed), NIMBUS);
    expect(nimbus.reasons).toEqual(["A board starts at 50%", "It is a public company: −20%"]);
    expect(nimbus.chance).toBe(0.3);
    for (const line of [...zipp.reasons, ...oakline.reasons, ...nimbus.reasons]) expect(line, line).not.toContain("-");

    // A plain board starts at the base, with nothing to add.
    expect(bidFor(viewOf(board), ZIPP).reasons).toEqual(["A board starts at 50%"]);
    expect(percent(bidFor(viewOf(board), ZIPP).chance)).toBe("50%");
  });

  it("a reason that changes nothing, as a tuned number may, still reads", () => {
    const flat = withMap({ buyout: { ...BUYOUTS.map.buyout, reasons: { runway: 0, rescued: 0.004, hype: -0.004, bootstrapper: 0, public: 0 } } }, BUYOUTS);
    const board = buyoutBoard(flat);
    const rescued = withCareer(withMapCompany(withMapCompany(board, ZIPP, { cash: 0, hype: 5 }), PLAYER, { hype: 40 }), ZIPP, { rescue: { turn: 1, reason: "bankrupt" } });
    const lines = bidFor(viewOf(rescued, flat), ZIPP).reasons;
    expect(lines).toEqual(["A board starts at 50%", "It is short of cash: 0%", "It has been rescued before: 0%", "Your hype is above its own: 0%"]);
    for (const line of lines) expect(line, line).not.toMatch(/NaN|undefined|[+−-]0%/);
    // The Bootstrapper's reason at 0 reads as 0, too.
    expect(bidFor(viewOf(board, flat), OAKLINE).reasons).toEqual(["A board starts at 50%", "Its founder means to stay independent: 0%"]);
  });

  it("no reason names a rival's style", () => {
    const board = buyoutBoard();
    const listed = withCareer(withMapCompany(board, NIMBUS, { hype: 80 }), NIMBUS, { listed: { turn: 1, valuation: 1_000_000, amount: 100_000 } });
    const rescued = withCareer(withMapCompany(withMapCompany(board, ZIPP, { cash: 0, hype: 5 }), PLAYER, { hype: 40 }), ZIPP, { rescue: { turn: 1, reason: "bankrupt" } });
    for (const state of [board, listed, rescued]) {
      for (const option of bidsOf(viewOf(state))) {
        expect(option.reasons.join(" "), option.key).not.toMatch(/Bootstrapper|Blitzscaler|Incumbent|Baseline/i);
        expect(`${option.detail} ${option.confirm}`, option.key).not.toMatch(/Bootstrapper|Blitzscaler|Incumbent|Baseline/i);
      }
    }
  });

  it("a bid asks first", () => {
    const state = buyoutBoard();
    for (const option of bidsOf(viewOf(state))) {
      const name = state.companies[option.action.kind === "buyout" ? option.action.targetId : 0]?.name;
      expect(option.confirm, option.key).toBe(
        `Bid ${money(option.price)} for ${name}? Its board answers at once. If it says yes you pay now, and the company is yours as the year closes. It cannot be undone.`,
      );
    }
    expect(bidFor(viewOf(state), OAKLINE).confirm).toBe(
      `Bid ${money(buyoutPrice(state, OAKLINE, BUYOUTS))} for Oakline? Its board answers at once. If it says yes you pay now, and the company is yours as the year closes. It cannot be undone.`,
    );
  });

  it("with the switch off there is no group", () => {
    const state = buyoutBoard();
    const on = viewOf(state, BUYOUTS);
    const off = viewOf(state, TEAMS);
    expect("buyouts" in off).toBe(false);
    expect(Object.keys(off).sort()).toEqual(["budget", "cash", "funding", "here", "left", "poach", "taken", "teams"]);
    // The view is the last build's: the same as the one with its group, less the group.
    const rest = { ...on };
    delete rest.buyouts;
    expect(off).toEqual(rest);
    expect(bidsOf(on)).toHaveLength(3);
  });

  it("bids taken this year, in words", () => {
    const yes = deciding(1);
    const won = act(buyoutBoard(yes), PLAYER, bid(OAKLINE), 1, yes);
    expect(viewOf(won, yes).taken).toEqual(["Bid for Oakline: its board said yes"]);
    const no = deciding(0);
    const lost = act(buyoutBoard(no), PLAYER, bid(OAKLINE), 1, no);
    expect(viewOf(lost, no).taken).toEqual(["Bid for Oakline: its board said no"]);
    // The other orders are worded as they were, beside it.
    expect(viewOf(buyoutBoard(yes), yes).taken).toEqual([]);
  });
});
