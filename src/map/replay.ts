// A map career replayed from its record (C2): the opening state built from the setup and the seed, then each year
// resolved from the actions the record holds for it. A career is a pure function of its setup, seed and actions, so
// a replay ends in the same state, with the same logs, as the game that made the record.

import { MAP_CAREER } from "../config";
import type { MapCareerConfig } from "../config";
import { createMapCareer } from "./setup";
import type { MapCareerRecord, MapCareerState, MapYearLog } from "./types";
import { resolveYear } from "./year";

/** The state and the year logs a record gives. Years the record holds after the game's outcome are not played. */
export const replayMapCareer = (
  record: MapCareerRecord,
  config: MapCareerConfig = MAP_CAREER,
): { state: MapCareerState; logs: readonly MapYearLog[] } => {
  let state = createMapCareer(record.setup, record.seed, config, record.home);
  const logs: MapYearLog[] = [];
  for (const actions of record.years) {
    if (state.outcome !== null) break;
    const year = resolveYear(state, actions, record.seed, config);
    state = year.state;
    logs.push(year.log);
  }
  return { state, logs };
};
