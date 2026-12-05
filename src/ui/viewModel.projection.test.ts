import { describe, expect, it } from "vitest";
import { newGameSetup } from "../ai/names";
import { CAREER } from "../config";
import { DESIGN } from "../config.design";
import { atTurn } from "../engine/careerKit";
import { defaultPlan } from "../engine/plan";
import { projectTurn } from "../engine/project";
import { createGame } from "../engine/setup";
import { HUMAN, newGame } from "../engine/testKit";
import type { GameState } from "../engine/types";
import { viewFor } from "../engine/view";
import { planningView } from "./viewModel";

const career = (): GameState => atTurn(createGame(newGameSetup(1, "Acme"), CAREER), 1);

describe("the planning view's projection", () => {
  it("without a projection the view is as it was", () => {
    for (const [game, config] of [
      [newGame(), DESIGN],
      [career(), CAREER],
    ] as const) {
      const draft = defaultPlan(game.companies[HUMAN]);
      const read = projectTurn(viewFor(game, HUMAN), draft, config);
      expect(planningView(game, draft, config)).toEqual(planningView(game, draft, config, read));
    }
  });

  it("a given projection is the one read", () => {
    const game = career();
    const draft = defaultPlan(game.companies[HUMAN]);
    const read = projectTurn(viewFor(game, HUMAN), draft, CAREER);
    expect(planningView(game, draft, CAREER).warnings.some((w) => w.text.includes("This plan is expected to end"))).toBe(false);
    const given = planningView(game, draft, CAREER, { ...read, cash: -5 });
    expect(given.projection.cash).toBe(-5);
    expect(given.warnings.some((w) => /^This plan is expected to end 1990 at -\$5\. Below \$0 the company is rescued once/.test(w.text))).toBe(true);
  });
});
