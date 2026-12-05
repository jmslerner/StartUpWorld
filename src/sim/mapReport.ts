// The map career's balance report: the career's own report for the baseline bot's batch, read against the map career's
// targets, with the loophole pilots' verdicts, then what only the map has: how often the generator fell back to the
// fairest map, how many branches each style has at each checkpoint year and how much of the demand they reach, the dev
// teams each style holds and the work they do (in a batch where a team was hired), the users those teams won by standing
// where they did (in a batch where a team won any), the bids and the buyouts closed (in a batch where a company bid),
// how the home city's type bears on the wins, the users nobody served and the people hired from a private pool. The
// sixth target, that never expanding wins less than a share of what the baseline bot wins, is read from the
// never-expands pilot's batch, and the seventh, that never hiring a dev team wins a share of it within a band, from the
// never-hires pilot's (ruling 38). A report with no pilots says so.

import type { MapCareerConfig } from "../config";
import { checkCareerTargets, checkLoophole, formatCareerReport, summarizeCareers, type CareerCheck, type CareerCheckId } from "./careerReport";
import { SEATS, median, type Seat } from "./report";
import type { SimMapCareer } from "./runMap";

const STYLE_LABEL: Record<Seat, string> = { baseline: "Baseline bot", blitzscaler: "Blitzscaler", bootstrapper: "Bootstrapper", incumbent: "Incumbent" };

const percent = (value: number): string => `${(value * 100).toFixed(1)}%`;
const whole = (value: number): string => Math.round(value).toLocaleString("en-US");
/** Shares compared to a billionth, as the career's loophole check compares them. */
const billionths = (value: number): number => Math.round(value * 1e9);

/** One target of the map career: the career's five, the never-expands pilot's and the never-hires pilot's. */
export interface MapCheck {
  readonly id: CareerCheckId | "never-expands" | "never-hires";
  readonly label: string;
  readonly pass: boolean;
  readonly detail: string;
}

/**
 * The batches the pilots played on the same seeds as the baseline bot's: the one the sixth target reads, the one the
 * seventh reads when dev teams are in the game, and the loopholes. A run of one pilot (`pilot=<name>`) holds only the
 * batch that pilot played, and what was not played reads as it does in a run with no pilots.
 */
export interface MapPilotRuns {
  readonly neverExpands?: readonly SimMapCareer[];
  readonly neverHires?: readonly SimMapCareer[];
  readonly loopholes: readonly { readonly name: string; readonly careers: readonly SimMapCareer[] }[];
}

/**
 * The career's five targets, then the sixth when the never-expands pilot's batch was run, then the seventh, last, when
 * the never-hires pilot's was.
 */
export const checkMapTargets = (
  baseline: readonly SimMapCareer[],
  neverExpands: readonly SimMapCareer[] | null | undefined,
  config: MapCareerConfig,
  neverHires?: readonly SimMapCareer[],
): MapCheck[] => {
  const sim = config.map.sim;
  const bot = summarizeCareers(baseline);
  const checks: MapCheck[] = checkCareerTargets(bot, sim.targets, sim.leaderYear);
  const botShare = bot.winShare.baseline;
  if (neverExpands !== null && neverExpands !== undefined) {
    const pilot = summarizeCareers(neverExpands).winShare.baseline;
    // A baseline bot that never wins leaves nothing to be under: the check fails, and nothing is divided.
    const pass = billionths(pilot) < billionths(sim.targets.neverExpandsBelow * botShare);
    checks.push({
      id: "never-expands",
      label: `Never-expands pilot wins less than ${percent(sim.targets.neverExpandsBelow)} of the baseline bot's share`,
      pass,
      detail: `${percent(pilot)} of ${percent(botShare)}`,
    });
  }
  if (neverHires !== undefined) {
    const pilot = summarizeCareers(neverHires).winShare.baseline;
    const [low, high] = sim.targets.neverHiresShare;
    // Both ends are in the band, as the career's ranges are. A baseline bot that never wins fails it: nothing is divided.
    const pass = botShare > 0 && billionths(low * botShare) <= billionths(pilot) && billionths(pilot) <= billionths(high * botShare);
    checks.push({
      id: "never-hires",
      label: `Never-hires pilot wins ${percent(low)} to ${percent(high)} of the baseline bot's share`,
      pass,
      detail: `${percent(pilot)} of ${percent(botShare)}`,
    });
  }
  return checks;
};

