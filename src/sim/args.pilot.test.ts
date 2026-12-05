// `pilot=<name>` (docs/map-career-rules.md, "How the simulator measures the targets"): the baseline bot's batch and one
// pilot's, for the trials of a target or a row that one pilot decides.

import { expect, it } from "vitest";
import { parseSimArgs, USAGE } from "./args";
import { MAP_PILOT_NAMES } from "./mapPilots";

it("pilot= names one pilot, for the map only", () => {
  expect(parseSimArgs(["mode=map", "pilot=neverHires"])).toEqual({ games: null, seed: null, strict: false, overrides: {}, mode: "map", pilot: "neverHires" });
  // Present only when given, and the other arguments read as they do without it.
  expect("pilot" in parseSimArgs(["mode=map"])).toBe(false);
  expect(parseSimArgs(["pilot=poacher", "games=50", "mode=map", "seed=7", "set=map.homes.tries=250"])).toEqual({
    games: 50,
    seed: 7,
    strict: false,
    overrides: { "map.homes.tries": 250 },
    mode: "map",
    pilot: "poacher",
  });
  // Every name the report gives a pilot is a name `pilot=` knows, so a pilot added to MAP_PILOT_NAMES is one too.
  for (const key of Object.keys(MAP_PILOT_NAMES)) expect(parseSimArgs(["mode=map", `pilot=${key}`])).toMatchObject({ mode: "map", pilot: key });

  // With no mode, or another, it is refused as pilots= is.
  expect(() => parseSimArgs(["pilot=neverHires"])).toThrow("pilot= is for mode=map");
  expect(() => parseSimArgs(["mode=career", "pilot=neverHires"])).toThrow("pilot= is for mode=map");
  expect(() => parseSimArgs(["pilot=neverHires", "mode=race"])).toThrow("pilot= is for mode=map");
  // Beside pilots=, in either order and whatever pilots= says.
  const beside = "pilot= names the one pilot to play: leave pilots= out";
  expect(() => parseSimArgs(["mode=map", "pilots=0", "pilot=neverHires"])).toThrow(beside);
  expect(() => parseSimArgs(["mode=map", "pilot=neverHires", "pilots=1"])).toThrow(beside);
  // A name that is no pilot, said with the names that are.
  const keys = Object.keys(MAP_PILOT_NAMES).join(", ");
  expect(() => parseSimArgs(["mode=map", "pilot=nobody"])).toThrow(`pilot=nobody is not a pilot: use one of ${keys}`);
  expect(() => parseSimArgs(["mode=map", "pilot=Never hires dev teams"])).toThrow("is not a pilot: use one of neverExpands, alwaysExpands");
  expect(() => parseSimArgs(["mode=map", "pilot="])).toThrow(`pilot= is not a pilot: use one of ${keys}`);
  expect(() => parseSimArgs(["mode=map", "pilot"])).toThrow(`pilot= is not a pilot: use one of ${keys}`);
});

it("the usage names it", () => {
  expect(USAGE).toContain("[pilots=0] [pilot=name]");
});
