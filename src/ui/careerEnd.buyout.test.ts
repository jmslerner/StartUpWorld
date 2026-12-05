import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { CAREER_TEST, atTurn, newCareer, withCareerOf } from "../engine/careerKit";
import { BLITZ, BOOT, HUMAN, resolve, withCompany } from "../engine/testKit";
import type { CompanyReport, GameState, TurnLog } from "../engine/types";
import type { CareerRecord } from "../state/careerRecord";
import { careerEndView } from "./careerEnd";
import { marksOf } from "./careerTimeline";
import { RivalsPanel } from "./components/RivalsPanel";
import { rivalCareerRows } from "./careerReport";
import { EndView } from "./screens/EndScreen";
import { endView, reportView, resourceView, rivalsView } from "./viewModel";
import { wordsFor } from "./words";

describe("the end of a career, when the player's company is marked as bought", () => {
  // The game never does this: the rules refuse a bid for the player's company and the save refuses a record in which
  // seat 0 went out as bought. So the end views write no words for it; they only must not break.
  const bought = withCompany(atTurn(newCareer(), 6), HUMAN, { out: { turn: 5, reason: "acquired", users: 0, headcount: 0 } });

  it("a player's company marked as bought, which the game never does, ends as a loss on stake and throws nothing", () => {
    const career = careerEndView(bought, [], CAREER_TEST);
    expect(career).toMatchObject({ kind: "stake-loss", won: false, sound: "loss", year: 1994 });
    expect(`${career?.title} ${career?.text}`).not.toMatch(/acquired|bought/i);
    expect(career?.standings.find((standing) => standing.you)?.out).toMatchObject({ reason: "acquired" });

    const race = endView(bought, CAREER_TEST);
    expect(race).toMatchObject({ kind: "stake-loss", won: false, sound: "loss" });
    expect(`${race?.title} ${race?.text}`).not.toMatch(/acquired|bought/i);
  });

  it("is the same with a rescue behind it", () => {
    const rescued = withCompany(bought, HUMAN, {
      career: { ...(bought.companies[HUMAN]?.career as NonNullable<(typeof bought.companies)[0]["career"]>), rescue: { turn: 3, reason: "bankrupt" } },
    });
    expect(careerEndView(rescued, [], CAREER_TEST)).toMatchObject({ kind: "stake-loss", won: false });
    expect(endView(rescued, CAREER_TEST)).toMatchObject({ kind: "stake-loss", won: false });
  });
});

// ── A bought rival, by name, on every screen that words how a company went out ──

/** A career in which the player's company is out (the career is over, so the end screen shows), with Zipp and Oakline's seat as given. */
const ended = (patch: (game: GameState) => GameState): GameState =>
  patch(withCareerOf(withCompany(atTurn(newCareer(), 13), HUMAN, { out: { turn: 12, reason: "bankrupt", users: 0, headcount: 0 } }), HUMAN, { rescue: { turn: 4, reason: "bankrupt" } }));

/** Zipp (seat 1) bought by Nimbus in 1997 with its 4,200 users, and Oakline (seat 2) bought by the player in 1996, its seat since taken by Newco. */
const withBought = (game: GameState): GameState =>
  withCareerOf(
    withCompany(withCompany(game, BLITZ, { users: 0, headcount: 0, out: { turn: 8, reason: "acquired", users: 4_200, headcount: 3 } }), BOOT, { name: "Newco" }),
    BOOT,
    { founded: 10 },
  );

const RECORD: CareerRecord = [
  { kind: "rivalOut", turn: 8, seat: BLITZ, name: "Zipp", founded: 1, reason: "acquired", buyer: "Nimbus" },
  { kind: "rivalOut", turn: 7, seat: BOOT, name: "Oakline", founded: 1, reason: "acquired", buyer: "you" },
  { kind: "rivalIn", turn: 10, seat: BOOT, name: "Newco", pitch: "Something new." },
];

/** The words of a screen, with the markup taken out. */
const textOf = (markup: string): string => markup.replace(/<[^>]*>/g, " ").replace(/\s+/g, " ");

