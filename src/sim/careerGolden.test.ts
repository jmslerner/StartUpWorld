// Guards the career: whole careers, played by the baseline bot against the three CPUs until the career's outcome,
// are reduced to a short digest of their final state and every turn's log, so a change of one character anywhere
// fails the test. The map career is built on the same engine and must never alter today's career.
// To re-record on purpose (only when the career is meant to change): run this file, copy the digests the failure
// prints into the two constants below, and say why in the commit.

import { describe, expect, it } from "vitest";
import { choosePlans } from "../ai/choosePlans";
import { newGameSetup } from "../ai/names";
import { CAREER, type CareerGameConfig } from "../config";
import { CAREER_DESIGN } from "../config.design";
import { resolveTurn } from "../engine/resolveTurn";
import { createGame } from "../engine/setup";
import type { TurnLog } from "../engine/types";

const RECORDED_CAREER = ["e5157bf2", "573b2ccc", "1523873d"];
const RECORDED_CAREER_DESIGN = ["09668f87", "26c8d0eb", "2aae89db"];

const digest = (text: string): string => {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return (h >>> 0).toString(16).padStart(8, "0");
};

const play = (seed: number, config: CareerGameConfig): string => {
  let state = createGame(newGameSetup(seed, "Golden", "baseline"), config);
  const logs: TurnLog[] = [];
  while (state.outcome === null) {
    const result = resolveTurn(state, choosePlans(state, seed, config), seed, config);
    logs.push(result.log);
    state = result.state;
  }
  return digest(JSON.stringify({ state, logs }));
};

const SEEDS = [1, 2, 3];

describe("the career, as recorded before the map career was built", () => {
  it("plays seeds 1 to 3 exactly as before on the shipped numbers", () => {
    expect(SEEDS.map((seed) => play(seed, CAREER))).toEqual(RECORDED_CAREER);
  }, 60_000);

  it("plays seeds 1 to 3 exactly as before on the design's numbers", () => {
    expect(SEEDS.map((seed) => play(seed, CAREER_DESIGN))).toEqual(RECORDED_CAREER_DESIGN);
  }, 60_000);
});
