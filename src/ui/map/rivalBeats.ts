/**
 * What the player hears of a rival's move (Decision 6): public facts only. A raise and its amount, going public, an
 * office opened or closed and a campaign in a city the player has seen, and a poach that took or tried to take one of
 * the player's people. A bid for a company is public news, told wherever it happens: who bid, for whom, and the
 * board's answer (the price only on a yes). Never a scout, never a move in an unseen city, never a poach between
 * rivals. Of a rival's dev teams, only what happens under the player's eyes: a hire in a city it has in view now, and a
 * walk that ends on a tile in its view; never a disband. The player's fog is read in the board the move left.
 */
import { buyerOf, citySeen } from "../../map";
import type { MapCareerState, MapEvent } from "../../map";
import type { MapPhase, RivalBeat } from "../../state/mapStore";
import { PLAYER_ID } from "../../state/player";
import { money } from "../format";

/** How long each rival's move is on show, in ms, before the next (Decision 7). */
export const BEAT_MS = 900;

/** Whether the player has the tile in view now, where alone it sees a rival's dev team. */
export const inPlayersView = (state: MapCareerState, tile: number): boolean => (state.map.fog[PLAYER_ID] as Uint8Array)[tile] === 2;

/** An event of a rival's move the player may know of, and the line that tells it. */
export interface Told {
  readonly event: MapEvent;
  readonly line: string;
}

/**
 * The events of a rival's move the player may be told, each with its line: what the lines and the sounds are made of, so
 * that neither says what the other withholds. In the order the rules wrote them.
 */
export const toldEvents = (beat: RivalBeat): readonly Told[] => {
  const { state } = beat;
  const name = state.companies[beat.companyId]?.name ?? "A rival";
  /** The city's name, if the player has seen it. */
  const seenCity = (event: MapEvent): string | null => {
    const id = event.cityId as number;
    const city = state.map.cities[id];
    return city !== undefined && citySeen(state.map, PLAYER_ID, id) ? city.name : null;
  };
  /** The company a bid is for: a name is public, so it is told wherever the company is. */
  const targetName = (event: MapEvent): string => state.companies[event.targetId as number]?.name ?? "a rival";
  const inView = (tile: number): boolean => inPlayersView(state, tile);
  return beat.events.flatMap((event): Told[] => {
    switch (event.kind) {
      case "raised":
        return [{ event, line: `${name} raised ${money(event.amount as number)}.` }];
      case "listed":
        return [{ event, line: `${name} went public.` }];
      case "officeOpened": {
        const city = seenCity(event);
        return city === null ? [] : [{ event, line: `${name} opened an office in ${city}.` }];
      }
      case "officeClosed": {
        const city = seenCity(event);
        return city === null ? [] : [{ event, line: `${name} closed its office in ${city}.` }];
      }
      case "campaign": {
        const city = seenCity(event);
        return city === null ? [] : [{ event, line: `${name} ran a campaign in ${city}.` }];
      }
      case "poachWon":
        return event.targetId === PLAYER_ID ? [{ event, line: `${name} hired one of your people away.` }] : [];
      case "poachLost":
        return event.targetId === PLAYER_ID ? [{ event, line: `${name} tried to hire one of your people away, and failed.` }] : [];
      case "buyoutWon":
        return [{ event, line: `${name} bid ${money(event.price as number)} for ${targetName(event)}, and its board said yes.` }];
      case "buyoutLost":
        return [{ event, line: `${name} bid for ${targetName(event)}, and its board said no.` }];
      case "unitHired": {
        const city = state.map.cities[event.cityId as number];
        return city !== undefined && inView(city.tile) ? [{ event, line: `${name} hired a dev team in ${city.name}.` }] : [];
      }
      case "unitMoved": {
        const to = event.to as number;
        if (!inView(to)) return [];
        // A city on a tile in view is one the player has seen.
        const city = state.map.cities[state.map.grid.cityAt[to] ?? -1];
        if (city !== undefined) return [{ event, line: `${name} moved a dev team to ${city.name}.` }];
        // A walk that began under the player's eyes did not come into view.
        return [{ event, line: inView(event.from as number) ? `${name} moved a dev team.` : `${name} moved a dev team into your view.` }];
      }
      default:
        return [];
    }
  });
};

/** The lines that tell a rival's move: its told events', or the one line that says there was nothing to tell. */
export const beatLines = (beat: RivalBeat): readonly string[] => {
  const { state } = beat;
  const name = state.companies[beat.companyId]?.name ?? "A rival";
  const lines = toldEvents(beat).map((told) => told.line);
  if (lines.length > 0) return lines;
  // A company that has agreed to be bought gives no orders; it is told so in place of a move nobody could see.
  return buyerOf(state.map, beat.companyId) !== null ? [`${name} has agreed to be bought, and gave no orders.`] : [`${name} made no move you could see.`];
};

/**
 * Where the rivals' moves stand one beat on: with `shown` of the `ready` moves on show, one more while any is waiting;
 * else, once the year has ended, "over" (the report opens); else the same, waiting for the next rival.
 */
export const nextBeat = (shown: number, ready: number, yearDone: boolean): number | "over" =>
  shown < ready ? shown + 1 : yearDone ? "over" : shown;

/**
 * How the rivals' moves are on show: "paced", one more every BEAT_MS; "skipped", every one at once and over as soon as
 * the year has ended; "still" (reduced motion), every one at once, held until the player presses Continue.
 */
export interface BeatPace {
  readonly shown: number;
  readonly mode: "paced" | "skipped" | "still";
}

/** How many of the `ready` moves are on show. */
export const beatsVisible = (pace: BeatPace, ready: number): number => (pace.mode === "paced" ? Math.min(pace.shown, ready) : ready);

/** A skip is over once the year has ended; nothing else ends without its beat or the player's Continue. */
export const endsAtOnce = (pace: BeatPace, yearDone: boolean): boolean => pace.mode === "skipped" && yearDone;

/**
 * The board as the panels show it while the rivals move on a resumed year: the store's, with the player to move again,
 * so the frozen orders read as the player left them, not "It is not this company's move." For showing only.
 */
export const playerToMove = (state: MapCareerState): MapCareerState => {
  const mover = state.map.turnOrder.indexOf(PLAYER_ID);
  return mover < 0 ? state : { ...state, map: { ...state.map, mover } };
};

/**
 * A year the screen finds in the rivals' hands with nothing on show (a save resumed in the middle of their moves): the
 * board its panels freeze on while the rest of the rivals' moves play; null when no play is to start.
 */
export const resumedPlayFrom = (phase: MapPhase, playing: boolean, state: MapCareerState | null): MapCareerState | null =>
  phase === "rivals" && !playing && state !== null ? playerToMove(state) : null;
