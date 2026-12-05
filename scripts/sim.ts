// Headless balance simulator.
//
//   npm run sim                              1,000 seeded games, printed report
//   npm run sim -- games=200 seed=5001       a different batch
//   npm run sim -- set=ipo.users=300000      one number changed for this run (repeatable)
//   npm run sim -- strict=1                  exit with code 1 if any target fails
//   npm run sim:career                       the career instead: 1,000 careers from 1990 to 2038 (mode=career)
//   npm run sim:career -- games=100 set=career.eras.2.values.quality.decay=7
//   npm run sim:map                          the map career: 1,000 careers on a hex map of cities (mode=map)
//   npm run sim:map -- games=20 set=map.homes.tries=250
//   npm run sim:map -- pilots=0              the baseline bot's batch alone, for a quick trial
//
// An argument it does not know, or a config path that does not exist, stops the run with a message.
//
// The baseline bot sits in the player's seat against the three CPUs. The report ends with every
// number src/config.ts changed from the design's starting values (src/config.design.ts).
// In a career run the same seeds are played seven times: by the baseline bot, by the three loophole pilots, and for
// the three measures (the baseline bot with the platform shifts switched off, the end-game pilot and the pilot that
// reads the timeline). Each batch's time is printed.
// A map run (mode=map) plays the map career on the same seeds seven times: by the baseline bot, by the never-expands
// and never-hires pilots and by the four loophole pilots (pilots=0 plays the baseline bot's batch alone). With dev teams
// off (set=map.units.cap.max=0) the two pilots that are about teams are not played, and the run is the five batches of
// before teams. Each batch's time is printed, and the report ends with every number src/config.ts changed from the map
// career's design. strict=1 reads six targets: the seventh, the never-hires pilot's, is printed with them and decided
// on 5,000 careers, as a flag is.
// All logic lives in src/sim; this file only reads the arguments and prints.

import { CAREER, CONFIG, MAP_CAREER, type CareerGameConfig, type GameConfig, type MapCareerConfig } from "../src/config";
import { CAREER_DESIGN, DESIGN, MAP_CAREER_DESIGN } from "../src/config.design";
import { USAGE, parseSimArgs, type SimArgs } from "../src/sim/args";
import { checkCareerTargets, checkLoophole, formatCareerReport, summarizeCareers, type CareerSummary } from "../src/sim/careerReport";
import { changedNumbers, formatChanges } from "../src/sim/changes";
import {
  MAP_PILOT_NAMES,
  alwaysExpandsPilot,
  alwaysHiresPilot,
  campaignPilot,
  neverExpandsPilot,
  neverHiresPilot,
  poachPilot,
  type MapPilot,
} from "../src/sim/mapPilots";
import { batchWords, checkMapTargets, formatMapReport, type MapPilotRuns } from "../src/sim/mapReport";
import { applyOverrides } from "../src/sim/overrides";
import { PILOT_NAMES, endgamePilot, listLastPilot, neverListPilot, overspendPilot, shiftAwarePilot, withoutShifts } from "../src/sim/pilots";
import { checkTargets, formatReport, summarize } from "../src/sim/report";
import { runCareerBatch, type Pilot } from "../src/sim/runCareer";
import { runBatch } from "../src/sim/runGame";
import { runMapBatch, type SimMapCareer } from "../src/sim/runMap";

let args: SimArgs;
try {
  args = parseSimArgs(process.argv.slice(2));
} catch (error) {
  console.error(error instanceof Error ? error.message : String(error));
  console.error(USAGE);
  process.exit(2);
}

/** The config with this run's overrides, or the usage and exit code 2 when one of them is wrong. */
const overridden = <T>(base: T): T => {
  try {
    return applyOverrides(base, args.overrides);
  } catch (error) {
    console.error(error instanceof Error ? error.message : String(error));
    console.error(USAGE);
    process.exit(2);
  }
};

const seconds = (since: number): string => `${((Date.now() - since) / 1000).toFixed(1)}s`;

const runRace = (): void => {
  const config: GameConfig = overridden(CONFIG);
  const games = args.games ?? config.sim.games;
  const firstSeed = args.seed ?? config.sim.firstSeed;

  const started = Date.now();
  const summary = summarize(runBatch(games, firstSeed, config));
  const checks = checkTargets(summary, config.sim.targets);

  console.log(formatReport(summary, checks, config.game.maxTurns));
  console.log("");
  console.log(`Seeds ${firstSeed} to ${firstSeed + games - 1}, ${((Date.now() - started) / 1000).toFixed(1)}s.`);
  for (const [path, value] of Object.entries(args.overrides)) console.log(`Changed for this run only: ${path} = ${value}`);
  console.log("");
  // What src/config.ts changed from the design, whatever this run overrode.
  console.log(formatChanges(changedNumbers(DESIGN, CONFIG)));

  if (args.strict && checks.some((check) => !check.pass)) process.exit(1);
};

