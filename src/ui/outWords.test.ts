import { describe, expect, it } from "vitest";
import type { CareerRecord, Milestone } from "../state/careerRecord";
import { buyersBySeat } from "./careerTimeline";
import { outWords } from "./outWords";

/** A rival's exit, as the record keeps it. */
const out = (turn: number, seat: number, name: string, reason: "bankrupt" | "fired" | "acquired", buyer?: string): Milestone => ({
  kind: "rivalOut",
  turn,
  seat,
  name,
  founded: 1,
  reason,
  ...(buyer === undefined ? {} : { buyer }),
});

/** A newcomer taking a seat. */
const arrived = (turn: number, seat: number, name: string): Milestone => ({ kind: "rivalIn", turn, seat, name, pitch: "Something new." });

describe("the words for how a company went out", () => {
  it("a bought rival is never worded as fired", () => {
    // (Review Focus 5) Every screen's words for an exit come from here.
    expect(outWords("bankrupt")).toEqual({ short: "bankrupt", past: "went bankrupt", title: "Bankrupt" });
    expect(outWords("fired")).toEqual({ short: "founder fired", past: "founder fired", title: "Founder fired" });
    expect(outWords("acquired", "Nimbus")).toEqual({ short: "bought by Nimbus", past: "bought by Nimbus", title: "Bought by Nimbus" });
    expect(outWords("acquired", "you").short).toBe("bought by you");
    expect(outWords("acquired").short).toBe("bought by a rival");
    for (const buyer of ["Nimbus", null, undefined]) {
      expect(JSON.stringify(outWords("acquired", buyer))).not.toMatch(/fired|bankrupt/i);
    }
  });

  it("a buyer that is not named is a rival, and a failure is the same whoever is asked", () => {
    expect(outWords("acquired", null)).toEqual({ short: "bought by a rival", past: "bought by a rival", title: "Bought by a rival" });
    expect(outWords("acquired", "")).toEqual(outWords("acquired"));
    // A buyer means nothing to a company that failed.
    expect(outWords("bankrupt", "Nimbus")).toEqual(outWords("bankrupt"));
    expect(outWords("fired", "Nimbus")).toEqual(outWords("fired"));
  });

  it("who bought the company in each seat", () => {
    const record: CareerRecord = [
      // Seat 1: bought, then its newcomer lost to bankruptcy: the seat's last exit is not a buyout.
      out(3, 1, "Zipp", "acquired", "Nimbus"),
      arrived(5, 1, "Newco"),
      out(9, 1, "Newco", "bankrupt"),
      // Seat 2: bought by a rival, then its newcomer bought by the player: the last exit decides.
      out(4, 2, "Oakline", "acquired", "Nimbus"),
      arrived(6, 2, "Oakfresh"),
      out(12, 2, "Oakfresh", "acquired", "you"),
      // Seat 3: a buyout the record has no buyer for gives no entry.
      out(8, 3, "Nimbus", "acquired"),
    ];
    expect(buyersBySeat(record)).toEqual({ 2: "you" });
  });

  it("a seat whose last exit is a buyout has its buyer, and a firing or a failure has none", () => {
    expect(buyersBySeat([])).toEqual({});
    expect(buyersBySeat([out(3, 1, "Zipp", "acquired", "Nimbus"), out(4, 2, "Oakline", "fired"), out(5, 3, "Nimbus", "bankrupt")])).toEqual({ 1: "Nimbus" });
    // The player's own milestones and the newcomers say nothing of a buyer.
    expect(buyersBySeat([{ kind: "launch", turn: 2 }, { kind: "out", turn: 7, reason: "bankrupt" }, arrived(4, 1, "Newco")])).toEqual({});
  });
});
