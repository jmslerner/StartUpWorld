// The map career's balance report, first cut: the career's own report for the baseline bot's batch, read against the
// map career's targets, then what only the map has: how often the generator fell back to the fairest map, how many
// branches each style has at each checkpoint year, the users nobody served and the people hired from a private pool.
// Phase 1 has no pilots, so no loophole checks and no measures; the never-expands target waits for Phase 2.

import type { MapCareerConfig } from "../config";
import { checkCareerTargets, formatCareerReport, summarizeCareers } from "./careerReport";
import { SEATS, median, type Seat } from "./report";
import type { SimMapCareer } from "./runMap";

const STYLE_LABEL: Record<Seat, string> = { baseline: "Baseline bot", blitzscaler: "Blitzscaler", bootstrapper: "Bootstrapper", incumbent: "Incumbent" };

const percent = (value: number): string => `${(value * 100).toFixed(1)}%`;
const whole = (value: number): string => Math.round(value).toLocaleString("en-US");

export const formatMapReport = (careers: readonly SimMapCareer[], config: MapCareerConfig): string => {
  const sim = config.map.sim;
  // The career's report reads its targets and checkpoints from `config.sim`: the map career's own are read there.
  const asCareer = { ...config, sim };
  const summary = summarizeCareers(careers);
  const checks = checkCareerTargets(summary, sim.targets, sim.leaderYear);
  const lines: string[] = [formatCareerReport(summary, checks, [], asCareer, {})];
  lines.push("  Never-expands pilot: not measured until Phase 2", "");

  const row = (label: string, ...cells: string[]): string => `  ${label.padEnd(42)}${cells.map((cell) => cell.padStart(14)).join("")}`;
  const total = Math.max(1, careers.length);

  lines.push("The map", row("Needed the fairness fallback", percent(careers.filter((career) => career.map.fallback).length / total)));
  lines.push(row("Median spread of the map kept", median(careers.map((career) => career.map.spread)).toFixed(3)));
  lines.push(row("Median users nobody served, per career", whole(median(careers.map((career) => career.map.unserved)))));
  lines.push(row("Median private hires, per career", whole(median(careers.map((career) => career.map.privateHires)))), "");

  lines.push(
    "Branches as the year closes (medians of companies in the game)",
    `  The Incumbent starts with ${config.map.homes.incumbentBranches} branches, which these figures include.`,
    row("", "median", "with a branch"),
  );
  for (const year of sim.checkpointYears) {
    for (const seat of SEATS) {
      const counts = careers.flatMap((career) =>
        (career.checkpoints[year] ?? []).flatMap((each, id) => (each.controller === seat && each.inGame ? [career.map.branches[year]?.[id] ?? 0] : [])),
      );
      if (counts.length === 0) continue;
      lines.push(row(`${year} ${STYLE_LABEL[seat]}`, median(counts).toFixed(1), percent(counts.filter((count) => count > 0).length / counts.length)));
    }
  }
  return lines.join("\n");
};
