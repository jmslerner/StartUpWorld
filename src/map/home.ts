// The player's choice of home (docs/map-career-rules.md, ruling 30). The player is seat 0, the first startup, so the
// generator gives it the second home. It may instead take a free city near that one: a city that is no company's home
// and none of the Incumbent's branch cities, within `homeChoice.radius` hexes. While choosing, the player sees
// `homeChoice.viewRadius` hexes round each city offered and nothing else; what it saw stays seen.

import { MAP_CAREER } from "../config";
import type { MapCareerConfig } from "../config";
import type { GameSetup } from "../engine/types";
import { generateMap, incumbentBranchCities } from "./generate";
import { tileDistance, tilesWithin } from "./hex";
import { createMapCareer } from "./setup";
import type { City, MapCareerState, TileIndex } from "./types";

export interface HomeChoice {
  /** The city the generator gives the player: a pilot's home. */
  readonly generated: number;
  /** City ids: `generated` first, then the others nearest first, the lower id on a tie. */
  readonly candidates: readonly number[];
}

/** The cities the player may choose for its HQ. Throws unless seat 0 is a startup. */
export const homeChoiceOf = (setup: GameSetup, seed: number, config: MapCareerConfig = MAP_CAREER): HomeChoice => {
  if (setup.seats[0]?.archetype !== "startup") throw new Error("Only a startup chooses a home.");
  const { cities, homes, grid } = generateMap(seed, config);
  const generated = homes[1];
  const incumbent = homes[0];
  if (generated === undefined || incumbent === undefined) throw new Error("The map has no home for the player.");
  const { radius, most } = config.map.homeChoice;
  const taken = new Set([...homes, ...incumbentBranchCities(cities, incumbent, grid.width, config)]);
  const from = (city: City): number => tileDistance((cities[generated] as City).tile, city.tile, grid.width);
  const near = cities
    .filter((city) => !taken.has(city.id) && from(city) <= radius)
    .sort((a, b) => from(a) - from(b) || a.id - b.id)
    .map((city) => city.id);
  return { generated, candidates: [generated, ...near].slice(0, most) };
};

/** The tiles the player sees while choosing: within `homeChoice.viewRadius` of each candidate, ascending. */
export const choiceView = (state: MapCareerState, choice: HomeChoice, config: MapCareerConfig = MAP_CAREER): TileIndex[] => {
  const { width, height } = state.map.grid;
  const tiles = new Set<TileIndex>();
  for (const id of choice.candidates) {
    const city = state.map.cities[id] as City;
    for (const tile of tilesWithin(city.tile, config.map.homeChoice.viewRadius, width, height)) tiles.add(tile);
  }
  return [...tiles].sort((a, b) => a - b);
};

/** The map before the choice: the opening state with the player's HQ taken away and its fog in view on choiceView only. */
export const homePreview = (
  setup: GameSetup,
  seed: number,
  config: MapCareerConfig = MAP_CAREER,
): { state: MapCareerState; choice: HomeChoice } => {
  const choice = homeChoiceOf(setup, seed, config);
  const opening = createMapCareer(setup, seed, config);
  const fog = new Uint8Array(opening.map.fog[0]?.length ?? 0);
  for (const tile of choiceView(opening, choice, config)) fog[tile] = 2;
  const map = {
    ...opening.map,
    offices: opening.map.offices.filter((office) => office.companyId !== 0),
    fog: opening.map.fog.map((own, id) => (id === 0 ? fog : own)),
  };
  return { state: { ...opening, map }, choice };
};