describe("a bought rival on the end screen and the Rivals tab", () => {
  it("the end screen's rivals: a bought one names its buyer, among the standing and among the gone", () => {
    const game = ended(withBought);
    const view = careerEndView(game, RECORD, CAREER_TEST)!;
    // Among the standing: Zipp is out as bought, and says by whom; the others carry no such key.
    const zipp = view.standings.find((standing) => standing.id === BLITZ)!;
    expect(zipp).toMatchObject({ out: { reason: "acquired" }, boughtBy: "Nimbus" });
    for (const standing of view.standings.filter((each) => each.id !== BLITZ)) expect("boughtBy" in standing, standing.name).toBe(false);
    // A newcomer in the bought company's seat is not a bought company, whatever the seat's last exit was.
    expect(view.standings.find((standing) => standing.id === BOOT)).toMatchObject({ name: "Newco", out: null });
    // Among the gone: Oakline, bought by the player, its seat taken by Newco.
    expect(view.gone).toEqual([{ name: "Oakline", foundedYear: 1990, outYear: 1996, reason: "acquired", buyer: "you" }]);

    const markup = textOf(
      renderToStaticMarkup(createElement(EndView, { game, seed: 1, record: RECORD, config: CAREER_TEST, hasReport: false, onReport: () => undefined, onNewGame: () => undefined })),
    );
    expect(markup).toContain("Bought by Nimbus in 1997 with 4,200 users.");
    expect(markup).toContain("Oakline, founded 1990: bought by you in 1996.");
    expect(markup).not.toMatch(/Zipp[^.]*fired|Founder fired/i);
  });

  it("the end screen words a firing and a bankruptcy as it did, and a gone company's buyer is absent unless it was bought", () => {
    const game = ended((state) =>
      withCareerOf(withCompany(withCompany(state, BLITZ, { out: { turn: 8, reason: "bankrupt", users: 900, headcount: 2 } }), BOOT, { name: "Newco" }), BOOT, { founded: 10 }),
    );
    const record: CareerRecord = [
      { kind: "rivalOut", turn: 8, seat: BLITZ, name: "Zipp", founded: 1, reason: "bankrupt" },
      { kind: "rivalOut", turn: 7, seat: BOOT, name: "Oakline", founded: 1, reason: "fired" },
    ];
    const view = careerEndView(game, record, CAREER_TEST)!;
    expect(view.gone).toEqual([{ name: "Oakline", foundedYear: 1990, outYear: 1996, reason: "fired" }]);
    expect("boughtBy" in view.standings.find((standing) => standing.id === BLITZ)!).toBe(false);
    const markup = textOf(
      renderToStaticMarkup(createElement(EndView, { game, seed: 1, record, config: CAREER_TEST, hasReport: false, onReport: () => undefined, onNewGame: () => undefined })),
    );
    expect(markup).toContain("Bankrupt in 1997 with 900 users.");
    expect(markup).toContain("Oakline, founded 1990: founder fired in 1996.");
    expect(markup).not.toMatch(/bought/i);
  });

  it("the Rivals tab says who bought a rival, and keeps its old words for a failure", () => {
    const game = ended(withBought);
    const words = wordsFor(CAREER_TEST);
    const panel = (buyers?: Readonly<Record<number, string>>, state: GameState = game): string =>
      textOf(
        renderToStaticMarkup(
          createElement(RivalsPanel, { you: resourceView(state, CAREER_TEST), rivals: rivalsView(state, CAREER_TEST), words, careers: rivalCareerRows(state, CAREER_TEST), buyers }),
        ),
      );
    expect(panel({ 1: "Nimbus" })).toContain("bought by Nimbus in 1997");
    expect(panel({ 1: "you" })).toContain("bought by you in 1997");
    // Given no buyer, it is a rival; and never a firing.
    expect(panel()).toContain("bought by a rival in 1997");
    expect(panel()).not.toMatch(/founder fired|bankrupt in/);

    const failed = withCompany(withCompany(game, BLITZ, { out: { turn: 8, reason: "bankrupt", users: 0, headcount: 0 } }), BOOT, { out: { turn: 8, reason: "fired", users: 0, headcount: 0 } });
    const text = panel(undefined, failed);
    expect(text).toContain("bankrupt in 1997");
    expect(text).toContain("founder fired in 1997");
    expect(text).not.toContain("bought");
  });
});

