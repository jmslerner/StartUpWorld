import { describe, expect, it } from "vitest";
import type { OrderOption } from "./mapOrders";
import { askOrder, openQuestion } from "./orderQuestion";

const campaign: OrderOption = {
  key: "campaign:3",
  action: { kind: "campaign", cityId: 3 },
  label: "Run a campaign in Testville",
  detail: "$40K",
  blocked: null,
  confirm: "Spend $40K on a campaign in Testville?",
};
const scout: OrderOption = { ...campaign, key: "scout:17", action: { kind: "scout", tile: 17 }, confirm: null };

describe("an order's question", () => {
  it("is asked only for an order with a question, while orders can be given", () => {
    expect(askOrder(campaign, { turn: 1, career: 4, planning: true })).toEqual({ order: campaign, turn: 1, career: 4 });
    expect(askOrder(scout, { turn: 1, career: 4, planning: true })).toBeNull();
    expect(askOrder(campaign, { turn: 1, career: 4, planning: false })).toBeNull();
    expect(askOrder(campaign, { turn: null, career: 4, planning: true })).toBeNull();
  });

  it("stays open only in the year and the career it was asked in", () => {
    const asked = askOrder(campaign, { turn: 1, career: 4, planning: true });
    expect(openQuestion(asked, { turn: 1, career: 4, planning: true })).toBe(asked);
    // The year ended: a 1990 order is never applied in 1991, at 1991's price.
    expect(openQuestion(asked, { turn: 2, career: 4, planning: true })).toBeNull();
    // The rivals are moving, or the career is over or gone.
    expect(openQuestion(asked, { turn: 1, career: 4, planning: false })).toBeNull();
    expect(openQuestion(asked, { turn: null, career: 4, planning: true })).toBeNull();
    // Another career, even on the same year.
    expect(openQuestion(asked, { turn: 1, career: 5, planning: true })).toBeNull();
    expect(openQuestion(null, { turn: 1, career: 4, planning: true })).toBeNull();
  });
});
