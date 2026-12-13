// A map career's opening state (docs/map-career-rules.md, B3 to B6): the career's own opening state with the map
// added last. Every company has its HQ in its home city and the Incumbent its branches; the Incumbent's starting
// users are spread over the tiles it reaches (ruling 7); each company sees 4 hexes round its offices and has its reach
// in view. No year is open yet: no orders, no movers, every year book empty, and no valuation closed (0 for every company).

import { MAP_CAREER } from "../config";
import type { MapCareerConfig } from "../config";
import { splitByWeights } from "../engine/formulas";
import { createGame } from "../engine/setup";
import type { Company, GameSetup, GameState } from "../engine/types";
import { freshFog, revealed } from "./fog";
import { generateMap, incumbentBranchCities } from "./generate";
import { choiceView, homeChoiceOf } from "./home";
import { presenceOf } from "./reach";
import type { City, Generated, MapCareerState, MapGrid, MapState, Office, YearBook } from "./types";

/** A company's year book before it has done anything: the company as it stands, nothing paid, nothing done. */
export const emptyBook = (company: Company): YearBook => ({
  opened: company,
  settings: null,
  raise: null,
  listing: null,
  paid: { offices: 0, campaigns: 0, poaching: 0 },
  poach: null,
  poachedOut: 0,
  closedBranches: 0,
  cashAtEndTurn: null,
  actions: [],
  events: [],
});

/**
 * A company's users spread over the tiles it reaches, by demand × presence, by largest remainder, so the tiles sum
 * to the company's users. A company with users must reach some demand.
 */
const startingTileUsers = (map: MapState, company: Company, config: MapCareerConfig): Uint32Array => {
  const tileUsers = new Uint32Array(map.grid.width * map.grid.height);
  if (company.users <= 0) return tileUsers;
  const presence = presenceOf(map, company.id, config);
  const weights = Array.from(presence, (here, tile) => here * (map.grid.demand[tile] as number));
  if (!weights.some((weight) => weight > 0)) {
    throw new Error(`${company.name} has users but reaches no tile with demand.`);
  }
  tileUsers.set(splitByWeights(company.users, weights));
  return tileUsers;
};

/** A career's opening state with a map added: the grid, the cities and the offices given, the users and fog worked out. */
export const buildMapState = (
  game: GameState,
  layout: { grid: MapGrid; cities: readonly City[]; offices: readonly Office[]; generated: Generated },
  config: MapCareerConfig,
): MapCareerState => {
  const tiles = layout.grid.width * layout.grid.height;
  const zeros = game.companies.map(() => 0);
  const placed: MapState = {
    grid: layout.grid,
    cities: layout.cities.slice(),
    offices: layout.offices.slice(),
    units: [],
    tileUsers: game.companies.map(() => new Uint32Array(tiles)),
    tileCarry: new Uint32Array(tiles),
    fog: game.companies.map(() => new Uint8Array(tiles)),
    turnOrder: [],
    mover: 0,
    ordersLeft: zeros,
    actionsTaken: zeros.slice(),
    campaigns: [],
    poached: [],
    open: false,
    generated: layout.generated,
    books: game.companies.map(emptyBook),
    lastValuation: zeros.slice(),
  };
  const map: MapState = {
    ...placed,
    tileUsers: game.companies.map((company) => startingTileUsers(placed, company, config)),
    fog: game.companies.map((company) => freshFog(placed, company.id, config)),
  };
  return { ...game, map };
};

/**
 * A new map career: the career's opening state for the setup, on the seed's map. The Incumbent takes the first home
 * and its branch cities, and the startups the other three homes in seat order. Refuses any setup but one Incumbent
 * and three startups. With a `home`, the player's HQ (seat 0) is there instead of in the generator's city, and the
 * player has seen the ground it was shown while choosing; a city that is not offered is refused.
 */
export const createMapCareer = (
  setup: GameSetup,
  seed: number,
  config: MapCareerConfig = MAP_CAREER,
  home?: number,
): MapCareerState => {
  const incumbents = setup.seats.filter((seat) => seat.archetype === "incumbent").length;
  const startups = setup.seats.filter((seat) => seat.archetype === "startup").length;
  if (setup.seats.length !== 4 || incumbents !== 1 || startups !== 3) {
    throw new Error("A map career needs one Incumbent and three startups.");
  }
  const game = createGame(setup, config);
  const { grid, cities, homes, spread, tries } = generateMap(seed, config);
  const [incumbentHome, ...startupHomes] = homes;
  if (incumbentHome === undefined) throw new Error("The map has no home for the Incumbent.");

  const choice = home === undefined ? null : homeChoiceOf(setup, seed, config);
  if (home !== undefined && !choice?.candidates.includes(home)) throw new Error("That city cannot be your home.");

  const offices: Office[] = [];
  let startup = 0;
  for (const company of game.companies) {
    if (company.archetype === "incumbent") {
      offices.push({ companyId: company.id, cityId: incumbentHome, hq: true, openedTurn: 1 });
      for (const cityId of incumbentBranchCities(cities, incumbentHome, grid.width, config)) {
        offices.push({ companyId: company.id, cityId, hq: false, openedTurn: 1 });
      }
    } else {
      const generatedHome = startupHomes[startup];
      if (generatedHome === undefined) throw new Error(`The map has no home for ${company.name}.`);
      const cityId = company.id === 0 && home !== undefined ? home : generatedHome;
      offices.push({ companyId: company.id, cityId, hq: true, openedTurn: 1 });
      startup += 1;
    }
  }
  const generated: Generated = { spread, tries, fallback: spread > config.map.homes.maxSpread };
  const built = buildMapState(game, { grid, cities, offices, generated }, config);
  if (choice === null) return built;
  const seen = revealed(built.map.fog[0] as Uint8Array, choiceView(built, choice, config), 1);
  return { ...built, map: { ...built.map, fog: built.map.fog.map((own, id) => (id === 0 ? seen : own)) } };
};
