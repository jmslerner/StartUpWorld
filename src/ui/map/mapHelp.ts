/**
 * How to play the map career: seven sections on the map, an eighth on dev teams while they are in the game, and a ninth
 * on buying a rival while buyouts are, then the career's own, less the sections on the 3D office, the market and sound,
 * which this help leaves out, and with its year told as the map career plays it. Every number comes from the config's
 * `map` block, so the text stays true after tuning. The first screen shows it, so it takes nothing from src/map but
 * types (cityWords.ts does the same).
 */
import type { MapCareerConfig } from "../../config";
import type { CityType } from "../../map";
import { careerHelp } from "../careerHelp";
import type { HelpSection } from "../careerHelp";
import { percent } from "../format";
import { bonusWords, cityTypeName } from "./cityWords";

/** The career's sections this help leaves out: the map career has no 3D office and no market, and its Sound menu says what it does. */
const NOT_ON_THE_MAP = new Set(["The 3D office", "The market", "Sound"]);

/** The career's year, as the map career plays it: orders first, then the plan, then the rivals one after the other. */
const MAP_YEAR: HelpSection = {
  title: "One year at a time",
  text: "Each year you give your orders, which happen at once, and set your plan: split your people between three jobs, set a marketing budget and a price. Then press End: your rivals take their orders one after the other, the year plays out, and you read the annual report. A year may open with a news card; you see it before you plan.",
};

const CITY_TYPES: readonly CityType[] = ["consumerMetro", "techValley", "financeHub", "universityTown", "powerTown", "offshoreHub"];

/** "1 hex", "3 hexes". */
const hexes = (count: number): string => `${count} ${count === 1 ? "hex" : "hexes"}`;

/** A span of years in words: "three months", "half a year", "a year", "2 years". */
const years = (value: number): string =>
  value === 0.25 ? "three months" : value === 0.5 ? "half a year" : value === 1 ? "a year" : `${value} years`;

/** "a tech valley or a finance hub". */
const anyOf = (types: readonly CityType[]): string => {
  const names = types.map((type) => `a ${cityTypeName(type).toLowerCase()}`);
  return names.length <= 1 ? (names[0] ?? "") : `${names.slice(0, -1).join(", ")} or ${names[names.length - 1]}`;
};

/** "1 order", "3 orders". */
const orders = (count: number): string => `${count} ${count === 1 ? "order" : "orders"}`;

/** "1 team", "3 teams". */
const teams = (count: number): string => `${count} ${count === 1 ? "team" : "teams"}`;

/** A number as the config writes it: its float noise cut, so 1.5 × 0.6 reads 0.9 and not 0.8999999999999999. */
const plain = (value: number): number => Math.round(value * 10_000) / 10_000;

/** "a, b and c". */
const allOf = (parts: readonly string[]): string =>
  parts.length <= 1 ? (parts[0] ?? "") : `${parts.slice(0, -1).join(", ")} and ${parts[parts.length - 1]}`;

/** How many teams share a tile, from two, in words. */
const SHARING = ["two", "three", "four", "five", "six"] as const;

/**
 * What sharing a tile does to each team there, from `devTeam.crowding`'s second entry on, its last standing for any
 * more: "with two there each works at × 0.75, with three at × 0.6 and with four or more at × 0.5". Empty when the
 * list has one entry, which is no crowding at all.
 */
const crowdWords = (crowding: readonly number[]): string =>
  allOf(
    crowding.slice(1).map((factor, index, rest) => {
      const count = `${SHARING[index] ?? index + 2}${index === rest.length - 1 ? " or more" : ""}`;
      return index === 0 ? `with ${count} there each works at × ${factor}` : `with ${count} at × ${factor}`;
    }),
  );

/**
 * What a team's presence is (decision 11): said while teams are in the game and a team has presence above 0, and not
 * a word of it otherwise. With a radius of 0 it names no tiles round the team's own.
 */
const presenceWords = (config: MapCareerConfig): string => {
  const { teamPresence, teamRadius } = config.map.reach;
  if (teamPresence <= 0) return "";
  return (
    `A team also wins you users: it gives you presence where it stands, ${teamPresence} on its own tile where an office gives 1` +
    `${teamRadius > 0 ? `, and less on the tiles within ${hexes(teamRadius)} of it` : ""}. ` +
    "It needs no office of yours for that, and where you have one the two add up. The users it wins stay yours when it walks on. "
  );
};

