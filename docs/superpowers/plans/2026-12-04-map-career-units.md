# Map Career Phase 4b Implementation Plan: dev teams, the map career's first walking units

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or
> superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Every company in the map career can hire dev teams. A team walks the hex map a few hexes a year and, as each
year ends, adds Product work where it stands. The rivals hire and walk theirs from 1990, the player sees them on the
map and in the panels, and the simulator measures them. Then one pass of tuning, with teams in play, brings the map
career to its targets (Phase 2's Task 5).

**Architecture:** **Rules:** a pure `src/map/units.ts` (walk costs by a bucket queue, reach, sight, talent, crowding,
the cap and the prices), used by `actions.ts` (three new actions), `fog.ts` (a team's sight in view), `year.ts` and
`project.ts` (work, upkeep and price). One switch, `map.units.cap.max`, is 0 in `MAP_DESIGN` and 4 in `MAP_CAREER`:
every existing test on `MAP_DESIGN`'s numbers plays with no team and passes unedited, and `set=map.units.cap.max=0`
plays the game as it was before teams. The existing tests that play the shipped `MAP_CAREER`
(`src/sim/runMap.test.ts`, `src/sim/mapReport.test.ts`, the store, worker, rivals-runner and lab tests) play with teams
from Task 5; none pins an outcome but `src/state/mapStore.fullCareer.test.ts` (Departure 2). **Bots:**
`src/ai/map/unitLayer.ts`, three passes inside `botTurn`, with no draw.
**Simulator:** two pilots, a seventh target and a report block. **Save:** a new version; a version 1 save is migrated.
**Screens:** view models in `src/ui/map`, a van for each team in one more instanced mesh, and the focused team's
reach drawn brighter through the tiles' own colours.

**Tech Stack:** TypeScript 5.9 (strict, `erasableSyntaxOnly`, `verbatimModuleSyntax`), React 19, zustand's vanilla
store, three 0.187.0 without react-three-fiber (through the map world only), Vitest 4 in node, Vite 7, Playwright's
pre-installed Chromium. No new dependency.

**Spec:** `docs/superpowers/plans/2026-11-30-map-career.md`: A1 decision 10 and the calls approved with it, A2 #5,
B1, B3, B5, B7, B10, B14, B16 to B20, C1 to C4 (Phase 4b) and D2. `docs/map-career-rules.md`: rulings 31 to 40 and
the dev teams' "Numbers added". The owner's approved plan (4 Dec 2026, binding) and the detailed design behind it,
`docs/superpowers/plans/2026-12-04-map-career-units-design.md`; where they differ the approved plan wins, and this plan's
Departures name every difference. The Phase 4 plan and ledger (`docs/superpowers/plans/2026-12-03-map-career-phase-4*.md`)
for the patterns this plan follows.

**Base commit:** `adc1d46` (the design). Task 0 is done at `d494357`.

## Global Constraints

- **Branch `map-career`.** One commit per task, message `area: sentence` as in `git log`, ending with the attribution
  lines your session's instructions give. Stage files by path, never `git add -A` or `git add .`. Never merge into
  `main` and never deploy; the session that runs this plan pushes the branch (draft PR #22, A1 decision 9).
- **Never read `src/engine/resolveTurn.ts` whole** (the repo's `CLAUDE.md`): search it, or read only the lines you
  need. This phase has no reason to open it. Put this rule in the brief of every subagent that may look at that file.
- **Nothing changes in `src/engine`, nor in `CONFIG`, `CAREER`, `DESIGN` or `CAREER_DESIGN`.** `MAP_CAREER` without
  `map` still equals `CAREER`. `src/sim/raceGolden.test.ts`, `src/sim/careerGolden.test.ts` and the career's black-box
  tests pass unedited. `npm run sim` and `npm run sim:career` print the Phase 1 baselines, timings aside (The checks).
- **The off switch.** `map.units.cap.max` is 0 in `MAP_DESIGN` (so in `MAP_TEST` and `MAP_CAREER_DESIGN`) and 4 in
  `MAP_CAREER`. It is a number because `set=` refuses booleans (`src/sim/overrides.ts`). With teams off,
  `npm run sim:map -- games=100` prints the Phase 4 baseline down to its timings (The checks). The equivalence test
  (Task 5) and `src/map/year.parity.test.ts` pass, the latter unedited.
- **Config parity.** Every key of `MAP_CAREER.map` is in `MAP_DESIGN` and the other way round
  (`src/map/config.test.ts`, "the design and the shipped config have the same keys"). `MAP_DESIGN` keeps the starting
  values; only the tuning (Task 11) moves `MAP_CAREER.map`, and only its numbers.
- **Existing test files.** One is always edited: `src/ui/map/mapHelp.test.ts`, whose `MAP_SECTIONS` constant gains
  "Dev teams" (Task 7). Two more edits are allowed, each only as said. Under Departure 2, the two seed constants of
  `src/state/mapStore.fullCareer.test.ts` and their comments (Tasks 5 and 11). Under the controller's ruling U2, in
  Task 11 only: the one expectation that pins a shipped number in words in `src/ui/map/mapHelp.test.ts` (line 38,
  "3 hexes") or in `src/sim/mapReport.test.ts` (line 31, "starts with 2 branches"), and only if the tuning moves that
  number. New behaviour gets new test files, named `<module>.units.test.ts` beside the module. Guard:
  `git diff --stat --diff-filter=a adc1d46 -- ':(glob)src/**/*.test.ts'` (The checks).
- **`src/map/` and `src/ai/map/` stay pure** (`src/map/boundary.test.ts`): no React, DOM, worker globals, three or
  zustand, and nothing from the screens, the store, the world or the scene. Outside test files none of these strings
  may appear, **even in a comment**, since the check reads plain text: `Math.random`, `Date.now`, `new Date(`,
  `performance.`, `document.`, `window.`, `localStorage`, `setTimeout`, `Math.pow`, `Math.sin`, `Math.cos`, `Math.exp`,
  `Math.log`, and the exponent operator. Mind ordinary prose: "for performance." or "a document." fails it.
- **Determinism.** The bots draw nothing for teams, and no new `STREAM` id is added. The walk's costs use integer steps
  and `+` and comparisons only.
- **Numbers.** Every number of the rules lives in `MAP_CAREER.map`, with the same keys in `MAP_DESIGN`; screen
  constants (a van's size, the reach's brightening) live beside their code, as `PLAYER_COLOUR` does.
- **Existing files touched, each so that it does exactly what it did while no team exists:** `src/config.ts`,
  `src/config.design.ts`, `src/map/types.ts`, `setup.ts`, `view.ts`, `index.ts`, `testKit.ts`, `actions.ts`, `fog.ts`,
  `year.ts`, `project.ts`; `src/ai/map/mapLayer.ts` (`orderRunway`), `takeTurn.ts`; `src/state/mapSave.ts`;
  `src/sim/mapPilots.ts`, `runMap.ts`, `mapReport.ts`, `scripts/sim.ts`; `src/ui/map/mapOrders.ts`, `mapCity.ts`,
  `mapYear.ts`, `rivalBeats.ts`, `mapHelp.ts`, `mapTour.ts`, `mapProbe.ts`, `OrdersPanel.tsx`, `CityPanel.tsx`,
  `MapYearLines.tsx`, `MapCareerScreen.tsx`; `src/scene/mapScene.ts`; `src/world/types/map.ts`,
  `src/world/map/mapLayout.ts`, `mapPieces.ts`, `mapLook.ts`, `HexMapSystem.ts`, `testKit.ts`;
  `scripts/map-check.mjs` (one constant, in Task 9), `scripts/map-career-check.mjs` (run 8); `README.md` (two rows:
  `sim:map`'s in Task 6, the browser check's in Task 10); `docs/map-career-rules.md` (the order of a year, the
  simulator's section and the tuning log).
- **Desktop only** (A1 decisions 4.4 and 8): no phone layout work.
- **Words.** Plain language, in years: never "turn" or "quarter" on a map career screen; How to play and the tour pass
  `/\b(quarters?|quarterly|turns?)\b|\bQ\d/i`, and How to play says nothing of sound. Block reasons come from
  `actionBlocker`, word for word. No real company, product or person names in anything a player reads (the cities and
  rivals are the game's own). No AI model names in code, comments or docs.
- **Code style.** Module scope does no work. `react-refresh/only-export-components`: components and helpers in separate
  files; logic in `.ts` files with tests (Vitest runs `src/**/*.test.ts` in node). `noUnusedLocals`,
  `noUnusedParameters`; ESLint with `--max-warnings=0`.
- **Browsers.** Playwright's Chromium is installed (`createRequire(import.meta.url)("playwright")`); never install
  browsers. Kill every server you start.
- **Two checkouts.** The build runs in two at once, as the ledger schedules it: `/home/user/StartUpWorld` (branch
  `map-career`: Tasks 1 to 5, then 9 and 10) and `/home/user/suw-side` (branch `units-side`, local only: Task 8 after
  Task 1, Task 7 after Task 4, then Task 6 and the tuning's trials). The controller moves commits between them. The
  side checkout's `node_modules` is a link to the main one's, and a commit there runs the main checkout's hooks.
  - After each move of commits between checkouts, run the three checks and the guard on the receiving checkout before
    the next task starts there. Task 8 is tested on Task 1's tree and Task 7 on Tasks 1 to 4's: nobody has run the
    union until then.
  - Never start a simulator run or `npm test` in one checkout while the other runs a browser check: the browser checks
    time each rival's turn against 200 ms, and time frames.
  - Browser checks run in the main checkout only. Their ports are fixed and strict (4179, 4180, 4181, 4183, 4184), so
    the same check started in both fails in the second.
  - The ledger is written at `/home/user/StartUpWorld/.superpowers/sdd/2026-12-04-map-career-units/progress.md` from
    either checkout.

### The checks

**After every task, before its commit:**

```bash
npx tsc -b && npx eslint . --max-warnings=0 && npm test
```

Expected: no type errors, no lint output, every test passes (207 files and 3,714 tests at `adc1d46`, about 90 s on
this machine). Two slow tests can time out under heavy load only: run them again alone before suspecting the change.

**The race and the career, unchanged** (after Tasks 1, 4, 5 and 6, and in Done when):

```bash
diff <(npm run -s sim | sed -E 's/ +[0-9]+\.[0-9]s/ Xs/g') \
     <(sed -E 's/ +[0-9]+\.[0-9]s/ Xs/g' docs/superpowers/plans/2026-11-30-map-career-phase-1-baseline/sim.txt)
diff <(npm run -s sim:career | sed -E 's/ +[0-9]+\.[0-9]s/ Xs/g') \
     <(sed -E 's/ +[0-9]+\.[0-9]s/ Xs/g' docs/superpowers/plans/2026-11-30-map-career-phase-1-baseline/sim-career.txt)
```

Expected: no output. (`sim:career` takes three to six minutes here.)

**The map with teams off** (after Tasks 1 and 3 to 6, and in Done when):

```bash
diff <(npm run -s sim:map -- games=100 set=map.units.cap.max=0 | sed -E 's/ +[0-9]+\.[0-9]s/ Xs/g' \
         | grep -v '^Changed for this run only: ' | sed '/^Numbers changed from/,$d') \
     <(sed -E 's/ +[0-9]+\.[0-9]s/ Xs/g' docs/superpowers/plans/2026-12-03-map-career-phase-4-baseline/sim-map.txt \
         | sed '/^Numbers changed from/,$d')
```

Expected: no output: the report, "five batches" and the batches' names are Phase 4's. Only what the diff cuts differs:
the line "Changed for this run only: map.units.cap.max = 0", and the footer, which now reads "Numbers changed from the
design's starting values: 2" with `map.homes.tries 50 -> 400` and `map.units.cap.max 0 -> 4` (and, from Task 11, each
tuned number). Until Task 5 no bot hires, so the same diff without `set=` also prints nothing; check that too in
Tasks 1 to 4. From Task 11 on, add to the command a `set=` for every number Task 11 changed outside `map.units`, back to
its starting value (the tuning log lists them). This check plays five batches of 100 careers, about 2 minutes here.

**The guard on existing tests** (every task):

```bash
git diff --stat --diff-filter=a adc1d46 -- ':(glob)src/**/*.test.ts'
```

Expected: nothing before Task 5. From Task 5, `src/state/mapStore.fullCareer.test.ts` if Departure 2's step changed it
(its two seed constants and their comments). From Task 7, `src/ui/map/mapHelp.test.ts` too, one line changed. From Task
11, under ruling U2 and only if the tuning moved `reach.hqRadius` or `homes.incumbentBranches`: one more line of
`src/ui/map/mapHelp.test.ts`, or one line of `src/sim/mapReport.test.ts`. Never anything else.

**The browser** (Tasks 9 and 10, and Done when): `npx vite build`, then `node scripts/map-check.mjs --no-build`,
`node scripts/map-career-check.mjs --no-build --shots <a folder outside the repository>`,
`node scripts/career-check.mjs --no-build`, `node scripts/world-check.mjs --no-build` and
`node scripts/office-check.mjs --no-build`, each exiting 0. `map-check`'s ceiling for a map at rest is 19 draw calls
from Task 9 (the controller's ruling U7): its two revealed maps are ten years of the bots' play on `MAP_CAREER` with
every tile in view, so once Tasks 5 and 8 are in one tree they carry vans and draw 19, where they drew 17.

## Review Focus

The five input classes most likely to bite a player that the design's tests leave alone, most likely first. Each line
names the test that pins it, in the task that owns the code.

1. **The reach drawn and the walks allowed disagree.** Around hills, water and the edge of the fog, at the edge of a
   year's moves, and after a walk that spent some of them: every tile drawn brighter can be walked to, and every other
   tile's walk is refused with its reason. Pinned in Task 3 (`"a walk is allowed exactly to the tiles reachable
   gives: before a walk, after one, and at the fog's edge"`, whose third pass stands the team where unexplored ground
   lies within its moves), Task 9 (`"after its walk, the reach is the moves left's"`) and Task 10, run 8
   (`sceneReach()` against `reachable(1)` on the page).
2. **Fog leaks through teams.** A walk toward unexplored ground must not tell whether it is water or hills; a city the
   player has seen but has not in view must list no rival team; a rival's hire or walk out of view must give no line
   and draw no van; the bots must choose the same whatever they cannot see. Pinned in Task 3 (`"an unexplored tile is
   refused as not seen, whatever its ground, and the walk's costs do not change with it"`), Task 5 (`"what the company
   cannot see changes nothing"`), Task 7 (`"a city seen but out of view lists no rival team"`, `"a rival's hire in a
   city out of view gives no line"`) and Task 8 (`"a rival's team out of view is not drawn"`).
3. **A career saved before dev teams,** perhaps in the middle of the rivals' moves. It resumes, the rivals still to move
   may hire, the year ends, the next save has this build's version, and the record replays. Pinned in Task 1
   (migration and refusal), Task 9 (`"a career saved before dev teams, in the middle of the rivals' moves, resumes,
   ends the year and replays"`) and Task 10, run 8.
4. **Teams outlive what allowed them.** Branches closed under the team count, cash at $0, upkeep that takes the cash
   below $0 (a rescue), a company that goes out and the newcomer in its seat. The teams stay or go as rulings 31, 34
   and 36 say, and nothing throws. Pinned in Task 3 (`"closing a branch keeps the teams above the cap and refuses the
   next hire, with its reason"`, `"with cash at $0 a hire is refused for its price, and a walk and a disband still
   go"`) and Task 4 (`"a company rescued keeps its teams"`, `"a company that goes out pays the year's upkeep and loses
   its teams; a newcomer in its seat starts with none"`).
5. **The focused team's reach goes stale.** After the team walks, is disbanded, has no moves left, or the year turns,
   and while the rivals' moves are on show after End, the map must not keep drawing an old reach. Pinned in Task 9
   (`teamFocus.test.ts`, the pure function) and Task 10, run 8 (`sceneReach()`, the reach the page draws: a new year's
   in 1991, and none while the rivals' strip is up).

## Departures from the approved plan and the design, for the owner

Prefer none; these four are needed. Each says how to undo it.

1. **The save's version becomes 3, not 2.** The approved plan says `MAP_SAVE_VERSION` becomes 2. But two existing tests
   use version 2 as their example of a save from another version: `src/state/mapStore.test.ts:293` ("a resume with no
   save it can play says false and clears the flag") and `src/state/mapPlay.test.ts:71` ("a refused save is removed,
   and is a note, not a button"). With 2 as this build's version both saves would load, both tests would fail, and the
   plan may not edit them. Version 3 leaves them as they are. A version 1 save is still migrated; version 2 is never
   written. To undo: `MAP_SAVE_VERSION = 2`, and those two tests' `version: 2` become `version: MAP_SAVE_VERSION + 1`.
2. **A second existing test file may change: two seed constants in `src/state/mapStore.fullCareer.test.ts`.** The
   approved plan allows only `mapHelp.test.ts`. That test plays the shipped `MAP_CAREER` through the store and pins two
   careers by seed: seed 4 lasts to 2038, seed 1 ends early. Decision 10 puts teams in `MAP_CAREER`, so once the bots
   hire (Task 5), and again after the tuning (Task 11), those careers play differently. If the test then fails only on
   those expectations, `TO_THE_LAST_YEAR` and `OUT_EARLY` move to the lowest seeds that play as it says, their comments
   with them (a comment is rewritten too when its seed still passes but no longer ends as the comment says), and
   nothing else in the file changes. The Phase 4 ledger already noted that these seeds depend on
   today's rules. It cannot be undone without switching teams off in `MAP_CAREER`, which decision 10 rules out.
3. **The bots' walk counts a city reached this year as worked this year** (differs from the design file only). The
   design file counts the years on the way as `ceil(cost ÷ moves)`; this plan counts `ceil(cost ÷ moves) − 1`, the
   years that end with the team still walking. A team that arrives within its year's moves stands there as the year
   ends and works there that year, which is what the approved plan asks: "the seen city where it does the most work
   over the years left". Ruling 37 is written so. To undo: drop the `− 1` in `walkChoice` and in ruling 37.
4. **A van for each team** (follows the approved plan, "a small van per team … 4 places per tile"; differs from the
   design file, which draws one mark for each company's teams on a tile, with a count). Two of one company's teams on a
   tile show as two vans. A tile shows four vans at most, by seat, then number; the City panel counts any more. The
   build plan's B17 and its C3 line for Task 8 had been written from the design file ("one for each company's teams on
   a tile"); they were corrected with this plan's review to "one for each team, four places a tile". To undo:
   `mapSceneFor` makes one mark for each seat on a tile, and those two sentences go back.

## Decisions the spec leaves open

1. **Two test configs.** `TEAMS` is `MAP_TEST` with the switch on, for rule tests on hand maps; `TEAMS_DESIGN` is
   `MAP_CAREER_DESIGN` with the switch on, for careers the bots play. No new test pins `MAP_CAREER`'s play or its
   numbers, so the tuning cannot break one: a new test that reads a number in words sets that number itself (Task 7's
   `mapHelp.units.test.ts`). Existing tests on `MAP_DESIGN`'s numbers play with no team. The existing tests that play
   the shipped `MAP_CAREER` (`src/sim/runMap.test.ts`, `src/sim/mapReport.test.ts`, the store, worker, rivals-runner
   and lab tests) and the browser checks play with teams from Task 5; none pins an outcome but
   `src/state/mapStore.fullCareer.test.ts` (Departure 2), so a failure in one of them after Task 5 is this phase's.
   The map lab is among them: `map-check`'s revealed maps are ten years of the bots' play (`src/lab/map/labMaps.ts`),
   and from Task 8 they draw the bots' vans (Task 9 moves its ceiling).
2. **The hire's price has no line in the year book's `paid`.** The year's end and the projection read it from the
   year's `unitHired` events (`hiresPaid`), so `YearBook` keeps the shape its tests pin
   (`src/map/setup.test.ts:128`; `src/map/actions.test.ts:391,439,457,525`).
3. **`MapLog.units` and `MapProjection.units` are optional,** present only in a year in which a company held or hired a
   team. Logs and projections without teams keep the exact shapes their tests pin (`src/map/year.test.ts:646`;
   `src/map/project.test.ts:86,121,152,451,802`).
4. **The teams' orders are their own group** (`OrdersView.teams`), so the "Here" group's pinned keys stay
   (`src/ui/map/mapOrders.test.ts:16-25`).
5. **What the panel offers for the selected tile:** a hire on any city tile the player may be told of, blocked with the
   rules' reason where it has no office; a walk for each of the player's teams not on the tile, its cost and moves left
   in the label when a way exists; a disband for each of its teams on the tile. A hire and a disband ask first; a walk
   does not. With the switch off the group is empty and the panel hides it.
6. **With the switch off, nothing on screen speaks of teams:** no "Dev teams" group, no How to play section, no
   sentence in the tour, no line in the city panel or the report.
7. **The vans are never picked.** Drawn low (`UNIT_TOP` 0.14) at the front of their tile, with every point of a van
   over its own tile as the camera's ray leans, so the ground picker finds the tile. `hexPicking`, `hoverTiles` and
   the hover points of `map-check` stay valid, and the hover label does not change.
8. **The focused team** is the lowest-numbered of the player's teams on the selected tile with moves left, while the
   player plans. Its reach is drawn brighter; nothing else is focused.
9. **The disband pass sheds every team** once the runway is under the line (ruling 37): the upkeep of a team held last
   year is in last year's costs, so a disband does not lift ruling 24's runway. The hire's gate (1 to 3 years) sits well
   above the line (0.5 years), so a bot does not hire straight back.
10. **The seventh target is printed like the sixth and decided like a flag** (the controller's ruling U4: ruling 38
    stands as written, "Like a flag, it is decided on 5,000 careers"). Its line follows the sixth, with PASS or FAIL,
    whenever the never-hires pilot ran. Its bounds are inclusive, as the career's ranges are. It does not count for
    `strict=1`'s exit code: on 1,000 careers a ratio of two win shares moves by chance, as a flag does. So the
    approved plan's "`strict=1` passes every target … pilots on, and `games=5000` … holds the never-hires band" is
    read as two things, and Done when runs both: the five strict runs must pass six targets, and the seventh is held
    on the 5,000 careers, where its line must read PASS. Task 6 leaves ruling 38's text as it is.
11. **What the player hears of a rival's teams:** a hire only when its city's tile is in the player's view; a walk only
    when it ends in view ("Zipp moved a dev team to Larkfield." onto a city the player has seen, else "Zipp moved a dev
    team into your view."); a disband never.

## File structure

```text
src/config.ts, src/config.design.ts   DevTeamRules, UnitRules; map.units; maxTeams, teamDisbandRunway,
                                      baseline.maxTeams/teamRunway, sim.targets.neverHiresShare             (Task 1)
src/map/types.ts                      UnitKind, MapUnit, MapState.units, MapCompanyView.units (Task 1);
                                      the three actions and their events (Task 3); MapLog.units (Task 4)
src/map/setup.ts, view.ts, index.ts   units: [] at the start; the view's teams; exports               (Tasks 1, 2, 4)
src/map/testKit.ts                    TEAMS, TEAMS_DESIGN, TeamSpec, withTeams, teamMap, teamBoard, boardTile (Task 1);
                                      teamStrip                                                              (Task 2)
src/state/mapSave.ts                  MAP_SAVE_VERSION 3; version 1 migrated; the teams' shape checked      (Task 1)
src/map/units.ts                      the teams' arithmetic (new, Task 2); hiresPaid (Task 4)
src/map/actions.ts, fog.ts            hire, walk and disband; a team's sight in view                        (Task 3)
src/map/year.ts                       startYear's moves (Task 3); endYear's work, upkeep, price, going out (Task 4)
src/map/project.ts                    MapProjection.units; the teams in the projection                      (Task 4)
src/map/unitsFuzzKit.ts               fuzzedCareer: the fuzz's driver, a test helper as testKit.ts is (new, Task 4)
src/ai/map/mapLayer.ts                orderRunway counts the upkeep of teams hired this year                (Task 4)
docs/map-career-rules.md              the order of a year (Task 4); the simulator (Task 6); the tuning log (Task 11)
src/ai/map/unitLayer.ts               UnitPolicy, unitPolicyOf, disbandChoice, hireChoice, walkChoice (new, Task 5)
src/ai/map/takeTurn.ts                botTurn's unit step                                                    (Task 5)
src/sim/mapPilots.ts, runMap.ts, mapReport.ts, scripts/sim.ts   pilots, facts, seventh target, block    (Task 6)
README.md                             the sim:map row (Task 6); the browser check's row (Task 10)
src/ui/map/mapOrders.ts, mapCity.ts, mapYear.ts, rivalBeats.ts, mapHelp.ts, mapTour.ts, mapProbe.ts     (Task 7)
src/world/types/map.ts, src/scene/mapScene.ts, src/world/map/mapLayout.ts, mapPieces.ts, mapLook.ts,
  HexMapSystem.ts, testKit.ts; src/ui/map/mapProbe.ts (sceneUnits, sceneReach)                         (Task 8)
src/ui/map/teamFocus.ts               TeamFocus, teamFocus (new)                                             (Task 9)
src/ui/map/MapCareerScreen.tsx, OrdersPanel.tsx, CityPanel.tsx, MapYearLines.tsx                       (Task 9)
scripts/map-check.mjs                 DRAW_CALLS_MOST 19 (ruling U7)                                         (Task 9)
scripts/map-career-check.mjs          run 8                                                                  (Task 10)
src/config.ts (MAP_CAREER.map only)   the tuned numbers                                                     (Task 11)
```

New test files: `src/map/config.units.test.ts`, `view.units.test.ts`, `units.test.ts`, `actions.units.test.ts`,
`fog.units.test.ts`, `startYear.units.test.ts`, `year.units.test.ts`, `project.units.test.ts`, `units.fuzz.test.ts`,
`units.replay.test.ts`; `src/state/mapSave.units.test.ts`, `mapStore.units.test.ts`; `src/ai/map/mapLayer.units.test.ts`,
`unitLayer.test.ts`, `takeTurn.units.test.ts`; `src/sim/mapPilots.units.test.ts`, `runMap.units.test.ts`,
`mapReport.units.test.ts`; `src/ui/map/mapOrders.units.test.ts`, `mapCity.units.test.ts`, `mapYear.units.test.ts`,
`rivalBeats.units.test.ts`, `mapHelp.units.test.ts`, `mapTour.units.test.ts`, `mapProbe.units.test.ts` (Tasks 7 and
8), `teamFocus.test.ts`;
`src/scene/mapScene.units.test.ts`; `src/world/map/mapLayout.units.test.ts`, `mapPieces.units.test.ts`,
`mapLook.units.test.ts`, `HexMapSystem.units.test.ts`.

## Shared contract

Names that cross tasks. Each task uses them exactly as written; `config` defaults to `MAP_CAREER` wherever it is
optional, as in `money.ts`, but in `src/map/testKit.ts`, whose helpers default to a test config as the file's other
helpers do: the default is written beside each.

```ts
// ── src/config.ts ──────────────────────────────────────────────────────────────────────── Task 1
export interface DevTeamRules {
  readonly priceSalaryYears: number;     // the price, paid at once: this share of the year's salary
  readonly upkeepSalaryYears: number;    // the upkeep a year of each team held as the year ends
  readonly work: number;                 // Product work a team adds in a year, before its place and its crowd
  readonly talent: Readonly<Record<CityType, number>>;   // × on a city's tile, by the city's type
  readonly openGround: number;           // × on a tile with no city
  readonly crowding: readonly number[];  // × for 1, 2, 3 … teams of any company on the tile; the last entry for more
}
export interface UnitRules {
  readonly cap: { readonly base: number; readonly perBranch: number; readonly max: number };  // max 0: no teams
  readonly moves: number;                // a team's moves a year; a whole number
  readonly hillsCost: number;            // entering hills; land costs 1; a whole number, 1 to `moves`
  readonly sight: number;                // the hexes round a team in its company's view
  readonly devTeam: DevTeamRules;
}
// MapRules gains `readonly units: UnitRules` (after `campaign`). MapCpuPersonality gains `readonly maxTeams: number`.
// MapRules.cpu gains `readonly teamDisbandRunway: number`. MapRules.baseline gains `readonly maxTeams: number;
// readonly teamRunway: number`. MapTargets gains `readonly neverHiresShare: readonly [number, number]`.
// MAP_CAREER.map and MAP_DESIGN, both (MAP_DESIGN's cap.max 0):
//   units: { cap: { base: 1, perBranch: 1, max: 4 }, moves: 3, hillsCost: 2, sight: 2,
//            devTeam: { priceSalaryYears: 0.5, upkeepSalaryYears: 1, work: 1, openGround: 0.5, crowding: [1, 0.75, 0.6, 0.5],
//                       talent: { consumerMetro: 1, techValley: 2, financeHub: 1, universityTown: 1.5, powerTown: 0.75,
//                                 offshoreHub: 1.25 } } }
//   cpu.personalities maxTeams: blitzscaler 2, bootstrapper 2, incumbent 1 · cpu.teamDisbandRunway 0.5
//   baseline.maxTeams 2 · baseline.teamRunway 1.5 · sim.targets.neverHiresShare [0.4, 0.8]

// ── src/map/types.ts ───────────────────────────────────────────────────────────────────── Tasks 1, 3, 4
export type UnitKind = "devTeam";
export interface MapUnit {
  readonly kind: UnitKind;
  readonly companyId: CompanyId;
  readonly number: number;               // the company's lowest free number from 1: "Dev team 2"
  readonly tile: TileIndex;
  readonly hiredTurn: number;
  readonly movesLeft: number;
}
// MapState gains `readonly units: readonly MapUnit[]`: by company id, then number. (Task 1)
// MapCompanyView gains `readonly units: readonly MapUnit[]`: the company's own, and others' on tiles where its fog
//   is 2; by company id, then number. (Task 1)
// MapAction gains (Task 3):
//   | { readonly kind: "hireUnit"; readonly unitKind: UnitKind; readonly cityId: number }
//   | { readonly kind: "moveUnit"; readonly unit: number; readonly tile: TileIndex }
//   | { readonly kind: "disbandUnit"; readonly unit: number }
// MapEvent kinds gain (Task 3), fields beside kind and companyId: unitHired: unit, unitKind, cityId, cost ·
//   unitMoved: unit, from, to, moves · unitDisbanded: unit, tile.
// MapLog gains (Task 4), only in a year in which a company held a team as the year closed or hired one:
//   readonly units?: { readonly work: readonly number[]; readonly upkeep: readonly number[]; readonly hired: readonly number[] };

// ── src/map/testKit.ts ─────────────────────────────────────────────────────────────────── Task 1
export const TEAMS: MapCareerConfig;          // withMap({ units: { cap: { base: 1, perBranch: 1, max: 4 } } })
export const TEAMS_DESIGN: MapCareerConfig;   // the same patch on MAP_CAREER_DESIGN
export interface TeamSpec { readonly companyId: CompanyId; readonly number: number; readonly tile: TileIndex;
  readonly movesLeft?: number; readonly hiredTurn?: number }
// TeamSpec's defaults: the moves of withTeams's config (TEAMS's unless one is given); the state's turn.
/** The teams added to map.units, kept sorted; the fog left as it is. For tests only. */
export const withTeams: (state: MapCareerState, teams: readonly TeamSpec[],
  config?: MapCareerConfig) => MapCareerState;                                                     // TEAMS
/** A board like the panels' (src/ui/map/testBoard.ts), built here by handMap and not imported (src/map/testKit.ts
 *  imports nothing from src/ui): the same homes and finance hub, the tech valley moved to column 13, water at
 *  (4, 12) and hills at (8, 12); the year not opened yet (for playYear). */
export const teamMap: (config?: MapCareerConfig, incumbentBranch?: boolean) => MapCareerState;     // TEAMS, true
/** teamMap opened: the player to move. */
export const teamBoard: (config?: MapCareerConfig, incumbentBranch?: boolean) => MapCareerState;   // TEAMS, true
export const boardTile: (col: number, row?: number) => TileIndex;   // row 12 unless given
/** A 10 × 1 map, opened (Task 2): column 0 a consumer metro, the player's HQ; column 9 a tech valley, the Incumbent's
 *  HQ; the player's fog 1 everywhere but on `unexplored`. On one row a tile's neighbours are left and right only. */
export const teamStrip: (spec?: { readonly water?: readonly number[]; readonly hills?: readonly number[];
  readonly unexplored?: readonly number[] }, config?: MapCareerConfig) => MapCareerState;          // {}, TEAMS

// ── src/map/units.ts ───────────────────────────────────────────────────────────────────── Task 2 (hiresPaid: Task 4)
export const unitPrice: (state: MapCareerState, config?: MapCareerConfig) => number;    // whole dollars
export const unitUpkeep: (state: MapCareerState, config?: MapCareerConfig) => number;   // whole dollars
export const unitCap: (map: MapState, companyId: CompanyId, config?: MapCareerConfig) => number;
export const unitsOf: (map: MapState, companyId: CompanyId) => MapUnit[];               // by number
export const unitOf: (map: MapState, companyId: CompanyId, number: number) => MapUnit | null;
export const nextUnitNumber: (map: MapState, companyId: CompanyId) => number;
export const stepCost: (map: MapState, companyId: CompanyId, tile: TileIndex, config?: MapCareerConfig) => number | null;
export interface WalkCosts { readonly cost: Int32Array; readonly prev: Int32Array }    // per tile; -1: not reached / none
export const walkCosts: (map: MapState, companyId: CompanyId, from: TileIndex, budget: number, config?: MapCareerConfig) => WalkCosts;
export const walkCost: (map: MapState, companyId: CompanyId, from: TileIndex, to: TileIndex, config?: MapCareerConfig) => number | null;
export const reachable: (map: MapState, unit: MapUnit, config?: MapCareerConfig) => TileIndex[];   // ascending
export const unitSight: (map: MapState, companyId: CompanyId, config?: MapCareerConfig) => Uint8Array;  // 1 within sight
export const talentAt: (map: MapState, tile: TileIndex, config?: MapCareerConfig) => number;
export const crowdingOf: (crowd: number, config?: MapCareerConfig) => number;           // crowd ≥ 1
export const teamsOn: (map: MapState, tile: TileIndex,
  viewer?: { readonly companyId: CompanyId; readonly fog: Uint8Array }) => number;
export const teamWorkAt: (map: MapState, tile: TileIndex, crowd: number, config?: MapCareerConfig) => number;
export const unitWork: (map: MapState, companyId: CompanyId, config?: MapCareerConfig, fog?: Uint8Array) => number;
export const hiresPaid: (book: YearBook) => number;    // the costs of the book's unitHired events (Task 4)

// ── src/map/project.ts ─────────────────────────────────────────────────────────────────── Task 4
// MapProjection gains `readonly units?: { readonly work: number; readonly upkeep: number; readonly hired: number }`.

// ── src/ai/map/unitLayer.ts ────────────────────────────────────────────────────────────── Task 5
export interface UnitPolicy {
  readonly most: number;                 // teams it keeps at most, under the rules' cap too
  readonly runway: number | null;        // the least runway a hire may leave (ruling 24); null: none asked
  readonly disbandBelow: number | null;  // disband while the runway is under this; null: never
}
export const unitPolicyOf: (state: MapCareerState, companyId: CompanyId, config: MapCareerConfig) => UnitPolicy;
export const disbandChoice: (state: MapCareerState, companyId: CompanyId, policy: UnitPolicy, config: MapCareerConfig) => MapAction | null;
export const hireChoice: (state: MapCareerState, companyId: CompanyId, policy: UnitPolicy, config: MapCareerConfig) => MapAction | null;
export const walkChoice: (state: MapCareerState, companyId: CompanyId, unit: number, config: MapCareerConfig) => MapAction | null;
// src/ai/map/takeTurn.ts: botTurn(state, companyId, seed, config, nextOrder, units: UnitPolicy = unitPolicyOf(state, companyId, config))

// ── src/state/mapSave.ts ───────────────────────────────────────────────────────────────── Task 1
export const MAP_SAVE_VERSION = 3;      // Departure 1

// ── src/sim ────────────────────────────────────────────────────────────────────────────── Task 6
// mapPilots.ts: MAP_PILOT_NAMES gains neverHires: "Never hires dev teams", alwaysHires: "Hires dev teams whenever it can".
export const neverHiresPilot: MapPilot;
export const alwaysHiresPilot: MapPilot;
// runMap.ts: SimMapCareer.map gains
//   readonly teams: Readonly<Record<number, readonly number[]>>;     // by checkpoint year, then seat: teams held as it closes
//   readonly teamWork: Readonly<Record<number, readonly number[]>>;  // by checkpoint year, then seat: that year's team work
//   readonly teamsHired: number;                                     // every company's hires over the career
// mapReport.ts: MapCheck["id"] gains "never-hires"; MapPilotRuns gains `readonly neverHires?: readonly SimMapCareer[]`.
export const checkMapTargets: (baseline: readonly SimMapCareer[], neverExpands: readonly SimMapCareer[] | null,
  config: MapCareerConfig, neverHires?: readonly SimMapCareer[]) => MapCheck[];
// The "never-hires" check is the seventh and last, given only with `neverHires`. It is printed with the others, and
// scripts/sim.ts leaves it out of strict=1's exit code (ruling U4): it is decided on 5,000 careers, as a flag is.
export const batchWords: (batches: number) => string;   // 1 "one batch", 5 "five batches", 7 "seven batches"

// ── src/ui/map ─────────────────────────────────────────────────────────────────────────── Tasks 7 and 9
export interface TeamRow {
  readonly number: number;
  readonly name: string;                 // "Dev team 1"
  readonly place: string;                // a city's name, else "Open land" or "Hills"
  readonly rate: number;                 // talent × crowding where it stands, as the player sees the crowd
  readonly movesLeft: number;
  readonly tile: TileIndex;              // what "Show" selects
}
export interface TeamsView {
  readonly summary: string | null;       // "1 of 2 dev teams · $50K a year"; null with the switch off
  readonly rows: readonly TeamRow[];
  readonly here: readonly OrderOption[]; // for the selected tile: "hire:3", "move:1:417", "disband:1"
}
// OrdersView gains `readonly teams: TeamsView`.
export interface TileTeams {
  readonly yours: readonly number[];     // the player's teams' numbers on the tile
  readonly rivals: readonly { readonly name: string; readonly count: number }[];   // in view only; by seat
  readonly rate: string | null;          // "A dev team here works at × 2 (tech valley)."; null: off, water, unexplored
}
// TileView gains `readonly teams: TileTeams`.
export interface YearTeams {
  readonly lines: readonly string[];     // "You hired Dev team 1 in Larkfield.", "You disbanded Dev team 1."
  readonly hired: number;                // the prices paid this year
  readonly upkeep: number;
  readonly work: string | null;          // "Dev teams did 2.5 of your 4.3 Product work."
}
// MapYearView gains `readonly teams: YearTeams`.
export interface TeamFocus { readonly unit: MapUnit | null; readonly reach: readonly TileIndex[] }
// With no team focused, teamFocus gives the same frozen { unit: null, reach: [] } every time.
export const teamFocus: (state: MapCareerState | null, tile: TileIndex | null, config?: MapCareerConfig) => TeamFocus;  // Task 9
// mapProbe.ts, MapCareerProbe gains: units(), hireable(), reachable(n), inView(tile), hiddenRivalUnits(),
//   farthest(n): number | null (the tile of reachable(n) at the greatest tileDistance from team n, the lower index on
//   a tie; null when it reaches none) and sight(n): readonly number[] (the tiles within units.sight of team n, its own
//   among them) (Task 7);
//   sceneUnits() and sceneReach(): readonly number[] | null (Task 8): the tiles the shown scene draws as reached (its
//   `reach` is 1), ascending; null when it draws none, or with no scene.
// mapProbe.ts exports createMapProbe (it is private today), for src/ui/map/mapProbe.units.test.ts (Tasks 7 and 8).

// ── src/world/types/map.ts, src/scene/mapScene.ts, src/world/map ───────────────────────── Task 8
export interface MapUnitMark { readonly seat: number; readonly tile: number; readonly slot: number }   // slot 0 to 3
// MapScene gains `readonly units: readonly MapUnitMark[]` (by tile, then slot) and `readonly reach: Uint8Array | null`.
// MapSceneInput gains `readonly reach?: readonly number[]`: none given, or an empty list, is a null `reach`.
// HandSceneSpec gains `units?` and `reach?`.
export const UNIT_TOP = 0.14;           // mapLayout.ts: the van's height above TILE_TOP, at most
export const UNIT_SLOTS: readonly Vec2[];   // mapLayout.ts: four places in the front half of a tile
export const unitGeometry: () => THREE.BufferGeometry;   // mapPieces.ts: bakeModel("map:unit", …), white
// mapLook.ts: tileColour(ground, fog, owner, reach = false); REACH_LIFT, the share mixed toward white.
```

---

### Task 0: Baselines and spec (done)

Done on 4 Dec 2026 at base `adc1d46`. `npm run sim` and `npm run sim:career` printed the reports in
`docs/superpowers/plans/2026-11-30-map-career-phase-1-baseline/`, and `npm run sim:map -- games=100` the one in
`docs/superpowers/plans/2026-12-03-map-career-phase-4-baseline/sim-map.txt`, each identical but for its timing lines.
`d494357` wrote decision 10, B20 and the updates to Parts A to D of the build plan, and rulings 31 to 40 and the dev
teams' numbers in `docs/map-career-rules.md`. This plan is Task 0's last part; the owner reviews it before Task 1.

### Task 1: Config, state shape and save

**Files:**
- Create: `src/map/config.units.test.ts`, `src/map/view.units.test.ts`, `src/state/mapSave.units.test.ts`
- Modify: `src/config.ts`, `src/config.design.ts`, `src/map/types.ts`, `src/map/setup.ts`, `src/map/view.ts`,
  `src/map/index.ts`, `src/map/testKit.ts`, `src/state/mapSave.ts`

**Interfaces:**
- Consumes: `withMap`, `MAP_TEST`, `handMap`, `opened`, `newMapCareer`, `opening` (`src/map/testKit.ts`);
  `MAP_CAREER_DESIGN`, `MAP_DESIGN`; `changedNumbers` (`src/sim/changes.ts`); `buildMapState`, `createMapCareer`,
  `mapViewFor`, `homeChoiceOf`; `parseMapSave`, `memorySaveStore` (`src/state/mapSave.ts`); `newGameSetup`,
  `CAREER_PITCHES`, `defaultPlan`, `FOUR_SEATS`.
- Produces: the config's new numbers and types; `UnitKind`, `MapUnit`, `MapState.units`, `MapCompanyView.units`;
  `TEAMS`, `TEAMS_DESIGN`, `TeamSpec`, `withTeams`, `teamMap`, `teamBoard`, `boardTile`; `MAP_SAVE_VERSION` 3, the migration and
  the teams' shape check.

**What changes.**
- `MAP_CAREER.map` and `MAP_DESIGN` gain the numbers of the Shared contract, the same in both but `units.cap.max`.
- `buildMapState` starts `units` as `[]`. `mapViewFor` adds `units: map.units.filter((unit) => unit.companyId ===
  companyId || fog[unit.tile] === 2)`.
- `withTeams(state, teams, config = TEAMS)`: each spec becomes a `devTeam` with `movesLeft ??
  config.map.units.moves` and `hiredTurn ?? state.turn`, added to `map.units`, which stays sorted. The default is
  `TEAMS`, as every helper of `testKit.ts` defaults to a test config: a team placed on a `TEAMS` board must not take the
  game's moves, which the tuning may move.
- `teamMap(config = TEAMS, incumbentBranch = true)`: `handMap` 36 × 25, all land but water at (4, 12) and hills at
  (8, 12) (column, row); city 0 a consumer metro at (6, 12), the player's HQ; city 1 a tech valley at (13, 12), which the
  player has not seen; city 2 a consumer metro at (30, 12), the Incumbent's HQ (seat 3); city 3 a finance hub at (9, 12),
  the Incumbent's branch unless `incumbentBranch` is false. The player sees columns 2 to 10 of row 12 and has 3 to 9
  in view, as on `src/ui/map/testBoard.ts`'s board. It is laid out as that board is but built here: `src/map/testKit.ts`
  imports nothing from `src/ui` (`src/map/boundary.test.ts` closes that folder to every file under `src/map`, test
  helpers included), and that board's tech valley stands on column 20, not 13. `teamBoard` is `opened(teamMap(…), 1,
  config)`, the player to move. `boardTile(col, row = 12)` is `row * 36 + col`.
- `parseMapSave` first migrates: a record with `version === 1` whose `state` and `state.map` are records becomes
  `{ ...value, version: MAP_SAVE_VERSION, state: { ...state, map: { ...map, units: [] } } }`; any other value goes on
  as it is. Then the usual checks, plus the teams': `map.units` is an array whose every entry has `kind === "devTeam"`,
  a whole `companyId` from 0 to the companies less one, a whole `number` of 1 or more that no other team of its
  company has, a whole `tile` of the grid whose `terrain` is not 0, a whole `hiredTurn`, and a whole `movesLeft` of 0
  or more. `mapSave.ts` still imports nothing but types from `src/map`. Its comment on the version says why 2 is
  skipped (Departure 1).

- [ ] **Step 1: Write `src/map/config.units.test.ts`.**

  ```ts
  it("the design's dev team numbers, with the switch off; the game's switch on", () => {
    expect(MAP_DESIGN.units).toEqual({
      cap: { base: 1, perBranch: 1, max: 0 }, moves: 3, hillsCost: 2, sight: 2,
      devTeam: { priceSalaryYears: 0.5, upkeepSalaryYears: 1, work: 1, openGround: 0.5, crowding: [1, 0.75, 0.6, 0.5],
        talent: { consumerMetro: 1, techValley: 2, financeHub: 1, universityTown: 1.5, powerTown: 0.75, offshoreHub: 1.25 } },
    });
    // The block's numbers the game runs on that are not the design's: the switch, then each one Task 11 tunes.
    expect(changedNumbers(MAP_DESIGN.units, MAP_CAREER.map.units)).toEqual([{ path: "cap.max", start: 0, now: 4 }]);
  });
  ```

  And these:
  - `"the bots' and the simulator's numbers for teams"`: in `MAP_DESIGN`, `maxTeams` 2, 2 and 1 for the Blitzscaler,
    the Bootstrapper and the Incumbent; `cpu.teamDisbandRunway` 0.5; `baseline.maxTeams` 2 and `baseline.teamRunway`
    1.5; `sim.targets.neverHiresShare` `[0.4, 0.8]`.
  - `"numbers a walk can be worked out with, in the design and in the game"`, for both `MAP_DESIGN.units` and
    `MAP_CAREER.map.units`: `moves`, `hillsCost` and `sight` are whole, `moves ≥ 1`, `1 ≤ hillsCost ≤ moves`,
    `sight ≥ 0`; the three cap numbers whole and 0 or more; `talent` has exactly the keys of `cityTypes`, each above 0;
    `openGround > 0`; `crowding` is not empty, starts at 1, never rises, and stays above 0; both salary shares 0 or
    more.
  - `"TEAMS and TEAMS_DESIGN switch the teams on and change nothing else"`: `TEAMS.map.units.cap` is `{ base: 1,
    perBranch: 1, max: 4 }`; `{ ...TEAMS.map, units: null }` equals `{ ...MAP_TEST.map, units: null }`; the same for
    `TEAMS_DESIGN` against `MAP_CAREER_DESIGN`.
- [ ] **Step 2: Write `src/map/view.units.test.ts`:** `"a new map career has no dev team"` (`newMapCareer(1).map.units`
  and `createMapCareer(FOUR_SEATS, 1, TEAMS).map.units` are `[]`); `"the view shows the company's own teams anywhere,
  and others' only on tiles in its view"` (on `teamBoard()`, `withTeams` puts the player's team 1 on its HQ's tile and
  the Incumbent's teams 1, 2 and 3 on `boardTile(9)` (in the player's view), `boardTile(10)` (seen only) and
  `boardTile(20)` (unexplored): `mapViewFor(state, 0).units` holds the player's and the Incumbent's team 1, in that
  order; `mapViewFor(state, 3).units` holds the Incumbent's three and not the player's, whose tile is 3 hexes from the
  Incumbent's branch, which reaches 2); `"the view's teams are a new list"` (pushing onto a cast of it leaves
  `state.map.units` as it was).
- [ ] **Step 3: Write `src/state/mapSave.units.test.ts`,** with `saveOf(state)` as in `src/state/mapSave.test.ts` (seed
  1, the generator's home, `actions: [[]]`, `defaultPlan`, `milestones: []`) on `opening()`.

  ```ts
  it("a save from before dev teams is migrated: no team, this build's version, the rest as it was", () => {
    const save = saveOf(opening());
    const { units, ...before } = save.state.map;
    expect(units).toEqual([]);
    const parsed = parseMapSave({ ...save, version: 1, state: { ...save.state, map: before } });
    expect(parsed?.version).toBe(MAP_SAVE_VERSION);
    expect(parsed?.state.map.units).toEqual([]);
    expect(parsed).toEqual(save);
  });
  ```

  And these:
  - `"this build's saves are version 3, and versions 2 and 4 are refused"` (`MAP_SAVE_VERSION` is 3).
  - `"a version 1 record that is not a map career is refused, and nothing throws"`: each of `{ version: 1, setup: "not
    a setup", state: null }` (the browser check's record), `{ version: 1 }`, `{ version: 1, state: "x" }` and
    `{ version: 1, state: { map: null } }` parses to `null`.
  - `"a save with dev teams reads back as it was"`: two teams (`withTeams`, on land) through `memorySaveStore`,
    `parseMapSave` `toEqual` the save.
  - `"a team that breaks the save's shape is refused"`: each of `units` not an array; `kind` `"other"`; `companyId` 4,
    -1 or 1.5; `number` 0 or 1.5, or the same number twice in one company; `tile` -1, the grid's size, or a water tile;
    `hiredTurn` 1.5; `movesLeft` -1 or 0.5.
- [ ] **Step 4: Run them.** `npx vitest run src/map/config.units.test.ts src/map/view.units.test.ts
  src/state/mapSave.units.test.ts`. Expected: FAIL (no `units` in the config; `TEAMS` and `withTeams` missing;
  `MAP_SAVE_VERSION` is 1).
- [ ] **Step 5: Implement** as above; the config's doc comments as in the Shared contract; `index.ts` exports the types
  `MapUnit` and `UnitKind`.
- [ ] **Step 6: Run them, then the checks, the race and the career, the map with teams off (with and without `set=`),
  and the guard.** Expected: PASS; every diff empty; the guard prints nothing.
- [ ] **Step 7: Commit.**

  ```bash
  git add src/config.ts src/config.design.ts src/map/types.ts src/map/setup.ts src/map/view.ts src/map/index.ts \
    src/map/testKit.ts src/state/mapSave.ts src/map/config.units.test.ts src/map/view.units.test.ts \
    src/state/mapSave.units.test.ts
  git commit -m "map: the dev teams' numbers and state, switched off in the design; saves from before teams migrated to version 3"
  ```

### Task 2: The teams' arithmetic (`src/map/units.ts`)

**Files:**
- Create: `src/map/units.ts`, `src/map/units.test.ts`
- Modify: `src/map/index.ts` (exports), `src/map/testKit.ts` (`teamStrip`)

**Interfaces:**
- Consumes: `neighbourTiles`, `tilesWithin`, `tileDistance` (`hex.ts`); `branchesOf` (`reach.ts`); `rulesForTurn`
  (`src/engine/career`); Task 1's types and `TEAMS`, `teamBoard`, `boardTile`, `withTeams`, `handMap`, `opened`.
- Produces: every `units.ts` name of the Shared contract but `hiresPaid`; `teamStrip`.

**The rules** (B20, rulings 31 to 33). `unitPrice` and `unitUpkeep` are `Math.round(share × rulesForTurn(config,
state.turn).salary)`. `unitCap` is `Math.min(cap.max, cap.base + cap.perBranch × branchesOf(map, companyId).length)`.
`nextUnitNumber` is the lowest whole number from 1 that none of the company's teams has. `stepCost` is `null` where the
company's fog is 0 (whatever the ground) or the ground is water, `units.hillsCost` on hills, 1 on land. `walkCost` is
`walkCosts(…, Infinity, …).cost[to]`, `null` for -1. `reachable` is every tile whose `walkCosts(…, unit.movesLeft,
…)` cost is 1 or more, ascending. `unitSight` is 1 on every tile within `units.sight` of one of the company's teams.
`talentAt` is `devTeam.talent` of the type of the city on the tile (`grid.cityAt`), else `devTeam.openGround`.
`crowdingOf(n)` is `crowding[Math.min(n, crowding.length) − 1]`. `teamsOn` counts every team on the tile; with a
`viewer`, the viewer's own teams and the others' only where `viewer.fog[tile] === 2`. `teamWorkAt` is `devTeam.work ×
talentAt × crowdingOf(crowd)`. `unitWork` sums `teamWorkAt(map, tile, teamsOn(map, tile, viewer), config)` over the
company's teams, by number, the viewer `{ companyId, fog }` when `fog` is given.

`walkCosts` is Dial's bucket queue; the tests pin its costs, and this pins its ties:

```text
cost = Int32Array(tiles).fill(-1); prev = Int32Array(tiles).fill(-1); cost[from] = 0; bucket[0] = [from]
for c = 0, 1, 2 … while c <= budget and some bucket from c on holds a tile:
  for t of bucket[c], ascending, each once, skipping any whose cost is no longer c:
    for n of neighbourTiles(t, width, height), in that order:
      step = stepCost(map, companyId, n, config); if step is null, skip
      next = c + step; if next > budget, skip
      if cost[n] === -1 or next < cost[n]: cost[n] = next; prev[n] = t; add n to bucket[next]
```

Steps are 1 or more, so a bucket is whole when its turn comes. Entering a tile always costs the same, so `prev[t]` ends
as the lowest-index neighbour of `t` whose cost is `cost[t] − stepCost(t)`. Only `+`, comparisons and whole numbers;
`Infinity` as a budget runs until the buckets are empty.

- [ ] **Step 1: Add `teamStrip` to `src/map/testKit.ts` and write `src/map/units.test.ts`.** `teamStrip(spec, config =
  TEAMS)` is `handMap({ width: 10, height: 1, cities: [a consumer metro at column 0, a tech valley at column 9],
  offices: [the player's HQ in city 0, the Incumbent's in city 1], water, hills }, config)`, opened, with the player's
  fog set to 1 on every tile but those in `unexplored`, which are 0. Every walk below starts at column 0.

  The fixtures hold three of the six city types and at most one branch for a company, so the talent, work and cap
  tests use the test file's own `typesMap(branches = 0, config = TEAMS)`: `handMap` 36 × 25, all land, with one city of
  each type on row 12 (a consumer metro, a tech valley, a finance hub, a university town, a power town and an offshore
  hub on columns 3, 8, 13, 18, 23 and 28: cities 0 to 5), the player's HQ in city 0 and its branches in cities 1 to
  `branches`, and the Incumbent's HQ in city 5. A hand map must give the Incumbent an office: it has users, and
  `buildMapState` throws "Nimbus has users but reaches no tile with demand." without one.

  ```ts
  it("a walk's costs: land 1, hills 2, never water, never unexplored ground, within the budget", () => {
    const costs = (spec = {}, budget = Infinity) => [...walkCosts(teamStrip(spec).map, 0, 0, budget, TEAMS).cost];
    expect(costs()).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8, 9]);
    expect(costs({}, 3)).toEqual([0, 1, 2, 3, -1, -1, -1, -1, -1, -1]);
    expect(costs({ hills: [2, 3] })).toEqual([0, 1, 3, 5, 6, 7, 8, 9, 10, 11]);
    expect(costs({ water: [4] })).toEqual([0, 1, 2, 3, -1, -1, -1, -1, -1, -1]);
    expect(costs({ unexplored: [5] })).toEqual([0, 1, 2, 3, 4, -1, -1, -1, -1, -1]);
    expect([...walkCosts(teamStrip().map, 0, 0, Infinity, TEAMS).prev]).toEqual([-1, 0, 1, 2, 3, 4, 5, 6, 7, 8]);
  });
  ```

  And these:
  - `"on open land the cost is the hex distance; on hills twice it"`: on `teamBoard`'s map with every tile land and
    seen, `cost[t] === tileDistance(from, t, 36)` for every tile from `boardTile(6)`; with every tile hills,
    `2 × tileDistance` for every tile but `from`.
  - `"prev is the lowest-index neighbour one step cheaper, for every tile reached"`: on `teamBoard()` with the player's
    fog all 1, from `boardTile(6)`: for each reached `t ≠ from`, `prev[t]` is the least `n` of `neighbourTiles(t)` with
    `cost[n] === cost[t] − stepCost(t)`; `prev[from]` and every unreached tile's are -1.
  - `"an unexplored tile's ground changes no cost"`: `teamStrip({ unexplored: [5] })`, column 5's terrain water, land or
    hills in turn: `cost` and `prev` equal each time.
  - `"reachable: the tiles a team's moves left reach, its own tile left out"`: a team at column 0 with 3 moves: `[1, 2,
    3]`; with hills at 2: `[1, 2]`; with 0 moves: `[]`.
  - `"sight: every tile within 2 of a team"`: a team at `boardTile(15, 10)`: 19 ones, all within 2 of it; two teams:
    the union; no team: all 0; a team at tile 0 (a corner): only tiles of the grid.
  - `"talent by city type, open ground off a city"`: on `typesMap()`, on each of the six cities' tiles its type's
    talent; land with no city `devTeam.openGround` (0.5), and so the hills at (8, 12) of `teamBoard()`.
  - `"crowding: 1, 0.75, 0.6, 0.5, and the last for more"`: `crowdingOf` of 1 to 4, then 5 and 9 give 0.5.
  - `"a team's work: two in a tech valley each do a university town's work"`: on `typesMap()`, `teamWorkAt` on the
    tech valley with crowd 1 is 2, with crowd 2 is 1.5, which equals the university town's with crowd 1; open ground
    with crowd 1 is 0.5.
  - `"a company's work counts every company's teams on each of its tiles"`: the player's teams 1 and 2 and the
    Incumbent's team 1 on the tech valley's tile: `unitWork(map, 0, TEAMS)` is 2 × 0.6 × 2 = 2.4 and the Incumbent's
    1.2. Given the player's fog with that tile set to 2 by hand, still 2.4; with it set to 1, 3 (the Incumbent's team
    not counted: 2 × 0.75 × 2).
  - `"teamsOn with a viewer counts others only in its view"`: the Incumbent's team on a tile the player has only seen:
    `teamsOn` 1, with the player as viewer 0.
  - `"the cap: one, one more for each branch, at most four; none with the switch off"`: the player's `unitCap` on
    `typesMap(0)`, `typesMap(2)` and `typesMap(5)` is 1, 3 and 4 on `TEAMS`; on `typesMap(5, MAP_TEST)` with `MAP_TEST`
    it is 0.
  - `"the price and the upkeep: shares of the year's salary, whole dollars"`: `unitPrice` is `Math.round(0.5 × salary)`
    and `unitUpkeep` `Math.round(1 × salary)` for `rulesForTurn(TEAMS, state.turn).salary`.
  - `"numbers: the lowest free one from 1"`: none 1; [1, 2] 3; [2] 1; [1, 3] 2; another company's numbers do not count.
  - `"stepCost: land 1, hills 2, water and unexplored ground none"`.
- [ ] **Step 2: Run it.** `npx vitest run src/map/units.test.ts`. Expected: FAIL (no module `./units`).
- [ ] **Step 3: Implement** `src/map/units.ts`, its file comment in `reach.ts`'s manner (what it is, that it is pure,
  integer steps only), and the exports in `index.ts`.
- [ ] **Step 4: Run it, then the checks and the guard.** Expected: PASS; `src/map/boundary.test.ts` still passes.
- [ ] **Step 5: Commit.**

  ```bash
  git add src/map/units.ts src/map/units.test.ts src/map/index.ts src/map/testKit.ts
  git commit -m "map: the dev teams' arithmetic: walk costs by a bucket queue, reach, sight, talent, crowding, the cap and the prices"
  ```

### Task 3: Hire, walk and disband; a team's sight; moves each year

**Files:**
- Create: `src/map/actions.units.test.ts`, `src/map/fog.units.test.ts`, `src/map/startYear.units.test.ts`
- Modify: `src/map/types.ts` (the actions; the events' comment), `src/map/actions.ts`, `src/map/fog.ts`,
  `src/map/year.ts` (`startYear` only)

**Interfaces:**
- Consumes: Task 2's `unitPrice`, `unitCap`, `unitsOf`, `unitOf`, `nextUnitNumber`, `walkCost`, `reachable`,
  `walkCosts`, `unitSight`; `citySeen`, `refreshView`; `tilesWithin` (`hex.ts`); Task 1's fixtures; `act`, `opened`,
  `endTurns`, `playYear`, `withMapCompany` (testKit).
- Produces: the three `MapAction` kinds, their reasons, effects and events; the sight in view; moves set again as the
  year opens.

**The rules** (rulings 31, 32 and 35; reasons word for word, after the checks every action has):
- `hireUnit` is an order: `Order` and `ORDER_KINDS` gain it, and `orderReason` checks, after "No orders left this
  year.": "Dev teams are not part of this game." (`units.cap.max` 0); "That city has not been seen." (also for a city
  the map does not have); "A dev team is hired at one of the company's own offices."; `No room for another dev team:
  ${cap} at most with ${branches} ${branches === 1 ? "branch" : "branches"}.` when the company holds `unitCap` teams or
  more. `costOf` gives `unitPrice`, so the cash check is the usual last one.
- `moveUnit` and `disbandUnit` are free, with their own reason functions beside `closeReason`. A walk: "No such dev
  team." (not one of the mover's numbers); "No such tile." (not a whole tile of the grid); `Dev team ${n} is already
  there.`; "That ground has not been seen." (fog 0); "A dev team cannot walk on water."; "No way there over ground the
  company has seen." (`walkCost` null); `Too far this year: it takes ${k} ${k === 1 ? "move" : "moves"} and Dev team
  ${n} has ${m} left.` A disband: "No such dev team."
- Effects: a hire takes the price from the cash through `withCompany` (no `paid` line), adds `{ kind: "devTeam",
  companyId, number: nextUnitNumber, tile: the city's tile, hiredTurn: turn, movesLeft: units.moves }`, keeps
  `map.units` sorted, then `refreshView`; event `{ kind: "unitHired", companyId, unit, unitKind: "devTeam", cityId,
  cost }`. A walk moves the team and takes `walkCost` off its moves, then `refreshView`; event `{ kind: "unitMoved",
  companyId, unit, from, to, moves }`. A disband removes it, then `refreshView`; event `{ kind: "unitDisbanded",
  companyId, unit, tile }`.
- `fog.ts`: the private `inView(fog, presence, sight)` puts a tile in view where `presence > 0` or `sight` is 1;
  `freshFog` and `refreshView` pass `unitSight(map, companyId, config)`. Signatures unchanged.
- `startYear` returns `units: map.units.map((unit) => ({ ...unit, movesLeft: config.map.units.moves }))`.

- [ ] **Step 1: Write the tests.** `hire(cityId)`, `move(unit, tile)` and `disband(unit)` build the actions; every state
  is `teamBoard()` unless said; `HQ = boardTile(6)`.

  ```ts
  // src/map/actions.units.test.ts
  it("a hire at the HQ: the price from the cash, one order, Dev team 1 on its tile with all its moves", () => {
    const state = teamBoard();
    const step = applyAction(state, 0, hire(0), 1, TEAMS);
    const cost = unitPrice(state, TEAMS);
    expect(step.state.companies[0]?.cash).toBe((state.companies[0]?.cash as number) - cost);
    expect(step.state.map.ordersLeft[0]).toBe((state.map.ordersLeft[0] as number) - 1);
    expect(step.state.map.units).toEqual([{ kind: "devTeam", companyId: 0, number: 1, tile: HQ, hiredTurn: 1, movesLeft: 3 }]);
    expect(step.events).toEqual([{ kind: "unitHired", companyId: 0, unit: 1, unitKind: "devTeam", cityId: 0, cost }]);
    expect(step.state.map.books[0]?.paid).toEqual({ offices: 0, campaigns: 0, poaching: 0 });
  });

  it("a walk is allowed exactly to the tiles reachable gives: before a walk, after one, and at the fog's edge", () => {
    // (Review Focus 1) The first two passes have the hills at (8, 12) and the water at (4, 12) within the team's moves,
    // but no unexplored tile: the HQ's fog reaches 4 hexes and the team 3, then 1. The third pass stands the team on
    // seen ground at the fog's edge, column 10, with all its moves (on this board 21 unexplored tiles lie within 3
    // hexes of it, and its reach is 14 tiles).
    const hired = act(teamBoard(), 0, hire(0), 1, TEAMS);
    const walked = act(hired, 0, move(1, boardTile(7, 11)), 1, TEAMS);   // costs 2: 1 move left
    const edge = withTeams(teamBoard(), [{ companyId: 0, number: 1, tile: boardTile(10) }]);
    const fog = edge.map.fog[0] as Uint8Array;
    const hidden = tilesWithin(boardTile(10), 3, 36, 25).filter((tile) => fog[tile] === 0);
    expect(hidden.length).toBeGreaterThan(0);
    for (const tile of hidden) {
      expect(actionBlocker(edge, 0, move(1, tile), TEAMS)).toBe("That ground has not been seen.");
    }
    for (const state of [hired, walked, edge]) {
      const unit = unitOf(state.map, 0, 1) as MapUnit;
      const allowed = new Set(reachable(state.map, unit, TEAMS));
      for (let tile = 0; tile < 36 * 25; tile++) {
        expect(actionBlocker(state, 0, move(1, tile), TEAMS) === null, `tile ${tile}`).toBe(allowed.has(tile));
      }
    }
  });
  ```

  And these, in `actions.units.test.ts`:
  - `"the hire's reasons, in order"`: orders 0 with the switch off: "No orders left this year."; the switch off
    (`teamBoard(MAP_TEST)`): "Dev teams are not part of this game."; city 1 and city 99: "That city has not been
    seen."; city 3: "A dev team is hired at one of the company's own offices."; a second hire with no branch: "No room
    for another dev team: 1 at most with 0 branches."; cash one dollar under the price: `Not enough cash: it costs
    $${unitPrice(state, TEAMS).toLocaleString("en-US")}.`
  - `"the walk's reasons, in order"`: team 2: "No such dev team."; tiles -1, 1.5 and 900: "No such tile."; its own
    tile: "Dev team 1 is already there."; `boardTile(20)`: "That ground has not been seen."; `boardTile(4)`: "A dev team
    cannot walk on water."; `boardTile(20)` seen by hand with its neighbours unexplored: "No way there over ground the
    company has seen."; `boardTile(9)`: "Too far this year: it takes 4 moves and Dev team 1 has 3 left." (the straight
    way crosses the hills, 1 + 2 + 1; the way round by row 11 is four land steps: 4 either way); after walks spending
    2 then 1, a walk to a land neighbour: "Too far this year: it takes 1 move and Dev team 1 has 0 left."
  - **(Review Focus 2)** `"an unexplored tile is refused as not seen, whatever its ground, and the walk's costs do not
    change with it"`: `boardTile(20)` as water, land and hills in turn: the reason is "That ground has not been seen."
    each time, and `walkCosts(map, 0, HQ, Infinity, TEAMS)` is the same each time.
  - `"a walk: free, no order, its cost off the moves, its event, and the rest of the moves for later"`: a walk to
    `boardTile(7, 11)` (cost 2): `movesLeft` 1, `ordersLeft` as it was, the cash as it was, event `{ kind: "unitMoved",
    companyId: 0, unit: 1, from: HQ, to: boardTile(7, 11), moves: 2 }`; then a walk costing 1 goes.
  - `"a disband: free, the team gone, its number free again"`: with `ordersLeft` raised by hand and a branch opened at
    city 3 (cap 2), hire 1 then 2, disband 1: `units` holds Dev team 2 only, event `{ kind: "unitDisbanded", companyId:
    0, unit: 1, tile: HQ }`; the next hire is Dev team 1; disbanding 5: "No such dev team."
  - **(Review Focus 4)** `"closing a branch keeps the teams above the cap and refuses the next hire, with its reason"`:
    with `ordersLeft` raised by hand, the branch at city 3 opened, two teams hired, the branch closed: both teams stay;
    a hire: "No room for another dev team: 1 at most with 0 branches."
  - **(Review Focus 4)** `"with cash at $0 a hire is refused for its price, and a walk and a disband still go"`: the
    branch at city 3 opened (cap 2) and one team hired, then `withMapCompany(…, { cash: 0 })`: a second hire (one order
    left) is refused with `Not enough cash: it costs …`; the team's walk to `boardTile(7, 11)` and then its disband are
    allowed and taken.
  - `"a company's teams are its own"`: with the Incumbent to move (`endTurns`), its walk of team 1 is "No such dev
    team." while the player holds a team 1; once it hires, `units` is sorted by company, then number.
  - `"with the switch off a walk and a disband find no team"` (`teamBoard(MAP_TEST)`: "No such dev team.").

  `src/map/fog.units.test.ts`: `"a walk shows the ground within 2 of the team, explored or not"` (a team walked from
  the HQ to `boardTile(6, 9)`, 3 moves: every tile within 2 of it has fog 2, among them tiles the player had never
  explored); `"a disband takes its sight away, and what it showed stays seen"` (then disbanded: those of its tiles out
  of the HQ's reach have fog 1); `"a company's team changes no other company's fog"`; `"a tile with one of the
  company's teams is always in its view"` (after every hire, walk and disband of the tests above); `"with no team the
  view is the offices' alone"` (`refreshView` on `TEAMS` and on `MAP_TEST` give equal fog for a state with no team).
  `src/map/startYear.units.test.ts`: `"the year opens with every team's moves set again"` (a team hired and walked 2,
  1 move left; every turn ended (`endTurns`) and `endYear`, then `opened`: 3 moves); `"a team may walk in the year it is
  hired"`.
- [ ] **Step 2: Run them.** `npx vitest run src/map/actions.units.test.ts src/map/fog.units.test.ts
  src/map/startYear.units.test.ts`. Expected: FAIL (`hireUnit` is not an action).
- [ ] **Step 3: Implement** as above; the comment over `MapEvent` in `types.ts` gains the three kinds and their fields.
- [ ] **Step 4: Run them, then the checks, the map with teams off (with and without `set=`) and the guard.**
  Expected: PASS; empty diffs; the guard prints nothing.
- [ ] **Step 5: Commit.**

  ```bash
  git add src/map/types.ts src/map/actions.ts src/map/fog.ts src/map/year.ts src/map/actions.units.test.ts \
    src/map/fog.units.test.ts src/map/startYear.units.test.ts
  git commit -m "map: hire, walk and disband a dev team, each with the rules' reasons; a team's sight in view; moves set again each year"
  ```

### Task 4: The year and the projection

**Files:**
- Create: `src/map/year.units.test.ts`, `src/map/project.units.test.ts`, `src/map/unitsFuzzKit.ts`,
  `src/map/units.fuzz.test.ts`, `src/map/units.replay.test.ts`, `src/ai/map/mapLayer.units.test.ts`
- Modify: `src/map/types.ts` (`MapLog.units`), `src/map/units.ts` (`hiresPaid`), `src/map/index.ts`, `src/map/year.ts`,
  `src/map/project.ts`, `src/ai/map/mapLayer.ts` (`orderRunway`), `docs/map-career-rules.md` (the order of a year)

**Interfaces:**
- Consumes: Tasks 1 to 3; `playYear`, `withMapCompany`, `newMapCareer` (testKit); `replayMapCareer`, `resolveYear`,
  `endYear`; `freshFog`; `takeBaselineTurn`, `takeRivalTurn`; `departmentWork`, `effectiveWork`, `qualityGain`
  (`src/engine/formulas`); `rulesForTurn`.
- Produces: `MapLog.units`, `MapProjection.units`, `hiresPaid`; teams in `endYear`, `projectYear` and `orderRunway`;
  `fuzzedCareer` (`src/map/unitsFuzzKit.ts`, for this task's two fuzz files only).

**The rules** (rulings 33, 34, 36 and 40):
- `endYear` works out each company's `unitWork(state.map, id, config)` once, keeps it by company, and hands it to
  `doWork`, which sets `desk.productWork = departmentWork(…) × bonusFactor(…) + teamWork`. The engine's `Desk` is not
  touched.
- `MapCosts` gains `upkeep` (the company's teams as the year ends × `unitUpkeep`) and `hired` (`hiresPaid` of its
  book); this `hired` is the price, not the `hired` parameter of `closeAccounts`, which counts people. The total gains
  both; the cash pays `costs.total − orders − paid.poaching − hired`. `closeBooks` also takes `hired` out of last
  year's costs; the upkeep stays.
- The teams of companies that go out are taken off before step 14: `units = map.units.filter((unit) =>
  closed[unit.companyId]?.out === null)`, worked out beside `offices`, and both `housed` (the map a newcomer's
  `freshFog` reads) and the closed map hold that list. A newcomer seated as the year its predecessor went out closes
  (`replacement.afterYears` 1; it is 2 today) must not start with the lost teams' sight.
- `MapLog.units` is `{ work, upkeep, hired }` by company id (0 for a company with no desk), present only when
  `map.units.length > 0` as the year ends or a book holds a `unitHired` event. `emptyMapLog` is unchanged.
- `projectYear`: `work.product` gains `unitWork(state.map, companyId, config, state.map.fog[companyId])`; the total gains
  the company's upkeep and `hiresPaid(book)`; `unpaid` loses `hiresPaid(book)`; `units: { work, upkeep, hired }` only
  when the company holds a team or its book holds a `unitHired` event. `projection.map` keeps its three keys.
- `orderRunway`'s burn gains `unitsOf(map, companyId).filter((unit) => unit.hiredTurn === state.turn).length ×
  unitUpkeep(state, config)`. Its signature does not change.
- `docs/map-career-rules.md`, "Order of a year": one line each under the year's opening (moves set again, ruling 32)
  and steps 4 (ruling 33), 9 (ruling 34), 12 and 14 (ruling 36); the one-tile paragraph stays as it is.

- [ ] **Step 1: Write the tests.**

  ```ts
  // src/map/year.units.test.ts
  it("a team's work is added to Product work where it stands as the year ends, after the tech valley's factor", () => {
    const plan = settingsAction(teamMap(), { marketing: 0 });   // the test file's own: the player's defaultPlan, patched
    const without = playYear(teamMap(), { 0: [plan] }, 1, TEAMS);
    const placed = withTeams(teamMap(), [{ companyId: 0, number: 1, tile: boardTile(13) }]);
    const withTeam = playYear(placed, { 0: [plan] }, 1, TEAMS);
    const work = unitWork(placed.map, 0, TEAMS);
    expect(work).toBe(2);
    expect(withTeam.log.career.companies[0]?.work.product).toBe((without.log.career.companies[0]?.work.product as number) + work);
    expect(withTeam.log.map.units?.work[0]).toBe(work);
  });
  ```

  And these, in `year.units.test.ts`:
  - `"a team's work builds the product"`: the quality gain is worked out apart from the reported work
    (`src/map/year.ts`, `doWork`), so it is pinned apart. In the two years of the test above, the player's
    `report.quality.gain` equals `qualityGain(report.quality.start, report.work.product, 1, rulesForTurn(TEAMS, 1))`,
    and the gain with the team is above the gain without it.
  - `"the catch-up multiplier applies to a team's work"` (B20). A startup's multiplier is 1, so this is the
    Incumbent's year: the player set ahead by hand (`withMapCompany(teamMap(), 0, { quality: 60, launched: true })`),
    with and without the Incumbent's team 1 on its HQ's tile, `boardTile(30)`. With the team, the Incumbent's
    `report.quality.catchUp` is true, its `work.product` is the other year's plus `unitWork(placed.map, 3, TEAMS)`, and
    its `quality.gain` equals `qualityGain(report.quality.start, report.work.product,
    rules.archetypes.incumbent.catchUpMultiplier, rules)` for `rules = rulesForTurn(TEAMS, 1)`.
  - `"a team is not a person"` (B20, ruling 33): in the first test's two years the player's `report.headcount`,
    `report.costs.salaries`, `report.costs.hiring` and `report.costs.moving`, and the company's `headcount` and
    `career.office` after the year, are the same with the team and without it.
  - `"crowding counts every company's teams on the tile as the year ends"`: the player's teams 1 and 2 and the
    Incumbent's team 1 on `boardTile(13)`: `units.work` is 2.4 for the player and 1.2 for the Incumbent.
  - `"upkeep for every team held as the year ends, none for one disbanded during it"`: two teams placed, one disbanded
    in the turn: `units.upkeep[0]` is one `unitUpkeep`; `report.costs.total` is the career's lines plus rent, compute,
    orders, upkeep and price, as `log.map` gives them.
  - `"the price is paid once: from the cash at the hire, in the year's costs, and not in last year's"`: a hire in year
    1: `report.cash.end` is the cash after the hire + revenue − (total − orders − poaching − price); next year's
    `lastCosts` is the total less moving, orders, poaching and the price, the upkeep kept.
  - `"a team hired and disbanded in one year costs its price, and no upkeep"` (the block present, `hired` the price,
    `upkeep` and `work` 0).
  - `"no team, no units block"`: `"units" in log.map` is false for `playYear(teamMap(), {}, 1, TEAMS)`.
  - **(Review Focus 4)** `"a company that goes out pays the year's upkeep and loses its teams; a newcomer in its seat
    starts with none"`: seat 1 with a team, its rescue spent and its cash far below $0 (as `year.parity.test.ts`'s
    `doomed`): its upkeep is in the log, its team is gone after the year, and in the year a newcomer takes the seat
    (`log.career.entrants`), seat 1 holds no team and its first hire is Dev team 1. Then the same on the test's own
    config with `career.replacement.afterYears` 1, the lost team standing far from every city: the newcomer takes the
    seat as that same year closes, its fog equals `freshFog(after.map, 1, config)`, and the tile the lost team stood
    on is not in its view.
  - **(Review Focus 4)** `"a company rescued keeps its teams"`: the same with the rescue not spent: rescued, team kept.
  - `"two companies may each have a Dev team 1"`.

  `src/map/project.units.test.ts`:
  - `"the projection's team work, upkeep and price are the year's"`: on `teamBoard(TEAMS, false)` (the Incumbent far
    away, so the player is alone, as `project.test.ts`'s alone case), a hire and a walk to `boardTile(7, 11)`, a plan
    with `hireLimit: 0`: `projection.units` equals `log.map.units` for the player; `projection.work.product`,
    `projection.costs` and `projection.cash` equal the report's `work.product`, `costs` and `cash.end`.
  - `"with no team the projection is as it was"`: on a state with no team, `projectYear(state, 0, plan, TEAMS)` equals
    `projectYear(state, 0, plan, MAP_TEST)`, and has no `units` key.

  `src/ai/map/mapLayer.units.test.ts`: `"a hire's runway, asked before it, is the runway after it"`
  (`orderRunway(state, 0, unitPrice, unitUpkeep, TEAMS)` equals `orderRunway(after the hire, 0, 0, 0, TEAMS)`);
  `"teams held from an earlier year add nothing to the burn: their upkeep is in last year's costs"`.

  `src/map/unitsFuzzKit.ts`: the fuzz's driver, `fuzzedCareer(seed)`, which gives each year's actions, states and
  logs. `fuzz.test.ts`'s own driver is private to that file, and a test file that imports another runs its tests again,
  so the driver lives in this helper, which both files below use. It is a test helper as `testKit.ts` is, not a test
  file to the boundary check: it draws from seeded streams as `fuzz.test.ts` does, and holds none of the forbidden
  strings.

  `src/map/units.fuzz.test.ts`: as `fuzz.test.ts`, on `TEAMS_DESIGN`, 8 careers; each mover first tries random
  actions, a hire, walk or disband among them (a walk to a random tile within 4 of one of its teams, the walk's numbers
  from its teams). After every year: `resolveYear` from the opening equals the stepped year; users conserved; no NaN;
  every team of a company in the game, on a tile its company has in view and not water, its moves from 0 to
  `units.moves`, its number unique in its company, at most `units.cap.max` a company, the list sorted; no team of a
  company that is out; `log.map.units` present exactly when a team was held at the year's end or hired. Over all
  careers, hires, walks and disbands are each taken at least once.

  `src/map/units.replay.test.ts`: `"fuzzed careers with teams replay to the same states and logs"`; `"a year stopped
  after any mover, cloned and resumed with the recorded actions, ends identically"` (years 1, 5 and 10 of each career:
  the movers' recorded actions up to the stop, `structuredClone`, then the rest, `endYear`: equal state and log).
- [ ] **Step 2: Run them.** `npx vitest run src/map/year.units.test.ts src/map/project.units.test.ts
  src/map/units.fuzz.test.ts src/map/units.replay.test.ts src/ai/map/mapLayer.units.test.ts`. Expected: FAIL in
  `year.units` (no team work, upkeep, price or block), `project.units` (its first case), `units.fuzz` and
  `mapLayer.units` (its first case). Some cases pass already on Task 3's code; they are guards, not failures to look
  for: among them `"no team, no units block"`, `"with no team the projection is as it was"`, `"teams held from an
  earlier year add nothing to the burn"`, and both `units.replay` cases (recorded actions replay whatever the year
  does with them).
- [ ] **Step 3: Implement** as above, and the rules doc's lines.
- [ ] **Step 4: Run them, then the checks, the race and the career, the map with teams off (with and without `set=`)
  and the guard.** Expected: PASS; `year.parity.test.ts` and every `project.test.ts` case pass unedited; empty diffs.
- [ ] **Step 5: Commit.**

  ```bash
  git add src/map/types.ts src/map/units.ts src/map/index.ts src/map/year.ts src/map/project.ts src/ai/map/mapLayer.ts \
    docs/map-career-rules.md src/map/year.units.test.ts src/map/project.units.test.ts src/map/unitsFuzzKit.ts \
    src/map/units.fuzz.test.ts src/map/units.replay.test.ts src/ai/map/mapLayer.units.test.ts
  git commit -m "map: dev teams in the year: their work where they stand, upkeep and price in the costs, gone with their company; the projection and the runway count them"
  ```

### Task 5: The bots' unit step

**Files:**
- Create: `src/ai/map/unitLayer.ts`, `src/ai/map/unitLayer.test.ts`, `src/ai/map/takeTurn.units.test.ts`
- Modify: `src/ai/map/takeTurn.ts`; under Departure 2 only, `src/state/mapStore.fullCareer.test.ts` (two constants and
  their comments)

**Interfaces:**
- Consumes: Tasks 1 to 4; `orderRunway`, `leavesRunway` (`mapLayer.ts`); `actionBlocker`; `mapViewFor`; `officesOf`,
  `cityOf`; `isCpuKind`, `rulesForTurn`; `replayMapCareer`; `newMapCareer`, `withTeams`, `TEAMS`, `TEAMS_DESIGN`.
- Produces: `UnitPolicy`, `unitPolicyOf`, `disbandChoice`, `hireChoice`, `walkChoice`; `botTurn`'s sixth parameter.

**The step** (ruling 37, Departure 3). `botTurn` takes, after the plan's poach and before the `nextOrder` loop, three
passes, each through its `take`: disbands while `disbandChoice` gives one; hires while `hireChoice` gives one; then a
walk for each of its teams by number, from a list made before the pass, when `walkChoice` gives one.
`takeRivalTurn` and `takeBaselineTurn` keep their signatures and the default policy.
- `unitPolicyOf`: a computer seat `{ most: personality.maxTeams, runway: personality.minRunway, disbandBelow:
  cpu.teamDisbandRunway }`; any other seat `{ most: baseline.maxTeams, runway: baseline.teamRunway, disbandBelow:
  cpu.teamDisbandRunway }`.
- `disbandChoice`: null when `disbandBelow` is null, the company holds no team, or `orderRunway(state, id, 0, 0, config)`
  is null or at least `disbandBelow`; else `{ kind: "disbandUnit", unit: its highest number }`.
- `hireChoice`: null when it holds `Math.min(policy.most, unitCap(…))` teams or more, or when `policy.runway` is a
  number and `orderRunway(state, id, unitPrice, unitUpkeep, config)` does not leave it (`leavesRunway`); else, among its
  office cities by id whose hire `actionBlocker` allows, the one with the most `teamWorkAt(map, tile, teamsOn(map, tile,
  { companyId, fog }) + 1, config)`, the first on a tie; null if none.
- `walkChoice` (no draw; the tests cannot pin every tie, so this is the algorithm):

  ```text
  unit = unitOf(map, companyId, n); null unless it exists and unit.movesLeft === units.moves
  fog = map.fog[companyId]; yearsLeft = rulesForTurn(config, turn).game.maxTurns − turn + 1
  { cost, prev } = walkCosts(map, companyId, unit.tile, Infinity, config)
  open = devTeam.work × devTeam.openGround
  best = { value: yearsLeft × teamWorkAt(map, unit.tile, teamsOn(map, unit.tile, { companyId, fog }), config),
           cost: 0, tile: unit.tile }                                       // staying
  for city of mapViewFor(state, companyId).cities, by id, with cost[city.tile] > 0:
    onTheWay = min(yearsLeft, max(0, ceil(cost[city.tile] ÷ units.moves) − 1))
    work = teamWorkAt(map, city.tile, teamsOn(map, city.tile, { companyId, fog }) + 1, config)
    value = (yearsLeft − onTheWay) × work + onTheWay × open
    take it when value > best.value, or value === best.value, best is not staying, and cost[city.tile] < best.cost
  null when best is staying; else step = best.tile, then step = prev[step] while cost[step] > unit.movesLeft
  null when step === unit.tile; else { kind: "moveUnit", unit: n, tile: step }
  ```

- [ ] **Step 1: Write the tests.**

  ```ts
  // src/ai/map/unitLayer.test.ts
  it("a rival's policy is its style's, the player's seat the baseline's", () => {
    const state = newMapCareer(1, TEAMS);
    expect([0, 1, 2, 3].map((id) => unitPolicyOf(state, id, TEAMS))).toEqual([
      { most: 2, runway: 1.5, disbandBelow: 0.5 },
      { most: 2, runway: 1, disbandBelow: 0.5 },
      { most: 2, runway: 3, disbandBelow: 0.5 },
      { most: 1, runway: 1.5, disbandBelow: 0.5 },
    ]);
  });
  ```

  And these, on `teamBoard()` with the mover set as the test needs:
  - `"a hire goes to the office city where a new team works best, the lower id on a tie"`, with the policy `{ most: 2,
    runway: null, disbandBelow: null }` so that the runway does not decide: the player scouts round `boardTile(13)`
    and opens a branch in city 1, the tech valley; `hireChoice` gives a hire in city 1 (× 2 against the HQ's × 1).
    With three of the Incumbent's teams placed on the tech valley (a crowd of 4: 2 × 0.5 = 1, as the consumer metro's
    1 alone), it gives city 0, the lower id.
  - `"no hire past its most or its cap, nor one that leaves less than its runway; none asked, it hires anyway"`. The
    runway's fixture is pinned, because on `TEAMS` a startup's first hire leaves exactly 3 years ((500,000 − 20,000) ÷
    (120,000 + 40,000)), the Bootstrapper's gate, and `leavesRunway` is `>=`: with the cash at $200,000 a hire leaves
    1.125 years ((200,000 − 20,000) ÷ 160,000), so it is refused at `runway: 1.5`, taken at `runway: 1` and taken with
    `runway: null`.
  - `"short of runway, every team goes, the highest number first"`: two teams placed with `hiredTurn: 0` (held from an
    earlier year, so their upkeep is not in ruling 24's burn) and the cash at $50,000: `orderRunway(…, 0, 0, TEAMS)` is
    50,000 ÷ 120,000, under 0.5 before and after each disband, and `disbandChoice` gives team 2, then team 1, then
    null. With the runway at 0.5 or more, or `disbandBelow` null: null. (Teams placed without `hiredTurn` count as
    hired this year: their upkeep is in the burn, a disband lifts the runway, and the pass can stop at one team.
    Decision 9 holds for teams held from an earlier year.)
  - `"a walk toward the seen city with the most work over the years left, as far as this year's moves reach"`: on
    `teamBoard()` with the player's fog set to 1 everywhere, a team at the HQ in turn 1 walks toward city 1, the tech
    valley; the move's tile is the last tile of cost 3 or less on the `prev` path back from the tech valley's tile.
  - `"staying wins a tie, then the shorter walk, then the lower city id"`.
  - `"in the last year a team walks only to a city it reaches this year"` (Departure 3), on `teamStrip()` at turn 49:
    a team at column 0, the consumer metro (× 1), stays, the tech valley 9 moves away being worth only open ground's ×
    0.5 for the year left; a team at column 6 (open ground, × 0.5) walks to column 9, the tech valley 3 moves away,
    since it works there this year (× 2). Under the design file's count it would stay: 0 × 2 + 1 × 0.5 ties staying.
  - `"a team that has walked this year does not walk again"` (`movesLeft` below 3: null).
  - **(Review Focus 2)** `"what the company cannot see changes nothing"`: a rival team placed on a tile out of the
    player's view, and the type of a city it has not seen changed: `disbandChoice`, `hireChoice` and `walkChoice` give
    the same.

  `src/ai/map/takeTurn.units.test.ts` (careers of 10 years on `TEAMS_DESIGN`, seeds 1 to 20, as `takeTurn.test.ts`'s
  sweeps):
  - `"who hires in 1990: the Blitzscaler, the Incumbent and the baseline bot; not the Bootstrapper"`: in each 1990 the
    Blitzscaler's, the Incumbent's and the baseline bot's turns each hold one `hireUnit`. A startup's runway after a
    hire is about 1.9 years (cash $400K less the $25K price, over a $150K payroll plus $50K upkeep), above the
    Blitzscaler's 1 and the baseline's 1.5, under the Bootstrapper's 3: in a 1990 in which it did not raise, the
    Bootstrapper hires none.
  - `"no hire leaves a bot under its policy's runway"` (for every hire in the sweep, `orderRunway` with the price and
    the upkeep, on the state before it, `leavesRunway`).
  - `"every walk ends on ground its company had seen, never on water"`; `"every disband in the sweep was taken under
    the line"`.
  - `"a turn is the same twice"` (pure: `takeRivalTurn` twice `toEqual`).
  - `"careers with teams replay from their records"` (`replayMapCareer` equals each career's last state).
  - `"no team allowed, careers are today's, state for state and log for log"`: 10 seeds × 15 years by `botTurn`'s seats
    on `TEAMS` with every `maxTeams` and `baseline.maxTeams` at 0, against the same on `MAP_TEST`: equal states and
    logs every year.
- [ ] **Step 2: Run them.** `npx vitest run src/ai/map/unitLayer.test.ts src/ai/map/takeTurn.units.test.ts`. Expected:
  FAIL (no module `./unitLayer`).
- [ ] **Step 3: Implement** `unitLayer.ts` (its file comment: three passes, no draw, a pure function of the state) and
  `botTurn`'s step.
- [ ] **Step 4: Run the two new test files, then `npx tsc -b` and `npx eslint . --max-warnings=0`.** Expected: PASS,
  and no output. `npm test` waits for Step 6: the store's full-career test is expected to fail until Step 5.
- [ ] **Step 5: The full-career store test (Departure 2).** Run `npx vitest run src/state/mapStore.fullCareer.test.ts`.
  Expect `"to its last year"` to fail on seed 4: the bots hire now, so the shipped careers play differently (a build
  of Tasks 1 to 5 made for this plan's review had the player fired in 1995 there, "expected 6 to be 49"). Whether it
  fails or not, play seeds 1 to 40 with a temporary test file that runs that test's store loop and prints each
  career's end, the year and how it ends (deleted before the commit). Set `TO_THE_LAST_YEAR` to the lowest seed whose
  career reaches 2038 with the player in the game (12 in the review's build: a cross-check, not a number to copy).
  Keep `OUT_EARLY` if its career still ends early, else move it to the lowest seed that does. Rewrite each constant's
  one-line comment to what the scan shows for its seed, the year and how the career ends: seed 1's "is fired in 2004"
  may no longer be true while its test still passes. Change nothing else in the file, and say what changed in the
  task's report. If both tests pass and both comments still hold, leave the file alone.
- [ ] **Step 6: Run the checks (`npm test` now), the race and the career, the map with teams off (`set=` only, from
  now on) and the guard.** Expected: PASS; the existing `takeTurn.test.ts` and `mapLayer.test.ts` pass unedited (their
  seed 8 pins and the action whitelist play on the design's numbers, with no team); empty diffs; the guard prints
  `src/state/mapStore.fullCareer.test.ts` alone if Step 5 changed it, else nothing.
- [ ] **Step 7: Commit** (and `src/state/mapStore.fullCareer.test.ts` only if Step 5 changed it).

  ```bash
  git add src/ai/map/unitLayer.ts src/ai/map/takeTurn.ts src/ai/map/unitLayer.test.ts src/ai/map/takeTurn.units.test.ts
  git commit -m "ai: the bots' dev teams: shed them when short of runway, hire where a team works best, walk toward the best seen city"
  ```

### Task 6: The simulator

**Files:**
- Create: `src/sim/mapPilots.units.test.ts`, `src/sim/runMap.units.test.ts`, `src/sim/mapReport.units.test.ts`
- Modify: `src/sim/mapPilots.ts`, `src/sim/runMap.ts`, `src/sim/mapReport.ts`, `scripts/sim.ts`,
  `docs/map-career-rules.md` ("How the simulator measures the targets"), `README.md` (the `npm run sim:map` row)

**Interfaces:**
- Consumes: Task 5's `botTurn`, `unitPolicyOf`, `UnitPolicy`; `summarizeCareers`, `checkCareerTargets`, `checkLoophole`
  (`careerReport.ts`); `median`, `SEATS` (`report.ts`); `unitsOf`.
- Produces: the pilots, the facts, `checkMapTargets`'s fourth argument, `batchWords` and the report block (Shared
  contract).

**What changes** (ruling 38).
- `pilotOf(orderOf, policyOf?)`: the policy defaults to `unitPolicyOf`. `neverHiresPilot` plays the baseline's orders
  with `{ ...baseline policy, most: 0 }`; `alwaysHiresPilot` the baseline's orders with `{ most:
  config.map.units.cap.max, runway: null, disbandBelow: null }`. The other pilots keep the baseline's policy, the
  never-expands pilot included.
- `runMapCareer` records `teams` and `teamWork` at each checkpoint year (`unitsOf(after.map, seat).length`; `log.map.units
  ?.work[seat] ?? 0`) and `teamsHired`, the `unitHired` events in every log.
- The seventh check: id `"never-hires"`, label `Never-hires pilot wins ${percent(low)} to ${percent(high)} of the
  baseline bot's share`, detail `${percent(pilot)} of ${percent(bot)}`, pass when the bot's share is above 0 and
  `billionths(low × bot) ≤ billionths(pilot) ≤ billionths(high × bot)`. `formatMapReport` prints it after the sixth
  line when `pilots.neverHires` is given, and keeps the career's five out of it (`five` filters both new ids).
- The block, printed after the branches table and before "Wins by the type of the home city", only when some career's
  `teamsHired` is above 0, in the branches table's `wide` rows: `Dev teams as the year closes (medians of companies in
  the game)`, then the heads `median`, `with a team`, `team work`, then for each checkpoint year and style the median
  teams (one decimal), the share holding one, and the median team work (one decimal).
- `scripts/sim.ts`: the never-hires batch right after "Never expands", and "Hires dev teams whenever it can" last
  among the loopholes, both only when the run's `config.map.units.cap.max > 0`; the seventh check from
  `pilots?.neverHires`; `Seeds … , ${batchWords(times.length)}, …`. With the switch off a run is Phase 4's, line for
  line. `strict=1` leaves the seventh check out (Decision 10, ruling U4): the exit code is 1 when a check other than
  `"never-hires"` fails, `checks.some((check) => check.id !== "never-hires" && !check.pass)`. Its line is printed
  all the same, PASS or FAIL.
- The rules doc's simulator section: the two pilots, the seventh target, and seven batches (about four minutes a
  batch of 1,000 on the build machine, so about half an hour: the saved Phase 4 baseline gives 24.2 s for a batch of
  100). Its sentence on `strict=1` still says six: it exits with code 1 when any of the six fails, and the seventh,
  printed under them, is decided on 5,000 careers as a flag is (ruling 38, whose own text is not edited).
- `README.md`, the `npm run sim:map` row (line 42, which says four pilots, six targets, three loophole verdicts and
  about nine minutes): six pilots; seven targets, the seventh decided on 5,000 careers; four loophole verdicts; with
  `set=map.units.cap.max=0` the run is the four-pilot one of before teams; the time as the rules doc's section gives
  it. The check's row (line 49) is Task 10's.

- [ ] **Step 1: Write the tests.**

  ```ts
  // src/sim/mapReport.units.test.ts (won() as in mapReport.test.ts: careers that differ only in who won)
  it("the seventh target: from 0.4 to 0.8 of the bot's share, both ends in", () => {
    const real = runMapCareer(1, MAP_CAREER_DESIGN);
    const check = (pilot: [number, number], bot: [number, number]) => {
      const checks = checkMapTargets(won(real, ...bot), won(real, 1, 10), MAP_CAREER_DESIGN, won(real, ...pilot));
      expect(checks).toHaveLength(7);
      return checks[6];
    };
    expect(check([2, 10], [5, 10])).toMatchObject({ id: "never-hires", pass: true, detail: "20.0% of 50.0%",
      label: "Never-hires pilot wins 40.0% to 80.0% of the baseline bot's share" });
    expect(check([4, 10], [5, 10]).pass).toBe(true);
    expect(check([1, 10], [5, 10]).pass).toBe(false);
    expect(check([5, 10], [5, 10]).pass).toBe(false);
    expect(check([0, 10], [0, 10])).toMatchObject({ pass: false, detail: "0.0% of 0.0%" });
    expect(checkMapTargets(won(real, 5, 10), won(real, 1, 10), MAP_CAREER_DESIGN)).toHaveLength(6);
  });
  ```

  And these:
  - `mapReport.units.test.ts`: `"the report prints the seventh line under the sixth, and none without the pilot"`;
    `"the teams' block stands between the branches and the wins, and only when a team was hired"` (careers on
    `TEAMS_DESIGN`: its title and heads present, its rows before "Wins by the type of the home city"; on
    `MAP_CAREER_DESIGN`: no such title); `"batches in words"` (`batchWords` of 1, 5 and 7: "one batch", "five
    batches", "seven batches").
  - `mapPilots.units.test.ts` (on `TEAMS_DESIGN`): `"never hires: no team, ever"`; `"hires whenever it can: as many as
    the cap allows, with any runway, and never disbands"` (a 1990 with its runway after a hire cut under 1.5: it still
    hires; no `disbandUnit` in a 10-year career); `"the never-expands pilot keeps the baseline's teams"` (seed 1's 1990:
    a `hireUnit`, no `openOffice` or `scout`); `"a pilot's career replays"`; `"a pilot plays a player's seat only"`.
  - `runMap.units.test.ts`: `"it records the teams and their work at each checkpoint, and the hires"` (seed 1 on
    `TEAMS_DESIGN` against `playMapCareer`'s years); `"with teams off, none"` (`MAP_CAREER_DESIGN`: `teamsHired` 0,
    every entry 0).
- [ ] **Step 2: Run them.** `npx vitest run src/sim/mapPilots.units.test.ts src/sim/runMap.units.test.ts
  src/sim/mapReport.units.test.ts`. Expected: FAIL.
- [ ] **Step 3: Implement** as above, and the rules doc's section and the README's row.
- [ ] **Step 4: Run them, then the checks, the race and the career, the map with teams off, the guard, and one run
  with teams on:** `npm run sim:map -- games=20`. Expected: PASS; empty diffs; the run prints seven batches, the seventh
  target's line and the teams' block, with no error.
- [ ] **Step 5: Commit.**

  ```bash
  git add src/sim/mapPilots.ts src/sim/runMap.ts src/sim/mapReport.ts scripts/sim.ts docs/map-career-rules.md \
    README.md src/sim/mapPilots.units.test.ts src/sim/runMap.units.test.ts src/sim/mapReport.units.test.ts
  git commit -m "sim: dev teams in the map simulator: the never-hires and hires-whenever pilots, the seventh target, and the teams at each checkpoint"
  ```

### Task 7: The panels' words

**Files:**
- Create: `src/ui/map/mapOrders.units.test.ts`, `mapCity.units.test.ts`, `mapYear.units.test.ts`,
  `rivalBeats.units.test.ts`, `mapHelp.units.test.ts`, `mapTour.units.test.ts` (all in `src/ui/map/`)
- Create or modify: `src/ui/map/mapProbe.units.test.ts` (Tasks 7 and 8 share it: whichever is built first creates it
  and exports `createMapProbe`; the other adds its cases)
- Modify: `src/ui/map/mapOrders.ts`, `mapCity.ts`, `mapYear.ts`, `rivalBeats.ts`, `mapHelp.ts`, `mapTour.ts`,
  `mapProbe.ts`; `src/ui/map/mapHelp.test.ts` (`MAP_SECTIONS` only)

**Interfaces:**
- Consumes: Tasks 1 to 4 (`unitsOf`, `unitCap`, `unitPrice`, `unitUpkeep`, `walkCost`, `reachable`, `talentAt`,
  `teamsOn`, `crowdingOf`, `actionBlocker`, `mapViewFor`, `tileDistance`, `tilesWithin`, from `src/map`'s index);
  `seenCityOn`, `cityTypeName`, `money`; `teamBoard`, `boardTile`, `withTeams`, `act`, `TEAMS`; `board`, `tileAt`,
  `cityName` (`testBoard.ts`).
- Produces: `TeamRow`, `TeamsView`, `OrdersView.teams`; `TileTeams`, `TileView.teams`; `YearTeams`,
  `MapYearView.teams`; the beats' new lines; the help's section and the tour's sentence; seven probe methods, and
  `createMapProbe` exported.

**The words** (Decisions 5, 6 and 11; every number from the config):
- Summary: `${held} of ${cap} dev ${cap === 1 ? "team" : "teams"} · ${money(held × upkeep)} a year`; null with the
  switch off, and then `rows` and `here` are empty.
- A row: `name` "Dev team 1"; `place` a city's name (`seenCityOn`) or the ground's ("Open land", "Hills"); `rate`
  `talentAt(map, tile, config) × crowdingOf(teamsOn(map, tile, { companyId: 0, fog }), config)`, as the Shared
  contract has it (not `teamWorkAt ÷ devTeam.work`, which can differ in the last bit once `work` is tuned off 1).
- `here`: `hire:${cityId}`, "Hire a dev team here", detail `${money(price)} now, then ${money(upkeep)} a year. A team
  here works at × ${talent}.`, question `Hire a dev team in ${name} for ${money(price)}? It costs ${money(upkeep)} a year
  to keep. It cannot be undone.`; `move:${n}:${tile}`, `Move Dev team ${n} here (${k} of ${m} moves)` (without the
  bracket when there is no way), detail "Free, and takes no order.", no question; `disband:${n}`, `Disband Dev team
  ${n}`, detail "Free. Its upkeep stops.", question `Disband Dev team ${n}? Its upkeep stops, and a new team costs
  ${money(price)}. It cannot be undone.` `blocked` is `actionBlocker`'s.
- Taken this year: "Hired Dev team 2 in Larkfield", "Moved Dev team 1", "Disbanded Dev team 1".
- `TileView.teams`: the player's numbers on the tile; rivals' counts by seat, only where the tile is in view; `rate`
  `A dev team here works at × ${talent} (${cityTypeName(type).toLowerCase()}).` on a city, `… (open ground).` off one;
  null on water, unexplored ground or with the switch off. The early return for unexplored ground has no team and
  no rate.
- `MapYearView.teams`: the player's `unitHired` and `unitDisbanded` events in words ("You hired Dev team 1 in
  Larkfield.", "You disbanded Dev team 1."); `hired` and `upkeep` from `log.map.units` (0 without the block); `work`
  `Dev teams did ${work.toFixed(1)} of your ${product.toFixed(1)} Product work.` when the player's team work is above
  0, `product` from `log.career.companies[0].work.product`.
- `beatLines`: `unitHired` whose city's tile is in the player's view: `${name} hired a dev team in ${city}.`;
  `unitMoved` ending in view: `${name} moved a dev team to ${city}.` onto a city the player has seen, else `${name}
  moved a dev team into your view.`; `unitDisbanded`: none.
- `mapHelp`: with the switch on, a "Dev teams" section after "Campaigns and poaching": what a team is for; hired with an
  order where you have an office, its price and upkeep; `cap.base` and `cap.perBranch` a branch, `cap.max` at most; it
  walks `moves` hexes a year over ground you have seen, hills taking `hillsCost`, never water, for free; its work where
  it stands, each type's talent and open ground's; teams sharing a tile, anyone's, each do less; its sight; rivals'
  teams seen only where you can see the ground now. The "Orders" section names a hire among the orders that take one,
  and a walk and a disband among those that take none. `MAP_SECTIONS` in `mapHelp.test.ts` gains "Dev teams" after
  "Campaigns and poaching": the one existing test line this phase changes.
- `mapTourSteps`: with the switch on, the "office" step's text ends with " A dev team, hired with an order where you
  have an office, walks the map and builds your product faster."
- `mapProbe`: `units()` (`{ number, tile, movesLeft }` of the player's), `hireable()` (the player's office cities whose
  hire is not blocked), `reachable(n)`, `inView(tile)`, `hiddenRivalUnits()` (rivals' teams on tiles the player does not
  have in view); `farthest(n)` (the tile of `reachable(n)` at the greatest `tileDistance` from team `n`, the lower
  index on a tie; null when it reaches none, or with no such team) and `sight(n)` (`tilesWithin` the team's tile and
  `units.sight`, on the map's width and height; `[]` with no such team). Task 10 drives them: the browser check has
  no hex arithmetic and no grid size of its own, so the two tiles its walk needs come from here. `createMapProbe` is
  exported so that a node test can make a probe from a hand-made link (the approved plan lists the probe among the
  modules with tests); `installMapProbe` and the `window` global are as they were.

- [ ] **Step 1: Write the tests.**

  ```ts
  // src/ui/map/mapCity.units.test.ts
  it("a city seen but out of view lists no rival team", () => {
    // (Review Focus 2) City 3's tile, taken out of the player's view by hand, with one of the Incumbent's teams on it.
    const placed = withTeams(teamBoard(), [{ companyId: 3, number: 1, tile: boardTile(9) }]);
    const fog = (placed.map.fog[0] as Uint8Array).slice();
    fog[boardTile(9)] = 1;
    const state = { ...placed, map: { ...placed.map, fog: placed.map.fog.map((own, id) => (id === 0 ? fog : own)) } };
    const view = tileView(state, boardTile(9), TEAMS);
    expect(view.fog).toBe(1);
    expect(view.city).not.toBeNull();
    expect(view.teams).toEqual({ yours: [], rivals: [], rate: "A dev team here works at × 1 (finance hub)." });
  });
  ```

  And these:
  - `mapOrders.units.test.ts`: `"each team order's block is the rules' own words"` (every option of `teams.here` on
    several tiles, before and after a hire: `blocked === actionBlocker(…)`); `"the summary and the rows"` ("0 of 1 dev
    team · $0 a year" at the start; after a hire "1 of 1 dev team · " and the upkeep; one row, "Dev team 1", the HQ's
    name, its rate and 3 moves); `"what a tile offers: a hire on a city, a walk for each team not on it, a disband for
    each on it"` (keys on the HQ, on `boardTile(7, 11)` and on city 3's tile); `"a walk's label gives its cost and the
    moves left, and none where there is no way"`; `"a hire and a disband ask first, a walk does not"`; `"with the
    switch off there is no Dev teams group"` (`summary` null, `rows` and `here` empty on `teamBoard(MAP_TEST)`);
    `"orders taken this year, in words"`.
  - `mapCity.units.test.ts`: `"your teams and the rivals' in view on the tile, and what a team works at there"`
    (`yours` `[1]`; `rivals` `[{ name: "Nimbus", count: 1 }]` on an in-view tile; `rate` "A dev team here works at × 2
    (tech valley)." on a seen tech valley and "… × 0.5 (open ground)." off a city); `"no rate on water, on unexplored
    ground, or with the switch off"`.
  - `mapYear.units.test.ts`: `"the year's teams: your hires and disbands in words, the price, the upkeep and their share
    of your Product work"` (from a played year: the work line has one decimal on each side); `"a year with no team says
    nothing of them"` (`lines` empty, `hired` and `upkeep` 0, `work` null).
  - `rivalBeats.units.test.ts` (on `board()`, events made by hand): `"a rival's hire is told only in a city in your
    view"` (city 3: "Nimbus hired a dev team in …"; city 2: "Nimbus made no move you could see."); **(Review Focus 2)**
    `"a rival's hire in a city out of view gives no line"` (city 3 with the player's fog there set to 1); `"a walk is
    told only where it ends in view"` (onto city 3's tile: "Zipp moved a dev team to …"; onto `tileAt(8)`: "Zipp moved
    a dev team into your view."; onto `tileAt(20)`: no line); `"a disband is never told"`.
  - `mapHelp.units.test.ts`: `"a Dev teams section after Campaigns and poaching, with the config's numbers"`, on
    numbers the test sets itself, since Task 11 tunes the shipped ones (Decision 1): `withMap({ units: { cap: { base: 1,
    perBranch: 1, max: 4 }, moves: 3, devTeam: { ...MAP_CAREER.map.units.devTeam, talent: {
    ...MAP_CAREER.map.units.devTeam.talent, techValley: 2 } } } }, MAP_CAREER)` gives "4 at most", "3 hexes a year"
    and "× 2"; the same with `moves: 4` and `techValley: 3` gives "4 hexes a year" and "× 3". `"none with the switch
    off"` (the first config with `max: 0`); `"Orders names a hire among the orders that take one"`; `"the section says
    no turn, quarter or sound"`.
  - `mapProbe.units.test.ts`, a probe made by `createMapProbe` from a hand-made link (`game` a planning game on
    `teamBoard()` with the player's team 1 on its HQ's tile and two of the Incumbent's placed by `withTeams`, one on
    `boardTile(9)`, in the player's view, and one on `boardTile(20)`, out of it; `config` `TEAMS`; no view, no scene, a
    runner with no timings): `"the probe's teams"`: `units()` is `[{ number: 1, tile: HQ, movesLeft: 3 }]`;
    `hireable()` is `[]` at the cap and `[0]` without the player's team; `reachable(1)` equals `reachable(state.map,
    unit, TEAMS)`; `inView(boardTile(9))` is true and `inView(boardTile(20))` false; `hiddenRivalUnits()` is 1.
    `"the probe's farthest tile and a team's sight"`: `farthest(1)` is the lowest-index tile among those of
    `reachable(state.map, unit, TEAMS)` at the greatest `tileDistance` from the HQ, found by the test's own loop;
    `sight(1)` holds 19 tiles (the HQ stands clear of the edge), each within 2 of it; with the team's `movesLeft` 0
    `farthest(1)` is null; for team 2, which the player does not have, `farthest(2)` is null and `sight(2)` `[]`.
  - `mapTour.units.test.ts`: `"the orders step says a word on dev teams when they are on, none when off"`; `"still no
    turn or quarter"`.
- [ ] **Step 2: Change `MAP_SECTIONS` in `src/ui/map/mapHelp.test.ts`** to `["The map", "Your home city", "Offices and
  reach", "Orders", "Scouting", "Campaigns and poaching", "Dev teams", "Rent and compute"]`, and nothing else.
- [ ] **Step 3: Run them.** `npx vitest run src/ui/map`. Expected: FAIL (no `teams` in the views; no section).
- [ ] **Step 4: Implement** as above. `mapHelp.ts` and `mapTour.ts` still import nothing but types from `src/map` (the
  first screen shows the help).
- [ ] **Step 5: Run them, then the checks and the guard.** Expected: PASS; the guard lists `src/ui/map/mapHelp.test.ts`
  alone, one line.
- [ ] **Step 6: Commit.**

  ```bash
  git add src/ui/map/mapOrders.ts src/ui/map/mapCity.ts src/ui/map/mapYear.ts src/ui/map/rivalBeats.ts \
    src/ui/map/mapHelp.ts src/ui/map/mapTour.ts src/ui/map/mapProbe.ts src/ui/map/mapHelp.test.ts \
    src/ui/map/mapOrders.units.test.ts src/ui/map/mapCity.units.test.ts src/ui/map/mapYear.units.test.ts \
    src/ui/map/rivalBeats.units.test.ts src/ui/map/mapHelp.units.test.ts src/ui/map/mapTour.units.test.ts \
    src/ui/map/mapProbe.units.test.ts
  git commit -m "ui: dev teams in the map career's words: orders with the rules' reasons, the city, the year's report, rivals' moves in view, How to play and the tour"
  ```

### Task 8: The 3D map

**Files:**
- Create: `src/scene/mapScene.units.test.ts`, `src/world/map/mapLayout.units.test.ts`,
  `src/world/map/mapPieces.units.test.ts`, `src/world/map/mapLook.units.test.ts`,
  `src/world/map/HexMapSystem.units.test.ts`
- Create or modify: `src/ui/map/mapProbe.units.test.ts` (shared with Task 7: whichever is built first creates it and
  exports `createMapProbe`; the other adds its cases)
- Modify: `src/world/types/map.ts`, `src/scene/mapScene.ts`, `src/world/map/mapLayout.ts`, `mapPieces.ts`, `mapLook.ts`,
  `HexMapSystem.ts`, `testKit.ts` (all in `src/world/map/` but the first two), `src/ui/map/mapProbe.ts` (`sceneUnits`,
  `sceneReach`)

**Interfaces:**
- Consumes: `mapViewFor` (its `units`), `withTeams`, `teamBoard`, `boardTile`, `TEAMS`; `tileAtPoint`, `tileCentre`,
  `mapLayout`, `CITY_RADIUS`, `OFFICE_SLOTS`, `TILE_TOP`, `ISO_LEAN`; `bakeModel`; `colourOf`, `PLAYER_COLOUR`.
- Produces: `MapUnitMark`, `MapScene.units` and `reach`, `MapSceneInput.reach`, `UNIT_TOP`, `UNIT_SLOTS`,
  `unitGeometry`, `REACH_LIFT`, `tileColour`'s `reach`, the mesh `map:units`, `handScene`'s `units` and `reach`,
  the probe's `sceneUnits()` and `sceneReach()`.

**What changes** (B17, C4, Departure 4, Decision 7).
- `mapSceneFor`: `units` from `mapViewFor(state, 0).units`, grouped by tile in tile order; on each tile by seat, then
  number, `slot` 0 to 3; a fifth team on a tile gets no mark. `reach`: a `Uint8Array` with 1 on the tiles given;
  `null` when no list is given, or an empty one (the screen passes the focus's reach for every scene, and with no
  team focused that is an empty list). `sameMapScene` compares both.
- `UNIT_SLOTS`: four places in the front half of a tile (where `x + z > 0`), about 0.34 from its centre, clear of the
  city's piece (`CITY_RADIUS`) and of every banner's foot (radius 0.04 round each `OFFICE_SLOTS` point). The van:
  `bakeModel("map:unit", …)`, a small van or rover built white, at most `UNIT_TOP` tall, its footprint within 0.06 of
  its origin.
- `HexMapSystem`: the mesh `map:units`, made when first needed and anew only to hold more (as the banners'), casting
  shadows; one instance a mark at `tileCentre + UNIT_SLOTS[slot]` on `TILE_TOP`, in `companyColour(scene, seat)`. A
  scene with no mark sets the kept mesh's count to 0 and hides it, as the banners' is kept; `dispose` frees
  `map:units` with the rest (its list of meshes is written by hand, `HexMapSystem.ts:148-158`). The tiles' colour is
  `tileColour(ground, fog, tint, scene.reach?.[tile] === 1)`. The file's comments say eleven meshes and 23 draw
  calls at most; `MAP_DRAW_CEILING` stays 100.
- No browser check runs in this task (the side checkout runs none), and `scripts/map-check.mjs` is not touched here.
  Its two revealed maps are the bots' play on `MAP_CAREER`, so once this task and Task 5 are in one tree they carry
  vans and draw 19 at rest, 2 above its ceiling of 17: Task 9, the first to run the browser on that tree, moves the
  ceiling (ruling U7).
- `tileColour(…, reach = false)`: with `reach`, the colour as before mixed toward white by `REACH_LIFT`; an unexplored
  tile stays `STEEL`.
- `handScene`: `units?: readonly { seat; tile }[]`, slots in the order given on each tile; `reach?: readonly number[]`.
  Defaults: `[]` and `null`.
- `mapProbe`: `sceneUnits()`: the shown scene's marks as `{ seat, tile }`, or null. `sceneReach()`: the tiles the
  shown scene draws as reached (its `reach` is 1), ascending; null when it draws none, or with no scene. Task 10
  reads from it the reach the page draws (Review Focus 5). `createMapProbe` is exported, if Task 7 has not done it.

- [ ] **Step 1: Write the tests.**

  ```ts
  // src/world/map/HexMapSystem.units.test.ts. full(), shown() and casters() are copied from HexMapSystem.test.ts (an
  // existing test file is not edited, and does not export them); withMarks(scene) adds marks on six tiles in view.
  it("at most eleven meshes and 23 draw calls with teams on the map", () => {
    for (const [width, height] of [[36, 25], [128, 80]] as const) {
      const map = shown(withMarks(full(width, height)));
      expect(map.meshCount()).toBeLessThanOrEqual(11);
      expect(map.meshCount() + casters(map) + 4).toBeLessThanOrEqual(23);
      expect(map.meshCount() + casters(map) + 4).toBeLessThan(MAP_DRAW_CEILING);
      map.dispose();
    }
  });
  ```

  And these:
  - `HexMapSystem.units.test.ts`: `"no team, no mesh for them"`; `"a van for each mark, in its company's colour, at its
    slot"` (count, colour and translation of each instance); `"the vans cast shadows"`; `"the reach is drawn brighter
    through the tiles' own colours, at no extra draw call"` (the reached tiles' instance colours are `tileColour(…,
    true)`, the others' as before; `meshCount` the same as with `reach` null); `"the mesh grows to hold more"`;
    `"when the last van goes none is drawn, and the mesh count is as before the vans"` (a map with vans, then the
    same map with none: `map:units` is kept with count 0 and not visible, and `meshCount()` is what it was before the
    first van); `"dispose takes the vans' mesh down too"` (after a map with vans, `dispose` frees `map:units` once
    and `root.children` is empty).
  - `mapScene.units.test.ts` (on `teamBoard()` with `withTeams`): `"your teams always, a rival's only on a tile in
    your view"`; **(Review Focus 2)** `"a rival's team out of view is not drawn"`; `"a van for each team, by seat then
    number on its tile, four at most"` (five teams on one tile in view: four marks, slots 0 to 3); `"the reach: 1 on
    the tiles given, else none"`; `"an empty reach gives null"` (`reach: []`); `"sameMapScene tells scenes apart by
    their teams and their reach"`; `"no team, no reach: the scene is as it was"` (`units` `[]`, `reach` null).
  - `mapLayout.units.test.ts`: `"four places, each in the front half, clear of the city and the banners' feet"`;
    `"every point of a van lies over its own tile as the ray leans, so the ground picker finds it"` (for every tile of
    a 36 × 25 layout, every slot, the footprint's corners at heights 0 and `UNIT_TOP`: `tileAtPoint(layout, { x: c.x +
    s.x + dx − ISO_LEAN.x × h, z: c.z + s.z + dz − ISO_LEAN.z × h })` is the tile).
  - `mapPieces.units.test.ts`: `"the van stands within UNIT_TOP and its footprint"` (its bounding box); `"it is built
    white, so its instance colour is its company's"`.
  - `mapLook.units.test.ts`: `"the reach brightens every ground, fog and tint"` (each channel at least as high, their
    sum higher); `"an unexplored tile stays steel"`; `"without the reach the colour is as before"`.
  - `src/ui/map/mapProbe.units.test.ts`, a probe made by `createMapProbe` from a hand-made link whose `scene` gives
    `mapSceneFor({ state, seed: 1, career: 1, reach })` for `teamBoard()` with the player's team on its HQ's tile:
    `"the probe's scene: its marks and its reach"` (`sceneUnits()` is `[{ seat: 0, tile: HQ }]`; with `reach:
    [boardTile(7), boardTile(5)]`, `sceneReach()` is those two tiles, ascending; with no reach given, and with no
    scene, `sceneReach()` is null; with no scene `sceneUnits()` is null). It uses nothing later than Task 1, as the
    rest of this task.
- [ ] **Step 2: Run them.** `npx vitest run src/scene src/world/map src/ui/map/mapProbe.units.test.ts`. Expected: FAIL.
- [ ] **Step 3: Implement** as above.
- [ ] **Step 4: Run them, then the checks and the guard.** Expected: PASS; `HexMapSystem.test.ts`, `hexPicking.test.ts`,
  `mapScene.test.ts` and the world's fence pass unedited.
- [ ] **Step 5: Commit.**

  ```bash
  git add src/world/types/map.ts src/scene/mapScene.ts src/world/map/mapLayout.ts src/world/map/mapPieces.ts \
    src/world/map/mapLook.ts src/world/map/HexMapSystem.ts src/world/map/testKit.ts src/ui/map/mapProbe.ts \
    src/scene/mapScene.units.test.ts src/world/map/mapLayout.units.test.ts src/world/map/mapPieces.units.test.ts \
    src/world/map/mapLook.units.test.ts src/world/map/HexMapSystem.units.test.ts src/ui/map/mapProbe.units.test.ts
  git commit -m "world: dev teams on the 3D map: a van for each team in its company's colour, and the focused team's reach drawn brighter"
  ```

### Task 9: The screen

**Files:**
- Create: `src/ui/map/teamFocus.ts`, `src/ui/map/teamFocus.test.ts`, `src/state/mapStore.units.test.ts`
- Modify: `src/ui/map/MapCareerScreen.tsx`, `src/ui/map/OrdersPanel.tsx`, `src/ui/map/CityPanel.tsx`,
  `src/ui/map/MapYearLines.tsx`, `scripts/map-check.mjs` (`DRAW_CALLS_MOST`, its comment and `checkHigh`'s)

**Interfaces:**
- Consumes: Tasks 7 and 8; `reachable`, `unitsOf`; `createMapStore`, `memorySaveStore`, `parseMapSave`,
  `mainThreadRunner`, `replayMapCareer`, `startYear`, `MAP_SAVE_VERSION`; `withMap`.
- Produces: `TeamFocus`, `teamFocus`; the panels' new parts; `OrdersPanel`'s `onShow`; `map-check`'s ceiling at 19.

**What changes.**
- `teamFocus(state, tile, config)`: `unit` is the lowest-numbered of the player's teams on `tile` with moves left;
  `reach` is `reachable(state.map, unit, config)`, or `[]`. Null state or tile: no unit, no reach. With no team
  focused it returns one shared frozen `{ unit: null, reach: [] }`, the same list every time: the scene's memo reads
  `focus.reach`, and a new empty list for each selected tile would build a new scene and redraw every tile on every
  click, where a selection only moves the ring today (`MapCareerScreen.tsx:258-261`; `HexMapSystem.show` redraws
  for any new scene object).
- `MapCareerScreen`: `focus = useMemo(() => teamFocus(planningNow ? state : null, tile, CONFIG), [planningNow, state,
  tile])`, with `planningNow` (`phase === "planning" && play === null`, declared today below the panels' views) moved
  above the scene; the scene is `mapSceneFor({ state: shown, seed, career, reach: focus.reach })`, its memo on
  `shown`, `seed`, `career` and `focus.reach`. The condition is not `phase === "planning"` alone: after End the store
  is back in "planning" within a few hundred ms, while the rivals' strip is still on show and `planningState` is the
  board as the player pressed End (`play.from`), so last year's reach would be drawn over the rivals' boards. With
  `planningNow`, nothing is reached until the strip is gone. Task 10's run 8 pins this on the page (`sceneReach()`).
  `OrdersPanel` takes `onShow={pickTile}`.
- `OrdersPanel`: a "Dev teams" group when `teams.summary` is not null: the summary, a row a team (its name, place,
  "× rate" and moves left, and a "Show" button that calls `onShow(row.tile)`), then `teams.here` as the other groups'
  buttons. `CityPanel`: "Your dev teams here: 1, 2."; "Zipp has 1 dev team here."; the rate line. The three are
  drawn under the city's block or the ground's name, on every tile, with a city or without: a walking team stands on
  open ground most years, and today the panel draws everything but the ground's name and the users' line inside its
  city branch (`CityPanel.tsx:24-45`). No team of yours, no first line; a rival with none, no line for it; a null
  `rate`, no rate line. `MapYearLines`: the teams' lines, the figures "Dev teams hired" and "Dev team upkeep" (when
  above 0), and the work line.
- `scripts/map-check.mjs` (ruling U7): `DRAW_CALLS_MOST` 17 → 19, its comment "eleven meshes, and the eight that cast
  drawn again in the shadow pass", and `checkHigh`'s comment "between 1 and 19", as the approved plan asks ("19 draw
  calls at rest"). It moves here, in the first task that runs the browser with Tasks 5 and 8 in one tree. For its
  two "revealed" runs `map-check` asks the lab for `years=10&reveal=1` (`scripts/map-check.mjs:78`): ten years of
  the bots' play on `MAP_CAREER`, with every tile in the player's view (`src/lab/map/labMaps.ts`). The bots hire from
  Task 5 and the scene marks every team in view from Task 8, so those maps, which draw exactly 17 today on both
  sizes, draw the vans' mesh and the same once more in the shadow pass: 19. The start maps (`years=0`) have no team.
  The hover points are as they were: the picker ignores vans (Decision 7).

- [ ] **Step 1: Write the tests.**

  ```ts
  // src/state/mapStore.units.test.ts
  it("a career saved before dev teams, in the middle of the rivals' moves, resumes, ends the year and replays", async () => {
    // (Review Focus 3) Played with teams off, as the build before them, and stopped after one rival.
    const OFF = withMap({ units: { cap: { ...MAP_CAREER.map.units.cap, max: 0 } } }, MAP_CAREER);
    const saves = memorySaveStore();
    const runner = held(1, OFF);
    const first = chosen(createMapStore({ saves, rivals: runner, flag: null, config: OFF }));
    void first.getState().playYear();
    await runner.waiting;
    await first.getState().saved();
    const save = parseMapSave(await saves.read(), OFF) as MapSave;
    const { units, ...before } = save.state.map;
    expect(units).toEqual([]);
    await saves.write({ ...save, version: 1, state: { ...save.state, map: before } } as unknown as MapSave);

    const second = createMapStore({ saves, rivals: mainThreadRunner(), flag: null });
    expect(await second.getState().resume()).toBe(true);
    const { state, actions, setup, home } = second.getState();
    expect(state?.turn).toBe(2);
    expect(Array.isArray(state?.map.units)).toBe(true);
    await second.getState().saved();
    expect(parseMapSave(await saves.read())?.version).toBe(MAP_SAVE_VERSION);
    const replayed = replayMapCareer({ setup: setup!, seed: 1, home: home!, years: actions.slice(0, 1) }, MAP_CAREER).state;
    expect(startYear(replayed, 1, MAP_CAREER).state).toEqual(state);
  });
  ```

  (`chosen` and `held` as in `src/state/mapStore.test.ts`, `held` taking a config for its main-thread plays.) And these:
  - `mapStore.units.test.ts`: `"a hire and a walk are taken, recorded and saved; a reload keeps the team where it
    stands, with its moves left"` (on the game's own numbers: `act` of a hire at the HQ and a walk to the first tile of
    `reachable` give null; this year's actions hold both; a second store's `resume()` has the same `units`);
    `"after End, the record replays to the store's state"`.
  - `teamFocus.test.ts` **(Review Focus 5)**: `"your team on the selected tile, with moves left, is focused, with its
    reach"`; `"after its walk, the reach is the moves left's"`; `"no focus for a team with no moves left, a disbanded
    team, a rival's team, an empty tile, no tile or no state"`; `"no focus gives the same empty list each time"`
    (`toBe`, for two tiles with no team and for no state; the list is frozen); `"two of your teams on the tile: the
    lowest number with moves left"`; `"once the year turns, the reach is a whole year's again"`.
- [ ] **Step 2: Run them.** `npx vitest run src/ui/map/teamFocus.test.ts src/state/mapStore.units.test.ts`. Expected:
  FAIL (no module `./teamFocus`); the store's tests may already pass, since Tasks 1 to 5 built what they read: note
  which, as Phase 4 noted its characterization tests.
- [ ] **Step 3: Implement** `teamFocus.ts` and the four components as above, and change `map-check.mjs`'s constant
  and its two comments.
- [ ] **Step 4: Run them, then the checks, the guard and the browser** (The checks; `map-career-check` before its run
  8). Expected: PASS; every browser check exits 0. `map-check` reads 19 on both revealed maps, 2 more than before
  Task 8, and on the start maps what it read before; say in the report what each read (17 on a revealed map would
  mean no team is left standing after the lab's ten years: say that too). With the ceiling left at 17 it would fail
  on "36x25 revealed: 19 draw calls, not 1 to 17", and the same for 128x80.
- [ ] **Step 5: Commit.**

  ```bash
  git add src/ui/map/teamFocus.ts src/ui/map/teamFocus.test.ts src/state/mapStore.units.test.ts \
    src/ui/map/MapCareerScreen.tsx src/ui/map/OrdersPanel.tsx src/ui/map/CityPanel.tsx src/ui/map/MapYearLines.tsx \
    scripts/map-check.mjs
  git commit -m "ui: the map career's screen shows dev teams: the orders group, the city's teams, the year's lines, and the focused team's reach; map-check at 19 draw calls at rest"
  ```

### Task 10: The browser checks

**Files:**
- Modify: `scripts/map-career-check.mjs` (run 8, `saveSays`, `rewriteSave`, the header), `README.md` (the check's
  row)

**Interfaces:**
- Consumes: the probe's `units`, `hireable`, `reachable`, `farthest`, `sight`, `inView`, `hiddenRivalUnits`,
  `sceneUnits`, `sceneReach`, `stats`, `project`, `cityTile`, `hq`, `ordersLeft`, `year`, `phase`; the check's own
  `freshPage`, `beginChoice`, `chooseFromList`, `clickTile`, `giveOrder` (the hire only: it always answers "Do it",
  and a walk asks nothing), `ordersPanel`, `endButton`, `strip`, `skipButton`, `endYear`, `saved`, `plantSave` (its
  flag and its store, for `rewriteSave`), `shot`, `DESKTOP`, `SMALL_DESKTOP`, `consoleClean`; `map-check` with the
  ceiling Task 9 gave it.
- Produces: `node scripts/map-career-check.mjs` with run 8, "Dev teams"; `map-check` confirmed at 19, not changed.

**What changes.**
- `map-check.mjs` is not changed here: Task 9 moved `DRAW_CALLS_MOST` to 19 (ruling U7), and this task runs it
  again and confirms it. The lab's revealed maps are ten years of the bots' play on `MAP_CAREER` with every tile in
  view, so from Task 8 they carry vans and draw exactly 19 on both sizes; the start maps (`years=0`) have none. The
  hover points are as they were: the picker ignores vans. What a van costs is pinned in run 8, step 1.
- `saveSays` learns two wants: `{ kind: "unit", number, tile }` (the player's team stands there in the save) and
  `{ kind: "version", version }`.
- `rewriteSave(page)`, a new helper that works wholly in the page (`saveSays` answers only with the movers' names,
  so the script has no reader): it opens the save's store as `saveSays` does, gets the record, takes `units` out of
  `state.map`, sets `version` to 1, puts the record back and sets the playing flag as `plantSave` does. The record
  never leaves the page: it holds typed arrays, which cross `page.evaluate` only by the grace of the serializer in
  the Playwright installed here.
- Run 8, "Dev teams", on its own fresh pages, so `--only 8` works:
  1. **A hire on the canvas.** Career, seed 1, the first candidate. In 1990: the HQ's tile clicked on the canvas, and
     `stats().drawCalls` read once the page is quiet, with the pointer moved off the map so no hover ring is up. Then
     "Hire a dev team here", "Do it" (`giveOrder`). `units()` is Dev team 1 on the HQ's tile with 3 moves;
     `ordersLeft()` one less; `sceneUnits()` holds a seat-0 mark there; `sceneReach()` equals `reachable(1)`, the HQ
     still selected. Read the same way again, `stats().drawCalls` is at most 21 and exactly 2 more than before the
     hire while `stats().shadows` is true at both readings: the vans' mesh, and the same once more in the shadow pass
     (1 more with the shadows off). The count itself is not pinned here. The map draws a mesh for each city type the
     player has seen, so a career in 1990 draws fewer than the 19 of a map with every type; and `map-check`'s 19 is
     a ceiling on maps that already carry vans, which cannot say what a van costs. This difference pins it. Then the
     two whole-map shots, the HQ selected and the reach on: `shot(page, "map-career-teams-1280x800.png")`,
     `setViewportSize(SMALL_DESKTOP)`, `map-career-teams-1024x768.png`, and back to `DESKTOP`, with the waits run 2
     takes round its own (`scripts/map-career-check.mjs:669-679`).
  2. **A walk.** The tile `farthest(1)` (of `reachable(1)`, the farthest from the team, the lower index on a tie: the
     probe works it out, the script having no hex arithmetic), clicked on the canvas; then the button "Move Dev team 1
     here" clicked directly, as the scout's is at `scripts/map-career-check.mjs:719-721`, with no question, and the
     walk waited for through `units()`. `units()` has the tile and the moves left; every tile of `sight(1)` is
     `inView`; the City panel (`section[aria-label="Selected tile"]`) says "Your dev teams here: 1.", on a city or on
     open ground; with that tile still selected, `sceneReach() ?? []` equals `reachable(1)`: the scene draws no reach
     (null) both when the walk took every move and when a team with moves left has nowhere to go, and `reachable(1)`
     is then `[]`.
  3. **A reload mid-year.** Once `saved(page, { kind: "unit", number: 1, tile })`, reload: the map career is back in
     1990; `units()` is as before; the Orders panel's "Dev teams" group says "1 of 1 dev team".
  4. **Rivals' teams only in view, and no stale reach.** The rivals' teams and the report are read after End 1990
     alone. End 1990, skipping the strip: its report, before it is closed, shows "Dev teams hired" and "Dev team
     upkeep". In 1991's planning every rival mark of `sceneUnits()` stands on a tile `inView`, and `hiddenRivalUnits()`
     is above 0: the Blitzscaler and the Incumbent hire in 1990 (should seed 1 have none hidden, the run uses the first
     of seeds 2 to 20 that has, and prints it). The team's tile clicked: `sceneReach()` equals `reachable(1)` and holds
     a tile, a new year's moves. If `sceneUnits()` holds a rival's mark, one zoomed shot of it, taken here because no
     later step of this page clicks the canvas: the pointer over the mark's tile (`project`), wheeled in as step 5
     does, `map-career-teams-rival-1280x800.png`. Then "End 1991" with the team's tile still selected (a zoom moves
     the camera, not the selection): once `phase()` is "planning" again and `year()` is 1992, with the rivals' strip
     still up and before Skip, `sceneReach()` is null (Review Focus 5). Then Skip, and nothing more is read from this
     page. The step needs no year after that End, and must not: an idle player ends 1991 with about $124K before
     teams (seeds 1 and 2, played through the store), and a team costs $25K once and $50K a year, so with one that
     year closes within a few thousand dollars of $0, on numbers Task 11 tunes. Closing 1991 below $0 is only a
     rescue; the failure after it would end the career.
  5. **A save from before teams.** A fresh page; a new career, seed 1, the first candidate; once the save holds the
     home (`saved(page, { kind: "home", city })`), `rewriteSave(page)`, with no order given first; reload: the career
     resumes in 1990 with no team; after one hire, `saved(page, { kind: "version", version: 3 })`. Then the two zoomed
     shots, this page's last act, so the zoom disturbs no later click (the screen has no control that gives the
     camera back): the pointer over the HQ's tile (`project`), `page.mouse.wheel(0, -240)` six times (the wheel
     zooms in on negative travel, and one event is capped at 240 px: `src/world/interaction/Interaction.ts:34,
     393-403`), about ten times nearer or the camera's limit; then `map-career-teams-zoom-1280x800.png`,
     `setViewportSize(SMALL_DESKTOP)` and `map-career-teams-zoom-1024x768.png`. They show the van beside the HQ's
     banner.
  6. The console stays clean on every page.
- The header comment lists run 8. `README.md`'s row ends "…, and dev teams: a hire and a walk on the canvas, a reload,
  rivals' teams only in view, and a save from before teams."

- [ ] **Step 1: Write run 8,** `rewriteSave`, `saveSays`'s two wants, the header and the README's row, as above.
- [ ] **Step 2: Run them.** `npx vite build`, then `node scripts/map-check.mjs --no-build` and
  `node scripts/map-career-check.mjs --no-build --only 8 --shots <a folder outside the repository>`. Expected: exit 0,
  `map-check` reading 19 on both revealed maps as Task 9 left it. A failure is fixed in the module that causes it,
  with a node test where one can show it, staged by path in this task's commit and named in the report.
- [ ] **Step 3: Look at run 8's screenshots.** On the two zoomed shots (`map-career-teams-zoom-…`, and
  `map-career-teams-rival-…` if the run took it): the van reads at the front of its tile, in its company's colour,
  clear of the banners. On the two whole-map shots (`map-career-teams-1280x800.png`, `…-1024x768.png`): the reach
  reads brighter, and the "Dev teams" group fits the column. Say in the report anything that does not read, and tell
  the owner this: on the whole map a career opens on, a van is a dot of 2 to 3 px, smaller than a branch's flag
  (the frame is 37 units wide and fills 0.85 of a canvas about 824 px wide at 1280 × 800 and 608 px at 1024 × 768,
  19 and 14 px a unit; a van is 0.12 across and 0.14 tall). Do not enlarge it here: its size is held by Decision 7
  (every point of a van over its own tile) and the approved plan's "small van … 4 places per tile", so a larger van
  is the owner's call.
- [ ] **Step 4: The whole browser run and the checks.** `node scripts/map-career-check.mjs --no-build` (8 runs),
  `career-check`, `world-check` and `office-check` (`--no-build`), each exit 0; then the checks and the guard.
- [ ] **Step 5: Commit.**

  ```bash
  git add scripts/map-career-check.mjs README.md
  git commit -m "scripts: map-career-check run 8: a hire and a walk on the canvas, a reload, rivals' teams only in view, a save from before teams"
  ```

### Task 11: Tune (Phase 2's Task 5, with teams in play)

**Files:**
- Modify: `src/config.ts` (`MAP_CAREER.map` only), `docs/map-career-rules.md` (the tuning log),
  `src/map/config.units.test.ts` (its list of changed `units` numbers); under Departure 2 only,
  `src/state/mapStore.fullCareer.test.ts` (two constants and their comments); under ruling U2 only,
  `src/ui/map/mapHelp.test.ts` (line 38, "3 hexes") and `src/sim/mapReport.test.ts` (line 31, "starts with 2
  branches"), each only if the tuning moves the number it pins

**Interfaces:**
- Consumes: `npm run sim:map` with `games=`, `seed=`, `pilots=`, `set=` and `strict=1`.
- Produces: the tuned `MAP_CAREER.map`, and the log of every trial.

**The rules of the tuning.** Numbers only, in `MAP_CAREER.map`: `MAP_CAREER` without `map` must still equal `CAREER`,
and `MAP_DESIGN` does not move. A rule changes only with the owner (A1). **Stop and ask the owner** before either of:
- a target that numbers alone do not reach. The bound: a target still fails after eight logged trials on its lever
  group. Stop there, and say which target, with those runs;
- a rival style at 0 `maxTeams` (the calls of decision 10).

**Two numbers pinned in words** (the controller's ruling U2). `reach.hqRadius` and `homes.incumbentBranches` are
levers like the rest. Each is pinned by one expectation of an existing test on the game's numbers:
`src/ui/map/mapHelp.test.ts:38` expects "3 hexes" in "Offices and reach", and `src/sim/mapReport.test.ts:31` "The
Incumbent starts with 2 branches". Moving one of the two numbers changes that one expectation to the new number, and
nothing else in the file; the tuning log names the edit.

**Each trial:** `npm run sim:map -- games=1000 pilots=0 seed=1 set=<path>=<value> …`, one or two numbers at a time,
the batch run alone (about four minutes here). Its Targets block and the numbers it set go in the tuning log: an
adopted change under "Numbers changed" (start, now, why), a rejected one under "What was tried and did not work".
`set=` takes the whole path from the config's root, `map.` first, and one value at a path (`src/sim/overrides.ts`):
a table is set an entry at a time, as `set=map.units.devTeam.talent.techValley=1.5` or
`set=map.units.devTeam.crowding.1=0.8`.

**The levers, in order:**
1. **Measure what teams do.** Seed 1, 1,000 careers, `pilots=0`, with teams on and with `set=map.units.cap.max=0`.
   Log both Targets blocks, the bot's early-end share and its most common rescue years, and the teams' block.
2. **The teams' own numbers, against "the bot's career ends early"** (88% before teams, mostly in 1992 and 1993):
   `map.units.devTeam.upkeepSalaryYears`, `map.units.devTeam.priceSalaryYears`, `map.units.devTeam.work`,
   `map.units.devTeam.talent.<city type>`; `map.baseline.teamRunway`; `map.cpu.teamDisbandRunway`.
   **Then one full run with the pilots,** `npm run sim:map -- seed=1` (seven batches, about half an hour), before
   going on: a trial with `pilots=0` measures neither the sixth target, nor the seventh, nor a flag, and this lever
   moves the seventh target and the "Hires dev teams whenever it can" pilot directly. Log its sixth and seventh
   lines and its loophole table. On 1,000 careers the seventh line and the flags are readings, not verdicts: both
   are decided on the 5,000 careers (ruling U4).
3. **The Incumbent:** `map.cpu.personalities.incumbent.expandWeight`, `map.cpu.personalities.incumbent.maxBranches`,
   `map.cpu.personalities.incumbent.campaignWeight`, and `map.homes.incumbentBranches` 2 → 1 (U2, above). Targets:
   no style wins more than 40%; the leader of 2010 wins in less than 60%.
4. **The startups' reach and market:** `map.reach.branchRadius`, `map.reach.hqRadius` (U2, above),
   `map.offices.openSalaryYears`, `map.offices.rentSalaryYears`, `map.market.newUsersScale`. Targets: the bot wins 15
   to 35%, goes public in 40 to 80%, ends early in 10 to 30%.
   **Then one more full run with the pilots,** as after lever 2, logged the same way, before Done when's batches.

After each adopted change, run the checks: `src/map/config.units.test.ts`'s list of changed `units` numbers gains a
line for each tuned one; Task 5's Step 5 is taken again (the scan, the two constants, their comments) if
`src/state/mapStore.fullCareer.test.ts` fails on its seeds; and U2's expectation follows its number. The race, the
career and the map with teams off (with Task 11's `set=`s) stay as The checks say.

**Done when:**
- `npm run sim:map -- strict=1 seed=<s>` exits 0 for each of seeds 1, 100001, 110001, 120001 and 130001, at 1,000
  careers with the pilots (seven batches each): each passes the six targets that count for `strict=1`. The seventh
  line is printed in each and logged, PASS or FAIL, and is not held there (ruling U4). They are run as the final
  Done when gives them: four processes at once, nothing else running.
- The 5,000 careers from seed 200001 flag no pilot, and the never-hires pilot holds the band (the seventh line reads
  PASS): the seventh target is held here, and only here. They are one run, `npm run sim:map -- games=5000
  seed=200001`, or (ruling U5) four processes at once, each of 1,250 consecutive seeds (`seed=200001`, `201251`,
  `202501` and `203751`, each with `games=1250`), provided the flags and the seventh target are then worked out by
  the simulator's own functions on the union of those 5,000 careers, as the final Done when says.
- The tuning log holds every trial, the five batches' Targets blocks, the 5,000 careers' loophole table and seventh
  line, and what the balance rests on.
- The checks, the guard, and every browser check pass.

- [ ] **Step 1: Measure** (lever 1) and log it.
- [ ] **Step 2: Tune levers 2 to 4 in order,** a trial at a time, each logged, with the full run after lever 2 and
  after lever 4; adopt into `MAP_CAREER.map` only.
- [ ] **Step 3: Run Done when's batches** (about 3 hours, or under 2 with the 5,000 careers in four processes: see
  the final Done when) and log their Targets blocks under "The five batches", with the 5,000 careers' loophole table
  and seventh line after them.
- [ ] **Step 4: Commit,** with each of the three existing test files only if this task changed it.

  ```bash
  git add src/config.ts docs/map-career-rules.md src/map/config.units.test.ts
  # and, only when changed: src/state/mapStore.fullCareer.test.ts src/ui/map/mapHelp.test.ts src/sim/mapReport.test.ts
  git commit -m "config: the map career tuned with dev teams in play: six targets pass on five seed batches; on 5,000 careers the never-hires band holds and no pilot is flagged"
  ```

## Done when

Run in this order, with each output kept for the owner:

```bash
npx tsc -b && npx eslint . --max-warnings=0 && npm test
git diff --stat --diff-filter=a adc1d46 -- ':(glob)src/**/*.test.ts'
diff <(npm run -s sim | sed -E 's/ +[0-9]+\.[0-9]s/ Xs/g') \
     <(sed -E 's/ +[0-9]+\.[0-9]s/ Xs/g' docs/superpowers/plans/2026-11-30-map-career-phase-1-baseline/sim.txt)
diff <(npm run -s sim:career | sed -E 's/ +[0-9]+\.[0-9]s/ Xs/g') \
     <(sed -E 's/ +[0-9]+\.[0-9]s/ Xs/g' docs/superpowers/plans/2026-11-30-map-career-phase-1-baseline/sim-career.txt)
# The map with teams off, as The checks give it, with a set= for each number Task 11 changed outside map.units.
npx vite build
node scripts/map-check.mjs --no-build
node scripts/map-career-check.mjs --no-build --shots <a folder outside the repository>
node scripts/career-check.mjs --no-build
node scripts/world-check.mjs --no-build
node scripts/office-check.mjs --no-build
# Last, with nothing else running (no browser check, no npm test, the side checkout idle): four processes at once on
# this 4-core machine. The 5,000-career run and three strict runs start together; the other two strict runs follow
# as cores come free. Each run writes its own file, and every exit code is kept. (Under ruling U5 the 5,000 careers
# may be four processes of 1,250 seeds instead: see below the block.)
OUT=<a folder outside the repository>
strict() { npm run -s sim:map -- strict=1 seed="$1" > "$OUT/sim-map-$1.txt"; echo "seed $1: exit $?" >> "$OUT/sim-map-exits.txt"; }
( npm run -s sim:map -- games=5000 seed=200001 > "$OUT/sim-map-5000.txt"; echo "5000 careers: exit $?" >> "$OUT/sim-map-exits.txt" ) &
( strict 1; strict 120001 ) &
( strict 100001; strict 130001 ) &
( strict 110001 ) &
wait
cat "$OUT/sim-map-exits.txt"
```

Budget about 3 hours for the six simulator runs. A batch of 1,000 map careers takes about four minutes here (24.2 s
for 100 in the saved Phase 4 baseline), so a strict run of seven batches takes about half an hour, and the
5,000-career run, one process of seven batches of 5,000, between two and three hours. One after the other they would
take about five.

**The 5,000 careers in four processes** (the controller's ruling U5). In place of that one process, the 5,000
careers may be played by four processes at once, each of 1,250 consecutive seeds: `seed=200001`, `201251`, `202501`
and `203751`, each with `games=1250`. They are the same 5,000 careers: a career depends on its seed alone
(`runMapBatch`). No one report then covers them, so the flags and the seventh target are worked out by the
simulator's own functions on the union of those 5,000 careers; a scratch script outside the repository that imports
them is fine. Each process plays the seven batches on its seeds (`runMapBatch` with each pilot, as `scripts/sim.ts`
does) and keeps its careers; a last step joins the four, batch by batch in seed order, and writes `formatMapReport`
and `checkMapTargets` of the union to `sim-map-5000.txt`. No verdict is taken from a quarter's own report, nor from
shares averaged by hand. Those four take the four cores, so the five strict runs go before or after them, four at
a time: nine processes of about half an hour each, between an hour and a half and two hours in all.

Expected: no type errors and no lint output; every test passes, both golden tests included; the guard lists
`src/ui/map/mapHelp.test.ts` (one line; two if ruling U2's "3 hexes" moved) and nothing else but, under Departure 2,
`src/state/mapStore.fullCareer.test.ts` and, under ruling U2, `src/sim/mapReport.test.ts` (one line); the three diffs
print nothing; every browser check exits 0; `sim-map-exits.txt` holds six lines, each "exit 0" (with the 5,000
careers in four processes, the five strict runs' lines and one for each of those processes and for the join). A
strict run's exit 0 says its six targets passed: its seventh line is read and logged, and is not held there (ruling
U4). The 5,000 careers flag no pilot and their seventh target reads PASS: the seventh is held there.

Then the owner's own check, on the preview link (desktop, Career): **hire a dev team in 1990, walk it to a tech
valley, and see its work in the year's report.**
