import { afterEach, describe, expect, it, vi } from "vitest";
import type { MapCareerConfig } from "../../config";
import { branchRent, mapViewFor } from "../../map";
import type { MapCareerState } from "../../map";
import { boardTile, GROUND, MAP_TEST, opened, playYear, TEAMS, teamBoard, teamMap, withTeams } from "../../map/testKit";
import { draftFor } from "../../state/mapDraft";
import { money } from "../format";
import { cardFor, cardOrNone, cardsAllowed, MAX_CARD_LINES, rivalTeamCard, teamCard, tileCard, type CardGate, type HoverCard } from "./hoverCard";
import { NO_HOVER } from "./hoverStore";
import { ordersView, type TeamRow } from "./mapOrders";

// The team board (src/map/testKit.ts), on row 12: city 0, the player's headquarters, on column 6; water on column 4,
// hills on column 8; city 3, a finance hub with the Incumbent's branch, on column 9; city 1, a tech valley the player
// has not seen, on column 13; city 2, the Incumbent's headquarters, on column 30, never seen. The player has columns 3
// to 9 in view, and has seen columns 2 and 10. Seat 1 is Zipp, seat 3 Nimbus, the Incumbent.

afterEach(() => {
  vi.restoreAllMocks();
});

const HQ = boardTile(6);
const CITY3 = boardTile(9);
const VALLEY = boardTile(13);
const FAR_HQ = boardTile(30);
const WATER = boardTile(4);
const HILLS = boardTile(8);
/** Open land in view, and open land seen but not in view. */
const OPEN = boardTile(7);
const SEEN = boardTile(10);

const cardOf = (state: MapCareerState, tile: number, config: MapCareerConfig = TEAMS): HoverCard =>
  tileCard(state, mapViewFor(state, 0), tile, config);

const rowsOf = (state: MapCareerState, config: MapCareerConfig = TEAMS): readonly TeamRow[] =>
  ordersView(state, draftFor(state, config), null, config).teams.rows;

/** A copy of the state with the player's fog on one tile set by hand. */
const withFog = (state: MapCareerState, tile: number, level: 0 | 1 | 2): MapCareerState => {
  const fog = (state.map.fog[0] as Uint8Array).slice();
  fog[tile] = level;
  return { ...state, map: { ...state.map, fog: state.map.fog.map((own, id) => (id === 0 ? fog : own)) } };
};

const everything = (card: HoverCard): string => [card.title, ...card.lines].join("\n");

