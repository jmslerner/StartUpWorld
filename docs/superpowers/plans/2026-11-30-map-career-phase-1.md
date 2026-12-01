# Map Career Phase 1 Implementation Plan: the map rules engine

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or
> superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** The map career plays headless, seeded and replayable in `src/map/`, with first-cut bots and an
`npm run sim:map` report, and the race and today's career do not change.

**Architecture:** A pure map engine in `src/map/` sits on the career engine in `src/engine/`. A year is `startYear`,
each mover's `applyAction` calls, then `endYear`, which plays the career's fourteen steps from the engine's own
helpers in the career's order (option b), with the market split tile by tile. What a turn already did is kept in a
per-company year book in the state, so the year's end can report it as the career does.

**Tech Stack:** TypeScript 5.9 (strict), Vitest 4 in node, tsx for the simulator script. No new dependencies.

**Spec:** `docs/superpowers/plans/2026-11-30-map-career.md` (the build plan): Parts A2, B1 to B10, B14, B18, C1, C2
and "Phase 1". Read those before a task. Where this plan and the build plan differ, this plan records the owner's
decision of 30 Nov 2026 and wins. Sections are cited as B7, C2 and so on.

## Global Constraints

- **Branch `map-career`. Never push, never deploy.** One commit per task, message `area: sentence` as in `git log`,
  ending with the line `Co-Authored-By: Claude Fable 5.2 <noreply@anthropic.com>`.
- **Stage files by path.** `CLAUDE.md` in the repo root is deliberately uncommitted: never `git add -A` or `git add .`.
- **Never read `src/engine/resolveTurn.ts` whole** (the repo's `CLAUDE.md`). Search it, or read the line ranges this
  plan names.
- **The race and today's career do not change.** No existing test file is edited except the one line Task 12 names.
  `src/sim/raceGolden.test.ts` and `src/sim/careerGolden.test.ts` (Task 1) must pass after every task.
- **`src/map/` and `src/ai/map/` are pure:** no React, DOM, three.js, zustand, clock or `Math.random`, and no import
  from `src/ui`, `src/state`, `src/world`, `src/scene`, `src/lab` or `src/audio`. Task 2's fence test enforces it.
- **Every roll comes from `streamSeed`** (`src/engine/rng.ts`). Year-end rolls use the career's own streams (`board`,
  `hiringOrder`, `eventRoll`, `eventCard`, `eventTarget`, `entrant`); the map's use the six new ids.
- **No `Math.pow`, `sin`, `cos`, `exp` or `log` in anything a state or a log keeps.** Powers are built by repeated
  multiplication, so a replay is the same in a browser worker and in node. `Math.sqrt` and `Math.round` are fine.
- **The engine never writes into an array it was given:** copy with `slice()` first (C2).
- **Every number lives in `src/config.ts` under `MAP_CAREER.map`;** `MAP_DESIGN` in `src/config.design.ts` freezes the
  `map` block's starting values. `MAP_CAREER` is `{ ...CAREER, map }`: no career number is changed for the map game.
- **Map rule tests run on `MAP_TEST`** (`src/map/testKit.ts`), never on `MAP_CAREER`, so tuning cannot break them.
- **Names in C2 are used exactly as written.** This plan adds to `MapState`; it renames nothing.
- **Ask the owner before changing a rule.** Numbers may be tuned; log each change and its reason in
  `docs/map-career-rules.md`.
- TypeScript: `erasableSyntaxOnly` (no enums, no parameter properties), `verbatimModuleSyntax` (`import type` for
  types), `noUnusedLocals`, `noUnusedParameters`. ESLint runs with `--max-warnings=0`.
- Notes and block reasons a player can read are plain sentences in the style of `src/engine/plan.ts`. No real
  company, product, person or city is named.

### The checks

Run after every task, before its commit:

```bash
npx tsc -b && npx eslint . --max-warnings=0 && npm test
```

Expected: no type errors, no lint output, every test passes.

### How every task runs

Write the task's tests first, run them and see them fail for the reason given, implement, run the checks, commit.
A test that sweeps many seeds or whole careers takes a timeout as its third argument (`60_000`); no other test does.

## Review Focus

1. **A seat changes hands.** A newcomer inherits no offices, tile users, fog, orders or year book. (Task 9)
2. **The player is poached after setting the split.** The year end refits the split with the career's note and pays
   nobody who left. (Task 9)
3. **A company opens a year with cash at $0.** Every order with a cost is blocked with its reason; settings,
   scouting and closing an office still work. A rescue cannot leave such a state, so the test builds it. (Task 7)
4. **A year stopped after any mover and resumed** ends identically. (Task 11)
5. **Empty cases:** a tile nobody reaches, private candidates nobody hires, one company left, no company launched
   anywhere. No division by zero, nothing `NaN`; unserved users are counted. (Tasks 8, 9)
6. **A team smaller than its branches need.** Nobody works, the split is refitted to 0 people with a note, nothing
   throws and no branch closes by itself. (Task 9)
7. **A card takes users or a person as the next year opens.** The users come off that company's tiles in
   proportion and wait on those tiles; tile users always sum to `company.users`. (Task 9)
8. **An action on a game that is over, a year not opened, or out of turn** is blocked with a reason, and
   `applyAction` throws. (Task 7)

## Rulings

Recorded in `docs/map-career-rules.md` by Task 3. The owner approved 1 and 2 on 30 Nov 2026.

1. A company that has raised this year cannot go public until the next (the career's ruling 21, under actions that
   apply at once). A public company cannot raise, as in the career.
2. No startup's home is a city where the Incumbent starts with a branch.
3. The finance hub's × 1.1 applies wherever that company's valuation is worked out: a raise, a listing, the year's
   close, after a rescue and the final ranking. It multiplies the funding climate handed to `valuationOf`, so the
   valuation is rounded once.
4. A poach keeps the career's floor: the target needs `poachFloor(rules)` people now. The person leaves at once; the
   target pays no salary for them this year; they join the poacher as the year ends.
5. A branch closed during the year: its person still does no work that year, it pays no rent that year, and a
   campaign in its city lapses. The order budget is fixed when the year opens.
6. People available for work = head count − layoffs − 1 in a year the company raised − branches open − branches
   closed this year, never below 0. Layoffs never take branch staff or the person raising. Nothing closes by itself.
7. The Incumbent's starting users are spread over the tiles it reaches, by demand × presence, by largest remainder.
8. The year's costs include rent, compute and the turn's one-off order costs (B7). What a company carries forward as
   last year's costs leaves out the moving bill (ruling 41) and the one-off order costs; rent and compute stay in.
9. `state.carryOverUsers` always equals the sum of `tileCarry`. Unserved users leave the market (B8); they are not
   carried. `sum(tileUsers[c]) === companies[c].users` for every company, always.
10. The shared hiring pool is the career's: the era's candidates, the card's extras, people freed by companies that
    went out, and everyone laid off this year, then the spare private candidates.
11. New users are rounded again after `market.newUsersScale`. Rent, compute and one-off costs are whole dollars
    (`Math.round`).
12. A city is seen when its tile is. A new branch puts its reach in view; only the game's start reveals 4 hexes.
13. The player is every seat whose controller is not a computer style (`!isCpuKind`), in seat order; they move
    first. The Incumbent is the seat with archetype `"incumbent"`.
14. A record's action list need not end with `endTurn`: `resolveYear` ends the turn itself. `[]` and `null` both mean
    "keep last year's settings and end the turn".
