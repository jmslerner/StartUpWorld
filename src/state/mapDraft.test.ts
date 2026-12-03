import { describe, expect, it } from "vitest";
import { newGameSetup } from "../ai/names";
import { MAP_CAREER } from "../config";
import { CAREER_PITCHES } from "../engine/cast";
import type { Allocation } from "../engine/types";
import { createMapCareer, offWork, startYear } from "../map";
import type { MapCareerState } from "../map";
import { draftFor, refitDraft, settingsOf, workingCompany } from "./mapDraft";

const total = (split: Allocation): number => split.product + split.growth + split.recruiting;

/** Year 1 opened, the player with ten people split 6, 3 and 1 (its head count and last plan are what the draft reads). */
const ten = (): MapCareerState => {
  const state = startYear(createMapCareer(newGameSetup(1, "Check Co", "human", CAREER_PITCHES), 1, MAP_CAREER), 1, MAP_CAREER).state;
  return {
    ...state,
    companies: state.companies.map((company) =>
      company.id === 0 ? { ...company, headcount: 10, lastPlan: { ...company.lastPlan, allocation: { product: 6, growth: 3, recruiting: 1 } } } : company,
    ),
  };
};

/** The same year with a branch of the player's open. */
const withBranch = (state: MapCareerState): MapCareerState => {
  const other = state.map.cities.find((city) => !state.map.offices.some((office) => office.companyId === 0 && office.cityId === city.id));
  const office = { companyId: 0, cityId: other?.id ?? 0, hq: false, openedTurn: 1 };
  return { ...state, map: { ...state.map, offices: [...state.map.offices, office] } };
};

/** The same year with the player's raise taken. */
const withRaise = (state: MapCareerState): MapCareerState => ({
  ...state,
  map: {
    ...state.map,
    books: state.map.books.map((book, id) => (id === 0 ? { ...book, raise: { percent: 10, valuation: 1, amount: 1 } } : book)),
  },
});

describe("the player's draft on the map", () => {
  it("the working company is the head count less those off work", () => {
    const state = ten();
    expect(workingCompany(state).headcount).toBe(10);
    const branch = withBranch(state);
    expect(offWork(branch, 0, MAP_CAREER)).toBeGreaterThan(0);
    expect(workingCompany(branch).headcount).toBe(10 - offWork(branch, 0, MAP_CAREER));
    expect(workingCompany(branch).headcount).toBe(9);
    expect(workingCompany(withRaise(branch)).headcount).toBe(8);
    // Only the head count differs.
    expect({ ...workingCompany(branch), headcount: 10 }).toEqual(branch.companies[0]);
  });

  it("the draft's split sums to the people who work", () => {
    const state = withRaise(withBranch(ten()));
    const draft = draftFor(state);
    expect(total(draft.allocation)).toBe(workingCompany(state).headcount);
    expect(draft.layoffs).toBe(0);
    expect(draft.raisePercent).toBe(0);
  });

  it("refitDraft keeps the split's shape for the people left", () => {
    const before = ten();
    const draft = draftFor(before);
    expect(draft.allocation).toEqual({ product: 6, growth: 3, recruiting: 1 });
    const after = withBranch(before);
    const refit = refitDraft(draft, after);
    expect(total(refit.allocation)).toBe(9);
    expect(refit.allocation.product).toBeGreaterThan(refit.allocation.growth);
    expect(refit.allocation.growth).toBeGreaterThan(refit.allocation.recruiting);
    expect({ ...refit, allocation: draft.allocation }).toEqual(draft);
    // Layoffs the player chose leave fewer to split.
    expect(total(refitDraft({ ...draft, layoffs: 2 }, after).allocation)).toBe(7);
  });

  it("settingsOf sends the five settings", () => {
    const draft = { ...draftFor(ten()), marketing: 20_000, price: "premium" as const, layoffs: 1, hireLimit: 2, raisePercent: 20 };
    expect(settingsOf(draft)).toEqual({
      kind: "settings",
      allocation: draft.allocation,
      marketing: 20_000,
      price: "premium",
      layoffs: 1,
      hireLimit: 2,
    });
  });
});