describe("what the card says of a tile", () => {
  it("unexplored ground says only that", () => {
    // The tech valley the player has never seen, with a rival's team on it, and the Incumbent's headquarters.
    const state = withTeams(teamBoard(), [
      { companyId: 3, number: 1, tile: VALLEY },
      { companyId: 3, number: 2, tile: FAR_HQ },
      { companyId: 0, number: 1, tile: HQ },
    ]);
    for (const tile of [VALLEY, FAR_HQ, boardTile(20, 3)]) {
      const card = cardOf(state, tile);
      expect(card).toEqual({ title: "Not explored yet", lines: [] });
    }
    expect(everything(cardOf(state, VALLEY))).not.toMatch(/tech valley|Nimbus|dev team|metro/i);
  });

  it("a city card never names a rival office the fog hides", () => {
    // The Incumbent's headquarters in the city the player has never seen: not its name, nor its type, nor its office.
    const state = teamBoard();
    const hidden = cardOf(state, FAR_HQ);
    expect(hidden).toEqual({ title: "Not explored yet", lines: [] });
    const name = state.map.cities[2]?.name ?? "";
    expect(name).not.toBe("");
    expect(everything(hidden)).not.toContain(name);
    expect(everything(hidden)).not.toContain("Nimbus");
    expect(everything(hidden)).not.toMatch(/office/i);

    // The branch in the finance hub the player has seen: named, and only there.
    const seen = cardOf(state, CITY3);
    expect(seen.title).toBe(state.map.cities[3]?.name);
    expect(seen.lines).toContain("Offices: Nimbus");

    // A city whose tile the fog takes back (by hand) says nothing of its offices again.
    const dark = withFog(state, CITY3, 0);
    const card = cardOf(dark, CITY3);
    expect(card).toEqual({ title: "Not explored yet", lines: [] });
  });

  it("a card has at most four lines", () => {
    // Every tile of a board crowded with teams of every company, on every set of numbers the panels run on.
    const crowd = withTeams(teamBoard(GROUND), [
      { companyId: 0, number: 1, tile: CITY3 },
      { companyId: 0, number: 2, tile: CITY3 },
      { companyId: 1, number: 1, tile: CITY3 },
      { companyId: 1, number: 2, tile: CITY3 },
      { companyId: 3, number: 1, tile: CITY3 },
      { companyId: 0, number: 3, tile: OPEN },
      { companyId: 1, number: 3, tile: OPEN },
      { companyId: 3, number: 2, tile: OPEN },
      { companyId: 0, number: 4, tile: HQ },
      { companyId: 3, number: 3, tile: HQ },
    ], GROUND);
    for (const [state, config] of [
      [crowd, GROUND],
      [teamBoard(MAP_TEST), MAP_TEST],
    ] as const) {
      const view = mapViewFor(state, 0);
      let most = 0;
      for (let tile = 0; tile < state.map.grid.width * state.map.grid.height; tile++) {
        const card = tileCard(state, view, tile, config);
        expect(card.title).not.toBe("");
        expect(card.lines.length, `tile ${tile}`).toBeLessThanOrEqual(MAX_CARD_LINES);
        most = Math.max(most, card.lines.length);
      }
      if (state === crowd) expect(most).toBe(MAX_CARD_LINES);
    }
    expect(MAX_CARD_LINES).toBe(4);
    // A team's card too, in every state a row can stand in.
    for (const row of rowsOf(crowd, GROUND)) expect(teamCard(row).lines.length).toBeLessThanOrEqual(MAX_CARD_LINES);
  });

  it("open ground and hills say the ground and the work rate a team would have there", () => {
    const state = teamBoard();
    expect(cardOf(state, OPEN)).toEqual({ title: "Open land", lines: ["A dev team here works at × 0.5 (open ground)"] });
    expect(cardOf(state, HILLS)).toEqual({ title: "Hills", lines: ["A dev team here works at × 0.5 (open ground)"] });
    // Water takes no team, so it has no rate; with the teams switched off nothing is said of them anywhere.
    expect(cardOf(state, WATER)).toEqual({ title: "Open water", lines: [] });
    expect(cardOf(teamBoard(MAP_TEST), OPEN, MAP_TEST)).toEqual({ title: "Open land", lines: [] });
  });

  it("the player's own teams on the tile, and a rival's only where it is in view", () => {
    const state = withTeams(teamBoard(), [
      { companyId: 0, number: 2, tile: OPEN },
      { companyId: 0, number: 1, tile: OPEN },
      { companyId: 1, number: 1, tile: OPEN },
      { companyId: 1, number: 2, tile: OPEN },
      { companyId: 3, number: 1, tile: OPEN },
      // A rival's team on ground seen but not in view, and on ground never explored.
      { companyId: 3, number: 2, tile: SEEN },
      { companyId: 1, number: 3, tile: boardTile(11) },
    ]);
    const here = cardOf(state, OPEN);
    expect(here.lines).toContain("Your dev teams here: 1, 2");
    expect(here.lines).toContain("Rival dev teams here: Zipp 2, Nimbus 1");

    const one = withTeams(teamBoard(), [{ companyId: 3, number: 1, tile: OPEN }, { companyId: 0, number: 1, tile: HQ }]);
    expect(cardOf(one, OPEN).lines).toContain("Nimbus has a dev team here");
    expect(cardOf(one, HQ).lines).toContain("Your dev team here: 1");
    const two = withTeams(teamBoard(), [{ companyId: 1, number: 1, tile: OPEN }, { companyId: 1, number: 2, tile: OPEN }]);
    expect(cardOf(two, OPEN).lines).toContain("Zipp has 2 dev teams here");

    // Out of view: seen ground says its ground and its rate and nothing of the team; unexplored says nothing.
    const seen = cardOf(state, SEEN);
    expect(seen.title).toBe("Open land");
    expect(everything(seen)).not.toMatch(/Nimbus|Zipp|dev teams? here:|has a dev team/);
    expect(cardOf(state, boardTile(11))).toEqual({ title: "Not explored yet", lines: [] });
    // The same tile, taken out of view by hand, drops the rival's team and keeps the player's.
    const away = withFog(state, OPEN, 1);
    expect(everything(cardOf(away, OPEN))).not.toMatch(/Nimbus|Zipp/);
  });

  it("says the dev team gives the player presence only where it does", () => {
    const state = withTeams(teamBoard(GROUND), [{ companyId: 0, number: 1, tile: OPEN }], GROUND);
    expect(cardOf(state, OPEN, GROUND).lines).toContain("Your dev team gives you presence here");
    // With the presence switched off, or on a tile no team of the player's touches, the line is not there.
    const off = withTeams(teamBoard(TEAMS), [{ companyId: 0, number: 1, tile: OPEN }], TEAMS);
    expect(everything(cardOf(off, OPEN, TEAMS))).not.toMatch(/presence/);
    expect(everything(cardOf(state, boardTile(3, 8), GROUND))).not.toMatch(/presence/);
    // And a rival's team gives the player none, in view or out.
    const rival = withTeams(teamBoard(GROUND), [{ companyId: 3, number: 1, tile: OPEN }], GROUND);
    expect(everything(cardOf(rival, OPEN, GROUND))).not.toMatch(/presence/);
  });

  it("a seen city says its name, its kind, its offices and what a branch there costs a year", () => {
    const state = teamBoard();
    const card = cardOf(state, CITY3);
    const rent = money(branchRent(state, 3, TEAMS));
    expect(card.title).toBe(state.map.cities[3]?.name);
    expect(card.lines[0]).toMatch(/^Finance hub, /);
    expect(card.lines).toContain("Offices: Nimbus");
    expect(card.lines).toContain(`A branch here costs ${rent} a year in rent`);
    expect(card.lines.length).toBeLessThanOrEqual(MAX_CARD_LINES);

    // The player's own headquarters: its offices include "yours", and there is no branch to open.
    const home = cardOf(state, HQ);
    expect(home.title).toBe(state.map.cities[0]?.name);
    expect(home.lines[0]).toMatch(/^Consumer metro, /);
    expect(home.lines).toContain("Offices: yours");
    expect(everything(home)).not.toMatch(/branch/i);

    // A city seen but out of view still tells its kind and its offices, and no rival's team on it.
    const gone = withFog(withTeams(state, [{ companyId: 3, number: 1, tile: CITY3 }]), CITY3, 1);
    const away = cardOf(gone, CITY3);
    expect(away.lines).toContain("Offices: Nimbus");
    expect(everything(away)).not.toMatch(/Nimbus has|Rival dev|Your dev/);
  });
});

