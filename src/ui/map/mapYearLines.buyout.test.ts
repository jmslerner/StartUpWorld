import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { MapYearLines } from "./MapYearLines";
import type { MapYearView } from "./mapYear";

// The year's report on the map: a buyout's lines stand in the same list as the offices' and the teams'.

const viewWith = (rest: Partial<MapYearView>): MapYearView => ({
  offices: [],
  byCity: [],
  unserved: 0,
  privateHires: 0,
  rent: 0,
  compute: 0,
  orders: 0,
  teams: { lines: [], hired: 0, upkeep: 0, work: null },
  ...rest,
});

/** The report's list items, in order. */
const itemsOf = (view: MapYearView): string[] =>
  [...renderToStaticMarkup(createElement(MapYearLines, { view })).matchAll(/<li[^>]*>([^<]*)<\/li>/g)].map((match) => match[1]);

describe("the year's report, a buyout", () => {
  it("tells the buyout's lines in the list of the offices' and the teams', after them", () => {
    const view = viewWith({
      offices: ["You opened an office in Larkfield."],
      teams: { lines: ["You hired Dev team 1 in Larkfield."], hired: 0, upkeep: 0, work: null },
      buyouts: ["You bought Oakline for $1.2M.", "Its 900 users are yours, tile by tile."],
    });
    expect(itemsOf(view)).toEqual([
      "You opened an office in Larkfield.",
      "You hired Dev team 1 in Larkfield.",
      "You bought Oakline for $1.2M.",
      "Its 900 users are yours, tile by tile.",
    ]);
  });

  it("tells a rival's takeover though the player did nothing else on the map", () => {
    expect(itemsOf(viewWith({ buyouts: ["Zipp bought Oakline."] }))).toEqual(["Zipp bought Oakline."]);
  });

  it("has no list in a year with nothing to tell", () => {
    expect(itemsOf(viewWith({}))).toEqual([]);
  });
});
