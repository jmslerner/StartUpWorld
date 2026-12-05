import { describe, expect, it } from "vitest";
import { CAREER_TEST, atTurn, newCareer } from "../engine/careerKit";
import { HUMAN, withCompany } from "../engine/testKit";
import { careerEndView } from "./careerEnd";
import { endView } from "./viewModel";

describe("the end of a career, when the player's company is marked as bought", () => {
  // The game never does this: the rules refuse a bid for the player's company and the save refuses a record in which
  // seat 0 went out as bought. So the end views write no words for it; they only must not break.
  const bought = withCompany(atTurn(newCareer(), 6), HUMAN, { out: { turn: 5, reason: "acquired", users: 0, headcount: 0 } });

  it("a player's company marked as bought, which the game never does, ends as a loss on stake and throws nothing", () => {
    const career = careerEndView(bought, [], CAREER_TEST);
    expect(career).toMatchObject({ kind: "stake-loss", won: false, sound: "loss", year: 1994 });
    expect(`${career?.title} ${career?.text}`).not.toMatch(/acquired|bought/i);
    expect(career?.standings.find((standing) => standing.you)?.out).toMatchObject({ reason: "acquired" });

    const race = endView(bought, CAREER_TEST);
    expect(race).toMatchObject({ kind: "stake-loss", won: false, sound: "loss" });
    expect(`${race?.title} ${race?.text}`).not.toMatch(/acquired|bought/i);
  });

  it("is the same with a rescue behind it", () => {
    const rescued = withCompany(bought, HUMAN, {
      career: { ...(bought.companies[HUMAN]?.career as NonNullable<(typeof bought.companies)[0]["career"]>), rescue: { turn: 3, reason: "bankrupt" } },
    });
    expect(careerEndView(rescued, [], CAREER_TEST)).toMatchObject({ kind: "stake-loss", won: false });
    expect(endView(rescued, CAREER_TEST)).toMatchObject({ kind: "stake-loss", won: false });
  });
});