/** The dev teams' section (B20). */
const devTeamsHelp = (config: MapCareerConfig): HelpSection => {
  const { cap, moves, hillsCost, sight, devTeam } = config.map.units;
  const talents = CITY_TYPES.map((type) => `${cityTypeName(type).toLowerCase()} × ${devTeam.talent[type]}`).join(", ");
  const crowd = crowdWords(devTeam.crowding);
  return {
    title: "Dev teams",
    text:
      "A dev team is a crew of developers that builds your product faster: as each year ends, it adds Product work where it stands. " +
      `You hire one with an order, in a city where you have an office. It costs ${years(devTeam.priceSalaryYears)} of a salary at once, ` +
      `then ${years(devTeam.upkeepSalaryYears)} of a salary every year you keep it. ` +
      `You may hold ${teams(cap.base)}, and ${cap.perBranch} more for each branch, ${cap.max} at most. ` +
      `A team walks up to ${hexes(moves)} a year over ground you have seen; hills count as ${hexes(hillsCost)}, and it never crosses water. ` +
      "Walking is free and takes no order. Disbanding a team is free too, and ends its upkeep. " +
      `Alone on a × 1 tile a team adds ${plain(devTeam.work * (devTeam.crowding[0] ?? 1))} Product work a year. ` +
      `Where a team stands multiplies its work: ${talents}, and open ground × ${devTeam.openGround}; it needs no office of yours there. ` +
      (crowd === "" ? "" : `Teams on the same tile, yours or anyone's, crowd each other: ${crowd}. `) +
      presenceWords(config) +
      `A team keeps the ground within ${hexes(sight)} of it in view, so walking also explores. ` +
      "You see a rival's teams only where you can see the ground now." +
      // A bought rival's teams are told here and not in "Buying a rival": that section reads the same with teams on and off.
      (config.map.buyout.perYear > 0 ? " When you buy a rival, its dev teams join you while you have room for them." : ""),
  };
};

/**
 * Buying a rival (B11), said while buyouts are in the game and not a word of it otherwise. It names no team: the teams'
 * part is in the Dev teams section, so that this one reads the same with dev teams on and off.
 */
const buyingHelp = (config: MapCareerConfig): HelpSection => {
  const { perYear, weakRatio, premium, floorSalaryYears, base, min, max } = config.map.buyout;
  const floor = floorSalaryYears > 0 ? `, and never less than ${years(floorSalaryYears)} of its payroll` : "";
  return {
    title: "Buying a rival",
    text:
      "You can buy a weakened rival with an order. A rival is weakened when it is short of cash, has been rescued, " +
      `or, once your company is worth something, is worth ${percent(weakRatio)} of it or less. ` +
      `The price is ${plain(premium)} times what it was worth as last year closed${floor}; it comes from your cash, and is not one of the year's costs. ` +
      `Its board answers at once: the chance starts at ${percent(base)}, the order lists what moves it, and it is never under ${percent(min)} or over ${percent(max)}. ` +
      "A refusal costs you only the order. If the board says yes, the rival gives no more orders, and as the year closes its users become yours tile by tile, " +
      "its offices become your branches in cities where you have none, its people join you while your largest office has room, and its cash is yours. " +
      `You may make ${perYear === 1 ? "one bid" : `${perYear} bids`} a year, and none in the last year. ` +
      "A rival may buy another the same way, and you are told of every bid. Nobody can buy your company.",
  };
};

