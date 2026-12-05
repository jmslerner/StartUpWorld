import { describe, expect, it } from "vitest";
import { homePreview } from "../../map";
import type { HomeChoice, MapCareerState } from "../../map";
import { MAP_TEST } from "../../map/testKit";
import { FOUR_SEATS } from "../../engine/testKit";
import { bonusWords, cityTypeName, marketWords } from "./cityWords";
import { homeChoiceView } from "./homeChoice";

/** The preview of the first seed whose choice offers three cities. */
const preview = (): { state: MapCareerState; choice: HomeChoice } => {
  for (let seed = 1; seed < 400; seed++) {
    const found = homePreview(FOUR_SEATS, seed, MAP_TEST);
    if (found.choice.candidates.length === 3) return found;
  }
  throw new Error("no seed offers three cities");
};

describe("the home choice", () => {
  it("the options are the cities offered, in order, with their words", () => {
    const { state, choice } = preview();
    const view = homeChoiceView(state, choice, null, MAP_TEST);
    expect(view.options.map((option) => option.cityId)).toEqual(choice.candidates);
    view.options.forEach((option) => {
      const city = state.map.cities[option.cityId];
      expect(option).toMatchObject({
        tile: city?.tile,
        name: city?.name,
        type: cityTypeName(city?.type ?? "powerTown"),
        bonus: bonusWords(city?.type ?? "powerTown", MAP_TEST),
        market: marketWords(city?.type ?? "powerTown", MAP_TEST),
      });
      expect(option.privateHires).toBeGreaterThanOrEqual(0);
    });
    expect(view.picked).toBeNull();
    expect(view.note).toBeNull();
  });

  it("a city offered, selected, is picked", () => {
    const { state, choice } = preview();
    const options = homeChoiceView(state, choice, null, MAP_TEST).options;
    options.forEach((option) => {
      const view = homeChoiceView(state, choice, option.tile, MAP_TEST);
      expect(view.picked).toEqual(option);
      expect(view.note).toBeNull();
    });
  });

  it("a tile that is not a city offered says why", () => {
    const { state, choice } = preview();
    const fog = state.map.fog[0] as Uint8Array;
    const cityAt = state.map.grid.cityAt;
    const seenGround = fog.findIndex((level, tile) => level !== 0 && cityAt[tile] === -1);
    const unexplored = fog.findIndex((level) => level === 0);
    expect(seenGround).toBeGreaterThanOrEqual(0);
    expect(unexplored).toBeGreaterThanOrEqual(0);
    expect(homeChoiceView(state, choice, seenGround, MAP_TEST)).toMatchObject({ picked: null, note: "Choose a city." });
    expect(homeChoiceView(state, choice, unexplored, MAP_TEST)).toMatchObject({
      picked: null,
      note: "Not explored yet: choose one of the cities listed.",
    });
  });
});
