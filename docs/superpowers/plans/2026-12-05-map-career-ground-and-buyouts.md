# Map Career Implementation Plan: teams take ground, buyouts, hardening

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or
> superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Three things, in this order. **Part A:** a dev team becomes "a small office on wheels": it gives its company
presence on its own tile and the six round it, even where the company has no office, and adds to an office's
presence; it keeps its Product work. **Part B:** a company can buy a weakened rival (the spec's B11); nobody can buy
the player's company. **Part C:** what is live is hardened: the deferred defects worth fixing, the one whole-branch
review that was skipped, and the full tuning on the full set of runs. Two polish items go first, beside Part A.

**Architecture:** **Ground:** a pure `src/map/ground.ts` (`teamPresenceOf`, `campaignBoostOf`, `groundOf`). The
year's market (`splitMarket` in `src/map/year.ts`) and the projection (`estimateMarket` in `src/map/project.ts`) both
read it, which removes the campaign code they repeat today; `presenceOf` itself does not change, so fog, scouting,
starting users, the simulator's "reached" and the bots' expansion scores stay as they are. **Buyouts:** a pure
`src/map/buyout.ts`, one more order in `src/map/actions.ts` whose board answers at once, and the merger carried out
as the year closes in `endYear`, so the turn order, the store, the worker, the simulator's loop and the replay do not
change. **Three switches,** each a number that is off in `MAP_DESIGN` and on in `MAP_CAREER`:
`map.reach.teamPresence` (0 / 0.5), `map.cpu.teamGround` (0 / 25) and `map.buyout.perYear` (0 / 1). Every test on the
design's numbers plays as before, and with the three set to 0 `npm run sim:map -- games=100` prints the baseline
saved in Task 0, line for line. **Save:** version 4 (`MapState.lastValuation`); versions 3 and 1 are migrated.

**Status (5 Dec 2026): the owner stopped the build here.** Tasks 0 to 15 are built, joined on `map-career` and
checked (Part A, Part B and Task 15's fixes). Tasks 16 to 19 are not: of Task 16 only two readings were finished (see
the rules document's tuning log, "Where the build stopped"), there was no profile, no whole-branch review, no tuning
and no final batches. The shipped numbers are the provisional ones, and two targets read outside their bands:
"goes public" about 82% and the never-hires pilot about 0.9 of the bot.

**Tech Stack:** TypeScript 5.9 (strict, `erasableSyntaxOnly`, `verbatimModuleSyntax`), React 19, zustand's vanilla
store, three 0.187.0 without react-three-fiber (through the map world only), Vitest 4 in node, Vite 7, ESLint with
`--max-warnings=0`, Playwright's pre-installed Chromium. No new dependency.

**Spec:** `docs/superpowers/plans/2026-11-30-map-career.md`: A1 decisions 11 to 13 and the calls told with them, B1,
B7, B8, B11, B14, B16 to B18, B20, C3 (Phase 4c) and D1.3. `docs/map-career-rules.md`: rulings 41 to 52 and the
order of a year. The owner's decisions and the controller's rulings G1 to G3 are in the build's ledger,
`.superpowers/sdd/2026-12-05-map-career-ground-and-buyouts/progress.md`. The plan before this one,
`docs/superpowers/plans/2026-12-04-map-career-units.md`, and its ledger give the patterns this plan follows.

**Base commit:** `864d1d6`. Task 0's commit is `<BASE>`: the controller records its hash in the ledger, and every
command below that says `<BASE>` means that hash.

## Global Constraints

- **Branch `map-career`.** One commit per task, message `area: sentence` as in `git log`, ending with the attribution
  lines your session's instructions give. Stage files by path, never `git add -A` or `git add .`. Never merge into
  `main` and never deploy: the owner merges. The controller pushes the branch (draft PR #23).
- **Checks only, no reviewers, until Task 17** (decision 13). A builder runs the checks its task names and reports
  what they printed. Nobody dispatches a task reviewer. The one whole-branch review is Task 17.
- **Never read `src/engine/resolveTurn.ts` whole** (the repository's own rule): search it, or read only the lines
  you need. Put this rule in the brief of every subagent that may look at that file.
- **Test first.** Each task begins with its failing tests. New behaviour goes in new test files, named
  `<module>.ground.test.ts` (Part A) and `<module>.buyout.test.ts` (Part B) beside the module; a new module's own
  tests are `<module>.test.ts`. Vitest stops a test after 5 s: a test that plays careers or years gives itself a
  timeout, as the older ones do (`, 60_000`), and a careers test of 8 or 20 seeds is sized to stay well under it.
- **Older test files: only these, each only as said.** "Older" means every test file that exists at `<BASE>`.
  - `src/state/mapStore.fullCareer.test.ts`: the two seed constants `TO_THE_LAST_YEAR` and `OUT_EARLY` and their
    one-line comments, in a task that changes how the shipped game plays (Tasks 4, 5, 12, 15, 17 and 18), by the
    step "The full-career seeds" below.
  - `src/ui/map/mapTour.units.test.ts`: its `SENTENCE` constant (Task 7).
  - `src/ui/map/mapHelp.test.ts`: its `MAP_SECTIONS` constant (Task 13); and in Task 18 only, the "3 hexes"
    expectation, if the tuning moves `reach.hqRadius`.
  - `src/state/mapSave.units.test.ts`: the version numbers of the one test "this build's saves are version 3, and
    versions 2 and 4 are refused", in its title and its body (Task 11).
  - `src/ui/map/mapOrders.units.test.ts`: the one expectation `"Move Dev team 1 here (2 of 1 moves)"` (Task 15).
  - `src/map/config.units.test.ts` (its list of changed `units` numbers) and `src/sim/mapReport.test.ts` ("starts
    with 2 branches"): Task 18 only, and only if the tuning moves a number they pin.
  Guard, every task: `git diff --stat --diff-filter=a <BASE> -- ':(glob)src/**/*.test.ts'` (The checks). A test
  outside this list that fails stops the task: report it, do not edit it.
- **The full-career seeds.** `src/state/mapStore.fullCareer.test.ts` plays the shipped `MAP_CAREER` through the store
  and pins two careers by seed. When it fails on those expectations only: play seeds 1 to 40 with a temporary test
  file that runs that test's store loop and prints each career's end (deleted before the commit); set
  `TO_THE_LAST_YEAR` to the lowest seed whose career reaches 2038 with the player in the game and `OUT_EARLY` to
  the lowest that ends early; rewrite each constant's one-line comment to what the scan shows. Change nothing else in
  the file, and say what moved in the task's report.
- **`src/map/` and `src/ai/map/` stay pure** (`src/map/boundary.test.ts`): no React, DOM, worker globals, three or
  zustand, and nothing from the screens, the store, the world or the scene. `src/map` never imports `src/ai`.
  Outside test files none of these strings may appear, **even in a comment**: `Math.random`, `Date.now`,
  `new Date(`, `performance.`, `document.`, `window.`, `localStorage`, `setTimeout`, `Math.pow`, `Math.sin`,
  `Math.cos`, `Math.exp`, `Math.log`, and the exponent operator. Mind ordinary prose: "for performance." fails it.
- **Determinism.** No new `STREAM` id. The unit layer draws nothing. A bid's roll is keyed by
  `actionSeed(seed, turn, buyerId, targetId)` (`src/map/actions.ts`), so a free action or a reload cannot change it.
- **The engine.** Nothing changes in `src/engine` but one word: `OutReason` gains `"acquired"`
  (`src/engine/types.ts:20`, Task 9). No engine function produces it. `CONFIG`, `CAREER`, `DESIGN` and
  `CAREER_DESIGN` do not change; `MAP_CAREER` without `map` still equals `CAREER`; both golden tests and the
  career's black-box tests pass unedited; `npm run sim` and `npm run sim:career` print the Phase 1 baselines.
- **The off values.** `MAP_DESIGN` gains every new key, at its off value where it has one: `reach.teamPresence` 0,
  `cpu.teamGround` 0, `buyout.perYear` 0; every other new number is the same in both. `src/map/config.test.ts`
  ("the design and the shipped config have the same keys") passes unedited. With a switch off, nothing a player
  reads speaks of what it switches: no word, no key, no group, no section.
- **The fog rule.** A company, a bot or a screen never learns of a rival's team it could not see: the projection and
  the bots read rivals' teams only through `mapViewFor`, which keeps a rival's team only on a tile in view. **Bids
  are public news:** every company is told of every bid and its answer, wherever it happens. A rival's cash stays
  private; a rival whose runway is under the line is said to be "short of cash", and no amount is shown.
- **The player's company can never be bought.** The rules refuse a bid for any seat a computer does not play, no bot
  and no pilot offers one, the save refuses a record in which seat 0 went out as bought, and a test pins each.
- **Numbers.** Every number of the rules lives in `MAP_CAREER.map` with the same key in `MAP_DESIGN`. Every new
  number in this plan is a starting value for the tuning (Task 18), which moves `MAP_CAREER.map` only.
- **Words.** Plain sentences, in years: nothing a player reads says "turn" or "quarter"; How to play and the tour
  pass `/\b(quarters?|quarterly|turns?)\b|\bQ\d/i`, and How to play says nothing of sound. Block reasons come from
  `actionBlocker`, word for word. No real company, product or person names (the cities and rivals are the game's
  own). No model or assistant names in code, comments, docs or commit text, apart from the commit trailer.
- **Code style.** Module scope does no work. `react-refresh/only-export-components`: components and helpers in
  separate files; logic in `.ts` files with tests (Vitest runs `src/**/*.test.ts` in node). `noUnusedLocals`,
  `noUnusedParameters`; ESLint with `--max-warnings=0`.
- **Desktop only** (A1 decisions 4.4 and 8): no phone layout work.
- **Two checkouts and one machine.** `/home/user/StartUpWorld` (the main checkout, branch `map-career`) and
  `/home/user/suw-side` (the side checkout); the table before Task 0 says which builds what. The controller moves
  commits between them, and after each move runs the checks and the guard on the receiving checkout before the next
  task starts there. Never touch the checkout you were not given.
  - **The browser lock.** Browser checks time each rival's move against 200 ms and time frames, and their ports are
    fixed (4179, 4180, 4181, 4183, 4184). They run in the main checkout only, under the lock file whose full path
    is the one line of `/home/user/StartUpWorld/.superpowers/sdd/2026-12-05-map-career-ground-and-buyouts/browser-lock`
    (The checks; the file is in neither checkout's git tree, and either checkout reads it by that path). Task 1's
    brief was written before this plan and runs its browser steps where it is built: it takes the same lock. Before
    `npm test` or a simulator run, in either checkout, wait while the lock file exists.
  - **One simulator process at a time,** but for the final batches of Task 19, which run alone on the machine.
  - **Browsers.** Playwright's Chromium is installed (`createRequire(import.meta.url)("playwright")`); never install
    browsers. Kill every server you start. Screenshots go outside the repository.
- **Stop, and report to the controller, when:** a features-off diff is not empty; a test outside the list above
  fails; a rival's move takes over 200 ms in `map-career-check`'s run 2; 1,000 careers take over 10 minutes; or a
  task's own stop condition is met.

## The checks

Each task says which of these it runs. `LOCK` is the browser lock of the Global Constraints:

```bash
LOCK=$(cat /home/user/StartUpWorld/.superpowers/sdd/2026-12-05-map-career-ground-and-buyouts/browser-lock)
```

**Every task, before its commit:**

```bash
while [ -e "$LOCK" ]; do sleep 10; done
npx tsc -b && npx eslint . --max-warnings=0 && npm test
git diff --stat --diff-filter=a <BASE> -- ':(glob)src/**/*.test.ts'
```

Expected: no type errors, no lint output, every test passes (240 files and 3,937 tests at `864d1d6`, about 100 s on
this machine; two slow tests can time out under heavy load only: run them again alone before suspecting the change).
The guard prints nothing but the files the Global Constraints list, each only from its task on.

**The race and the career, unchanged** (Tasks 3 to 6, 9 to 12, 15 and 18, and Done when):

```bash
diff <(npm run -s sim | sed -E 's/ +[0-9]+\.[0-9]s/ Xs/g') \
     <(sed -E 's/ +[0-9]+\.[0-9]s/ Xs/g' docs/superpowers/plans/2026-11-30-map-career-phase-1-baseline/sim.txt)
diff <(npm run -s sim:career | sed -E 's/ +[0-9]+\.[0-9]s/ Xs/g') \
     <(sed -E 's/ +[0-9]+\.[0-9]s/ Xs/g' docs/superpowers/plans/2026-11-30-map-career-phase-1-baseline/sim-career.txt)
```

Expected: no output. (`sim:career` takes three to six minutes here.)

**The new features off** (the same tasks), against the baseline Task 0 saved,
`docs/superpowers/plans/2026-12-05-map-career-ground-baseline/sim-map.txt`:

```bash
diff <(npm run -s sim:map -- games=100 set=map.reach.teamPresence=0 set=map.cpu.teamGround=0 set=map.buyout.perYear=0 \
        | sed -E 's/ +[0-9]+\.[0-9]s/ Xs/g' | grep -v '^Changed for this run only: ' | sed '/^Numbers changed from/,$d') \
     <(sed -E 's/ +[0-9]+\.[0-9]s/ Xs/g' docs/superpowers/plans/2026-12-05-map-career-ground-baseline/sim-map.txt \
        | sed '/^Numbers changed from/,$d')
```

Expected: no output. `set=` refuses a path the config does not have yet: Tasks 3 to 6 run it without
`set=map.buyout.perYear=0`, which is added from Task 9 on. The run plays seven batches of 100 careers, about five
minutes here (the baseline file reads 298.9 s). Only what the diff cuts may differ: the lines "Changed for this run
only" and the footer that lists the numbers changed from the design. From Task 18 on, add a `set=` for every number
the tuning changed, back to its value at `<BASE>` (the tuning log lists them).

**The map with teams off** (the same tasks), against the Phase 4 baseline: the nine `set=` values of
`docs/map-career-rules.md`, "Provisional numbers with dev teams in play", and from Task 9 on the buyouts' switch.

```bash
diff <(npm run -s sim:map -- games=100 set=map.units.cap.max=0 set=map.market.newUsersScale=1 \
        set=map.offices.openSalaryYears=1 set=map.campaign.salaryYears=0.5 \
        set=map.cpu.personalities.incumbent.maxBranches=13 set=map.cpu.personalities.incumbent.expandWeight=1 \
        set=map.cpu.personalities.bootstrapper.maxBranches=3 set=map.cpu.personalities.bootstrapper.expandWeight=0.6 \
        set=map.baseline.teamRunway=1.5 set=map.buyout.perYear=0 \
        | sed -E 's/ +[0-9]+\.[0-9]s/ Xs/g' | grep -v '^Changed for this run only: ' | sed '/^Numbers changed from/,$d') \
     <(sed -E 's/ +[0-9]+\.[0-9]s/ Xs/g' docs/superpowers/plans/2026-12-03-map-career-phase-4-baseline/sim-map.txt \
        | sed '/^Numbers changed from/,$d')
```

Expected: no output (five batches, about two minutes). From Task 18 on, a `set=` too for every number the tuning
changed outside `map.units`, `map.reach.teamPresence`, `map.cpu.teamGround` and `map.buyout`, back to its start.

**The browser** (Tasks 8, 14, 17 and 19; main checkout only, under the lock; Task 1 runs its own steps of it in the
side checkout, as the Global Constraints say):

```bash
while [ -e "$LOCK" ]; do sleep 10; done
touch "$LOCK"; trap 'rm -f "$LOCK"' EXIT
npx vite build && node scripts/map-check.mjs --no-build \
  && node scripts/map-career-check.mjs --no-build --shots <a folder outside the repository> \
  && node scripts/career-check.mjs --no-build && node scripts/world-check.mjs --no-build \
  && node scripts/office-check.mjs --no-build
```

Expected: each exits 0. `map-check` stays at 19 draw calls at rest. `map-career-check` plays 8 runs at `<BASE>`, 9
from Task 8 and 10 from Task 14; its run 2 holds every rival's move under 200 ms.

**Speed.** A batch of 1,000 map careers takes seven to eight minutes on this machine at `<BASE>` (the baseline file
reads 46.4 s for the baseline bot's 100). The limit is 10 minutes (the spec's C4): a task that passes it stops.

## Review Focus

The five input classes most likely to bite a player that no task's tests would otherwise exercise, most likely
first. Each names the test that pins it, in the task that owns the code.

1. **A save made before buyouts, resumed in the middle of the rivals' moves.** It is migrated, the rivals still to
   move may bid, the year closes with a merger, the next save has this build's version, and the record replays.
   Pinned in Task 11 (`"a version 3 save stopped after one rival resumes, the rest may bid, the year closes and the
   record replays"`, in `mapStore.buyout.test.ts`) and Task 14, run 10.
2. **A team standing in a rival's fog.** A rival's team the company cannot see must change neither its projection
   nor its bots' choices nor a line on the screen; a team of the player's out of a rival's view must not move that
   rival. Pinned in Task 4 (`"a rival's team out of view changes nothing in the projection"`), Task 5 (`"what the
   company cannot see changes nothing"`, and `"a team does not pace: the sight of a rival's team where no office
   reaches turns it neither there nor back"`) and Task 7 (`"a tile out of view says nothing of a rival's team's
   presence"`).
3. **A buyer that goes out in the year it bought.** Its price is paid, its target is out as bought, nothing moves to
   it, the target's users wait on their tiles, both seats are refilled two years on, and users still equal the
   tiles' sum. Pinned in Task 11 (`"a buyer that goes out the same year takes nothing: the target's users wait on
   their tiles"` and `"a chain: a buyer that is itself bought that year takes nothing"`).
4. **Two rivals' teams on one city neither has an office in.** The tile's pool is split between them by pull ×
   presence, nobody else's users move, the player sees it only in view, and neither bot paces. Pinned in Task 4
   (`"two rivals' teams on a city with no office split its pool, and a third company wins nothing there"`) and
   Task 5 (the pacing test above).
5. **A bought rival's milestone in a saved career.** The save loads, the timeline, the Rivals tab and the end screen
   say "bought by", never "founder fired", and a save from before buyouts with a fired rival still reads as fired.
   Pinned in Task 9 (`"a rival's exit as bought is a milestone the record accepts; the player's is refused"`),
   Task 11 (`"a save with a bought rival loads"`) and Task 13 (`"a bought rival is never worded as fired"`).

## Departures from the design

The design pass's report was checked against the code as each task was written. Where they differ the code wins;
each line says how to undo it.

1. **A buyout's price has a floor: a year of the target's payroll** (`map.buyout.floorSalaryYears`, 1 to start; 0 is
   B11 as written). B11's price is last year's closing valuation × 1.3, and `valuationOf` is users × a price × hype:
   a company that has not launched has no users, so it is worth $0 and would be bought for $0, with its cash, its
   people and its HQ. Every startup is in that state in 1990 and 1991. The floor uses public facts only (the head
   count and the year's salary). For the same reason a buyer worth $0 finds nobody "worth half of it". This adds a
   clause to a rule: it is told to the owner as an open choice. To undo: the number to 0.
2. **How to play's two sentences on reach are reworded once, not made conditional.** The design changes
   `mapHelp.ts`'s "The map" and "Offices and reach" when teams are on and their presence is above 0. But
   `src/ui/map/mapHelp.units.test.ts` ("none with the switch off") holds every section but Orders to the same text
   with teams on and off, and it may not be edited. So "The map" says "the tiles it reaches" for every config, which
   is true with and without teams, "Offices and reach" stays as it is, and the ground is told in the Dev teams
   section. The tour's "Your city" step is reworded the same way. To undo: nothing to undo; the words are true.
3. **The full-career seeds may move in Task 4 too.** The design allows it in A3, B4 and C4. But the shipped
   `reach.teamPresence` is 0.5 from Task 3 and the year reads it from Task 4, so the bots' careers on `MAP_CAREER`
   change there first. The step is also allowed in Tasks 15 and 17, whose fixes may move play.
4. **The unit step's two choices gain an optional last parameter.** The design changes `unitLayer.ts` only, with
   signatures unchanged, and also asks for one market estimate a unit step. A step is `botTurn`'s
   (`src/ai/map/takeTurn.ts`), so `hireChoice` and `walkChoice` take an optional `ground` (as `campaignScores` takes
   its optional `market`) and `botTurn` hands them one. Every existing caller compiles and plays as before.
5. **A bid's noise has its own stream.** The design draws it "after the campaigns'". `campaignScores` does not
   return its stream, and draws nothing when the runway rules campaigns out, so "after" would move with the runway.
   Each bid draws from `streamSeed(the decision's stream, 1 + targetId, STREAM.mapCpu)`: no draw of an expansion or
   a campaign moves, which is what the design asks.
6. **Three of the thirteen deferred defects change.** "(2 of 1 moves)" is pinned word for word by
   `src/ui/map/mapOrders.units.test.ts:230`, so fixing it edits that one expectation (added to the list of older
   test files). "The seventh line says it is decided on 5,000 careers" is left as it is: any word added to that line
   changes the report's text, and the features-off check compares it with the saved baseline line for line. The
   loophole table's heading already carries those words. And the shadowed `count` in `CityPanel.tsx` is already
   gone: the last build's Task 12 renamed it. Task 15 fixes or pins the other eleven.
7. **`BuyoutReason` lives in `src/map/types.ts`,** not in `buyout.ts`: `src/config.ts` types `buyout.reasons` by it
   and takes its map types from there, as it takes `CityType`.
8. **Run 9 does not walk to a city with no office in one year.** In 1990 a player has seen no city but its own
   (cities stand five hexes apart and the start shows four), and a company wins no user before its product has
   launched. So the run walks a team to the edge of its reach, reads the City panel there, and ends years until a
   report says what the teams won.
9. **`pilot=<name>` is built in Task 6, not with the tuning.** The design's second risk asks for the never-hires
   ratio with a team as strong as a branch before Part B is built. Without `pilot=` that reading is a run of seven
   batches, about an hour; with it, a quarter of an hour.
10. **Three small moves between the design's tasks,** each so that every task's tree compiles and its tests can
    play. The buyout action's type comes with its behaviour (Task 10), not with the pure module. What stops
    compiling when `OutReason` gains its word, the two end views' `kind`, is fixed in the task that adds the word
    (Task 9); the words themselves stay in Task 13. And `endYear` writes `lastValuation` from Task 9 on, so that
    Task 10's bids have a price; the merger is still Task 11's.

## Decisions

The owner's, 5 Dec 2026 (A1 of the spec), and the controller's rulings (the ledger):

- **Decision 11.** Dev teams take ground: presence on their own tile and the six round it, even with no office
  there, added to an office's presence; they keep their Product work.
- **Decision 12.** Buyouts (B11) are built now. D1.3 is answered: rivals may not buy the player's company in this
  version.
- **Decision 13.** Harden what is live: the full tuning, the whole-branch review that was skipped, the polish. New
  features are built with checks only; one whole-branch review, once, in the hardening.
- **Ruling G1.** A takeover is answered at once and carried out as the year closes; no bid in the last year. A
  bought rival's dev teams become the buyer's up to the buyer's cap counted with its new branches, and the rest
  disband. A rival's "runway under a year" is shown as "short of cash". One bid a company a year, and the first
  accepted bid holds. A company cannot be bought before it has closed a year. Rivals' bids are told to the player
  wherever they happen. The buyer does not inherit the target's fog. A team's presence counts for the market only:
  scouting, branch range, the poach's shared city, private candidates and city bonuses still need an office. The
  map's nearest zoom becomes about 8.
- **Ruling G2.** The team's presence lives in `map.reach` (`teamPresence`, `teamRadius`), not in `units.devTeam`,
  and the buyouts' switch is `map.buyout.perYear`, a number.
- **Ruling G3.** The one whole-branch review and its fixes go before the final simulator batches.

What this plan settles beside them (each is in the rules doc, rulings 41 to 52):

1. **Three test configs.** `GROUND` is `TEAMS` with `reach.teamPresence` 0.5; `GROUND_DESIGN` is `TEAMS_DESIGN`
   with that and `cpu.teamGround` 25; `BUYOUTS` and `BUYOUTS_DESIGN` are `TEAMS` and `TEAMS_DESIGN` with
   `buyout.perYear` 1. No new test pins `MAP_CAREER`'s play or its numbers: a test that reads a number in words sets
   that number itself.
2. **Optional keys keep pinned shapes.** `MapLog.units.won`, `MapLog.buyouts`, `OrdersView.buyouts`,
   `TileTeams.ground`, `YearTeams.ground`, `MapYearView.buyouts` and the simulator's new facts are optional and
   absent when their feature did nothing, so the shapes the last build's tests pin with `toEqual` still match.
3. **A team's presence has no cap** with an office's: on an HQ's tile a team makes 1.5.
4. **Users a team won stay** with the company when the team walks on, and churn as any users do (B6's rule for a
   closed branch).
5. **A bought company gives no more orders that year:** its bot's turn is `endTurn` alone. Its year still plays
   (work, market, costs), it is out as "acquired" in the exit step with no failure test, and its report says so.
6. **A buyer that is out as the year closes takes nothing,** whether it failed or was itself bought: its target's
   users wait on their tiles, as any company's do when it goes out.
7. **The reasons are worded without naming a rival's style,** which the game shows only once it is over: the
   Bootstrapper's reason reads "Its founder means to stay independent".

## File structure

```text
src/config.ts, src/config.design.ts   reach.teamPresence, reach.teamRadius, cpu.teamGround                (Task 3)
                                      BuyoutRules, map.buyout                                             (Task 9)
src/map/ground.ts                     teamPresenceOf, campaignBoostOf, Ground, groundOf (new)             (Task 3)
src/map/testKit.ts                    GROUND, GROUND_DESIGN (Task 3); BUYOUTS, BUYOUTS_DESIGN, buyoutBoard,
                                      withValuations (Task 9)
src/map/year.ts                       splitMarket reads groundOf; the log's units.won (Task 4);
                                      the exit step, the merger, lastValuation, the log's buyouts          (Task 11)
src/map/project.ts                    estimateMarket reads groundOf                                       (Task 4)
src/map/types.ts                      MapLog.units.won (Task 4); BuyoutReason, the buyout action and events,
                                      MapState.lastValuation, MapLog.buyouts                              (Task 9)
src/ai/map/unitLayer.ts, takeTurn.ts  groundMarket, groundGain, the choices' worth (Task 5); a bought company's
                                      move (Task 10)
src/sim/runMap.ts, mapReport.ts       teamUsers and its table (Task 6); bids, buyouts and their block     (Task 12)
src/ui/map/mapHelp.ts, mapTour.ts, mapOrders.ts, mapCity.ts, mapYear.ts, mapProbe.ts, CityPanel.tsx,
  MapYearLines.tsx                    the ground in words                                                 (Task 7)
scripts/map-career-check.mjs          run 9 (Task 8); run 10 (Task 14)
src/engine/types.ts                   OutReason gains "acquired": one word                                (Task 9)
src/state/shape.ts, careerRecord.ts   the new reason in a save's shape; the rival's milestone and its buyer (Task 9)
src/map/buyout.ts                     weakenedBy, buyoutPrice, buyoutOdds, pendingBuyouts, buyerOf (new)  (Task 9)
src/map/money.ts                      runwayAfter (orderRunway's sum, moved here)                         (Task 9)
src/map/setup.ts                      lastValuation at the start                                          (Task 9)
src/map/actions.ts                    the buyout order: its reasons, its roll, its effect                 (Task 10)
src/state/mapSave.ts                  MAP_SAVE_VERSION 4; versions 3 and 1 migrated                       (Task 11)
src/ai/map/mapLayer.ts                the Incumbent's bids                                                (Task 12)
src/sim/args.ts, scripts/sim.ts       pilot=<name>: the baseline bot's batch and one pilot's            (Task 6)
src/sim/mapPilots.ts, scripts/sim.ts  buyPilot and its batch                                              (Task 12)
src/state/mapMilestones.ts            mapMilestonesOf: the buyer's name on a rival's milestone (new)      (Task 13)
src/state/mapStore.ts                 the store reads mapMilestonesOf                                     (Task 13)
src/ui/outWords.ts                    how a company went out, in words, for every screen (new)            (Task 13)
src/ui/careerTimeline.ts, careerEnd.ts, viewModel.ts, components/RivalsPanel.tsx, screens/EndScreen.tsx  (Task 13)
src/ui/map/mapOrders.ts, mapYear.ts, rivalBeats.ts, mapHelp.ts, mapProbe.ts                             (Task 13)
src/ui/map/OrdersPanel.tsx, MapYearLines.tsx, MapCareerScreen.tsx                                        (Task 14)
src/config.ts (MAP_CAREER.map only), docs/map-career-rules.md (the tuning log)                           (Task 18)
README.md                             the sim:map row (Task 12); the browser check's row (Tasks 8 and 14)
```

New test files: `src/map/ground.test.ts`, `config.ground.test.ts`, `year.ground.test.ts`, `project.ground.test.ts`,
`ground.fuzz.test.ts`, `buyout.test.ts`, `config.buyout.test.ts`, `actions.buyout.test.ts`, `year.buyout.test.ts`,
`buyout.replay.test.ts`, `buyout.fuzz.test.ts`; `src/ai/map/unitLayer.ground.test.ts`, `takeTurn.ground.test.ts`,
`mapLayer.runway.test.ts`, `mapLayer.buyout.test.ts`, `takeTurn.buyout.test.ts`; `src/sim/runMap.ground.test.ts`, `mapReport.ground.test.ts`,
`args.pilot.test.ts`, `mapPilots.buyout.test.ts`, `mapReport.buyout.test.ts`, `runMap.buyout.test.ts`;
`src/state/careerRecord.buyout.test.ts`, `mapSave.buyout.test.ts`, `mapStore.buyout.test.ts`,
`mapMilestones.test.ts`; `src/ui/outWords.test.ts`, `careerEnd.buyout.test.ts`; `src/ui/map/mapHelp.ground.test.ts`,
`mapTour.ground.test.ts`, `mapOrders.ground.test.ts`, `mapCity.ground.test.ts`, `mapYear.ground.test.ts`,
`mapProbe.ground.test.ts`, `mapOrders.buyout.test.ts`, `mapYear.buyout.test.ts`, `rivalBeats.buyout.test.ts`,
`mapHelp.buyout.test.ts`, `mapProbe.buyout.test.ts`; and Task 15's, named in it.

## Shared contract

Names that cross tasks. Each task uses them exactly as written. `config` defaults to `MAP_CAREER` wherever it is
optional, but in `src/map/testKit.ts`, whose helpers default to a test config; the default is written beside each.

```ts
// ── src/config.ts ──────────────────────────────────────────────────────────────────────── Tasks 3 and 9
// MapRules.reach gains `readonly teamPresence: number; readonly teamRadius: number`.          (Task 3)
// MapRules.cpu gains `readonly teamGround: number`.                                           (Task 3)
//   MAP_CAREER.map: reach.teamPresence 0.5 · reach.teamRadius 1 · cpu.teamGround 25
//   MAP_DESIGN:     reach.teamPresence 0   · reach.teamRadius 1 · cpu.teamGround 0
export interface BuyoutRules {                                                                 // Task 9
  readonly perYear: number;            // bids a company may make a year; 0: no buyouts in the game
  readonly weakRatio: number;          // weakened: worth at most this share of the buyer
  readonly weakRunway: number;         // weakened: runway (ruling 24, no order) under this many years
  readonly premium: number;            // the price: last year's closing valuation × this
  readonly floorSalaryYears: number;   // the price is never under this × the target's head count × the salary
  readonly base: number;               // the chance before its reasons
  readonly min: number;
  readonly max: number;
  readonly reasons: Readonly<Record<BuyoutReason, number>>;   // what each reason adds to the chance
  readonly botYears: number;           // a bot values a target's users at this many years of revenue
  readonly botBidAt: number;           // a bot bids only at this chance or more
}
// MapRules gains `readonly buyout: BuyoutRules` (after `units`). MAP_CAREER.map and MAP_DESIGN, both (MAP_DESIGN's perYear 0):
//   buyout: { perYear: 1, weakRatio: 0.5, weakRunway: 1, premium: 1.3, floorSalaryYears: 1, base: 0.5, min: 0.1, max: 0.9,
//             reasons: { runway: 0.3, rescued: 0.2, hype: 0.1, bootstrapper: -0.3, public: -0.2 }, botYears: 3, botBidAt: 0.5 }

// ── src/map/ground.ts ──────────────────────────────────────────────────────────────────── Task 3
/** Per tile: the highest over the company's teams of `reach.teamPresence` × `reach.presenceFalloff` per hex, out to
 *  `reach.teamRadius`; all 0 with `teamPresence` at 0 or with no team. */
export const teamPresenceOf: (map: MapState, companyId: CompanyId, config: MapCareerConfig) => Float64Array;
/** Per tile: `campaign.pull` on the tiles each of the company's campaigns' offices reach, else 1. Set, not multiplied. */
export const campaignBoostOf: (map: MapState, companyId: CompanyId, config: MapCareerConfig) => Float64Array;
export interface Ground {
  readonly office: Float64Array;       // presenceOf
  readonly team: Float64Array;         // teamPresenceOf
  readonly presence: Float64Array;     // office + team, tile by tile
  readonly boost: Float64Array;        // campaignBoostOf
}
export const groundOf: (map: MapState, companyId: CompanyId, config: MapCareerConfig) => Ground;

// ── src/map/testKit.ts ─────────────────────────────────────────────────────────────────── Tasks 3 and 9
export const GROUND: MapCareerConfig;          // withMap({ reach: { teamPresence: 0.5, teamRadius: 1 } }, TEAMS)
export const GROUND_DESIGN: MapCareerConfig;   // withMap({ reach: { teamPresence: 0.5, teamRadius: 1 }, cpu: { teamGround: 25 } }, TEAMS_DESIGN)
export const BUYOUTS: MapCareerConfig;         // withMap({ buyout: { perYear: 1 } }, TEAMS)
export const BUYOUTS_DESIGN: MapCareerConfig;  // withMap({ buyout: { perYear: 1 } }, TEAMS_DESIGN)
/** teamMap with seat 1's HQ in the tech valley (city 1), played one year with no order and opened: 1991, the player
 *  to move, every company with a closed year. */
export const buyoutBoard: (config?: MapCareerConfig) => MapCareerState;                          // BUYOUTS
/** The state with map.lastValuation replaced, by company id. For tests only. */
export const withValuations: (state: MapCareerState, values: readonly number[]) => MapCareerState;

// ── src/map/types.ts ───────────────────────────────────────────────────────────────────── Tasks 4 and 9
// MapLog.units gains `readonly won?: readonly number[]` (Task 4): by company id, the users its teams' presence won
//   this year; present only when `reach.teamPresence` is above 0.
export type BuyoutReason = "runway" | "rescued" | "hype" | "bootstrapper" | "public";           // Task 9
// MapAction gains `| { readonly kind: "buyout"; readonly targetId: CompanyId }`.               (Task 10)
// MapEvent kinds gain buyoutWon and buyoutLost; fields beside kind and companyId: targetId, price, chance.   (Task 10)
// MapState gains `readonly lastValuation: readonly number[]`: by company id, the valuation each company closed
//   last year at; 0 for a seat whose company has closed no year.                               (Task 9)
export interface BuyoutDeal {
  readonly buyerId: CompanyId;
  readonly targetId: CompanyId;
  readonly price: number;
}
export interface BuyoutClosed extends BuyoutDeal {     // one entry of MapLog.buyouts            (Task 9; written from Task 11)
  readonly taken: boolean;             // false: the buyer was out as the year closed, and took nothing
  readonly users: number;              // moved to the buyer, tile by tile
  readonly people: number;             // joined the buyer
  readonly freed: number;              // found no room, and joined the shared pool
  readonly cash: number;               // moved to the buyer; 0 when the target had none
  readonly offices: readonly number[]; // the cities where the buyer gained a branch, ascending
  readonly teams: number;              // dev teams that joined the buyer
}
// MapLog gains `readonly buyouts?: readonly BuyoutClosed[]`: in the order accepted; only in a year with one.

// ── src/map/money.ts ───────────────────────────────────────────────────────────────────── Task 9
/** Ruling 24's runway after an order: the body of today's orderRunway (src/ai/map/mapLayer.ts), which now calls it. */
export const runwayAfter: (state: MapCareerState, companyId: CompanyId, cost: number, rent: number, config: MapCareerConfig) => number | null;

// ── src/map/buyout.ts ──────────────────────────────────────────────────────────────────── Task 9
export type Weakness = "valuation" | "runway" | "rescued";
export const weakenedBy: (state: MapCareerState, buyerId: CompanyId, targetId: CompanyId, config?: MapCareerConfig) => readonly Weakness[];
export const buyoutPrice: (state: MapCareerState, targetId: CompanyId, config?: MapCareerConfig) => number;   // whole dollars
export const buyoutOdds: (state: MapCareerState, buyerId: CompanyId, targetId: CompanyId, config?: MapCareerConfig) =>
  { readonly chance: number; readonly reasons: readonly { readonly reason: BuyoutReason; readonly change: number }[] };
export const bidsMade: (map: MapState, companyId: CompanyId) => number;             // this year's, won or lost
export const pendingBuyouts: (map: MapState) => readonly BuyoutDeal[];              // in the order accepted
export const buyerOf: (map: MapState, targetId: CompanyId) => CompanyId | null;     // who it has agreed to be bought by

// ── src/map/actions.ts ─────────────────────────────────────────────────────────────────── Task 10
// actionBlocker, applyAction: the "buyout" order, with its reasons in ruling 46's order.

// ── src/ai/map/unitLayer.ts, takeTurn.ts ───────────────────────────────────────────────── Task 5
/** What the unit step reads of the market, made once a step; null when ground is not scored
 *  (`cpu.teamGround` or `reach.teamPresence` at 0, or `units.cap.max` at 0: no team can stand), and then nothing is
 *  estimated, so the run with dev teams off pays for no estimate. */
export const groundMarket: (state: MapCareerState, companyId: CompanyId, config: MapCareerConfig) => MarketEstimate | null;
/** The users a team standing on `tile` would win this year, over what the company wins without it. `without`: the
 *  number of the company's team left out of both sides (the one that walks), or null for a new team. */
export const groundGain: (state: MapCareerState, companyId: CompanyId, tile: TileIndex, market: MarketEstimate,
  without: number | null, config: MapCareerConfig) => number;
export const hireChoice: (state: MapCareerState, companyId: CompanyId, policy: UnitPolicy, config: MapCareerConfig,
  ground?: MarketEstimate | null) => MapAction | null;
export const walkChoice: (state: MapCareerState, companyId: CompanyId, unit: number, config: MapCareerConfig,
  ground?: MarketEstimate | null) => MapAction | null;
// `ground` omitted: the choice makes its own (groundMarket). botTurn makes one before the step's first disband and
// hands it to every hire and walk of the step.

// ── src/sim ────────────────────────────────────────────────────────────────────────────── Tasks 6 and 12
// runMap.ts, SimMapCareer.map gains, each optional in the type and present in every career runMapCareer plays:
//   readonly teamUsers?: Readonly<Record<number, readonly number[]>>;   // by checkpoint year, then seat      (Task 6)
//   readonly bids?: number;                                             // every company's, over the career   (Task 12)
//   readonly buyouts?: readonly { readonly year: number; readonly buyer: Controller; readonly users: number }[];   // closed and taken
// mapPilots.ts: MAP_PILOT_NAMES gains buyer: "Buys out whenever it can".
export const buyPilot: MapPilot;                                                                 // Task 12
// mapReport.ts: batchWords(8) is "eight batches".                                               (Task 12)
// args.ts: SimArgs gains `readonly pilot?: MapPilotKey`, from `pilot=<name>` (mode=map only).   (Task 6)
// mapReport.ts: MapPilotRuns.neverExpands becomes optional, for a run of one pilot; checkMapTargets' second
//   parameter then takes `undefined` as well as `null`, since src/sim/mapReport.test.ts:39 hands it
//   `pilots.neverExpands` and that file may not be edited.                                       (Task 6)
export type MapPilotKey = "neverExpands" | "alwaysExpands" | "campaigner" | "poacher" | "neverHires" | "alwaysHires"
  | "buyer";                          // = keyof typeof MAP_PILOT_NAMES, which args.ts imports (type and keys): "buyer"
                                      // appears with Task 12's entry and needs no edit of args.ts

// ── src/state ──────────────────────────────────────────────────────────────────────────── Tasks 9, 11 and 13
// careerRecord.ts: the rivalOut milestone gains `readonly buyer?: string`, and its reason may be "acquired"; the
//   player's own milestones (rescued, out) accept "bankrupt" and "fired" only.                  (Task 9)
export const MAP_SAVE_VERSION = 4;                                                               // Task 11
export const mapMilestonesOf: (before: MapCareerState, log: MapYearLog, after: MapCareerState) => Milestone[];   // Task 13

// ── src/ui ─────────────────────────────────────────────────────────────────────────────── Tasks 7 and 13
// mapCity.ts: TileTeams gains `readonly ground?: string`.   mapYear.ts: YearTeams gains `readonly ground?: string`.   (Task 7)
// mapProbe.ts, MapCareerProbe gains groundTiles(): readonly number[] and teamsWon(): number | null.                  (Task 7)
export interface BuyoutOption extends OrderOption {      // mapOrders.ts; key "buyout:2"         (Task 13)
  readonly price: number;
  readonly chance: number;
  readonly reasons: readonly string[];   // "Short of cash: +30%"
}
// OrdersView gains `readonly buyouts?: readonly BuyoutOption[]`: one for each rival in the game; absent with the switch off.
// mapYear.ts: MapYearView gains `readonly buyouts?: readonly string[]`.                         (Task 13)
// mapProbe.ts, MapCareerProbe gains bids(): readonly { readonly id: number; readonly blocked: string | null;
//   readonly price: number; readonly chance: number }[] and boughtBy(seat: number): string | null.   (Task 13)
export const outWords: (reason: OutReason, buyer?: string | null) =>                             // outWords.ts (Task 13)
  { readonly short: string; readonly past: string; readonly title: string };
export const buyersBySeat: (record: CareerRecord) => Readonly<Record<number, string>>;           // careerTimeline.ts (Task 13)
```

---

## The tasks, and who builds what

| Task | The design's name | Checkout | Waits for |
|---|---|---|---|
| 0 | Task 0: baselines, spec, plan | main | nothing |
| 1 | P1: a nearer camera | side | 0 |
| 2 | P2: `moneyExact` | side | 1 |
| 3 | A1: numbers and the ground's arithmetic | main | 0 |
| 4 | A2: the year, the projection, the log | main | 3 |
| 5 | A3: the bots value ground | main | 4 |
| 6 | A4: the simulator | side | 5 |
| 7 | A5: words and panels | side | 2 and 4 |
| 8 | A6: the browser, run 9 | main | 5 and 7 |
| 9 | B1: numbers, types, the pure module | main | 8 |
| 10 | B2: the action | main | 9 |
| 11 | B3: the merger, the state, the save | main | 10 |
| 12 | B4: bots, pilot, simulator | side | 6 and 11 |
| 13 | B5: words and panels | side | 7 and 11 |
| 14 | B6: screen and browser, run 10 | main | 12 and 13 |
| 15 | C1: the deferred defects | main | 14 |
| 16 | C2: measure | side | 14 |
| 17 | C3: the whole-branch review and its fixes | main | 15 |
| 18 | C4: tune | side for the trials, main for the commit | 16 and 17 |
| 19 | C5: done when | main, alone on the machine | 18 |

The stages are the design's: (1) Tasks 3, 4, 5 in the main checkout while 1, 2 and then 7 are built in the side one;
(2) Task 8, then 9 to 11 in main while 6 and then 13 are built in side; (3) Task 14 in main after 12 in side;
(4) Tasks 15 and 17 in main while 16 measures in side; (5) Task 18, then Task 19 alone on the machine. Parts A and B
both edit `year.ts`, `types.ts`, `config.ts`, `mapOrders.ts`, `mapHelp.ts`, `mapYear.ts` and `mapReport.ts`, so
their rules are built one after the other. If the controller sets up a third checkout for the simulator-only work
(Tasks 16 and 18's trials), the same rules hold there.

### Task 0: Baselines, spec and plan (done)

Done on 5 Dec 2026 on top of `864d1d6`; its commit is `<BASE>`.

- `docs/superpowers/plans/2026-12-05-map-career-ground-baseline/sim-map.txt` is `npm run -s sim:map -- games=100` at
  `864d1d6` (exit 0): seven batches, all pilots, the stand-in winning 29.0%.
- At `864d1d6`, `npm run sim` and `npm run sim:career` printed the Phase 1 baselines and the map with teams off (the
  nine `set=` values) printed the Phase 4 baseline, each identical but for its timing lines.
- The spec gained decisions 11 to 13 and the calls told with them, and the changes they make to B1, B5, B7, B8, B11,
  B14, B16 to B20, C1 to C3 and D1.3. `docs/map-career-rules.md` gained rulings 41 to 52 and the lines they add to
  the order of a year.
- This plan.

### Task 1: a nearer camera for the map

**Why.** A dev team's van is about 7 px long at the map's nearest zoom (the camera rig's limit, 2.6 times), so it reads as a speck; the marker over it is what finds a team. The owner asked for "a van you can see without the marker". The cheapest honest fix is to let the map zoom nearer: no layout or picking invariant moves.

**Files:**
- Modify: `src/world/core/CameraRig.ts` (`CameraRigOptions.zoomMax?: number`; default the module's `ZOOM_MAX`; kept on the instance and used wherever `ZOOM_MAX` clamps today: the framing near line 215 and `zoomAt` near line 318)
- Modify: `src/world/map/MapWorld.ts` (the rig is built near line 78: `new CameraRig({ reducedMotion, zoomMax: MAP_ZOOM_MAX })`; export `MAP_ZOOM_MAX = 8` from `src/world/map/mapLayout.ts`, beside `MAP_PAN_MARGIN` and `MAP_FRAME_FILL`, with a comment saying what it is for)
- Modify: `scripts/map-career-check.mjs` (run 8 zooms to the camera's limit for its screenshots: the comment near lines 90-97 and `ZOOM_WHEELS` follow the new limit)
- Create: `src/world/core/CameraRig.zoomMax.test.ts`, `src/world/map/MapWorld.zoom.test.ts`
- No existing test file is edited: `src/world/core/CameraRig.test.ts` reads the constants on a default rig and must pass as it is, as must the `mapLayout`, `mapPieces` and `HexMapSystem` units tests.

**Requirements.**
- A rig made with no `zoomMax` behaves exactly as today (the office world is untouched).
- A rig made with `zoomMax: 8` zooms in to 8 times and no further, by the wheel (`zoomAt`) and by framing; zooming out is unchanged (`ZOOM_MIN`).
- The map world passes `MAP_ZOOM_MAX`; the office world passes nothing.
- 8 is a starting point: judge it on the built page. At the nearest zoom a lone van must read plainly as a vehicle in its company's colour, the marker must still sit under it, city labels and the selection ring must still read, and shadows must not turn to blocks. If 8 is too near or too far by what you see, choose the value that reads best and say why.
- `scripts/map-check.mjs` passes unedited (19 draw calls at rest).

- [ ] **Step 1:** the two tests, failing (no option yet): the default rig's limits; a rig with `zoomMax: 8` clamps at 8 by `zoomAt` and by framing; the map world's rig takes `MAP_ZOOM_MAX` (read it through the world's test kit: zoom far in and read the rig's or the world's reported scale).
- [ ] **Step 2:** the option and the constant; tests pass.
- [ ] **Step 3:** build, open the game in headless Chromium at 1280 × 800 and 1024 × 768 (`scripts/map-career-check.mjs` shows how a career is started; hire a team, zoom to the limit with the wheel over the team's tile) and read the PNGs: the van, its marker, a city's label, the ring. Screenshots outside the repository.
- [ ] **Step 4:** the checks: `npx tsc -b && npx eslint . --max-warnings=0 && npm test`; `npx vite build`; `node scripts/map-check.mjs --no-build`; `node scripts/map-career-check.mjs --no-build --shots <a folder outside the repository>`.
- [ ] **Step 5: Commit** (one commit, staged by path): `world: the map's camera zooms in to 8 times, so a dev team's van reads as a van`

### Task 2: a dev team's price and upkeep shown exactly

**Why.** `money()` in `src/ui/format.ts` rounds to whole thousands on every screen, so a team's upkeep of $12,500 a year prints as "$13K a year", and two teams as "$25K a year". The charge is exact; the words are not.

**Files:**
- Modify: `src/ui/format.ts`: `export const moneyExact: (value: number) => string`. It is `money()`, except that an amount under $1,000,000 (in absolute value) that is not a whole thousand keeps one decimal of its thousands: "$12.5K", "-$12.5K"; "$50K", "$950", "$1.23M" exactly as `money()` gives them. An amount that would need more than one decimal is rounded to one ("$12.3K" for $12,340).
- Modify: `src/ui/map/mapOrders.ts`: a team's price and upkeep, wherever the Orders panel's model prints them (the hire's detail and its question near lines 187-189, the disband's question near line 217, the summary near line 224), use `moneyExact`.
- Modify: `src/ui/map/MapYearLines.tsx`: the report's two team money lines (near lines 56-57) use `moneyExact`.
- Create: `src/ui/format.exact.test.ts`, `src/ui/map/mapOrders.money.test.ts`
- No existing test file is edited: `src/ui/map/mapOrders.units.test.ts` and `mapYear.units.test.ts` use whole thousands and must pass as they are. Every other screen, both golden tests and the simulator's own `money` are untouched.

**Requirements.**
- On the game's numbers in 1990 the Orders panel reads "$25K now, then $12.5K a year." for a hire, and "1 of 1 dev team · $12.5K a year" for one team; with two teams "$25K a year".
- `moneyExact` agrees with `money` on every whole thousand and on every amount of $1M or more (test a sweep).
- Read each number from the config or the rules' own functions in the tests; pin no price as a literal that the tuning would move, except in the formatter's own table of cases.

- [ ] **Step 1:** the formatter's tests, failing; then `moneyExact`.
- [ ] **Step 2:** `mapOrders.money.test.ts`, failing on "$13K"; then the call sites.
- [ ] **Step 3:** the checks: `npx tsc -b && npx eslint . --max-warnings=0 && npm test`.
- [ ] **Step 4: Commit** (one commit, staged by path): `ui: a dev team's price and upkeep are shown to the half thousand, so $12,500 a year no longer reads $13K`

### Task 3: The ground's numbers and arithmetic (`src/map/ground.ts`)

**Files:**
- Create: `src/map/ground.ts`, `src/map/ground.test.ts`, `src/map/config.ground.test.ts`
- Modify: `src/config.ts`, `src/config.design.ts`, `src/map/index.ts` (exports), `src/map/testKit.ts` (`GROUND`,
  `GROUND_DESIGN`)

**Interfaces:**
- Consumes: `presenceOf`, `officesOf`, `officeRadius`, `cityOf` (`reach.ts`); `tilesWithin`, `tileDistance`,
  `neighbourTiles` (`hex.ts`); `withMap`, `TEAMS`, `TEAMS_DESIGN`, `teamBoard`, `boardTile`, `withTeams`, `act`
  (`testKit.ts`); `changedNumbers` (`src/sim/changes.ts`); `MAP_DESIGN`, `MAP_CAREER`.
- Produces: `reach.teamPresence`, `reach.teamRadius`, `cpu.teamGround`; `teamPresenceOf`, `campaignBoostOf`,
  `Ground`, `groundOf`; `GROUND`, `GROUND_DESIGN`.

**The rules** (ruling 41).
- The config's three numbers as the Shared contract gives them, each with a doc comment in `MapRules`:
  `teamPresence` "a dev team's presence on its own tile; 0: a team gives none", `teamRadius` "how many hexes out it
  reaches, falling by `presenceFalloff` a hex; a whole number, at most `units.sight`", `teamGround` "what a bot's
  unit step gives the share of the year's new users a team would win, beside its Product work; 0: work alone".
- `ground.ts` is a new module, not part of `reach.ts`: `units.ts` imports `reach.ts`, and the ground reads
  `map.units`. Its file comment in `reach.ts`'s manner: what it is, that it is pure, that powers are built by
  multiplication.
- `teamPresenceOf`: a new `Float64Array`, all 0 when `teamPresence` is 0 or less. Else, for each of the company's
  teams in `map.units`, every tile within `teamRadius` of its tile (`tilesWithin`, so only tiles of the grid, water
  among them) gets `teamPresence × presenceFalloff` to the tile's distance, built by multiplication as `presenceOf`
  builds its own; the highest over the teams counts, never the sum.
- `campaignBoostOf`: a new array of 1s; for each of `map.campaigns` that is the company's and whose office in that
  city still stands, the tiles within that office's radius are set to `campaign.pull`. Set, never multiplied: two
  campaigns over one tile still give `campaign.pull`. This is the loop `year.ts:254-260` and `project.ts:91-97` each
  write today; Task 4 removes both.
- `groundOf`: `office` is `presenceOf`, `team` is `teamPresenceOf`, `presence[t] = office[t] + team[t]`, `boost` is
  `campaignBoostOf`. No cap on the sum. It takes no viewer: a caller that must respect a fog hands it a map that
  holds only what its company may see (Task 4).

- [ ] **Step 1: Write `src/map/ground.test.ts`.** Every state is `teamBoard(GROUND)` unless said; `HQ = boardTile(6)`;
  `FAR = boardTile(20, 5)`, land that no office reaches.

  ```ts
  it("a team's presence: 0.5 on its own tile, 0.35 on the six round it, and nothing beyond", () => {
    const state = withTeams(teamBoard(GROUND), [{ companyId: 0, number: 1, tile: FAR }], GROUND);
    const team = teamPresenceOf(state.map, 0, GROUND);
    const round = neighbourTiles(FAR, 36, 25);
    expect(round).toHaveLength(6);
    expect(team[FAR]).toBe(0.5);
    for (const tile of round) expect(team[tile]).toBe(0.5 * 0.7);
    expect([...team].filter((here) => here > 0)).toHaveLength(7);
    expect([...teamPresenceOf(state.map, 3, GROUND)].every((here) => here === 0)).toBe(true);
  });
  ```

  And these:
  - `"two teams of one company: the highest counts, never the sum"`: teams on `FAR` and on one of its neighbours:
    0.5 on both tiles, 0.35 on every other tile within 1 of either.
  - `"a team's presence is added to an office's"`: a team on `HQ`: `groundOf(…).presence[HQ]` is 1.5, a tile one hex
    out `0.7 + 0.5 * 0.7`, a tile three hexes out the office's alone; `office` equals `presenceOf(…)` and `team`
    equals `teamPresenceOf(…)`, element by element.
  - `"at the grid's edge, only tiles of the grid"`: a team on tile 0: `1 + neighbourTiles(0, 36, 25).length` tiles
    above 0.
  - `"with teamPresence 0 the presence is the offices', bit for bit"`: on `teamBoard()` (`TEAMS`) with teams of two
    companies placed: for every company, `groundOf(…).presence` equals `presenceOf(…)` under `Object.is`, tile by
    tile, and `team` is all 0.
  - `"the radius: 0 is its own tile, 2 is nineteen tiles"`: `withMap({ reach: { teamPresence: 0.5, teamRadius: 0 } },
    TEAMS)` gives one tile; `teamRadius: 2` gives 19, the outer twelve at `0.5 * 0.7 * 0.7`.
  - `"the boost: the campaign's pull on its office's tiles, set once"`: after `act(state, 0, { kind: "campaign",
    cityId: 0 }, 1, GROUND)` the boost is `campaign.pull` on every tile within 3 of `HQ` and 1 elsewhere, and all 1
    for every other company. With `map.campaigns` holding that campaign twice by hand, still `campaign.pull`, not its
    square. With a campaign by hand in a city where the company has no office, all 1.
- [ ] **Step 2: Write `src/map/config.ground.test.ts`:**
  - `"the design holds the ground off; the game holds it on"`: `MAP_DESIGN.reach.teamPresence` is 0,
    `MAP_DESIGN.reach.teamRadius` 1, `MAP_DESIGN.cpu.teamGround` 0; `MAP_CAREER.map.reach.teamPresence` is above 0
    and `MAP_CAREER.map.cpu.teamGround` is 0 or more (their values are the tuning's to move, so neither is pinned).
  - `"numbers the ground can be worked out with, in the design and in the game"`: `teamPresence` finite and 0 or
    more; `teamRadius` whole, 0 or more, and at most `units.sight` (so every tile a team gives presence on is already
    in its company's view, and `fog.ts` does not change); `teamGround` finite and 0 or more.
  - `"GROUND and GROUND_DESIGN switch the ground on and change nothing else"`: `GROUND.map.reach` equals
    `{ ...TEAMS.map.reach, teamPresence: 0.5, teamRadius: 1 }` and `{ ...GROUND.map, reach: null }` equals
    `{ ...TEAMS.map, reach: null }`; `GROUND_DESIGN` against `TEAMS_DESIGN` the same with `reach` and `cpu` set aside,
    `GROUND_DESIGN.map.cpu` equal to `{ ...TEAMS_DESIGN.map.cpu, teamGround: 25 }`.
- [ ] **Step 3: Run them.** `npx vitest run src/map/ground.test.ts src/map/config.ground.test.ts`. Expected: FAIL (no
  module `./ground`; no such keys).
- [ ] **Step 4: Implement** as above; `index.ts` exports the three functions and the type `Ground`.
- [ ] **Step 5: Run them, then the checks, the race and the career, the new features off and the map with teams off
  (both without `set=map.buyout.perYear=0`), and the guard.** Nothing reads the new numbers yet, so the
  new-features-off diff with no `set=` at all also prints nothing: check that too. Expected: PASS; every diff empty;
  the guard prints nothing.
- [ ] **Step 6: Commit.**

  ```bash
  git add src/config.ts src/config.design.ts src/map/ground.ts src/map/index.ts src/map/testKit.ts \
    src/map/ground.test.ts src/map/config.ground.test.ts
  git commit -m "map: the ground's numbers and arithmetic: a dev team's presence on its tile and round it, added to the offices', switched off in the design"
  ```

### Task 4: The year, the projection and the log

**Files:**
- Create: `src/map/year.ground.test.ts`, `src/map/project.ground.test.ts`, `src/map/ground.fuzz.test.ts`
- Modify: `src/map/year.ts` (`splitMarket`, the log), `src/map/project.ts` (`estimateMarket`), `src/map/types.ts`
  (`MapLog.units.won`); under "The full-career seeds" only, `src/state/mapStore.fullCareer.test.ts`

**Interfaces:**
- Consumes: Task 3's `groundOf`, `teamPresenceOf`, `GROUND`, `GROUND_DESIGN`; `splitTileMarket` (signature
  unchanged); `mapViewFor`; `playYear`, `withMapCompany`, `teamMap`, `teamBoard`, `boardTile`, `withTeams`;
  `fuzzedCareer` (`src/map/unitsFuzzKit.ts`, which takes a config); `replayMapCareer`.
- Produces: the market split by pull × (office presence + team presence) × boost, in the year and in the projection;
  `MapLog.units.won`.

**The rules** (rulings 41 to 43).
- `splitMarket` calls `groundOf(map, id, config)` once for each launched company: its `presence` and `boost` are what
  `splitTileMarket` is handed; a company that is not launched keeps all 0 and all 1. The campaign loop goes.
  `splitTileMarket` and `market.ts` do not change.
- **Attribution.** For each launched company, the users its teams won: on every tile where its `team` is above 0,
  `won[tile] × team[tile] ÷ (office[tile] + team[tile])`, summed over the tiles and rounded once (`Math.round`); 0
  for every other company. `TileMarket` carries it by company id.
- **The log.** The `units` block (present, as before, only in a year with a team held or hired) gains
  `won: <those numbers>` only when `config.map.reach.teamPresence > 0`. With it at 0 the block has its three keys,
  and a log is what it was.
- `estimateMarket`: the company's own `presence` and `boost` are `groundOf(map, companyId, config)`'s, so `reached`
  holds every tile where office or team presence is above 0 and `weight` is `presence × boost`. A rival's presence is
  its offices' in sight plus its teams' in view, with no boost: `presenceOf(inSight, rival.id, config)` and
  `teamPresenceOf(inSight, rival.id, config)` added, where `inSight` is `{ ...map, offices: view.offices, units:
  view.units }`. `mapViewFor` already keeps a rival's team only on a tile whose fog is 2, so nothing else guards the
  fog. Rivals' campaigns stay out of the estimate, as today.
- Users a team won are ordinary users: they stay on their tiles when the team walks on, and churn tile by tile as
  every company's users do. Nothing is written for that; a test pins it.

- [ ] **Step 1: Write the tests.** `launched(state, id)` is the test file's own: `withMapCompany(state, id,
  { quality: 60, launched: true })`. A launched company must also have pull above 0 for a test to see it win: where
  the board's default plan gives it none, the test gives it a `settings` action with marketing, the same in both
  years it compares. `VALLEY = boardTile(13)`: city 1, a tech valley no office reaches.

  ```ts
  // src/map/year.ground.test.ts
  it("a team where no office reaches wins a pool that was unserved", () => {
    const bare = launched(teamMap(GROUND), 0);
    const placed = withTeams(bare, [{ companyId: 0, number: 1, tile: VALLEY }], GROUND);
    const without = playYear(bare, {}, 1, GROUND);
    const withTeam = playYear(placed, {}, 1, GROUND);
    const round = [VALLEY, ...neighbourTiles(VALLEY, 36, 25)];
    const gained = round.reduce((sum, tile) => sum + (withTeam.state.map.tileUsers[0] as Uint32Array)[tile], 0);
    expect(gained).toBeGreaterThan(0);
    expect(round.every((tile) => (without.state.map.tileUsers[0] as Uint32Array)[tile] === 0)).toBe(true);
    expect(without.log.map.unserved - withTeam.log.map.unserved).toBe(gained);
    // No office of the player's reaches these tiles, so every user won there is the team's.
    expect(withTeam.log.map.units?.won).toEqual([gained, 0, 0, 0]);
  });
  ```

  And these, in `year.ground.test.ts`:
  - `"a rival's team splits a tile with an office"`: the player and the Incumbent launched, the Incumbent's team on
    the player's HQ tile: the player wins fewer users there than in the same year without that team, the Incumbent
    wins the difference, and the two counts stand as `pull × 1` to `pull × 0.5` within one user (the pulls are the
    companies' `lastPull` after the year).
  - **(Review Focus 4)** `"two rivals' teams on a city with no office split its pool, and a third company wins
    nothing there"`: the player's and the Incumbent's teams both on `VALLEY`, both launched: on that tile the two
    counts sum to the tile's whole pool (the same year with only the player's team gives the player that sum), they
    stand as the two pulls within one user, and seats 1 and 2 hold no user on any of the seven tiles.
  - `"users stay when the team walks on, and churn"`: after the first test's year, the team walks three hexes on in
    1991 and the year is played: the player still holds users on `VALLEY`, fewer than it held, none were won there,
    and `log.map.units?.won?.[0]` counts only what it won round its new tile. (`withTeams` leaves the fog as it is,
    so the ground round `VALLEY` is not seen: the test sets the walk's ground seen by hand, as Task 5's `seen` does,
    or walks toward the HQ over the ground the start showed, since a walk goes only over seen ground.)
  - `"a company that is not launched wins nothing with a team"`: the first test's board with the player not launched:
    no user of the player's anywhere, `units.won` all 0, and `unserved` as with no team.
  - `"a campaign lifts a team's presence only on that office's tiles"`: the player and the Incumbent launched, the
    player's team on `boardTile(9)` (three hexes from its HQ, in the Incumbent's branch's reach), the year played
    with and without the player's campaign in city 0: on `boardTile(9)` the player wins more with the campaign; on
    `boardTile(10)`, which its HQ does not reach, it wins the same.
  - `"the log's count is the team's share of each tile, rounded once"`: in the year of "a rival's team splits a tile",
    with the player's own team on a tile one hex from its HQ: `units.won[0]` equals `Math.round` of the sum, over
    the seven tiles, of the users won there × `team ÷ (office + team)` from `groundOf` on the board the year closed
    on.
  - `"no count with the ground off, and no block with no team"`: the first test's year on `TEAMS`:
    `"won" in (log.map.units ?? {})` is false and `Object.keys(log.map.units ?? {})` is `["work", "upkeep",
    "hired"]`; a year on `GROUND` with no team has no `units` key.
  - (Decision 11: "it keeps its Product work") `"a team keeps its Product work: the ground changes none of it"`: the
    first test's board with the team, played on `GROUND` and on `TEAMS`: `log.map.units.work` and the player's
    `report.work.product` are the same in both, and `unitWork(map, 0, GROUND)` equals `unitWork(map, 0, TEAMS)`.
  - (G1: "a team's presence counts for the market only") `"a team gives no reach, no view and no city bonus: only the
    split reads it"`: the first test's `placed` board against `bare`, on `GROUND`, for the player: `demandReached`,
    `citiesInRange(map, 0, expansionRange)`, `sharedCities(map, 0, 3)`, `hasBonus` and `bonusFactor` for every bonus
    (the tech valley holds the team), `privateCandidates(state, 0, GROUND)` and the fog row after `refreshView` are
    the same with the team as without it; only `groundOf(...).presence` differs.
  - `"users are the tiles' sum, for every company, after each of these years"`.

  `src/map/project.ground.test.ts`:
  - **(Review Focus 2)** `"a rival's team out of view changes nothing in the projection"`: on `teamBoard(GROUND)`,
    both launched, the Incumbent's team on a tile four hexes from the player's HQ and out of its view, whose
    presence falls on a tile the HQ reaches: `estimateMarket(state, 0, GROUND)` and `projectYear(state, 0, plan,
    GROUND)` equal those of the same state without that team; with the team one hex nearer, in view,
    `rivalWeight` on its tile is higher.
  - `"the estimate counts the company's own team: its tiles are reached, its presence weighed"`: a team on `VALLEY`:
    `reached` holds the seven tiles and `weight[VALLEY]` is 0.5.
  - `"the projection is the year on a board all in view"`: on `teamBoard(GROUND, false)` (the Incumbent far away, so
    the player is alone), the player launched with a team on `boardTile(9)` and a plan with `hireLimit: 0`:
    `projection.usersWon`, `projection.users`, `projection.costs` and `projection.cash` equal the report's.
  - `"with the ground off, a team changes nothing in the estimate"`: on `TEAMS`, the estimate with teams of both
    companies placed equals the estimate with none, key for key.

  `src/map/ground.fuzz.test.ts` (`fuzzedCareer(seed, config)`, 8 careers):
  - `"with the ground off, the market is the offices' alone, year after year"`: on `fuzzedCareer(seed,
    withMap({ reach: { teamPresence: 0 }, cpu: { teamGround: 0 } }, GROUND_DESIGN))`, which is the config of
    `TEAMS_DESIGN` again, so that comparing its careers with `TEAMS_DESIGN`'s would compare the same code with itself
    and prove nothing: for each year and each company, `groundOf(played.map, id, config).presence` equals
    `presenceOf(played.map, id, config)` under `Object.is`, tile by tile, and no log has a `won` key. That the game
    plays as the last build did is proved by the simulator comparisons of The checks (the race, the career, the new
    features off, the map with teams off), which run against saved text and not against this code.
  - `"with the ground on: users conserved, users equal the tiles' sum, nothing is NaN"`: on `GROUND_DESIGN`, after
    every year: new + churned + carried = won + unserved; `sum(tileUsers[c]) === companies[c].users`;
    `units.won[c] <= ` the users `c` won that year, and is 0 for a company with no team as the year closed; over all
    careers some `won` is above 0.
  - `"careers with the ground on replay from their records"`, and `"resolveYear from a year's opening equals the
    stepped year"` for years 1, 5 and 10.
- [ ] **Step 2: Run them.** `npx vitest run src/map/year.ground.test.ts src/map/project.ground.test.ts
  src/map/ground.fuzz.test.ts`. Expected: FAIL in `year.ground` and `project.ground` (a team wins nothing; no
  `won`); the fuzz's first case passes already (a guard).
- [ ] **Step 3: Implement** as above.
- [ ] **Step 4: Run them, then `npx tsc -b`, `npx eslint . --max-warnings=0` and `npm test`.** Expected: PASS, with
  `year.parity.test.ts`, `year.test.ts`, `year.units.test.ts`, `project.test.ts`, `project.units.test.ts`,
  `market.test.ts` and both older fuzz tests unedited. If `src/state/mapStore.fullCareer.test.ts` fails on its seeds
  only, take "The full-career seeds" (Global Constraints): the shipped game now plays with the ground on.
- [ ] **Step 5: The race and the career, the new features off, the map with teams off, the guard.** Expected: every
  diff empty; the guard prints `src/state/mapStore.fullCareer.test.ts` alone if Step 4 changed it, else nothing.
- [ ] **Step 6: Commit** (with `src/state/mapStore.fullCareer.test.ts` only if Step 4 changed it).

  ```bash
  git add src/map/year.ts src/map/project.ts src/map/types.ts src/map/year.ground.test.ts \
    src/map/project.ground.test.ts src/map/ground.fuzz.test.ts
  git commit -m "map: dev teams take ground: a tile's pool is split by pull and the office's presence plus the team's, in the year and in the projection; the log counts the users teams won"
  ```

### Task 5: The bots value ground

**Files:**
- Create: `src/ai/map/unitLayer.ground.test.ts`, `src/ai/map/takeTurn.ground.test.ts`
- Modify: `src/ai/map/unitLayer.ts`, `src/ai/map/takeTurn.ts` (`botTurn` hands the step its estimate); under "The
  full-career seeds" only, `src/state/mapStore.fullCareer.test.ts`

**Interfaces:**
- Consumes: Tasks 3 and 4 (`teamPresenceOf`, `campaignBoostOf`, `estimateMarket`, `MarketEstimate`); `presenceOf`;
  `yearNewUsers` (`money.ts`); `tilesWithin`, `tileDistance`; `teamWorkAt`, `teamsOn`, `unitsOf`, `unitOf`,
  `walkCosts`; `mapViewFor`; `GROUND`, `GROUND_DESIGN`, `TEAMS`, `TEAMS_DESIGN`, `teamBoard`, `withTeams`.
- Produces: `groundMarket`, `groundGain`; the optional last parameter of `hireChoice` and `walkChoice`; `botTurn`'s
  one estimate a step.

**The step** (ruling 44; Departure 4). A place's worth to a team becomes its work there plus what the ground there
is worth. No draw is added. This is the algorithm; the tests cannot pin every tie.

```text
groundMarket(state, id, config):
  null when cpu.teamGround <= 0 or reach.teamPresence <= 0 or units.cap.max <= 0   // nothing is estimated
  office = presenceOf(map, id, config)
  steady = the state with map.units cut to the company's own teams and the rivals' teams on tiles where office > 0
  estimateMarket(steady, id, config)

groundGain(state, id, tile, market, without, config):
  pull = company.lastPull ?? 0;  0 when pull <= 0                     // before launch a team wins nothing
  fog = map.fog[id]; office = presenceOf(map, id, config); boost = campaignBoostOf(map, id, config)
  others = teamPresenceOf(the map without the company's team numbered `without`, id, config)   // null: every team stays
  gain = 0
  for t of tilesWithin(tile, reach.teamRadius), ascending, where fog[t] > 0:
    here = reach.teamPresence × presenceFalloff, once for each hex from tile to t   // by multiplication
    with = pull × (office[t] + max(others[t], here)) × boost[t]
    bare = pull × (office[t] + others[t]) × boost[t]
    share(w) = w > 0 ? w ÷ (w + market.rivalWeight[t]) : 0
    gain += (market.base[t] + market.rivalChurn[t]) × (share(with) − share(bare))

worth(tile, crowd, without):
  work = teamWorkAt(map, tile, crowd, config)
  work alone when market is null or yearNewUsers(state, config) <= 0
  else work + cpu.teamGround × groundGain(state, id, tile, market, without, config) ÷ yearNewUsers(state, config)
```

- `hireChoice`: the office city with the most `worth(tile, teamsOn(map, tile, viewer) + 1, null)`, where it reads the
  most `teamWorkAt` today; everything else as it is.
- `walkChoice`: staying is `yearsLeft × worth(team.tile, counted(team.tile), unit)`; a city is `(yearsLeft −
  onTheWay) × worth(city.tile, counted(city.tile) + 1, unit) + onTheWay × open`, with `open` as today (no ground is
  counted on the way). The candidates, the ties and the step back along `prev` do not change.
- `ground` given: the estimate to read (null: work alone). Omitted: the choice makes its own with `groundMarket`.
  `botTurn` makes one, `groundMarket(now, companyId, config)`, after the plan's poach and before the first disband,
  and hands it to every `hireChoice` and `walkChoice` of the step: a hire and a walk change neither `base` nor
  `rivalChurn` nor `rivalWeight` as `steady` reads them, and an estimate a choice would cost the simulator about a
  third more time.
- **Why `steady`.** A rival's team that the company sees only through a team of its own comes and goes with that
  team's walk; a place's worth that read it would fall as the team neared and rise as it left, and the team would
  pace (the last build's ruling on `walkChoice`, `unitLayer.ts:101-105`). What the offices show does not move with
  a walk.
- **Stop** if the pacing test below fails with this rule in place: report the walk, year by year. Do not add a rule.

- [ ] **Step 1: Write the tests.** `G = withMap({ cpu: { teamGround: 25 } }, GROUND)`; `seen(state)` sets the
  player's fog to 1 on every tile by hand; `selling(state, id, pull)` is `withMapCompany(state, id, { quality: 60,
  launched: true, lastPull: pull })`.

  ```ts
  // src/ai/map/unitLayer.ground.test.ts
  it("the ground a team would win: nothing before launch, the whole pool where nobody else reaches", () => {
    const board = seen(teamBoard(G));
    const market = groundMarket(board, 0, G) as MarketEstimate;
    expect(groundGain(board, 0, VALLEY, market, null, G)).toBe(0);   // not launched: no pull
    const live = selling(board, 0, 10);
    const pool = [VALLEY, ...neighbourTiles(VALLEY, 36, 25)].reduce((sum, tile) => sum + market.base[tile] + market.rivalChurn[tile], 0);
    expect(pool).toBeGreaterThan(0);
    expect(groundGain(live, 0, VALLEY, groundMarket(live, 0, G) as MarketEstimate, null, G)).toBeCloseTo(pool, 6);
  });
  ```

  And these, in `unitLayer.ground.test.ts`:
  - `"only ground the company has seen counts"`: with one of the seven tiles unexplored, the gain is less by that
    tile's pool.
  - `"beside an office the gain is the extra share"`: both companies selling, the player's team weighed on
    `boardTile(8)`, which its HQ and the Incumbent's branch both reach: the gain is above 0 and under the seven
    tiles' pool. On `teamBoard(G, false)`, with no rival in sight, the gain on the HQ's own tile is 0: the office
    already takes those pools whole.
  - `"a second team where one stands gains nothing there; the team itself, left out, gains"`: a team on `VALLEY`:
    `groundGain(…, VALLEY, market, null, G)` is 0, and with `without: 1` it is the whole pool.
  - `"no estimate with a switch off"`: `groundMarket` is null on `GROUND` (the weight is 0), on
    `withMap({ reach: { teamPresence: 0 } }, G)` and on `withMap({ units: { cap: { ...G.map.units.cap, max: 0 } } },
    G)` (no team can stand: the map with teams off, which the checks run, then estimates nothing).
  - `"a rival's team seen only through the company's own team is not in the estimate"`: the Incumbent's team on a
    tile in the sight of the player's team and out of its offices' reach: `groundMarket(…)` equals the one without
    that team; on a tile the player's HQ reaches, `rivalWeight` there is higher with it.
  - `"a hire weighs the ground beside the work"`: the player selling, with its HQ and a branch in the tech valley:
    on `GROUND` (the weight 0) `hireChoice` gives the tech valley, as the last build's does; on a config of the
    test's own with `cpu.teamGround` so high that the ground decides, it gives the city whose `groundGain` is larger.
    The test works out both gains and says which city that is.
  - `"a walk weighs the ground at a city against the work there"`: a team on the HQ's tile, the tech valley seen:
    on `GROUND` `walkChoice` sets off for the tech valley; with the weight so high that the ground decides, and the
    HQ's pool the larger, it stays (null).
  - `"with the weight at 0 the choices are the last build's"`: for a dozen boards of the tests above,
    `disbandChoice`, `hireChoice` and `walkChoice` on `GROUND` equal those on `TEAMS`.
  - `"handed an estimate, a choice is the one it makes alone"`: `hireChoice(state, 0, policy, G, groundMarket(state,
    0, G))` equals `hireChoice(state, 0, policy, G)`, and the same for `walkChoice`.
  - **(Review Focus 2)** `"what the company cannot see changes nothing"`: a rival's team placed on a tile out of the
    player's view, and the type of a city it has not seen changed: `groundMarket`, `hireChoice` and `walkChoice`
    give the same.

  `src/ai/map/takeTurn.ground.test.ts` (careers of 10 years on `GROUND_DESIGN`, seeds 1 to 20, as
  `takeTurn.units.test.ts`'s sweeps):
  - **(Review Focus 2 and 4)** `"a team does not pace: the sight of a rival's team where no office reaches turns it
    neither there nor back"`: on `seen(teamBoard(G))`, the player selling, its team on its HQ's tile, the Incumbent's
    team standing on `VALLEY`: in 1990 `walkChoice` gives a step toward `VALLEY`; the step is taken, every turn
    ended, the year closed and 1991 opened; in 1991, with the rival's team now in its sight, `walkChoice` gives a
    step that ends nearer `VALLEY` again (`tileDistance` falls both years).
  - `"in twenty careers no team walks back and forth four years running"`: over the sweep, no team's tile at four
    year-ends running alternates between two tiles.
  - `"every walk ends on ground its company had seen, never on water"`; `"no hire leaves a bot under its policy's
    runway"` (as the last build's sweep, on this config).
  - `"a turn is the same twice"` (`takeRivalTurn` twice `toEqual`); `"careers with the ground on replay from their
    records"`.
  - `"with the weight at 0 a bot chooses as it does with no ground in the game"`: for every mover's state of a
    sweep played on `withMap({ cpu: { teamGround: 0 } }, GROUND_DESIGN)`, its `hireChoice` and each team's
    `walkChoice` equal those on `TEAMS_DESIGN` for the same state.
- [ ] **Step 2: Run them.** `npx vitest run src/ai/map/unitLayer.ground.test.ts src/ai/map/takeTurn.ground.test.ts`.
  Expected: FAIL (no `groundMarket`).
- [ ] **Step 3: Implement** as above; `unitLayer.ts`'s file comment gains the ground and why `steady`.
- [ ] **Step 4: Run the two new files, `npx tsc -b`, `npx eslint . --max-warnings=0`, then `npm test`.** Expected:
  PASS; `unitLayer.test.ts`, `takeTurn.units.test.ts`, `takeTurn.test.ts` and `mapLayer.test.ts` pass unedited (they
  play with the weight at 0). If `src/state/mapStore.fullCareer.test.ts` fails on its seeds only, take "The
  full-career seeds".
- [ ] **Step 5: Speed.** `npm run -s sim:map -- games=100 pilots=0`, with nothing else running. Report the batch's
  seconds beside the baseline file's 46.4 s. **Stop** over 60 s: that is 10 minutes a thousand.
- [ ] **Step 6: The race and the career, the new features off, the map with teams off, the guard.** Expected: every
  diff empty.
- [ ] **Step 7: Commit** (with `src/state/mapStore.fullCareer.test.ts` only if Step 4 changed it).

  ```bash
  git add src/ai/map/unitLayer.ts src/ai/map/takeTurn.ts src/ai/map/unitLayer.ground.test.ts \
    src/ai/map/takeTurn.ground.test.ts
  git commit -m "ai: the bots weigh the ground a dev team would win beside its work, from one market estimate a move; rivals' teams count only where their offices reach"
  ```

### Task 6: The simulator reads the ground, and plays one pilot alone

**Files:**
- Create: `src/sim/runMap.ground.test.ts`, `src/sim/mapReport.ground.test.ts`, `src/sim/args.pilot.test.ts`
- Modify: `src/sim/runMap.ts`, `src/sim/mapReport.ts`, `src/sim/args.ts`, `scripts/sim.ts`,
  `docs/map-career-rules.md` ("How the simulator measures the targets": two sentences), `README.md` (one example
  line under the `sim:map` examples)

**Interfaces:**
- Consumes: Task 4's `MapLog.units.won`; `playMapCareer`, `runMapCareer`, `runMapBatch`; `formatMapReport`'s
  `styleRows`; `GROUND_DESIGN`, `TEAMS_DESIGN`, `MAP_CAREER_DESIGN`.
- Produces: `SimMapCareer.map.teamUsers`; the report's table of the users teams won; `pilot=<name>`.

**What changes.**
- `runMapCareer` records, at each checkpoint year, `teamUsers[year] = after.companies.map((company) =>
  log.map.units?.won?.[company.id] ?? 0)`. The key is optional in the type (`src/sim/mapReport.units.test.ts:166`
  builds the facts by hand, and must compile unedited) and present in every career `runMapCareer` plays.
- `demandReached`, the report's "demand reached", stays the offices' alone.
- `formatMapReport`: right after the "Dev teams as the year closes" block, and only when some career holds a
  `teamUsers` entry above 0: the title `Users the dev teams won in the year (medians of companies in the game)`,
  the heads `wide("", "median", "won any", "teams held")`, and `styleRows("teamUsers", "teams", (teams) =>
  teams.toFixed(1))`. `CheckpointFact` gains `"teamUsers"`, and `styleRows` reads a fact a career does not hold as
  0. With the ground off no team wins a user, so the saved baseline's text does not change.
- The rules doc, under the baseline bot's batch: "and, in a run where a team won users, the users each style's teams
  won that year".
- **`pilot=<name>`,** for `mode=map` only: the baseline bot's batch and that one pilot's, for the trials of a
  target or a row that one pilot decides. The names are the keys of `MAP_PILOT_NAMES` (`neverExpands`,
  `alwaysExpands`, `campaigner`, `poacher`, `neverHires`, `alwaysHires`; Task 12 adds `buyer`), which `args.ts`
  imports from `mapPilots.ts` (`MapPilotKey` is `keyof typeof MAP_PILOT_NAMES`), so a pilot added there is a name
  `pilot=` knows. `parseSimArgs`
  refuses a name it does not know with `` `pilot=${value} is not a pilot: use one of ${the keys, comma separated}` ``,
  refuses `pilot=` with another mode as it refuses `pilots=` ("pilot= is for mode=map"), and refuses it beside
  `pilots=` ("pilot= names the one pilot to play: leave pilots= out"). `USAGE` gains `[pilot=name]` after
  `[pilots=0]`. In `scripts/sim.ts` the one batch stands where it stands in a full run: `neverExpands` gives the
  sixth target, `neverHires` the seventh, any other a one-row loophole table; what was not played reads as it does
  with `pilots=0`. `MapPilotRuns.neverExpands` becomes optional for that, and so that `src/sim/mapReport.test.ts`
  (line 39 hands `checkMapTargets` its `pilots.neverExpands`, typed `MapPilotRuns`, and may not be edited) still
  compiles, `checkMapTargets`'s second parameter becomes `readonly SimMapCareer[] | null | undefined`: `tsc -b` fails
  on that line otherwise. A pilot about dev teams is refused, with a message, when the run's rules allow no team. The
  rules doc's section says what `pilot=` plays.

- [ ] **Step 1: Write the tests.**
  - `runMap.ground.test.ts`: `"it records the users the teams won at each checkpoint"` (seed 1 on `GROUND_DESIGN`:
    for each checkpoint year reached, `career.map.teamUsers?.[year]` equals the seats' `log.map.units?.won?.[seat] ??
    0` from `playMapCareer`'s log of that year); `"with the ground off, every entry is 0"` (`TEAMS_DESIGN`).
  - `args.pilot.test.ts`: `"pilot= names one pilot, for the map only"` (`pilot=neverHires` with `mode=map` parses
    to `{ …, mode: "map", pilot: "neverHires" }`; with no mode, with `pilots=0` beside it, and with a name that is no
    pilot, each throws its message); `"the usage names it"`. And in `mapReport.ground.test.ts`: `"a report of one
    pilot: the seventh line with no sixth"` (`formatMapReport` given `{ neverHires, loopholes: [] }` prints the
    seventh line and "Never-expands pilot: not measured in this run").
  - `mapReport.ground.test.ts`: `"the table stands after the teams' block and before the wins, only when a team won
    users"` (a batch on `GROUND_DESIGN` in which some entry is above 0: the title is there, after "Dev teams as the
    year closes" and before "Wins by the type of the home city"; on `TEAMS_DESIGN` and on `MAP_CAREER_DESIGN` it
    is not); `"careers that hold no such fact print as before"` (the `GROUND_DESIGN` batch with `teamUsers` taken
    off each career's facts prints the report of the same batch with every entry 0).
- [ ] **Step 2: Run them.** `npx vitest run src/sim/runMap.ground.test.ts src/sim/mapReport.ground.test.ts
  src/sim/args.pilot.test.ts`. Expected: FAIL.
- [ ] **Step 3: Implement** as above, and the rules doc's sentence.
- [ ] **Step 4: Run them, then the checks, the race and the career, the new features off, the map with teams off,
  the guard, and one run with everything on:** `npm run -s sim:map -- games=20`. Expected: PASS; empty diffs;
  `src/sim/mapReport.test.ts`, `mapReport.units.test.ts` and `runMap.units.test.ts` unedited (the first compiles
  only with the widened parameter above); the run prints the new table.
- [ ] **Step 5: The gate before Part B** (the design's second risk). Nothing else running:
  `npm run -s sim:map -- games=1000 seed=1 pilot=neverHires`, then the same with `set=map.reach.teamPresence=1`,
  a team as strong as a branch (about a quarter of an hour each). Report both seventh lines and both Targets
  blocks. **Stop** if, at presence 1, the never-hires pilot still wins as often as the baseline bot or more (its
  share is the bot's or above): the controller takes that to the owner before Part B is built.
- [ ] **Step 6: Commit.**

  ```bash
  git add src/sim/runMap.ts src/sim/mapReport.ts src/sim/args.ts scripts/sim.ts docs/map-career-rules.md README.md \
    src/sim/runMap.ground.test.ts src/sim/mapReport.ground.test.ts src/sim/args.pilot.test.ts
  git commit -m "sim: the users dev teams win, by style at each checkpoint; pilot=<name> plays the baseline bot's batch and one pilot's"
  ```

### Task 7: The ground in the panels' words

**Files:**
- Create: `src/ui/map/mapHelp.ground.test.ts`, `mapTour.ground.test.ts`, `mapOrders.ground.test.ts`,
  `mapCity.ground.test.ts`, `mapYear.ground.test.ts`, `mapProbe.ground.test.ts` (all in `src/ui/map/`)
- Modify: `src/ui/map/mapHelp.ts`, `mapTour.ts`, `mapOrders.ts`, `mapCity.ts`, `mapYear.ts`, `mapProbe.ts`,
  `CityPanel.tsx`, `MapYearLines.tsx`; `src/ui/map/mapTour.units.test.ts` (`SENTENCE` only)

**Interfaces:**
- Consumes: Tasks 3 and 4 (`teamPresenceOf` from `src/map`'s index; `MapLog.units.won`); Task 2's `moneyExact`
  where the hire's detail already uses it; `count` (`../format`); `GROUND`, `TEAMS`, `withMap`, `teamBoard`,
  `teamMap`, `boardTile`, `withTeams`, `playYear`; `createMapProbe`.
- Produces: `TileTeams.ground`, `YearTeams.ground`; the probe's `groundTiles()` and `teamsWon()`; the words below.

**The words.** `on` means dev teams are in the game (`units.cap.max > 0`) and `reach.teamPresence > 0`. With `on`
false every text and every view is what it is today, key for key: the last build's tests pin them on `TEAMS`.
- **How to play, "The map"** (Departure 2), for every config: "…and a company wins them only on the tiles it
  reaches." where it reads "…only on the tiles its offices reach." "Offices and reach" does not change.
- **How to play, "Dev teams".** Two additions; the section's other sentences stay word for word.
  - Always, before "Where a team stands multiplies its work": `` `Alone on a × 1 tile a team adds
    ${devTeam.work * devTeam.crowding[0]} Product work a year. ` `` (the last build's deferred minor: the section
    gave each place's multiplier and never what is multiplied).
  - With `on`, before "A team keeps the ground within": `` `A team also wins you users: it gives you presence where
    it stands, ${reach.teamPresence} on its own tile where an office gives 1${teamRadius > 0 ? `, and less on the
    tiles within ${hexes(teamRadius)} of it` : ""}. It needs no office of yours for that, and where you have one the
    two add up. The users it wins stay yours when it walks on. ` ``
  - Neither says "crowd" or "same tile" (`mapHelp.units.test.ts` forbids both where teams do not crowd).
- **The tour.** The "Your city" step, for every config: "…and you win users only on tiles you reach. Tiles in your
  colour…" where it reads "…only on tiles an office of yours reaches." The "Orders" step's last sentence, with `on`:
  " A dev team, hired with an order where you have an office, walks the map, builds your product faster and wins
  you users where it stands." With teams in the game and no presence: the sentence as it is today.
  `mapTour.units.test.ts`'s `SENTENCE` becomes the new sentence (it plays the shipped config, where the ground is
  on): the one older test line this task changes.
- **Orders, the hire's detail,** with `on`: today's detail, then " It also wins you users round where it stands."
- **The City panel.** `TileTeams.ground` is "Your dev team gives you presence here." on a tile where the player's
  `teamPresenceOf` is above 0, with `on`; the key is absent otherwise. Nothing is said of a rival's presence, in
  view or out of it. `CityPanel` draws it under the rate's line.
- **The year's report.** `YearTeams.ground` is `` `Dev teams won you ${count(won)} ${won === 1 ? "user" : "users"}.` ``
  when `log.map.units?.won?.[0]` is above 0; absent otherwise. `MapYearLines` draws it under the work's line.
- **The probe.** `groundTiles()`: the tiles where the player's `teamPresenceOf` is above 0, ascending; `[]` with no
  game. `teamsWon()`: `lastLog?.map.units?.won?.[0] ?? null`. Task 8 drives them.
- 3D: nothing new. A tile already takes the colour of the company with the most users on it, so won ground shows
  after a year, and `map-check` stays at 19 draw calls.

- [ ] **Step 1: Write the tests.**

  ```ts
  // src/ui/map/mapCity.ground.test.ts
  it("your team gives you presence on its tile and the six round it, and the panel says so", () => {
    const state = withTeams(teamBoard(GROUND), [{ companyId: 0, number: 1, tile: boardTile(7, 11) }], GROUND);
    const WORDS = "Your dev team gives you presence here.";
    expect(tileView(state, boardTile(7, 11), GROUND).teams.ground).toBe(WORDS);
    for (const tile of neighbourTiles(boardTile(7, 11), 36, 25)) expect(tileView(state, tile, GROUND).teams.ground).toBe(WORDS);
    expect("ground" in tileView(state, boardTile(6), GROUND).teams).toBe(tileDistance(boardTile(6), boardTile(7, 11), 36) <= 1);
    expect("ground" in tileView(state, boardTile(3), GROUND).teams).toBe(false);
    // With the ground off the view is the last build's, key for key.
    expect(tileView(withTeams(teamBoard(), [{ companyId: 0, number: 1, tile: boardTile(7, 11) }]), boardTile(7, 11), TEAMS).teams)
      .toEqual({ yours: [1], rivals: [], rate: "A dev team here works at × 0.5 (open ground)." });
  });
  ```

  And these:
  - `mapCity.ground.test.ts`: **(Review Focus 2)** `"a tile out of view says nothing of a rival's team's presence"`
    (the Incumbent's team one hex from a tile the player has only seen, and one hex from a tile it has in view:
    neither tile's `teams` has a `ground` key, and no text of either view names presence); `"no word on water or
    unexplored ground"` (a team beside both: unexplored ground is `NO_TEAMS`'s shape; water has the key only if the
    player's presence is above 0 there, as the rules count it).
  - `mapYear.ground.test.ts`: `"the report says how many users the teams won"` (Task 4's first year, played on
    `GROUND`: `teams.ground` is `Dev teams won you ${count(n)} users.` with `n` the log's `units.won[0]`);
    `"one user is a user"` (a log with `won: [1, 0, 0, 0]` by hand: "Dev teams won you 1 user."); `"no word with
    none won, and none with the ground off"` (the key is absent for a `won` of 0 and for a log with no `won`, and
    the last build's `toEqual` shapes hold on `TEAMS`).
  - `mapOrders.ground.test.ts`: `"the hire's detail says a team wins users, with the ground on"` (on `GROUND`: the
    detail ends " It also wins you users round where it stands."; on `TEAMS`: it is the last build's, to the
    character); `"its question is as it was"`.
  - `mapHelp.ground.test.ts`, on numbers the test sets itself (`withMap({ units: …, reach: { teamPresence: 0.4,
    teamRadius: 2 } }, MAP_CAREER)`): `"Dev teams says what a team's presence is, from the config"` ("0.4 on its own
    tile where an office gives 1", "within 2 hexes of it", "the two add up", "stay yours when it walks on");
    `"with a radius of 0 it names no tiles round it"`; `"no such sentence with the presence at 0, and none with
    teams off"`; `"what a × 1 tile is worth is said, from the config"` (`work: 0.4` gives "adds 0.4 Product work a
    year"); `"The map is true with and without teams"` ("only on the tiles it reaches" for teams on and off, and no
    section but Orders differs between the two); `"no turn, quarter or sound"`.
  - `mapTour.ground.test.ts`: `"the orders step says a team wins users, with the ground on"` (`on` text equals the
    off text plus the new sentence; with the presence at 0 and teams on, plus the old one); `"Your city says the
    tiles you reach, for every config"`; `"still no turn or quarter"`.
  - `mapProbe.ground.test.ts` (a probe from a hand-made link, as `mapProbe.units.test.ts` makes one):
    `"the probe's ground"`: `groundTiles()` is the seven tiles of the player's team, ascending, and `[]` with the
    ground off; `teamsWon()` is null with no report, and the log's count with one.
- [ ] **Step 2: Change `SENTENCE` in `src/ui/map/mapTour.units.test.ts`** to the new sentence, and nothing else.
- [ ] **Step 3: Run them.** `npx vitest run src/ui/map`. Expected: FAIL in the six new files and in
  `mapTour.units.test.ts`.
- [ ] **Step 4: Implement** as above. `mapHelp.ts` and `mapTour.ts` still take nothing from `src/map` but types.
- [ ] **Step 5: Run them, then the checks and the guard.** Expected: PASS, with `mapHelp.units.test.ts`,
  `mapHelp.test.ts`, `mapCity.units.test.ts`, `mapOrders.units.test.ts`, `mapOrders.money.test.ts` and
  `mapYear.units.test.ts` unedited; the guard lists `src/ui/map/mapTour.units.test.ts`, one line, beside what it
  listed before.
- [ ] **Step 6: Commit.**

  ```bash
  git add src/ui/map/mapHelp.ts src/ui/map/mapTour.ts src/ui/map/mapOrders.ts src/ui/map/mapCity.ts \
    src/ui/map/mapYear.ts src/ui/map/mapProbe.ts src/ui/map/CityPanel.tsx src/ui/map/MapYearLines.tsx \
    src/ui/map/mapTour.units.test.ts src/ui/map/mapHelp.ground.test.ts src/ui/map/mapTour.ground.test.ts \
    src/ui/map/mapOrders.ground.test.ts src/ui/map/mapCity.ground.test.ts src/ui/map/mapYear.ground.test.ts \
    src/ui/map/mapProbe.ground.test.ts
  git commit -m "ui: a dev team's ground in words: How to play, the tour, the hire, the City panel and the year's report"
  ```

### Task 8: The browser check's run 9

**Files:**
- Modify: `scripts/map-career-check.mjs` (run 9, the header), `README.md` (the check's row)

**Interfaces:**
- Consumes: the probe's `groundTiles`, `teamsWon`, `units`, `farthest`, `hireable`, `year`, `phase`, `cityTile`,
  `hq`, `inView`; the check's own `freshPage`, `beginChoice`, `chooseFromList`, `clickTile`, `giveOrder`,
  `endYear`, `skipButton`, `saved`, `shot`, `consoleClean`, and run 8's steps for a hire and a walk.
- Produces: `node scripts/map-career-check.mjs` with run 9, "Dev teams take ground".

**What changes.** Run 9, on its own fresh page, so `--only 9` works:
1. A career, the first candidate, on the first of seeds 1 to 20 that carries the run through (the run prints it).
   In 1990: a hire at the HQ, then a walk to `farthest(1)`, as run 8 takes them.
2. With the team's tile selected, the City panel (`section[aria-label="Selected tile"]`) says "Your dev team gives
   you presence here."; `groundTiles()` holds the team's tile; every tile of it is `inView`.
3. A company wins users only once its product has launched, which is not in 1990. So the run ends years, skipping
   the rivals' strip and closing each report, until `teamsWon()` is above 0: eight years at most. A seed whose
   player goes out first, or that never gets there, gives way to the next. In that year's report, before it is
   closed, the text `Dev teams won you ` is on the page.
4. One screenshot of that report and one of the map with the team's tile selected, at 1280 × 800.
5. The console stays clean.

The header comment lists run 9. `README.md`'s row ends "…, a save from before teams, and the ground a team takes."

- [ ] **Step 1: Write run 9,** the header and the README's row, as above.
- [ ] **Step 2: Run it,** under the lock: `npx vite build`, then `node scripts/map-career-check.mjs --no-build --only 9
  --shots <a folder outside the repository>`. Expected: exit 0. A failure is fixed in the module that causes it,
  with a node test where one can show it, staged by path in this task's commit and named in the report.
- [ ] **Step 3: The whole browser run** (The checks), then the checks and the guard. Part A's rules changed how
  seed 1 plays, and runs 2 and 8 choose their seeds by trying them in order: say in the report which seed each
  used. Expected: every check exits 0; `map-check` reads 19 on both revealed maps; every rival's move under 200 ms
  in run 2 (**stop** if not, and report the times).
- [ ] **Step 4: Commit.**

  ```bash
  git add scripts/map-career-check.mjs README.md
  git commit -m "scripts: map-career-check run 9: the ground a dev team takes, in the City panel and in the year's report"
  ```

### Task 9: Buyouts: the numbers, the types and the pure module

**Files:**
- Create: `src/map/buyout.ts`, `src/map/buyout.test.ts`, `src/map/config.buyout.test.ts`,
  `src/ai/map/mapLayer.runway.test.ts`, `src/state/careerRecord.buyout.test.ts`, `src/ui/careerEnd.buyout.test.ts`
- Modify: `src/config.ts`, `src/config.design.ts`, `src/engine/types.ts` (line 20: one word), `src/state/shape.ts`
  (line 81), `src/state/careerRecord.ts`, `src/ui/careerEnd.ts` and `src/ui/viewModel.ts` (one guard each, below),
  `src/map/types.ts`, `src/map/money.ts` (`runwayAfter`), `src/ai/map/mapLayer.ts` (`orderRunway` calls it),
  `src/map/setup.ts`, `src/map/year.ts` (`lastValuation` written each year), `src/map/index.ts`,
  `src/map/testKit.ts`

**Interfaces:**
- Consumes: `rulesForTurn`, `isCpuKind` (`src/engine/career`); `round6`, `clamp` (`src/engine/formulas`);
  `unitsOf`, `unitUpkeep`, `branchRent`, `branchesOf`; `handMap`, `opened`, `playYear`, `withMap`, `withMapCompany`,
  `TEAMS`, `TEAMS_DESIGN`, `boardTile`; `isCareerRecord`, `milestonesOf`; `isGame`, `isTurnLog` (`shape.ts`).
- Produces: `BuyoutRules` and `map.buyout`; `OutReason`'s `"acquired"`; `BuyoutReason`, `BuyoutDeal`,
  `BuyoutClosed`, `MapLog.buyouts`, `MapState.lastValuation`; `runwayAfter`; every `buyout.ts` name of the Shared
  contract; `BUYOUTS`, `BUYOUTS_DESIGN`, `buyoutBoard`, `withValuations`. No bid can be made yet: the action is
  Task 10's.

**The rules** (rulings 45 and 51; Departure 1).
- **The config.** `map.buyout` as the Shared contract gives it, the same in `MAP_CAREER.map` and `MAP_DESIGN` but
  `perYear` (1 and 0). `BuyoutRules`' doc comments as written there.
- **The engine's one word.** `OutReason = "bankrupt" | "fired" | "acquired"`. No engine function produces it. What
  then stops compiling is fixed here and nowhere else: `shape.ts`'s `outReason` names all three; in
  `src/ui/careerEnd.ts` and `src/ui/viewModel.ts`, where the end view's `kind` takes the player's own out reason,
  an `"acquired"` reads as `"stake-loss"` (the player's company is never bought: Task 10's rules refuse the bid and
  Task 11's save refuses the record, so this line is never reached in a game; it writes no words of its own). The
  five places that word a rival's exit are Task 13's.
- **The record.** A `rivalOut` milestone's reason may be `"acquired"`, and it may carry `buyer`, a text. The
  player's own milestones, `rescued` and `out`, accept `"bankrupt"` and `"fired"` only: `careerRecord.ts`'s one
  `reason` check becomes two.
- **`MapState.lastValuation`,** by company id. `buildMapState` starts it at 0 for every company. `endYear` writes
  it as it closes the map: `desk.valuation` (after the exit step, so a rescue's new valuation counts) for a company
  that had a desk and is not out as the year closes; 0 for every other seat, so 0 for a company that went out and
  for a newcomer. A year resolved after the game's end leaves it as it is. Nothing reads it yet.
- **`runwayAfter`** (`money.ts`) is the body of today's `orderRunway`; `orderRunway` stays exported from
  `mapLayer.ts` and returns `runwayAfter(…)`, so every caller is as it was. `src/map` reads the runway without
  importing `src/ai`.
- **`weakenedBy`,** in this order, each only when it holds:
  - `"valuation"`: `lastValuation[buyer] > 0` and `lastValuation[target] <= weakRatio × lastValuation[buyer]`;
  - `"runway"`: `runwayAfter(state, targetId, 0, 0, config)` is a number under `weakRunway`;
  - `"rescued"`: the target's `career.rescue` is not null.
- **`buyoutPrice`:** `Math.max(Math.round(lastValuation[target] × premium), Math.round(floorSalaryYears ×
  target.headcount × rulesForTurn(config, state.turn).salary))`.
- **`buyoutOdds`:** the reasons that apply, in this order, each with `buyout.reasons`' change: `runway` (the
  target's runway under `weakRunway`, as above); `rescued`; `hype` (the buyer's hype strictly above the target's);
  `bootstrapper` (the target's controller is `"bootstrapper"`, unless the `runway` reason applies); `public` (the
  target's `career.listed` is not null). `chance = round6(clamp(base + the changes, min, max))`.
- **The year's deals are read from the books,** as `hiresPaid` reads the hires: `pendingBuyouts(map)` walks
  `map.turnOrder` and, for each mover's book, its events of kind `buyoutWon` in order, giving `{ buyerId, targetId,
  price }`. `buyerOf` is the buyer of the first deal that names the target, else null. `bidsMade` counts a book's
  `buyoutWon` and `buyoutLost` events. No key is added to `YearBook`, whose shape older tests pin.
- **The fixtures.** `BUYOUTS` and `BUYOUTS_DESIGN` as the Shared contract gives them. `buyoutBoard(config =
  BUYOUTS)`: the hand map of `teamMap` with one more office, seat 1's HQ in city 1 (the tech valley on column 13);
  one year played with no order (`playYear(…, {}, 1, config)`), then opened: 1991, the player to move, every
  company's `lastQuarter` set. Seats, as `FOUR_SEATS` has them: 0 the player, 1 a Blitzscaler ("Zipp"), 2 a
  Bootstrapper ("Oakline", with no office and no user), 3 the Incumbent ("Nimbus"). `withValuations` replaces
  `map.lastValuation`. `buyoutBoard` cannot call `teamMap`, whose spec lists no office for seat 1: it builds its own
  `handMap` in `testKit.ts` from the same cities, water and hills (the file's `BOARD_WIDTH` and `BOARD_ROW` are
  private to it), with seat 1's office added. As such a board plays (checked on `teamMap` with no order), the
  1991 runways are 3 years or more for every company, so none is short of cash, and the valuations are the player's
  just over $1M, the Incumbent's about four times that and $0 for seats 1 and 2 (no users): seats 1 and 2 are
  weakened by valuation, the Incumbent is not. A test that needs another state sets it (`withValuations`, `cashFor`).

- [ ] **Step 1: Write `src/map/buyout.test.ts`,** on `buyoutBoard()`; `rescued(state, id)` and `listed(state, id)`
  are the test file's own patches of a company's `career`; `cashFor(state, id, years)` sets the cash that gives
  `runwayAfter(state, id, 0, 0, BUYOUTS)` that many years.

  ```ts
  it("the chance and its reasons, one by one, as B11 has them", () => {
    const even = withMapCompany(withMapCompany(buyoutBoard(), 0, { hype: 10 }), 1, { hype: 10 });
    const odds = (state: MapCareerState, target = 1) => buyoutOdds(state, 0, target, BUYOUTS);
    expect(odds(even)).toEqual({ chance: 0.5, reasons: [] });
    expect(odds(cashFor(even, 1, 0.5))).toEqual({ chance: 0.8, reasons: [{ reason: "runway", change: 0.3 }] });
    expect(odds(rescued(even, 1))).toEqual({ chance: 0.7, reasons: [{ reason: "rescued", change: 0.2 }] });
    expect(odds(withMapCompany(even, 0, { hype: 11 }))).toEqual({ chance: 0.6, reasons: [{ reason: "hype", change: 0.1 }] });
    expect(odds(listed(even, 1))).toEqual({ chance: 0.3, reasons: [{ reason: "public", change: -0.2 }] });
    // Seat 2 is the Bootstrapper: it holds out, unless it is short of cash.
    const same = withMapCompany(even, 2, { hype: 10 });
    expect(odds(same, 2)).toEqual({ chance: 0.2, reasons: [{ reason: "bootstrapper", change: -0.3 }] });
    expect(odds(cashFor(same, 2, 0.5), 2)).toEqual({ chance: 0.8, reasons: [{ reason: "runway", change: 0.3 }] });
    // Both ends are held: 1.1 reads 0.9, and 0 reads 0.1.
    expect(odds(rescued(cashFor(withMapCompany(even, 0, { hype: 11 }), 1, 0.5), 1)).chance).toBe(0.9);
    expect(odds(listed(same, 2), 2).chance).toBe(0.1);
    // The reasons come in one order, and the sum is clean: 0.5 + 0.2 + 0.1 is 0.8, not 0.8000000000000002.
    const two = odds(rescued(withMapCompany(even, 0, { hype: 11 }), 1));
    expect(two.reasons.map((each) => each.reason)).toEqual(["rescued", "hype"]);
    expect(two.chance).toBe(0.8);
  });
  ```

  And these:
  - `"weakened by its valuation: worth half the buyer or less; a buyer worth nothing weakens nobody"`: with
    `withValuations(state, [1000, 500, 501, 0])`, `weakenedBy(state, 0, 1)` holds `"valuation"` and
    `weakenedBy(state, 0, 2)` does not; with every valuation 0 nobody is weakened by it.
  - `"weakened by its runway: under a year, not at a year, never when it burns nothing"`: `cashFor(…, 0.99)`,
    `cashFor(…, 1)`, and a target whose `lastRevenue` covers its `lastCosts`.
  - `"weakened once rescued"`; `"the three in one order"` (all three: `["valuation", "runway", "rescued"]`).
  - `"the price: last year's closing valuation × 1.3, never under a year of its payroll"`: a valuation of 1,000,000
    gives 1,300,000; a valuation of 0 with three people gives `Math.round(3 × salary)` for
    `rulesForTurn(BUYOUTS, state.turn).salary`; on `withMap({ buyout: { ...BUYOUTS.map.buyout, floorSalaryYears: 0 } },
    BUYOUTS)` it gives 0.
  - `"the year's deals are read from the books, in the order accepted"`: `buyoutWon` events written by hand into
    seat 3's book and then seat 0's give the player's deal first (it moves first); a `buyoutLost` is no deal;
    `buyerOf` gives each target's buyer and null for a company nobody bought; `bidsMade` counts both kinds; a board
    with no event gives `[]`, null and 0.
  - `"last year's valuations: each company's close, 0 before a first year and for a seat left empty"`:
    `teamMap(BUYOUTS).map.lastValuation` is `[0, 0, 0, 0]`; after a played year the Incumbent's is its report's
    `valuation`; after a year in which seat 1 goes out (rescue spent, cash far below $0), seat 1's is 0.
- [ ] **Step 2: Write the other tests.**
  - `src/map/config.buyout.test.ts`: `"the design's buyout numbers, with the switch off; the game's switch on"`
    (`MAP_DESIGN.buyout` `toEqual` the Shared contract's literal with `perYear: 0`;
    `MAP_CAREER.map.buyout.perYear` above 0); `"numbers a bid can be worked out with, in the design and in the
    game"` (`perYear` whole and 0 or more; `0 < weakRatio <= 1`; `weakRunway`, `floorSalaryYears` 0 or more;
    `premium` and `botYears` above 0; `0 <= min <= base <= max <= 1`; `0 <= botBidAt <= 1`; `reasons` has exactly
    the five keys of `BuyoutReason`, each finite); `"BUYOUTS and BUYOUTS_DESIGN switch buyouts on and change nothing
    else"`.
  - `src/ai/map/mapLayer.runway.test.ts`: `"the bots' runway is the rules' own"` (`orderRunway` equals
    `runwayAfter` for a dozen states, costs and rents, null where the burn is 0 or less).
  - `src/state/careerRecord.buyout.test.ts`: **(Review Focus 5)** `"a rival's exit as bought is a milestone the
    record accepts; the player's is refused"` (`isCareerRecord` is true for a `rivalOut` with reason `"acquired"`,
    with and without a `buyer` text, and false with a `buyer` that is a number; false for an `out` and for a
    `rescued` with reason `"acquired"`; true, as before, for every record of bankrupt and fired); `"a year's log
    with a bought rival gives its milestone that reason"` (`milestonesOf` on a log whose seat-1 report has `out:
    "acquired"`); `"the save's shape knows the reason"` (`isGame` accepts a state whose seat 1 is out as
    `"acquired"`, and `isTurnLog` a log whose seat-1 report is).
  - `src/ui/careerEnd.buyout.test.ts`: `"a player's company marked as bought, which the game never does, ends as a
    loss on stake and throws nothing"` (`careerEndView` and `endView` on a state patched by hand).
- [ ] **Step 3: Run them.** `npx vitest run src/map/buyout.test.ts src/map/config.buyout.test.ts
  src/ai/map/mapLayer.runway.test.ts src/state/careerRecord.buyout.test.ts src/ui/careerEnd.buyout.test.ts`.
  Expected: FAIL (no module `./buyout`; no `buyout` in the config).
- [ ] **Step 4: Implement** as above; `index.ts` exports `buyout.ts`'s names, `runwayAfter` and the new types.
- [ ] **Step 5: Run them, then the checks, the race and the career, the new features off and the map with teams off
  (both now with `set=map.buyout.perYear=0`), and the guard.** Expected: PASS, both golden tests included; every
  diff empty; the guard prints what it printed before this task.
- [ ] **Step 6: Commit.**

  ```bash
  git add src/config.ts src/config.design.ts src/engine/types.ts src/state/shape.ts src/state/careerRecord.ts \
    src/ui/careerEnd.ts src/ui/viewModel.ts src/map/types.ts src/map/money.ts src/ai/map/mapLayer.ts \
    src/map/setup.ts src/map/year.ts src/map/index.ts src/map/testKit.ts src/map/buyout.ts src/map/buyout.test.ts \
    src/map/config.buyout.test.ts src/ai/map/mapLayer.runway.test.ts src/state/careerRecord.buyout.test.ts \
    src/ui/careerEnd.buyout.test.ts
  git commit -m "map: buyouts' numbers and arithmetic: who is weakened, the price and its floor, the board's chance and its reasons, last year's valuations in the state; switched off in the design"
  ```

### Task 10: The buyout order

**Files:**
- Create: `src/map/actions.buyout.test.ts`, `src/ai/map/takeTurn.buyout.test.ts`
- Modify: `src/map/types.ts` (the action; the events' comment), `src/map/actions.ts`, `src/ai/map/takeTurn.ts`
  (`botTurn`: a company that has agreed ends its turn)

**Interfaces:**
- Consumes: Task 9's `weakenedBy`, `buyoutPrice`, `buyoutOdds`, `bidsMade`, `buyerOf`, `buyoutBoard`,
  `withValuations`, `BUYOUTS`; `actionSeed`, `nextFloat01`, `streamSeed`, `STREAM`; `isCpuKind`, `rulesForTurn`;
  `act`, `endTurns`, `withMapCompany`; `takeRivalTurn`.
- Produces: the `"buyout"` action: its reasons, its roll, its effect and its events.

**The rules** (rulings 46 and 47).
- `MapAction` gains `{ readonly kind: "buyout"; readonly targetId: CompanyId }`. It is an order: `Order` and
  `ORDER_KINDS` gain it. The comment over `MapEvent` gains `buyoutWon` and `buyoutLost` with their fields
  (`targetId`, `price`, `chance`).
- `orderReason`, after "No orders left this year.", refuses a bid for the first of these, word for word:
  1. `buyout.perYear` is 0: "Buyouts are not part of this game."
  2. No such company, the bidder itself, or a company that is out: "That company cannot be bought."
  3. A seat no computer plays (`!isCpuKind(target.controller)`): "That company is not for sale."
  4. The last year (`state.turn >= rulesForTurn(config, state.turn).game.maxTurns`): "No bids in the last year."
  5. `bidsMade(map, id) >= perYear`: "One bid a year." when `perYear` is 1, else `` `No more bids this year:
     ${perYear} at most.` ``
  6. `buyerOf(map, target.id)` is not null: `` `${target.name} has already agreed to be bought.` ``
  7. `target.lastQuarter` is null: `` `${target.name} has not closed a year yet.` ``
  8. `weakenedBy(…)` is empty: `` `${target.name} is not for sale yet: a rival can be bought once it is short of
     cash, has been rescued, or, when your company is worth something, is worth ${Math.round(weakRatio × 100)}% of it
     or less.` `` (The last clause is true to the rule: a buyer that is worth $0 weakens nobody by valuation, so
     "worth 50% of your company or less" alone would read as met by a rival that is worth $0 too, and then refuse
     it.)
  Then the cost: `costOf` gives `buyoutPrice`, so the usual last check reads `Not enough cash: it costs $….`
- `effectOf`: `chance = buyoutOdds(…).chance`; the roll is `nextFloat01(actionSeed(seed, turn, companyId,
  targetId)).value`, accepted when it is under the chance. Not the poach's key (`streamSeed(seed, turn,
  STREAM.mapAction, companyId)`): the two would share a number. Accepted: the price comes off the buyer's cash
  through `withCompany`, with no line in the book's `paid`, and the event is `{ kind: "buyoutWon", companyId,
  targetId, price, chance }`. Refused: nothing changes but the order, and the event is `buyoutLost` with the same
  fields. Nothing else happens now: the target stays in the game until the year closes (Task 11).
- `botTurn`: when `buyerOf(state.map, companyId)` is not null as the move begins, the turn is `endTurn` alone: no
  plan asked, no funding, no unit step, no order, no settings (it keeps last year's).

- [ ] **Step 1: Write the tests.** `bid(targetId)` builds the action. `weak(state)` is the state with seat 1
  short of cash (`cashFor`, as Task 9's tests) and the player's cash at $50M. `answered(state, want)` tries seeds
  from 1 up and returns the first seed, with its step, on which the board's answer is `want`: the answer depends on
  the seed alone, so a test never guesses a roll.

  ```ts
  // src/map/actions.buyout.test.ts
  it("a bid accepted: one order, the price from the cash at once, nothing in the book's paid, the target still there", () => {
    const state = weak(buyoutBoard());
    const { step } = answered(state, "buyoutWon");
    const price = buyoutPrice(state, 1, BUYOUTS);
    expect(step.events).toEqual([{ kind: "buyoutWon", companyId: 0, targetId: 1, price, chance: buyoutOdds(state, 0, 1, BUYOUTS).chance }]);
    expect(step.state.companies[0]?.cash).toBe((state.companies[0]?.cash as number) - price);
    expect(step.state.map.ordersLeft[0]).toBe((state.map.ordersLeft[0] as number) - 1);
    expect(step.state.map.books[0]?.paid).toEqual({ offices: 0, campaigns: 0, poaching: 0 });
    expect(buyerOf(step.state.map, 1)).toBe(0);
    expect(step.state.companies[1]).toEqual(state.companies[1]);
    expect(step.state.map.offices).toEqual(state.map.offices);
  });
  ```

  And these, in `actions.buyout.test.ts`:
  - `"the bid's reasons, in order"`: a state in which every one applies, then one lifted at a time: no order left;
    the switch off (`buyoutBoard(TEAMS)`); seats 9 and 0 (itself) and a seat that is out; the last year (the turn
    set to the config's `maxTurns` by hand); a second bid after a refused one ("One bid a year."); a target another
    company has agreed with ("Zipp has already agreed to be bought."); a target with `lastQuarter` null ("Zipp has
    not closed a year yet."); a target not weakened ("Zipp is not for sale yet: a rival can be bought once it is
    short of cash, has been rescued, or, when your company is worth something, is worth 50% of it or less."; as
    `buyoutBoard()` is played the player is worth over $1M, the Incumbent four times that and seats 1 and 2 $0, so
    Zipp is weakened by its valuation until the test sets every valuation equal with `withValuations`); cash one dollar under the price
    (`Not enough cash: it costs $….`).
  - `"no buyer may name a player's seat"`: with seat 0 weakened in all three ways and each rival in turn to move
    (`endTurns`), its bid for seat 0 is "That company is not for sale."; the same on a board whose seat 0 is played
    by `"baseline"`.
  - `"a refused offer costs only the order"` (Phase 5's test): the cash, the companies and the map's offices are as
    they were, the order is spent, the event is `buyoutLost`, and `buyerOf` is null.
  - `"the same bid rolls the same whatever came before it, and after a reload"`: with a `settings` action and a
    scout taken first, and from a `structuredClone` of the state, the answer is the one `answered` found; it equals
    `nextFloat01(actionSeed(seed, turn, 0, 1)).value < chance`.
  - `"a bid does not roll the poach's number"`: for seeds 1 to 100, `actionSeed(seed, 2, 0, 1)` is never
    `streamSeed(seed, 2, STREAM.mapAction, 0)`.
  - `"once a company has agreed, nobody else may bid for it"`: after the player's accepted bid and its `endTurn`,
    the next mover's bid for seat 1 is refused with reason 6.
  - `"the price is the floor's for a company worth nothing"`: seat 2, with no user, costs a year of its payroll.

  `src/ai/map/takeTurn.buyout.test.ts`: `"a company that has agreed to be bought ends its turn and gives no
  order"` (after the player's accepted bid for seat 1 and its `endTurn`, with seat 1 to move: `takeRivalTurn`'s
  actions are `[{ kind: "endTurn" }]`, and its book holds no settings); `"a company nobody bought plays as
  before"` (seat 3's turn on `buyoutBoard(withMap({ buyout: { botBidAt: 2 } }, BUYOUTS))` equals its turn on
  `buyoutBoard(TEAMS)`: `botBidAt` 2 is above every chance, so that this stays true after Task 12 lets the Incumbent
  bid, which it would on `buyoutBoard()` itself, where it may buy Zipp for a year's payroll).
- [ ] **Step 2: Run them.** `npx vitest run src/map/actions.buyout.test.ts src/ai/map/takeTurn.buyout.test.ts`.
  Expected: FAIL (`buyout` is not an action).
- [ ] **Step 3: Implement** as above.
- [ ] **Step 4: Run them, then the checks, the race and the career, the new features off, the map with teams off,
  the guard.** Expected: PASS; empty diffs.
- [ ] **Step 5: Commit.**

  ```bash
  git add src/map/types.ts src/map/actions.ts src/ai/map/takeTurn.ts src/map/actions.buyout.test.ts \
    src/ai/map/takeTurn.buyout.test.ts
  git commit -m "map: the buyout order: its reasons in order, a board's answer rolled by buyer and target, the price paid at once on a yes, and no more orders from a company that has agreed"
  ```

### Task 11: The merger, and the save's version 4

**Files:**
- Create: `src/map/year.buyout.test.ts`, `src/map/buyout.replay.test.ts`, `src/map/buyout.fuzz.test.ts`,
  `src/state/mapSave.buyout.test.ts`, `src/state/mapStore.buyout.test.ts`
- Modify: `src/map/year.ts` (`endYear`), `src/map/unitsFuzzKit.ts` (an optional third argument),
  `src/state/mapSave.ts`; `src/state/mapSave.units.test.ts` (the version numbers of one test)

**Interfaces:**
- Consumes: Tasks 9 and 10; `peopleCap` (`src/engine/career`); `unitCap`, `nextUnitNumber`, `unitsOf`;
  `refreshView`; `seatNewcomers`; `fuzzedCareer`; `createMapStore`, `memorySaveStore`, `parseMapSave`,
  `mainThreadRunner`, `replayMapCareer`, `startYear`; `chosen` and `held` as `src/state/mapStore.test.ts` has them.
- Produces: the merger in `endYear`; `MapLog.buyouts`; `MAP_SAVE_VERSION` 4 and its two migrations.

**The merger** (rulings 47 to 49), inside `endYear`.
- `deals = pendingBuyouts(map)`, read before anything closes.
- **The exit step.** A desk whose company `buyerOf` names is given `desk.out = "acquired"` and takes no failure
  test: no bankruptcy, no board vote, no rescue, whatever its cash. Every other desk is as today. No bid is allowed
  in the last year, so the ranking never meets a deal.
- **`closed`** is built as today: the target's record has `out: { turn, reason: "acquired", users, headcount }`,
  no users and nobody, and its report says `out: "acquired"`.
- **Then, after `closed` and before `seatNewcomers`,** each deal in the order accepted. A deal whose buyer is out
  as the year closes, for any reason, takes nothing (`taken: false`, every count 0, `freed` the target's whole head
  count): the target's users wait on their tiles and its people are freed, as when any company goes out. Otherwise,
  in this order:
  1. **Users.** The target's row of `market.tileUsers` is added to the buyer's, tile by tile, and none of it goes to
     `tileCarry`. The buyer's `users` and `usersAtLastClose` rise by the target's users.
  2. **People.** `joined = min(the target's head count as the year closed, peopleCap(rules.career) − the buyer's
     head count, never under 0)`; the buyer's `headcount` and `headcountAtLastClose` rise by it, and the rest are
     added to `freedPeople`. A bought company's people reach `freedPeople` only this way: the part that found no
     room when its deal is taken, all of them when it is not; today's sum over the desks that went out leaves them
     out. The buyer's office does not change here: if it is now too small, the career's own move comes, and is paid,
     as next year closes.
  3. **Cash.** The target's closing cash, when above $0, is added to the buyer's.
  4. **Offices.** Each of the target's offices, in `map.offices`' order, in a city where the buyer has none (counting
     those just gained) becomes `{ companyId: buyer, cityId, hq: false, openedTurn: turn + 1 }`; the rest close. Its
     HQ is treated as any other.
  5. **Teams.** `room = max(0, unitCap(the map with those offices, buyer, config) − the buyer's teams)`. The
     target's teams by number, lowest first: the first `room` join, each with `companyId: buyer`, the buyer's lowest
     free number at that moment, its tile kept and `hiredTurn: turn + 1`; the others go. The list stays sorted.
  6. **View.** `refreshView` for the buyer on the map as it then stands. It takes nothing of the target's fog.
- `lastValuation` is written as Task 9 wrote it: the buyer's is its own closing valuation.
- **The log.** `buyouts`: one `BuyoutClosed` a deal, in the order accepted; the key is absent in a year with no
  deal. `emptyMapLog` does not change.
- `state.carryOverUsers` still equals the sum of `tileCarry`, and every company's users the sum of its tiles
  (ruling 9).

**The save** (ruling 51).
- `MAP_SAVE_VERSION = 4`; its comment says version 4 is the first with buyouts and why 2 is still skipped.
- `migrated`: a version 1 record gains `units: []` as today and goes on as a version 3; a version 3 record gains
  `lastValuation` and this build's version. `lastValuation` is filled from the record's own `lastLog`: for each
  seat, the report's `valuation` when the report is a record whose `out` is null, the state's company in that seat
  is not out, and the seat is not among the log's `entrants`; else 0. With no usable `lastLog`, all 0.
- `mapShapeOk`: `lastValuation` is an array with one finite number of 0 or more for each company.
- `parseMapSave` refuses a record whose seat 0 is out with reason `"acquired"`.
- `src/state/mapSave.units.test.ts`, the test "this build's saves are version 3, and versions 2 and 4 are refused":
  its title and its numbers become 4, 2 and 5. Nothing else in the file changes.

**The fuzz's driver.** `fuzzedCareer(seed, config, bids = false)`: with `bids`, each mover, after its random actions
and before its bot's turn, tries a bid for every other company by id and takes each one the rules allow; it draws
nothing for this. With `bids` false the kit plays exactly as it does today, so `units.fuzz.test.ts`,
`units.replay.test.ts` and `ground.fuzz.test.ts` do not move.

- [ ] **Step 1: Write `src/map/year.buyout.test.ts`,** on `buyoutBoard()`. `agreed(state, buyerId, targetId)` is the
  test file's own: the state with a `buyoutWon` event for the target written into the buyer's book and
  `buyoutPrice` taken off the buyer's cash, as Task 10's order leaves it, so no test here depends on a roll.
  `closing(state)` ends every turn and returns `endYear`'s result. `doomed(state, id)` is `year.parity.test.ts`'s
  patch: the rescue spent and the cash far below $0.

  ```ts
  it("a merger moves users, offices, people and cash as B11 says", () => {
    // The Incumbent (seat 3: users on its tiles, its HQ in city 2, a branch in city 3) bought by the player.
    const before = withMapCompany(withMapCompany(buyoutBoard(), 3, { cash: 2_000_000 }), 0, { cash: 50_000_000 });
    const plain = closing(before);
    const merged = closing(agreed(before, 0, 3));
    const tiles = before.map.tileCarry.length;
    for (let tile = 0; tile < tiles; tile++) {
      expect(merged.state.map.tileUsers[0]?.[tile], `tile ${tile}`).toBe((plain.state.map.tileUsers[0]?.[tile] as number) + (plain.state.map.tileUsers[3]?.[tile] as number));
      expect(merged.state.map.tileUsers[3]?.[tile]).toBe(0);
    }
    expect(merged.state.map.tileCarry).toEqual(plain.state.map.tileCarry);
    const target = merged.state.companies[3] as Company;
    expect(target.out).toEqual({ turn: 2, reason: "acquired", users: plain.state.companies[3]?.users, headcount: plain.state.companies[3]?.headcount });
    expect(merged.log.career.companies[3]?.out).toBe("acquired");
    const byPlace = (offices: readonly Office[]): Office[] => [...offices].sort((a, b) => a.companyId - b.companyId || a.cityId - b.cityId);
    expect(byPlace(merged.state.map.offices)).toEqual([
      { companyId: 0, cityId: 0, hq: true, openedTurn: 1 },
      { companyId: 0, cityId: 2, hq: false, openedTurn: 3 },   // its HQ, now a branch
      { companyId: 0, cityId: 3, hq: false, openedTurn: 3 },
      { companyId: 1, cityId: 1, hq: true, openedTurn: 1 },
    ]);
    const closed = merged.log.map.buyouts?.[0] as BuyoutClosed;
    expect(closed).toMatchObject({ buyerId: 0, targetId: 3, taken: true, users: target.out?.users, cash: plain.state.companies[3]?.cash, offices: [2, 3], teams: 0 });
    expect(closed.people + closed.freed).toBe(target.out?.headcount);
    expect(merged.state.companies[0]?.headcount).toBe((plain.state.companies[0]?.headcount as number) + closed.people);
    expect(merged.state.companies[0]?.cash).toBe((plain.state.companies[0]?.cash as number) - closed.price + closed.cash);
  });
  ```

  (The offices are compared sorted, as `byPlace` does: the order of `map.offices` after a merger is the code's to
  choose. `Office` comes from `src/map`'s index.) And these:
  - `"a buyout's price is not one of the year's costs"` (Phase 5's test): the buyer's `report.costs` and its next
    `lastCosts` are those of the same year without the deal, and its `report.cash.end` is lower by the price.
  - `"an office where the buyer has one already closes"`: seat 1 given a branch in city 3 by hand and bought by the
    Incumbent: the Incumbent gains city 1 alone, and holds one office in city 3.
  - `"people join up to the last office's size, and the rest join the shared pool"`: the buyer's head count set
    10 under `peopleCap` and the target's at 30: 10 join, and `state.freedPeople` is 20 more than without the deal.
  - `"a target in the red brings no cash, and is bought: not bankrupt, not rescued"`: the target's cash far below
    $0 with its rescue unspent: `out.reason` is `"acquired"`, its `career.rescue` is still null, `closed.cash` is 0.
  - `"the target's teams join up to the buyer's cap, counted with its new branches; the rest disband"`: the target
    with Dev teams 1, 2 and 3, the buyer with Dev team 1 and no branch, and one office gained: the cap is 2, so the
    target's team 1 becomes the buyer's Dev team 2, on its tile, with `hiredTurn` 3; the other two are gone;
    `closed.teams` is 1; the list is sorted.
  - `"an overfilled office moves, and pays, as next year closes"`: a buyer in the smallest office made to hold more
    people than it seats: its `career.office` is unchanged by the merger, and next year's report has the move and a
    moving bill above 0.
  - `"the buyer sees its new branches' reach, and nothing else the target had seen"`: the gained cities' tiles are
    in the buyer's view; a tile the target had scouted, far from every office of the buyer's, is unexplored to it.
  - **(Review Focus 3)** `"a buyer that goes out the same year takes nothing: the target's users wait on their
    tiles"`: seat 1, `doomed`, with a deal for the Incumbent: seat 1 is out as `"bankrupt"` and seat 3 as
    `"acquired"`; `tileCarry` holds seat 3's users tile by tile; neither holds an office or a team; `freedPeople`
    counts both head counts; `closed` is `{ taken: false, users: 0, people: 0, freed: <seat 3's head count>, cash: 0,
    offices: [], teams: 0 }` beside its three ids and its price.
  - **(Review Focus 3)** `"a chain: a buyer that is itself bought that year takes nothing"`: seat 1 agreed to buy
    seat 2, then the player agreed to buy seat 1: the player holds what seat 1 held; seat 2 is out as `"acquired"`
    and nothing of it moved; the log's two entries are in the order accepted, the first with `taken: false`.
  - `"two deals in one year, each closed in the order accepted"`.
  - `"the seat is refilled two years on, by a newcomer with nothing of the bought company"`: two more years played:
    the log names the seat among its `entrants`, and the newcomer holds one office, its HQ, no user and no team.
  - `"a year with no deal has no buyouts key"`; `"after every one of these years, users are the tiles' sum for
    every company and the carry is the tiles' carry"`.
- [ ] **Step 2: Write the other tests.**
  - `src/map/buyout.fuzz.test.ts` (`fuzzedCareer(seed, config, true)`, 8 careers, on `BUYOUTS_DESIGN`; if no bid
    is accepted there, on a config of the test's own with `buyout.weakRunway` raised, and the report says so):
    after every year, `resolveYear` from the opening equals the stepped year; new + churned + carried = won +
    unserved; users are the tiles' sum; no office, team or user of a company that is out; every entry of `buyouts`
    names a buyer that was in the game as the year opened; a taken entry's `users` is the target's `out.users` and
    its `people + freed` the target's `out.headcount`; `lastValuation` holds four numbers of 0 or more; nothing is
    NaN; seat 0 is never out as `"acquired"`. Over all careers a bid is accepted and one is refused.
  - `src/map/buyout.replay.test.ts`: `"fuzzed careers with buyouts replay to the same states and logs"`; `"a year
    stopped after any mover, cloned and resumed with the recorded actions, ends identically"` (years 2, 5 and 10,
    and the year of each career's first accepted bid).
  - `src/state/mapSave.buyout.test.ts`: `"a version 3 save is migrated: last year's valuations from its last
    report, this build's version, the rest as it was"`; `"a version 1 save is migrated twice over: no team, the
    valuations, this build's version"`; `"with no report, the valuations are 0"`; `"valuations that break the
    shape are refused"` (not a list; three entries; a negative; a text); **(Review Focus 5)** `"a save with a bought
    rival loads"` (a state after a merger with its `rivalOut` milestone, through `memorySaveStore`: `toEqual`);
    `"a save in which the player was bought is refused"`.
  - `src/state/mapStore.buyout.test.ts`:

    ```ts
    it("a version 3 save stopped after one rival resumes, the rest may bid, the year closes and the record replays", async () => {
      // (Review Focus 1) Played with buyouts off, as the build before them, and stopped after one rival.
      const OFF = withMap({ buyout: { ...MAP_CAREER.map.buyout, perYear: 0 } }, MAP_CAREER);
      const saves = memorySaveStore();
      const runner = held(1, OFF);
      const first = chosen(createMapStore({ saves, rivals: runner, flag: null, config: OFF }));
      void first.getState().playYear();
      await runner.waiting;
      await first.getState().saved();
      const save = parseMapSave(await saves.read(), OFF) as MapSave;
      const { lastValuation, ...before } = save.state.map;
      expect(lastValuation).toEqual([0, 0, 0, 0]);
      await saves.write({ ...save, version: 3, state: { ...save.state, map: before } } as unknown as MapSave);

      const second = createMapStore({ saves, rivals: mainThreadRunner(), flag: null });
      expect(await second.getState().resume()).toBe(true);
      const { state, actions, setup, home } = second.getState();
      expect(state?.turn).toBe(2);
      expect(state?.map.lastValuation).toHaveLength(4);
      await second.getState().saved();
      expect(parseMapSave(await saves.read())?.version).toBe(MAP_SAVE_VERSION);
      const replayed = replayMapCareer({ setup: setup!, seed: 1, home: home!, years: actions.slice(0, 1) }, MAP_CAREER).state;
      expect(startYear(replayed, 1, MAP_CAREER).state).toEqual(state);
    });
    ```

    And `"a bid through the store is taken, recorded and saved; a reload keeps the board's answer; after End the
    record replays"`: on a config of the test's own (`buyout.weakRunway` 99, so that every company that burns cash
    may be bid for, and `floorSalaryYears` low enough for the player's cash in 1991), one year ended, then the
    first rival whose bid `actionBlocker` allows: `act` gives null, this year's actions hold the bid, a second
    store's `resume()` has the same book, and after End the store's state equals the record's replay; if the board
    said yes, that rival is out as `"acquired"`.
- [ ] **Step 3: Change the one test of `src/state/mapSave.units.test.ts`,** as above.
- [ ] **Step 4: Run them.** `npx vitest run src/map/year.buyout.test.ts src/map/buyout.fuzz.test.ts
  src/map/buyout.replay.test.ts src/state`. Expected: FAIL (no merger; version 3).
- [ ] **Step 5: Implement** as above.
- [ ] **Step 6: Run them, then the checks, the race and the career, the new features off, the map with teams off,
  the guard.** Expected: PASS, with `year.parity.test.ts`, `year.test.ts`, `mapStore.test.ts`, `mapPlay.test.ts`
  and `mapStore.units.test.ts` unedited; empty diffs; the guard gains `src/state/mapSave.units.test.ts`.
- [ ] **Step 7: Commit.**

  ```bash
  git add src/map/year.ts src/map/unitsFuzzKit.ts src/state/mapSave.ts src/state/mapSave.units.test.ts \
    src/map/year.buyout.test.ts src/map/buyout.replay.test.ts src/map/buyout.fuzz.test.ts \
    src/state/mapSave.buyout.test.ts src/state/mapStore.buyout.test.ts
  git commit -m "map: a buyout closes with the year: users tile by tile, people up to the cap, cash, offices and dev teams move to the buyer; saves are version 4, with versions 3 and 1 migrated"
  ```

### Task 12: The Incumbent's bids, the buy pilot and the simulator

**Files:**
- Create: `src/ai/map/mapLayer.buyout.test.ts`, `src/sim/mapPilots.buyout.test.ts`,
  `src/sim/runMap.buyout.test.ts`, `src/sim/mapReport.buyout.test.ts`
- Modify: `src/ai/map/mapLayer.ts` (`rivalOrders`), `src/ai/map/takeTurn.buyout.test.ts` (Task 10's file: more
  cases), `src/sim/mapPilots.ts`, `src/sim/runMap.ts`, `src/sim/mapReport.ts`, `scripts/sim.ts`,
  `docs/map-career-rules.md` ("How the simulator measures the targets"), `README.md` (the `npm run sim:map` row);
  under "The full-career seeds" only, `src/state/mapStore.fullCareer.test.ts`

**Interfaces:**
- Consumes: Tasks 9 to 11; `actionBlocker`; `orderRunway`, `leavesRunway`, `decisionStream` (private to
  `mapLayer.ts`); `streamSeed`, `nextFloat01`, `STREAM`; `mapViewFor`; `pilotOf`, `baselineOrder` (private to
  `mapPilots.ts`); `checkLoophole`, `summarizeCareers`; `BUYOUTS_DESIGN`, `TEAMS_DESIGN`.
- Produces: the bids in `rivalOrders`; `buyPilot` and `MAP_PILOT_NAMES.buyer`; `SimMapCareer.map.bids` and
  `.buyouts`; the report's block; an eighth batch.

**What changes** (ruling 50; Departure 5).
- `rivalOrders`, for a style with `buys` and while `buyout.perYear > 0`: after the campaigns and before the scout,
  one order for each other company, by id, whose bid `actionBlocker` allows, whose `buyoutOdds(…).chance` is at
  least `buyout.botBidAt`, and whose price leaves the style's `minRunway` (`orderRunway(state, id, price, 0,
  config)`). Its score is `(target.users × rules.priceTiers[target.price].price × buyout.botYears − price) × (1 +
  rules.cpu.noise × (draw − 0.5))`, with the target's public users and price tier from `mapViewFor`, and `draw` the
  first number of `streamSeed(decisionStream(state, companyId, seed), 1 + targetId, STREAM.mapCpu)`. On a tie an
  expansion beats a campaign beats a bid beats a scout (ruling 25, which lists the orders in that order). With the
  switch off nothing is listed and nothing drawn. The baseline bot never bids (`baseline.buys` is false, and no
  code offers it one).
- `buyPilot`, "Buys out whenever it can": like the poach pilot, a bid for the rival with the most users among those
  the rules let it bid for (ties: higher quality, lower seat), with no runway asked; then the baseline's orders.
  `MAP_PILOT_NAMES` gains `buyer`, so `pilot=buyer` (Task 6) plays it alone: `parseSimArgs` reads the names from
  `MAP_PILOT_NAMES` (Task 6), so `args.ts` is not edited here, and `scripts/sim.ts` maps the key to `buyPilot`.
- `runMapCareer` records `bids` (every `buyoutWon` and `buyoutLost` event in the career's logs) and `buyouts` (for
  each entry of a log's `buyouts` with `taken`: the year, the buyer's controller as the year opened, the users).
- `scripts/sim.ts`: the pilot's batch last among the loopholes, only when the run's `config.map.buyout.perYear >
  0`; `batchWords` learns "eight". With the switch off a run is the seven batches of before. The header comment
  says so.
- `formatMapReport`, after the users teams won and before "Wins by the type of the home city", only when some
  career's `bids` is above 0, in `row`'s cells:

  ```text
  Buyouts
    Bids, per career                                        0.42
    Closed, per career                                      0.21
    Careers with a buyout                                  18.0%
    Bought by the Incumbent                                85.7%
    Median year of a buyout                                 2004
  ```

  One "Bought by" row for each style that bought, in `SEATS`' order, as a share of the buyouts closed ("the
  Baseline bot", "the Blitzscaler", "the Bootstrapper", "the Incumbent"); no median row with none closed.
- The rules doc's simulator section and the README's row: seven pilots and eight batches with buyouts on, the buy
  pilot among the loopholes, `set=map.buyout.perYear=0` for the run of before, and the time a full run takes as
  this task measures it.

- [ ] **Step 1: Write the tests.**
  - `mapLayer.buyout.test.ts` (on `buyoutBoard()` with the Incumbent to move, a target weakened by hand):
    `"only a style that buys bids"` (the Incumbent's `rivalOrders` hold a `buyout`; the Blitzscaler's, with the same
    target open to it, do not); `"it bids only at the chance asked, and only with its runway left"` (a target at
    0.2 is not listed, and is with `botBidAt` 0.1 on a config of the test's own; with cash that would leave it
    under 1.5 years, not listed); `"the score: the target's users at its price for three years, less the price"`
    (on a config with the planner's noise at 0, to the dollar); `"a bid's noise moves no other order's score"` (the
    expansions' and campaigns' scores of `rivalOrders` are the same with the switch on and off); `"an expansion
    beats a campaign beats a bid beats a scout"` (the list's order); `"it never offers a bid for the player's
    seat"` (the player weakened in all three ways).
  - `takeTurn.buyout.test.ts` gains (careers of 15 years, seeds 1 to 20, on a config of the test's own if
    `BUYOUTS_DESIGN` gives no bid in them, said in the report): `"every bid in the sweep was allowed, left its
    style its runway and had the chance asked"`; `"the baseline bot never bids"`; `"a turn is the same twice"`;
    `"careers with buyouts replay from their records"`; `"with the switch off, nobody bids"` (10 seeds of 15 years
    on `withMap({ buyout: { ...BUYOUTS_DESIGN.map.buyout, perYear: 0 } }, BUYOUTS_DESIGN)`, which is `TEAMS_DESIGN`'s
    config again, so that comparing its careers with `TEAMS_DESIGN`'s would compare the same code with itself: no
    action of any company is a `buyout`, no event is `buyoutWon` or `buyoutLost`, and no log has a `buyouts` key. That the game plays as the last build did with the
    switch off is proved by the simulator comparisons of The checks, against saved text).
  - `mapPilots.buyout.test.ts`: `"buys out whenever it can: the rival with the most users the rules allow, then the
    baseline's orders"`; `"with nobody to bid for, it is the baseline"`; `"its career replays"`; `"a pilot plays a
    player's seat only"`.
  - `runMap.buyout.test.ts`: `"it counts the bids and records each buyout closed"` (against `playMapCareer`'s
    logs, on a config where one closes); `"with the switch off, none"` (`bids` 0, `buyouts` `[]`).
  - `mapReport.buyout.test.ts`: `"the block stands before the wins, only when someone bid"`; `"no median with none
    closed"`; `"batches in words: eight"`; `"careers that hold no such fact print as before"`.
- [ ] **Step 2: Run them.** Expected: FAIL.
- [ ] **Step 3: Implement** as above, with the rules doc's section and the README's row.
- [ ] **Step 4: Run them, `npx tsc -b`, `npx eslint . --max-warnings=0`, then `npm test`.** Expected: PASS, with
  `takeTurn.test.ts`, `mapLayer.test.ts`, `mapPilots.units.test.ts` and `mapReport.units.test.ts` unedited (they
  play with the switch off, or print no block). The shipped game's Incumbent may bid now: if
  `src/state/mapStore.fullCareer.test.ts` fails on its seeds only, take "The full-career seeds".
- [ ] **Step 5: One run with everything on,** nothing else running: `npm run -s sim:map -- games=100`. Expected:
  eight batches, the pilot's row in the loophole table, the Buyouts block if anyone bid. Report the baseline bot's
  batch's seconds (**stop** over 60 s) and the block. If the block shows no bid at all in 100 careers, say so: the
  tuning (Task 18) reads it first.
- [ ] **Step 6: The race and the career, the new features off, the map with teams off, the guard.** Expected: every
  diff empty.
- [ ] **Step 7: Commit** (with `src/state/mapStore.fullCareer.test.ts` only if Step 4 changed it).

  ```bash
  git add src/ai/map/mapLayer.ts src/sim/mapPilots.ts src/sim/runMap.ts src/sim/mapReport.ts scripts/sim.ts \
    docs/map-career-rules.md README.md src/ai/map/mapLayer.buyout.test.ts src/ai/map/takeTurn.buyout.test.ts \
    src/sim/mapPilots.buyout.test.ts src/sim/runMap.buyout.test.ts src/sim/mapReport.buyout.test.ts
  git commit -m "ai: the Incumbent bids for a weakened rival when the chance and its runway allow; sim: a buy-out pilot, the bids and buyouts of a career, and an eighth batch"
  ```

### Task 13: Buyouts in the panels' words

**Files:**
- Create: `src/state/mapMilestones.ts`, `src/state/mapMilestones.test.ts`, `src/ui/outWords.ts`,
  `src/ui/outWords.test.ts`, `src/ui/map/mapOrders.buyout.test.ts`, `mapYear.buyout.test.ts`,
  `rivalBeats.buyout.test.ts`, `mapHelp.buyout.test.ts`, `mapProbe.buyout.test.ts` (the last five in `src/ui/map/`)
- Modify: `src/state/mapStore.ts`, `src/ui/careerTimeline.ts`, `src/ui/careerEnd.ts`, `src/ui/viewModel.ts`,
  `src/ui/components/RivalsPanel.tsx`, `src/ui/screens/EndScreen.tsx`, `src/ui/map/mapOrders.ts`, `mapYear.ts`,
  `rivalBeats.ts`, `mapHelp.ts`, `mapProbe.ts`, `src/ui/careerEnd.buyout.test.ts` (Task 9's file: more cases);
  `src/ui/map/mapHelp.test.ts` (`MAP_SECTIONS` only)

**Interfaces:**
- Consumes: Tasks 9 to 11 (`buyoutPrice`, `buyoutOdds`, `buyerOf`, `actionBlocker`, `MapLog.buyouts`, the events,
  from `src/map`'s index); `milestonesOf`, `Milestone`, `CareerRecord`; `money`, `percent`, `count`; `buyoutBoard`,
  `withValuations`, `BUYOUTS`, `TEAMS`, `withMap`; `board`, `tileAt`, `cityName` (`testBoard.ts`);
  `createMapProbe`.
- Produces: `mapMilestonesOf`; `outWords`, `buyersBySeat`; `BuyoutOption`, `OrdersView.buyouts`;
  `MapYearView.buyouts`; the beats' lines; the help's section; `RivalsPanel`'s `buyers`; the probe's `bids()` and
  `boughtBy()`.

**The words** (ruling 52). `on` means `buyout.perYear > 0`. With it off, every text and view is what it is today.
- **The record.** `mapMilestonesOf(before, log, after)` is `milestonesOf(before, log.career, after)` with, on each
  `rivalOut` whose reason is `"acquired"`, `buyer`: "you" when the deal's buyer is seat 0, else that company's name
  in `before` (the deal is the entry of `log.map.buyouts` that names the seat). `mapStore.ts` calls it where it
  calls `milestonesOf` today.
- **`outWords(reason, buyer)`:** bankrupt `{ short: "bankrupt", past: "went bankrupt", title: "Bankrupt" }`; fired
  `{ short: "founder fired", past: "founder fired", title: "Founder fired" }`; acquired `{ short: "bought by
  ${who}", past: "bought by ${who}", title: "Bought by ${who}" }`, `who` being the buyer, or "a rival" with none
  given. `buyersBySeat(record)`: for each seat whose last `rivalOut` milestone is a buyout, its `buyer`.
- **The five places** that worded an exit with a two-way choice, each now through `outWords`:
  `RivalsPanel.tsx:73` (`` `${short} in ${when}` ``; the panel takes an optional `buyers?:
  Readonly<Record<number, string>>`, by seat); `EndScreen.tsx:64` (`` `${title} in ${when} with ${users} users.` ``,
  from the standing's `boughtBy`); `EndScreen.tsx:77` (`` `${name}, founded ${year}: ${past} in ${year}.` ``, from
  the gone company's `buyer`); `careerTimeline.ts:78` (bankrupt and fired as today; acquired `` `${name} was bought
  by ${buyer ?? "a rival"}` ``); `viewModel.ts:520` (one more line: `` `${name} was bought out.` ``).
  `careerEnd.ts`: `GoneCompany` gains `buyer?: string` and `CareerStanding` gains `boughtBy?: string`, both from the
  record and present only for a company that was bought: `src/ui/careerEnd.test.ts:76` pins `view.gone` with
  `toEqual({ name, foundedYear, outYear, reason })`, and a key set to `null` would fail it (decision 2 of "What this
  plan settles": optional keys keep pinned shapes).
- **The report's "released" line,** a sixth place keyed on how a company went out (`viewModel.ts:530` and `:564`):
  `reportView` tells every rival that went out this year as one whose users "are looking for a new product next
  year" and whose people join the candidates. That is false of a bought rival, whose users and people went to its
  buyer (and when the buyer went out too, the buyouts' lines of the year's report say what became of them). So
  `gone` in `reportView` leaves out a company that went out as `"acquired"`; bankrupt and fired rivals read as
  before. The map career's annual report shows this line (`MapCareerScreen.tsx:362`, through `QuarterReport`).
- **Orders.** `OrdersView.buyouts`, with `on`: one `BuyoutOption` for each rival in the game, as the poach group
  lists them; the key is absent with the switch off.
  - key `` `buyout:${id}` ``; label `` `Bid for ${name}` ``;
  - detail `` `${money(price)} from your cash if its board says yes. ${percent(chance)} likely. A refusal costs
    only the order.` ``;
  - `reasons`: first `` `A board starts at ${percent(base)}` ``, then one line for each of `buyoutOdds`' reasons,
    `` `${WORDS[reason]}: ${change}` `` with the change as a signed whole percent, "+30%" or "−30%" (the true
    minus, as the cash warning writes it): runway "It is short of cash", rescued "It has been rescued before", hype
    "Your hype is above its own", bootstrapper "Its founder means to stay independent", public "It is a public
    company";
  - confirm `` `Bid ${money(price)} for ${name}? Its board answers at once. If it says yes you pay now, and the
    company is yours as the year closes. It cannot be undone.` ``; `blocked` is `actionBlocker`'s.
  - Taken this year: `` `Bid for ${name}: its board said yes` `` and `` `Bid for ${name}: its board said no` ``.
- **The rivals' moves.** A bid is public news, wherever it happens: `buyoutWon` reads `` `${name} bid
  ${money(price)} for ${target}, and its board said yes.` `` and `buyoutLost` `` `${name} bid for ${target}, and
  its board said no.` `` A company that has agreed to be bought (`buyerOf` on the beat's board) and has nothing
  else to tell reads `` `${name} has agreed to be bought, and gave no orders.` `` where it would read "made no move
  you could see."
- **The year's report.** `MapYearView.buyouts`, absent in a year with none: for each entry of the log's `buyouts`,
  names from the board the year left ("a rival" for a seat a newcomer has already taken):
  - the player's, taken: `` `You bought ${target} for ${money(price)}.` ``, `` `Its ${count(users)} users are yours,
    tile by tile.` ``, `` `${people} of its people joined you.` `` (with `freed` above 0: `` `${people} of its people
    joined you; ${freed} found no room.` ``), then, each only when it has something to say: `` `You gained
    ${n} ${n === 1 ? "branch" : "branches"}: ${city names}.` ``, `` `${teams} of its dev teams joined you.` ``, `` `Its
    cash, ${money(cash)}, is yours.` ``;
  - a rival's, taken: `` `${buyer} bought ${target}.` ``;
  - any deal not taken: `` `${buyer} agreed to buy ${target}, then went out of the game itself. ${target} is gone
    too.` `` ("You" for the player).
- **How to play,** with `on`, a section "Buying a rival" after "Rent and compute"; the Orders section is left
  alone. Every number from the config:
  `` `You can buy a weakened rival with an order. A rival is weakened when it is short of cash, has been rescued,
  or, once your company is worth something, is worth ${percent(weakRatio)} of it or less. The price is ${premium} times what it was worth as
  last year closed, and never less than ${years(floorSalaryYears)} of its payroll; it comes from your cash, and is
  not one of the year's costs. Its board answers at once: the chance starts at ${percent(base)}, the order lists
  what moves it, and it is never under ${percent(min)} or over ${percent(max)}. A refusal costs you only the
  order. If the board says yes, the rival gives no more orders, and as the year closes its users become yours tile
  by tile, its offices become your branches in cities where you have none, its people join you while your largest
  office has room, its dev teams join you while you have room for them, and its cash is yours. You may make
  ${perYear === 1 ? "one bid" : `${perYear} bids`} a year, and none in the last year. A rival may buy another the
  same way, and you are told of every bid. Nobody can buy your company.` ``
  With `floorSalaryYears` at 0 the clause on the payroll is left out. `MAP_SECTIONS` in `mapHelp.test.ts` gains
  "Buying a rival" last: the one older test line this task changes.
- **The probe.** `bids()`: for each rival in the game, by seat, `{ id, blocked, price, chance }`; `[]` with the
  switch off or no game. `boughtBy(seat)`: `buyersBySeat(milestones)[seat] ?? null`.

- [ ] **Step 1: Write the tests.**

  ```ts
  // src/ui/outWords.test.ts
  it("a bought rival is never worded as fired", () => {
    // (Review Focus 5) Every screen's words for an exit come from here.
    expect(outWords("bankrupt")).toEqual({ short: "bankrupt", past: "went bankrupt", title: "Bankrupt" });
    expect(outWords("fired")).toEqual({ short: "founder fired", past: "founder fired", title: "Founder fired" });
    expect(outWords("acquired", "Nimbus")).toEqual({ short: "bought by Nimbus", past: "bought by Nimbus", title: "Bought by Nimbus" });
    expect(outWords("acquired", "you").short).toBe("bought by you");
    expect(outWords("acquired").short).toBe("bought by a rival");
    for (const buyer of ["Nimbus", null, undefined]) {
      expect(JSON.stringify(outWords("acquired", buyer))).not.toMatch(/fired|bankrupt/i);
    }
  });
  ```

  And these:
  - `outWords.test.ts`: `"who bought the company in each seat"` (`buyersBySeat`, imported from `careerTimeline.ts`: a
    seat's last `rivalOut` decides;
    a seat whose bought company's place a later newcomer lost to bankruptcy has no entry).
  - `careerEnd.buyout.test.ts` gains: `"the end screen's rivals: a bought one names its buyer, among the standing
    and among the gone"`; `"the timeline says who bought whom"` (`marksOf`: "Zipp was bought by Nimbus", "Zipp was
    bought by you", and "… by a rival" for a milestone with no buyer); `"the year's moves say a rival was bought
    out, and say nothing of a firing"` (`reportView` on a log whose seat-1 report is out as `"acquired"`); `"a
    bought rival's users and people are not 'released'"` (the same call: `released` is null when the only company
    out that year is an acquired one, and counts a bankrupt rival's users and people as before); `"a
    record from before buyouts reads as it did"` (bankrupt and fired, word for word).
  - `mapMilestones.test.ts`: `"a bought rival's milestone names its buyer: a rival by name, the player as you"`;
    `"every other milestone is the career's own"`; `"a deal whose buyer went out still names it"`.
  - `mapOrders.buyout.test.ts` (on `buyoutBoard()`): `"each bid's block is the rules' own words"`; `"a bid's
    price, chance and reasons, in words"` (a target short of cash and rescued, the player's hype above its own:
    `["A board starts at 50%", "It is short of cash: +30%", "It has been rescued before: +20%", "Your hype is above
    its own: +10%"]` and "90% likely"; the Bootstrapper's "Its founder means to stay independent: −30%"; a public
    company's "It is a public company: −20%"); `"no reason names a rival's style"` (no reason holds "Bootstrapper",
    "Blitzscaler" or "Incumbent"); `"a bid asks first"`; `"with the switch off there is no group"` (`"buyouts" in
    view` is false on `TEAMS`, and the view equals the last build's); `"bids taken this year, in words"`.
  - `mapYear.buyout.test.ts`: `"the year's buyout, the player's: what it took, line by line"` (from Task 11's
    merger year); `"a rival's buyout is one line"`; `"a buyer that went out says so"`; `"a year with none has no
    such key"`.
  - `rivalBeats.buyout.test.ts`: `"a rival's bid is told wherever it happens"` (the bidder and the target with no
    office the player has seen: both lines are told); `"a company that has agreed says so in place of no move"`;
    `"a rival's other moves are as they were"`.
  - `mapHelp.buyout.test.ts`, on numbers the test sets itself: `"Buying a rival comes after Rent and compute, with
    the config's numbers"`; `"with no floor it names none"`; `"none with the switch off, and no other section
    changes"`; `"it says no turn, quarter or sound"`; `"it says nobody can buy your company"`.
  - `mapProbe.buyout.test.ts`: `"the probe's bids"`; `"who bought a seat's company"`.
- [ ] **Step 2: Change `MAP_SECTIONS` in `src/ui/map/mapHelp.test.ts`,** and nothing else.
- [ ] **Step 3: Run them.** `npx vitest run src/ui src/state/mapMilestones.test.ts`. Expected: FAIL.
- [ ] **Step 4: Implement** as above. `mapHelp.ts` still takes nothing from `src/map` but types.
- [ ] **Step 5: Run them, then the checks and the guard.** Expected: PASS, with `mapHelp.units.test.ts`,
  `mapOrders.test.ts`, `mapOrders.units.test.ts`, `rivalBeats.test.ts`, `rivalBeats.units.test.ts`,
  `careerTimeline`'s and `careerEnd`'s older tests unedited; the guard gains one line of
  `src/ui/map/mapHelp.test.ts`.
- [ ] **Step 6: Commit.**

  ```bash
  git add src/state/mapMilestones.ts src/state/mapMilestones.test.ts src/state/mapStore.ts src/ui/outWords.ts \
    src/ui/outWords.test.ts src/ui/careerTimeline.ts src/ui/careerEnd.ts src/ui/viewModel.ts \
    src/ui/components/RivalsPanel.tsx src/ui/screens/EndScreen.tsx src/ui/map/mapOrders.ts src/ui/map/mapYear.ts \
    src/ui/map/rivalBeats.ts src/ui/map/mapHelp.ts src/ui/map/mapProbe.ts src/ui/map/mapHelp.test.ts \
    src/ui/careerEnd.buyout.test.ts src/ui/map/mapOrders.buyout.test.ts src/ui/map/mapYear.buyout.test.ts \
    src/ui/map/rivalBeats.buyout.test.ts src/ui/map/mapHelp.buyout.test.ts src/ui/map/mapProbe.buyout.test.ts
  git commit -m "ui: buyouts in words: the bid with its price, chance and reasons, every bid among the rivals' moves, the year's takeover, How to play, and a bought rival named as bought on every screen"
  ```

### Task 14: The screen, and the browser check's run 10

**Files:**
- Modify: `src/ui/map/OrdersPanel.tsx`, `src/ui/map/MapYearLines.tsx`, `src/ui/map/MapCareerScreen.tsx`,
  `scripts/map-career-check.mjs` (run 10, `stageBuyout`, `rewriteSave`'s second form, the header), `README.md` (the
  check's row)

**Interfaces:**
- Consumes: Task 13's `OrdersView.buyouts`, `MapYearView.buyouts`, `buyersBySeat`, `RivalsPanel`'s `buyers`, the
  probe's `bids()` and `boughtBy()`; the check's own helpers, run 8's `rewriteSave` and `saveSays`.
- Produces: the "Buy out a rival" group, the report's buyout lines, the Rivals tab's buyer; run 10, "Buyouts".

**What changes.**
- `OrdersPanel`: a group titled "Buy out a rival", under the poach group, when `buyouts` is there and not empty:
  each option as the other groups' buttons (label, detail, the rules' reason when blocked), and under an option
  that is not blocked its `reasons`, one a line. A bid asks its question first.
- `MapYearLines`: the buyout's lines with the offices' and the teams', in the report's list.
- `MapCareerScreen`: `RivalsPanel` gets `buyers={buyersBySeat(milestones)}` (a memo on `milestones`).
- Run 10, on its own fresh pages, so `--only 10` works:
  1. A career, the first candidate, from seed 1. In 1990 the Orders panel has the group "Buy out a rival" with a
     button for each rival, each disabled with the rules' reason ("… has not closed a year yet."). End 1990.
  2. In 1991, `stageBuyout(page)`: a helper that works wholly in the page, as `rewriteSave` does. It opens the
     save, sets the player's cash to $1B and every rival's cash to $0 (a rival that burns cash then has no runway
     left), puts the record back and sets the playing flag; then a reload. The staged save no longer
     replays from its record, which this run does not ask of it.
  3. `bids()` holds a rival with `blocked: null`; the first by seat is the target. Its button's reasons on the
     page hold "It is short of cash: +30%". The bid is given (`giveOrder`: its question names the price). The panel's list of the year's orders
     says the board's answer.
  4. On a no: `bids()` is all blocked, that rival's with "One bid a year."; the run starts again on the next seed,
     six at most, printing each, and fails if none says yes.
  5. On a yes: End 1991, the strip not skipped: the bought rival's line reads "… has agreed to be bought, and gave
     no orders." The report, before it is closed, holds "You bought ". In 1992 `boughtBy(seat)` is "you", the
     Rivals tab says "bought by you in 1991", and once `saved(page, { kind: "version", version: 4 })` a reload shows
     the same.
  6. A save from before buyouts: a new career, one year ended, then `rewriteSave(page, 3)`, which takes
     `lastValuation` out of `state.map` and sets the version to 3 (run 8's call becomes `rewriteSave(page, 1)`);
     reload: the career resumes in 1991, and after one order the save says version 4.
  7. Screenshots of the group and of the report at 1280 × 800 and 1024 × 768; the console clean on every page.
- The header comment lists run 10; run 8's "saved again as this build's" check reads version 4: the script's own
  `MAP_SAVE_VERSION` (line 74, 3 today) becomes 4, and `BEFORE_TEAMS_VERSION` stays 1; run 3's planted records
  (version 99, and a malformed version 1) are refused as they were. `README.md`'s row
  ends "…, the ground a team takes, and a buyout from the bid to the takeover."

- [ ] **Step 1: The three components,** then `npx tsc -b && npx eslint . --max-warnings=0 && npm test`.
- [ ] **Step 2: Write run 10,** `stageBuyout`, `rewriteSave`'s version argument, the header and the README's row.
- [ ] **Step 3: Run it,** under the lock: `npx vite build`, then `node scripts/map-career-check.mjs --no-build
  --only 10 --shots <a folder outside the repository>`. Expected: exit 0. Look at the screenshots: the group fits
  the column at both sizes, and a bid's reasons read under its button. A failure is fixed in the module that causes
  it, with a node test where one can show it, staged by path in this task's commit and named in the report.
- [ ] **Step 4: The whole browser run** (The checks), then the checks and the guard. Expected: every check exits 0,
  10 runs in `map-career-check`, every rival's move under 200 ms in run 2 (**stop** if not).
- [ ] **Step 5: Commit.**

  ```bash
  git add src/ui/map/OrdersPanel.tsx src/ui/map/MapYearLines.tsx src/ui/map/MapCareerScreen.tsx \
    scripts/map-career-check.mjs README.md
  git commit -m "ui: the Buy out a rival group, the year's takeover lines and the Rivals tab's buyer; scripts: map-career-check run 10, a buyout from the bid to the takeover"
  ```

### Task 15: The deferred defects worth fixing

**Files:**
- Create: `src/state/mapSave.order.test.ts`, `src/map/actions.kind.test.ts`, `src/map/units.grid.test.ts`,
  `src/map/config.gates.test.ts`, `src/map/project.upkeep.test.ts`, `src/ai/map/mapLayer.hires.test.ts`,
  `src/ui/map/mapOrders.words.test.ts`, `src/ui/map/mapYear.words.test.ts`, `src/ui/map/rivalBeats.words.test.ts`
- Modify: `src/state/mapSave.ts`, `src/map/actions.ts`, `src/map/units.ts`, `src/ui/map/mapOrders.ts`,
  `src/ui/map/mapYear.ts`, `src/ui/map/rivalBeats.ts`, `src/config.design.ts` (one comment), `src/sim/mapPilots.ts`
  (one comment), `docs/map-career-rules.md` (ruling 39's last sentence; the never-expands pilot's line);
  `src/ui/map/mapOrders.units.test.ts` (one expectation)

**Interfaces:**
- Consumes: the last build's ledger, `docs/superpowers/plans/2026-12-04-map-career-units-ledger.md`, which describes
  each defect where it was deferred; the modules above.
- Produces: eleven fixes or pins, each with its test. Nothing here changes how a career plays.

**The defects,** each with what "fixed" means. The ledger's line for each has the detail.
1. **A save's teams out of order load.** `unitsOk` refuses a list that is not ascending by company id, then number.
   Ruling 39's last sentence gains "and the list is in order, by company, then number".
2. **A hire accepts any `unitKind`.** `orderReason` refuses a hire whose `unitKind` is not `"devTeam"`, right after
   the switch's reason, with "No such unit." (no typed caller can send one).
3. **`stepCost` and `walkCost` off the grid.** Both give null for a tile that is not a whole tile of the grid;
   `walkCosts` is as it was.
4. **"(2 of 1 moves)".** The walk's label says "move" when the team has one move left: "(2 of 1 move)", "(1 of 1
   move)". `src/ui/map/mapOrders.units.test.ts:230` expects the old words: that one expectation becomes "Move Dev
   team 1 here (2 of 1 move)".
5. **"Dev teams did 0.0 of your…".** The report's work line is there only when the teams' work, written to one
   decimal, is not "0.0".
6. **A walk begun in view told as "into your view".** A rival's walk that starts and ends on tiles in the player's
   view, and ends on no city, reads `` `${name} moved a dev team.` `` A walk from out of view keeps "into your view",
   and one onto a seen city keeps the city's name.
7. **Nothing holds the disband line under the hire gates.** A config test, for `MAP_CAREER.map` and `MAP_DESIGN`:
   `cpu.teamDisbandRunway` is at most every style's `minRunway` and `baseline.teamRunway`. The tuning (Task 18)
   moves both sides.
8. **The projection's upkeep is pinned for one team only.** A test, no code: two teams, one hired the year before,
   and the projection's `units.upkeep` is the year's.
9. **Nothing pins that the runway counts only the company's own hires.** A test, no code: a rival's team hired this
   year on the board, and `orderRunway` is what it is without it.
10. **The comment at `src/config.design.ts:1358`** names the game's value ("the game holds 4"), which the tuning
    may move: "the game's own value switches them on".
11. **"No orders" for the never-expands pilot** (`docs/map-career-rules.md`, the pilot's batch;
    `src/sim/mapPilots.ts`'s comment): "no office and no scout: its only orders are its dev teams' hires".

Left as they are, by name (Departure 6 and the design): the seventh line's words on the 5,000 careers; the shadowed
`count` in `CityPanel.tsx`, which the last build's Task 12 already renamed; the repeated helpers; the unused
`UNIT_RADIUS` export; the reach's tint contrast; the two-commit notes. The bots' shedding and rehiring and their
long round trips are measured again in Task 18, since Part A changes both.

- [ ] **Step 1: Write the nine test files,** one or two tests a defect, each named for what it holds: `"teams out
  of order are refused"`; `"a hire of another kind of unit is refused"`; `"a tile off the grid has no step and no
  walk"` (tiles -1, 1.5 and the grid's size); `"the disband line is at or under every hire gate, in the design and
  in the game"`; `"the projection's upkeep counts every team held, whenever it was hired"`; `"a rival's hire this
  year adds nothing to the company's burn"`; `"one move left is one move"`; `"work that rounds to nothing is not
  told"`; `"a walk begun in view is not told as coming into view"`.
- [ ] **Step 2: Run them.** Expected: FAIL for defects 1 to 6; defects 7 to 9 pass already (they are pins) unless
  the config breaks 7: then report it, and leave the numbers to Task 18.
- [ ] **Step 3: Fix** defects 1 to 6, 10 and 11, and change the one expectation of `mapOrders.units.test.ts`.
- [ ] **Step 4: Run them, then the checks, the race and the career, the new features off, the map with teams off,
  the guard.** Expected: PASS; every diff empty (nothing here changes play); the guard gains one line of
  `src/ui/map/mapOrders.units.test.ts`.
- [ ] **Step 5: Commit.**

  ```bash
  git add src/state/mapSave.ts src/map/actions.ts src/map/units.ts src/ui/map/mapOrders.ts src/ui/map/mapYear.ts \
    src/ui/map/rivalBeats.ts src/config.design.ts src/sim/mapPilots.ts docs/map-career-rules.md \
    src/ui/map/mapOrders.units.test.ts src/state/mapSave.order.test.ts src/map/actions.kind.test.ts \
    src/map/units.grid.test.ts src/map/config.gates.test.ts src/map/project.upkeep.test.ts \
    src/ai/map/mapLayer.hires.test.ts src/ui/map/mapOrders.words.test.ts src/ui/map/mapYear.words.test.ts \
    src/ui/map/rivalBeats.words.test.ts
  git commit -m "fix: eleven deferred defects of the dev teams build: a save's teams in order, a hire's kind, walks off the grid, three lines of words, and five pins the tuning leans on"
  ```

### Task 16: Measure, before the tuning

**Files:**
- Modify: `docs/map-career-rules.md` (the tuning log: a new heading, "Measured before the tuning")

**Interfaces:**
- Consumes: `npm run sim:map` with `games=`, `seed=`, `pilots=0`, `pilot=<name>` (Task 6) and `set=`.
- Produces: the readings Task 18 starts from. No code.

**The runs,** one process at a time, nothing else on the machine but the build in the other checkout, and never
beside a browser check (the lock). Seed 1, 1,000 careers each:

```bash
npm run -s sim:map -- games=1000 seed=1 pilots=0                                                          # everything on
npm run -s sim:map -- games=1000 seed=1 pilots=0 set=map.reach.teamPresence=0 set=map.cpu.teamGround=0    # Part A off
npm run -s sim:map -- games=1000 seed=1 pilots=0 set=map.buyout.perYear=0                                 # buyouts off
npm run -s sim:map -- games=1000 seed=1 pilot=neverHires                                                  # the seventh line
npm run -s sim:map -- games=1000 seed=1 pilot=buyer                                                       # the buy pilot's row
```

- [ ] **Step 1: Run the five,** each output kept outside the repository.
- [ ] **Step 2: Log them** under "Measured before the tuning": for each run its Targets block; for the first, the
  teams' block, the users teams won and the Buyouts block; the seventh line and the buy pilot's row, each marked as
  a reading on 1,000 careers (both are decided on 5,000); each baseline batch's seconds. In two sentences: what Part
  A moved and what buyouts moved, against the saved baseline's 29.0% wins, 36.0% early ends and 76.0% listings (100
  careers) and the provisional numbers' 26.6%, 30.5% and 77.9% (1,000).
- [ ] **Step 3: Commit.**

  ```bash
  git add docs/map-career-rules.md
  git commit -m "docs: the map simulator's readings with ground and buyouts in play, before the tuning"
  ```

### Task 17: The one whole-branch review, and its fix wave

**Files:**
- Modify: whatever the review's Critical and Important findings name, each with a new test file beside its module
  (`<module>.review.test.ts`); the ledger records every finding.

**Interfaces:**
- Consumes: `git diff adc1d46..HEAD` on `map-career`, with Tasks 1 to 15 in one tree (Task 16 is measured in the
  side checkout while this task runs and writes only a log, so the table does not make this task wait for it); this
  plan's Review Focus and the last plan's; rulings 31 to 52.
- Produces: the branch reviewed once, and one commit of fixes.

**The review** (decision 13, ruling G3). This is the only task in which reviewers are dispatched. It covers
everything since the dev teams' work began at `adc1d46`: the last build's Tasks 1 to 12 (its Task 10's browser run,
the provisional numbers of `34663f7` and the team marks of `c5dfa8d` were never reviewed), and this plan's Tasks 1
to 15. The controller splits it by lens, each reviewer given the diff's files for its lens, the rulings, and the
rule on `src/engine/resolveTurn.ts`:
1. **Rules and determinism:** `src/map`, `src/ai/map`. Each ruling 31 to 52 against the code; purity; replay; every
   roll's key; the fog rule; users equal the tiles' sum on every path of `endYear`.
2. **The save and the store:** `src/state`. Both migrations; a resume at every point of a year; the record's
   checks; what a refused save does.
3. **Words and panels:** `src/ui`, `src/ui/map`. Every string a player reads against the rules on words; each
   block reason against `actionBlocker`; a bought rival on every screen; nothing told that the fog hides.
4. **The simulator and the scripts:** `src/sim`, `scripts`. Each pilot against rulings 29, 38 and 50; the report's
   arithmetic; the browser runs against what they claim to check.
5. **The ten Review Focus classes** of this plan and the last, each tried by hand against the build.

Findings are graded Critical, Important or Minor, each with a file, a line and a way to show it.

**The fix wave: one.** Every Critical and Important finding is fixed, test first, in one commit. A Minor is fixed
only if it is a line or two; the rest are named in the ledger as left. There is no second review: the checks
decide. **Stop,** and the controller goes to the owner, for a finding whose fix would change a rule (a ruling's
text) and not only the code.

- [ ] **Step 1: The review,** by lens; the findings into the ledger, graded.
- [ ] **Step 2: The failing tests** for every Critical and Important finding.
- [ ] **Step 3: The fixes.**
- [ ] **Step 4: The checks, the race and the career, the new features off, the map with teams off, the guard, and
  the whole browser run** under the lock. If a fix changed how the shipped game plays, take "The full-career
  seeds", and say so in the report: Task 16's readings that it touches are made again before Task 18 starts.
- [ ] **Step 5: Commit,** staged by path.

  ```bash
  git commit -m "fix: the whole-branch review's findings: <what was wrong, in a clause each>"
  ```

### Task 18: Tune

**Files:**
- Modify: `src/config.ts` (`MAP_CAREER.map` only), `docs/map-career-rules.md` (the tuning log); and each only if
  the tuning moves the number it pins: `src/map/config.units.test.ts` (its list of changed `units` numbers),
  `src/state/mapStore.fullCareer.test.ts` (the two seeds and their comments), `src/ui/map/mapHelp.test.ts` ("3
  hexes"), `src/sim/mapReport.test.ts` ("starts with 2 branches")

**Interfaces:**
- Consumes: `npm run sim:map` with `games=`, `seed=`, `pilots=0`, `pilot=<name>`, `set=` and `strict=1`; Task 16's
  readings; the review's fixes.
- Produces: the tuned `MAP_CAREER.map`, and the log of every trial.

**The rules of the tuning.** Numbers only, in `MAP_CAREER.map`: `MAP_CAREER` without `map` must still equal
`CAREER`, and `MAP_DESIGN` does not move. A rule changes only with the owner (A1). **Eight logged trials a lever
group, then stop:** a target that still fails after eight trials on its group is reported to the controller, with
those runs, and the tuning does not go on to another group's numbers to rescue it. **Stop and ask the owner** before
a rival style at 0 `maxTeams`, and before any change that is not a number.

**Each trial:** one `npm run -s sim:map -- games=1000 seed=1 … set=<path>=<value>`, one or two numbers at a time,
run alone. With `pilots=0` it is the baseline bot's batch (seven to eight minutes here); with `pilot=<name>` that
batch and one pilot's (about a quarter of an hour). Its Targets block and the numbers it set go in the tuning log:
an adopted change under "Numbers changed" (start, now, why), a rejected one under "What was tried and did not
work". `set=` takes the whole path from the config's root, `map.` first.

**The lever groups, in this order:**
1. **The teams' ground, against the seventh target** (the never-hires pilot wins 0.4 to 0.8 of the baseline bot's
   share): `map.reach.teamPresence`, `map.cpu.teamGround`, `map.units.devTeam.upkeepSalaryYears`,
   `map.baseline.teamRunway`. Trials with `pilot=neverHires`. The line is a ratio of two win shares, so on 1,000
   careers it is a reading: it is held on the 5,000 careers of Task 19. One of the eight trials is at
   `teamPresence` 1, a team as strong as a branch, so that the report to the owner can say what the ratio is there
   if the band is out of reach.
2. **Buyouts, against "no style wins more than 40%", "the leader of 2010 wins in less than 60%" and the buy
   pilot's row:** `map.buyout.premium`, `map.buyout.floorSalaryYears`, `map.buyout.weakRatio`, `map.buyout.base`,
   `map.buyout.botBidAt`. Read the Buyouts block of Task 16 first: if nobody bids, the price is too dear or nobody
   is weakened, and no target can say so. Trials with `pilots=0` for the two targets and `pilot=buyer` for the row.
   **Then one full run with the pilots,** `npm run -s sim:map -- seed=1` (eight batches, about an hour), logged:
   its sixth and seventh lines and its loophole table. The saved baseline read "Poaches every year" at 39.0% against
   29.0% on 100 careers: read that row here on 1,000.
3. **The market's window, on seeds 1 and 100001:** `map.market.newUsersScale`, `map.offices.openSalaryYears`,
   `map.offices.rentSalaryYears`. Targets: the bot wins 15 to 35%, goes public in 40 to 80%, ends early in 10 to
   30%, on both seeds. The provisional numbers passed early ends on one seed and listings on the other, with a
   window 0.1 to 0.16 wide. **Then one more full run with the pilots,** logged the same way.
4. **The stand-in's spike, only if needed.** If, after groups 1 to 3, the range of `newUsersScale` that passes both
   the early-end and the listing bands on both seeds is still narrower than about 0.3, numbers alone will not hold
   five seeds. The remedy the last build's scout measured is a change to how the baseline bot decides: a team's
   hire and a branch's opening weighed together against one runway. That is code, not a number, and it changes the
   simulator's stand-in, not a rule of the game: **stop and report the window's width on both seeds**; it is built
   only on the controller's word, test first, in its own commit, and the trials of group 3 are then made again.

**To the owner, if numbers alone fail** (the controller takes it): the seventh band, with the ratio at
`teamPresence` 1; one of the early-end and listing bands, or the spike's change to the stand-in; a style at no
teams.

**Measured again, once, after group 1** (Part A changes both; a scratch script outside the repository, on 60
careers of the tuned numbers): the company-years with a disband followed by a hire within two years, and the teams
that walk back three times or more onto a tile they stood on before. The last build read 77 of 143 and 10 of 1,263.
Logged; not a target.

**After each adopted change:** the checks. `src/map/config.units.test.ts`'s list gains a line for each tuned
`units` number; `src/map/config.gates.test.ts` (Task 15) must still hold; "The full-career seeds" is taken if
`src/state/mapStore.fullCareer.test.ts` fails on its seeds; an expectation that pins a tuned number in words
follows its number, and the tuning log names the edit. Before the commit: the race and the career, the new features
off and the map with teams off, each with a `set=` for every number this task changed, back to its value at
`<BASE>` (the log lists them, as "Provisional numbers" lists its nine).

- [ ] **Step 1: Read Task 16's log,** and the review's note on which readings were made again.
- [ ] **Step 2: Tune groups 1 to 3 in order,** a trial at a time, each logged, with the full run after group 2 and
  after group 3; adopt into `MAP_CAREER.map` only. Stop where the rules above say stop.
- [ ] **Step 3: The checks and the three comparisons,** with this task's `set=`s.
- [ ] **Step 4: Commit,** with each of the four older test files only if this task changed it.

  ```bash
  git add src/config.ts docs/map-career-rules.md
  # and, only when changed: src/map/config.units.test.ts src/state/mapStore.fullCareer.test.ts
  #   src/ui/map/mapHelp.test.ts src/sim/mapReport.test.ts
  git commit -m "config: the map career tuned with ground and buyouts in play: <the targets that pass on seeds 1 and 100001, and what is left to the final batches>"
  ```

### Task 19: Done when

**Files:**
- Modify: `docs/map-career-rules.md` (the tuning log: "The five batches", "What the balance rests on"),
  `docs/superpowers/plans/2026-11-30-map-career.md` (C3, Phase 4c: its tasks ticked)

**Interfaces:**
- Consumes: everything. Nothing else runs on the machine: no browser check, no `npm test`, the side checkout idle.
- Produces: the outputs the owner is shown, and the log's last sections.

Run in this order, with each output kept outside the repository:

```bash
npx tsc -b && npx eslint . --max-warnings=0 && npm test
git diff --stat --diff-filter=a <BASE> -- ':(glob)src/**/*.test.ts'
# The race and the career, the new features off and the map with teams off, as The checks give them, with Task 18's set=s.
# The browser, under the lock, as The checks give it: ten runs in map-career-check.
# Last, alone on the machine: four processes at once on this 4-core machine.
OUT=<a folder outside the repository>
strict() { npm run -s sim:map -- strict=1 seed="$1" > "$OUT/sim-map-$1.txt"; echo "seed $1: exit $?" >> "$OUT/sim-map-exits.txt"; }
( strict 1; strict 130001 ) &
( strict 100001 ) &
( strict 110001 ) &
( strict 120001 ) &
wait
cat "$OUT/sim-map-exits.txt"
```

Then the 5,000 careers from seed 200001. One process, `npm run -s sim:map -- games=5000 seed=200001`, would take
about five hours here (eight batches of 5,000). In its place, as the last build's ruling U5 allows: four processes
at once, each of 1,250 consecutive seeds (`seed=200001`, `201251`, `202501` and `203751`, each with `games=1250`).
They are the same 5,000 careers, since a career depends on its seed alone (`runMapBatch`). No one report then covers
them, so the flags and the seventh target are worked out by the simulator's own functions on the union: a scratch
script outside the repository plays the eight batches on its seeds in each process (`runMapBatch` with each pilot,
as `scripts/sim.ts` does) and keeps the careers; a last step joins the four, batch by batch in seed order, and
writes `formatMapReport` and `checkMapTargets` of the union to `sim-map-5000.txt`. No verdict is taken from a
quarter's own report, nor from shares averaged by hand.

Budget about four hours for the simulator: a strict run of eight batches takes about an hour, and each of the four
quarters about an hour and a half.

**Done when:**
- No type error, no lint output, every test passes, both golden tests included.
- The guard lists only the files the Global Constraints name, each changed only as said there.
- The three comparisons print nothing.
- Every browser check exits 0.
- `sim-map-exits.txt` holds five lines, each "exit 0": on each of seeds 1, 100001, 110001, 120001 and 130001, at
  1,000 careers with the pilots, the six targets that count for `strict=1` pass. The seventh line is printed in
  each and logged, PASS or FAIL, and is not held there.
- On the 5,000 careers from seed 200001 no pilot is flagged, the buy pilot among them, and the seventh line reads
  PASS: the never-hires band is held here, and only here.
- The tuning log holds every trial, the five batches' Targets blocks, the 5,000 careers' loophole table and seventh
  line, and what the balance rests on.

A batch that fails is not tuned again here: **stop** and report which, with its file. The controller decides
whether Task 18 opens again.

- [ ] **Step 1: Run the commands above,** in order.
- [ ] **Step 2: Write the log's last sections** and tick Phase 4c's tasks in the spec.
- [ ] **Step 3: Commit.**

  ```bash
  git add docs/map-career-rules.md docs/superpowers/plans/2026-11-30-map-career.md
  git commit -m "docs: the map career's balance with ground and buyouts: five seed batches pass six targets; on 5,000 careers the never-hires band holds and no pilot is flagged"
  ```

Then the owner's own check, on the preview link (desktop, Career):
- **After the polish:** zoom in until a van is plainly a van; the Orders panel says "$12.5K a year".
- **After Part A:** hire a team, walk it beyond your office's reach and end the years until your product has
  launched: the report says "Dev teams won you N users", the ground takes your colour, and the City panel says
  your team gives you presence there. Walk on: the users stay, and thin out.
- **After Part B:** once a rival is weakened, open "Buy out a rival", read the price, the chance and its reasons,
  and bid. On a yes the rival gives no more orders, the year's report lists what you took over, the Rivals tab and
  the timeline say "bought by you", and a newcomer takes the seat two years later.
