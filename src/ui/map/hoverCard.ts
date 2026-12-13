/**
 * What the hover card on the map says, as plain values: a title and at most four short lines, for the tile under the
 * pointer and for a dev team's chip. Pure; MapHoverCard.tsx draws it.
 *
 * A tile's card is made from `tileView` and from nothing else, so the panels' fog rule is the card's: unexplored ground
 * says only that it is unexplored, a city only where the player may be told of it, a rival's dev team only on ground in
 * view. A rival's chip says whose team it is, and only while the player has that team in view. Words are years and
 * moves, never "turn" or "quarter", and the numbers are the panels' own. With a dev team in focus, a tile's card opens
 * with the words of the walk there (walkPath.ts), which the screen gives it; unexplored ground never says one.
 */
import type { MapCareerConfig } from "../../config";
import type { MapCareerState, MapCompanyView, TileIndex } from "../../map";
import type { MapPhase } from "../../state/mapStore";
import { PLAYER_ID } from "../../state/player";
import { money } from "../format";
import type { HoverValue } from "./hoverStore";
import { tileView, type CityView, type TileTeams } from "./mapCity";
import type { TeamRow } from "./mapOrders";

export interface HoverCard {
  readonly title: string;
  /** At most MAX_CARD_LINES, the most worth saying first. */
  readonly lines: readonly string[];
}

export const MAX_CARD_LINES = 4;

/** A sentence of the panels' without its full stop: a card's lines are not sentences. */
const bare = (sentence: string): string => sentence.replace(/\.$/, "");

/** A city's kind and market, who has an office there, and what a branch there costs a year where the player has none. */
const cityLines = (city: CityView): string[] => {
  const lines = [`${city.type}, ${city.market}`];
  if (city.offices.length > 0) {
    // The player's own first, then the rivals' as the view gives them.
    const names = [...city.offices.filter((office) => office.you), ...city.offices.filter((office) => !office.you)].map((office) =>
      office.you ? "yours" : office.name,
    );
    lines.push(`Offices: ${names.join(", ")}`);
  }
  if (!city.offices.some((office) => office.you)) lines.push(`A branch here costs ${money(city.rent)} a year in rent`);
  return lines;
};

/** The player's teams on the tile, and the rivals' there, which the view holds only where the player has it in view. */
const teamLines = ({ yours, rivals }: TileTeams): string[] => {
  const lines: string[] = [];
  if (yours.length > 0) lines.push(`Your dev ${yours.length === 1 ? "team" : "teams"} here: ${yours.join(", ")}`);
  const [only] = rivals;
  if (rivals.length === 1 && only !== undefined) lines.push(`${only.name} has ${only.count === 1 ? "a dev team" : `${only.count} dev teams`} here`);
  else if (rivals.length > 1) lines.push(`Rival dev teams here: ${rivals.map((rival) => `${rival.name} ${rival.count}`).join(", ")}`);
  return lines;
};

/**
 * The card of a tile, from the player's view of `state` (`mapViewFor(state, 0)`, made once for each state shown). Unexplored
 * ground: its one line and no more. A seen city: its name, its kind, its offices, what a branch costs, then the teams on
 * it. Other ground: its name, what a team would work at there, then the teams on it, and the presence the player's own
 * teams give it. `walk`, the words of the focused team's walk to the tile, comes before all of these, which give way to it
 * at four lines.
 */
export const tileCard = (
  state: MapCareerState,
  view: MapCompanyView,
  tile: TileIndex,
  config: MapCareerConfig,
  walk: string | null = null,
): HoverCard => {
  const at = tileView(state, tile, config, view);
  if (at.fog === 0) return { title: at.ground, lines: [] };
  const rate = at.teams.rate === null ? [] : [bare(at.teams.rate)];
  const presence = at.teams.ground === undefined ? [] : [bare(at.teams.ground)];
  const teams = teamLines(at.teams);
  const lines = at.city === null ? [...rate, ...teams, ...presence] : [...cityLines(at.city), ...teams, ...rate, ...presence];
  return { title: at.city?.name ?? at.ground, lines: (walk === null ? lines : [walk, ...lines]).slice(0, MAX_CARD_LINES) };
};

/** The card of the player's team: where it works and at what rate, its moves left, and what a crowd does to its rate. */
export const teamCard = (row: TeamRow): HoverCard => ({
  title: row.name,
  lines: [
    `${row.place} · works at × ${row.rate}`,
    row.movesLeft > 0 ? `${row.movesLeft} ${row.movesLeft === 1 ? "move" : "moves"} left this year` : "No moves left this year",
    ...(row.crowd === null ? [] : [`${row.crowd} teams here lower its rate`]),
  ],
});

/** A rival's team: whose it is, and no more. */
export const rivalTeamCard = (name: string): HoverCard => ({ title: `${name}'s dev team`, lines: [] });

/** A chip of the player's the panels' rows do not name. */
const YOUR_TEAM: HoverCard = Object.freeze({ title: "Your dev team", lines: Object.freeze([]) });

/**
 * The card for what the pointer is over, or null for nothing: a chip first, else its tile, with the walk's words if
 * there are any. A rival's chip is a card only while the rival has a team in view on the chip's tile, so a chip held
 * over from an earlier map says nothing.
 */
export const cardFor = (
  state: MapCareerState,
  view: MapCompanyView,
  hover: HoverValue,
  rows: readonly TeamRow[],
  config: MapCareerConfig,
  walk: string | null = null,
): HoverCard | null => {
  const { chip } = hover;
  if (chip !== null) {
    if (chip.seat === PLAYER_ID) {
      const row = chip.unit === null ? undefined : rows.find((each) => each.number === chip.unit);
      return row === undefined ? YOUR_TEAM : teamCard(row);
    }
    const name = state.companies[chip.seat]?.name;
    const inView = view.units.some((unit) => unit.companyId === chip.seat && unit.tile === chip.tile);
    return name === undefined || !inView ? null : rivalTeamCard(name);
  }
  return hover.tile === null ? null : tileCard(state, view, hover.tile, config, walk);
};

/** `cardFor`, but a card that cannot be made is no card, and is told: a hover must never take the screen down. */
export const cardOrNone = (
  state: MapCareerState,
  view: MapCompanyView,
  hover: HoverValue,
  rows: readonly TeamRow[],
  config: MapCareerConfig,
  walk: string | null = null,
): HoverCard | null => {
  try {
    return cardFor(state, view, hover, rows, config, walk);
  } catch (error) {
    console.error("The hover card could not be made.", error);
    return null;
  }
};

/** What decides whether the cards show: the pointer, the career's phase, and what is over the map. */
export interface CardGate {
  /** A mouse or trackpad is the primary pointer: a finger has no hover. */
  readonly finePointer: boolean;
  readonly phase: MapPhase;
  /** The rivals' moves are on show (the strip), whatever the store's phase says. */
  readonly strip: boolean;
  /** A report, the help, the quit dialog or an order's question is open. */
  readonly dialog: boolean;
  /** The start tour's card is up. */
  readonly tour: boolean;
  /** The career is over. */
  readonly over: boolean;
}

/**
 * Whether the cards may show: with a fine pointer, while the player plans a year or chooses a home (the map is how a
 * home is chosen), and over nothing that asks to be read first: not the rivals' strip, a dialog, the tour or an ended game.
 */
export const cardsAllowed = ({ finePointer, phase, strip, dialog, tour, over }: CardGate): boolean =>
  finePointer && (phase === "planning" || phase === "choosing") && !strip && !dialog && !tour && !over;
