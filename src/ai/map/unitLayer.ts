// The unit layer of a map bot (docs/map-career-rules.md, rulings 37 and 44): what it does with its dev teams, in three
// passes. It sheds its teams while it is short of runway; it hires while its policy, the rules and its runway allow,
// in the office city where a new team would be worth most; and each team that has not walked this year walks toward the
// seen city where it would be worth most over the years left.
//
// A place's worth to a team is its Product work there and, with the ground in play (`cpu.teamGround` and a team's
// presence both above 0), what the ground there is worth: the users the team would win by standing there, over the
// year's new users on the whole map. They are the users of the tiles round the place that the company has seen, in
// the share the team adds to what the company's offices and its other teams already hold. A company that has not
// launched has no pull, and its teams win nothing. The bot reads the market once a step, in `groundMarket`.
//
// Nothing here draws a number: every choice is a pure function of the state, so a bot's turn is the same in a replay.
// A bot counts its own teams wherever they stand, and a rival's only on a tile it has in view (`teamsOn` with a
// viewer). For a walk, a rival's teams count only where the company's offices reach as well, and the market is read
// the same way (`steady`, below): a team's own sight moves with its walk, and a team that read it would turn round when
// a crowded city came into its sight, and round again when the city dropped out of it. A bot walks over ground it has
// seen, toward cities it has seen.

import type { MapCareerConfig } from "../../config";
import { isCpuKind, rulesForTurn } from "../../engine/career";
import type { Company, CompanyId } from "../../engine/types";
import { actionBlocker } from "../../map/actions";
import { campaignBoostOf, teamPresenceOf } from "../../map/ground";
import { tileDistance, tilesWithin } from "../../map/hex";
import { yearNewUsers } from "../../map/money";
import { estimateMarket } from "../../map/project";
import type { MarketEstimate } from "../../map/project";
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

// ── The ground ──

/**
 * What the unit step reads of the market, made once a step: `estimateMarket` on the state with the rivals' teams cut to
 * the tiles where the company's offices reach (`steady`), or null when the ground is not scored (`cpu.teamGround` or
 * `reach.teamPresence` at 0, or `units.cap.max` at 0, where no team can stand): then nothing is estimated.
 *
 * A rival's team that the company sees only through a team of its own comes and goes with that team's walk, and a
 * place's worth that read it would fall as the team neared and rise as it left: the team would pace. What the offices
 * show does not move with a walk. A hire and a walk change neither the year's new users nor the rivals' churn nor their
 * weight as the estimate reads them, so one estimate serves every choice of a step.
 */
export const groundMarket = (state: MapCareerState, companyId: CompanyId, config: MapCareerConfig): MarketEstimate | null => {
  const { cpu, reach, units } = config.map;
  if (cpu.teamGround <= 0 || reach.teamPresence <= 0 || units.cap.max <= 0) return null;
  const { map } = state;
  const office = presenceOf(map, companyId, config);
  const steady = { ...state, map: { ...map, units: map.units.filter((unit) => unit.companyId === companyId || (office[unit.tile] as number) > 0) } };
  return estimateMarket(steady, companyId, config);
};

/** The users a team standing on a tile would win, over what the company wins without it (`groundGain`), tile by tile. */
type GainReader = (tile: TileIndex, without: number | null) => number;

/**
 * `groundGain` for one company on one state, with what does not change from one tile to the next worked out once: the
 * company's offices' presence and campaigns' boost, and its other teams' presence for each team left out. A choice
 * reads many places, and each of them would otherwise work these out again.
 */
