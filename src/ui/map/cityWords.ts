/**
 * What a city's type is called and what it is worth, in the words a player reads. Everything comes from the config's
 * `cityTypes`, so a tuned number is a tuned sentence. Plain language, in years: never "turn" or "quarter".
 */
import type { MapCareerConfig } from "../../config";
import type { CityType } from "../../map";

const NAMES: Readonly<Record<CityType, string>> = {
  consumerMetro: "Consumer metro",
  techValley: "Tech valley",
  financeHub: "Finance hub",
  universityTown: "University town",
  powerTown: "Power town",
  offshoreHub: "Offshore talent hub",
};

export const cityTypeName = (type: CityType): string => NAMES[type];

/** How big a market the type is: by the weight it has in the map's demand. */
export const marketWords = (type: CityType, config: MapCareerConfig): string => {
  const { demand } = config.map.cityTypes[type];
  if (demand >= 3) return "the largest market";
  if (demand >= 1.5) return "a large market";
  if (demand >= 1) return "a mid-sized market";
  return "a small market";
};

/** What an office in the type gives the company that has one there. */
export const bonusWords = (type: CityType, config: MapCareerConfig): string => {
  const { bonus, factor, privateShare } = config.map.cityTypes[type];
  const office = "for a company with an office here";
  switch (bonus) {
    case "productWork":
      return `Product work × ${factor} ${office}`;
    case "valuation":
      return `Valuation × ${factor} ${office}`;
    case "compute":
      return `Compute cost × ${factor} ${office}`;
    // Research is not in the game yet (Phase 5): the bonus is on the books and does nothing, and the words say so.
    case "research":
      return `Research × ${factor} ${office}, once research comes in a later version`;
    case "none":
      return privateShare > 0
        ? "No bonus, but a company with an office here gets first pick of some of each year's candidates"
        : `No bonus: ${marketWords(type, config)}`;
  }
};