15. The expand score of B14 is read, for Phase 1, as: (demand newly reached among seen tiles × the company's
    expected share there × the year's new users × the price of the company's tier × `cpu.rentYears` × expand weight
    × (1 + `cpu.favour` for a favoured city type)) − (opening cost + `cpu.rentYears` × the branch's rent). Phase 2
    owns the final form.

## File structure

```text
src/map/hex.ts            axial and offset coordinates, distance, ring, range, hex ↔ point
src/map/types.ts          C2's shapes, plus YearBook, MapSettings, Generated and MapLog's fields
src/map/generate.ts       generateMap, drawMap, demandFor, incumbentBranchCities
src/map/cityNames.ts      CITY_NAMES: hand-written, original, no name in two lists
src/map/reach.ts          offices, presence, cities in range, bonuses
src/map/fog.ts            reveal, refreshView, scouting
src/map/view.ts           mapViewFor
src/map/setup.ts          buildMapState, createMapCareer
src/map/money.ts          costs, rent, compute, the valuation factor, the order budget
src/map/actions.ts        actionSeed, actionBlocker, applyAction
src/map/market.ts         spreadByWeights, takeFromTiles, splitTileMarket
src/map/hiring.ts         privateCandidates, hireByReach
src/map/year.ts           turnOrderOf, startYear, endYear, resolveYear
src/map/replay.ts         replayMapCareer
src/map/index.ts          the public surface: every export above
src/map/testKit.ts        MAP_TEST, withMap, handMap, oneTileCareer, opened, act (tests only)
src/map/boundary.test.ts  the purity fence
src/ai/map/companyLayer.ts  a Plan from the career's planners as map actions
src/ai/map/mapLayer.ts      expandChoice, scoutChoice
src/ai/map/takeTurn.ts      takeRivalTurn, takeBaselineTurn
src/sim/careerGolden.test.ts · runMap.ts · mapReport.ts
docs/map-career-rules.md
docs/superpowers/plans/2026-11-30-map-career-phase-1-baseline/sim.txt · sim-career.txt
```

Each rule module has its test file beside it (`hex.test.ts`, and so on).

## Shared contract

C2 of the build plan gives `TileIndex`, `Terrain`, `FogLevel`, `CityType`, `City`, `MapGrid`, `Office`, `MapState`,
`MapCareerState`, `MapAction`, `MapEvent`, `MapStep`, `MapYearLog`, `MapCareerRecord`, `MapCompanyView` and the nine
function signatures. Copy them verbatim into `src/map/types.ts`. This plan adds the following.

```ts
// src/map/types.ts
export type MapSettings = Omit<Extract<MapAction, { readonly kind: "settings" }>, "kind">;
export interface Generated { readonly spread: number; readonly tries: number; readonly fallback: boolean }

/** One company's year so far: written by applyAction, read by endYear, reset by startYear. */
export interface YearBook {
  readonly opened: Company;                    // the company as startYear found it
  readonly settings: MapSettings | null;       // null = last year's settings
  readonly raise: { readonly percent: number; readonly valuation: number; readonly amount: number } | null;
  readonly listing: { readonly valuation: number; readonly amount: number } | null;
  readonly paid: { readonly offices: number; readonly campaigns: number; readonly poaching: number };
  readonly poach: { readonly targetId: CompanyId; readonly chance: number; readonly success: boolean } | null;
  readonly poachedOut: number;                 // people poached away from this company this year
  readonly closedBranches: number;
  readonly cashAtEndTurn: number | null;
  readonly actions: readonly MapAction[];
  readonly events: readonly MapEvent[];
}

// MapState gains three fields after C2's:
//   readonly open: boolean;                   // true from startYear until endYear
//   readonly generated: Generated;
//   readonly books: readonly YearBook[];      // by company id

export interface MapLog {
  readonly actions: readonly (readonly MapAction[])[];   // by company id
  readonly events: readonly (readonly MapEvent[])[];     // by company id
  readonly wonByCity: readonly (readonly number[])[];    // [company id][city id]: users won on the city's tiles
  readonly lostByCity: readonly (readonly number[])[];   // [company id][city id]: users churned there
  readonly unserved: number;
  readonly privateHires: readonly number[];              // by company id
  readonly rent: readonly number[];                      // by company id
  readonly compute: readonly number[];                   // by company id
  readonly orders: readonly number[];                    // by company id: office and campaign costs paid this turn
  readonly generated?: Generated;                        // in turn 1's log only
}
```

A tile's city, for `wonByCity` and `lostByCity`, is the nearest city within `demand.radius`, the lower id on a tie.

Event fields beside `kind` and `companyId`: `raised` `percent, valuation, amount`; `listed` `valuation, amount`;
`scouted` `tile, revealed`; `officeOpened` `cityId, cost`; `officeClosed` `cityId`; `campaign` `cityId, cost`;
`poachWon` and `poachLost` `targetId, chance, cost`; `settings` and `turnEnded` none.

```ts
// src/config.ts
export type CityBonus = "none" | "productWork" | "valuation" | "research" | "compute";
export interface CityTypeRules { readonly demand: number; readonly rentFactor: number; readonly privateShare: number;
  readonly bonus: CityBonus; readonly factor: number }
export interface MapCpuPersonality { readonly expandWeight: number; readonly minRunway: number;
  readonly maxBranches: number; readonly campaignWeight: number; readonly buys: boolean;
  readonly favours: readonly CityType[] }
export interface MapTargets extends CareerTargets { readonly neverExpandsBelow: number }
export interface MapSimConfig extends CareerSimConfig { readonly targets: MapTargets }
export interface MapRules {
  readonly grid: { readonly width: number; readonly height: number; readonly waterShare: number;
    readonly hillsShare: number; readonly hillsDemand: number; readonly noiseCell: number };
  readonly cities: { readonly count: number; readonly minSpacing: number; readonly edgeMargin: number;
    readonly bag: Readonly<Record<CityType, number>> };
  readonly cityTypes: Readonly<Record<CityType, CityTypeRules>>;
  readonly demand: { readonly radius: number; readonly falloff: number };
  readonly homes: { readonly incumbentBranches: number; readonly minHomeSpacing: number;
    readonly fairnessRange: number; readonly contestedRadius: number; readonly contestedWeight: number;
    readonly maxSpread: number; readonly tries: number };
  readonly fog: { readonly startRadius: number; readonly scoutRange: number; readonly scoutRadius: number };
  readonly reach: { readonly hqRadius: number; readonly branchRadius: number; readonly presenceFalloff: number };
  readonly offices: { readonly expansionRange: number; readonly openSalaryYears: number; readonly openGrowth: number;
    readonly rentSalaryYears: number; readonly staff: number };
  readonly orders: { readonly base: number; readonly perBranch: number; readonly max: number };
  readonly campaign: { readonly salaryYears: number; readonly pull: number };
  readonly market: { readonly newUsersScale: number };
  readonly compute: { readonly firstYear: number; readonly shareByEra: Readonly<Record<string, number>> };
  readonly cpu: { readonly rentYears: number; readonly favour: number;
    readonly personalities: Readonly<Record<CpuKind, MapCpuPersonality>> };
  readonly baseline: { readonly minRunway: number; readonly scouts: boolean; readonly campaigns: boolean;
    readonly poaches: boolean; readonly buys: boolean };
  readonly sim: MapSimConfig;
}
export interface MapCareerConfig extends CareerGameConfig { readonly map: MapRules }
```

Values are B18's and B14's. Added numbers: `grid.noiseCell` 6, `cpu.rentYears` 3, `cpu.favour` 0.25,
`sim.leaderYear` 2010. `cityTypes.*.factor` is 1 where the bonus is `"none"`. The research, buyout and story blocks
are Phase 5's.

```ts
// src/map/hex.ts
export interface Axial { readonly q: number; readonly r: number }
export const toAxial: (tile: TileIndex, width: number) => Axial;                        // odd rows shifted (odd-r)
export const toTile: (hex: Axial, width: number, height: number) => TileIndex;          // -1 off the grid
export const distance: (a: Axial, b: Axial) => number;
export const tileDistance: (a: TileIndex, b: TileIndex, width: number) => number;
export const ring: (hex: Axial, radius: number) => Axial[];                             // unbounded; [hex] at radius 0
export const range: (hex: Axial, radius: number) => Axial[];                            // unbounded, hex included
export const tilesWithin: (tile: TileIndex, radius: number, width: number, height: number) => TileIndex[];
export const neighbourTiles: (tile: TileIndex, width: number, height: number) => TileIndex[];
export const hexToPoint: (hex: Axial, size?: number) => { x: number; y: number };       // pointy-top
export const pointToHex: (point: { x: number; y: number }, size?: number) => Axial;     // cube rounding

// src/map/generate.ts
export const demandFor: (width: number, height: number, terrain: Uint8Array, cities: readonly City[],
  config: MapCareerConfig) => Float64Array;
export const incumbentBranchCities: (cities: readonly City[], homeCityId: number, width: number,
  config: MapCareerConfig) => number[];
export const drawMap: (seed: number, attempt: number, config: MapCareerConfig) =>
  { grid: MapGrid; cities: readonly City[]; homes: readonly number[]; spread: number } | null;
// generateMap as C2. homes[0] is the Incumbent's city id; homes[1..3] are the startups', in seat order.

// src/map/reach.ts
export const officesOf: (map: MapState, companyId: CompanyId) => Office[];
export const branchesOf: (map: MapState, companyId: CompanyId) => Office[];
export const officeRadius: (office: Office, config: MapCareerConfig) => number;
export const presenceOf: (map: MapState, companyId: CompanyId, config: MapCareerConfig) => Float64Array;
export const citiesInRange: (map: MapState, companyId: CompanyId, range: number) => number[];   // city ids
export const sharedCities: (map: MapState, a: CompanyId, b: CompanyId) => number[];
export const hasBonus: (map: MapState, companyId: CompanyId, bonus: CityBonus, config: MapCareerConfig) => boolean;
export const bonusFactor: (map: MapState, companyId: CompanyId, bonus: CityBonus, config: MapCareerConfig) => number;

// src/map/fog.ts
export const revealed: (fog: Uint8Array, tiles: readonly TileIndex[], level: FogLevel) => Uint8Array;  // a copy
export const refreshView: (map: MapState, companyId: CompanyId, config: MapCareerConfig) => MapState;
export const freshFog: (map: MapState, companyId: CompanyId, config: MapCareerConfig) => Uint8Array;
export const citySeen: (map: MapState, companyId: CompanyId, cityId: number) => boolean;
export const scoutBlocker: (map: MapState, companyId: CompanyId, tile: TileIndex, config: MapCareerConfig) => string | null;
export const scouted: (map: MapState, companyId: CompanyId, tile: TileIndex, config: MapCareerConfig) => MapState;

// src/map/setup.ts
export const emptyBook: (company: Company) => YearBook;
export const buildMapState: (game: GameState, layout: { grid: MapGrid; cities: readonly City[];
  offices: readonly Office[]; generated: Generated }, config: MapCareerConfig) => MapCareerState;

// src/map/money.ts
export const openingCost: (state: MapCareerState, companyId: CompanyId, config: MapCareerConfig) => number;
export const campaignCost: (state: MapCareerState, config: MapCareerConfig) => number;
export const branchRent: (state: MapCareerState, cityId: number, config: MapCareerConfig) => number;
export const rentOf: (state: MapCareerState, companyId: CompanyId, config: MapCareerConfig) => number;
export const computeOf: (state: MapCareerState, companyId: CompanyId, users: number, config: MapCareerConfig) => number;
export const climateFor: (state: MapCareerState, companyId: CompanyId, config: MapCareerConfig) => number;
export const orderBudget: (map: MapState, companyId: CompanyId, config: MapCareerConfig) => number;
export const offWork: (state: MapCareerState, companyId: CompanyId) => number;   // branches + closed this year + 1 if raised

// src/map/actions.ts
export const actionSeed: (seed: number, turn: number, companyId: CompanyId, actionIndex: number) => number;

// src/map/market.ts
export const spreadByWeights: (total: number, weights: ArrayLike<number>) => Uint32Array;
export const takeFromTiles: (tileUsers: Uint32Array, total: number) => Uint32Array;

// src/map/hiring.ts
export const privateCandidates: (state: MapCareerState, companyId: CompanyId, config: MapCareerConfig) => number;
export const hireByReach: (shared: number, bids: readonly (HiringBid & { readonly private: number })[]) =>
  { hired: Record<number, number>; privateHired: Record<number, number>; picks: CompanyId[]; candidates: number };

// src/map/year.ts
export const turnOrderOf: (state: MapCareerState, seed: number) => CompanyId[];

// src/ai/map
export const companyActions: (state: MapCareerState, companyId: CompanyId, seed: number, config: MapCareerConfig) =>
  { funding: MapAction | null; settings: MapSettings };
export const expandChoice: (state: MapCareerState, companyId: CompanyId, seed: number, config: MapCareerConfig) => MapAction | null;
export const scoutChoice: (state: MapCareerState, companyId: CompanyId, config: MapCareerConfig) => MapAction | null;

// src/sim/runMap.ts
export interface SimMapCareer extends SimCareer { readonly map: { readonly fallback: boolean; readonly spread: number;
  readonly unserved: number; readonly privateHires: number;
  readonly branches: Readonly<Record<number, readonly number[]>> } }   // by checkpoint year, then seat
export const playMapCareer: (seed: number, config?: MapCareerConfig) =>
  { record: MapCareerRecord; state: MapCareerState; logs: MapYearLog[] };
export const runMapCareer: (seed: number, config?: MapCareerConfig) => SimMapCareer;
export const runMapBatch: (careers: number, firstSeed: number, config?: MapCareerConfig) => SimMapCareer[];
```

Every function with a `config?` parameter defaults to `MAP_CAREER`.

**Block reasons.** `actionBlocker` returns the first that applies, in this order, word for word:

| When | Reason |
|---|---|
| the game has an outcome | `The game is over.` |
| `map.open` is false | `The year has not been opened.` |
| the company is out | `This company is out of the game.` |
| it is not the mover | `It is not this company's move.` |
| `raise`: percent not in `raise.options` | `A raise of N% is not on offer.` |
| `raise`: `raiseBlocker` gives `public`, `users`, `cooldown` | `A public company cannot raise privately.` · `A raise needs 1,000 users.` (the year's `raise.minUsers`) · `The last raise was too recent.` |
| `goPublic`: it raised this year | `A company cannot go public in the year it raised.` |
| `goPublic`: `listingBlocker` gives `listed`, `users`, `profit` | `The company is already public.` · `Going public takes a year that closes with N users and a profit.` · `No year has yet closed at the bar with a profit.` |
| an order with no orders left (`scout`, `openOffice`, `campaign`, `poach`) | `No orders left this year.` |
| `scout`: tile off the grid; more than `scoutRange` from every office | `No such tile.` · `Too far: a scout reaches 8 hexes from an office.` |
| `openOffice`, `closeOffice`, `campaign`: no such city, or not seen | `That city has not been seen.` |
| `openOffice`: an office there; out of range; `headcount − offWork − 1 < 1` | `The company already has an office there.` · `Too far: a branch opens within 10 hexes of an office.` · `Nobody would be left to work: a branch takes one person.` |
| `closeOffice`: no office there; the HQ | `The company has no office there.` · `The headquarters cannot close.` |
| `campaign`: no office there; one there already | `The company has no office there.` · `That city already has a campaign this year.` |
| `poach`: target is itself, unknown or out; no shared city; already poached; `headcount >= peopleCap`; target under `poachFloor` | `That company cannot be poached from.` · `No city where both companies have an office.` · `One poach a year.` · `The campus is full.` · `NAME is too small to lose anyone.` |
| any cost above the cash in hand | `Not enough cash: it costs $N.` (`toLocaleString("en-US")`) |

Numbers in a reason (`8`, `10`, `1,000`) are read from the year's config, not written into the string.

---

### Task 1: A golden record of the career

**Files:**
- Create: `src/sim/careerGolden.test.ts`
- Create: `docs/superpowers/plans/2026-11-30-map-career-phase-1-baseline/sim.txt`, `sim-career.txt`

**Interfaces:**
- Consumes: `createGame`, `resolveTurn`, `choosePlans`, `newGameSetup(seed, "Golden", "baseline")`, `CAREER`,
  `CAREER_DESIGN`; the `digest` function of `src/sim/raceGolden.test.ts` (copy it: a test file exports nothing).
- Produces: the guard every later task runs.

- [ ] **Step 1: Write the test.** Model it on `raceGolden.test.ts`: `play(seed, config)` plays a career to its
  outcome and returns `digest(JSON.stringify({ state, logs }))`. Two tests, seeds 1 to 3:
  `"plays seeds 1 to 3 exactly as before on the shipped numbers"` (`CAREER`) and `"… on the design's numbers"`
  (`CAREER_DESIGN`), each `expect(SEEDS.map(...)).toEqual(RECORDED_…)` with empty arrays for now.
- [ ] **Step 2: Run it.** `npx vitest run src/sim/careerGolden.test.ts`. Expected: FAIL, printing the six digests.
- [ ] **Step 3: Record.** Copy the printed digests into `RECORDED_CAREER` and `RECORDED_CAREER_DESIGN`. Keep
  `raceGolden.test.ts`'s header comment about re-recording, reworded for the career.
- [ ] **Step 4: Run it twice more.** Expected: PASS both times (the digests are stable).
- [ ] **Step 5: Save the two reports.**

```bash
mkdir -p docs/superpowers/plans/2026-11-30-map-career-phase-1-baseline
npm run -s sim > docs/superpowers/plans/2026-11-30-map-career-phase-1-baseline/sim.txt
npm run -s sim:career > docs/superpowers/plans/2026-11-30-map-career-phase-1-baseline/sim-career.txt
```

  The second takes about four minutes. Check that each file ends with the "Numbers changed" list.
- [ ] **Step 6: Run the checks and commit.** `git add src/sim/careerGolden.test.ts docs/superpowers/plans/2026-11-30-map-career-phase-1-baseline`
  then commit `sim: a golden record of the career, and the seed-1 reports as they stand before the map career`.

### Task 2: Hex math and the purity fence

**Files:**
- Create: `src/map/hex.ts`, `src/map/hex.test.ts`, `src/map/boundary.test.ts`

**Interfaces:**
- Produces: `src/map/hex.ts` as in the Shared contract. `TileIndex` is declared in `hex.ts` for now and re-exported
  from `types.ts` in Task 3.

- [ ] **Step 1: Write `hex.test.ts`.** On a 36 × 25 grid (`W = 36`, `H = 25`):
  - `"distance is symmetric, and 0 only from a hex to itself"`: for every pair among tiles `0, 37, 450, 899` and
    their neighbours, `distance(a, b) === distance(b, a)`, and `distance(a, b) === 0` exactly when `a` is `b`.
  - `"a ring has 6r hexes and a range of 3 has 37"`: `ring(h, r).length === 6 * r` for `r` 1 to 5,
    `ring(h, 0)` is `[h]`, `range(h, 3).length === 37`, and every hex of `ring(h, r)` is at distance `r`.
  - `"offset and axial round-trip every tile"`: `toTile(toAxial(t, W), W, H) === t` for all 900 tiles.
  - `"a point picks its hex back"`: `pointToHex(hexToPoint(toAxial(t, W)))` equals `toAxial(t, W)` for all 900.
  - `"a corner tile's neighbours stay on the grid"`: `neighbourTiles(0, W, H)` has 2 tiles, tile 899's has 2 or 3,
    all within `0..899`; an interior tile has 6, each at `tileDistance` 1.
  - `"tilesWithin clips to the grid"`: `tilesWithin(0, 3, W, H)` holds only tiles within distance 3 of tile 0 and
    all of those on the grid; for an interior tile it has 37.
  - `"toTile is -1 off the grid"`.
- [ ] **Step 2: Write `boundary.test.ts`.** It reads every `.ts` file under `src/map` and `src/ai/map` with
  `node:fs` (as `src/world/boundary.test.ts` does, with `/// <reference types="node" />`) and fails on:
  an import whose specifier is `react`, `react-dom`, `three`, `zustand` or starts with one of those plus `/`, or
  resolves under `src/ui`, `src/state`, `src/world`, `src/scene`, `src/lab`, `src/audio`; and, outside test files,
  the text `Math.random`, `Date.now`, `new Date(`, `performance.`, `document.`, `window.`, `localStorage`,
  `setTimeout`, `Math.pow`, `Math.sin`, `Math.cos`, `Math.exp`, `Math.log`. Two tests on the real tree
  (`"imports nothing outside the rules"`, `"uses no clock, no randomness and no inexact maths"`), and one,
  `"the fence can fail"`, that runs the same two checks on made-up sources and expects each to be caught. A missing
  `src/ai/map` folder is an empty list, not an error.
- [ ] **Step 3: Run them.** Expected: `hex.test.ts` FAILS (no module); `boundary.test.ts` passes on an empty tree.
- [ ] **Step 4: Implement `hex.ts`.** Odd rows are shifted right: `q = col − (row − (row & 1)) / 2`, `r = row`.
  `hexToPoint` is `x = size × √3 × (q + r / 2)`, `y = size × 1.5 × r`; `pointToHex` inverts it with cube rounding.
- [ ] **Step 5: Run the checks and commit** `map: hex math for the map career's grid, and a fence that keeps the map's rules pure`.

### Task 3: Config, streams, types, the test kit and the rules record

**Files:**
- Create: `src/map/types.ts`, `src/map/testKit.ts`, `src/map/config.test.ts`, `docs/map-career-rules.md`
- Modify: `src/engine/rng.ts` (the `STREAM` object), `src/config.ts`, `src/config.design.ts`

**Interfaces:**
- Produces: every type of the Shared contract; `STREAM.mapGen` 12, `mapTurnOrder` 13, `mapAction` 14, `mapCpu` 15,
  `mapStory` 16, `mapResearch` 17; `MAP_CAREER`; `MAP_DESIGN: MapRules` and `MAP_CAREER_DESIGN` in
  `config.design.ts`; in `testKit.ts`: `MAP_TEST: MapCareerConfig` (`{ ...CAREER_TEST, career: CAREER_RULES,
  sim: CAREER_DESIGN.sim, map: MAP_DESIGN }`) and `withMap(patch, base = MAP_TEST)`, which replaces whole blocks of
  `map` key by key one level deep (`withMap({ reach: { hqRadius: 1 } })` keeps the rest of `reach`).

- [ ] **Step 1: Write `config.test.ts`.**
  - `"MAP_CAREER without map is CAREER"`:
    `expect(Object.fromEntries(Object.entries(MAP_CAREER).filter(([key]) => key !== "map"))).toEqual(CAREER)`.
  - `"MAP_CAREER_DESIGN equals MAP_CAREER at the start"`: `expect(changedNumbers(MAP_CAREER_DESIGN, MAP_CAREER)).toEqual([])`.
    Comment it: Phase 2's first tuned number replaces this with a check that no key is on one side only.
  - `"the map block is plain data that survives a JSON round trip"`.
  - `"every stream id is unique, and the eleven old ones are unchanged"`: `expect(STREAM).toEqual({ eventRoll: 1,
    eventCard: 2, eventTarget: 3, hiringOrder: 4, poachOrder: 5, poach: 6, board: 7, cpuNoise: 8, names: 9,
    poachTarget: 10, entrant: 11, mapGen: 12, mapTurnOrder: 13, mapAction: 14, mapCpu: 15, mapStory: 16,
    mapResearch: 17 })`.
  - `"the city-type bag sums to the city count"`: 3 + 2 + 2 + 3 + 2 + 2 = 14 = `cities.count`.
  - `"every compute share names an era, and every era from 2022 has one"`: keys are exactly `winter-ai`, `agents`,
    `ambient`, the ids of `MAP_CAREER.career.eras` whose `firstYear >= compute.firstYear`.
  - `"B4's table"`: `cityTypes` equals the six rows of B4 (`consumerMetro` `{ demand: 3, rentFactor: 1,
    privateShare: 0, bonus: "none", factor: 1 }`, `techValley` `1.5, 1.5, 0.25, "productWork", 1.1`, `financeHub`
    `1.5, 1.5, 0, "valuation", 1.1`, `universityTown` `1, 0.5, 0.25, "research", 1.25`, `powerTown`
    `0.5, 0.5, 0, "compute", 0.6`, `offshoreHub` `0.5, 0.5, 0.5, "none", 1`).
  - `"withMap replaces one number and keeps the rest"`.
- [ ] **Step 2: Run it.** Expected: FAIL (no `MAP_CAREER`).
- [ ] **Step 3: Implement.** Append the six ids to `STREAM`. Add the config types and `MAP_CAREER = { ...CAREER,
  map: { … } }` to `src/config.ts` with B18's values, and `MAP_DESIGN` as a separate literal in
  `src/config.design.ts` with `MAP_CAREER_DESIGN = { ...CAREER, map: MAP_DESIGN }`. Write `types.ts` and `testKit.ts`.
- [ ] **Step 4: Write `docs/map-career-rules.md`.** Mirror `docs/career-rules.md`: an opening paragraph; "Order of a
  year" (B1's four phases, then the fourteen steps with the map's line under each from B1's table); "Rulings on
  open points" (this plan's fifteen, numbered); "Numbers added to B18" (the four above, with why); an empty
  "Tuning log" with the career's headings.
- [ ] **Step 5: Run the checks and commit** `map: the map career's config, stream ids, types and rules record`.

### Task 4: The generator

**Files:**
- Create: `src/map/generate.ts`, `src/map/cityNames.ts`, `src/map/generate.test.ts`

**Interfaces:**
- Consumes: `hex.ts`; `streamSeed`, `nextFloat01`, `nextIntInclusive` from `src/engine/rng.ts`; `STREAM.mapGen`.
- Produces: `generateMap`, `drawMap`, `demandFor`, `incumbentBranchCities`; `CITY_NAMES: Readonly<Record<CityType,
  readonly string[]>>`, at least 8 names per type, no name in two lists, none a real city.

- [ ] **Step 1: Write `generate.test.ts`.** Generate seeds 1 to 1,000 once, at the top of the file, on `MAP_TEST`;
  each test below loops over those maps and takes `60_000`.
  - `"14 cities, matching the bag"`.
  - `"each city is on land, off the outer ring and at least 5 hexes from every other"`: `terrain[tile] === 1`,
    column in `1..34`, row in `1..23`, pairwise `tileDistance >= 5`; `cityAt[city.tile] === city.id` and `-1` elsewhere.
  - `"city names are unique and come from their type's list"`.
  - `"terrain is a quarter water and 15% hills"`: exactly 225 tiles of terrain 0 and 135 of terrain 2.
  - `"demand is never negative, is 0 on water and sums to 1"`: within `1e-9`.
  - `"homes follow B3"`: `homes.length === 4`; `cities[homes[0]].type === "consumerMetro"`; the other three are
    distinct, none a consumer metro, none in `incumbentBranchCities(...)`, and every pair of the four homes is at
    least 6 hexes apart.
  - `"the kept map is the first try within the spread, or the fairest of 50"`: when `spread <= 0.10`, `drawMap(seed,
    k, config)` for every `k < tries` is `null` or has `spread > 0.10`, and `drawMap(seed, tries, config)` equals the
    kept map; otherwise `tries === 50` and no `drawMap(seed, k, config)` for `k` 1 to 50 has a lower spread.
  - `"the same seed gives the same map, and seeds 1 and 2 differ"`: `toEqual` on grid, cities and homes.
  - `"demandFor halves with each hex and stops after 3"`: one consumer metro on an all-land 9 × 9 grid: the demand at
    distances 0, 1, 2, 3 is in the ratio 1 : 0.5 : 0.25 : 0.125, and 0 at distance 4; a hills tile has half its
    land value.
  - `"incumbentBranchCities are the two nearest other cities, the lower id on a tie"`.
- [ ] **Step 2: Run it.** Expected: FAIL (no module).
- [ ] **Step 3: Implement.** One stream per try: `streamSeed(seed, attempt, STREAM.mapGen)`, drawn in a fixed order.
  - **Terrain.** Value noise: a lattice of random values every `grid.noiseCell` tiles, interpolated with
    `t × t × (3 − 2t)`. Rank the tiles by value, then index: the lowest `waterShare` are water, the highest
    `hillsShare` hills.
  - **Cities.** The bag as a list, shuffled; each is placed on a tile drawn from those still allowed (land, inside
    the margin, `minSpacing` from every city placed). None allowed: the try returns `null`.
  - **Demand.** `demandFor`: B3's rule, the falloff by repeated multiplication, then scaled to sum 1.
  - **Homes.** The Incumbent's: one of the consumer metros, by the stream. Then its branch cities. Then three
    startups' homes drawn in turn from the cities still allowed (not a consumer metro, not a branch city,
    `minHomeSpacing` from every home chosen). Fewer than three: `null`.
  - **Fairness.** B3's score and spread. `generateMap` keeps the first try with `spread <= maxSpread`, else the
    fairest of `homes.tries`; it throws only if every try was `null`.
- [ ] **Step 4: Run the checks.** Report the share of seeds 1 to 1,000 that fell back (`spread > 0.10`) and the time
  the test file took. Do not change a number to lower the share; report it.
- [ ] **Step 5: Commit** `map: the map generator: terrain, cities, demand, homes and the fairness check`.

### Task 5: The opening state

**Files:**
- Create: `src/map/reach.ts`, `src/map/fog.ts`, `src/map/setup.ts`, `src/map/setup.test.ts`
- Modify: `src/map/testKit.ts`

**Interfaces:**
- Consumes: Task 4; `createGame`; `splitByWeights`.
- Produces: `reach.ts` and `fog.ts` as in the Shared contract (Task 6 tests them further); `emptyBook`,
  `buildMapState`, `createMapCareer`; in the test kit `newMapCareer(seed = 1, config = MAP_TEST)` on `FOUR_SEATS`,
  and `handMap(spec, config = MAP_TEST)` where `spec` is `{ width, height, cities: { type, col, row }[], offices:
  { companyId, cityId, hq }[], water?: TileIndex[], hills?: TileIndex[] }`: an all-land grid unless told otherwise,
  demand from `demandFor`, the state from `buildMapState(createGame(FOUR_SEATS, config), …)`.

- [ ] **Step 1: Write `setup.test.ts`.**
  - `"without its map it is the career's opening state"`: `createMapCareer(setup, 7)` with `map` removed
    `toEqual(createGame(setup, MAP_CAREER))`, for `setup = newGameSetup(7, "Acme", "baseline")`.
  - `"the Incumbent has an HQ and two branches; each startup has an HQ"`: by archetype, over seeds 1 to 20 (the
    Incumbent's seat moves with the seed); every office has `openedTurn` 1; homes are `generateMap`'s.
  - `"the Incumbent's tile users sum to its 10K, all within its reach"`: `tileUsers[i]` sums to `company.users`, and
    is 0 wherever `presenceOf` is 0; every other company's row is all 0.
  - `"every tile within 4 hexes of a company's offices is seen, and its reach is in view"`: fog is 2 exactly where
    presence is above 0, at least 1 within `fog.startRadius` of any office, and 0 elsewhere.
  - `"orders are 0 until the year opens"`: `ordersLeft`, `actionsTaken` all 0; `open` false; `turnOrder` `[]`;
    `mover` 0; `campaigns` and `poached` empty; each book is `emptyBook(company)`; `generated` has the map's spread.
  - `"users are whole and conserved"`: `carryOverUsers === 0` and `tileCarry` all 0.
  - `"a setup without exactly one Incumbent and three startups is refused"`: throws
    `A map career needs one Incumbent and three startups.`
  - `"handMap builds what it is told"`: two cities, one HQ each for companies 0 and 3: offices, fog and tile users
    as above.
- [ ] **Step 2: Run it.** Expected: FAIL.
- [ ] **Step 3: Implement.** `presenceOf`: for each office, each tile within `officeRadius`, `presenceFalloff` to the
  distance by multiplication; keep the highest. `buildMapState` places starting users of any company that has
  users over its reach by `demand × presence` (ruling 7) and builds fog with `freshFog`. `createMapCareer` maps
  `homes[0]` to the Incumbent's seat and `homes[1..3]` to the other seats in seat order.
- [ ] **Step 4: Run the checks and commit** `map: a map career's opening state: homes, offices, starting users and fog`.

### Task 6: Fog, reach and the view

**Files:**
- Create: `src/map/view.ts`, `src/map/reach.test.ts`, `src/map/fog.test.ts`, `src/map/view.test.ts`
- Modify: `src/map/reach.ts`, `src/map/fog.ts` (whatever the tests below still need)

**Interfaces:**
- Consumes: Task 5; `viewFor` from `src/engine/view.ts`.
- Produces: `mapViewFor` as C2; the rest of `reach.ts` and `fog.ts`.

- [ ] **Step 1: Write the tests,** on `handMap` states (a 36 × 25 all-land grid, cities on row 12).
  - reach: `"presence is 0.7^d out to 3 hexes from an HQ and 2 from a branch"`: 1, 0.7, 0.49, 0.343 (`toBeCloseTo`
    12 places) then 0 at distance 4; a branch gives 1, 0.7, 0.49 then 0 at 3. `"presence is the highest over the
    company's offices"` where two reaches overlap. `"citiesInRange counts from any office"`. `"sharedCities"`.
    `"a bonus counts once however many offices give it"`: `bonusFactor(…, "valuation", …)` is 1.1 with two finance
    hub offices, and 1 with none.
  - fog: `"refreshView puts a new office's reach in view at once"`: add a branch to `map.offices`, call
    `refreshView`: its 19 tiles are 2. `"a closed office's tiles fall back to seen"`. `"a scout whose target is 9
    hexes from every office is blocked"` with `Too far: a scout reaches 8 hexes from an office.`; at 8 hexes it is
    not. `"a scout reveals exactly radius 3"`: the 37 tiles are at least 1, no other tile changes, and a tile in
    view stays 2. `"freshFog knows only the company's own offices"`.
  - view: `"never shows a city its company has not seen"`; `"shows rivals' offices only in seen cities, and its own
    always"`; `"shows rivals' tile users only on tiles in view, and its own in full"`; `"career is viewFor(state,
    id)"`; `"ordersLeft is the company's"`; `"does not hand out the state's own arrays"` (writing into the view's
    `fog` leaves the state's unchanged).
- [ ] **Step 2: Run them.** Expected: FAIL.
- [ ] **Step 3: Implement,** then run the checks and commit `map: fog, reach and what one company may see of the map`.

### Task 7: Opening a year, actions and money

**Files:**
- Create: `src/map/money.ts`, `src/map/actions.ts`, `src/map/year.ts`, `src/map/money.test.ts`,
  `src/map/actions.test.ts`, `src/map/startYear.test.ts`
- Modify: `src/map/testKit.ts`

**Interfaces:**
- Consumes: Tasks 5 and 6; `rulesForTurn`, `listingOf`, `listingEffects`, `listingBlocker`, `peopleCap`
  (`src/engine/career.ts`); `raiseBlocker` (`plan.ts`); `raiseAmount`, `valuationOf`, `poachChance`, `poachFloor`,
  `round6` (`formulas.ts`); `byHypeOrder` (`hiring.ts`); `isCpuKind`; `firstFloat`, `nextFloat01`, `streamSeed`.
- Produces: `money.ts`; `actionSeed`, `actionBlocker`, `applyAction`; `turnOrderOf`, `startYear`; in the test kit
  `opened(state, seed = 1, config = MAP_TEST)` (`startYear(...).state`), `act(state, id, action, seed = 1,
  config = MAP_TEST)` (`applyAction(...).state`), `endTurns(state, ids)`, and `withMapCompany(state, id, patch)`.

**What an action does** (B7), beside adding itself and its events to the mover's book and 1 to `actionsTaken`:

- `settings`: the book's `settings`. Nothing is checked until the year's end.
- `raise`: `valuation = valuationOf(users, hype, climateFor(state, id, config), rules)`, `amount =
  raiseAmount(valuation, percent)`; the company's cash rises by it, `founderEquity = round6(equity × (1 − p / 100))`,
  `investorSeats + 1`, `lastRaise = { turn, percent, amount }`; the book's `raise`.
- `goPublic`: `listingOf(company, climateFor(...), rules)` and `listingEffects(company, rules)`: cash, equity and
  seats at once, `career.listed = { turn, valuation, amount }`; the book's `listing`. Its hype waits for the year's end.
- `scout`: `scouted(...)`. `openOffice`: pays `openingCost`, adds the office with `openedTurn` the turn, then
  `refreshView`. `closeOffice`: removes it, the book's `closedBranches + 1`, drops that city's campaign, then
  `refreshView`. `campaign`: pays `campaignCost`, adds to `campaigns`.
- `poach`: pays `rules.poach.cost`; `chance = poachChance(company.hype, target.hype, rules)`; it works when
  `nextFloat01(actionSeed(seed, turn, id, actionsTaken[id])).value < chance`; the book's `poach`; `poached` gains
  the id. On success the target's `headcount − 1` at once and its book's `poachedOut + 1`.
- `endTurn`: the book's `cashAtEndTurn`, and `mover + 1`.
- Each order (`scout`, `openOffice`, `campaign`, `poach`) takes 1 from `ordersLeft`. Each cost comes off the cash and
  is added to the book's `paid` (`offices`, `campaigns` or `poaching`).

- [ ] **Step 1: Write `startYear.test.ts`.**
  - `"the player moves first, and rivals follow in hype order"`: with hype 30, 10, 20 on seats 1, 2, 3, the order is
    `[0, 1, 3, 2]`; equal hype is ordered by `firstFloat(seed, turn, STREAM.mapTurnOrder, id)`, lowest first.
  - `"a company that is out does not move"`, and a player who is out leaves the rivals alone in the order.
  - `"orders are 3 plus branches, at most 8"`: 3 with none, 5 for the Incumbent's two, 8 with six; 0 for a company out.
  - `"it opens the year"`: `open` true, `mover` 0, `actionsTaken` 0s, `campaigns` and `poached` empty, each book is
    `emptyBook` of the company as it stands.
  - `"it refuses a year already open, and a game that is over"` (throws).
- [ ] **Step 2: Write `money.test.ts`.** `"opening costs grow with each branch: a salary × 1, then 1.5, then 2"`;
  `"a campaign costs half a salary"`; `"a branch's rent is half a salary × its city's rent factor, and the HQ pays
  none"`; `"compute is 0 before 2022"`; `"compute is users × the standard price × the era's share, and × 0.6 with a
  power town office"` (on `MAP_CAREER_DESIGN`, a state dated to 2027: share 0.35); `"climateFor is the climate × 1.1
  with a finance hub office"`; `"offWork counts branches, branches closed this year and the person raising"`. Every
  amount is a whole number.
- [ ] **Step 3: Write `actions.test.ts`.** One test for each row of the block-reason table, asserting the exact
  reason and that `applyAction` throws that reason; and one for each effect above. Among them, by name:
  - `"an office 11 hexes away is blocked, and one 10 away opens"`; `"a second office in the same city is blocked"`.
  - `"an office that would leave nobody to work is blocked"`: a team of 3 with two branches.
  - `"a cost comes from cash in hand and never takes it below $0"`: cash `cost − 1` blocks, cash `cost` leaves $0.
  - `"a raise's cash pays for an office opened after it in the same turn"`.
  - `"a raise is at the opening valuation: cash in, equity and seats change, and it cannot be taken twice"`.
  - `"a company that raised cannot go public that year, nor a public one raise"` (ruling 1).
  - `"going public brings its cash, equity and seats at once"`: equal to `listingOf` and `listingEffects`.
  - `"a finance hub office raises at 1.1 times the valuation"` (ruling 3), rounded once.
  - `"a poach needs a shared city, and is allowed once a year"`; `"a poach rolls the same when replayed, and
    differently at another action index"`; `"a poach that works takes the person at once"`: the target's head count
    falls by 1, its book's `poachedOut` is 1, the poacher's head count is unchanged; `"a poach is paid for whether
    or not it works"`; `"no poach from a team under the floor, nor by a full campus"`.
  - `"closing a branch is free, refunds nothing, keeps its users and lapses its campaign"`; `"the HQ cannot close"`.
  - `"a campaign needs an office there, and one a city a year"`.
  - `"settings can be set as often as wanted and cost no order"`.
  - **(Review Focus 3)** `"with cash at $0 every order with a cost is blocked with its reason, while settings,
    scouting, closing an office, a raise and ending the turn still work"`.
  - **(Review Focus 8)** `"nothing can be done out of turn, before the year opens, by a company that is out, or
    once the game is over"`.
  - `"an action writes into no array it was given"`: the state before is deep-equal to a copy taken before.
- [ ] **Step 4: Run them.** Expected: FAIL.
- [ ] **Step 5: Implement,** then run the checks and commit `map: opening a year, the actions of a turn and what they cost`.

### Task 8: The tile market

**Files:**
- Create: `src/map/market.ts`, `src/map/market.test.ts`

**Interfaces:**
- Consumes: `splitByWeights` (`src/engine/formulas.ts`); `resolveMarket` (`src/engine/market.ts`) in tests only.
- Produces: `spreadByWeights`, `takeFromTiles`, `splitTileMarket` (C2). All three give `splitByWeights`' results:
  largest remainder, a tie to the lower index.

- [ ] **Step 1: Write `market.test.ts`.**
  - `"spreadByWeights hands out every unit in proportion"`: sums to the total; equals `splitByWeights(total,
    Array.from(weights))`; all 0 when no weight is positive.
  - `"churn comes off tiles in proportion, and never more than a tile holds"`: `takeFromTiles(users, n)` sums to
    `n`, each part at most that tile's users; `n` equal to the total empties every tile.
  - `"a lone company on a tile takes the tile's whole pool"`.
  - `"a tile is split by pull × presence"`: pulls 30 and 10 at presence 1 and 1 split 100 as 75 and 25; at presence
    0.5 for the first, 60 and 40.
  - `"a campaign's × 1.5 shifts a contested tile"`: pulls 10 and 10 with boost 1.5 on the first split 100 as 60 and 40.
  - `"users are conserved"`: `sum(pools) === sum(won) + unserved`, over 200 random-looking inputs built from
    `nextFloat01` chains.
  - **(Review Focus 5)** `"a tile nobody reaches adds to unserved"`; `"a company that is not launched (presence all
    0) wins nothing"`; `"one company left takes every tile it reaches"`; `"nothing is NaN with every pull 0 or every
    pool 0"`.
  - `"the anchor"`: with every company at presence 1 on every tile and boost 1, each company's total is within one
    user per tile of `resolveMarket`'s `won` for the same pulls and the same total pool, over 50 inputs on a 900-tile
    grid; on a one-tile grid it is exactly equal.
  - `"it writes into no array it was given"`.
- [ ] **Step 2: Run it.** Expected: FAIL.
- [ ] **Step 3: Implement,** then run the checks and commit `map: the tile market: pools split tile by tile by pull and presence`.

### Task 9: The year

**Files:**
- Create: `src/map/hiring.ts`, `src/map/hiring.test.ts`, `src/map/year.test.ts`, `src/map/year.parity.test.ts`
- Modify: `src/map/year.ts`, `src/map/testKit.ts`, `src/engine/resolveTurn.ts` (seven `export` keywords and one on
  `interface Desk`; reword the comment above `Desk` that says it is local to the file; nothing else)

**Interfaces:**
- Consumes: everything so far. From `resolveTurn.ts`, once exported: `Desk`, `reportOf(desk, rules)`,
  `failureOf(desk, mayFire, seed, turn, rules)`, `rescue(desk, reason, climate, rules)`, `best(desks, ...keys)`,
  `tickClimate(climate)`, `seatNewcomers(companies, coming, seed, config)`, `closedLog(state)`. Also
  `normalizePlanFor`, `defaultPlan`; `effectiveWork`, `departmentWork`, `qualityGain`, `nextQuality`, `pullOf`,
  `churnRate`, `newUsersForTurn`, `revenueOf`, `runwayOf`, `hiringCapacity`, `founderStake`, `clamp`, `round4`;
  `heldCeiling`, `marketTurn`, `hiresWithinCap`, `officeMove`, `withMoving`, `closingValuation`, `boardPaused`;
  `handOutCandidates`; `drawEvent`, `applyEvent`, `NEUTRAL_MODIFIERS`.
- Produces: `privateCandidates`, `hireByReach`, `endYear`, `resolveYear`; in the test kit `oneTileCareer(config)`
  (a 1 × 1 grid, one power town, all four HQs in it) and `playYear(state, actionsById, seed, config)`.

Read `resolveTurn.ts` by range, never whole: costs and hype 429 to 462, endings 464 to 494, closing the books 496
to 551, step 14 553 to 577, the log 579 to 595, `Desk` 70 to 122.

**The year's end, step by step.** For each company in the game, with `book` its year book, `opened = book.opened`
and `now` the company as it stands:

1. **Settings.** `normalizePlanFor` on a shadow of `now` whose head count is `max(0, now.headcount − offWork)` and
   whose cash is `book.cashAtEndTurn ?? now.cash`, with the book's settings as a plan with no raise, no poach and
   no listing (`null` settings: a `null` plan). Then stamp the resolved plan, keeping its key order:
   `raisePercent` the book's raise percent or 0, `poachTarget` the book's poach target or `null`, `goPublic` whether
   the book has a listing.
2. **The desk keeps the career's meanings:** `company` is `opened`; `payroll = opened.headcount − layoffs`; `raise`,
   `listing`, `poach` from the book; `equity` and `investorSeats` from `now`; `poachedIn` 1 for a poach that worked;
   `poachedOut` and `poachFee` (`paid.poaching`) from the book; `listingHype` the year's `listing.hype` when the
   book has a listing; `cash` starts at `now.cash`. The people who work are `payroll − poachedOut`.
3. **Steps 4 and 5.** As the career, on the people who work; Product work × `bonusFactor(…, "productWork", …)`.
   Catch-up reads rivals' `opened.quality`.
4. **Step 6.** Each launched company's churn is the career's count (`Math.min(users, Math.round(users × rate))`),
   taken off its tiles with `takeFromTiles`. New users: `Math.round(newUsersForTurn(…) × newUsersScale)`, spread by
   demand. Pools = new + churned + `tileCarry`. Presence is `presenceOf` for a launched company, else 0s; boost is
   `campaign.pull` on the tiles within the campaign office's radius, else 1. `desk.share = won ÷ the whole pool`.
5. **Step 7.** Nothing.
6. **Step 8.** Wanted hires as the career. `hireByReach(shared, bids)`: each company first takes
   `min(wanted, private)`; the private candidates left over join the shared pool; `handOutCandidates` hands out the
   rest. `picks` and `candidates` are the shared pool's.
7. **Steps 9 and 10.** Salaries are for the people who work. The career's cost lines in the career's key order,
   `withMoving`, then `total` gains rent (`rentOf`), compute (`computeOf` on the year's closing users) and the
   book's `paid.offices + paid.campaigns`. Cash = `now.cash` + revenue − (total − everything in `paid`). Hype as
   the career, the raise's and the listing's included. Valuation =
   `closingValuation(valuationOf(users, hype, climateFor(…), rules), now, listedThisYear, rules)`.
8. **Steps 11 to 13.** The career branch of `resolveTurn`: `failureOf`, `boardPaused(opened, turn)`,
   `rescue(desk, failure, climateFor(…), rules)`, the outcome with `best`.
9. **Closing the books.** Mirror lines 496 to 551 with `company = opened`. `lastCosts` leaves out the moving bill and
   everything in `paid` (ruling 8). A company that goes out loses its offices; its tile users move to `tileCarry`.
   `carryOverUsers` is the sum of `tileCarry`: unserved users are not carried.
10. **Step 14.** `seatNewcomers`; each newcomer gets an HQ in the non-metro city with the fewest offices (the lower id
    on a tie), `freshFog`, no tile users and an empty book. Then `drawEvent`, `tickClimate`, `applyEvent` as the
    career. Users a card took, seen as `company.users` below its tile users' sum, come off its tiles with
    `takeFromTiles` and join `tileCarry`.
11. **The state.** The career's keys in the career's order, then `map`: `open` false, `turnOrder` `[]`, `mover` 0,
    `ordersLeft` and `actionsTaken` 0s, `campaigns` and `poached` empty, a fresh book per company. On the last turn
    the state keeps its turn, as the career does.
12. **The log.** `career` is built as lines 579 to 595; `map` as the Shared contract.

`endYear` throws unless the year is open and every mover has ended its turn. `resolveYear` on a finished game
returns the state and `{ career: closedLog(state), map: an empty MapLog }`; otherwise it opens the year, applies
each mover's list in turn order, ends each turn itself (ruling 14), and ends the year.

- [ ] **Step 1: Export the helpers.** Add the eight `export` keywords. Run
  `npx vitest run src/sim/raceGolden.test.ts src/sim/careerGolden.test.ts`. Expected: PASS.
  `git diff --stat src/engine/resolveTurn.ts` shows one file with about nine changed lines.
- [ ] **Step 2: Write `year.parity.test.ts`.** Config: `MAP_CAREER_DESIGN` with `compute.firstYear` 9999. For seeds 1
  to 100 (`60_000`): a career from `createGame(setup, config)` and a map career from `oneTileCareer` on the same
  setup. Each year, `plans = choosePlans(careerState, seed, config)` with every `poachTarget` set to `null`;
  `resolveTurn` plays them; `resolveYear` plays them as actions (`raise` or `goPublic` if the plan has one, then
  `settings`). Require `JSON.stringify(log.career)` equal to the career's log, the state without `map` equal to the
  career's state, `log.map.unserved === 0`, and each company's tile users summing to its users. A seed stops at
  the first year in which no company has pull; at least 90 of the 100 must reach 2038. Name:
  `"on a one-tile map with no map effects, every year is the career's year"`.
- [ ] **Step 3: Write `hiring.test.ts`.** `"an office in a city with a private share gives round(share × the year's
  candidates)"` (0.25 × 2 → 1, 0.5 × 2 → 1, 0.25 × 10 → 3, 0 → 0, summed over offices); `"private candidates go to
  their company first"`; `"it hires no more than it wants"`; `"spare private candidates join the shared pool"`;
  `"with no private candidates it is handOutCandidates"`.
- [ ] **Step 4: Write `year.test.ts`,** on `handMap` and `oneTileCareer` states.
  - `"a rival's view includes the office the player opened this year"`: after the player's `openOffice`, in a seen
    city, `mapViewFor(state, rival).offices` has it.
  - `"branch staff do no work"`: the same company with and without a branch: `work.effective` is that of one person
    fewer in the split, salaries are the same, and the split sums to `headcount − branches`.
  - `"rent, compute from 2022 and the turn's one-off costs are in the year's costs"`: `costs.total` equals the
    career's lines plus `log.map.rent[i] + log.map.compute[i] + log.map.orders[i]`; cash falls by the total less
    what was already paid; nothing is paid twice.
  - `"a power town office makes compute × 0.6"`; `"compute is 0 in 2021"`.
  - `"marketing is cut to the cash in hand at End Turn, rounded down to the step"`, with the career's note.
  - `"private candidates go to their company first, and spare ones join the shared pool"`: `log.map.privateHires`.
  - `"a tech valley office makes Product work × 1.1"`; `"a finance hub office makes the closing valuation × 1.1"`.
  - `"a raise taken this turn takes one person off work, adds its hype and shows in the report"`.
  - `"a campaign's tiles are won at 1.5 times the pull"`.
  - **(Review Focus 2)** `"a player poached after setting the split ends the year with the split refitted and the
    career's note"`: the report's notes include `Team split refitted to N people.`, salaries are for `N` workers
    plus branch staff, the report's head count has `poachedOut` 1, and the poacher's `poachedIn` 1 with the person
    on its team next year.
  - **(Review Focus 1)** `"a newcomer starts with only its HQ, no tile users, fresh fog and an empty book"`: a rival
    out since two years: after the year its seat has one office (an HQ, `openedTurn` the coming turn) in the
    non-metro city with the fewest offices, `tileUsers` all 0, fog as `freshFog`, and the old company's offices gone.
  - `"a company that goes out leaves the map"`: no offices; its tile users are in `tileCarry`; `carryOverUsers`
    equals the sum of `tileCarry`.
  - **(Review Focus 6)** `"a team smaller than its branches need works nobody and throws nothing"`.
  - **(Review Focus 7)** `"users a card takes come off the company's tiles and wait there"`: with a dated card that
    takes a tenth of one company's users, tile users sum to `company.users` after the year, and `tileCarry` holds
    the rest on the same tiles.
  - **(Review Focus 5)** `"with no company launched anywhere every pool is unserved, and nothing is NaN"`.
  - `"users are conserved across a year"`: users before + new users = users after + unserved, counting `tileCarry`.
  - `"a branch closed this year pays no rent and its person does no work"` (ruling 5).
  - `"last year's costs leave out the moving bill and the one-off costs"` (ruling 8).
  - `"endYear refuses a year that is not open, or with a mover still to move"`.
  - `"resolveYear ends each turn itself, and plays a null list as last year's settings"`.
  - `"the last year gives the outcome, and the year after it nothing happens"`.
  - `"the log names each company's actions and events"`, and turn 1's log has `generated`.
- [ ] **Step 5: Run them.** Expected: FAIL (no `endYear`).
- [ ] **Step 6: Implement** `hiring.ts`, `endYear` and `resolveYear`. The parity test is the guide: build the
  career's part first and make it pass, then the map's parts.
- [ ] **Step 7: Add the year's lines to `docs/map-career-rules.md`** under each step of "Order of a year", and any
  ruling this task had to make.
- [ ] **Step 8: Run the checks and commit** `map: a year resolves through the career's fourteen steps, with the market split tile by tile`.

### Task 10: Bots

**Files:**
- Create: `src/ai/map/companyLayer.ts`, `src/ai/map/mapLayer.ts`, `src/ai/map/takeTurn.ts`,
  `src/ai/map/takeTurn.test.ts`, `src/ai/map/mapLayer.test.ts`

**Interfaces:**
- Consumes: `chooseCpuPlan(view, kind, seed, config)`, `baselinePlan(view, config)` (always pass the config: they
  default to the race's), `viewFor`, `mapViewFor`, `companyRunway`, `refitAllocation`, the map engine.
- Produces: `companyActions`, `expandChoice`, `scoutChoice`, `takeRivalTurn`, `takeBaselineTurn` (C2).

**A turn.** Ask the planner once, on the state as the move begins. Apply the plan's raise or listing if
`actionBlocker` allows it. Then orders, one at a time while any are left: a rival takes `expandChoice` until it
gives `null`; the baseline takes `expandChoice`, else `scoutChoice`, until both give `null`. Then `settings`: the
plan's marketing, price, layoffs and hire limit, with its split refitted by `refitAllocation` to `headcount −
layoffs − offWork`. Then `endTurn`. The returned `actions` include the `endTurn`. The plan's poach target is not
used in Phase 1.

**What a bot may read.** Its own company in full; rivals and offices only through `mapViewFor`; demand only on tiles
its fog has seen.

- `expandChoice`: among seen cities within `offices.expansionRange` where `actionBlocker` allows an office, the best
  score above 0, or `null`. A rival scores by ruling 15, with noise `rules.cpu.noise × (draw − 0.5)` as a share of
  the score, one `nextFloat01` draw per candidate in city-id order from `streamSeed(seed, turn, STREAM.mapCpu, id)`
  advanced by the orders already taken; it never passes `cpu.personalities[kind].maxBranches`, nor leaves less
  runway than `minRunway`. The baseline scores by demand newly reached alone and needs `baseline.minRunway`.
  Runway after an order = (cash − cost) ÷ (last year's costs − last year's revenue + the new branch's rent), no
  limit when that burn is 0 or less; before a first year the burn is the payroll.
- `scoutChoice`: when `baseline.scouts`, a scout of the tile within `fog.scoutRange` of an office nearest to the
  nearest unexplored tile, if it would reveal at least one tile; else `null`.

- [ ] **Step 1: Write the tests.**
  - `"a turn ends with endTurn, and every action it returns was legal"`: replaying `actions` through `applyAction`
    from the same state gives the same state.
  - `"the baseline opens an office in the seen city in range with the most demand newly reached"`, and
    `"… not when under 3 years of runway would be left"`, then `"it scouts instead, toward the nearest unexplored tile"`.
  - `"a rival only expands"`: no `scout`, `campaign` or `poach` in 20 seeds × 10 years.
  - `"a Bootstrapper never has more than 3 branches"`; `"no order leaves a rival under its minimum runway"`.
  - `"the split fits the people available after its orders"`: the year's report has no `Team split refitted` note
    for a bot that opened a branch.
  - `"a raise comes before the orders it pays for"`.
  - `"a bot's choice does not change when a city it has not seen changes"` (fog is respected).
  - `"the same state and seed give the same turn"`.
- [ ] **Step 2: Run them.** Expected: FAIL.
- [ ] **Step 3: Implement,** then run the checks and commit `ai: first-cut map bots: the career's planners as the company layer, and a map layer that expands`.

### Task 11: Replay

**Files:**
- Create: `src/map/replay.ts`, `src/map/replay.test.ts`, `src/map/index.ts`, `src/sim/runMap.ts` (`playMapCareer` only)

**Interfaces:**
- Consumes: Tasks 9 and 10; `newGameSetup(seed, "Baseline", "baseline")`.
- Produces: `replayMapCareer` (C2); `playMapCareer`; `src/map/index.ts` exporting every public name of `src/map`.

- [ ] **Step 1: Write `replay.test.ts`.**
  - `"200 careers played by the bots replay from their records to identical states and logs"` (`120_000`):
    `playMapCareer(seed, MAP_CAREER_DESIGN)` for seeds 1 to 200; `replayMapCareer(record, …)` gives `toEqual` state
    and logs. Add one assertion that a changed `Uint32Array` element fails `toEqual`, so the comparison is known
    to look inside typed arrays.
  - `"resolveYear gives the same year as stepping through it"`: 5 seeds, every year.
  - **(Review Focus 4)** `"a year stopped after any mover and resumed ends identically"`: for 5 seeds and years 1, 10
    and 30, stop after each mover in turn, pass the state through `structuredClone`, let the remaining movers take
    their turns with `takeRivalTurn`, end the year: the state and log equal the uninterrupted year's.
  - `"a replay stops where the game ended, even if more years follow"`.
- [ ] **Step 2: Run it.** Expected: FAIL.
- [ ] **Step 3: Implement,** then run the checks. Report how long `npm test` takes now and how long this file takes.
- [ ] **Step 4: Commit** `map: a map career replays exactly from its setup, seed and actions`.

### Task 12: The simulator, first cut

**Files:**
- Create: `src/sim/mapReport.ts`, `src/sim/runMap.test.ts`
- Modify: `src/sim/runMap.ts`, `src/sim/runCareer.ts` (add `export` to `freshStory`, `stillIn`, `stakeOf`,
  `leaderOf`, `snapshotOf`, `idleRivals` and the `Story` type; nothing else), `src/sim/args.ts`,
  `src/sim/args.career.test.ts` (the one pinned error message), `scripts/sim.ts`, `package.json`, `README.md`

**Interfaces:**
- Consumes: Task 11; `summarizeCareers`, `checkCareerTargets(summary, targets, leaderYear)`, `formatCareerReport`
  (`src/sim/careerReport.ts`); `changedNumbers`, `formatChanges`; `applyOverrides`.
- Produces: `runMapCareer`, `runMapBatch`; `formatMapReport(careers: readonly SimMapCareer[], config:
  MapCareerConfig): string`; `SimArgs.mode?: "career" | "map"`; `"sim:map": "tsx scripts/sim.ts mode=map"`.

- [ ] **Step 1: Write the tests.**
  - `args.career.test.ts`: change the expected message to `mode=campaign is not a mode: use mode=race, mode=career
    or mode=map`; add `"mode=map asks for the map career"`.
  - `runMap.test.ts`: `"a batch is a pure function of its seeds"` (3 careers twice, `toEqual`); `"a map career
    records what a career records"` (the `SimCareer` fields are filled: a winner or a wipeout, four first
    companies, checkpoints for each checkpoint year); `"it records the map's facts"` (`fallback`, `spread`,
    `unserved`, `privateHires`, branches by checkpoint year and seat); `"the report names the five targets, the
    fairness fallback and the target not yet measured"`: `formatMapReport` of 6 careers contains `Targets`, a line
    with `fairness fallback`, and `not measured until Phase 2`.
- [ ] **Step 2: Run them.** Expected: FAIL.
- [ ] **Step 3: Implement.** `runMapCareer` keeps the career's record with `runCareer.ts`'s helpers, read off
  `log.career`. `formatMapReport` prints the career's report for the bot's batch (targets from `config.map.sim`,
  with `{ ...config, sim: config.map.sim }` where the career's report reads `config.sim`), then a "The map" section:
  the share of seeds that needed the fairness fallback, median branches by style at each checkpoint year, median
  unserved users and private hires per career, and `Never-expands pilot: not measured until Phase 2`. In
  `scripts/sim.ts`, `mode=map` runs one batch on `MAP_CAREER` with the run's overrides, prints the report, the seed
  range with the batch's time, and `formatChanges(changedNumbers(MAP_CAREER_DESIGN, MAP_CAREER))`. Update `USAGE`,
  the script's header comment and the README's command table with `npm run sim:map`.
- [ ] **Step 4: Run it for real.** `npx tsx scripts/sim.ts mode=map games=20` prints a report. Then `npm run sim:map`
  (1,000 careers): report its time and its output.
- [ ] **Step 5: Run the checks and commit** `sim: mode=map plays map careers headless and prints a first report`.

## Done when

Run each and keep its output for the owner:

```bash
npm test
diff <(npm run -s sim | sed -E 's/[0-9]+\.[0-9]s/Xs/g') \
     <(sed -E 's/[0-9]+\.[0-9]s/Xs/g' docs/superpowers/plans/2026-11-30-map-career-phase-1-baseline/sim.txt)
diff <(npm run -s sim:career | sed -E 's/[0-9]+\.[0-9]s/Xs/g') \
     <(sed -E 's/[0-9]+\.[0-9]s/Xs/g' docs/superpowers/plans/2026-11-30-map-career-phase-1-baseline/sim-career.txt)
npm run sim:map
```

Expected: every test passes, both golden tests included; the two `diff`s print nothing; `sim:map` plays 1,000 careers
and prints a report, whose targets may still fail.
