import { describe, expect, it } from "vitest";
import { CAREER_TEST, atTurn, newCareer } from "../engine/careerKit";
import { BLITZ, resolve, withCompany } from "../engine/testKit";
import type { CompanyReport, TurnLog } from "../engine/types";
import { isCareerRecord, milestonesOf } from "./careerRecord";
import { isGame, isTurnLog } from "./shape";

/** As a save comes back from storage: plain JSON that shares nothing with the game it was made from. */
const saved = (value: unknown): unknown => JSON.parse(JSON.stringify(value));

const rivalOut = (reason: unknown, extra: Record<string, unknown> = {}): Record<string, unknown> => ({
  kind: "rivalOut",
  turn: 6,
  seat: 1,
  name: "Zipp",
  founded: 1,
  reason,
  ...extra,
});

describe("a bought rival in the career's record", () => {
  it("a rival's exit as bought is a milestone the record accepts; the player's is refused", () => {
    // A bought rival, with the buyer's name or without it.
    expect(isCareerRecord([rivalOut("acquired")], 4)).toBe(true);
    expect(isCareerRecord([rivalOut("acquired", { buyer: "Nimbus" })], 4)).toBe(true);
    expect(isCareerRecord(saved([rivalOut("acquired", { buyer: "Nimbus" })]), 4)).toBe(true);
    // The buyer is a name, never a number.
    expect(isCareerRecord([rivalOut("acquired", { buyer: 3 })], 4)).toBe(false);
    expect(isCareerRecord([rivalOut("acquired", { buyer: null })], 4)).toBe(false);
    // A reason of no kind is still no reason.
    expect(isCareerRecord([rivalOut("merged")], 4)).toBe(false);
    // The player's company is never bought: its rescue and its end take no such reason.
    expect(isCareerRecord([{ kind: "out", turn: 6, reason: "acquired" }], 4)).toBe(false);
    expect(isCareerRecord([{ kind: "rescued", turn: 6, reason: "acquired" }], 4)).toBe(false);
    // As before, every record of bankrupt and fired.
    for (const reason of ["bankrupt", "fired"]) {
      expect(isCareerRecord([rivalOut(reason)], 4), `rival ${reason}`).toBe(true);
      expect(isCareerRecord([{ kind: "out", turn: 6, reason }], 4), `out ${reason}`).toBe(true);
      expect(isCareerRecord([{ kind: "rescued", turn: 6, reason }], 4), `rescued ${reason}`).toBe(true);
    }
    // A record from before buyouts, with a fired rival and no buyer, is as good as it was.
    expect(isCareerRecord([{ kind: "launch", turn: 2 }, rivalOut("fired"), { kind: "rivalIn", turn: 7, seat: 1, name: "Newco", pitch: "x" }], 4)).toBe(true);
  });

  it("a year's log with a bought rival gives its milestone that reason", () => {
    const before = atTurn(newCareer(), 6);
    const { log, state } = resolve(before, {}, 1, CAREER_TEST);
    const report = log.companies[BLITZ] as CompanyReport;
    const bought: TurnLog = { ...log, companies: log.companies.map((each, seat) => (seat === BLITZ ? { ...report, out: "acquired" as const } : each)) };
    const milestones = milestonesOf(before, bought, state);
    expect(milestones).toContainEqual({ kind: "rivalOut", turn: 6, seat: BLITZ, name: "Zipp", founded: 1, reason: "acquired" });
    expect(milestones.filter((milestone) => milestone.kind === "out")).toEqual([]);
    expect(isCareerRecord(saved(milestones), 4)).toBe(true);
  });

  it("the save's shape knows the reason", () => {
    const state = withCompany(newCareer(), BLITZ, { out: { turn: 3, reason: "acquired", users: 0, headcount: 0 }, users: 0, headcount: 0 });
    expect(isGame(saved(state), CAREER_TEST)).toBe(true);
    expect(isGame(saved(withCompany(newCareer(), BLITZ, { out: { turn: 3, reason: "merged" as never, users: 0, headcount: 0 } })), CAREER_TEST)).toBe(false);

    const { log } = resolve(newCareer(), {}, 1, CAREER_TEST);
    const report = log.companies[BLITZ] as CompanyReport;
    const bought: TurnLog = { ...log, companies: log.companies.map((each, seat) => (seat === BLITZ ? { ...report, out: "acquired" as const } : each)) };
    expect(isTurnLog(saved(bought), 4)).toBe(true);
    expect(isTurnLog(saved({ ...log, companies: log.companies.map((each, seat) => (seat === BLITZ ? { ...report, out: "merged" } : each)) }), 4)).toBe(false);
  });
});
