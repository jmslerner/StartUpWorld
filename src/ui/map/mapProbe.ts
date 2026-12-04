/**
 * The map career's hook for the browser checks: `window.__mapCareer`, installed by the map career's screen on mount
 * and taken off on unmount. It reads the store, the live map world, the scene shown and the rivals' runner, and changes
 * nothing. Nothing in the game reads it; scripts/map-career-check.mjs drives it.
 */
import type { MapCareerConfig } from "../../config";
import { yearOf } from "../../engine/career";
import { actionBlocker, mapViewFor } from "../../map";
import type { MapGame, MapPhase } from "../../state/mapStore";
import type { RivalRunner } from "../../state/mapRivals";
import { PLAYER_ID } from "../../state/player";
import type { ScreenPoint } from "../../world/types/handle";
import type { MapScene, MapWorldStats } from "../../world/types/map";
import type { MapViewState } from "../../world/map/mountMapWorld";

/** Where the screen installs the probe. */
export const MAP_PROBE_GLOBAL = "__mapCareer";

export interface MapCareerProbe {
  phase(): MapPhase;
  /** The year being played, or null with no career. */
  year(): number | null;
  /** While choosing: the city ids offered. */
  candidates(): readonly number[];
  /** The city of the player's headquarters, or null. */
  hq(): number | null;
  ordersLeft(): number | null;
  /** The cities the player has seen whose open order is not blocked now. */
  openable(): readonly number[];
  cityTile(cityId: number): number | null;
  /** How the map's view stands: "running" once a world draws it. */
  status(): MapViewState["status"];
  /** Where the live world draws a tile, in canvas CSS px; null without one. */
  project(tile: number): ScreenPoint | null;
  stats(): MapWorldStats | null;
  /** The offices in the scene the map shows. */
  offices(): number | null;
  /** The dev teams' vans in the scene the map shows; null with no scene. */
  sceneUnits(): readonly { readonly seat: number; readonly tile: number }[] | null;
  /** The tiles the scene shown draws as reached, ascending; null when it draws none, or with no scene. */
  sceneReach(): readonly number[] | null;
  /** How long each rival's turn took, in ms, oldest first. */
  rivalTimes(): readonly number[];
  where(): "worker" | "main";
}

export interface MapProbeLink {
  readonly game: () => MapGame;
  readonly view: () => MapViewState;
  readonly scene: () => MapScene | null;
  readonly rivals: RivalRunner;
  readonly config: MapCareerConfig;
}

declare global {
  interface Window {
    /** The map career's screen, for the browser checks. */
    __mapCareer?: MapCareerProbe;
  }
}

/** The probe on a link: `installMapProbe` puts one on `window`, and a test makes one from a link made by hand. */
export const createMapProbe = ({ game, view, scene, rivals, config }: MapProbeLink): MapCareerProbe => ({
  phase: () => game().phase,
  year: () => {
    const { state } = game();
    return state === null ? null : yearOf(state.turn, config.career);
  },
  candidates: () => game().choice?.candidates.slice() ?? [],
  hq: () => game().state?.map.offices.find((office) => office.companyId === PLAYER_ID && office.hq)?.cityId ?? null,
  ordersLeft: () => game().state?.map.ordersLeft[PLAYER_ID] ?? null,
  openable: () => {
    const { state, phase } = game();
    if (state === null || phase !== "planning") return [];
    return mapViewFor(state, PLAYER_ID)
      .cities.filter((city) => actionBlocker(state, PLAYER_ID, { kind: "openOffice", cityId: city.id }, config) === null)
      .map((city) => city.id);
  },
  cityTile: (cityId) => game().state?.map.cities[cityId]?.tile ?? null,
  status: () => view().status,
  project: (tile) => view().handle?.project({ kind: "tile", tile }) ?? null,
  stats: () => view().handle?.stats() ?? null,
  offices: () => scene()?.offices.length ?? null,
  sceneUnits: () => scene()?.units.map(({ seat, tile }) => ({ seat, tile })) ?? null,
  sceneReach: () => {
    const tiles: number[] = [];
    scene()?.reach?.forEach((value, tile) => {
      if (value === 1) tiles.push(tile);
    });
    return tiles.length > 0 ? tiles : null;
  },
  rivalTimes: () => rivals.timings().slice(),
  where: () => rivals.where(),
});

/** Put the probe on `window`; the function returned takes it off again, if it is still this one. */
export const installMapProbe = (link: MapProbeLink): (() => void) => {
  const probe = createMapProbe(link);
  window[MAP_PROBE_GLOBAL] = probe;
  return () => {
    if (window[MAP_PROBE_GLOBAL] === probe) delete window[MAP_PROBE_GLOBAL];
  };
};
