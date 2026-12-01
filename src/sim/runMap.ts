// Plays whole map careers headlessly: the baseline bot in the player's seat against the three computer styles, each
// year opened, every mover's turn taken by the bot its seat calls for, and the year ended, until the game has an
// outcome. A career is a pure function of its seed: the record it returns replays it exactly (src/map/replay.ts).

import { takeBaselineTurn, takeRivalTurn } from "../ai/map/takeTurn";
import { newGameSetup } from "../ai/names";
import { MAP_CAREER } from "../config";
import type { MapCareerConfig } from "../config";
import { isCpuKind } from "../engine/career";
import type { Company } from "../engine/types";
import { createMapCareer } from "../map/setup";
import type { MapAction, MapCareerRecord, MapCareerState, MapYearLog } from "../map/types";
import { endYear, startYear } from "../map/year";

/** A whole career played by the bots: the record that replays it, the final state, and each year's log. */
export const playMapCareer = (
  seed: number,
  config: MapCareerConfig = MAP_CAREER,
): { record: MapCareerRecord; state: MapCareerState; logs: MapYearLog[] } => {
  const setup = newGameSetup(seed, "Baseline", "baseline");
  let state = createMapCareer(setup, seed, config);
  const years: (readonly MapAction[] | null)[][] = [];
  const logs: MapYearLog[] = [];
  while (state.outcome === null) {
    let now = startYear(state, seed, config).state;
    // A company that does not move this year (one that is out) has null for its actions.
    const actions: (readonly MapAction[] | null)[] = now.companies.map(() => null);
    for (const id of now.map.turnOrder) {
      const bot = isCpuKind((now.companies[id] as Company).controller) ? takeRivalTurn : takeBaselineTurn;
      const turn = bot(now, id, seed, config);
      actions[id] = turn.actions;
      now = turn.state;
    }
    const year = endYear(now, seed, config);
    years.push(actions);
    logs.push(year.log);
    state = year.state;
  }
  return { record: { setup, seed, years }, state, logs };
};
