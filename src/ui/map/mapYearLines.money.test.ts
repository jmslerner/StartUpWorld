import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { MAP_CAREER } from "../../config";
import { unitPrice, unitUpkeep } from "../../map";
import { opening } from "../../map/testKit";
import { money } from "../format";
import { MapYearLines } from "./MapYearLines";
import type { MapYearView } from "./mapYear";

// The year's report: a dev team's price and upkeep are written to the tenth of a thousand, as the Orders panel writes
// them; the report's other money lines are not.

/** The report's words with the markup taken out: a line's label runs into its figure. */
const reportOf = (view: MapYearView): string => renderToStaticMarkup(createElement(MapYearLines, { view })).replace(/<[^>]*>/g, "");

const viewWith = (teams: Pick<MapYearView["teams"], "hired" | "upkeep">, rest: Partial<MapYearView> = {}): MapYearView => ({
  offices: [],
  byCity: [],
  unserved: 0,
  privateHires: 0,
  rent: 0,
  compute: 0,
  orders: 0,
  teams: { lines: [], work: null, ...teams },
  ...rest,
});

describe("the year's report, a dev team's money", () => {
  const state = opening();
  const price = unitPrice(state, MAP_CAREER);
  const upkeep = unitUpkeep(state, MAP_CAREER);

  /** The figure after a label, as dollars. */
  const figureAfter = (report: string, label: string): number => {
    const [, sign, digits, unit] = new RegExp(`${label}(-?)\\$([\\d.]+)([KM]?)`).exec(report) ?? [];
    if (digits === undefined) throw new Error(`no ${label} line in: ${report}`);
    return (sign === "-" ? -1 : 1) * Math.round(Number(digits) * (unit === "K" ? 1e3 : unit === "M" ? 1e6 : 1));
  };

  it("the price and the upkeep are within a twentieth of a thousand, on the game's own numbers", () => {
    const report = reportOf(viewWith({ hired: 2 * price, upkeep: 3 * upkeep }));
    expect(Math.abs(figureAfter(report, "Dev teams hired") + 2 * price), report).toBeLessThanOrEqual(50);
    expect(Math.abs(figureAfter(report, "Dev team upkeep") + 3 * upkeep), report).toBeLessThanOrEqual(50);
  });

  it("an upkeep of $12,500 reads -$12.5K, and the price of a team $37,500 reads -$37.5K", () => {
    const report = reportOf(viewWith({ hired: 37_500, upkeep: 12_500 }));
    expect(report).toContain("Dev teams hired-$37.5K");
    expect(report).toContain("Dev team upkeep-$12.5K");
  });

  it("whole thousands read as they did, and no line shows for nothing", () => {
    expect(reportOf(viewWith({ hired: 25_000, upkeep: 50_000 }))).toContain("Dev teams hired-$25KDev team upkeep-$50K");
    const none = reportOf(viewWith({ hired: 0, upkeep: 0 }));
    expect(none).not.toContain("Dev teams hired");
    expect(none).not.toContain("Dev team upkeep");
  });

  it("the other lines of the report are untouched: rent, compute and offices still read to the thousand", () => {
    const report = reportOf(viewWith({ hired: 0, upkeep: 0 }, { rent: 12_500, compute: 12_500, orders: 12_500 }));
    expect(report).toContain(`Rent${money(-12_500)}`);
    expect(report).toContain(`Compute${money(-12_500)}`);
    expect(report).toContain(`Offices and campaigns${money(-12_500)}`);
    expect(money(-12_500)).toBe("-$13K");
  });
});