describe("the card of a dev team's chip", () => {
  it("the player's team: its name, where it works and at what rate, its moves left", () => {
    const state = withTeams(teamBoard(), [{ companyId: 0, number: 1, tile: OPEN, movesLeft: 3 }]);
    const [row] = rowsOf(state);
    expect(row).toBeDefined();
    const card = teamCard(row as TeamRow);
    expect(card.title).toBe("Dev team 1");
    expect(card.lines).toEqual(["Open land · works at × 0.5", "3 moves left this year"]);

    expect(teamCard({ ...(row as TeamRow), movesLeft: 1 }).lines).toContain("1 move left this year");
    expect(teamCard({ ...(row as TeamRow), movesLeft: 0 }).lines).toContain("No moves left this year");
  });

  it("a crowded team says what the crowd does to its rate", () => {
    const state = withTeams(teamBoard(), [
      { companyId: 0, number: 1, tile: CITY3 },
      { companyId: 0, number: 2, tile: CITY3 },
      { companyId: 0, number: 3, tile: CITY3 },
    ]);
    const row = rowsOf(state).find((each) => each.number === 1) as TeamRow;
    expect(row.crowd).toBe(3);
    const card = teamCard(row);
    expect(card.lines[0]).toBe(`${state.map.cities[3]?.name} · works at × ${row.rate}`);
    expect(card.lines).toContain("3 teams here lower its rate");

    // Alone there is nothing to say of a crowd.
    const alone = withTeams(teamBoard(), [{ companyId: 0, number: 1, tile: CITY3 }]);
    expect(everything(teamCard(rowsOf(alone)[0] as TeamRow))).not.toMatch(/lower its rate/);
  });

  it("a rival's chip says whose team it is and no more", () => {
    expect(rivalTeamCard("Zipp")).toEqual({ title: "Zipp's dev team", lines: [] });
  });
});

describe("the card for what the pointer is over", () => {
  const state = withTeams(teamBoard(), [
    { companyId: 0, number: 1, tile: OPEN, movesLeft: 2 },
    { companyId: 3, number: 1, tile: boardTile(7, 11) },
    { companyId: 1, number: 1, tile: boardTile(12) },
  ]);
  const view = mapViewFor(state, 0);
  const rows = rowsOf(state);
  const at = (hover: Partial<typeof NO_HOVER>): HoverCard | null => cardFor(state, view, { ...NO_HOVER, ...hover }, rows, TEAMS);

  it("nothing under the pointer is no card", () => {
    expect(at({})).toBeNull();
    expect(at({ label: "Open land" })).toBeNull();
  });

  it("a tile is its tile's card, and a chip outranks the tile under it", () => {
    expect(at({ tile: HILLS })).toEqual(cardOf(state, HILLS));
    expect(at({ tile: OPEN, chip: { seat: 0, unit: 1, tile: OPEN } })).toEqual(teamCard(rows[0] as TeamRow));
    expect(at({ tile: OPEN, chip: { seat: 3, unit: null, tile: boardTile(7, 11) } })).toEqual(rivalTeamCard("Nimbus"));
  });

  it("a chip of the player's that the panels do not name is only a dev team", () => {
    expect(at({ chip: { seat: 0, unit: null, tile: OPEN } })).toEqual({ title: "Your dev team", lines: [] });
    expect(at({ chip: { seat: 0, unit: 9, tile: OPEN } })).toEqual({ title: "Your dev team", lines: [] });
  });

  it("a rival's chip is told only while that rival's team is in view on its tile", () => {
    // Zipp's team on column 12 is on ground the player has not explored: a chip there, held over from an earlier scene,
    // is no card.
    expect(at({ chip: { seat: 1, unit: null, tile: boardTile(12) } })).toBeNull();
    // A team that is not there at all, and a seat that is not a company.
    expect(at({ chip: { seat: 1, unit: null, tile: OPEN } })).toBeNull();
    expect(at({ chip: { seat: 9, unit: null, tile: OPEN } })).toBeNull();
  });
});

