# Dev teams — the planner's detailed design (input to the task plan)

Source: a read-only planning pass over branch map-career, 4 Dec 2026, after the owner's decision 10. The owner approved the summary plan on 4 Dec 2026 (its text is folded into the master plan's decision 10 and B20 by Task 0). This file holds the detail behind it. Line numbers were verified by the planner but may drift; re-check before citing.

## 0. Changes to the starting design, and why
1. **One switch: `map.units.cap.max`.** It is 4 in `MAP_CAREER` and **0 in `MAP_DESIGN`**. `MAP_TEST` is `MAP_DESIGN` (`src/map/testKit.ts:23`), so every existing rule, bot and pilot test plays with no unit and passes unedited. That includes the seed-8 pins in `src/ai/map/takeTurn.test.ts:356-429` (on `MAP_CAREER_DESIGN`), the action-kind whitelist at `takeTurn.test.ts:214`, and `src/ai/map/mapLayer.test.ts:597,607`. New tests switch units on through `TEAMS = withMap({ units: { cap: { base: 1, perBranch: 1, max: 4 } } })`. The switch has to be a number: `src/sim/overrides.ts:81` refuses booleans. `set=map.units.cap.max=0` therefore replays the game as it was before units.
2. **No per-era work table.** Price and upkeep follow the era's salary, and the era's `quality.gainPerWork` (9, then 11, 12, 18) already scales what a unit of work buys. A fixed work of 1.0 equals one to three product people in a 3–7 person startup, and about 2% of a 100-person Incumbent's work. A `workByEra` table stays a tuning hook only if teams fade after 2010.
3. **Price 0.5 × salary, upkeep 1 × salary a year.** The startups' crisis is cash in 1992–93, so the first year has to stay cheap.
4. **Moves are a yearly pool of 3,** spent over one or more free moves. A team can move in the year it is hired.
5. **A team walks only on ground its company has seen.** Otherwise move costs would leak the terrain under the fog.
6. **Sight puts tiles in view (fog 2), not just seen,** so rival units inside a team's sight show up.
7. **`YearBook` is unchanged.** The hire price is read from this year's `unitHired` events in the book. `MapLog.units?` and `MapProjection.units?` are optional blocks, present only when units existed. Tests asserting exact shapes stay valid: `src/map/setup.test.ts:128`; `src/map/actions.test.ts:391,439,457,525`; `src/map/year.test.ts:646`; `src/map/project.test.ts:86,121,152,802`. Also keeps the v1 save migration to one line.
8. **Team orders get their own `teams` group in `OrdersView`.** `src/ui/map/mapOrders.test.ts:16-25` pins the keys of the "Here" group.
9. **Units are not pickable.** Drawn low at the front of their tile, so the ground picker finds their tile. `hexPicking`, `hoverTiles` and the hover points in `map-check` stay valid.
10. **The bots draw no noise for units.** The `mapCpu` stream is untouched when no unit exists.

## 1. Rules (`src/map/units.ts`, new; pure)
**Model** (`src/map/types.ts`):
- `UnitKind = "devTeam"`.
- `MapUnit { kind, companyId, number, tile, hiredTurn, movesLeft }`. `number` = the company's lowest free number from 1 ("Dev team 2").
- `MapState.units: readonly MapUnit[]`, sorted by company id, then number. `buildMapState` starts it as `[]`.
- `MapCompanyView.units`: own units, plus rivals' units on tiles with fog 2.

