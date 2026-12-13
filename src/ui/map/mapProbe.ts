/**
 * The map career's hook for the browser checks: `window.__mapCareer`, installed by the map career's screen on mount
 * and taken off on unmount. It reads the store, the live map world, the scene shown and the rivals' runner, and changes
 * nothing. Nothing in the game reads it; scripts/map-career-check.mjs drives it.
 */
import type { MapCareerConfig } from "../../config";
import { yearOf } from "../../engine/career";
import { actionBlocker, buyoutOdds, buyoutPrice, mapViewFor, reachable, teamPresenceOf, tileDistance, tilesWithin, unitOf, unitsOf } from "../../map";
import type { MapState, MapUnit } from "../../map";
import type { MapGame, MapPhase } from "../../state/mapStore";
import type { RivalRunner } from "../../state/mapRivals";
import { PLAYER_ID } from "../../state/player";
import { soundsHeard } from "../careerSound";
import { buyersBySeat } from "../careerTimeline";
import type { ScreenPoint } from "../../world/types/handle";
import type { MapScene, MapWorldStats } from "../../world/types/map";
import type { MapViewState } from "../../world/map/mountMapWorld";
import type { HoverCard } from "./hoverCard";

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
  /** A rival's move is being played on the map: its frames are being drawn. False at rest, and with no world. */
  animating(): boolean;
  /** The offices in the scene the map shows. */
  offices(): number | null;
  /** The dev teams' vans in the scene the map shows; null with no scene. */
  sceneUnits(): readonly { readonly seat: number; readonly tile: number }[] | null;
  /** The tiles the scene shown draws as reached, ascending; null when it draws none, or with no scene. */
  sceneReach(): readonly number[] | null;
  /** The player's dev teams, by number. */
  units(): readonly { readonly number: number; readonly tile: number; readonly movesLeft: number }[];
  /** The cities where the player has an office and its hire of a dev team is not blocked now, by id. */
  hireable(): readonly number[];
  /** The tiles the player's team `n` can walk to with the moves it has left, ascending; none with no such team. */
  reachable(n: number): readonly number[];
  /** Whether the player has the tile in view now. */
  inView(tile: number): boolean;
  /** How many of the rivals' dev teams stand on tiles the player does not have in view. */
  hiddenRivalUnits(): number;
  /**
   * Of the tiles the player's team `n` can walk to, the one farthest from where it stands, the lower index on a tie;
   * null when it can walk nowhere, or with no such team.
   */
  farthest(n: number): number | null;
  /** The tiles within a dev team's sight of the player's team `n`, its own among them; none with no such team. */
  sight(n: number): readonly number[];
  /** The tiles where the player's dev teams give it presence above 0, ascending; none with no game, or with the ground off. */
  groundTiles(): readonly number[];
  /** The users the player's teams won in the year last reported; null with no report, or with none counted. */
  teamsWon(): number | null;
  /**
   * A bid for each rival still in the game, by seat: the rules' reason it is blocked now, or null, its price in whole
   * dollars and the chance its board says yes. None with buyouts off, or with no game.
   */
  bids(): readonly { readonly id: number; readonly blocked: string | null; readonly price: number; readonly chance: number }[];
  /** Who bought the company that last went out of the seat ("you" for the player's buyout); null when none was bought. */
  boughtBy(seat: number): string | null;
  /** How long each rival's turn took, in ms, oldest first. */
  rivalTimes(): readonly number[];
  /** The hover card the page shows now, as the player reads it; null when it shows none. A pointer's: a check moves it first. */
  hoverCard(): HoverCard | null;
  /** The tiles of the walk's path the page has given the map now, the first step first; null when none is shown. */
  walkPath(): readonly number[] | null;
  /** The number of the dev team whose chip is being dragged now, from the 6th px to the drop; null when none is. */
  walkDrag(): number | null;
  /** The last sounds asked for, oldest first (at most twenty): the career's, which the map's cues go through. */
  sounds(): readonly string[];
  where(): "worker" | "main";
}

export interface MapProbeLink {
  readonly game: () => MapGame;
  readonly view: () => MapViewState;
  readonly scene: () => MapScene | null;
  readonly rivals: RivalRunner;
  readonly config: MapCareerConfig;
  /** What the hover card shows now; absent where there is no card to read. */
  readonly card?: () => HoverCard | null;
  /** The path shown on the map now; absent where there is no path to read. */
  readonly path?: () => readonly number[] | null;
  /** The team being dragged now; absent where there is no drag to read. */
  readonly drag?: () => number | null;
}

