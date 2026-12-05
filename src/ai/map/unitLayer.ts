// The unit layer of a map bot (docs/map-career-rules.md, ruling 37): what it does with its dev teams, in three
// passes. It sheds its teams while it is short of runway; it hires while its policy, the rules and its runway allow,
// in the office city where a new team would work best; and each team that has not walked this year walks toward the
// seen city where it would do the most work over the years left.
//
// Nothing here draws a number: every choice is a pure function of the state, so a bot's turn is the same in a replay.
// A bot counts its own teams wherever they stand, and a rival's only on a tile it has in view (`teamsOn` with a
// viewer). For a walk, a rival's teams count only where the company's offices reach as well: a team's own sight moves
// with its walk, and a team that read it would turn round when a crowded city came into its sight, and round again
// when the city dropped out of it. A bot walks over ground it has seen, toward cities it has seen.

import type { MapCareerConfig } from "../../config";
import { isCpuKind, rulesForTurn } from "../../engine/career";
import type { Company, CompanyId } from "../../engine/types";
import { actionBlocker } from "../../map/actions";
import { cityOf, officesOf, presenceOf } from "../../map/reach";
import type { MapAction, MapCareerState, TileIndex } from "../../map/types";
import { teamsOn, teamWorkAt, unitCap, unitOf, unitPrice, unitsOf, unitUpkeep, walkCosts } from "../../map/units";
import { mapViewFor } from "../../map/view";
import { leavesRunway, orderRunway } from "./mapLayer";

/** How a bot keeps dev teams. */
export interface UnitPolicy {
  /** The teams it keeps at most, under the rules' cap too. */
  readonly most: number;
  /** The least runway a hire may leave (ruling 24); null: none asked. */
  readonly runway: number | null;
  /** It disbands while its runway is under this; null: never. */
  readonly disbandBelow: number | null;
}

/**
 * A seat's own policy: a computer seat keeps its style's `maxTeams` and asks its style's `minRunway` of a hire; any
 * other seat plays as the baseline, with `baseline.maxTeams` and `baseline.teamRunway`. Both shed their teams under
 * `cpu.teamDisbandRunway`.
 */
export const unitPolicyOf = (state: MapCareerState, companyId: CompanyId, config: MapCareerConfig): UnitPolicy => {
  const { controller } = state.companies[companyId] as Company;
  const { cpu, baseline } = config.map;
  if (!isCpuKind(controller)) return { most: baseline.maxTeams, runway: baseline.teamRunway, disbandBelow: cpu.teamDisbandRunway };
  const { maxTeams, minRunway } = cpu.personalities[controller];
  return { most: maxTeams, runway: minRunway, disbandBelow: cpu.teamDisbandRunway };
};

/**
 * The disband the company takes next, or null: its highest-numbered team, while its runway with no order (ruling 24)
 * is under the policy's line. The upkeep of a team held from an earlier year is in last year's costs, so shedding it
 * does not lift that runway, and every such team goes; a team hired this year is in the burn, and shedding it does.
 */
export const disbandChoice = (state: MapCareerState, companyId: CompanyId, policy: UnitPolicy, config: MapCareerConfig): MapAction | null => {
  if (policy.disbandBelow === null) return null;
  const teams = unitsOf(state.map, companyId);
  const last = teams[teams.length - 1];
  if (last === undefined) return null;
  const runway = orderRunway(state, companyId, 0, 0, config);
  return runway === null || runway >= policy.disbandBelow ? null : { kind: "disbandUnit", unit: last.number };
};

/**
 * The hire the company takes next, or null. None while it holds as many teams as its policy keeps or the rules' cap
 * allows, nor when the policy asks a runway and the hire would not leave it: ruling 24's runway with the price as the
 * order's cost and the upkeep as its rent. Else, of its office cities where the rules allow a hire now, the one where
 * a new team would work best, counting the teams the company can see there; the lower city id on a tie.
 */