**Actions:**
| Action | Orders | One-off cost | Blocked when (in this order) |
|---|---|---|---|
| `{kind:"hireUnit", unitKind:"devTeam", cityId}` | 1 (added to `ORDER_KINDS`) | `unitPrice` | "No orders left this year." · "Dev teams are not part of this game." (cap.max 0) · "That city has not been seen." · "A dev team is hired at one of the company's own offices." · "No room for another dev team: N at most with B branches." · then the cost check |
| `{kind:"moveUnit", unit, tile}` | 0 | 0 | "No such dev team." · "No such tile." · "Dev team N is already there." · "That ground has not been seen." · "A dev team cannot walk on water." · "No way there over ground the company has seen." · "Too far this year: it takes K moves and Dev team N has M left." |
| `{kind:"disbandUnit", unit}` | 0 | 0 | "No such dev team." |
(The generic checks of `actionBlocker` — game over, year not open, company out, not this company's move — come first, as for every action. Verify where "No orders left this year." is produced today and reuse it.)

**Effects** (`effectOf`, `src/map/actions.ts:206`):
- Hire: cash minus the price, paid through `withCompany` with no `paid` line. Unit appears on the city's tile with full moves. Then `refreshView`. Event `unitHired {unit, unitKind, cityId, cost}`.
- Move: tile changes, `movesLeft` drops by the path cost. Then `refreshView`. Event `unitMoved {unit, from, to, moves}`.
- Disband: unit removed. Then `refreshView`. Event `unitDisbanded {unit, tile}`.
`costOf` returns `unitPrice` for a hire and 0 for the other two.

**Walking:** `walkCosts(map, companyId, from, budget, config) → { cost: Int32Array (-1 = not reached), prev: Int32Array }`.
- Dial's bucket queue with integer step costs: entering land costs 1, entering hills costs `hillsCost`. Water and unexplored (fog 0 for that company) tiles are never entered.
- Tiles settled one cost bucket at a time, ascending tile index within a bucket, relaxing neighbours in `neighbourTiles` order. `prev` changes only on strict improvement.
- Only +, comparisons and integers: no `Math.pow`, and no forbidden word even in comments (the boundary test reads plain text).
- Rules use only `cost`; `prev` exists for the bots' step.
- Other teams and cities never block. No stacking limit.

**Sight:** `inView(fog, mask)` takes a mask: presence > 0, or within `units.sight` of one of the company's own units. `freshFog` and `refreshView` build that mask. With no units the mask equals today's presence test.

**Work:** `unitWork(map, companyId, config, view?)` = Σ over the company's units of `devTeam.work × talent(tile) × crowding[min(n, len) - 1]`.
- `talent(tile)` = the city type's value on a city tile, else `openGround`.
- `n` = units of every company on that tile. With `view` (the projection), `n` counts only units that company can see.
- Added after the tech-valley factor: `departmentWork(..) × bonusFactor(..) + unitWork(..)` at `year.ts:189` and `project.ts:225`. The catch-up multiplier applies to it.
- A team is not one of the company's people: no salary, never off work, not counted for the office ladder or hiring.

**Year seams:**
- `startYear` resets every unit's `movesLeft`.
- `closeAccounts` (`year.ts:335`): `MapCosts` gains `upkeep` (units held as the year ends × upkeep) and `hired` (sum of this year's `unitHired` costs). Both go into the total. Cash pays `total − orders − hired − paid.poaching`.
- `closeBooks` (`year.ts:387`) also subtracts `hired` from last year's costs. Upkeep stays in them, like rent.
- At the year's close, a company that goes out loses its units. A newcomer has none.
- The map log gains `units: { work, upkeep, hired }` by company, only when any company held or hired a unit.
- `projectYear` mirrors all of the above: work, upkeep, `hired` taken out of `unpaid`, and the `units` block.
- `orderRunway` (`src/ai/map/mapLayer.ts:50`) adds the upkeep of units hired this year to the burn. A hire passes its price as `cost` and its upkeep as `rent`.

**Starting numbers** (all tunable):
| Number | Start | Reason |
|---|---|---|
| `units.cap` base / perBranch / max | 1 / 1 / 4 (design: max 0) | one team from day one |
| `units.moves`, `units.hillsCost` | 3, 2 | a neighbouring city (≥5 apart) about every two years |
| `units.sight` | 2 | less than a scout's radius 3 |
| `devTeam.priceSalaryYears`, `upkeepSalaryYears` | 0.5, 1 | half a branch's opening cost; a salary a year |
| `devTeam.work` | 1.0 | one product person ≈ 0.9 in a team of 3 |
| `devTeam.talent` | techValley 2, universityTown 1.5, offshoreHub 1.25, consumerMetro 1, financeHub 1, powerTown 0.75; `openGround` 0.5 | |
| `devTeam.crowding` | 1, 0.75, 0.6, 0.5 | two teams in a tech valley each do a university town's work |

**Spec text** (`docs/superpowers/plans/2026-11-30-map-career.md`):
- A1: decision 10 (4 Dec 2026): 10.1 walking units, 10.2 product work only, 10.3 rivals hire and move them from 1990, 10.4 units first, then tuning.
- A2 #5: marked superseded by decision 10; scouting and offices stay ranged orders.
- New B20 "Dev teams": model, rules and numbers above.
- B1: moves reset at the year's open; step 4 adds unit work; step 9 upkeep and the one-off hire price; step 12 removes units of a company that goes out; step 14 newcomers have none.
- B5: "in view" includes a unit's sight. B7: the three rows. B10: upkeep and hire price. B14: the bots' unit step and rows "Most dev teams 2 / 2 / 1". B16: version 2 saves; v1 migrated. B17: panels and 3D. B18: `map.units` lines and knobs. B19: units are Core. C1/C2: new files and contract types. C3: "Phase 4b: Units" ahead of Phase 2 Task 5. C4: 11 meshes, 19 draw calls at rest, 23 at most.
- D2: "Where a unit stands decides its advantage" (GameGene judgement, https://gamegene.app/en/joseki/make-position-matter); upkeep alone only delays spam, so the cap does the stopping (GameGene record of Soren Johnson's account, https://gamegene.app/en/library/records/claims/fb70e4f2-df0d-4d15-aa63-6cf89e7ff088).

**Rulings 31–40** (`docs/map-career-rules.md`):
- 31 hiring and the cap (a company keeps teams above its cap after closing branches)
- 32 movement, ground, costs and the reset
- 33 work and crowding, read at the year's end, counting every company
- 34 money: upkeep for units held at the year's end (a team disbanded this year pays none, like ruling 5); the price is a one-off cost under ruling 8
- 35 sight, and rival units seen only in view; the projection counts the units in view (extends ruling 23)
- 36 going out and newcomers
- 37 the bots' unit step (extends ruling 25)
- 38 baseline, pilots and the 7th target (extends ruling 29)
- 39 save v2 migration
- 40 the optional `units` block in the log
New entries in "Numbers added": `units.*`, `maxTeams`, `teamDisbandRunway`, `baseline.maxTeams`, `baseline.teamRunway`, `neverHiresShare`.

## 2. Bots (`src/ai/map/unitLayer.ts`, new)
- `UnitPolicy { most, runway: number|null, disbandBelow: number|null }`, built by `unitPolicyOf(state, id, config)`. A rival: `{ most: style.maxTeams, runway: style.minRunway, disbandBelow: cpu.teamDisbandRunway }`. Player's seat: `{ most: baseline.maxTeams, runway: baseline.teamRunway, disbandBelow: cpu.teamDisbandRunway }`.
- `botTurn` (`src/ai/map/takeTurn.ts:27`) gains a 6th parameter `units = unitPolicyOf(..)`. Three separate passes after the poach and before the `nextOrder` loop (separate passes cannot cycle):
  1. Disband: while `orderRunway(.., 0, 0)` is not null and below `disbandBelow`, disband the highest-numbered unit.
  2. Hire: while unit count < `min(most, unitCap)`, the hire is legal, and `leavesRunway(orderRunway(.., price, upkeep), runway)` holds: hire in the office city where a new team would work best as seen (lowest id on a tie).
  3. Move: each unit with full moves (one walk a year), by number.
- Move target: among "stay" and the seen cities reachable over seen ground, maximise `(yearsLeft − walkYears) × work(c) + walkYears × openGround`, `walkYears = ceil(cost / moves)`, `work(c)` counting units in view. Ties: stay, then shorter walk, then lower city id. The step follows `prev` back from the target to the first tile whose cost is within `movesLeft`.
- Determinism: pure function of the state; no draws.
- Knobs: `maxTeams` blitzscaler 2, bootstrapper 2, incumbent 1; `cpu.teamDisbandRunway` 0.5; `baseline.maxTeams` 2, `baseline.teamRunway` 1.5 (the bot's office gate of 3 years would keep it from its first team in 1990).
- Pilots (`src/sim/mapPilots.ts`): "Never hires dev teams" (baseline with `most: 0`); "Hires dev teams whenever it can" (`most` = cap, no runway check, no disbanding; a loophole pilot). Never-expands keeps the baseline's teams (ruling 29 amended), so the 6th target still measures offices.
- 7th target: `sim.targets.neverHiresShare: [0.4, 0.8]` — the never-hires pilot's win share between 0.4 and 0.8 of the bot's, decided on 5,000 careers like the flags. `checkMapTargets(.., neverHires?)` returns 6 checks when called with 3 arguments. `MapPilotRuns.neverHires?`: no line printed when absent. `scripts/sim.ts` runs the two unit pilots only when `units.cap.max > 0`, and counts its batches in words.
- Report: a "Dev teams as the year closes" block (median teams, share with a team, median unit work), printed between "Branches" and "Wins by the type of the home city", only if any team was hired. `src/sim/mapReport.test.ts:98` slices the lines after "Wins", so the block cannot go after it.

## 3. Save and state
- `MAP_SAVE_VERSION = 2`. `parseMapSave` turns a v1 record into `{ ...value, version: 2, state: { ...state, map: { ...map, units: [] } } }`, then runs the usual checks. It imports nothing from the rules (it ships in the first screen's bundle).
- `mapShapeOk` also checks each unit: an array of records, `companyId` in range, `number` a whole number ≥ 1 and unique per company, `tile` in range and on land, `movesLeft` a whole number ≥ 0.
- v1 books and logs need nothing. `lastLog.map.units` is optional.
- The probe in `scripts/map-career-check.mjs:849-850` (a version 99 save, and a malformed v1 save) still holds: the malformed v1 save is refused after migration.
- A migrated career plays on under the new rules, so rivals may hire units in its current year. Recorded v1 years hold no unit actions and replay identically.
- Units are plain objects: the worker's structured clone and IndexedDB are fine.

## 4. Screens (`src/ui/map`)
- Orders, `ordersView().teams`: summary "N of M dev teams · $X a year"; one row per own unit (place, talent × crowding as seen, moves left, a "Show" button that calls `pickTile`); for the selected tile: "Hire a dev team here" (asks first, showing price and upkeep), "Move Dev team N here (k of m moves)" (free, no question; for each own unit, blocked with the rules' reason when it cannot go), "Disband Dev team N" (asks first). Shown in `OrdersPanel.tsx` as a "Dev teams" group; empty when cap.max is 0.
- City panel (`tileView`/`cityView`): units here (yours by number, rivals in view by name and count), and "A dev team here works at ×2 (tech valley)".
- Words: `takenWords` "Hired Dev team 2 in X", "Moved Dev team 1", "Disbanded Dev team 1"; `mapYearView`/`MapYearLines`: hire and disband lines, figures "Dev teams hired", "Dev team upkeep", "Dev teams did 2.5 of your 4.3 Product work" (from `CompanyReport.work.product`); `beatLines`: "Zipp hired a dev team in X." only if the city's tile is in view; a move only if it ends in view.
- Help (`mapHelp`, from config only): a "Dev teams" section with no "turn", "quarter" or "sound". The one existing test edit: `MAP_SECTIONS` in `src/ui/map/mapHelp.test.ts:7`.
- Tour: one sentence added to the "office" step's text; no new step, so `mapTour.test.ts` is untouched.
- Probe (`mapProbe.ts`): `units()`, `hireable()`, `reachable(n)`, `sceneUnits()`, `inView(tile)`, `hiddenRivalUnits()`.

## 5. 3D
- Scene: `MapScene.units: { seat, tile, count, slot }[]`, one per tile and seat with any unit in the player's view, slot by seat rank; also `reach: Uint8Array | null`. `mapSceneFor` takes an optional `reach` list from the screen. The screen keeps a "focused unit", set when the selected tile holds one of the player's units with moves left, and computes that unit's reachable tiles. `sameMapScene` compares both new fields. `handScene` (`src/world/map/testKit.ts`) defaults to `units: []`.
- Piece: `unitGeometry()` = `bakeModel("map:unit")`, a small van or rover, white so the instance colour tints it, at most `UNIT_TOP` 0.14 tall. `UNIT_SLOTS`: four places in the front half of the tile, about 0.34 from the centre, clear of `CITY_RADIUS` and the banners' feet, with every column point minus `ISO_LEAN × height` still inside its own hex (hence no picking column). Drawn as the instanced mesh `map:units`, casting shadows, created only when first needed (as the banners are).
- Draw calls: at most 11 meshes; at rest on "high", 17 → 19; worst case 21 → 23; ceiling 100 unchanged.
- Reach outline: worth it; no draw call: `tileColour(.., reach)` brightens reachable tiles through the instance colours.
- Hover label: optional, e.g. "X · 2 dev teams".

## 6. Tasks (one commit each; new behaviour gets new `*.units.test.ts` files)
0. Baselines and spec (the approved plan's Task 0).
1. Config, state shape and save: `src/config.ts`, `src/config.design.ts` (`UnitRules`, knobs), `src/map/types.ts`, `src/map/setup.ts`, `src/map/view.ts`, `src/map/index.ts`, `src/map/testKit.ts` (`TEAMS`), `src/state/mapSave.ts`. Tests: design cap 0 vs shipped 4 with every other unit number equal; a talent for every city type; crowding non-increasing and starting at 1; v1 migration; malformed and v3 saves refused; unit shape checks; round trip with units.
2. `units.ts` math: `walkCosts` (hills, water, unexplored ground, budget, deterministic `prev`), reach, sight mask, talent, crowding, cap, prices. `src/map/units.test.ts`.
3. Actions and fog: `src/map/actions.ts`, `src/map/fog.ts`, `startYear`. Tests: every blocker in order; effects and events; orders used; lowest free number; sight in and out of view; moves reset; with cash at 0 a hire is blocked while move and disband still work.
4. Year and projection: `src/map/year.ts`, `src/map/project.ts`, `orderRunway`. Tests: work by end position with crowding across companies; upkeep in last year's costs; price paid once and kept out of them; a disbanded unit pays nothing; going out loses units; newcomers have none; log block only with units; projection equals the year for a company with units; `units.fuzz.test.ts` and `units.replay.test.ts` (stop and resume after any mover).
5. Bots: `unitLayer.ts`, `takeTurn.ts`. Tests: who hires in 1990 (Blitzscaler and Incumbent yes; Bootstrapper no, by its runway); no hire leaves a rival under its runway; walking toward a better seen city, never on water or unseen ground; disbanding when short of runway; fog independence; determinism; sweeps where every action is legal and replays; **equivalence:** 10 seeds × 15 years on `TEAMS` with every `maxTeams` at 0 equals the same careers on `MAP_TEST`, state for state and log for log.
6. Simulator: pilots, 7th target, units block, batch count; tests in new files.
7. View models (section 4), tests in new files.
8. 3D: `src/scene/mapScene.ts`, `src/world/types/map.ts`, `src/world/map/mapLayout.ts`, `mapPieces.ts`, `HexMapSystem.ts`, `mapLook.ts`. New tests: ≤11 meshes and ≤23 calls with units; colours by seat; slot constraints; no mesh without units; the reach tint.
9. Screen wiring: `MapCareerScreen.tsx` (focused unit, reach), `OrdersPanel.tsx`, `CityPanel.tsx`, `MapYearLines.tsx`. A store test: a hire is recorded and saved, a reload keeps it, the record replays.
10. Browser checks: `scripts/map-check.mjs:41` `DRAW_CALLS_MOST` 17 → 19; `scripts/map-career-check.mjs` run 8: hire at the HQ through the canvas and "Do it" (unit there, one order fewer, piece in the scene, ≤19 draw calls at rest); move to the farthest reachable tile (its sight in view); reload mid-year (unit keeps tile and moves left); End three years (every rival unit drawn stands in view, `hiddenRivalUnits() > 0`); rewrite the save as v1 without units and reload (resumes, then saves as v2); console clean.
11. Tuning (Phase 2 Task 5 with units). Map block only (`MAP_CAREER` minus `map` must equal `CAREER`). (1) measure units' effect: same seeds cap 4 vs cap 0; (2) units' own numbers (upkeep, price, work, talent, `baseline.teamRunway`) vs "the bot ends early" (88% now, mostly 1992–93); (3) the Incumbent: `expandWeight`, `maxBranches`, `campaignWeight`, `homes.incumbentBranches` 2 → 1 (NOT `incumbent.maxTeams` 0 without asking the owner — approved plan); targets no style above 40%, 2010 leader under 60%; (4) startups' reach and market: `reach.hqRadius`, `branchRadius`, `offices.*SalaryYears`, `market.newUsersScale`; targets bot wins 15–35%, lists 40–80%. Trials `npm run sim:map -- games=1000 pilots=0 set=…`, logged. Done when `strict=1` passes on seeds 1, 100001, 110001, 120001, 130001 at 1,000 careers with pilots, and `games=5000 seed=200001` flags no pilot and holds the never-hires band.

## 7. Safety
- Nothing in `src/engine`, `CONFIG`, `CAREER`, `DESIGN` or `CAREER_DESIGN` changes. `raceGolden`, `careerGolden` and black-box tests stay unedited; `npm run sim` and `npm run sim:career` match the saved files except timings.
- No units means no change: `npm run sim:map -- games=100 set=map.units.cap.max=0` identical to the Phase 4 baseline down to the "Seeds 1 to 100" line (differs only in the "Changed for this run only" line and one extra footer line); the equivalence test; `src/map/year.parity.test.ts` unedited.
- Existing test files edited: only `src/ui/map/mapHelp.test.ts` (one constant). Check with `git diff --stat --diff-filter=a <base> -- ':(glob)src/**/*.test.ts'`.
- Helpers and scripts touched: `src/map/testKit.ts`, `src/world/map/testKit.ts`, `scripts/map-check.mjs` (one constant), `scripts/map-career-check.mjs` (run 8).

## 8. Owner questions — settled in the approved plan
1. Rival units visible only in your view: yes. 2. A team works in any city: yes. 3. Tuning keeps ≥1 team for every rival style; ask the owner before setting any style to 0. 4. Migrate v1 saves: yes. 5. Flat price: yes. 6. 7th target band 0.4–0.8: yes.
Risks: upkeep may speed early bankruptcies (disband rule and price/upkeep levers); seven batches make a full `sim:map` run ~14 minutes; Phase 5's research meter must decide whether team work counts.