const NUMBER_WORDS = ["no", "one", "two", "three", "four", "five", "six", "seven", "eight"];

/** How many batches a run played, in words: "one batch", "five batches", "eight batches". */
export const batchWords = (batches: number): string => `${NUMBER_WORDS[batches] ?? String(batches)} ${batches === 1 ? "batch" : "batches"}`;

const line = (check: CareerCheck | MapCheck): string => `  ${check.pass ? "PASS" : "FAIL"}  ${check.label.padEnd(52)} ${check.detail}`;

/** What a career records of the map for each company at each checkpoint: by year, then seat. */
type CheckpointFact = "branches" | "reached" | "teams" | "teamWork" | "teamUsers";

export const formatMapReport = (careers: readonly SimMapCareer[], config: MapCareerConfig, pilots?: MapPilotRuns): string => {
  const sim = config.map.sim;
  // The career's report reads its targets and checkpoints from `config.sim`: the map career's own are read there.
  const asCareer = { ...config, sim };
  const summary = summarizeCareers(careers);
  const checks = checkMapTargets(careers, pilots?.neverExpands, config, pilots?.neverHires);
  const loopholes = (pilots?.loopholes ?? []).map(({ name, careers: played }) => checkLoophole(name, summarizeCareers(played), summary, sim.loopholeMargin));
  const five = checks.filter((check): check is CareerCheck => check.id !== "never-expands" && check.id !== "never-hires");
  const lines: string[] = [formatCareerReport(summary, five, loopholes, asCareer, null)];
  const sixth = checks.find((check) => check.id === "never-expands");
  lines.push(sixth === undefined ? "  Never-expands pilot: not measured in this run" : line(sixth));
  // The seventh has a line only when its pilot ran: a run with dev teams off has no such pilot, and no such line.
  const seventh = checks.find((check) => check.id === "never-hires");
  if (seventh !== undefined) lines.push(line(seventh));
  lines.push("");

  const row = (label: string, ...cells: string[]): string => `  ${label.padEnd(42)}${cells.map((cell) => cell.padStart(14)).join("")}`;
  const total = Math.max(1, careers.length);

  lines.push("The map", row("Needed the fairness fallback", percent(careers.filter((career) => career.map.fallback).length / total)));
  lines.push(row("Median spread of the map kept", median(careers.map((career) => career.map.spread)).toFixed(3)));
  lines.push(row("Median users nobody served, per career", whole(median(careers.map((career) => career.map.unserved)))));
  lines.push(row("Median private hires, per career", whole(median(careers.map((career) => career.map.privateHires)))), "");

  // These two tables' headings are wider than the others' cells.
  const wide = (label: string, ...cells: string[]): string => `  ${label.padEnd(42)}${cells.map((cell) => cell.padStart(16)).join("")}`;
  /**
   * A table's rows by checkpoint year and style, over that style's companies in the game that year: the median of
   * `counted`, the share of them with any, and the median of `measured` as `written` gives it. A style with no company
   * in the game that year has no row. Both tables are made of these rows, so they count the same companies.
   */
  const styleRows = (counted: CheckpointFact, measured: CheckpointFact, written: (median: number) => string): string[] => {
    const rows: string[] = [];
    for (const year of sim.checkpointYears) {
      for (const seat of SEATS) {
        const counts: number[] = [];
        const measures: number[] = [];
        for (const career of careers) {
          (career.checkpoints[year] ?? []).forEach((each, id) => {
            if (each.controller !== seat || !each.inGame) return;
            // A career that does not hold a fact reads as 0 for it.
            counts.push(career.map[counted]?.[year]?.[id] ?? 0);
            measures.push(career.map[measured]?.[year]?.[id] ?? 0);
          });
        }
        if (counts.length === 0) continue;
        rows.push(wide(`${year} ${STYLE_LABEL[seat]}`, median(counts).toFixed(1), percent(counts.filter((count) => count > 0).length / counts.length), written(median(measures))));
      }
    }
    return rows;
  };
  lines.push(
    "Branches as the year closes (medians of companies in the game)",
    `  The Incumbent starts with ${config.map.homes.incumbentBranches} branches, which these figures include.`,
    wide("", "median", "with a branch", "demand reached"),
    ...styleRows("branches", "reached", percent),
    "",
  );

  // The dev teams, in the same rows: only in a batch where a team was hired, so a run with dev teams off has no block.
  if (careers.some((career) => career.map.teamsHired > 0)) {
    lines.push(
      "Dev teams as the year closes (medians of companies in the game)",
      wide("", "median", "with a team", "team work"),
      ...styleRows("teams", "teamWork", (work) => work.toFixed(1)),
      "",
    );
  }

  // The users the teams won by standing where they did, after the teams' block and only when some team won any: with the
  // ground off, or in a run with no teams, no team wins a user and the report is the one of before.
  if (careers.some((career) => Object.values(career.map.teamUsers ?? {}).some((seats) => seats.some((users) => users > 0)))) {
    lines.push(
      "Users the dev teams won in the year (medians of companies in the game)",
      wide("", "median", "won any", "teams held"),
      ...styleRows("teamUsers", "teams", (teams) => teams.toFixed(1)),
      "",
    );
  }

  // The bids and the buyouts closed, after the users the teams won and only when some company bid: with the switch off, or
  // in careers that hold no such fact, nobody bids and the report is the one of before.
  if (careers.some((career) => (career.map.bids ?? 0) > 0)) {
    const closed = careers.flatMap((career) => career.map.buyouts ?? []);
    lines.push(
      "Buyouts",
      row("Bids, per career", (careers.reduce((sum, career) => sum + (career.map.bids ?? 0), 0) / total).toFixed(2)),
      row("Closed, per career", (closed.length / total).toFixed(2)),
      row("Careers with a buyout", percent(careers.filter((career) => (career.map.buyouts ?? []).length > 0).length / total)),
    );
    // One row for each style that bought, in the seats' order, as a share of the buyouts closed.
    for (const seat of SEATS) {
      const bought = closed.filter((buyout) => buyout.buyer === seat).length;
      if (bought > 0) lines.push(row(`Bought by the ${STYLE_LABEL[seat]}`, percent(bought / closed.length)));
    }
    // A median of two years is the one between them, to a whole year; with none closed there is no year to give.
    if (closed.length > 0) lines.push(row("Median year of a buyout", String(Math.round(median(closed.map((buyout) => buyout.year))))));
    lines.push("");
  }

  // Wins by the type of the home city: the three startups of 1990, then the baseline bot's seat alone. The Incumbent's
  // home is always a consumer metro, so it is left out. A newcomer's win is not a 1990 company's.
  const tally = new Map<string, { homes: number; wins: number; botHomes: number; botWins: number }>();
  for (const career of careers) {
    career.map.homes.forEach((type, seat) => {
      if (career.companies[seat]?.controller === "incumbent") return;
      const here = tally.get(type) ?? { homes: 0, wins: 0, botHomes: 0, botWins: 0 };
      const won = career.winnerSeat === seat && career.winnerFounded === 1 ? 1 : 0;
      here.homes += 1;
      here.wins += won;
      if (seat === 0) {
        here.botHomes += 1;
        here.botWins += won;
      }
      tally.set(type, here);
    });
  }
  lines.push(
    "Wins by the type of the home city (1990 companies; a newcomer's win is not counted here)",
    row("", "startups", "their wins", "bot's homes", "bot's wins"),
  );
  for (const type of Object.keys(config.map.cityTypes)) {
    const here = tally.get(type);
    if (here === undefined) continue;
    lines.push(row(type, whole(here.homes), percent(here.wins / here.homes), whole(here.botHomes), here.botHomes === 0 ? "-" : percent(here.botWins / here.botHomes)));
  }
  return lines.join("\n");
};
