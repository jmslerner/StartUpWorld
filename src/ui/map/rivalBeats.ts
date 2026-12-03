/**
 * What the player hears of a rival's move (Decision 6): public facts only. A raise and its amount, going public, an
 * office opened or closed and a campaign in a city the player has seen, and a poach that took or tried to take one of
 * the player's people. Never a scout, never a move in an unseen city, never a poach between rivals. The player's fog is
 * read in the board the move left.
 */
import { citySeen } from "../../map";
import type { MapEvent } from "../../map";
import type { RivalBeat } from "../../state/mapStore";
import { PLAYER_ID } from "../../state/player";
import { money } from "../format";

/** How long each rival's move is on show, in ms, before the next (Decision 7). */
export const BEAT_MS = 900;

export const beatLines = (beat: RivalBeat): readonly string[] => {
  const { state } = beat;
  const name = state.companies[beat.companyId]?.name ?? "A rival";
  /** The city's name, if the player has seen it. */
  const seenCity = (event: MapEvent): string | null => {
    const id = event.cityId as number;
    const city = state.map.cities[id];
    return city !== undefined && citySeen(state.map, PLAYER_ID, id) ? city.name : null;
  };
  const lines = beat.events.flatMap((event): string[] => {
    switch (event.kind) {
      case "raised":
        return [`${name} raised ${money(event.amount as number)}.`];
      case "listed":
        return [`${name} went public.`];
      case "officeOpened": {
        const city = seenCity(event);
        return city === null ? [] : [`${name} opened an office in ${city}.`];
      }
      case "officeClosed": {
        const city = seenCity(event);
        return city === null ? [] : [`${name} closed its office in ${city}.`];
      }
      case "campaign": {
        const city = seenCity(event);
        return city === null ? [] : [`${name} ran a campaign in ${city}.`];
      }
      case "poachWon":
        return event.targetId === PLAYER_ID ? [`${name} hired one of your people away.`] : [];
      case "poachLost":
        return event.targetId === PLAYER_ID ? [`${name} tried to hire one of your people away, and failed.`] : [];
      default:
        return [];
    }
  });
  return lines.length > 0 ? lines : [`${name} made no move you could see.`];
};

/**
 * Where the rivals' moves stand one beat on: with `shown` of the `ready` moves on show, one more while any is waiting;
 * else, once the year has ended, "over" (the report opens); else the same, waiting for the next rival.
 */
export const nextBeat = (shown: number, ready: number, yearDone: boolean): number | "over" =>
  shown < ready ? shown + 1 : yearDone ? "over" : shown;
