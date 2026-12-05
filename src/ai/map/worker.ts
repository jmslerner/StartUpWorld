// One rival's turn as a message (docs/map-career-rules.md, B14): the request a page posts to the rivals' worker and
// the reply it gets back. This file is pure and runs wherever it is imported: in the worker (src/state/rivalWorker.ts
// wraps it) so the turn does not freeze the page, and in the tests. A request and a reply hold only plain data and
// typed arrays, so each survives a structured clone.

import { MAP_CAREER } from "../../config";
import type { MapCareerConfig } from "../../config";
import type { CompanyId } from "../../engine/types";
import type { MapCareerState } from "../../map/types";
import { takeRivalTurn } from "./takeTurn";
import type { MapTurn } from "./takeTurn";

export interface RivalRequest {
  readonly id: number;
  readonly state: MapCareerState;
  readonly companyId: CompanyId;
  readonly seed: number;
}

export type RivalReply = { readonly id: number; readonly turn: MapTurn } | { readonly id: number; readonly error: string };

/** One rival's whole turn, as takeRivalTurn plays it; never throws: a turn that cannot be played is an error reply. */
export const answerRival = (request: RivalRequest, config: MapCareerConfig = MAP_CAREER): RivalReply => {
  try {
    return { id: request.id, turn: takeRivalTurn(request.state, request.companyId, request.seed, config) };
  } catch (error) {
    return { id: request.id, error: error instanceof Error ? error.message : String(error) };
  }
};
