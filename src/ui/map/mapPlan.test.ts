import { describe, expect, it } from "vitest";
import { projectYear } from "../../map";
import { act, MAP_TEST } from "../../map/testKit";
import { draftFor, workingCompany } from "../../state/mapDraft";
import { mapPlanningView } from "./mapPlan";
import { board } from "./testBoard";

describe("the plan on the map", () => {
  it("the projection is the map's", () => {
    const game = board();
    const draft = draftFor(game, MAP_TEST);
    expect(mapPlanningView(game, draft, MAP_TEST).projection).toEqual(projectYear(game, 0, draft, MAP_TEST));
  });

  it("the team counts the people who work this year", () => {
    const game = act(board(), 0, { kind: "openOffice", cityId: 3 }, 1, MAP_TEST);
    const draft = { ...draftFor(game, MAP_TEST), layoffs: 0 };
    const headcount = game.companies[0]?.headcount ?? 0;
    expect(workingCompany(game, MAP_TEST).headcount).toBe(headcount - 1);
    expect(mapPlanningView(game, draft, MAP_TEST).available).toBe(headcount - 1);
    const laid = { ...draft, layoffs: 1 };
    expect(mapPlanningView(game, laid, MAP_TEST).available).toBe(headcount - 1 - 1);
  });
});