const gainReader = (state: MapCareerState, companyId: CompanyId, market: MarketEstimate, config: MapCareerConfig): GainReader => {
  const { map } = state;
  const pull = (state.companies[companyId] as Company).lastPull ?? 0;
  if (pull <= 0) return () => 0;
  const { width, height } = map.grid;
  const { teamPresence, teamRadius, presenceFalloff } = config.map.reach;
  const fog = map.fog[companyId] as Uint8Array;
  const office = presenceOf(map, companyId, config);
  const boost = campaignBoostOf(map, companyId, config);
  // The team's presence by distance, built by multiplication as the rules build it.
  const byDistance: number[] = [teamPresence];
  for (let d = 1; d <= teamRadius; d++) byDistance.push((byDistance[d - 1] as number) * presenceFalloff);
  const teams = new Map<number | null, Float64Array>();
  const teamsWithout = (without: number | null): Float64Array => {
    let found = teams.get(without);
    if (found === undefined) {
      const left = without === null ? map : { ...map, units: map.units.filter((unit) => unit.companyId !== companyId || unit.number !== without) };
      found = teamPresenceOf(left, companyId, config);
      teams.set(without, found);
    }
    return found;
  };

  const share = (weight: number, rivals: number): number => (weight > 0 ? weight / (weight + rivals) : 0);
  return (tile, without) => {
    const others = teamsWithout(without);
    let gain = 0;
    for (const t of tilesWithin(tile, teamRadius, width, height).sort((a, b) => a - b)) {
      if ((fog[t] as number) <= 0) continue;
      const here = byDistance[tileDistance(tile, t, width)] as number;
      const rivals = market.rivalWeight[t] as number;
      const reached = (office[t] as number) + Math.max(others[t] as number, here);
      const held = (office[t] as number) + (others[t] as number);
      const pool = (market.base[t] as number) + (market.rivalChurn[t] as number);
      gain += pool * (share(pull * reached * (boost[t] as number), rivals) - share(pull * held * (boost[t] as number), rivals));
    }
    return gain;
  };
};

/**
 * The users a team standing on `tile` would win this year, over what the company wins without it. On each tile the
 * company has seen within `reach.teamRadius` of it: (the year's new users and those waiting there, and the rivals'
 * expected churn there) × (the company's share with the team − its share without), a share being pull × presence ×
 * boost over that and the rivals' estimated weight. The team's presence there is the highest of the company's: where
 * one of its teams stands or reaches already, a second adds nothing. `without` is the number of the company's team that
 * is left out of both sides, the one that walks, or null for a new team. A company that has not launched has no pull,
 * and wins nothing.
 */
export const groundGain = (
  state: MapCareerState,
  companyId: CompanyId,
  tile: TileIndex,
  market: MarketEstimate,
  without: number | null,
  config: MapCareerConfig,
): number => gainReader(state, companyId, market, config)(tile, without);

/**
 * A place's worth to a team: its work on the tile among `crowd` teams, and with an estimate to read, `cpu.teamGround`
 * × the users the team would win there ÷ the year's new users on the whole map. `without` is as in `groundGain`.
 * With no estimate, or a year with no new users, it is the work alone.
 */
const worthOf = (
  state: MapCareerState,
  companyId: CompanyId,
  market: MarketEstimate | null,
  config: MapCareerConfig,
): ((tile: TileIndex, crowd: number, without: number | null) => number) => {
  const newUsers = market === null ? 0 : yearNewUsers(state, config);
  const gain = market === null || newUsers <= 0 ? null : gainReader(state, companyId, market, config);
  return (tile, crowd, without) => {
    const work = teamWorkAt(state.map, tile, crowd, config);
    return gain === null ? work : work + (config.map.cpu.teamGround * gain(tile, without)) / newUsers;
  };
};

/**
 * The hire the company takes next, or null. None while it holds as many teams as its policy keeps or the rules' cap
 * allows, nor when the policy asks a runway and the hire would not leave it: ruling 24's runway with the price as the
 * order's cost and the upkeep as its rent. Else, of its office cities where the rules allow a hire now, the one where
 * a new team would be worth most (its work there, counting the teams the company can see on the tile, and what the
 * ground there is worth); the lower city id on a tie. `ground` is the estimate to read, made once by the caller (null:
 * work alone); left out, the choice makes its own.
 */
