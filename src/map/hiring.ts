// Hiring by reach (docs/map-career-rules.md, B9): an office in a city with a private share gives its company
// candidates that only it may hire. A company hires those first; the ones it does not hire join the shared pool,
// which is handed out as in the career, one candidate at a time in hype order.

import { MAP_CAREER } from "../config";
import type { MapCareerConfig } from "../config";
import { rulesForTurn } from "../engine/career";
import { handOutCandidates } from "../engine/hiring";
import type { HiringBid } from "../engine/hiring";
import type { CompanyId } from "../engine/types";
import { cityOf, officesOf } from "./reach";
import type { CityType, MapCareerState } from "./types";

/** The candidates one office in a city of this type brings its company: the type's private share of the year's `hiring.candidatesPerTurn`, rounded. */
export const privateCandidatesIn = (type: CityType, turn: number, config: MapCareerConfig = MAP_CAREER): number =>
  Math.round(config.map.cityTypes[type].privateShare * rulesForTurn(config, turn).hiring.candidatesPerTurn);

/**
 * The candidates only this company may hire this year: for each of its offices, the HQ among them, the city type's
 * private share of the year's `hiring.candidatesPerTurn`, rounded.
 */
export const privateCandidates = (state: MapCareerState, companyId: CompanyId, config: MapCareerConfig = MAP_CAREER): number => {
  return officesOf(state.map, companyId).reduce(
    (sum, office) => sum + privateCandidatesIn(cityOf(state.map, office.cityId).type, state.turn, config),
    0,
  );
};

/**
 * The year's hires. Each company first takes `min(wanted, private)` of its own candidates; the private candidates
 * nobody took join the `shared` ones, and that pool is handed out by `handOutCandidates` to the companies that still
 * want people. `hired` counts both kinds, `privateHired` the company's own; `picks` and `candidates` are the shared
 * pool's.
 */
export const hireByReach = (
  shared: number,
  bids: readonly (HiringBid & { readonly private: number })[],
): { hired: Record<number, number>; privateHired: Record<number, number>; picks: CompanyId[]; candidates: number } => {
  const privateHired: Record<number, number> = {};
  let spare = 0;
  for (const bid of bids) {
    const own = Math.max(0, bid.private);
    const taken = Math.max(0, Math.min(bid.wanted, own));
    privateHired[bid.id] = taken;
    spare += own - taken;
  }
  const candidates = shared + spare;
  const rest = handOutCandidates(
    candidates,
    bids.map(({ id, hype, tieKey, wanted }) => ({ id, hype, tieKey, wanted: wanted - (privateHired[id] as number) })),
  );
  const hired: Record<number, number> = {};
  for (const bid of bids) hired[bid.id] = (privateHired[bid.id] as number) + (rest.hired[bid.id] ?? 0);
  return { hired, privateHired, picks: rest.picks.slice(), candidates };
};
