import { expect, it } from "vitest";
import { parseSimArgs, USAGE } from "./args";

it("mode=career asks for the career", () => {
  expect(parseSimArgs(["mode=career", "games=50"])).toEqual({ games: 50, seed: null, strict: false, overrides: {}, mode: "career" });
});

it("mode=map asks for the map career", () => {
  expect(parseSimArgs(["mode=map", "games=50"])).toEqual({ games: 50, seed: null, strict: false, overrides: {}, mode: "map" });
});

it("the race is the default, and says nothing about a mode", () => {
  expect("mode" in parseSimArgs([])).toBe(false);
  expect("mode" in parseSimArgs(["mode=race"])).toBe(false);
});

it("any other mode is an error", () => {
  expect(() => parseSimArgs(["mode=campaign"])).toThrow("mode=campaign is not a mode: use mode=race, mode=career or mode=map");
});

it("pilots=0 plays the baseline bot's batch alone", () => {
  expect(parseSimArgs(["mode=map", "pilots=0"])).toEqual({ games: null, seed: null, strict: false, overrides: {}, mode: "map", pilots: false });
  expect(parseSimArgs(["mode=map", "pilots=no"])).toMatchObject({ pilots: false });
  // Present only when given: the pilots are on unless they are asked off.
  expect("pilots" in parseSimArgs(["mode=map"])).toBe(false);
  expect(parseSimArgs(["mode=map", "pilots=1"])).toMatchObject({ pilots: true });
  expect(() => parseSimArgs(["mode=map", "pilots=maybe"])).toThrow("pilots=maybe is neither yes nor no: use pilots=1 or pilots=0");
});

it("pilots= with another mode is refused", () => {
  expect(() => parseSimArgs(["pilots=0"])).toThrow("pilots= is for mode=map");
  expect(() => parseSimArgs(["mode=career", "pilots=0"])).toThrow("pilots= is for mode=map");
  expect(() => parseSimArgs(["pilots=0", "mode=race"])).toThrow("pilots= is for mode=map");
});

it("the usage names pilots=0", () => {
  expect(USAGE).toContain("[pilots=0]");
});