export const mapHelp = (config: MapCareerConfig): readonly HelpSection[] => {
  const { grid, cities, cityTypes, homeChoice, reach, offices, orders: budget, fog, campaign, compute, units } = config.map;
  /** Dev teams are in the game: with `units.cap.max` at 0 the text says nothing of them. */
  const withTeams = units.cap.max > 0;
  const kinds = CITY_TYPES.map((type) => `${cityTypeName(type)}: ${bonusWords(type, config).replace(/^./, (first) => first.toLowerCase())}`).join("; ");
  const computeEras = Object.values(compute.shareByEra);
  const dearer = CITY_TYPES.filter((type) => cityTypes[type].rentFactor > 1);
  const cheaper = CITY_TYPES.filter((type) => cityTypes[type].rentFactor < 1);
  const rentByCity = [dearer.length > 0 ? `more in ${anyOf(dearer)}` : "", cheaper.length > 0 ? `less in ${anyOf(cheaper)}` : ""].filter((part) => part !== "").join(" and ");
  const cheapCompute = CITY_TYPES.filter((type) => cityTypes[type].bonus === "compute" && cityTypes[type].factor < 1);
  const computeShares = computeEras.length === 0 ? "" : ` (from ${percent(Math.min(...computeEras))} to ${percent(Math.max(...computeEras))} of the standard price, by era)`;

  const map: HelpSection[] = [
    {
      title: "The map",
      text: `The career is played on a map of ${grid.width} by ${grid.height} hexes of land, water and hills, with ${cities.count} cities. The users live round the cities, most round the largest markets, and a company wins them only on the tiles it reaches. You see the ground round your offices. Ground you have never explored is dark; ground you have seen but no longer reach keeps its cities, but not whose users are there. Hover a tile to name it, and click one to select it.`,
    },
    {
      title: "Your home city",
      text: `Before your first year you choose your home: the city you would start in, or one of the free cities within ${hexes(homeChoice.radius)} of it, ${homeChoice.most} at most. You see ${hexes(homeChoice.viewRadius)} round each, and what you saw stays seen. Your headquarters stays there for the whole career. Each kind of city gives a company with an office in it something: ${kinds}.`,
    },
    {
      title: "Offices and reach",
      text: `Your headquarters reaches the tiles within ${hexes(reach.hqRadius)} of it, and each branch those within ${hexes(reach.branchRadius)}. Your presence is strongest at an office and falls to ${percent(reach.presenceFalloff)} with each hex out; each tile's new users are shared between the companies that reach it by pull and presence. A branch opens in a city you have seen within ${hexes(offices.expansionRange)} of one of your offices. It costs ${years(offices.openSalaryYears)} of a salary, ${percent(offices.openGrowth)} more for each branch you already have, and ${offices.staff === 1 ? "one of your people staffs it" : `${offices.staff} of your people staff it`} and does no other work. Closing a branch refunds nothing; its staff go back to work the next year.`,
    },
    {
      title: "Orders",
      text: `Each year you have ${orders(budget.base)}, and ${budget.perBranch} more for each branch, ${budget.max} at most. ${
        withTeams
          ? "Opening an office, a campaign, a scout, a poach and hiring a dev team each take one; closing an office, raising money, going public, and moving or disbanding a dev team take none."
          : "Opening an office, a campaign, a scout and a poach each take one; closing an office, raising money and going public take none."
      } An order happens at once, and asks you first when it costs money, gives up part of the company or cannot be undone. Then you set your plan and press End: your rivals take their orders, one after the other, and the year plays out.`,
    },
    {
      title: "Scouting",
      text: `A scout shows you the ground within ${hexes(fog.scoutRadius)} of a tile you pick, up to ${hexes(fog.scoutRange)} from one of your offices. It costs no cash. You can open a branch only in a city you have seen, so scouting is how you find the next one.`,
    },
    {
      title: "Campaigns and poaching",
      text: `A campaign in a city where you have an office costs ${years(campaign.salaryYears)} of a salary, and for that year multiplies your pull by ${campaign.pull} on the tiles that office reaches. One campaign a city a year. A poach tries to hire one of a rival's people away; you can poach only from a rival that has an office in a city where you have one, once a year. Your rivals can do the same to you.`,
    },
    ...(withTeams ? [devTeamsHelp(config)] : []),
    {
      title: "Rent and compute",
      text: `Each branch pays rent every year: ${years(offices.rentSalaryYears)} of a salary${rentByCity === "" ? "" : `, ${rentByCity}`}. Your headquarters pays none. From ${compute.firstYear}, your users cost compute every year${computeShares}${cheapCompute.length === 0 ? "" : `; an office in ${anyOf(cheapCompute)} makes it cheaper`}. The year's report shows both, and your users won and lost city by city.`,
    },
    ...(config.map.buyout.perYear > 0 ? [buyingHelp(config)] : []),
  ];
  const career = careerHelp(config)
    .filter((section) => !NOT_ON_THE_MAP.has(section.title))
    .map((section) => (section.title === MAP_YEAR.title ? MAP_YEAR : section));
  return [...map, ...career];
};