export const hireChoice = (
  state: MapCareerState,
  companyId: CompanyId,
  policy: UnitPolicy,
  config: MapCareerConfig,
  ground?: MarketEstimate | null,
): MapAction | null => {
  const { map } = state;
  if (unitsOf(map, companyId).length >= Math.min(policy.most, unitCap(map, companyId, config))) return null;
  if (policy.runway !== null) {
    const runway = orderRunway(state, companyId, unitPrice(state, config), unitUpkeep(state, config), config);
    if (!leavesRunway(runway, policy.runway)) return null;
  }
  const worth = worthOf(state, companyId, ground === undefined ? groundMarket(state, companyId, config) : ground, config);
  const viewer = { companyId, fog: map.fog[companyId] as Uint8Array };
  const cityIds = officesOf(map, companyId)
    .map((office) => office.cityId)
    .sort((a, b) => a - b);
  let best: MapAction | null = null;
  let bestWorth = 0;
  for (const cityId of cityIds) {
    const action: MapAction = { kind: "hireUnit", unitKind: "devTeam", cityId };
    if (actionBlocker(state, companyId, action, config) !== null) continue;
    const { tile } = cityOf(map, cityId);
    const value = worth(tile, teamsOn(map, tile, viewer) + 1, null);
    if (best === null || value > bestWorth) {
      best = action;
      bestWorth = value;
    }
  }
  return best;
};

/**
 * The walk one of the company's teams takes this year, or null: none for a team that has spent any of its moves.
 *
 * The team weighs every city the company has seen that it can walk to over seen ground, and staying where it is. A
 * city is worth (the years left − the years on the way) × the team's worth there, joining the teams counted there, +
 * the years on the way × its work on open ground, which counts no ground on the way. The years left count this one.
 * The years on the way are those that end with the team still walking: a city reached within this year's moves is
 * worked this year. Staying is worth the years left × its worth where it stands. A team's worth is its work and what
 * the ground there is worth (`groundGain`, with the walking team left out of both sides). The best wins; a tie goes to
 * staying, then to the shorter walk, then to the lower city id. The team walks the cheapest way there, as far as its
 * moves reach. `ground` is the estimate to read, made once by the caller (null: work alone); left out, the choice
 * makes its own.
 *
 * The teams counted on a tile are the company's own and, where its offices reach, the rivals' it has in view there.
 * A rival's team that the company sees only through a team of its own is not counted, on the tile where the team
 * stands either: that view comes and goes with the walk, so a place's worth would rise and fall as the team neared
 * it and left it, and the team would pace between two tiles for years. What the offices show does not move with a
 * walk, and it is the view the hire reads too.
 */
export const walkChoice = (
  state: MapCareerState,
  companyId: CompanyId,
  unit: number,
  config: MapCareerConfig,
  ground?: MarketEstimate | null,
): MapAction | null => {
  const { map, turn } = state;
  const { moves, devTeam } = config.map.units;
  const team = unitOf(map, companyId, unit);
  if (team === null || team.movesLeft !== moves) return null;

  const worth = worthOf(state, companyId, ground === undefined ? groundMarket(state, companyId, config) : ground, config);
  const viewer = { companyId, fog: map.fog[companyId] as Uint8Array };
  const own = unitsOf(map, companyId);
  const presence = presenceOf(map, companyId, config);
  const counted = (tile: TileIndex): number =>
    (presence[tile] as number) > 0 ? teamsOn(map, tile, viewer) : own.filter((other) => other.tile === tile).length;
  const yearsLeft = rulesForTurn(config, turn).game.maxTurns - turn + 1;
  const { cost, prev } = walkCosts(map, companyId, team.tile, Infinity, config);
  const open = devTeam.work * devTeam.openGround;

  const staying = yearsLeft * worth(team.tile, counted(team.tile), unit);
  let best: { readonly value: number; readonly cost: number; readonly tile: TileIndex } = { value: staying, cost: 0, tile: team.tile };
  const cities = [...mapViewFor(state, companyId).cities].sort((a, b) => a.id - b.id);
  for (const city of cities) {
    // 0: the city it stands in, which is staying. -1: no way there over ground the company has seen.
    const walk = cost[city.tile] as number;
    if (walk <= 0) continue;
    const onTheWay = Math.min(yearsLeft, Math.max(0, Math.ceil(walk / moves) - 1));
    const value = (yearsLeft - onTheWay) * worth(city.tile, counted(city.tile) + 1, unit) + onTheWay * open;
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
