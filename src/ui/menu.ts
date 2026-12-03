// The first screen's menu: which modes it offers, what each starts, and the saves it offers to resume. On a desktop
// that can draw the map, Career is the map career and Classic career today's; elsewhere the menu is today's. The
// machine is probed once, on the first ask, never on import.

import type { CareerGameConfig } from "../config";
import { yearOf } from "../engine/career";
import type { CareerPoint } from "../state/gameStore";
import type { MapPoint } from "../state/mapSave";
import type { SegmentedOption } from "./components/Segmented";
import { quarter } from "./format";
import { canDrawOffice, DESKTOP_QUERY } from "./officeView";

/**
 * The answer asked once, on the first call, and kept: later calls return it without probing again. Never throws. The
 * window is asked first: a phone or a small window never makes a WebGL context to probe.
 */
export const onceProbe = (canDraw: () => boolean, desktop: () => boolean): (() => boolean) => {
  let answer: boolean | null = null;
  return () => {
    if (answer === null) {
      try {
        answer = desktop() && canDraw();
      } catch {
        answer = false;
      }
    }
    return answer;
  };
};

const desktopWindow = (): boolean => typeof window !== "undefined" && typeof window.matchMedia === "function" && window.matchMedia(DESKTOP_QUERY).matches;

/** This machine can play the map career: WebGL 2, in a desktop window. Probes WebGL on its first call only, and only in a desktop window. */
export const mapCareerHere: () => boolean = onceProbe(() => canDrawOffice(), desktopWindow);

export type MenuMode = "race" | "career" | "classic";

/** The first screen's note for a map save this build refused (another version's, or a record it cannot read), then removed. */
export const REFUSED_NOTE = "Your saved map career cannot be resumed by this version of the game.";

const RACE: SegmentedOption<MenuMode> = { key: "race", label: "Quick race", sub: "5 years" };

export const menuModes = (mapCareer: boolean): readonly SegmentedOption<MenuMode>[] =>
  mapCareer
    ? [RACE, { key: "career", label: "Career", sub: "1990 to 2038, on a map" }, { key: "classic", label: "Classic career", sub: "1990 to 2038" }]
    : [RACE, { key: "career", label: "Career", sub: "1990 to 2038" }];

/** The game a mode starts: on a map desktop Career is the map career. */
export const startTarget = (mode: MenuMode, mapCareer: boolean): "race" | "career" | "map" =>
  mode === "race" ? "race" : mode === "career" && mapCareer ? "map" : "career";

export interface ResumeButton {
  readonly key: "race" | "career" | "map";
  readonly label: string;
}

/** The saves the first screen offers: on a map desktop the map career's and the classic one's, by name; the race's. */
export const resumeButtons = (input: {
  readonly mapCareer: boolean;
  readonly race: number | null;
  readonly career: CareerPoint | null;
  readonly map: MapPoint | null;
  readonly config: CareerGameConfig;
}): readonly ResumeButton[] => {
  const { mapCareer, race, career, map, config } = input;
  // A career that ran to its end is dated in its last year, never the one after.
  const year = (point: CareerPoint): number => yearOf(Math.min(point.turn, config.game.maxTurns), config.career);
  const careerLabel = (point: CareerPoint, which: string): string =>
    `${point.over ? `See how your ${which} ended` : `Resume your ${which}`} (${year(point)})`;
  const buttons: ResumeButton[] = [];
  if (mapCareer && map !== null) buttons.push({ key: "map", label: careerLabel(map, "career") });
  if (career !== null) buttons.push({ key: "career", label: careerLabel(career, mapCareer ? "classic career" : "career") });
  if (race !== null) buttons.push({ key: "race", label: `Resume your race (${quarter(race)})` });
  return buttons;
};
