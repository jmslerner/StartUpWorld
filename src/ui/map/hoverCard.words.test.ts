import { describe, expect, it } from "vitest";
import type { MapCareerConfig } from "../../config";
import { mapViewFor } from "../../map";
import type { MapCareerState } from "../../map";
import { boardTile, BUYOUTS, GROUND, MAP_TEST, opened, playYear, TEAMS, teamBoard, teamMap, withTeams, type TeamSpec } from "../../map/testKit";
import { draftFor } from "../../state/mapDraft";
import { cardFor, rivalTeamCard, teamCard, tileCard, type HoverCard } from "./hoverCard";
import { NO_HOVER } from "./hoverStore";
import { ordersView, type TeamRow } from "./mapOrders";

// Nothing a player reads says "turn" or "quarter": years and moves instead. A sweep of boards, numbers and tiles, and of
// every card each can give.

const FORBIDDEN = /\b(turns?|quarters?)\b/i;

const wordsOf = (card: HoverCard): string => [card.title, ...card.lines].join("\n");

/** Teams of every company, in view, seen and never explored, crowded on two tiles. */
const TEAMS_ON_BOARD: readonly TeamSpec[] = [
  { companyId: 0, number: 1, tile: boardTile(6), movesLeft: 3 },
  { companyId: 0, number: 2, tile: boardTile(6), movesLeft: 1 },
  { companyId: 0, number: 3, tile: boardTile(7), movesLeft: 0 },
  { companyId: 0, number: 4, tile: boardTile(9) },
  { companyId: 1, number: 1, tile: boardTile(9) },
  { companyId: 3, number: 1, tile: boardTile(9) },
  { companyId: 3, number: 2, tile: boardTile(7) },
  { companyId: 3, number: 3, tile: boardTile(10) },
  { companyId: 1, number: 2, tile: boardTile(13) },
];

/** The boards the sweep runs over: the teams on each set of numbers, and a year played on with them. */
const boards = (): readonly (readonly [string, MapCareerState, MapCareerConfig])[] => {
  const crowd = (config: MapCareerConfig): MapCareerState => withTeams(teamBoard(config), TEAMS_ON_BOARD, config);
  const yearOn = opened(playYear(withTeams(teamMap(GROUND), TEAMS_ON_BOARD, GROUND), {}, 1, GROUND).state, 1, GROUND);
  return [
    ["teams off", teamBoard(MAP_TEST), MAP_TEST],
    ["teams", crowd(TEAMS), TEAMS],
    ["the ground", crowd(GROUND), GROUND],
    ["buyouts", crowd(BUYOUTS), BUYOUTS],
    ["a year on", yearOn, GROUND],
  ];
};

describe("the words of the hover cards", () => {
  it("\"turn\" and \"quarter\" appear in no card", () => {
    let cards = 0;
    for (const [name, state, config] of boards()) {
      const view = mapViewFor(state, 0);
      const rows: readonly TeamRow[] = ordersView(state, draftFor(state, config), null, config).teams.rows;
      const seen: HoverCard[] = [];

      // Every tile of the map, as the pointer can be over any.
      for (let tile = 0; tile < state.map.grid.width * state.map.grid.height; tile++) seen.push(tileCard(state, view, tile, config));
      // Every team's chip, with its moves spent and to spare, and a rival's.
      for (const row of rows) for (const movesLeft of [0, 1, 2, 3]) seen.push(teamCard({ ...row, movesLeft }));
      for (const company of state.companies) seen.push(rivalTeamCard(company.name));
      // And through the door the screen uses.
      for (const tile of [boardTile(6), boardTile(7), boardTile(9), boardTile(13)]) {
        const card = cardFor(state, view, { ...NO_HOVER, tile }, rows, config);
        if (card !== null) seen.push(card);
      }

      for (const card of seen) {
        expect(wordsOf(card), `${name}: ${JSON.stringify(card)}`).not.toMatch(FORBIDDEN);
        // A line is a line: no gaps, no raw numbers that were not made, nothing left undefined.
        for (const line of [card.title, ...card.lines]) {
          expect(line.trim(), `${name}: ${JSON.stringify(card)}`).toBe(line);
          expect(line).not.toBe("");
          expect(line).not.toMatch(/undefined|NaN|null|\[object/);
        }
      }
      cards += seen.length;
    }
    // The sweep has teeth: it saw a good many cards.
    expect(cards).toBeGreaterThan(4000);
  });

  it("a year is a year and a move is a move", () => {
    const state = withTeams(teamBoard(), [{ companyId: 0, number: 1, tile: boardTile(7), movesLeft: 2 }]);
    const [row] = ordersView(state, draftFor(state, TEAMS), null, TEAMS).teams.rows;
    const words = wordsOf(teamCard(row as TeamRow));
    expect(words).toMatch(/2 moves left this year/);
  });
});
