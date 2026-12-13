import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import type { MapCareerConfig } from "../../config";
import { BUYOUTS, buyoutBoard, TEAMS } from "../../map/testKit";
import { draftFor } from "../../state/mapDraft";
import type { MapCareerState } from "../../map";
import { ordersView } from "./mapOrders";
import type { OrdersView } from "./mapOrders";
import { OrdersPanel } from "./OrdersPanel";

// The Orders panel's "Buy out a rival" group, on buyoutBoard (src/map/testKit.ts): 1991, the player to move, every
// company with a closed year. Seat 1 is Zipp, not weak enough to bid for; seat 2 Oakline, worth $0 and weak; seat 3
// Nimbus, the Incumbent, not weak.

const viewOf = (state: MapCareerState, config: MapCareerConfig = BUYOUTS): OrdersView => ordersView(state, draftFor(state, config), null, config);

/** The panel's text with the markup taken out; a list of lines when asked, each element on a line of its own. */
const textOf = (view: OrdersView): string => renderToStaticMarkup(createElement(OrdersPanel, { view, onOrder: () => {}, onAsk: () => {}, onShow: () => {} }));
const wordsOf = (view: OrdersView): string => textOf(view).replace(/<[^>]*>/g, "\n").replace(/\n+/g, "\n");

describe("the orders panel's Buy out a rival group", () => {
  it("is a group of its own, under the poach group, with a button for each rival", () => {
    const html = textOf(viewOf(buyoutBoard()));
    expect(html).toContain("Buy out a rival");
    expect(html.indexOf("Poach from a rival")).toBeGreaterThan(-1);
    expect(html.indexOf("Buy out a rival")).toBeGreaterThan(html.indexOf("Poach from a rival"));
    for (const name of ["Zipp", "Oakline", "Nimbus"]) expect(html).toContain(`Bid for ${name}`);
    // A bid is a button as the other groups' are, and it asks before it is given.
    const view = viewOf(buyoutBoard());
    expect(view.buyouts?.every((option) => option.confirm !== null)).toBe(true);
  });

  it("says why a bid is blocked, in the button's title and under it, and what moves the chance under one that is not", () => {
    const view = viewOf(buyoutBoard());
    const zipp = view.buyouts?.find((option) => option.key === "buyout:1");
    const oakline = view.buyouts?.find((option) => option.key === "buyout:2");
    if (zipp === undefined || oakline === undefined) throw new Error("no bids for Zipp and Oakline");
    expect(zipp.blocked).not.toBeNull();
    expect(oakline.blocked).toBeNull();
    const words = wordsOf(view);
    // The blocked bid says the rules' reason word for word; its reasons are not listed.
    expect(words).toContain(zipp.blocked as string);
    // The one that can be given has its detail and, under it, a line for each reason: the first is the board's start.
    expect(words).toContain(oakline.detail);
    expect(oakline.reasons.length).toBeGreaterThan(1);
    for (const reason of oakline.reasons) expect(words).toContain(reason);
    // The reasons of a bid that is blocked are not shown, as it cannot be given: the board's start is told once, for Oakline's.
    expect(words.split("\n").filter((line) => line === oakline.reasons[0])).toHaveLength(1);
  });

  it("lists the reasons one a line", () => {
    const view = viewOf(buyoutBoard());
    const oakline = view.buyouts?.find((option) => option.key === "buyout:2");
    if (oakline === undefined) throw new Error("no bid for Oakline");
    const lines = wordsOf(view).split("\n");
    const at = lines.indexOf(oakline.reasons[0]);
    expect(at).toBeGreaterThan(-1);
    expect(lines.slice(at, at + oakline.reasons.length)).toEqual(oakline.reasons);
  });

  it("is not there with the switch off, nor with no rival to bid for", () => {
    const off = viewOf(buyoutBoard(), TEAMS);
    expect(off.buyouts).toBeUndefined();
    expect(textOf(off)).not.toContain("Buy out a rival");
    expect(textOf(off)).not.toContain("Bid for");
    const none: OrdersView = { ...viewOf(buyoutBoard()), buyouts: [] };
    expect(textOf(none)).not.toContain("Buy out a rival");
  });
});