export const hireChoice = (state: MapCareerState, companyId: CompanyId, policy: UnitPolicy, config: MapCareerConfig): MapAction | null => {
  const { map } = state;
  if (unitsOf(map, companyId).length >= Math.min(policy.most, unitCap(map, companyId, config))) return null;
  if (policy.runway !== null) {
    const runway = orderRunway(state, companyId, unitPrice(state, config), unitUpkeep(state, config), config);
    if (!leavesRunway(runway, policy.runway)) return null;
  }
  const viewer = { companyId, fog: map.fog[companyId] as Uint8Array };
  const cityIds = officesOf(map, companyId)
    .map((office) => office.cityId)
    .sort((a, b) => a - b);
  let best: MapAction | null = null;
  let bestWork = 0;
  for (const cityId of cityIds) {
    const action: MapAction = { kind: "hireUnit", unitKind: "devTeam", cityId };
    if (actionBlocker(state, companyId, action, config) !== null) continue;
    const { tile } = cityOf(map, cityId);
    const work = teamWorkAt(map, tile, teamsOn(map, tile, viewer) + 1, config);
    if (best === null || work > bestWork) {
      best = action;
      bestWork = work;
    }
  }
  return best;
};

/**
 * The walk one of the company's teams takes this year, or null: none for a team that has spent any of its moves.
 *
 * The team weighs every city the company has seen that it can walk to over seen ground, and staying where it is. A
 * city is worth (the years left − the years on the way) × the team's work there, joining the teams counted there, +
 * the years on the way × its work on open ground. The years left count this one. The years on the way are those that
 * end with the team still walking: a city reached within this year's moves is worked this year. Staying is worth the
 * years left × its work where it stands. The best wins; a tie goes to staying, then to the shorter walk, then to the
 * lower city id. The team walks the cheapest way there, as far as its moves reach.
 *
 * The teams counted on a tile are the company's own and, where its offices reach, the rivals' it has in view there.
 * A rival's team that the company sees only through a team of its own is not counted, on the tile where the team
 * stands either: that view comes and goes with the walk, so a place's worth would rise and fall as the team neared
 * it and left it, and the team would pace between two tiles for years. What the offices show does not move with a
 * walk, and it is the view the hire reads too.
 */
export const walkChoice = (state: MapCareerState, companyId: CompanyId, unit: number, config: MapCareerConfig): MapAction | null => {
  const { map, turn } = state;
  const { moves, devTeam } = config.map.units;
  const team = unitOf(map, companyId, unit);
  if (team === null || team.movesLeft !== moves) return null;

  const viewer = { companyId, fog: map.fog[companyId] as Uint8Array };
  const own = unitsOf(map, companyId);
  const presence = presenceOf(map, companyId, config);
  const counted = (tile: TileIndex): number =>
    (presence[tile] as number) > 0 ? teamsOn(map, tile, viewer) : own.filter((other) => other.tile === tile).length;
  const yearsLeft = rulesForTurn(config, turn).game.maxTurns - turn + 1;
  const { cost, prev } = walkCosts(map, companyId, team.tile, Infinity, config);
  const open = devTeam.work * devTeam.openGround;

  const staying = yearsLeft * teamWorkAt(map, team.tile, counted(team.tile), config);
  let best: { readonly value: number; readonly cost: number; readonly tile: TileIndex } = { value: staying, cost: 0, tile: team.tile };
  const cities = [...mapViewFor(state, companyId).cities].sort((a, b) => a.id - b.id);
  for (const city of cities) {
    // 0: the city it stands in, which is staying. -1: no way there over ground the company has seen.
    const walk = cost[city.tile] as number;
    if (walk <= 0) continue;
    const onTheWay = Math.min(yearsLeft, Math.max(0, Math.ceil(walk / moves) - 1));
    const work = teamWorkAt(map, city.tile, counted(city.tile) + 1, config);
    const value = (yearsLeft - onTheWay) * work + onTheWay * open;
    // A tie goes to the shorter walk, and to the city found first, the lower id, when the walks are as long. Staying
    // costs no move, so no walk wins a tie with it.
    if (value > best.value || (value === best.value && walk < best.cost)) best = { value, cost: walk, tile: city.tile };
  }
  if (best.tile === team.tile) return null;

  // Back along the cheapest way from the city to the farthest tile this year's moves reach.
  let step = best.tile;
  while ((cost[step] as number) > team.movesLeft) step = prev[step] as number;
  return step === team.tile ? null : { kind: "moveUnit", unit, tile: step };
};