describe("a card that cannot be made", () => {
  it("is no card, and is told, and never throws into the screen", () => {
    const failure = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const state = teamBoard();
    const view = mapViewFor(state, 0);
    const hover = { ...NO_HOVER, tile: OPEN };
    // The same card as the door it guards, when all is well.
    expect(cardOrNone(state, view, hover, [], TEAMS)).toEqual(cardFor(state, view, hover, [], TEAMS));
    expect(failure).not.toHaveBeenCalled();

    // A state the view was not made from, with no map to speak of.
    const broken = { ...state, map: undefined } as unknown as MapCareerState;
    expect(() => cardOrNone(broken, view, hover, [], TEAMS)).not.toThrow();
    expect(cardOrNone(broken, view, hover, [], TEAMS)).toBeNull();
    expect(failure).toHaveBeenCalled();
  });
});

describe("when the cards show", () => {
  const OPEN_GATE: CardGate = { finePointer: true, phase: "planning", strip: false, dialog: false, tour: false, over: false };

  it("with a fine pointer, while the player plans a year or chooses a home", () => {
    expect(cardsAllowed(OPEN_GATE)).toBe(true);
    expect(cardsAllowed({ ...OPEN_GATE, phase: "choosing" })).toBe(true);
  });

  it("not without a fine pointer, and not while the rivals move, before a career, or once it is over", () => {
    expect(cardsAllowed({ ...OPEN_GATE, finePointer: false })).toBe(false);
    expect(cardsAllowed({ ...OPEN_GATE, phase: "rivals" })).toBe(false);
    expect(cardsAllowed({ ...OPEN_GATE, phase: "off" })).toBe(false);
    expect(cardsAllowed({ ...OPEN_GATE, over: true })).toBe(false);
  });

  it("nothing shows over the rivals' strip, a dialog or the tour", () => {
    expect(cardsAllowed({ ...OPEN_GATE, strip: true })).toBe(false);
    expect(cardsAllowed({ ...OPEN_GATE, dialog: true })).toBe(false);
    expect(cardsAllowed({ ...OPEN_GATE, tour: true })).toBe(false);
    // A resume in the middle of the rivals' moves is the strip too: the strip is up whatever the phase says.
    expect(cardsAllowed({ ...OPEN_GATE, phase: "choosing", strip: true })).toBe(false);
  });
});

describe("cards never change the game", () => {
  it("a sweep of every card leaves the state as it was, and the year played from it is the year played without the sweep", () => {
    const state = withTeams(
      teamMap(GROUND),
      [
        { companyId: 0, number: 1, tile: CITY3 },
        { companyId: 1, number: 1, tile: OPEN },
        { companyId: 3, number: 1, tile: OPEN },
      ],
      GROUND,
    );
    const untouched = structuredClone(state);

    const view = mapViewFor(state, 0);
    const rows = rowsOf(opened(state, 1, GROUND), GROUND);
    for (let tile = 0; tile < state.map.grid.width * state.map.grid.height; tile++) {
      tileCard(state, view, tile, GROUND);
      cardFor(state, view, { ...NO_HOVER, tile }, rows, GROUND);
    }
    for (const row of rows) teamCard(row);
    cardFor(state, view, { ...NO_HOVER, chip: { seat: 3, unit: null, tile: OPEN } }, rows, GROUND);
    expect(state).toEqual(untouched);

    // The year played from the state the cards were read from, and from the copy that was never read: the same.
    const read = playYear(state, {}, 1, GROUND);
    const unread = playYear(untouched, {}, 1, GROUND);
    expect(read.state).toEqual(unread.state);
    expect(read.log).toEqual(unread.log);
  });
});