declare global {
  interface Window {
    /** The map career's screen, for the browser checks. */
    __mapCareer?: MapCareerProbe;
  }
}

/** The player's dev team with this number and the map it stands on; null with no career, or no such team. */
const playerTeam = (game: MapGame, n: number): { readonly map: MapState; readonly unit: MapUnit } | null => {
  const map = game.state?.map;
  const unit = map === undefined ? null : unitOf(map, PLAYER_ID, n);
  return map === undefined || unit === null ? null : { map, unit };
};

/** The probe on a link: `installMapProbe` puts one on `window`, and a test makes one from a link made by hand. */
export const createMapProbe = ({ game, view, scene, rivals, config, card, path, drag }: MapProbeLink): MapCareerProbe => ({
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
  animating: () => view().handle?.motion?.().active ?? false,
  offices: () => scene()?.offices.length ?? null,
  sceneUnits: () => scene()?.units.map(({ seat, tile }) => ({ seat, tile })) ?? null,
  sceneReach: () => {
    const tiles: number[] = [];
    scene()?.reach?.forEach((value, tile) => {
      if (value === 1) tiles.push(tile);
    });
    return tiles.length > 0 ? tiles : null;
  },
  units: () => {
    const { state } = game();
    return state === null ? [] : unitsOf(state.map, PLAYER_ID).map(({ number, tile, movesLeft }) => ({ number, tile, movesLeft }));
  },
  hireable: () => {
    const { state, phase } = game();
    if (state === null || phase !== "planning") return [];
    return state.map.offices
      .filter((office) => office.companyId === PLAYER_ID)
      .map((office) => office.cityId)
      .filter((cityId) => actionBlocker(state, PLAYER_ID, { kind: "hireUnit", unitKind: "devTeam", cityId }, config) === null)
      .sort((a, b) => a - b);
  },
  reachable: (n) => {
    const team = playerTeam(game(), n);
    return team === null ? [] : reachable(team.map, team.unit, config);
  },
  inView: (tile) => (game().state?.map.fog[PLAYER_ID] as Uint8Array | undefined)?.[tile] === 2,
  hiddenRivalUnits: () => {
    const { state } = game();
    if (state === null) return 0;
    const fog = state.map.fog[PLAYER_ID] as Uint8Array;
    return state.map.units.filter((unit) => unit.companyId !== PLAYER_ID && fog[unit.tile] !== 2).length;
  },
  farthest: (n) => {
    const team = playerTeam(game(), n);
    if (team === null) return null;
    let found: number | null = null;
    let most = 0;
    // Ascending, so the first tile at a distance is the lowest: only a greater distance takes its place.
    for (const tile of reachable(team.map, team.unit, config)) {
      const far = tileDistance(team.unit.tile, tile, team.map.grid.width);
      if (far > most) {
        most = far;
        found = tile;
      }
    }
    return found;
  },
  sight: (n) => {
    const team = playerTeam(game(), n);
    if (team === null) return [];
    return tilesWithin(team.unit.tile, config.map.units.sight, team.map.grid.width, team.map.grid.height);
  },
  groundTiles: () => {
    const { state } = game();
    const tiles: number[] = [];
    if (state === null) return tiles;
    // Ascending by construction: the tiles are visited in order.
    teamPresenceOf(state.map, PLAYER_ID, config).forEach((presence, tile) => {
      if (presence > 0) tiles.push(tile);
    });
    return tiles;
  },
  teamsWon: () => game().lastLog?.map.units?.won?.[PLAYER_ID] ?? null,
  bids: () => {
    const { state } = game();
    if (state === null || config.map.buyout.perYear <= 0) return [];
    return state.companies
      .filter((rival) => rival.id !== PLAYER_ID && rival.out === null)
      .map((rival) => ({
        id: rival.id,
        blocked: actionBlocker(state, PLAYER_ID, { kind: "buyout", targetId: rival.id }, config),
        price: buyoutPrice(state, rival.id, config),
        chance: buyoutOdds(state, PLAYER_ID, rival.id, config).chance,
      }));
  },
  boughtBy: (seat) => buyersBySeat(game().milestones)[seat] ?? null,
  rivalTimes: () => rivals.timings().slice(),
  hoverCard: () => card?.() ?? null,
  walkPath: () => path?.() ?? null,
  walkDrag: () => drag?.() ?? null,
  sounds: () => soundsHeard(),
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
