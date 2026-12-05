# Map Career Phase 2 Implementation Plan: rivals and balance

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or
> superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Rivals that scout, expand, campaign and poach on the map in ways a player can read, a simulator with four
pilots and a sixth target, and map numbers tuned until `npm run sim:map` passes every target.

**Architecture:** `projectYear` in `src/map/project.ts` mirrors the career's `projectTurn` line for line, with the
market counted on the tiles the company reaches; the career's planner takes it through one optional parameter. The map
layer in `src/ai/map/mapLayer.ts` scores every legal order and takes the best above 0 until the orders run out. Pilots
are whole turns for the player's seat. Tuning changes `MAP_CAREER.map` only.

**Tech Stack:** TypeScript 5.9 (strict), Vitest 4 in node, tsx for the simulator script. No new dependencies.

**Spec:** `docs/superpowers/plans/2026-11-30-map-career.md` (the build plan): B14, B18 and "Phase 2" in C3, with B5 to
B10 for the rules the bots play by. `docs/map-career-rules.md` is the record of how Phase 1 settled each open point:
its rulings win where they differ from Part B. The owner approved this plan's readings (rulings 23 to 29 below) on
1 Dec 2026.

## Global Constraints

- **Branch `map-career`. Never push, never deploy.** One commit per task, message `area: sentence` as in `git log`,
  ending with the line `Co-Authored-By: Claude Fable 5.2 <noreply@anthropic.com>`.
