// The map engine's public surface. Everything here is pure: no UI, no clock, no globals. The test helpers in
// testKit.ts are not part of it.

export { distance, hexToPoint, neighbourTiles, pointToHex, range, ring, tileDistance, tilesWithin, toAxial, toTile } from "./hex";
export type { Axial } from "./hex";
export type {
  BuyoutClosed,
  BuyoutDeal,
  BuyoutReason,
  City,
  CityType,
  FogLevel,
  Generated,
  MapAction,
  MapCareerRecord,
  MapCareerState,
  MapCompanyView,
  MapEvent,
  MapGrid,
  MapLog,
  MapSettings,
  MapState,
  MapStep,
  MapUnit,
  MapYearLog,
  Office,
  Terrain,
  TileIndex,
  UnitKind,
  YearBook,
} from "./types";
export { demandFor, drawMap, generateMap, incumbentBranchCities } from "./generate";
export type { DrawnMap, GeneratedMap } from "./generate";
export { CITY_NAMES } from "./cityNames";
export { bonusFactor, branchesOf, citiesInRange, cityOf, demandReached, hasBonus, officeRadius, officesOf, presenceOf, sharedCities } from "./reach";
export { campaignBoostOf, groundOf, teamPresenceOf } from "./ground";
export type { Ground } from "./ground";
export { citySeen, freshFog, refreshView, revealed, scoutBlocker, scouted } from "./fog";
export { mapViewFor } from "./view";
export { choiceView, homeChoiceOf, homePreview } from "./home";
export type { HomeChoice } from "./home";
export { buildMapState, createMapCareer, emptyBook } from "./setup";
export { branchRent, campaignCost, climateFor, computeOf, offWork, openingCost, orderBudget, rentOf, runwayAfter, yearNewUsers } from "./money";
export { bidsMade, buyerOf, buyoutOdds, buyoutPrice, pendingBuyouts, weakenedBy } from "./buyout";
export type { Weakness } from "./buyout";
export {
  crowdingOf,
  hiresPaid,
  nextUnitNumber,
  reachable,
  stepCost,
  talentAt,
  teamsOn,
  teamWorkAt,
  unitCap,
  unitOf,
  unitPrice,
  unitSight,
  unitsOf,
  unitUpkeep,
  unitWork,
  walkCost,
  walkCosts,
} from "./units";
export type { WalkCosts } from "./units";
export { actionBlocker, actionSeed, applyAction } from "./actions";
export { splitTileMarket, spreadByWeights, takeFromTiles } from "./market";
export { hireByReach, privateCandidates, privateCandidatesIn } from "./hiring";
export { estimateMarket, projectYear } from "./project";
export type { MapProjection, MarketEstimate } from "./project";
export { endYear, resolveYear, startYear, turnOrderOf } from "./year";
export { replayMapCareer } from "./replay";
