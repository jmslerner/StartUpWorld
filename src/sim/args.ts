// What `npm run sim` was asked to do. Anything it does not understand is an error: a mistyped
// argument that is quietly ignored gives a report for a run nobody asked for.

import { MAP_PILOT_NAMES } from "./mapPilots";

/** The name of a map pilot as `pilot=` takes it: a key of the names the report gives the pilots. */
export type MapPilotKey = keyof typeof MAP_PILOT_NAMES;

export interface SimArgs {
  /** Games to play; null = the config's own batch size. */
  readonly games: number | null;
  /** Seed of the first game; null = the config's own. */
  readonly seed: number | null;
  /** Exit with an error when a balance target fails. */
  readonly strict: boolean;
  /** Config numbers changed for this run only, by dotted path. */
  readonly overrides: Readonly<Record<string, number | string>>;
  /** Play careers or map careers instead of races. Present only for mode=career and mode=map: the race's arguments have no such key. */
  readonly mode?: "career" | "map";
  /** pilots=0: the baseline bot's batch alone, without the map's pilots. Present only when given, and only for mode=map. */
  readonly pilots?: boolean;
  /** pilot=<name>: the baseline bot's batch and that one pilot's, for the trials of a target one pilot decides. Present only when given, and only for mode=map. */
  readonly pilot?: MapPilotKey;
}

export const USAGE = "Usage: npm run sim -- [mode=race|mode=career|mode=map] [games=1000] [seed=1] [set=path=value ...] [strict=1] [pilots=0] [pilot=name]";

const YES = ["1", "true", "yes"];
const NO = ["0", "false", "no"];

const wholeNumber = (name: string, text: string, min: number): number => {
  const value = text.trim() === "" ? Number.NaN : Number(text);
  if (!Number.isInteger(value) || value < min) throw new Error(`${name}=${text} is not a whole number${min > 0 ? ` of ${min} or more` : ""}`);
  return value;
};

export const parseSimArgs = (argv: readonly string[]): SimArgs => {
  let games: number | null = null;
  let seed: number | null = null;
  let strict = false;
  let mode: "career" | "map" | null = null;
  let pilots: boolean | null = null;
  let pilot: MapPilotKey | null = null;
  const overrides: Record<string, number | string> = {};

  for (const arg of argv) {
    const cut = arg.indexOf("=");
    const key = cut === -1 ? arg : arg.slice(0, cut);
    const value = cut === -1 ? null : arg.slice(cut + 1);
    if (key === "games" && value !== null) {
      games = wholeNumber("games", value, 1);
    } else if (key === "seed" && value !== null) {
      seed = wholeNumber("seed", value, 0);
    } else if (key === "strict") {
      if (value !== null && !YES.includes(value) && !NO.includes(value)) throw new Error(`strict=${value} is neither yes nor no: use strict=1 or strict=0`);
      strict = value === null || YES.includes(value);
    } else if (key === "mode" && value !== null) {
      if (value !== "race" && value !== "career" && value !== "map") throw new Error(`mode=${value} is not a mode: use mode=race, mode=career or mode=map`);
      mode = value === "race" ? null : value;
    } else if (key === "pilots") {
      if (value === null || (!YES.includes(value) && !NO.includes(value))) throw new Error(`pilots=${value ?? ""} is neither yes nor no: use pilots=1 or pilots=0`);
      pilots = YES.includes(value);
    } else if (key === "pilot") {
      const keys = Object.keys(MAP_PILOT_NAMES) as MapPilotKey[];
      const named = keys.find((each) => each === value);
      if (named === undefined) throw new Error(`pilot=${value ?? ""} is not a pilot: use one of ${keys.join(", ")}`);
      pilot = named;
    } else if (key === "set" && value !== null) {
      const at = value.indexOf("=");
      const path = at === -1 ? "" : value.slice(0, at);
      const text = at === -1 ? "" : value.slice(at + 1);
      if (path === "" || text === "") throw new Error(`${arg} should read set=path=value, for example set=ipo.users=300000`);
      overrides[path] = Number.isFinite(Number(text)) ? Number(text) : text;
    } else {
      throw new Error(`Unknown argument: ${arg}`);
    }
  }
  if (pilots !== null && mode !== "map") throw new Error("pilots= is for mode=map");
  if (pilot !== null && mode !== "map") throw new Error("pilot= is for mode=map");
  if (pilot !== null && pilots !== null) throw new Error("pilot= names the one pilot to play: leave pilots= out");
  const named = mode === null ? { games, seed, strict, overrides } : { games, seed, strict, overrides, mode };
  const withPilots = pilots === null ? named : { ...named, pilots };
  return pilot === null ? withPilots : { ...withPilots, pilot };
};
