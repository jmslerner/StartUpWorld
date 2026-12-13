/**
 * The map career's start tour: the career's steps (without the 3D office's line), with two more after the goal, on
 * the map and on the orders (with a word on dev teams while they are in the game), and End said again for the rivals'
 * moves. Remembered under its own key, so a player who has seen the career's tour still sees the map's once.
 */
import type { MapCareerConfig } from "../../config";
import type { StorageLike } from "../../state/gameStore";
import { tourSteps } from "../careerTour";
import type { TourStep, TourTarget } from "../careerTour";

/** Where the browser remembers that the map's tour was finished or skipped, apart from the career's and the saves. */
export const MAP_TOUR_KEY = "startupworld:map-tour:v1";

const plural = (count: number, one: string, many: string): string => `${count} ${count === 1 ? one : many}`;

export const mapTourSteps = (config: MapCareerConfig): readonly TourStep[] => {
  const { reach, orders, units } = config.map;
  /** A dev team wins users where it stands: teams are in the game and have presence above 0. */
  const winsGround = units.cap.max > 0 && reach.teamPresence > 0;
  const city: TourStep = {
    id: "city",
    target: "map",
    title: "Your city",
    text:
      `Your headquarters is in your home city. It reaches the tiles within ${plural(reach.hqRadius, "hex", "hexes")} of it, ` +
      "and you win users only on tiles you reach. Tiles in your colour are where you have the most users.",
  };
  const office: TourStep = {
    id: "office",
    target: "orders",
    title: "Orders",
    text:
      `You have a few orders a year: ${plural(orders.base, "order", "orders")}, and ${orders.perBranch} more for each branch. ` +
      "To open an office, select a city you have seen on the map, then choose to open one there. Each order happens at once." +
      (units.cap.max > 0
        ? ` A dev team, hired with an order where you have an office, walks the map${winsGround ? ", builds your product faster and wins you users where it stands." : " and builds your product faster."}`
        : ""),
  };
  return tourSteps(config, { office: false }).flatMap((step): TourStep[] => {
    if (step.id === "goal") return [step, city, office];
    if (step.id === "end") return [{ ...step, text: "When your orders and plan look right, press End. Your rivals move, then the year plays out." }];
    if (step.id === "report") return [{ ...step, text: "The report shows the users you won, city by city, your cash and what your rivals did. Open it again any time with Last report." }];
    return [step];
  });
};

/** The tab a step's target is on: the orders, the plan and the cash are on the Plan tab; everything else is always in view. */
export const mapTabFor = (target: TourTarget | null): "plan" | null =>
  target === "orders" || target === "team" || target === "money" || target === "cash" ? "plan" : null;

/** Seen once finished or skipped; missing or blocked storage reads as seen. */
export const readMapTourSeen = (storage: Pick<StorageLike, "getItem"> | null): boolean => {
  if (storage === null) return true;
  try {
    return storage.getItem(MAP_TOUR_KEY) !== null;
  } catch {
    return true;
  }
};

/** Remembers that the map's tour was finished or skipped; a full or blocked storage throws nothing. */
export const writeMapTourSeen = (storage: Pick<StorageLike, "setItem"> | null, how: "done" | "skipped"): void => {
  try {
    storage?.setItem(MAP_TOUR_KEY, how);
  } catch {
    // The flag is a convenience: losing it only means the tour may show again.
  }
};
