import { describe, expect, it } from "vitest";
import { MAP_CAREER } from "../../config";
import type { CompanyId } from "../../engine/types";
import { opening } from "../../map/testKit";
import { answerRival } from "./worker";
import type { RivalRequest } from "./worker";
import { takeRivalTurn } from "./takeTurn";

const request = (): RivalRequest => {
  const state = opening();
  return { id: 7, state, companyId: state.map.turnOrder[1] as CompanyId, seed: 1 };
};

describe("answerRival", () => {
  it("plays the rival's whole turn", () => {
    const r = request();
    expect(answerRival(r)).toEqual({ id: 7, turn: takeRivalTurn(r.state, r.companyId, r.seed, MAP_CAREER) });
  });

  it("a turn that cannot be played is an error reply, never thrown", () => {
    const r = request();
    const player = r.state.map.turnOrder[0] as CompanyId;
    expect(answerRival({ ...r, companyId: player })).toEqual({ id: 7, error: "takeRivalTurn plays a computer seat." });
  });

  it("a request survives a structured clone", () => {
    const r = request();
    const copy = structuredClone(r);
    expect(copy).toEqual(r);
    expect(answerRival(copy)).toEqual(answerRival(r));
  });
});