describe("a bought rival in the timeline and the year's report", () => {
  it("the timeline says who bought whom", () => {
    const rivalOut = (buyer?: string): CareerRecord => [{ kind: "rivalOut", turn: 8, seat: BLITZ, name: "Zipp", founded: 1, reason: "acquired", ...(buyer === undefined ? {} : { buyer }) }];
    expect(marksOf(rivalOut("Nimbus"), CAREER_TEST).map((mark) => mark.text)).toEqual(["Zipp was bought by Nimbus"]);
    expect(marksOf(rivalOut("you"), CAREER_TEST).map((mark) => mark.text)).toEqual(["Zipp was bought by you"]);
    expect(marksOf(rivalOut(), CAREER_TEST).map((mark) => mark.text)).toEqual(["Zipp was bought by a rival"]);
    expect(marksOf(rivalOut("Nimbus"), CAREER_TEST)).toEqual([{ year: 1997, kind: "rivalOut", yours: false, text: "Zipp was bought by Nimbus" }]);
  });

  /** The player's report for a year, with these rivals' reports out as given: the log and the board the year left. */
  const yearWith = (outs: Readonly<Record<number, { reason: "bankrupt" | "fired" | "acquired"; users: number; headcount: number }>>): { game: GameState; log: TurnLog } => {
    const before = atTurn(newCareer(), 6);
    const { log, state } = resolve(before, {}, 1, CAREER_TEST);
    const reports = log.companies.map((each, seat) => {
      const exit = outs[seat];
      return exit === undefined || each === null ? each : ({ ...each, out: exit.reason } as CompanyReport);
    });
    let game = state;
    for (const [seat, exit] of Object.entries(outs)) game = withCompany(game, Number(seat), { out: { turn: log.turn, ...exit }, users: 0, headcount: 0 });
    return { game, log: { ...log, companies: reports } };
  };

  it("the year's moves say a rival was bought out, and say nothing of a firing", () => {
    const { game, log } = yearWith({ [BLITZ]: { reason: "acquired", users: 900, headcount: 3 } });
    const moves = reportView(game, log, CAREER_TEST)!.moves;
    expect(moves).toContain("Zipp was bought out.");
    expect(moves.join("\n")).not.toMatch(/fired|bankrupt|shut down/);
  });

  it("a bought rival's users and people are not 'released'", () => {
    // The only company out that year is a bought one: its users and people went to its buyer.
    const bought = yearWith({ [BLITZ]: { reason: "acquired", users: 900, headcount: 3 } });
    expect(reportView(bought.game, bought.log, CAREER_TEST)!.released).toBeNull();
    // A bankrupt rival's are released, as before, and a bought one's beside it are not counted.
    const both = yearWith({ [BLITZ]: { reason: "acquired", users: 900, headcount: 3 }, [BOOT]: { reason: "bankrupt", users: 1_000, headcount: 2 } });
    expect(reportView(both.game, both.log, CAREER_TEST)!.released).toEqual({ users: 1_000, people: 2 });
    const failed = yearWith({ [BLITZ]: { reason: "fired", users: 900, headcount: 3 } });
    expect(reportView(failed.game, failed.log, CAREER_TEST)!.released).toEqual({ users: 900, people: 3 });
  });

  it("a record from before buyouts reads as it did", () => {
    // Bankrupt and fired, word for word.
    expect(
      marksOf(
        [
          { kind: "rivalOut", turn: 8, seat: BOOT, name: "Zed", founded: 1, reason: "bankrupt" },
          { kind: "rivalOut", turn: 9, seat: BLITZ, name: "Zipp", founded: 1, reason: "fired" },
        ],
        CAREER_TEST,
      ).map((mark) => mark.text),
    ).toEqual(["Zed went bankrupt", "Zipp's founder was fired"]);
    const { game, log } = yearWith({ [BLITZ]: { reason: "fired", users: 900, headcount: 3 }, [BOOT]: { reason: "bankrupt", users: 1_000, headcount: 2 } });
    const moves = reportView(game, log, CAREER_TEST)!.moves;
    expect(moves).toContain("Oakline went bankrupt and shut down.");
    expect(moves).toContain("Zipp's board fired its founder. The company shut down.");
    expect(moves.join("\n")).not.toMatch(/bought/);
  });
});