- **Stage files by path:** never `git add -A` or `git add .`.
- **Never read `src/engine/resolveTurn.ts` whole** (the repo's `CLAUDE.md`). Search it, or read a line range.
- **The race and today's career do not change.** `src/sim/raceGolden.test.ts` and `src/sim/careerGolden.test.ts` pass
  after every task, unedited. Three career files are touched, each so that it does exactly what it did when the new
  parameter is left out: `src/engine/project.ts` (one `export`), `src/ai/cpu.ts` (Task 1) and
  `src/sim/careerReport.ts` (Task 4).
- **`src/map/` and `src/ai/map/` are pure:** no React, DOM, three.js, zustand, clock or `Math.random`, and no
  `Math.pow`, `sin`, `cos`, `exp` or `log` (`src/map/boundary.test.ts` enforces it). `src/sim/` may import both.
- **Every roll comes from `streamSeed`.** A rival's choices draw from `STREAM.mapCpu` only. No stream id is added.
- **The engine never writes into an array it was given:** copy with `slice()` first.
- **Every number lives in `src/config.ts` under `MAP_CAREER.map`,** with its starting value in `MAP_DESIGN`
  (`src/config.design.ts`). A number this plan adds goes into both, with the same value.
- **Rule tests run on `MAP_TEST`** (`src/map/testKit.ts`) or a config built from it or from `MAP_CAREER_DESIGN`, never
  on `MAP_CAREER`, so tuning cannot break them. The exceptions are named: `src/sim/runMap.test.ts`,
  `src/sim/mapReport.test.ts` and Task 5's `src/sim/mapBalance.test.ts`.
- **What a bot may read:** its own company in full; rivals, their offices and their users only through
  `mapViewFor`; demand only on tiles its fog has seen. `estimateMarket` reads `grid.demand` whole only to split the
  year's new users as the engine does (ruling 23).
- **Ask the owner before changing a rule.** Numbers may be tuned; log each change and its reason in
  `docs/map-career-rules.md`.
- TypeScript: `erasableSyntaxOnly`, `verbatimModuleSyntax` (`import type` for types), `noUnusedLocals`,
  `noUnusedParameters`. ESLint runs with `--max-warnings=0`.

### The checks

Run after every task, before its commit:

```bash
npx tsc -b && npx eslint . --max-warnings=0 && npm test
```

Expected: no type errors, no lint output, every test passes. A test that sweeps many seeds or whole careers takes a
timeout as its third argument (`60_000`, or `120_000` where this plan says so); no other test does.

## Review Focus

1. **A rival with cash at or below $0** (the year after a rescue). It takes no order that costs anything, may still
   scout, and its turn ends with `settings` and `endTurn` without a throw. (Task 2)
2. **A projection for a company that reaches nothing worth having:** not launched, pull 0, no users, or every tile it
   reaches in water. `share` is 0, `usersWon` 0, nothing is `NaN`. (Task 1)
3. **The order loop always ends.** A scout that would reveal nothing, a city already campaigned in, a company at its
   most branches: none is offered again and again. A turn takes no more orders than `ordersLeft`. (Task 2)
4. **What a bot cannot see does not move it.** A rival's office in a city the company has not seen, and a rival's
   users on tiles out of its view, change neither its projection nor its orders. (Tasks 1 and 2)
5. **A pilot with nothing to do its one thing with:** no rival sharing a city, cash at $0, no seen city. It plays the
   baseline's turn for that year and throws nothing. (Task 3)
6. **A batch in which the baseline bot never wins.** The never-expands check divides nothing by zero and reads FAIL.
   (Task 4)

## Rulings

The owner approved these readings on 1 Dec 2026. Each task adds its own to `docs/map-career-rules.md` under "Rulings
on open points", with these numbers.

23. **`projectYear`** is the career's projection with the market counted tile by tile. A tile the company does not
    reach adds nothing to its pool. On a tile it reaches, its share is its pull x its presence x its campaign boost
    over that plus each rival's estimated pull x that rival's presence from the offices the company can see. The
    year's new users on a tile are the engine's own split by demand. A rival's expected churn falls on the tiles
    where the company can see that rival's users, in proportion. Rent, compute and the turn's one-off costs are in
    the costs. A raise, a listing or a poach already taken this turn is read from the year book, not taken twice.
24. **Runway after an order** is (cash - the order's cost) / (last year's costs - last year's revenue + the rent of
    every branch the company opened this year + the rent the order adds). Before a first year the costs are the
    payroll. No limit when that burn is 0 or less. Bots and the baseline use the same sum.
25. **A rival's turn.** The plan is asked once, as the move begins. Its raise or listing goes first. A poach the plan
    asks for goes next (ruling 28). Then the map layer scores every legal order that leaves the style's least runway
    and takes the best above 0, again and again, until no order is left or none scores above 0. Scores are compared
    as plain numbers: an expansion's and a campaign's are dollars, a scout's is a count of tiles. On a tie an
    expansion beats a campaign beats a scout, then the lower city id.
26. **Scout** (B14). A rival scouts only while fewer than `cpu.scoutBelowCities` (2) cities are open to it and it is
    under its style's most branches. A city is open when the company has seen it, has no office there, and it lies
    within `offices.expansionRange` of one of its offices. The scout is Phase 1's: toward the unexplored tile nearest
    its offices. Its score is the number of unexplored tiles it would reveal. It is free, so ruling 24 does not apply.
27. **Campaign** (B14). For a launched company, in a city where it has an office: (the users expected in this year's
    pools on that office's tiles where a rival it can see is present x `cpu.campaignGain` (0.5) x the style's
    campaign weight x its tier's price) - the campaign's cost, then x (1 + noise x (draw - 0.5)). The users expected
    on a tile are the year's new users there, the users waiting there, the rivals' expected churn there and the
    company's own users there x its churn rate at the quality and price it has now.
28. **Poach** (B14). The career's planner decides, as it does in the career, among the rivals the company shares a
    city with by the offices it can see. The map layer orders that poach if the rules allow it and it leaves the
    style's least runway (ruling 24).
29. **Pilots** play the baseline's plan in the player's seat and change only its orders. Never expands: no orders.
    Expands whenever it can: an office in the seen city with the most demand newly reached whenever the rules allow
    one, whatever runway or team is left, else a scout. Campaigns with every order: a campaign in each city where it
    has an office, lowest city id first, then the baseline's orders. Poaches every year: a poach of the rival with
    the most users among those the rules let it poach (ties: higher quality, lower seat), then the baseline's
    orders. A pilot is flagged when it wins more than the baseline bot by more than `sim.loopholeMargin`, on the same
    seeds. The never-expands pilot is a target, not a flag.

## File structure

```text
src/map/project.ts          estimateMarket, projectYear                                   (new, Task 1)
src/map/project.test.ts     the anchor against the career's projection, and the map's parts (new, Task 1)
src/map/reach.ts            + demandReached                                               (Task 4)
src/map/index.ts            + the new exports                                             (Tasks 1, 4)
src/engine/project.ts       `export` on expectedHires, nothing else                       (Task 1)
src/ai/cpu.ts               PlannerHooks; chooseCpuPlan takes them                        (Task 1)
src/ai/map/companyLayer.ts  the planner asked with the map's projection; the plan's poach (Tasks 1, 2)
src/ai/map/mapLayer.ts      orderRunway, campaignScores, scoutOrder, rivalOrders, rivalOrder (Task 2)
src/ai/map/takeTurn.ts      botTurn exported; a rival's turn by ruling 25                 (Tasks 2, 3)
src/sim/mapPilots.ts        the four pilots and their names                               (new, Task 3)
src/sim/runMap.ts           a pilot argument; demand reached and home types recorded      (Tasks 3, 4)
src/sim/mapReport.ts        the sixth target, the flags, two new tables                   (Task 4)
src/sim/careerReport.ts     formatCareerReport: `measures` may be null                    (Task 4)
src/sim/args.ts             pilots=0                                                      (Task 4)
scripts/sim.ts              mode=map runs five batches                                    (Task 4)
src/sim/mapBalance.test.ts  the shipped rivals' habits, on the shipped numbers            (new, Task 5)
src/config.ts, src/config.design.ts   cpu.campaignGain, cpu.scoutBelowCities; then tuning (Tasks 2, 5)
docs/map-career-rules.md    rulings 23 to 29, numbers added, how targets are measured, the tuning log
```

## Shared contract

Names that cross tasks. Each task uses them exactly as written. Every `config?` defaults to `MAP_CAREER`.

```ts
// src/engine/project.ts: the one change is the word `export`
export const expectedHires: (view: CompanyView, wanted: number, layoffs: number, rules: RulesConfig) => number;

// src/ai/cpu.ts
/** What a caller may replace in the planner. Left out, the planner plays as the race and the career always have. */
export interface PlannerHooks {
  /** A plan's projection, in place of `projectTurn(view, plan, config, estimateRivals(view, config))`. */
  readonly project?: (plan: Plan) => Projection;
  /** Whether the company may poach from this rival. Left out: from any, as the rules of the race and the career say. */
  readonly mayPoach?: (rival: PublicCompany) => boolean;
}
export const chooseCpuPlan: (view: CompanyView, kind: CpuKind, seed: number, config?: PlayConfig, hooks?: PlannerHooks) => Plan;

// src/map/project.ts
/** What one company expects of this year's market, from what it may see. Worked out once a move; every plan reads it. */
export interface MarketEstimate {
  readonly reached: readonly TileIndex[];   // tiles where its presence is above 0, ascending
  readonly weight: Float64Array;            // per tile: its presence x its campaign boost (0 where it has no presence)
  readonly base: Uint32Array;               // per tile: the year's new users there plus the users waiting there
  readonly rivalChurn: Float64Array;        // per tile: each rival's expected churn x the share of its users seen there
  readonly rivalWeight: Float64Array;       // per tile: each rival's estimated pull x its presence from offices in sight
  /** The reached tiles gathered by equal (weight, rivalWeight): each group's sums, and `ownShare`, the share of the
   *  company's own users that sit on the group's tiles (0 when it has none). In order of each group's first tile. */
  readonly groups: readonly { readonly weight: number; readonly rivalWeight: number; readonly base: number;
    readonly rivalChurn: number; readonly ownShare: number }[];
}
export const estimateMarket: (state: MapCareerState, companyId: CompanyId, config?: MapCareerConfig) => MarketEstimate;
export interface MapProjection extends Projection {
  readonly map: { readonly rent: number; readonly compute: number; readonly orders: number };
}
export const projectYear: (state: MapCareerState, companyId: CompanyId, plan: Plan | null, config?: MapCareerConfig,
  market?: MarketEstimate) => MapProjection;

// src/map/reach.ts
/** The share of the map's demand on tiles where the company's presence is above 0. */
export const demandReached: (map: MapState, companyId: CompanyId, config: MapCareerConfig) => number;

// src/config.ts: MapRules.cpu gains two numbers
//   readonly campaignGain: number;       0.5  (ruling 27)
//   readonly scoutBelowCities: number;   2    (ruling 26)

// src/ai/map/companyLayer.ts
export const companyActions: (state: MapCareerState, companyId: CompanyId, seed: number, config: MapCareerConfig) =>
  { funding: MapAction | null; poach: MapAction | null; settings: MapSettings };

// src/ai/map/mapLayer.ts
export interface ScoredOrder { readonly action: MapAction; readonly score: number }
export const orderRunway: (state: MapCareerState, companyId: CompanyId, cost: number, rent: number,
  config: MapCareerConfig) => number | null;                       // ruling 24; null = no limit
export const leavesRunway: (runway: number | null, least: number) => boolean;
export const campaignScores: (state: MapCareerState, companyId: CompanyId, personality: MapCpuPersonality,
  rng: number, config: MapCareerConfig, market?: MarketEstimate) => { readonly cityId: number; readonly score: number }[];
export const scoutOrder: (state: MapCareerState, companyId: CompanyId, config: MapCareerConfig) => ScoredOrder | null;
export const rivalOrders: (state: MapCareerState, companyId: CompanyId, seed: number, config: MapCareerConfig) => ScoredOrder[];
export const rivalOrder: (state: MapCareerState, companyId: CompanyId, seed: number, config: MapCareerConfig) => MapAction | null;
// kept from Phase 1, same signatures: rivalScores (expansion), expandChoice, scoutChoice

// src/ai/map/takeTurn.ts
/** A bot's whole turn with the orders `nextOrder` gives: funding, the plan's poach for a computer seat, orders, settings, endTurn. */
export const botTurn: (state: MapCareerState, companyId: CompanyId, seed: number, config: MapCareerConfig,
  nextOrder: (now: MapCareerState) => MapAction | null) => MapTurn;

// src/sim/mapPilots.ts
export type MapPilot = (state: MapCareerState, companyId: CompanyId, seed: number, config?: MapCareerConfig) => MapTurn;
export const MAP_PILOT_NAMES: { readonly neverExpands: "Never expands"; readonly alwaysExpands: "Expands whenever it can";
  readonly campaigner: "Campaigns with every order"; readonly poacher: "Poaches every year" };
export const neverExpandsPilot: MapPilot;
export const alwaysExpandsPilot: MapPilot;
export const campaignPilot: MapPilot;
export const poachPilot: MapPilot;

// src/sim/runMap.ts: a pilot as the last argument of all three, defaulting to takeBaselineTurn
export const playMapCareer: (seed: number, config?: MapCareerConfig, pilot?: MapPilot) =>
  { record: MapCareerRecord; state: MapCareerState; logs: MapYearLog[]; years: MapYear[] };
export const runMapCareer: (seed: number, config?: MapCareerConfig, pilot?: MapPilot) => SimMapCareer;
export const runMapBatch: (careers: number, firstSeed: number, config?: MapCareerConfig, pilot?: MapPilot) => SimMapCareer[];
// SimMapCareer.map gains (Task 4):
//   readonly reached: Readonly<Record<number, readonly number[]>>;   // by checkpoint year, then seat: demandReached as the year closes
//   readonly homes: readonly CityType[];                             // by seat: the type of each 1990 company's home city

// src/sim/mapReport.ts
export interface MapCheck { readonly id: CareerCheckId | "never-expands"; readonly label: string; readonly pass: boolean;
  readonly detail: string }
export interface MapPilotRuns { readonly neverExpands: readonly SimMapCareer[];
  readonly loopholes: readonly { readonly name: string; readonly careers: readonly SimMapCareer[] }[] }
export const checkMapTargets: (baseline: readonly SimMapCareer[], neverExpands: readonly SimMapCareer[] | null,
  config: MapCareerConfig) => MapCheck[];                          // the career's five, then the sixth when measured
export const formatMapReport: (careers: readonly SimMapCareer[], config: MapCareerConfig, pilots?: MapPilotRuns) => string;

// src/sim/args.ts: SimArgs gains, present only when given
//   readonly pilots?: boolean;           pilots=0 plays the baseline bot's batch alone (mode=map only)
```

---

### Task 1: `projectYear`, and the planner asked through it

**Files:**
- Create: `src/map/project.ts`, `src/map/project.test.ts`
- Modify: `src/engine/project.ts` (the word `export` before `const expectedHires`), `src/ai/cpu.ts`,
  `src/ai/map/companyLayer.ts`, `src/map/index.ts`, `src/ai/map/takeTurn.test.ts` (one test, named below),
  `docs/map-career-rules.md` (ruling 23)

**Interfaces:**
- Consumes: `projectTurn`, `estimateRivals`, `Projection`, `expectedHires` (`src/engine/project.ts`); `viewFor`;
  `mapViewFor`; `presenceOf`, `officesOf`, `officeRadius`, `cityOf`, `bonusFactor`; `offWork`, `yearNewUsers`,
  `rentOf`, `computeOf`, `climateFor`; `spreadByWeights`; `privateCandidates`; `tilesWithin`.
- Produces: `estimateMarket`, `projectYear`, `MarketEstimate`, `MapProjection`, `PlannerHooks` (Shared contract).

**`estimateMarket`.** With `view = mapViewFor(state, id)` and `career = view.career`:

- `weight[t]` = `presenceOf(state.map, id, config)[t]` x the boost: `campaign.pull` on every tile within the radius
  of an office of the company whose city has one of its campaigns in `map.campaigns`, else 1. This is what
  `splitMarket` in `src/map/year.ts` does (read lines 242 to 249).
- `base` = `spreadByWeights(yearNewUsers(state, config), grid.demand)` plus `map.tileCarry`, tile by tile.
- For each rival of `career.rivals`, in that order, skipping one that is out:
  `one = estimateRivals({ ...career, rivals: [rival] }, config)`. This gives that rival's pull and churn by the
  career's own rule without touching the engine. Then `rivalWeight[t] += one.pull x presence[t]`, where presence is
  `presenceOf({ ...state.map, offices: view.offices }, rival.id, config)`; and, when `rival.users > 0`,
  `rivalChurn[t] += one.churn x (view.tileUsers[rival.id][t] / rival.users)`.
- `groups`: the reached tiles gathered by equal `(weight, rivalWeight)`, sums taken in ascending tile order.
  `ownShare` = the company's users on the group's tiles / `self.users`, 0 when it has none.

**`projectYear`.** Read `projectTurn` (`src/engine/project.ts` lines 174 to 307) and mirror it line for line, in its
order, with its helpers. `view = viewFor(state, id)`, `self = view.self`, `book = state.map.books[id]`,
`climate = climateFor(state, id, config)` wherever the career reads `view.climate.multiplier`. The differences, and
nothing else:

1. **The plan check.** `normalizePlanFor(shadow, view.turn, view.rivals, asked, rules, climate)`. `shadow` is `self`
   with `headcount` `Math.max(0, self.headcount - offWork(state, id, config))`. `asked` is `plan`, except that a
   plan's `goPublic` is `false` when `book.raise !== null` and its `poachTarget` is `null` when
   `book.poach !== null`; a `null` plan stays `null`.
2. **Funding already taken.** `raise = book.raise ?? (the career's, at climate)`; `listing = book.listing ?? (the
   career's)`. Only one not yet in the book adds its amount to cash and changes `equity` and `investorSeats`; one in
   the book has already changed `self`. The hype counts either: `rules.hype.raise` for a raise,
   `listingEffects(self, rules).hype` for a listing.
3. **The resolved plan** is stamped as the year's end stamps it: `{ ...resolved, raisePercent: book.raise?.percent ??
   resolved.raisePercent, poachTarget: book.poach?.targetId ?? resolved.poachTarget, goPublic: book.listing !== null
   || resolved.goPublic === true }`.
4. **Work.** `payroll = self.headcount - resolved.layoffs`, as the career. Product work x
   `bonusFactor(state.map, id, "productWork", config)`.
5. **The market.** `usersChurned` as the career. For each group, `w = pull x group.weight`, `share = w > 0 ? w / (w +
   group.rivalWeight) : 0`, `pool = group.base + usersChurned x group.ownShare + group.rivalChurn`. The projection's
   `pool` is the sum of the groups' pools. If every group has the same share (or there is no group, share 0), `share`
   is that share and `usersWon = Math.round(pool * share)`. Otherwise `usersWon = Math.round(sum of pool x share)` and
   `share = pool > 0 ? that sum / pool : 0`. `users` as the career.
6. **A poach.** One in the book: its fee is `book.paid.poaching`, `poachChance` is `book.poach.chance`, and it counts
   as a person joining (`poachedIn` 1) only if it worked. One the resolved plan asks for: the career's cost, odds
   and `poachedIn`.
7. **Hires.** `hiresWanted` and the costed hires as the career's lines. `hires = own + expectedHires(view,
   hiresWanted - own, resolved.layoffs, rules)` with `own = Math.min(hiresWanted, privateCandidates(state, id,
   config))`.
8. **Costs and cash.** The career's lines and `withMoving`, with `poaching` as in 6. Then `total` gains
   `rent = rentOf(state, id, config)`, `compute = computeOf(state, id, users, config)` and `orders =
   book.paid.offices + book.paid.campaigns`. `cash = self.cash + funding not yet in the book + revenue - (total -
   orders - book.paid.poaching)`. `cashFloor` is the same sum with `revenueOf(self.users - usersChurned, …)`.
9. **The result** is the career's projection, its `career` key included, then `map: { rent, compute, orders }`.

- [ ] **Step 1: Export `expectedHires`.** Run `npx vitest run src/sim/raceGolden.test.ts src/sim/careerGolden.test.ts
  src/engine/project.test.ts`. Expected: PASS.
- [ ] **Step 2: Write `src/map/project.test.ts`.** Helpers: `ANCHOR = { ...MAP_CAREER_DESIGN, map: { ...MAP_DESIGN,
  compute: { ...MAP_DESIGN.compute, firstYear: 9999 } } }`; `stripped(p)` is the projection without its `map` key.
  - `"on a one-tile map it is the career's projection, plan for plan"` (`120_000`): for seeds 1 to 10, play
    `oneTileCareer(ANCHOR, newGameSetup(seed, "Anchor", "baseline"))` to its outcome with `takeBaselineTurn` and
    `takeRivalTurn`. Each year, on the state `startYear` gives and before any turn, for every company still in the
    game: for `null`, `baselinePlan(view, ANCHOR)`, every plan of `candidatePlans(view, kind, ANCHOR)` (`kind` the
    seat's style, `"incumbent"` for the player's), and every fifth of those again with `poachTarget` set to the first
    rival in the game: `expect(stripped(projectYear(state, id, plan, ANCHOR))).toEqual(projectTurn(view, plan,
    ANCHOR))` and `map` is `{ rent: 0, compute: 0, orders: 0 }`. Count the pairs and `expect(pairs).toBeGreaterThan(50_000)`.
  - `"with every company present at 1 on every tile of a larger map it is still the career's"`: a `handMap` of 3 x 3
    with one city in the middle, every company's HQ in it, on `withMap({ reach: { hqRadius: 3, presenceFalloff: 1 },
    compute: { firstYear: 9999 } })`, the Incumbent's users spread by `buildMapState`: the same equality for `null`
    and the baseline's plan, for each company.
  - `"users are counted only on the tiles the company reaches"`: a `handMap` of 36 x 25 with two consumer metros 20
    hexes apart, the player's HQ in one and the launched Incumbent's in the other: the player's `pool` is the sum of
    `estimateMarket(...).base` over its reached tiles (it has no users and sees none of the Incumbent's), which lies
    between 40% and 60% of `yearNewUsers`; `share` is 1 for a launched player with quality above 0 and `usersWon`
    equals `pool`.
  - `"a rival's presence on a tile takes its part of that tile"`: the Incumbent given a branch in the player's city:
    the player's `share` is below 1 and `usersWon` falls.
  - `"a campaign's tiles count at 1.5 times the pull"`: after the player's `campaign` there, `usersWon` rises on the
    contested board and `map.orders` is the campaign's cost.
  - `"rent, compute and the turn's one-off costs are in the costs, and nothing is paid twice"`: after `openOffice`:
    `costs.total` = the career's lines + `map.rent + map.compute + map.orders`, and `cash` = the cash in hand +
    revenue - (total - orders).
  - `"branch staff are left out of the split"`: with one branch the resolved split sums to `headcount - 1`.
  - `"a raise already taken is not taken twice"`: `projectYear(state, id, planWithRaise)` and
    `projectYear(act(state, id, { kind: "raise", percent }), id, { ...planWithRaise, raisePercent: 0 })` agree on
    `cash`, `equity`, `investorSeats`, `hype`, `valuation`, `users` and `raise`.
  - `"a tech valley office makes Product work x 1.1, and a finance hub the valuation x 1.1"`.
  - `"private candidates are hired first"`: an offshore hub office raises `hires` when the shared pool is short.
  - **(Review Focus 2)** `"a company that reaches nothing worth having projects no users and no NaN"`: not launched;
    pull 0; an HQ whose every reached tile is water (demand 0): `share` 0, `usersWon` 0, and
    `JSON.stringify(projection)` contains neither `NaN` nor `null` where the career's has a number.
  - **(Review Focus 4)** `"what it cannot see does not move it"`: a rival's office added in a city the company has
    not seen, and a rival's tile users moved between two tiles out of its view, leave `projectYear` equal.
  - `"estimateMarket writes into no array it was given"`: the state deep-equals a `structuredClone` taken before.
  - `"the planner asked with the map's projection plans as the career's on a one-tile map"`: for the three computer
    seats over 5 seeds x 10 years on the one-tile map, `companyActions(state, id, seed, ANCHOR)` gives the settings
    and funding of `chooseCpuPlan(viewFor(state, id), kind, seed, ANCHOR)`.
  - `"chooseCpuPlan with no hooks is chooseCpuPlan"` and `"with a project hook it scores what the hook returns"`: a
    hook that returns `projectTurn`'s projection with `cash` set below $0 for every plan with marketing above 0
    yields a plan with marketing 0.
- [ ] **Step 3: Run it.** `npx vitest run src/map/project.test.ts`. Expected: FAIL (no module).
- [ ] **Step 4: Implement** `src/ai/cpu.ts`: `PlannerHooks`; in `chooseCpuPlan`, `project = hooks.project ?? (plan =>
  projectTurn(view, plan, config, rivals))` with `estimateRivals` called only when the hook is absent, and
  `poachTargetFor` skipping rivals for which `hooks.mayPoach` is given and false. Then `src/map/project.ts`. Then
  `planFor` in `companyLayer.ts`: one `estimateMarket` a call, and `chooseCpuPlan(view, controller, seed, config, {
  project: (plan) => projectYear(state, companyId, plan, config, market) })`. Export from `src/map/index.ts`.
- [ ] **Step 5: The one pinned count.** In `src/ai/map/takeTurn.test.ts`, `"the baseline bot hires after its first
  branch"` asserts `inGame` 3 and `grown` 3. Rivals now plan on the map's projection, so the counts may move.
  Replace the two assertions by `expect(inGame).toBeGreaterThan(0)` and `expect(grown).toBe(inGame)`, and reword its
  comment. If `grown` is below `inGame`, stop and report the numbers: do not loosen it further.
- [ ] **Step 6: Run the checks.** Report how long `project.test.ts` takes, and the time of
  `npx tsx scripts/sim.ts mode=map games=100` before and after (it was about 9 seconds).
- [ ] **Step 7: Add ruling 23** to `docs/map-career-rules.md`, worded as above, and commit
  `map: projectYear, the career's projection counted on the tiles a company reaches, and the planner asked through it`.

### Task 2: The map layer's three personalities

**Files:**
- Modify: `src/config.ts`, `src/config.design.ts` (`cpu.campaignGain` 0.5, `cpu.scoutBelowCities` 2, in both),
  `src/ai/map/mapLayer.ts`, `src/ai/map/companyLayer.ts`, `src/ai/map/takeTurn.ts`, `src/ai/map/mapLayer.test.ts`,
  `src/ai/map/takeTurn.test.ts`, `docs/map-career-rules.md` (rulings 24 to 28, the two numbers under "Numbers added
  to B18", and finding 2 marked settled)

**Interfaces:**
- Consumes: Task 1; `actionBlocker`, `applyAction`; `campaignCost`, `branchRent`, `openingCost`; `sharedCities`;
  `churnRate`; `rulesForTurn`.
- Produces: `orderRunway`, `leavesRunway`, `campaignScores`, `scoutOrder`, `rivalOrders`, `rivalOrder`, `botTurn`,
  `companyActions` with `poach` (Shared contract).

**What changes.**

- `orderRunway` replaces `runwayAfterOpening` (ruling 24) for the baseline and the rivals alike. The branches a
  company opened this year are its branches whose `openedTurn` is `state.turn`.
- `scoutOrder`: Phase 1's choice of tile, taken out of `scoutChoice` so that it no longer reads `baseline.scouts`
  (`scoutChoice` keeps reading it and calls the shared part). Its score is the number of tiles within
  `fog.scoutRadius` of the tile whose fog is 0. `null` when that is 0 or the rules block the scout.
- `campaignScores`: ruling 27, one `nextFloat01` draw per candidate city in id order from `rng`.
- `rivalOrders`: every order the rules allow now, with its score: Phase 1's expansions from `rivalScores` (not above
  the style's `maxBranches`), then the campaigns, then the scout if ruling 26 lets the company scout. An expansion
  or a campaign is listed only if `leavesRunway(orderRunway(...), personality.minRunway)`. One stream a decision, as
  Phase 1: `streamSeed(streamSeed(seed, turn, STREAM.mapCpu, id), map.actionsTaken[id], STREAM.mapCpu)`; the
  expansions draw first, so their scores are Phase 1's, and `campaignScores` continues the same stream.
- `rivalOrder`: the action of the best score above 0 in `rivalOrders`, the first listed on a tie; else `null`.
- `companyActions`: `mayPoach` given to the planner as "the rival has an office in a city where the company has one,
  among `mapViewFor(state, id).offices`". `poach` is `{ kind: "poach", targetId }` when the chosen plan has a
  `poachTarget`, else `null`.
- `botTurn(state, id, seed, config, nextOrder)` is today's `playTurn`, exported, with one step added after funding:
  the plan's `poach`, taken only when the seat is a computer's, `actionBlocker` allows it and
  `leavesRunway(orderRunway(now, id, rules.poach.cost, 0, config), personality.minRunway)`. `takeRivalTurn` passes
  `rivalOrder`; `takeBaselineTurn` is unchanged.

- [ ] **Step 1: Write the tests.** In `mapLayer.test.ts`, on hand boards (the file's `board` helper and its market
  twenty times `MAP_TEST`'s):
  - `"runway after an order counts the rent of every branch opened this year"`: after one `openOffice`,
    `orderRunway(state, id, cost, rent, config)` equals `(cash - cost) / (burn + the first branch's rent + rent)`.
  - `"a rival scouts while fewer than 2 seen cities are open to it, and not once 2 are"`; `"a scout's score is the
    tiles it would reveal"`; `"a rival at its most branches does not scout"`; **(Review Focus 3)** `"a scout that
    would reveal nothing is not an order"` (every tile seen).
  - `"the Incumbent campaigns in a city that a rival has entered"`: the Incumbent's turn on a board where the
    launched Blitzscaler has an office in the Incumbent's home city includes `{ kind: "campaign", cityId: home }`;
    on the same board without that office it includes no campaign.
  - `"a campaign's score is the contested pool at the style's weight, less its cost"`: with noise 0 (`rules.cpu.noise`
    set to 0 in the test's config), `campaignScores` equals ruling 27's sum worked out in the test from
    `estimateMarket`.
  - `"a company that is not launched does not campaign"`; `"no second campaign in a city the same year"`.
  - `"the Incumbent poaches only a rival it shares a city with: the one with the most users"`, and `"a style that
    does not poach in the career never poaches"` (Blitzscaler and Bootstrapper, 20 seeds x 10 years on the crowded
    board).
  - `"the best order above 0 is taken, and none at or below 0"`: `rivalOrder` returns the top of `rivalOrders`; with
    every score at or below 0 it returns `null`.
  - **(Review Focus 1)** `"a rival with no cash takes no order that costs anything"`: cash 0 and cash -1: its turn's
    actions hold no `openOffice`, `campaign` or `poach`, and end with `settings`, `endTurn`.
  - **(Review Focus 4)** `"a rival's orders do not change when a city it has not seen changes"`: a rival's office
    added in an unseen city leaves `rivalOrders` equal.
  In `takeTurn.test.ts`:
  - Replace `"a rival only expands"` by `"a rival scouts, expands and campaigns, and takes no more orders than it
    has"`: over the sweep, rivals' turns include at least one `scout`, one `openOffice` and one `campaign`; no
    turn's orders outnumber the `ordersLeft` it began with; every action is one of `raise`, `goPublic`, `poach`,
    `scout`, `openOffice`, `campaign`, `settings`, `endTurn`.
  - Rewrite `"no order leaves a rival under its minimum runway"` on `orderRunway`, for `openOffice`, `campaign` and
    `poach`, each checked on the state it was taken in.
  - `"over 50 seeds the Blitzscaler's median branch count after ten years is above the Bootstrapper's"`
    (`120_000`): `crowdedBoard()` on `CROWDED`, seeds 1 to 50, 10 years each; the medians are over the companies of
    each style still in the game. If the medians tie because cash binds both, raise `CROWDED`'s `newUsersScale` in
    the test file; never a number in `MAP_DESIGN`.
  - Keep `"a Bootstrapper never has more than 3 branches"` and the two determinism tests; the second must still see
    a rival open an office.
- [ ] **Step 2: Run them.** Expected: FAIL (no `rivalOrders`).
- [ ] **Step 3: Implement,** config first (both files), then `mapLayer.ts`, `companyLayer.ts`, `takeTurn.ts`.
- [ ] **Step 4: Run the checks.** `src/map/replay.test.ts` replays 200 bot careers and must still pass. Report its
  time, and the time and the "Branches as the year closes" table of `npx tsx scripts/sim.ts mode=map games=100`.
- [ ] **Step 5: Add rulings 24 to 28 and the two numbers** to `docs/map-career-rules.md`; under "What Phase 1 found",
  say finding 2 is settled by ruling 26. Commit
  `ai: rivals scout, expand, campaign and poach by their style, taking the best order until none is worth taking`.

### Task 3: Pilots

**Files:**
- Create: `src/sim/mapPilots.ts`, `src/sim/mapPilots.test.ts`
- Modify: `src/sim/runMap.ts` (the pilot argument), `docs/map-career-rules.md` (ruling 29)

**Interfaces:**
- Consumes: `botTurn`, `takeBaselineTurn`, `expandChoice`, `scoutChoice`, `actionBlocker`, `mapViewFor`,
  `presenceOf`, `tilesWithin`, `officesOf`.
- Produces: `MapPilot`, `MAP_PILOT_NAMES`, the four pilots, and the pilot argument of `playMapCareer`,
  `runMapCareer` and `runMapBatch` (Shared contract). A pilot throws for a computer seat, as `takeBaselineTurn` does.

Each pilot is `botTurn` with its own `nextOrder` (ruling 29). "The baseline's orders" are
`expandChoice(now, id, seed, config) ?? scoutChoice(now, id, config)`.

- [ ] **Step 1: Write `mapPilots.test.ts`,** on `MAP_TEST` hand boards and generated maps:
  - `"never expands: no order in 5 careers of 15 years, and its plan is the baseline's"`: no `scout`, `openOffice`,
    `campaign` or `poach`; its `settings` and funding equal `takeBaselineTurn`'s on the same state whenever the
    baseline took no order either.
  - `"expands whenever it can: it opens an office the baseline's runway rule refuses"`, and `"… one that leaves
    fewer than three people at work"`; it opens the city with the most demand newly reached among the seen cities
    the rules allow; with none it scouts.
  - `"campaigns with every order: a campaign in each city where it has an office, lowest id first, then the
    baseline's orders"`.
  - `"poaches every year: the rival with the most users among those the rules allow, then the baseline's orders"`.
  - **(Review Focus 5)** `"a pilot with nothing to do its one thing with plays the baseline's turn"`: the poacher
    with no shared city, and the campaigner and the poacher with cash 0, return `takeBaselineTurn`'s actions.
  - `"every action a pilot returns was legal, and its turn ends with endTurn"`: replayed through `applyAction`.
  - `"a career played by a pilot replays from its record"`: `replayMapCareer(playMapCareer(3, MAP_CAREER_DESIGN,
    pilot).record, MAP_CAREER_DESIGN)` gives the same state, for each pilot.
  - `"playMapCareer with no pilot is the baseline's career"`: equal to `playMapCareer(seed, config,
    takeBaselineTurn)`.
- [ ] **Step 2: Run it.** Expected: FAIL (no module).
- [ ] **Step 3: Implement,** then run the checks.
- [ ] **Step 4: Add ruling 29** and commit
  `sim: four map pilots in the player's seat: never expands, always expands, campaigns with every order, poaches every year`.

### Task 4: The report

**Files:**
- Create: `src/sim/mapReport.test.ts`
- Modify: `src/map/reach.ts`, `src/map/reach.test.ts`, `src/map/index.ts`, `src/sim/runMap.ts`,
  `src/sim/runMap.test.ts`, `src/sim/mapReport.ts`, `src/sim/careerReport.ts`, `src/sim/args.ts`,
  `src/sim/args.career.test.ts`, `scripts/sim.ts`, `src/config.ts` (the comment on `neverExpandsBelow`), `README.md`,
  `docs/map-career-rules.md` (a section "How the simulator measures the targets")

**Interfaces:**
- Consumes: Task 3; `summarizeCareers`, `checkCareerTargets`, `checkLoophole`, `formatCareerReport`.
- Produces: `demandReached`; `SimMapCareer.map.reached` and `.homes`; `MapCheck`, `MapPilotRuns`, `checkMapTargets`,
  `formatMapReport` with pilots; `SimArgs.pilots` (Shared contract).

**The report,** in this order:

1. `formatCareerReport(summary, the career's five checks, loopholes, { ...config, sim: config.map.sim }, null)`. The
   loopholes are `checkLoophole(name, summarizeCareers(run), baseline, sim.loopholeMargin)` for the three pilots of
   `pilots.loopholes`, in the order given; none when `pilots` is left out. With `measures` `null`,
   `formatCareerReport` leaves out its two "What … is worth" blocks; with `{}` or left out it prints what it prints
   today, to the character.
2. Straight after the career's five target lines, in their format: `Never-expands pilot wins less than 50.0% of the
   baseline bot's share`, with the detail `P% of B%`. It passes when `pilot's win share < neverExpandsBelow x the
   baseline bot's win share`, compared in billionths as `checkLoophole` compares. Without pilots the line reads
   `  Never-expands pilot: not measured in this run`.
3. "The map": Phase 1's four rows.
4. "Branches as the year closes": Phase 1's table with a third column, `demand reached`: the median of
   `map.reached[year][seat]` over the same companies, as a percentage.
5. "Wins by the type of the home city (1990 companies; a newcomer's win is not counted here)": one row per city type
   that any company started in, columns `startups`, `their wins`, `bot's homes`, `bot's wins`. `startups` counts the
   three startups' homes over the batch; `their wins` is the share of those companies that won their career;
   `bot's homes` and `bot's wins` are the same for seat 0 alone. The Incumbent's home is always a consumer metro and
   is left out.

`scripts/sim.ts` in `mode=map`: the baseline bot's batch, then (unless `pilots=0`) the never-expands batch and the
three loophole batches, each on the same seeds and timed as `runCareers` times its batches; the report; the seeds
line with the number of batches; the per-batch times; the run's overrides; the changed numbers. `strict=1` exits
with code 1 when any `MapCheck` fails. `pilots=` with another mode is an error: `pilots= is for mode=map`.

- [ ] **Step 1: Write the tests.**
  - `reach.test.ts`: `"demandReached is the demand on the tiles a company reaches"`: 0 with no office; on a one-city
    all-land board with the HQ in the city it is 1 within `1e-12`; it grows when a branch opens in a second city.
  - `runMap.test.ts`: `"it records the demand each company reaches and each home's type"`: `reached` has the
    checkpoint years' keys, four shares in `[0, 1]` each; `homes` has four types, the Incumbent's seat
    `"consumerMetro"`, the others not. Replace `"the report names the five targets, …"` by the test below.
  - `mapReport.test.ts`, on `MAP_CAREER` with 6 careers per batch (`120_000`):
    - `"without pilots it says the sixth target was not measured"`, and the report has no line containing
      `is worth`.
    - `"with pilots it prints six targets and three verdicts"`: the lines of `checkMapTargets`, and one row per
      loophole pilot ending in `flagged` or `not flagged`.
    - `"the never-expands check"`: on made-up summaries (build `SimMapCareer`s by spreading one real career and
      setting `winner`): pilot 2 of 10 against the bot's 5 of 10 passes (0.2 < 0.25); 3 of 10 fails; **(Review
      Focus 6)** the bot's 0 of 10 fails with the detail `0.0% of 0.0%` and nothing is `NaN`.
    - `"the report has the demand reached and the wins by home type"`: the two table titles, and a row for each
      type in the batch's `homes`.
  - `args.career.test.ts`: `"pilots=0 plays the baseline bot's batch alone"` (`{ …, mode: "map", pilots: false }`);
    `"pilots= with another mode is refused"`; `USAGE` names `[pilots=0]`.
  - `src/sim/career.test.ts` is not edited: `formatCareerReport`'s existing callers must see no change.
- [ ] **Step 2: Run them.** Expected: FAIL.
- [ ] **Step 3: Implement.** Fix the comment on `MapTargets.neverExpandsBelow`: "The never-expands pilot must win
  less than this share of the baseline bot's win share."
- [ ] **Step 4: Run it for real.** `npx tsx scripts/sim.ts mode=map games=20` prints all of the above. Then
  `npm run sim:map`: report its time per batch and its whole output.
- [ ] **Step 5: The career's reports are unchanged.** Run the two `diff`s under "Done when". Expected: no output.
- [ ] **Step 6: Document.** In `docs/map-career-rules.md` add "How the simulator measures the targets": the five
  batches, what a flag is and that it is decided on 5,000 careers, the sixth target, `pilots=0`. Update the README's
  `sim:map` row. Commit
  `sim: the map report runs four pilots, checks a sixth target and shows demand reached and wins by home city`.

### Task 5: Tune

**Files:**
- Create: `src/sim/mapBalance.test.ts`
- Modify: `src/config.ts` (`MAP_CAREER.map` only; never `CAREER`, never `MAP_DESIGN`), `src/map/config.test.ts` (the
  test that pins `homes.tries`, if tuning moves it), `docs/map-career-rules.md` (the tuning log)

Numbers only. A rule changes only with the owner's OK: if no set of numbers passes, stop and ask.

- [ ] **Step 1: Where it stands.** `npm run sim:map` on the numbers as Task 4 left them. Record the six targets, the
  three verdicts, the bot's median out year and the branches table in the tuning log, under "Where the starting
  numbers stood".
- [ ] **Step 2: Trials.** `npx tsx scripts/sim.ts mode=map pilots=0 games=300 set=map.<path>=<value>`, one question
  a trial, the baseline bot's batch alone while searching. Keep a line per trial: the numbers set, the five
  targets, what it showed. A candidate set that passes five targets on 300 careers is run with pilots on 1,000.
- [ ] **Step 3: Write the numbers into `MAP_CAREER.map`,** each with a comment that says why, as `homes.tries` has.
- [ ] **Step 4: Write `src/sim/mapBalance.test.ts`** on `MAP_CAREER` (`120_000`):
  `"over 50 seeds on the shipped numbers the Blitzscaler's median branch count in 2000 is above the Bootstrapper's"`
  (seeds 1 to 50, played to the close of 2000 with `playMapCareer`'s loop cut short, medians over the companies of
  each style in the game then), and `"on the shipped numbers no Bootstrapper has more than its most branches at any
  checkpoint year"`. Run the checks.
- [ ] **Step 5: The five batches.** `npm run sim:map -- seed=S strict=1` for `S` = 1, 100001, 110001, 120001 and
  130001. Every target must pass on each. Then `npm run sim:map -- games=5000 seed=200001`: no pilot flagged.
- [ ] **Step 6: The tuning log** in `docs/map-career-rules.md`, under the career's headings: "Numbers changed" (each
  number, start, now, why), "The five batches" (the table, and the 5,000-career run with each pilot's share), "What
  the balance rests on", "What was tried and did not work". Commit
  `config: the map career's numbers tuned until every target passes on five batches`.

## Done when

Run each and keep its output for the owner:

```bash
npm test
diff <(npm run -s sim | sed -E 's/ +[0-9]+\.[0-9]s/ Xs/g') \
     <(sed -E 's/ +[0-9]+\.[0-9]s/ Xs/g' docs/superpowers/plans/2026-11-30-map-career-phase-1-baseline/sim.txt)
diff <(npm run -s sim:career | sed -E 's/ +[0-9]+\.[0-9]s/ Xs/g') \
     <(sed -E 's/ +[0-9]+\.[0-9]s/ Xs/g' docs/superpowers/plans/2026-11-30-map-career-phase-1-baseline/sim-career.txt)
for S in 1 100001 110001 120001 130001; do npm run -s sim:map -- seed=$S strict=1; done
npm run -s sim:map -- games=5000 seed=200001
```

Expected: every test passes, both golden tests included; the two `diff`s print nothing; each of the five map runs
prints six `PASS` lines and exits 0; the 5,000-career run flags no pilot; and `docs/map-career-rules.md` lists every
number changed, and why.