const runCareers = (): void => {
  const config: CareerGameConfig = overridden(CAREER);
  const careers = args.games ?? config.sim.careers;
  const firstSeed = args.seed ?? config.sim.firstSeed;
  const overspendName = PILOT_NAMES.overspend(config.sim.overspendYear);

  const started = Date.now();
  const times: string[] = [];
  /** One batch on the same seeds, timed. */
  const batch = (name: string, on: CareerGameConfig, pilot?: Pilot): CareerSummary => {
    const at = Date.now();
    const summary = summarizeCareers(runCareerBatch(careers, firstSeed, on, pilot));
    times.push(`  ${name.padEnd(44)}${seconds(at).padStart(10)}`);
    return summary;
  };

  const baseline = batch("Baseline bot", config);
  const loopholes = [
    checkLoophole(PILOT_NAMES.neverList, batch(PILOT_NAMES.neverList, config, neverListPilot), baseline, config.sim.loopholeMargin),
    checkLoophole(PILOT_NAMES.listLast, batch(PILOT_NAMES.listLast, config, listLastPilot), baseline, config.sim.loopholeMargin),
    checkLoophole(overspendName, batch(overspendName, config, overspendPilot(config.sim.overspendYear)), baseline, config.sim.loopholeMargin),
  ];
  const measures = {
    withoutShifts: batch("Baseline bot, platform shifts switched off", withoutShifts(config)),
    endgame: batch(PILOT_NAMES.endgame, config, endgamePilot),
    shiftAware: batch(PILOT_NAMES.shiftAware, config, shiftAwarePilot),
  };
  const checks = checkCareerTargets(baseline, config.sim.targets, config.sim.leaderYear);

  console.log(formatCareerReport(baseline, checks, loopholes, config, measures));
  console.log("");
  console.log(`Seeds ${firstSeed} to ${firstSeed + careers - 1}, seven batches, ${seconds(started)}:`);
  for (const line of times) console.log(line);
  for (const [path, value] of Object.entries(args.overrides)) console.log(`Changed for this run only: ${path} = ${value}`);
  console.log("");
  // What src/config.ts changed from the career's design, whatever this run overrode.
  console.log(formatChanges(changedNumbers(CAREER_DESIGN, CAREER)));

  if (args.strict && checks.some((check) => !check.pass)) process.exit(1);
};

const runMapCareers = (): void => {
  const config: MapCareerConfig = overridden(MAP_CAREER);
  const careers = args.games ?? config.map.sim.careers;
  const firstSeed = args.seed ?? config.map.sim.firstSeed;

  const started = Date.now();
  const times: string[] = [];
  /** One batch on the same seeds, timed. */
  const batch = (name: string, pilot?: MapPilot): SimMapCareer[] => {
    const at = Date.now();
    const played = runMapBatch(careers, firstSeed, config, pilot);
    times.push(`  ${name.padEnd(44)}${seconds(at).padStart(10)}`);
    return played;
  };

  // The two pilots that are about dev teams are played only when this run's rules allow a team (ruling 38).
  const teams = config.map.units.cap.max > 0;
  const baseline = batch("Baseline bot");
  let pilots: MapPilotRuns | undefined;
  if (args.pilots !== false) {
    const neverExpands = batch(MAP_PILOT_NAMES.neverExpands, neverExpandsPilot);
    const neverHires = teams ? batch(MAP_PILOT_NAMES.neverHires, neverHiresPilot) : undefined;
    const loopholes = [
      { name: MAP_PILOT_NAMES.alwaysExpands, careers: batch(MAP_PILOT_NAMES.alwaysExpands, alwaysExpandsPilot) },
      { name: MAP_PILOT_NAMES.campaigner, careers: batch(MAP_PILOT_NAMES.campaigner, campaignPilot) },
      { name: MAP_PILOT_NAMES.poacher, careers: batch(MAP_PILOT_NAMES.poacher, poachPilot) },
      ...(teams ? [{ name: MAP_PILOT_NAMES.alwaysHires, careers: batch(MAP_PILOT_NAMES.alwaysHires, alwaysHiresPilot) }] : []),
    ];
    pilots = neverHires === undefined ? { neverExpands, loopholes } : { neverExpands, neverHires, loopholes };
  }
  const checks = checkMapTargets(baseline, pilots?.neverExpands ?? null, config, pilots?.neverHires);

  console.log(formatMapReport(baseline, config, pilots));
  console.log("");
  console.log(`Seeds ${firstSeed} to ${firstSeed + careers - 1}, ${batchWords(times.length)}, ${seconds(started)}:`);
  for (const line of times) console.log(line);
  for (const [path, value] of Object.entries(args.overrides)) console.log(`Changed for this run only: ${path} = ${value}`);
  console.log("");
  // What src/config.ts changed from the map career's design, whatever this run overrode.
  console.log(formatChanges(changedNumbers(MAP_CAREER_DESIGN, MAP_CAREER)));

  // The seventh target is printed with the others and decided on 5,000 careers, as a flag is: it does not fail a strict run.
  if (args.strict && checks.some((check) => check.id !== "never-hires" && !check.pass)) process.exit(1);
};

if (args.mode === "career") runCareers();
else if (args.mode === "map") runMapCareers();
else runRace();
