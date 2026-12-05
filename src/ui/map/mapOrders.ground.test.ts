import { describe, expect, it } from "vitest";
import type { MapCareerConfig } from "../../config";
import { unitPrice, unitUpkeep } from "../../map";
import type { MapCareerState } from "../../map";
import { boardTile, GROUND, MAP_TEST, TEAMS, teamBoard, withMap } from "../../map/testKit";
import { draftFor } from "../../state/mapDraft";
import { moneyExact } from "../format";
import { ordersView } from "./mapOrders";
import type { OrderOption } from "./mapOrders";

// The team board (src/map/testKit.ts): city 0 is the player's headquarters, a consumer metro, on column 6 of row 12;
// city 1, a tech valley the player has not seen, on column 13.

const HQ = boardTile(6);
const MORE = " It also wins you users round where it stands.";

/** The hire on the selected tile that the panel offers for city 0, on this config. */
const hireOf = (state: MapCareerState, config: MapCareerConfig): OrderOption => {
  const found = ordersView(state, draftFor(state, config), HQ, config).teams.here.find((option) => option.key === "hire:0");
  if (found === undefined) throw new Error("no hire offered on the headquarters");
  return found;
};

describe("the hire of a dev team, and the ground it wins", () => {
  it("the hire's detail says a team wins users, with the ground on", () => {
    const on = teamBoard(GROUND);
    const off = teamBoard(TEAMS);
    const price = moneyExact(unitPrice(off, TEAMS));
    const upkeep = moneyExact(unitUpkeep(off, TEAMS));
    // On TEAMS the detail is the last build's, to the character.
    expect(hireOf(off, TEAMS).detail).toBe(`${price} now, then ${upkeep} a year. A team here works at × 1.`);
    // On GROUND it is that, and one sentence more.
    expect(hireOf(on, GROUND).detail).toBe(`${price} now, then ${upkeep} a year. A team here works at × 1.${MORE}`);
    expect(hireOf(on, GROUND).detail.endsWith(" It also wins you users round where it stands.")).toBe(true);
  });

  it("the sentence follows the config: teams on and a presence above 0", () => {
    const detail = (config: MapCareerConfig): string => hireOf(teamBoard(config), config).detail;
    const base = detail(TEAMS);
    // Any presence above 0 says it; at 0 it does not.
    expect(detail(withMap({ reach: { teamPresence: 0.1, teamRadius: 0 } }, TEAMS))).toBe(`${base}${MORE}`);
    expect(detail(withMap({ reach: { teamPresence: 1, teamRadius: 2 } }, TEAMS))).toBe(`${base}${MORE}`);
    expect(detail(withMap({ reach: { teamPresence: 0, teamRadius: 2 } }, TEAMS))).toBe(base);
    // A tech valley, as the player may be told of where it has seen: the place's talent, then the sentence.
    expect(base).toMatch(/ A team here works at × 1\.$/);
  });

  it("its question is as it was", () => {
    const on = teamBoard(GROUND);
    const off = teamBoard(TEAMS);
    const name = off.map.cities[0]?.name ?? "";
    const price = moneyExact(unitPrice(off, TEAMS));
    const upkeep = moneyExact(unitUpkeep(off, TEAMS));
    const asked = `Hire a dev team in ${name} for ${price}? It costs ${upkeep} a year to keep. It cannot be undone.`;
    expect(hireOf(off, TEAMS).confirm).toBe(asked);
    expect(hireOf(on, GROUND).confirm).toBe(asked);
    // The rest of the option: its key, its action, its label and its block.
    const after = { ...hireOf(on, GROUND), detail: "" };
    const before = { ...hireOf(off, TEAMS), detail: "" };
    expect(after).toEqual(before);
    expect(after.label).toBe("Hire a dev team here");
  });

  it("the other team orders and the other panels read as they did", () => {
    const on = ordersView(teamBoard(GROUND), draftFor(teamBoard(GROUND), GROUND), HQ, GROUND);
    const off = ordersView(teamBoard(TEAMS), draftFor(teamBoard(TEAMS), TEAMS), HQ, TEAMS);
    expect(on.here).toEqual(off.here);
    expect(on.funding).toEqual(off.funding);
    expect(on.poach).toEqual(off.poach);
    expect(on.teams.summary).toBe(off.teams.summary);
    expect(on.teams.rows).toEqual(off.teams.rows);
    expect(on.teams.here.filter((option) => option.key !== "hire:0")).toEqual(off.teams.here.filter((option) => option.key !== "hire:0"));
  });

  it("with dev teams off nothing is offered, and nothing is said of a team's ground", () => {
    const config = withMap({ reach: { teamPresence: 0.5 } }, MAP_TEST);
    const view = ordersView(teamBoard(config), draftFor(teamBoard(config), config), HQ, config);
    expect(view.teams).toEqual({ summary: null, rows: [], here: [] });
  });
});
