# Map Career Phase 4 Implementation Plan: the map career, playable

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or
> superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** The owner plays a whole map career, 1990 to 2038, on a desktop browser, and wants to play a second. On a
desktop that can draw the map, "Career" opens it: the player chooses a home city on the fogged map, then plays each
year with orders and a plan, watches the rivals move, reads the year's report and ends on the career's end screen.
"Classic career" keeps today's career with its 3D office and market. Phones and machines without WebGL 2 keep today's
career in 2D. The Quick race does not change.

**Architecture:** Three layers, each tested on its own. **Rules** (`src/map/home.ts`): the home choice is part of the
setup, an optional `home` given to `createMapCareer` and held by `MapCareerRecord`; absent, the generator's home is
used, so the simulator, its pilots and every golden test stay as they are. **State** (`src/state/`): `mapStore.ts`
plays the career (choose a home, orders at once, End, the rivals one at a time, the year's end, the next year opened)
and saves after every step through `mapSave.ts` to IndexedDB; the rivals play in a Web Worker through `mapRivals.ts`,
falling back to the main thread, with the worker's pure half in `src/ai/map/worker.ts`. **Screens** (`src/ui/map/`):
view models in `.ts` files with tests, React panels beside them, and `MapCareerScreen.tsx`, which holds Phase 3's
`MapWorldView` and reuses the career's resource bar, planning panel, report, timeline, tour and end screen. The map
career's screen is loaded lazily, so the race and phones never fetch it. `scripts/map-career-check.mjs` plays it in
headless Chromium.

**Tech Stack:** TypeScript 5.9 (strict), React 19, zustand's vanilla store, three 0.187.0 (through Phase 3's map world
only), IndexedDB and Web Workers through the browser's own APIs, Vitest 4 in node, Vite 7, Playwright's pre-installed
Chromium. No new dependency.

**Spec:** `docs/superpowers/plans/2026-11-30-map-career.md`: A1 (with the owner's decisions 5 to 9 of 3 Dec 2026), A2,
Part B (B1, B2, B5 to B9, B14 to B17 above all), C1, C2 and Phase 4 in C3 (Tasks 1 to 6, Task 5b and the "Classic
career" line under Task 4). Phase 3's plan and ledger (`docs/superpowers/plans/2026-12-03-map-career-phase-3*.md`): its
Shared contract, and the five items its ledger carries into this plan. `docs/map-career-rules.md` records the rules as
Phases 1 and 2 settled them.

## Global Constraints

- **Branch `map-career`.** One commit per task, message `area: sentence` as in `git log`, ending with the attribution
  lines your session's instructions give. Never merge into `main`, never deploy; pushing the branch is for the session
  that runs this plan (A1, decision 9). Stage files by path: never `git add -A` or `git add .`.
- **Never read `src/engine/resolveTurn.ts` whole** (the repo's `CLAUDE.md`): search it, or read only the lines you
  need. This phase has no reason to open it.
- **The Quick race and today's career do not change.** `src/sim/raceGolden.test.ts`, `src/sim/careerGolden.test.ts`
  and the career's black-box tests pass after every task, unedited. No existing test file is edited: new behaviour
  gets new test files, so `git diff --stat --diff-filter=a b0d38b0 -- ':(glob)src/**/*.test.ts'` prints nothing. `npm
  run sim` and `npm run sim:career` print the reports in `docs/superpowers/plans/2026-11-30-map-career-phase-1-baseline/`
  (timings aside), and `npm run sim:map -- games=100` the one Task 1 saves (the home choice moves no pilot).
- **Existing files touched, each so that it does exactly what it did when the new part is not used:**
  `src/map/setup.ts`, `types.ts`, `replay.ts`, `index.ts` (an optional home); `src/config.ts`, `src/config.design.ts`
  (one block); `src/scene/mapScene.ts` (an optional career id); `src/ui/viewModel.ts` (an optional projection);
  `src/ui/careerTour.ts` (two more targets); `src/ui/components/PlanningPanel.tsx`, `QuarterReport.tsx`,
  `YearSummary.tsx`, `HowToPlay.tsx` (one optional prop each); `src/ui/screens/EndScreen.tsx` (its body split into an
  exported view); `src/world/mountWorld.ts`, `src/world/map/mountMapWorld.ts` (one shared guard);
  `src/ui/screens/NewGameScreen.tsx`, `src/App.tsx`, `src/main.tsx` (routing); `vite.config.ts` (one chunk rule, so
  the game never loads the map lab's entry). `scripts/office-check.mjs` changes two
  selectors only: on a desktop, today's career is now "Classic career" (A1, decision 6). `startCareer` clicks "Classic
  career" when the Mode group has it, else "Career" (runs 10 and 11 start it with WebGL off, where there is no
  "Classic career"); the resume button is "Resume your classic career (1990)".
  `GameScreen.tsx`, `gameStore.ts`, `careerSave.ts` and `World.ts` are not touched.
- **`src/map/` and `src/ai/map/` stay pure** (`src/map/boundary.test.ts`): no React, DOM, worker globals, three,
  zustand, clock or `Math.random`. The worker's entry, the only file that touches `self`, is `src/state/rivalWorker.ts`.
- **The world's fence** (`src/world/boundary.test.ts`) holds: nothing under `src/world` imports the game. The page
  talks to the map only through `MapWorldView`'s props.
- **Numbers.** Every number of the rules is in `MAP_CAREER.map` (this phase adds `map.homeChoice`), with the same
  values in `MAP_DESIGN`. Screen timings (a rival's beat, the worker's patience) are UI constants beside their code,
  as `PLAY_TICK_MS` is.
- **Desktop browsers only** (A1, decisions 4.4 and 8): the map career is laid out for 1024 × 768 and up (`DESKTOP_QUERY`
  admits 1024 px); no phone layout work. Phones keep today's 2D career, as they do now.
- **Words.** Original look, names and words. Plain language in anything a player reads, in years: never "turn" or
  "quarter" on a map career screen (the button is "End 1990", as in the career). No AI model names in code, comments
  or docs. Block reasons come from `actionBlocker`, word for word.
- **Code style.** Module scope does no work. `react-refresh/only-export-components`: components and helpers in separate
  files; logic in `.ts` files with tests (Vitest runs `src/**/*.test.ts` in node). TypeScript: `erasableSyntaxOnly`,
  `verbatimModuleSyntax`, `noUnusedLocals`, `noUnusedParameters`; ESLint with `--max-warnings=0`.
- **Browsers:** Playwright's Chromium is installed (`createRequire(import.meta.url)("playwright")`). Never install
  browsers. Kill every server you start.

### The checks

Run after every task, before its commit:

```bash
npx tsc -b && npx eslint . --max-warnings=0 && npm test
```

Expected: no type errors, no lint output, every test passes (3,558 tests in 179 files at e3fa153, about 95 s on this
machine). Two slow tests can time out under heavy load only: run them again alone before suspecting the change.

**Today's career in the browser.** Tasks 6 and 7 touch components and routing that today's career renders, so after
each, `npx vite build`, then `node scripts/career-check.mjs --no-build` (the career in 2D, WebGL off) and `node
scripts/office-check.mjs --no-build` (its 3D office and market) both exit 0. Before Task 7 changes its selectors,
`office-check.mjs` reaches the career through "Career", which Task 7 first makes the map career on a desktop: run it
after Task 6 as it stands, and after Task 7 as Task 7 leaves it.

## Review Focus

1. **The rivals' turns cut short.** A reload, a "Save and leave" or a crash while the rivals move, or a worker that
   errs or never answers. Expect a save after each rival, a resume that continues at the next mover and ends the year
   exactly as an unbroken one, and a late reply after leaving that changes nothing. Pinned in Task 2 (`"a worker that
   does not answer in time is dropped, and the turn is played here"`), Task 4 (`"a reload in the middle of the rivals'
   turns ends the year as an unbroken one does"`, `"a rival's reply that comes after leave changes nothing"`) and
   Task 8, run 3.
2. **Fog leaks through words.** A panel, a rival's beat or the year's report naming a city the player has not seen,
   a rival's office there, or users on tiles out of view. Pinned in Task 5 (`"a city the player has not seen is only
   unexplored ground"`, `"a rival's office shows only in a city the player has seen"`) and Task 6 (`"a rival's office
   in a city the player has not seen gives no line"`, `"users won near a city the player has not seen are counted
   under Elsewhere"`).
3. **The home choice at its edges.** A seed with one city to choose; a rival's home or the Incumbent's branch city
   asked of the rules; a click on a tile with no city or an unexplored tile; the simulator's pilots, which must keep
   the generator's home. While choosing, no city but those offered is ever in view (cities stand at least
   `cities.minSpacing` 5 apart, the view reaches 3 round each city offered), so the screen has no rival's home or city
   too far to click. Pinned in Task 1 (`"a seed with no free city near still offers the generator's home"`, `"a home
   that is not offered is refused"`, `"the preview shows no city but those offered"`, and the map simulator's
   baseline, diffed in Done when) and Task 5 (`"a tile that is not a city offered says why"`).
4. **A save that cannot be used or written.** An older version, a record of another shape, a browser that refuses
   IndexedDB (private windows), a write that fails, writes that race. Pinned in Task 3 (`"a save from another version
   is refused"`, `"writes go one at a time and the last one wins"`, `"a failed write is told and the next one still
   goes"`), Task 4 (`"a browser that refuses to save: the game goes on, and says so"`) and Task 7 (`"a refused save is
   removed, and is a note, not a button"`).
5. **Two games on one page.** On a desktop: the map career, the classic career and the race reached from one first
   screen; a reload while the map career is in play beside a lone classic save; an office world and a map world
   mounted in turn; a new career on the same seed and size. Pinned in Task 6 (`"a new career on the same seed and size
   is another run"`), Task 7 (`"Career is the map career on a desktop that can draw it, today's career elsewhere"`, `"a
   map career in play on reload reopens it, ahead of a lone classic save"`, `"a map world mounted while an office world
   is up takes it down, and the other way round"`) and Task 8, runs 5 to 7.

## Departures from the build plan, for the owner

1. **Who may be chosen as a home.** B3 draws each startup's home from cities that are not a consumer metro and at
   least 6 hexes from every other home. Decision 7, as the owner worded it, offers "the other free cities within a few
   hexes, never a rival's home or the Incumbent's branch city". This plan follows the owner's words: a consumer metro,
   or a city 5 hexes from a rival's home, may be chosen. **Why:** measured on `MAP_CAREER` over seeds 1 to 300 with a
   radius of 8, B3's stricter rule leaves 26% of games with a single city to choose; the owner's rule leaves 9%. B3's
   rule still binds the generator's draw, so the city a pilot keeps is as fair as before. One line in `home.ts` makes
   it B3's rule if the owner prefers; two expectations of `home.test.ts` change with it (the `free` filter of the
   first test, which then also drops consumer metros and cities under 6 hexes from a rival's home, and the count of 9
   in `"a rival's home and the Incumbent's branch cities are never offered"`).
2. **What the player saw while choosing stays seen, and that is a balance change.** B5 opens the game with every tile
   within 4 hexes of a company's offices seen. A player who chose a home keeps the choice's view (3 hexes round each
   city offered) as seen too: it would be strange to forget cities just looked at. But it gives the player what no
   rival has: 1990 opens with up to three other cities already seen (the cities not chosen), so the player can open a
   branch in 1990 without scouting first. Rivals, who see only 4 hexes round their HQ, cannot: cities stand at least 5
   apart, so on every seed no rival, and no player without this rule, has a city to open in 1990. The rivals' fog does
   not change, and a game without a choice (the simulator) opens exactly as B5 says. Task 1 builds it; if the owner
   says no, one line goes and its test expects the plain opening fog, and Task 8's run 2 changes with it: a scout in
   1990, the office opened in 1991.
3. **The save holds more than B16's five fields:** beside `{ version, setup, seed, actions, state }` it keeps the chosen
   `home`, the plan being edited, the last report and whether it is open, and the career's milestones, as
   `careerSave.ts` does for today's career, so a reload lands where the player was.
4. **`worker.ts` is split.** C1 puts the worker in `src/ai/map/worker.ts`. That file keeps the worker's pure half (the
   request, the reply, the answer); the three lines that listen on the worker's `self` live in
   `src/state/rivalWorker.ts`, so `src/ai/map/` stays pure as its fence demands.
5. **The rivals' moves are told, not animated, until Phase 5.** B17 has the rivals' turns animate together: offices
   opening, campaigns pulsing, a poached person leaving. This phase tells each rival's move in lines, one rival every
   900 ms, and swaps the board to the state after its move (Decision 7), with "Skip" and reduced motion as B17 asks.
   The animations go to Phase 5, with the office screen.

This went to the owner with the phase's short plan. **The owner approved Phase 4 on 3 Dec 2026, and kept Departures 1 and 2 as written**: any free city near the random start may be chosen as home, and what was seen while choosing stays seen.

## Decisions the build plan leaves open

1. **The home choice in the rules.** `createMapCareer(setup, seed, config, home?)`; `MapCareerRecord.home?`. Absent, the
   generator's home, so every existing caller, golden test and pilot is unchanged. Present, it must be one of the
   candidates, or `createMapCareer` throws.
2. **The candidates and the view** (`map.homeChoice`: `radius 8 · most 4 · viewRadius 3`). The generator's home for the
   player first, then every other city within 8 hexes of it that is no company's home and not one of the Incumbent's
   branch cities, nearest first, the lower id on a tie, at most 4 in all. Before the choice the player has no office;
   its fog is in view within 3 hexes of each candidate and unexplored elsewhere. The map world frames the whole map, so
   the patches read as "a few hexes round the start". Measured (seeds 1 to 300, `MAP_CAREER`): one city to choose 9%,
   two 42%, three 35%, four 13%.
3. **The rivals run one request per rival.** The store asks the runner for one rival's whole turn at a time and saves
   after each, so a reload resumes at the next mover (B16). A rival's turn takes about 2 ms in node (1,000 careers in
   about six minutes), so the worker is there for the rule of C4, not for speed.
4. **Settings are sent once, at End.** The plan is edited as the career's draft; End sends one `settings` action built
   from it, then `endTurn`. The draft is saved with every order, so a reload keeps it.
5. **Which orders ask first.** Every order that costs money, gives up equity or cannot be undone asks the player to
   confirm (open, close, campaign, poach, raise, go public); scouting does not (B2).
6. **What the player hears of the rivals' moves:** public facts only (B5). A raise and its amount; going public; an
   office opened or closed and a campaign, in a city the player has seen; a poach that took or tried to take one of the
   player's people. Never a scout, never a move in an unseen city, never a poach between rivals. A rival with none of
   these "made no move you could see".
7. **The rivals' turns play together, one rival at a time,** 900 ms each, its lines in a strip over the map and the map
   showing the board after its move; "Skip" shows the end at once; reduced motion shows it at once. The year's report
   opens once they have played. The panels stay readable meanwhile; orders and End wait.
8. **The map career's own panels; the career's where they fit.** The resource bar, the timeline, the status line, the
   event banner, the planning panel (its raise, go-public and poach rows left out, since those are orders here), the
   report, the end screen, the tour and How to play are the career's. The planning panel's projection is the map's
   `projectYear`, through a new optional argument of `planningView`, and its team counts the people who work this
   year (the head count less those off work, B6).
9. **The menu on a desktop that can draw the map:** "Quick race", "Career" (preselected) and "Classic career". Resume
   buttons: "Resume your career (1997)" for the map career, "Resume your classic career (2004)" for today's career.
   Elsewhere the first screen is as it is today.
10. **A reload reopens the map career** if one was in play (a flag in `localStorage`), even beside a lone classic save,
    which `gameStore` would otherwise reopen.
11. **A map save this build refuses** is removed, and the first screen says so in one line, as B16 asks.
12. **A crash in the map career** forgets its save and its flag, as a crash forgets the career's save today: the flag
    at once, the save marked and removed on the next load (the crash screen reloads the page at once).
13. **The career's identity in the map's `runId`:** the store mints a number per career started or resumed;
    `mapSceneFor` takes it as an optional `career`, so a new career on the same seed and size is framed anew and its
    selection cleared (Phase 3's ledger).
14. **One shared world guard** in `src/world/core/oneWorld.ts`, used by both mounts (Phase 3's ledger).
15. **No new sounds** and no 3D office screen in this phase (Phase 5).

## File structure

```text
src/config.ts, src/config.design.ts   + map.homeChoice in MapRules, MAP_CAREER and MAP_DESIGN                 (Task 1)
src/map/home.ts                       HomeChoice, homeChoiceOf, homePreview, choiceView                       (new, Task 1)
src/map/setup.ts, types.ts, replay.ts, index.ts   createMapCareer's home; MapCareerRecord.home; exports       (Task 1)
docs/map-career-rules.md              ruling 30 (the home choice) and the new numbers                         (Task 1)
docs/superpowers/plans/2026-12-03-map-career-phase-4-baseline/sim-map.txt   the map simulator before Phase 4 (Task 1)
src/ai/map/worker.ts                  RivalRequest, RivalReply, answerRival                                   (new, Task 2)
src/state/rivalWorker.ts              the worker's entry: self.onmessage → answerRival                        (new, Task 2)
src/state/mapRivals.ts                WorkerLike, RivalRunner, createRivalRunner, mainThreadRunner            (new, Task 2)
src/state/mapSave.ts                  MapSave, MapSaveStore, memorySaveStore, indexedDbSaveStore, parseMapSave,
                                      mapPointOf, createMapSaver, MAP_PLAYING_KEY, MAP_FORGET_KEY             (new, Task 3)
src/state/mapDraft.ts                 workingCompany, draftFor, refitDraft, settingsOf                        (new, Task 4)
src/state/mapStore.ts                 MapGame, RivalBeat, createMapStore                                      (new, Task 4)
src/ui/viewModel.ts                   planningView(game, draft, config, projection?)                          (Task 5)
src/ui/map/mapPlan.ts                 mapPlanningView                                                         (new, Task 5)
src/ui/map/mapOrders.ts               OrderOption, OrdersView, ordersView                                     (new, Task 5)
src/ui/map/mapCity.ts                 CityView, TileView, tileView, rivalOfficesView                          (new, Task 5)
src/ui/map/homeChoice.ts              HomeOption, HomeChoiceView, homeChoiceView                              (new, Task 5)
src/ui/map/cityWords.ts               cityTypeName, bonusWords, marketWords: the map career's shared words    (new, Task 5)
src/ui/map/testBoard.ts               board, tileAt, cityName: the views' tests' shared board                 (new, Task 5)
src/ui/components/PlanningPanel.tsx   + mapOrders prop                                                        (Task 5)
src/ui/map/OrdersPanel.tsx, CityPanel.tsx, HomeChoicePanel.tsx, RivalOffices.tsx                              (new, Task 5)
src/scene/mapScene.ts                 MapSceneInput.career                                                    (Task 6)
src/ui/map/mapYear.ts                 MapYearView, mapYearView                                                (new, Task 6)
src/ui/map/rivalBeats.ts              beatLines                                                               (new, Task 6)
src/ui/map/mapTour.ts, mapHelp.ts     MAP_TOUR_KEY, mapTourSteps; mapHelp                                     (new, Task 6)
src/ui/careerTour.ts                  TourTarget + "map" | "orders"; TourStepId + "city" | "office"           (Task 6)
src/ui/components/QuarterReport.tsx, YearSummary.tsx, HowToPlay.tsx   + extra / sections props               (Task 6)
src/ui/screens/EndScreen.tsx          EndView split out of EndScreen                                          (Task 6)
src/state/useMap.ts                   the app's map store: IndexedDB, the worker, the flag                    (new, Task 6)
src/ui/map/MapCareerScreen.tsx, MapCityLabels.tsx, MapYearLines.tsx, RivalMoves.tsx, mapProbe.ts             (new, Task 6)
src/world/core/oneWorld.ts            takeOverWorld, holdWorld, releaseWorld                                  (new, Task 7)
src/world/mountWorld.ts, src/world/map/mountMapWorld.ts   use oneWorld                                        (Task 7)
src/ui/menu.ts                        onceProbe, mapCareerHere, MenuMode, menuModes, startTarget, resumeButtons (new, Task 7)
src/state/mapPlay.ts                  MapIntent (Task 6); MapPlay, createMapPlay, refreshMapPoint             (Task 7)
src/ui/useMapPlay.ts                  appMapPlay and its hook                                                 (new, Task 7)
src/App.tsx, src/main.tsx, src/ui/screens/NewGameScreen.tsx   routing                                         (Task 7)
scripts/office-check.mjs              two selectors: "Classic career"                                         (Task 7)
vite.config.ts                        the map world's modules out of the map lab's entry chunk                (Task 7)
scripts/map-career-check.mjs          the browser check; README.md its row                                    (new, Task 8)
```

Each new `.ts` module has a test file beside it, except `rivalWorker.ts`, `useMap.ts` and `useMapPlay.ts` (browser
wiring; Task 8 proves them), `mapProbe.ts` (Task 8 drives it) and `testBoard.ts` (a test fixture). New tests of touched modules go in new files:
`src/map/setup.home.test.ts`, `src/scene/mapScene.career.test.ts`, `src/ui/viewModel.projection.test.ts`,
`src/world/core/oneWorld.test.ts`, `src/world/oneWorld.mounts.test.ts`, `src/world/interaction/Interaction.rings.test.ts`.

## Shared contract

Names that cross tasks. Each task uses them exactly as written.

```ts
// ── src/config.ts ──────────────────────────────────────────────────────────────────── Task 1
// MapRules gains: readonly homeChoice: { readonly radius: number; readonly most: number; readonly viewRadius: number };
// MAP_CAREER.map.homeChoice and MAP_DESIGN.homeChoice: { radius: 8, most: 4, viewRadius: 3 }

// ── src/map/home.ts ────────────────────────────────────────────────────────────────── Task 1
export interface HomeChoice {
  readonly generated: number;               // the city the generator gives the player: a pilot's home
  readonly candidates: readonly number[];   // city ids: `generated` first, then the others nearest first, lower id on a tie
}
/** The cities the player may choose for its HQ. Throws unless seat 0 is a startup. */
export const homeChoiceOf: (setup: GameSetup, seed: number, config?: MapCareerConfig) => HomeChoice;
/** The tiles the player sees while choosing: within `homeChoice.viewRadius` of each candidate, ascending. */
export const choiceView: (state: MapCareerState, choice: HomeChoice, config?: MapCareerConfig) => TileIndex[];
/** The map before the choice: the opening state with the player's HQ taken away and its fog in view on choiceView only. */
export const homePreview: (setup: GameSetup, seed: number, config?: MapCareerConfig) => { state: MapCareerState; choice: HomeChoice };
// src/map/setup.ts: createMapCareer(setup, seed, config = MAP_CAREER, home?: number) — home absent: unchanged;
//   present: the player's HQ there, its fog the opening fog with choiceView raised to at least seen (1);
//   not a candidate: throws "That city cannot be your home."
// src/map/types.ts: MapCareerRecord gains `readonly home?: number;` (absent: the generator's); replayMapCareer passes it.

// ── src/ai/map/worker.ts ───────────────────────────────────────────────────────────── Task 2
export interface RivalRequest { readonly id: number; readonly state: MapCareerState; readonly companyId: CompanyId; readonly seed: number }
export type RivalReply = { readonly id: number; readonly turn: MapTurn } | { readonly id: number; readonly error: string };
/** One rival's whole turn, as takeRivalTurn plays it; never throws: a turn that cannot be played is an error reply. */
export const answerRival: (request: RivalRequest, config?: MapCareerConfig) => RivalReply;

// ── src/state/mapRivals.ts ─────────────────────────────────────────────────────────── Task 2
export const WORKER_PATIENCE_MS = 5_000;
export interface WorkerLike {
  postMessage(message: RivalRequest): void;
  onmessage: ((event: { readonly data: RivalReply }) => void) | null;
  onerror: ((event: unknown) => void) | null;
  terminate(): void;
}
export interface RivalRunner {
  /** One rival's whole turn on `state`: in the worker while it answers, else here. Rejects only if it fails here too. */
  play(state: MapCareerState, companyId: CompanyId, seed: number): Promise<MapTurn>;
  where(): "worker" | "main";
  /** Spawn the worker now if none was spawned yet; plays later need not wait for it to boot. */
  warm(): void;
  /** How long each play took, in ms, oldest first. */
  timings(): readonly number[];
  dispose(): void;
}
/** `spawn` returns null, or throws, where no worker can be had. */
export const createRivalRunner: (spawn: () => WorkerLike | null, config?: MapCareerConfig) => RivalRunner;
export const mainThreadRunner: (config?: MapCareerConfig) => RivalRunner;

// ── src/state/mapSave.ts ───────────────────────────────────────────────────────────── Task 3
export const MAP_SAVE_VERSION = 1;
export const MAP_DB = "startupworld";
export const MAP_DB_STORE = "mapCareer";
export const MAP_SAVE_ID = "current";
/** Where the browser remembers that a map career is in play, for a reload (localStorage). */
export const MAP_PLAYING_KEY = "startupworld:map:playing";
/** Set by the crash screen: the map save is to be removed on the next load (localStorage). */
export const MAP_FORGET_KEY = "startupworld:map:forget";
export interface MapSave {
  readonly version: number;
  readonly setup: GameSetup;
  readonly seed: number;
  readonly home: number;
  readonly actions: readonly (readonly (readonly MapAction[])[])[];   // by year, then company id; this year's so far
  readonly state: MapCareerState;
  readonly draft: Plan;
  readonly lastLog: MapYearLog | null;
  readonly reportOpen: boolean;
  readonly milestones: CareerRecord;
}
export interface MapSaveStore { read(): Promise<unknown>; write(save: MapSave): Promise<void>; remove(): Promise<void> }
/** Structured clones in and out, as IndexedDB keeps them. `fail` makes the next writes reject. */
export const memorySaveStore: () => MapSaveStore & { peek(): unknown; fail(on: boolean): void };
/** null where the browser has no IndexedDB; a store whose calls reject where it refuses to open one. */
export const indexedDbSaveStore: (factory?: IDBFactory | null) => MapSaveStore | null;
/** The save, or null for another version or a shape this build cannot play. */
export const parseMapSave: (value: unknown, config?: MapCareerConfig) => MapSave | null;
export interface MapPoint { readonly turn: number; readonly over: boolean }   // as gameStore's CareerPoint
export const mapPointOf: (state: MapCareerState) => MapPoint;
export interface MapSaver {
  save(save: MapSave): void;          // queued; writes go one at a time, and only the latest waiting one is written
  saved(): Promise<void>;             // every save asked for so far is written or has failed
  remove(): Promise<void>;            // after the writes before it; a save after it is written after it
}
export const createMapSaver: (store: MapSaveStore, onError?: (error: unknown) => void) => MapSaver;

// ── src/state/mapDraft.ts ──────────────────────────────────────────────────────────── Task 4
/** The player as the plan sees it this year: its head count less the people off work (offWork). */
export const workingCompany: (state: MapCareerState, config?: MapCareerConfig) => Company;
export const draftFor: (state: MapCareerState, config?: MapCareerConfig) => Plan;           // defaultPlan(workingCompany)
export const refitDraft: (draft: Plan, state: MapCareerState, config?: MapCareerConfig) => Plan;  // split refitted to the people left
export const settingsOf: (draft: Plan) => MapAction;                                         // { kind: "settings", …the five fields }

// ── src/state/mapStore.ts ──────────────────────────────────────────────────────────── Task 4
export type MapPhase = "off" | "choosing" | "planning" | "rivals";
export interface RivalBeat {
  readonly companyId: CompanyId;
  readonly actions: readonly MapAction[];
  readonly events: readonly MapEvent[];
  readonly state: MapCareerState;          // the board after this rival's move
}
export interface MapGame {
  readonly phase: MapPhase;
  readonly career: number;                 // this career's identity: a new number per start and per resume
  readonly seed: number | null;
  readonly setup: GameSetup | null;
  readonly choice: HomeChoice | null;      // while choosing
  readonly state: MapCareerState | null;   // while choosing, the preview
  readonly home: number | null;
  readonly actions: MapSave["actions"];
  readonly draft: Plan | null;
  readonly lastLog: MapYearLog | null;
  readonly reportOpen: boolean;
  readonly beats: readonly RivalBeat[];    // this year's rivals, in the order they moved
  readonly milestones: CareerRecord;
  readonly over: boolean;                  // the player is out for good, or the career has ended
  readonly unsaved: boolean;               // a save failed: the game goes on, unsaved
  readonly failure: Error | null;
  start(name: string, seed: number): void;
  chooseHome(cityId: number): void;
  /** Take an order now. null when taken; else the rules' reason, and nothing changes. */
  act(action: MapAction): string | null;
  setDraft(patch: Partial<Plan>): void;
  /** End: the settings and endTurn, each rival in turn, the year's end, the next year opened, the report open. */
  playYear(): Promise<void>;
  /** Load the save and play on, finishing a year the rivals were in the middle of. false: no save it can play. */
  resume(): Promise<boolean>;
  closeReport(): void;
  openReport(): void;
  saved(): Promise<void>;
  leave(): Promise<void>;                  // the save kept, the flag cleared, phase "off"
  abandon(): Promise<void>;                // the save removed, the flag cleared, phase "off"
}
export interface MapStoreDeps {
  readonly saves: MapSaveStore | null;
  readonly rivals: RivalRunner;
  readonly flag: Pick<StorageLike, "setItem" | "removeItem"> | null;
  readonly config?: MapCareerConfig;
}
export const createMapStore: (deps: MapStoreDeps) => StoreApi<MapGame>;

// ── src/ui/viewModel.ts ────────────────────────────────────────────────────────────── Task 5
// planningView(game, draft, config, projection?: Projection): the given projection read instead of projectTurn's.

// ── src/ui/map/*.ts ────────────────────────────────────────────────────────────────── Tasks 5 and 6
export const mapPlanningView: (state: MapCareerState, draft: Plan, config?: MapCareerConfig) => PlanningView;
export interface OrderOption {
  readonly key: string;                    // "open:3", "close:3", "campaign:3", "scout:417", "poach:2", "raise:20", "list"
  readonly action: MapAction;
  readonly label: string;                  // "Open an office in Larkfield"
  readonly detail: string;                 // its cost and what it does, in a line
  readonly blocked: string | null;         // actionBlocker's words, or null
  readonly confirm: string | null;         // the question asked first; null for a free order
}
export interface OrdersView {
  readonly left: number;
  readonly budget: number;
  readonly here: readonly OrderOption[];   // for the selected tile: scout, and open, close and campaign for a city on it
  readonly funding: readonly OrderOption[];   // raise 10, 20, 30%; go public
  readonly poach: readonly OrderOption[];  // one per rival still in the game
  readonly taken: readonly string[];       // this year's orders so far, in words
  readonly cash: { readonly projected: number; readonly warning: string | null };
}
export const ordersView: (state: MapCareerState, draft: Plan, tile: number | null, config?: MapCareerConfig) => OrdersView;
export interface CityView {
  readonly id: number; readonly name: string; readonly type: string; readonly bonus: string; readonly market: string;
  readonly privateHires: number;           // private candidates a year for an office here
  readonly rent: number;                   // a branch's rent a year here
  readonly offices: readonly { readonly name: string; readonly hq: boolean; readonly you: boolean }[];
  readonly yourShare: number | null;       // your users ÷ all users in view within demand.radius; null with none there
}
export interface TileView { readonly ground: string; readonly fog: 0 | 1 | 2; readonly city: CityView | null; readonly yourUsers: number }
export const tileView: (state: MapCareerState, tile: number, config?: MapCareerConfig) => TileView;
export const rivalOfficesView: (state: MapCareerState) => readonly { readonly id: CompanyId; readonly name: string; readonly cities: readonly string[] }[];
export interface HomeOption { readonly cityId: number; readonly tile: number; readonly name: string; readonly type: string; readonly bonus: string; readonly market: string; readonly privateHires: number }
export interface HomeChoiceView { readonly options: readonly HomeOption[]; readonly picked: HomeOption | null; readonly note: string | null }
export const homeChoiceView: (preview: MapCareerState, choice: HomeChoice, tile: number | null, config?: MapCareerConfig) => HomeChoiceView;
export interface MapYearView {
  readonly offices: readonly string[];     // "You opened an office in Larkfield."
  readonly byCity: readonly { readonly name: string; readonly won: number; readonly lost: number }[];
  readonly unserved: number; readonly privateHires: number; readonly rent: number; readonly compute: number; readonly orders: number;
}
export const mapYearView: (after: MapCareerState, log: MapYearLog) => MapYearView;
export const beatLines: (beat: RivalBeat) => readonly string[];
export const MAP_TOUR_KEY = "startupworld:map-tour:v1";
export const mapTourSteps: (config: MapCareerConfig) => readonly TourStep[];
export const mapHelp: (config: MapCareerConfig) => readonly HelpSection[];

// ── src/scene/mapScene.ts ──────────────────────────────────────────────────────────── Task 6
// MapSceneInput gains `readonly career?: number`; runId is `${seed}:${w}x${h}` without it, `${seed}:${w}x${h}:${career}` with it.

// ── src/world/core/oneWorld.ts ─────────────────────────────────────────────────────── Task 7
export const SECOND_WORLD: string;   // mountWorld.ts's words, moved here
/** Take down the world that is alive, if one is, with SECOND_WORLD as a warning. */
export const takeOverWorld: () => void;
/** This teardown's world is the one alive now. */
export const holdWorld: (teardown: () => void) => void;
/** This teardown's world is gone: forget it if it is the one alive. */
export const releaseWorld: (teardown: () => void) => void;

// ── src/ui/menu.ts, src/state/mapPlay.ts, src/ui/useMapPlay.ts ─────────────────────── Task 7
/** The answer asked once, on the first call, and kept: later calls return it without probing again. */
export const onceProbe: (canDraw: () => boolean, desktop: () => boolean) => () => boolean;
// menu.ts: canDrawOffice() && matchMedia(DESKTOP_QUERY).matches, never throws; probes WebGL on its first call only
export const mapCareerHere: () => boolean;   // onceProbe(() => canDrawOffice(), () => matchMedia(DESKTOP_QUERY).matches)
export type MenuMode = "race" | "career" | "classic";
export const menuModes: (mapCareer: boolean) => readonly SegmentedOption<MenuMode>[];
export const startTarget: (mode: MenuMode, mapCareer: boolean) => "race" | "career" | "map";
export interface ResumeButton { readonly key: "race" | "career" | "map"; readonly label: string }
export const resumeButtons: (input: { readonly mapCareer: boolean; readonly race: number | null; readonly career: CareerPoint | null;
  readonly map: MapPoint | null; readonly config: CareerGameConfig }) => readonly ResumeButton[];
export type MapIntent = { readonly kind: "new"; readonly name: string; readonly seed: number } | { readonly kind: "resume" };
export interface MapPlay {
  readonly intent: MapIntent | null;       // non-null: the map career's screen is up
  readonly point: MapPoint | null;         // the map save the first screen can offer
  readonly refused: boolean;               // a map save was refused and removed; stays true until open
  open(intent: MapIntent): void;
  close(point: MapPoint | null): void;
  setSaved(point: MapPoint | null, refused: boolean): void;
}
export const createMapPlay: (flag: Pick<StorageLike, "getItem"> | null, canMap: boolean) => StoreApi<MapPlay>;
/** Read the map save for the first screen: its point, or, for a save this build refuses, removed and told. */
export const refreshMapPoint: (play: StoreApi<MapPlay>, saves: MapSaveStore | null,
  flag: Pick<StorageLike, "getItem" | "removeItem"> | null) => Promise<void>;   // flag: for MAP_FORGET_KEY
// src/ui/useMapPlay.ts: export const appMapPlay: () => StoreApi<MapPlay>, made on its first call (no work at module
//   scope, no WebGL context on import) from createMapPlay(browserStorage(), mapCareerHere()) and kept; export const
//   useMapPlay (a selector hook on appMapPlay(), as useGame). Every reader of "can this machine play the map career"
//   (appMapPlay, App, NewGameScreen) asks mapCareerHere(), so the machine is probed once a page.
```

---

### Task 1: The home choice in the rules (`src/map/home.ts`)

**Files:**
- Create: `src/map/home.ts`, `src/map/home.test.ts`, `src/map/setup.home.test.ts`,
  `docs/superpowers/plans/2026-12-03-map-career-phase-4-baseline/sim-map.txt`
- Modify: `src/config.ts`, `src/config.design.ts`, `src/map/setup.ts`, `src/map/types.ts`, `src/map/replay.ts`,
  `src/map/index.ts`, `docs/map-career-rules.md`

**Interfaces:**
- Consumes: `generateMap`, `incumbentBranchCities` (`generate.ts`); `tileDistance`, `tilesWithin` (`hex.ts`);
  `revealed` (`fog.ts`); `buildMapState`, `createMapCareer` (`setup.ts`). Tests: `MAP_TEST`, `withMap`,
  `playYear` (`src/map/testKit.ts`), `FOUR_SEATS` (`src/engine/testKit.ts`), `mapViewFor`, `replayMapCareer`.
- Produces: `map.homeChoice`; `HomeChoice`, `homeChoiceOf`, `choiceView`, `homePreview`; `createMapCareer`'s `home`;
  `MapCareerRecord.home`.

**The rules.** The player is seat 0, the first startup, so its generator home is `homes[1]` of `generateMap`. A city is
free when it is not in `homes` and not in `incumbentBranchCities(cities, homes[0], width, config)`. `candidates` is
`[homes[1], ...free cities within homeChoice.radius of homes[1]'s tile, by distance then id]`, cut to `homeChoice.most`.
`homePreview`: `createMapCareer(setup, seed, config)` with company 0's offices removed, its `tileUsers` row as it is
(a startup starts with none), and its fog 2 on `choiceView` and 0 elsewhere. `createMapCareer` with `home`: the same
offices as without, company 0's HQ moved to `home`, built through `buildMapState`; then company 0's fog is
`revealed(fog, choiceView(…), 1)` (Departure 2).

- [ ] **Step 1: Save the map simulator's report before any change.**

  ```bash
  mkdir -p docs/superpowers/plans/2026-12-03-map-career-phase-4-baseline
  npm run -s sim:map -- games=100 > docs/superpowers/plans/2026-12-03-map-career-phase-4-baseline/sim-map.txt
  ```

- [ ] **Step 2: Write `src/map/home.test.ts`.** `SEEDS` is 1 to 200; every call on `MAP_TEST`.

  ```ts
  it("offers the generator's home first, then free cities within the radius, nearest first, at most four", () => {
    for (const seed of SEEDS) {
      const { cities, homes, grid } = generateMap(seed, MAP_TEST);
      const mine = homes[1] as number;
      const branches = incumbentBranchCities(cities, homes[0] as number, grid.width, MAP_TEST);
      const { generated, candidates } = homeChoiceOf(FOUR_SEATS, seed, MAP_TEST);
      expect(generated).toBe(mine);
      expect(candidates[0]).toBe(mine);
      expect(candidates.length).toBeLessThanOrEqual(4);
      const from = (id: number): number => tileDistance((cities[mine] as City).tile, (cities[id] as City).tile, grid.width);
      const free = cities.filter((c) => c.id !== mine && !homes.includes(c.id) && !branches.includes(c.id) && from(c.id) <= 8);
      const others = candidates.slice(1);
      for (const id of others) expect(free.map((c) => c.id)).toContain(id);
      expect(others).toEqual(free.map((c) => c.id).sort((a, b) => from(a) - from(b) || a - b).slice(0, 3));
    }
  });

  it("a seed with no free city near still offers the generator's home", () => {
    const config = withMap({ homeChoice: { radius: 0 } });
    for (const seed of [1, 2, 3]) {
      const choice = homeChoiceOf(FOUR_SEATS, seed, config);
      expect(choice.candidates).toEqual([choice.generated]);
      expect(() => createMapCareer(FOUR_SEATS, seed, config, choice.generated)).not.toThrow();
    }
  });
  ```

  And these:
  - `"a rival's home and the Incumbent's branch cities are never offered, however near"`: with
    `withMap({ homeChoice: { radius: 99, most: 14 } })`, seed 1: `candidates` has 9 ids (14 cities less 4 homes less 2
    branch cities, the player's own home kept), none in `homes.slice(0, 1)`, `homes.slice(2)` or the branch cities.
  - `"the preview: no office of the player's, in view only round the cities offered"`: `const { state, choice } =
    homePreview(FOUR_SEATS, 1, MAP_TEST)`: no office has `companyId` 0; `fog[0][t]` is 2 for every `t` of
    `choiceView(state, choice, MAP_TEST)` and 0 elsewhere;
    `mapViewFor(state, 0).cities` holds every candidate; the other companies' offices, fog and tile users equal
    `createMapCareer(FOUR_SEATS, 1, MAP_TEST)`'s.
  - `"choiceView is every tile within viewRadius of a candidate, ascending, each once"`.
  - `"the preview shows no city but those offered"`: over `SEEDS` on `MAP_TEST` and seeds 1 to 300 on `MAP_CAREER`,
    the ids of `mapViewFor(homePreview(…).state, 0).cities` sorted equal `candidates` sorted.
  - `"the choice is the seed's: the same seed gives the same choice"` (two calls `toEqual`), and over `SEEDS` at least
    one other seed gives other candidates.
  - `"the choice's numbers"`: `MAP_CAREER.map.homeChoice` and `MAP_DESIGN.homeChoice` both `toEqual({ radius: 8, most:
    4, viewRadius: 3 })`.
- [ ] **Step 3: Write `src/map/setup.home.test.ts`.**

  ```ts
  it("a home that is not offered is refused", () => {
    const { homes, cities, grid } = generateMap(1, MAP_TEST);
    const offered = homeChoiceOf(FOUR_SEATS, 1, MAP_TEST).candidates;
    const branch = incumbentBranchCities(cities, homes[0] as number, grid.width, MAP_TEST)[0] as number;
    for (const home of [homes[0] as number, homes[2] as number, homes[3] as number, branch, -1, 99]) {
      expect(offered).not.toContain(home);
      expect(() => createMapCareer(FOUR_SEATS, 1, MAP_TEST, home)).toThrow("That city cannot be your home.");
    }
  });
  ```

  And these:
  - `"without a home, nothing changes"`: `createMapCareer(FOUR_SEATS, seed, MAP_TEST)` equals the same call with
    `undefined` as the fourth argument, seeds 1 to 20.
  - `"the generator's home, chosen, differs only in what the player saw while choosing"`: with `home =
    generated`, every field but `map.fog[0]` equals the call without; `fog[0][t]` is `Math.max(without[t], view.has(t) ?
    1 : 0)` for every tile.
  - `"another city moves the HQ, the reach and the view, and leaves the generator's home empty"`: the first seed of
    1 to 200 with two candidates, `home = candidates[1]`: company 0 has one office, an HQ in `home`; no office stands in
    `generated`; every tile within `reach.hqRadius` of `home`'s tile has `fog[0]` 2; the rivals' offices and fog equal
    the call without a home.
  - `"a record holds the home and replays to it"`: that seed and home, two years from `playYear(state, {}, seed,
    MAP_TEST)` (seed and config given: `playYear`'s seed defaults to 1);
    `replayMapCareer({ setup: FOUR_SEATS, seed, home, years: [[null, null, null, null], [null, null, null, null]] },
    MAP_TEST).state` equals the state after the second `playYear`.
- [ ] **Step 4: Run them.** `npx vitest run src/map/home.test.ts src/map/setup.home.test.ts`. Expected: FAIL (no module
  `./home`; `createMapCareer` takes no home).
- [ ] **Step 5: Implement** `map.homeChoice` (`MapRules`, `MAP_CAREER`, `MAP_DESIGN`, same values), `src/map/home.ts`
  with a file comment in `generate.ts`'s manner, the fourth argument of `createMapCareer`, `MapCareerRecord.home`,
  `replayMapCareer` passing `record.home`, and the exports in `index.ts`. In `docs/map-career-rules.md`: ruling 30 (the
  home choice: who is offered, the view, what stays seen, absent means the generator's) and a row for each of the
  three numbers under "Numbers added to B18", the count in its first line raised to ten.
- [ ] **Step 6: Run them, then the checks, then the map simulator against Step 1.** Expected: PASS; then

  ```bash
  diff <(npm run -s sim:map -- games=100 | sed -E 's/ +[0-9]+\.[0-9]s/ Xs/g') \
       <(sed -E 's/ +[0-9]+\.[0-9]s/ Xs/g' docs/superpowers/plans/2026-12-03-map-career-phase-4-baseline/sim-map.txt)
  ```

  prints nothing.
- [ ] **Step 7: Commit.**

  ```bash
  git add src/config.ts src/config.design.ts src/map/home.ts src/map/home.test.ts src/map/setup.home.test.ts \
    src/map/setup.ts src/map/types.ts src/map/replay.ts src/map/index.ts docs/map-career-rules.md \
    docs/superpowers/plans/2026-12-03-map-career-phase-4-baseline/sim-map.txt
  git commit -m "map: the player chooses a home from the free cities near the generator's, held by the setup and the record"
  ```

### Task 2: The rivals off the main thread (`worker.ts`, `mapRivals.ts`)

**Files:**
- Create: `src/ai/map/worker.ts`, `src/ai/map/worker.test.ts`, `src/state/rivalWorker.ts`, `src/state/mapRivals.ts`,
  `src/state/mapRivals.test.ts`

**Interfaces:**
- Consumes: `takeRivalTurn`, `MapTurn` (`src/ai/map/takeTurn.ts`); `MAP_CAREER`. Tests: `createMapCareer`,
  `startYear`, `applyAction`, `newGameSetup` (`src/ai/names.ts`), `CAREER_PITCHES`.
- Produces: `RivalRequest`, `RivalReply`, `answerRival`; `WORKER_PATIENCE_MS`, `WorkerLike`, `RivalRunner`,
  `createRivalRunner`, `mainThreadRunner`.

**How it runs.** `answerRival` wraps `takeRivalTurn(request.state, request.companyId, request.seed, config)` in a
try/catch: a thrown error becomes `{ id, error: message }`. `rivalWorker.ts` is the whole worker:
`self.onmessage = (event) => self.postMessage(answerRival(event.data))`, typed through a local `WorkerScope` interface
(no `lib: WebWorker` change). `createRivalRunner(spawn)` spawns once, at `warm()` or the first `play`, whichever
comes first (the store warms it when a home is chosen and on resume, so the first entry of `timings` holds no
worker boot); each request gets the
next `id`; a reply is matched by `id`. Any of these drops the worker for good (`terminate()`), and the turn asked and
every later one is played by `takeRivalTurn` here: `spawn` returns null or throws; `onerror`; an error reply; no reply
within `WORKER_PATIENCE_MS` (`setTimeout`, cleared on reply). `timings` uses `performance.now()`. `mainThreadRunner` is
`createRivalRunner(() => null, config)`.

The test fixture `opening()`: `createMapCareer(newGameSetup(1, "Check Co", "human", CAREER_PITCHES), 1, MAP_CAREER)`,
opened with `startYear`, the player's `endTurn` applied; `rivals` is its `map.turnOrder.slice(1)`. The fake worker:
`postMessage(m)` queues `answerRival(structuredClone(m))`, answered on a microtask through `onmessage({ data:
structuredClone(reply) })`.

- [ ] **Step 1: Write the tests.**

  ```ts
  // src/state/mapRivals.test.ts
  it("a worker and the main thread give the same turn", async () => {
    const worker = createRivalRunner(() => fakeWorker());
    const here = mainThreadRunner();
    let a = opening();
    let b = opening();
    for (const id of rivals) {
      const there = await worker.play(a, id, 1);
      const local = await here.play(b, id, 1);
      expect(there).toEqual(local);
      expect(there).toEqual(takeRivalTurn(b, id, 1, MAP_CAREER));
      a = there.state;
      b = local.state;
    }
    expect(worker.where()).toBe("worker");
    expect(here.where()).toBe("main");
  });

  it("a worker that does not answer in time is dropped, and the turn is played here", async () => {
    vi.useFakeTimers();
    const silent = fakeWorker({ answers: false });
    const runner = createRivalRunner(() => silent);
    const id = rivals[0] as number;
    const turn = runner.play(opening(), id, 1);
    await vi.advanceTimersByTimeAsync(WORKER_PATIENCE_MS);
    expect(await turn).toEqual(takeRivalTurn(opening(), id, 1, MAP_CAREER));
    expect(silent.terminated).toBe(true);
    expect(runner.where()).toBe("main");
    vi.useRealTimers();
  });
  ```

  `mapRivals.test.ts` also: `"no worker: the main thread plays"` (`spawn` returns null; `spawn` throws: both play,
  `where()` `"main"`); `"a worker that errs is dropped for that turn and every later one"` (`onerror` fired after the
  first request: that turn and the next come from here, the worker terminated, `spawn` called once); `"an error reply
  is played here"`; `"replies are matched by their id"` (a fake that answers two requests in reverse order);
  `"dispose terminates the worker"`; `"timings has one entry per play"`; `"warm spawns once, before any play"`
  (`warm()` twice, then a play: `spawn` called once, at the first `warm`). `src/ai/map/worker.test.ts`: `"answerRival
  plays the rival's whole turn"` (`turn` equals `takeRivalTurn`'s); `"a turn that cannot be played is an error reply,
  never thrown"` (the player's seat: `{ id, error: "takeRivalTurn plays a computer seat." }`); `"a request survives a
  structured clone"` (`structuredClone(request)` equals it, typed arrays included, and its answer equals the
  original's).
- [ ] **Step 2: Run them.** `npx vitest run src/ai/map/worker.test.ts src/state/mapRivals.test.ts`. Expected: FAIL (no
  modules).
- [ ] **Step 3: Implement** the three files as above, each with a file comment saying where it runs and why.
- [ ] **Step 4: Run them, then the checks.** Expected: PASS; `src/map/boundary.test.ts` still passes.
- [ ] **Step 5: Commit.**

  ```bash
  git add src/ai/map/worker.ts src/ai/map/worker.test.ts src/state/rivalWorker.ts src/state/mapRivals.ts src/state/mapRivals.test.ts
  git commit -m "state: the rivals' turns in a worker, played on the main thread when the worker fails, errs or is silent"
  ```

### Task 3: The save (`mapSave.ts`)

**Files:**
- Create: `src/state/mapSave.ts`, `src/state/mapSave.test.ts`

**Interfaces:**
- Consumes: `isGame`, `isPlan`, `isRecord`, `isTurnLog` (`src/state/shape.ts`); `isCareerRecord`
  (`src/state/careerRecord.ts`); `PLAYER_ID`; types only from `src/map` (`import type`: this module is in the first
  screen's bundle, Task 7, and must not pull in the map's rules). Tests: `createMapCareer`, `startYear`,
  `newGameSetup`, `CAREER_PITCHES`, `MAP_CAREER`.
- Produces: everything under `mapSave.ts` in the Shared contract.

**The shape check.** `parseMapSave` returns null unless: `version === MAP_SAVE_VERSION`; `seed` and `home` are whole
numbers; `setup.seats` has four entries; `isGame(state, config)`; `state.map` has a `grid` whose `terrain` is a
`Uint8Array` and `demand` a `Float64Array` of `width × height`, and `fog` and `tileUsers` with one `Uint8Array` and one
`Uint32Array` of that length per company; `actions` is an array of arrays; `isPlan(draft)`;
`isCareerRecord(milestones, 4)`. A `lastLog` whose `career` fails `isTurnLog` is dropped (null, `reportOpen` false); the
game is kept. `mapPointOf`: `{ turn, over }` with `over` when `state.outcome` is set or the player is out, and the turn
then the one it ended in, as `careerPoint` in `gameStore.ts` does. `indexedDbSaveStore`: opens `MAP_DB` version 1,
creating `MAP_DB_STORE` on upgrade; `read` gets `MAP_SAVE_ID` (undefined → null); `write` puts the save under that key
(structured clone keeps the typed arrays); every failure rejects. `createMapSaver`: one write in flight; a save asked
while one is in flight waits, and a newer one replaces it; a failed write goes to `onError` and the queue goes on.

The fixture `saveOf(state)`: the opening state of seed 1 (`newGameSetup(1, "Check Co", "human", CAREER_PITCHES)`, the
generator's home), opened, with the draft `defaultPlan(state.companies[0])`, empty milestones and one empty year of
actions.

- [ ] **Step 1: Write `src/state/mapSave.test.ts`.**

  ```ts
  it("a save from another version is refused", async () => {
    const store = memorySaveStore();
    await store.write({ ...saveOf(opening()), version: MAP_SAVE_VERSION + 1 });
    expect(parseMapSave(await store.read())).toBeNull();
    await store.write(saveOf(opening()));
    expect(parseMapSave(await store.read())).toEqual(saveOf(opening()));
  });

  it("writes go one at a time and the last one wins", async () => {
    // memorySaveStore whose writes wait for a credit: release() grants one, used by the write in flight or kept for the
    // next, so two release() calls in a row let two writes through even before the saver starts the second.
    const store = slowStore();
    const saver = createMapSaver(store);
    const [a, b, c] = [1, 2, 3].map((seed) => ({ ...saveOf(opening()), seed }));
    saver.save(a as MapSave);
    saver.save(b as MapSave);
    saver.save(c as MapSave);
    expect(store.inFlight()).toBe(1);
    store.release();
    store.release();
    await saver.saved();
    expect(store.written().map((save) => save.seed)).toEqual([1, 3]);
    expect((await store.read()) as MapSave).toMatchObject({ seed: 3 });
  });
  ```

  And these:
  - `"a save read back is the save, typed arrays included"`: through `memorySaveStore`, `parseMapSave` gives a value
    `toEqual` the original, its `state.map.fog[0]` a `Uint8Array`.
  - `"a save that is not a map career is refused"`: each of: no `map`; `terrain` a plain array; three companies;
    `fog` one row short; `home` 1.5; `draft` missing; `null`; `"text"`.
  - `"a report that cannot be shown is dropped, the game kept"`: `lastLog: { career: {}, map: {} }`, `reportOpen:
    true` → the parsed save has `lastLog` null and `reportOpen` false.
  - `"a failed write is told and the next one still goes"`: `store.fail(true)`, save a → `onError` called once; then
    `fail(false)`, save b → written.
  - `"remove waits for the writes before it, and a save after it is written"`.
  - `"no IndexedDB: no store"`: `indexedDbSaveStore(null)` is null.
  - `"where a career stands"`: `mapPointOf` of the opening is `{ turn: 1, over: false }`; with the player's `out` set
    (turn 9), `{ turn: 9, over: true }`.
- [ ] **Step 2: Run it.** `npx vitest run src/state/mapSave.test.ts`. Expected: FAIL (no module `./mapSave`).
- [ ] **Step 3: Implement** `src/state/mapSave.ts` as above, its file comment in `careerSave.ts`'s manner.
- [ ] **Step 4: Run it, then the checks.** Expected: PASS.
- [ ] **Step 5: Commit.**

  ```bash
  git add src/state/mapSave.ts src/state/mapSave.test.ts
  git commit -m "state: the map career's save in IndexedDB, refused when another version made it, written one at a time"
  ```

### Task 4: The store (`mapDraft.ts`, `mapStore.ts`)

**Files:**
- Create: `src/state/mapDraft.ts`, `src/state/mapDraft.test.ts`, `src/state/mapStore.ts`, `src/state/mapStore.test.ts`

**Interfaces:**
- Consumes: Tasks 1 to 3; `startYear`, `applyAction`, `actionBlocker`, `endYear`, `offWork` (`src/map`);
  `newGameSetup`, `CAREER_PITCHES`; `defaultPlan`; `refitAllocation`; `milestonesOf`, `CareerRecord`; `StorageLike`
  (`gameStore.ts`); `PLAYER_ID`. Tests: `replayMapCareer`, `memorySaveStore`, `mainThreadRunner`.
- Produces: `mapDraft.ts` and `mapStore.ts` in the Shared contract.

**How a career plays** (`config` defaults to `MAP_CAREER`):
- `start(name, seed)`: `setup = newGameSetup(seed, name, "human", CAREER_PITCHES)`; `homePreview` gives `state` and
  `choice`; phase `"choosing"`; `career` + 1; nothing saved, no flag (a reload while choosing lands on the first screen).
- `chooseHome(cityId)`: `createMapCareer(setup, seed, config, cityId)`, then `startYear`; `home`; `actions` one empty
  list per company for the year; `draft = draftFor(state)`; phase `"planning"`; saved; the flag set
  (`flag.setItem(MAP_PLAYING_KEY, "1")`); `rivals.warm()`.
- `act(action)` in `"planning"` only: `actionBlocker(state, PLAYER_ID, action, config)`; a reason is returned and
  nothing changes; else `applyAction`, the action appended to this year's player list, `draft = refitDraft(draft,
  state)`, saved, null returned. `settings` and `endTurn` are refused here with "Use End to end the year." (End
  sends them).
- `playYear()`: from `"planning"`: `settingsOf(draft)` and `{ kind: "endTurn" }` applied and recorded; phase
  `"rivals"`, `beats` []; saved. Then, while `turnOrder[mover]` is a rival: `await rivals.play(state, id, seed)`, its
  actions recorded, a beat appended, saved. Then `endYear`; `milestones` grown by `milestonesOf(before, log.career,
  after)`; `over` when the outcome is set or the player is out; unless over, `startYear` and a new empty year in `actions`; `draft =
  draftFor(state)`; `lastLog`, `reportOpen` true, phase `"planning"`; saved. Every `await` is followed by a check that
  the store's `career` is still the one it started with: if not, the reply is dropped (Review Focus 1).
- `resume()`: `parseMapSave(await saves.read())`; null (no save, one refused, `saves` null, a read that rejects) →
  the flag removed, phase `"off"`, false: a reload must not reopen an empty map. Else `rivals.warm()`, the save's fields, `career` + 1, the flag set, and
  phase `"planning"`, unless the year is open with a rival to move, or every mover done: then it plays the rest of the
  year as `playYear` does from its second step, and returns true once that is done.
- `leave()`: `await saved()`, the flag removed, phase `"off"` with everything else cleared and `career` + 1, so late
  replies drop. `abandon()`: the same, after `saver.remove()`.
- Saves go through `createMapSaver(saves, () => set({ unsaved: true }))`; with `saves` null, `unsaved` is true from the
  start. A rule that throws sets `failure` (the screen throws it, as `GameScreen` does).

The fixtures: `fresh(rivals = mainThreadRunner())` makes a store on a new `memorySaveStore()` with a stub flag;
`chosen(store)` starts "Check Co" on seed 1 and chooses `choice.candidates[0]`. `held(after)` is a runner that plays
`after` rivals, then returns a promise it never settles, and has `waiting: Promise<void>` that resolves when that
request is made; `deferred()` is a runner whose plays resolve when the test calls `release()`. Each counts its
`warm` calls.

- [ ] **Step 1: Write `src/state/mapDraft.test.ts`:** `"the working company is the head count less those off work"`
  (a branch opened: `headcount − 1`; a raise taken: one fewer again); `"the draft's split sums to the people who work"`;
  `"refitDraft keeps the split's shape for the people left"`; `"settingsOf sends the five settings"`.
- [ ] **Step 2: Write `src/state/mapStore.test.ts`.**

  ```ts
  it("a reload in the middle of the rivals' turns ends the year as an unbroken one does", async () => {
    const reference = chosen(fresh());
    await reference.getState().playYear();

    const saves = memorySaveStore();
    const runner = held(1);
    const first = createMapStore({ saves, rivals: runner, flag: null });
    chosen(first);
    void first.getState().playYear();
    await runner.waiting;
    await first.getState().saved();

    const second = createMapStore({ saves, rivals: mainThreadRunner(), flag: null });
    expect(await second.getState().resume()).toBe(true);
    expect(second.getState().state).toEqual(reference.getState().state);
    expect(second.getState().actions).toEqual(reference.getState().actions);
    expect(second.getState().lastLog).toEqual(reference.getState().lastLog);
  });

  it("a rival's reply that comes after leave changes nothing", async () => {
    const saves = memorySaveStore();
    const runner = deferred();
    const store = chosen(createMapStore({ saves, rivals: runner, flag: null }));
    const playing = store.getState().playYear();
    await store.getState().leave();
    const kept = parseMapSave(await saves.read());
    runner.release();
    await playing;
    await store.getState().saved();
    expect(store.getState().phase).toBe("off");
    expect(store.getState().state).toBeNull();
    expect(parseMapSave(await saves.read())).toEqual(kept);
  });
  ```

  And these:
  - `"start offers the choice: the preview, the cities, nothing saved"`: phase `"choosing"`, `choice.candidates[0]`
    is `choice.generated`, no office of seat 0 in `state`, the memory store empty.
  - `"choosing a home opens 1990 with the HQ there, and saves"`: phase `"planning"`, `state.turn` 1, `map.open`,
    company 0's one office an HQ in that city, the save's `home` that city, and `warm` called once on the runner (a `mainThreadRunner` wrapped to count it).
  - `"an order is taken at once, recorded and saved; one the rules refuse says why and changes nothing"`: a scout of a
    tile in range returns null, `actions[0][0]` is `[that scout]`, `ordersLeft[0]` one less, saved; a scout of a tile
    more than `fog.scoutRange` hexes from every office returns `actionBlocker`'s reason, and the state is the same
    object.
  - `"End plays the rivals in order and opens the next year with the report"`: after `playYear`, `beats` lists the
    rivals in `turnOrder` order with their actions; `state.turn` 2, `map.open`; `reportOpen` true; `lastLog.career`
    has four reports.
  - `"the record replays to the store's state"`: three years, each with one scout where one is allowed;
    `startYear(replayMapCareer({ setup, seed: 1, home, years: actions.slice(0, 3) }, MAP_CAREER).state, 1,
    MAP_CAREER).state` equals the store's `state`.
  - `"an order that takes a person off work refits the draft"`: an `openOffice` in a city it allows leaves the draft's
    split summing to `workingCompany(state).headcount − draft.layoffs`.
  - `"a browser that refuses to save: the game goes on, and says so"`: the memory store's `fail(true)` before an
    order: the order is taken, `unsaved` becomes true; with `saves: null`, `unsaved` is true and a year still plays.
  - `"leave keeps the save, abandon removes it, and both clear the flag"`.
  - `"a resume with no save it can play says false and clears the flag"`: an empty store, a save of version 2, and
    `saves: null`: each `false`, phase `"off"`, `flag.removeItem(MAP_PLAYING_KEY)` called.
  - `"a career over is resumed as over, with no year opened"`: a save whose player has `out` set: `over` true,
    `playYear` does nothing.
  - `"each start and each resume is a new career"`: `career` grows by one each time.
- [ ] **Step 3: Run them.** `npx vitest run src/state/mapDraft.test.ts src/state/mapStore.test.ts`. Expected: FAIL (no
  modules).
- [ ] **Step 4: Implement** `mapDraft.ts` and `mapStore.ts` as above; `mapStore.ts`'s file comment in `gameStore.ts`'s
  manner (the rules live in `src/map`; this file moves the career along, keeps it saved and records it).
- [ ] **Step 5: Run them, then the checks.** Expected: PASS.
- [ ] **Step 6: Commit.**

  ```bash
  git add src/state/mapDraft.ts src/state/mapDraft.test.ts src/state/mapStore.ts src/state/mapStore.test.ts
  git commit -m "state: the map career's store: the home chosen, orders at once, the rivals one by one, saved after each step"
  ```

### Task 5: The turn's panels (orders, the plan, the city, the home choice)

**Files:**
- Create: `src/ui/map/cityWords.ts`, `mapPlan.ts`, `mapOrders.ts`, `mapCity.ts`, `homeChoice.ts`, each with a test
  file; `src/ui/map/testBoard.ts` (the tests' shared board: `board()`, `tileAt(column)`, `cityName(id)`, used again
  by Task 6's tests); `src/ui/viewModel.projection.test.ts`; `src/ui/map/OrdersPanel.tsx`, `CityPanel.tsx`, `HomeChoicePanel.tsx`,
  `RivalOffices.tsx`
- Modify: `src/ui/viewModel.ts`, `src/ui/components/PlanningPanel.tsx`

**Interfaces:**
- Consumes: Tasks 1 and 4; `projectYear`, `actionBlocker`, `openingCost`, `campaignCost`, `branchRent`,
  `privateCandidates`, `orderBudget`, `mapViewFor`, `tileDistance`, `tilesWithin` (`src/map`); `planningView`,
  `PlanningView`; `money`, `percent` (`format.ts`); `rulesForTurn`. Tests: `handMap`, `opened`, `act`,
  `withMapCompany`, `MAP_TEST`, `refreshView` (`src/map`).
- Produces: `planningView`'s `projection`; `mapPlanningView`, `OrderOption`, `OrdersView`, `ordersView`, `CityView`,
  `TileView`, `tileView`, `rivalOfficesView`, `HomeOption`, `HomeChoiceView`, `homeChoiceView`; `cityWords.ts`'s
  `cityTypeName(type)` ("Consumer metro", "Tech valley", "Finance hub", "University town", "Power town", "Offshore
  talent hub"), `bonusWords(type, config)` (from `cityTypes[type]`: "Product work × 1.1 for a company with an office
  here", "No bonus: the largest market", …; a university town's research bonus does nothing until Phase 5, so its
  words say so: "Research × 1.25 for a company with an office here, once research comes in a later version") and `marketWords(type, config)` (demand 3 or more "the largest market", 1.5
  or more "a large market", 1 or more "a mid-sized market", else "a small market"); `PlanningPanel`'s `mapOrders`.

**The rules of the views.** Everything the player is told comes through `mapViewFor(state, 0)`: a city is shown only
when it is in `view.cities` or holds the player's own office; offices only from `view.offices`; users only from
`view.tileUsers`. `mapPlanningView(state, draft)` is `planningView(stateWith(workingCompany), draft, config,
projectYear(state, 0, draft, config))`. `ordersView`: `here` for a tile: `scout` always; for a seen city on it, `open`
(cost `openingCost`, detail with `branchRent` and "one person staffs it"), or, where the player has a branch, `close`
("refunds nothing; its person goes back to work next year"), and `campaign` where the player has an office (cost
`campaignCost`); `funding`: `raise` for each of `rules.raise.options` and `goPublic`; `poach` for each rival in the game;
`blocked` is `actionBlocker(state, 0, action, config)`; `confirm` names the cost ("Open an office in Larkfield for
$40K? It cannot be undone."), null for `scout`. `cash.projected` is `projectYear(state, 0, draft, config).cash`, its
warning below $0 "This plan ends the year at −$12K. Below $0 the company needs its one rescue." `taken` from the year
book's events: "Scouted round a tile", "Opened an office in Larkfield", …

`planningView`'s new argument: when given, it is the projection the view reads, and `projectTurn` is not called; absent,
nothing changes. `PlanningPanel`'s `mapOrders?: boolean`: true leaves out the raise row, the go-public row and the poach
row (they are orders in the map career); everything else as it is.

- [ ] **Step 1: Write `testBoard.ts`, then the tests.** The board (`board()`) is a `handMap` 36 × 25 on
  `MAP_TEST`, one row as in `src/scene/mapScene.test.ts`: city 0 a consumer metro at column 6 (the player's HQ), city
  1 a tech valley at 20 (never seen), city 2 a consumer metro at 30 (the Incumbent's HQ, seat 3), city 3 a finance hub
  at 9 (the Incumbent's branch); `refreshView` for seat 3; then `opened`.

  ```ts
  // mapCity.test.ts
  it("a city the player has not seen is only unexplored ground", () => {
    const view = tileView(board(), tileAt(20), MAP_TEST);
    expect(view.fog).toBe(0);
    expect(view.city).toBeNull();
    expect(view.ground).toBe("Not explored yet");
    expect(JSON.stringify(view)).not.toContain(board().map.cities[1]?.name);
  });

  it("a rival's office shows only in a city the player has seen", () => {
    expect(tileView(board(), tileAt(9), MAP_TEST).city?.offices).toEqual([{ name: "Nimbus", hq: false, you: false }]);
    expect(rivalOfficesView(board()).find((row) => row.id === 3)?.cities).toEqual([board().map.cities[3]?.name]);
  });
  ```

  And, each with its assertions:
  - `mapCity.test.ts`: `"a seen city's type, bonus, market, private hires and rent"` for city 3 (a finance hub:
    "Finance hub", bonus "Valuation × 1.1 for a company with an office here", "a large market", 0 private hires, rent
    `branchRent(state, 3)`); `"your share counts only the users in view"` (the Incumbent's users on a seen tile out of
    view leave `yourShare` as it was).
  - `mapOrders.test.ts`: `"each order's block is the rules' own words"` (for each option of each list, `blocked ===
    actionBlocker(…)`); `"opening costs grow with each branch, and the order says so"`; `"with cash at $0 every order
    with a cost is blocked with its reason, and scouting is not"` (`withMapCompany(state, 0, { cash: 0 })`);
    `"only orders that cost or cannot be undone ask first"`; `"a plan that ends below $0 warns"`; `"orders left and the
    year's budget"` (3 of 3 at the start; 2 of 3 after a scout).
  - `mapPlan.test.ts`: `"the projection is the map's"` (`view.projection` equals `projectYear(state, 0, draft,
    MAP_TEST)`); `"the team counts the people who work this year"` (one branch: `available` is `headcount − 1 −
    layoffs`).
  - `viewModel.projection.test.ts`: `"without a projection the view is as it was"` (the race's and the career's first
    year: `planningView(game, draft, config)` equals `planningView(game, draft, config, projectTurn(viewFor(game, 0),
    draft, config))`); `"a given projection is the one read"` (a projection with `cash: -5` gives the career's
    below-$0 warning).
  - `homeChoice.test.ts`: on `homePreview(FOUR_SEATS, seed, MAP_TEST)` for the first seed with three candidates:
    `"the options are the cities offered, in order, with their words"`; `"a city offered, selected, is picked"`;
    **(Review Focus 3)** `"a tile that is not a city offered says why"`: a seen tile with no city → `note` "Choose a
    city.", an unexplored tile → "Not explored yet: choose one of the cities listed."; `picked` null in each. (No
    other city can be in view while choosing; Task 1's `"the preview shows no city but those offered"` pins that.)
  - `cityWords.test.ts`: every city type has a name, bonus words and market words; none says "turn" or "quarter";
    `"a bonus that does nothing yet says it comes later"` (the university town's words hold "later").
- [ ] **Step 2: Run them.** `npx vitest run src/ui/map src/ui/viewModel.projection.test.ts`. Expected: FAIL (no
  modules; `planningView` ignores a fourth argument).
- [ ] **Step 3: Implement** the view models; `planningView`'s argument; `PlanningPanel`'s `mapOrders`; and the panels,
  each reading only its view: `OrdersPanel` (`data-tutorial="orders"`: orders left "2 of 3 orders left", `here`,
  `funding`, `poach` as buttons, disabled with `blocked` as their title and a line under them, `confirm` asked in a
  small dialog with "Do it" and "Cancel", `taken`, the projected cash and its warning); `CityPanel` (the tile's ground
  or its city: name, type, bonus, market, private hires, rent, who is there, your share); `HomeChoicePanel` (the
  options as a list, each selecting its tile on the map; the picked one with "Make {name} your home"; the note);
  `RivalOffices` ("Offices you can see" under the career's rivals panel). The panels take callbacks (`onOrder`,
  `onPick`, `onChoose`); none reads a store.
- [ ] **Step 4: Run them, then the checks.** Expected: PASS.
- [ ] **Step 5: Commit.**

  ```bash
  git add src/ui/viewModel.ts src/ui/viewModel.projection.test.ts src/ui/components/PlanningPanel.tsx src/ui/map/cityWords.ts \
    src/ui/map/cityWords.test.ts src/ui/map/mapPlan.ts src/ui/map/mapPlan.test.ts src/ui/map/mapOrders.ts \
    src/ui/map/mapOrders.test.ts src/ui/map/mapCity.ts src/ui/map/mapCity.test.ts src/ui/map/homeChoice.ts \
    src/ui/map/homeChoice.test.ts src/ui/map/OrdersPanel.tsx src/ui/map/CityPanel.tsx src/ui/map/HomeChoicePanel.tsx \
    src/ui/map/RivalOffices.tsx src/ui/map/testBoard.ts
  git commit -m "ui: the map career's panels: orders with the rules' reasons, the plan on the map's projection, the city, the home choice"
  ```

### Task 6: The screen (`MapCareerScreen.tsx`)

**Files:**
- Create: `src/ui/map/mapYear.ts`, `rivalBeats.ts`, `mapTour.ts`, `mapHelp.ts`, each with a test file;
  `src/scene/mapScene.career.test.ts`; `src/state/useMap.ts`; `src/state/mapPlay.ts` (the `MapIntent` type only; Task 7
  fills it); `src/ui/map/MapCareerScreen.tsx`, `MapCityLabels.tsx`, `MapYearLines.tsx`, `RivalMoves.tsx`, `mapProbe.ts`
- Modify: `src/scene/mapScene.ts`, `src/ui/careerTour.ts`, `src/ui/components/QuarterReport.tsx`,
  `src/ui/components/YearSummary.tsx`, `src/ui/components/HowToPlay.tsx`, `src/ui/screens/EndScreen.tsx`

**Interfaces:**
- Consumes: Tasks 1 to 5; Phase 3's `MapWorldView` (`source`, `onState`, `onHover`, `onSelect`), `MapSceneSource`,
  `MapViewState`, `placeCityLabels`, `mapSceneFor`; the career's `ResourceBar`, `Timeline`, `CareerStatus`,
  `EventBanner`, `ProjectionCard`, `PlanningPanel`, `RivalsPanel`, `QuarterReport`, `YearSummary`, `CareerTour`,
  `HowToPlayDialog` and their view models (`resourceView`, `rivalsView`, `reportView`, `careerReportView`,
  `rivalCareerRows`, `timelineView`, `careerStatusView`, `eventView`, `datedYear`, `wordsFor`, `observeTour`,
  `nextStep`, `startTour`); `careerHelp`; `moneyInBillions` (`format.ts`), `gameStore` (`useGame.ts`, read once on
  unmount).
- Produces: `MapSceneInput.career`; `MapYearView`, `mapYearView`, `beatLines`, `MAP_TOUR_KEY`, `mapTourSteps`,
  `mapHelp`; `QuarterReport`'s and `YearSummary`'s `extra?: ReactNode` (drawn after the career's lines);
  `HowToPlay`'s and `HowToPlayDialog`'s `sections?: readonly HelpSection[]` (drawn instead of `careerHelp(config)`);
  `EndScreen.tsx`'s exported `EndView` (props `{ game, seed, record, config, hasReport, onReport, onNewGame }`), which
  `EndScreen` renders from `useGame` exactly as it renders today; `TourTarget` + `"map" | "orders"`, `TourStepId` +
  `"city" | "office"`; `MapCareerScreen` (default export, props `{ intent: MapIntent; onClose: (point: MapPoint | null)
  => void }`; `MapIntent` is declared in `src/state/mapPlay.ts`, Task 7, so this task declares it there first, with
  only the type); `window.__mapCareer`.

**The words' rules.** `mapYearView(after, log)`: `offices` from the player's own `officeOpened` and `officeClosed`
events ("You opened an office in Larkfield.", "You closed your office in Larkfield."); `byCity` from
`log.map.wonByCity[0]` and `lostByCity[0]`: each city the player has seen in `after` with users won or lost, by id,
then one "Elsewhere" row for the rest (Review Focus 2); `unserved`, and the player's `privateHires`, `rent`, `compute`,
`orders`. `beatLines(beat)` reads the player's fog in `beat.state` and follows Decision 6, a line each ("Zipp raised
$2.0M.", "Zipp went public.", "Zipp opened an office in Larkfield.", "Zipp closed its office in Larkfield.", "Nimbus ran
a campaign in Larkfield.", "Zipp hired one of your people away.", "Zipp tried to hire one of your people away, and
failed."), or "Zipp made no move you could see." `mapTourSteps(config)`: the career's `tourSteps(config, { office:
false })` with two steps after "goal": `city` (target `"map"`: "Your city", the HQ, its reach, tiles in your colour) and
`office` (target `"orders"`: "Orders", a few a year, an office opened from a city you select), and "end" reworded: "When
your orders and plan look right, press End. Your rivals move, then the year plays out." `mapHelp(config)`: seven map
sections (The map; Your home city; Offices and reach; Orders; Scouting; Campaigns and poaching; Rent and compute), every
number from `config.map`, then `careerHelp(config)` without "The 3D office" and "The market". It imports no rules
from `src/map`: the first screen shows it (Task 7).

**The screen** (desktop, 1024 × 768 and up, as `DESKTOP_QUERY` admits): the map on the left, taking what the column leaves; on the right, a column
that scrolls on its own: the career's timeline, status, resource bar (compact) and event banner; tabs "Plan" (the
orders panel, then the planning panel with `mapOrders`, then the projection card), "City" (the city panel for the
selected tile) and "Rivals" (the career's rivals panel and `RivalOffices`); at the bottom, "Last report" and "End 1990".
While choosing: the map, and the column holds `HomeChoicePanel` only. The scene: one `MapSceneSource` for the screen's
life, whose `get()` gives `mapSceneFor({ state: shown, seed, career })`, made anew only when `shown` or `career`
changes; `shown` is the store's `state`, or, while beats play, the state of the last beat shown. Selection: `onSelect`
keeps the selected tile and the `select` it is handed (the home list and the "City" tab use it). The hover chip shows
the `label` of the latest `onHover` call, never one kept by target (Phase 3's ledger). Labels: `MapCityLabels` places
`placeCityLabels` from the handle's `mapMarks()` on each `onFrame`. The beats: `RivalMoves` shows each beat's lines, one
rival every 900 ms, with "Skip"; under `prefers-reduced-motion` all at once; the report (`YearSummary`, then
`QuarterReport`, each with `MapYearLines` as `extra`) opens after. Over: `EndView` with the store's state and
milestones; "New game" abandons and closes. Leaving: `await leave()`, then `onClose(mapPointOf(state))`; abandoning:
`await abandon()`, then `onClose(null)`. A `resume` intent whose `resume()` gives false (the store has cleared the
flag): `onClose(null)` at once, so the first screen shows, with the refused note when the save was refused (Task 7). The header: "How to play" (`mapHelp`), "New game" (a dialog with "Save and leave" and
"Abandon game", as the career's). `unsaved`: one line under the header, "This game is not being saved: the browser
refused." A store `failure` is thrown. Money: `App.tsx` drives `moneyInBillions` from `gameStore`'s config alone, and
`gameStore` holds no game while the map career is up, so the screen calls `moneyInBillions(true)` in a layout effect
on mount and, on unmount, restores `moneyInBillions(gameStore.getState().config.career !== undefined)`. The tour starts on the first year when `MAP_TOUR_KEY` is unset, as the career's
does. `window.__mapCareer` (`mapProbe.ts`, installed on mount, removed on unmount): `phase()`, `year()`,
`candidates()`, `hq()`, `ordersLeft()`, `openable()` (city ids whose open order is not blocked), `cityTile(id)`,
`project(tile)`, `stats()`, `offices()` (the scene's office count), `rivalTimes()`, `where()`. `useMap.ts`: the app's
one store, `createMapStore({ saves: indexedDbSaveStore(), rivals: createRivalRunner(spawn), flag: browserStorage() })`,
`spawn` making `asWorkerLike(new Worker(new URL("./rivalWorker.ts", import.meta.url), { type: "module" }))` inside a
try. A real `Worker` is not assignable to `WorkerLike` under `strictFunctionTypes` (its `onmessage` takes a
`MessageEvent`, its `onerror` an `ErrorEvent`), so `useMap.ts` holds the adapter `asWorkerLike(worker): WorkerLike`:
`postMessage` and `terminate` forwarded; setting `onmessage` or `onerror` sets the worker's to a function that passes
the event on (`{ data: event.data as RivalReply }`), and null clears it. No cast.

- [ ] **Step 1: Write the tests.**

  ```ts
  // src/scene/mapScene.career.test.ts
  it("a new career on the same seed and size is another run", () => {
    const state = newMapCareer(7);
    expect(mapSceneFor({ state, seed: 7 }).runId).toBe("7:36x25");
    expect(mapSceneFor({ state, seed: 7, career: 3 }).runId).toBe("7:36x25:3");
    expect(mapSceneFor({ state, seed: 7, career: 4 }).runId).not.toBe(mapSceneFor({ state, seed: 7, career: 3 }).runId);
  });

  // src/ui/map/rivalBeats.test.ts (board and cityName from testBoard.ts: the player has seen city 3, never city 1)
  it("a rival's office in a city the player has not seen gives no line", () => {
    const opened = (cityId: number): MapEvent => ({ kind: "officeOpened", companyId: 1, cityId, cost: 40_000 });
    expect(beatLines(beatOf(board(), 1, [opened(1)]))).toEqual(["Zipp made no move you could see."]);
    expect(beatLines(beatOf(board(), 1, [opened(3)]))).toEqual([`Zipp opened an office in ${cityName(3)}.`]);
  });
  ```

  (`beatOf(state, id, events)` is `{ companyId: id, actions: [], events, state }`: the lines read only the events and
  the player's fog.) And:
  - `rivalBeats.test.ts`: `"a raise is told with its amount"`; `"a poach of the player is told, a poach between rivals
    is not"`; `"a scout is never told"`.
  - `mapYear.test.ts`: **(Review Focus 2)** `"users won near a city the player has not seen are counted under
    Elsewhere"` (a log with users won at city 1: no row names it, "Elsewhere" holds them, and the name of city 1
    appears nowhere in the view); `"the player's own offices opened and closed, in words"`; `"rent, compute, one-off
    costs, private hires and unserved users are the log's"`.
  - `mapTour.test.ts`: `"the map's steps come after the goal, and point at the map and the orders"` (ids `["goal",
    "city", "office", "team", "money", "cash", "end", "report", "done"]`); `"no step says turn or quarter"`.
  - `mapHelp.test.ts`: `"the map's sections, then the career's without the office and the market"`; `"its numbers are
    the config's"` (with `withMap({ orders: { base: 5 } })` the orders section says 5); `"no section says turn or
    quarter"`.
- [ ] **Step 2: Run them.** `npx vitest run src/ui/map src/scene/mapScene.career.test.ts`. Expected: FAIL.
- [ ] **Step 3: Implement** the view models, the six small changes to existing files (each a no-op where the new part
  is not passed), `useMap.ts`, `mapProbe.ts` and the screen's components as above. The screen is not routed yet: Task 7
  does that. To look at it while building, a throwaway local edit of `App.tsx` that renders it is fine; it is not
  committed.
- [ ] **Step 4: Run them, then the checks, then today's career in the browser** (The checks): `npx vite build`, `node
  scripts/career-check.mjs --no-build` and `node scripts/office-check.mjs --no-build`, each exit 0.
- [ ] **Step 5: Commit.**

  ```bash
  git add src/scene/mapScene.ts src/scene/mapScene.career.test.ts src/ui/careerTour.ts src/ui/components/QuarterReport.tsx \
    src/ui/components/YearSummary.tsx src/ui/components/HowToPlay.tsx src/ui/screens/EndScreen.tsx src/state/useMap.ts \
    src/state/mapPlay.ts src/ui/map/mapYear.ts src/ui/map/mapYear.test.ts src/ui/map/rivalBeats.ts \
    src/ui/map/rivalBeats.test.ts src/ui/map/mapTour.ts src/ui/map/mapTour.test.ts src/ui/map/mapHelp.ts \
    src/ui/map/mapHelp.test.ts src/ui/map/MapCareerScreen.tsx src/ui/map/MapCityLabels.tsx src/ui/map/MapYearLines.tsx \
    src/ui/map/RivalMoves.tsx src/ui/map/mapProbe.ts
  git commit -m "ui: the map career's screen: the home chosen on the map, orders and plan, the rivals' moves, the year's report and the end"
  ```

### Task 7: Routing, and the world's shared seams

**Files:**
- Create: `src/world/core/oneWorld.ts`, `src/world/core/oneWorld.test.ts`, `src/world/oneWorld.mounts.test.ts`,
  `src/world/interaction/Interaction.rings.test.ts`, `src/ui/menu.ts`, `src/ui/menu.test.ts`,
  `src/state/mapPlay.test.ts`, `src/ui/useMapPlay.ts`
- Modify: `src/world/mountWorld.ts`, `src/world/map/mountMapWorld.ts`, `src/state/mapPlay.ts`, `src/App.tsx`,
  `src/main.tsx`, `src/ui/screens/NewGameScreen.tsx`, `scripts/office-check.mjs`, `vite.config.ts`

**Interfaces:**
- Consumes: Tasks 3, 4 and 6; `canDrawOffice`, `DESKTOP_QUERY` (`officeView.ts`); `gameStore`, `useGame`,
  `CareerPoint`; `SegmentedOption`; `indexedDbSaveStore`, `parseMapSave`, `mapPointOf` (Task 3).
- Produces: `oneWorld.ts`; `menu.ts` with `mapCareerHere`; `mapPlay.ts`'s `MapPlay`, `createMapPlay`,
  `refreshMapPoint`; `useMapPlay.ts`.

**What changes.**
- **The guard.** `mountWorld.ts` and `mountMapWorld.ts` drop their own `liveTeardown` and `SECOND_WORLD` for
  `oneWorld.ts`: `takeOverWorld()` where each checked `liveTeardown`, `holdWorld(teardown)` where each set it,
  `releaseWorld(teardown)` in each teardown. Their behaviour, words and tests are unchanged; a map world now also takes
  down an office world, and the other way round.
- **The menu** (`menu.ts`). `menuModes(true)`: Quick race ("5 years"), Career ("1990 to 2038, on a map"), Classic
  career ("1990 to 2038"); `menuModes(false)`: the two of today, word for word. `startTarget("career", true)` is `"map"`,
  `("career", false)` `"career"`, `("classic", _)` `"career"`, `("race", _)` `"race"`. `resumeButtons`: on a map desktop
  the map save as "Resume your career (1997)" (or "See how your career ended (2011)" once over), the classic save as
  "Resume your classic career (2004)" (or "See how your classic career ended (…)"), the race's as today; elsewhere the
  classic save under today's words and no map button.
- **`mapPlay.ts`.** `createMapPlay(flag, canMap)`: `intent` `{ kind: "resume" }` when `canMap` and the flag holds
  `MAP_PLAYING_KEY`, else null. `refreshMapPoint(play, saves, flag)`: first, when `flag` holds `MAP_FORGET_KEY`,
  `saves.remove()`, the mark removed (after the remove, so a failed one is tried again next load), `setSaved(null,
  false)`, done. Else it reads the save; `parseMapSave` null on a value that is
  there → `saves.remove()` and `setSaved(null, true)`; else `setSaved(mapPointOf(save.state), false)`; nothing there →
  `setSaved(null, false)`; a read that fails → the same. `refused`, once true, stays true until `open` (two refreshes
  may run, the mount's and a refused resume's, and the second finds nothing). `useMapPlay.ts` holds the app's one. `App.tsx`, in its
  first render (a `useState` initialiser, so nothing runs on import), calls `gameStore.getState().leave()` when `appMapPlay()`'s `intent` is set and `gameStore` has a game in
  play (Decision 10), and starts `refreshMapPoint(appMapPlay(), indexedDbSaveStore(), browserStorage())` in an effect on mount.
  `App` renders `MapCareerScreen` (`lazy(() => import("./ui/map/MapCareerScreen"))`, in `Suspense` with an empty
  fallback) while `intent` is set, else today's `Screen`. `onClose(point)` → `close(point)`; `onClose(null)` also runs
  `refreshMapPoint` again, so a save a resume refused is removed and told on the first screen.
- **The first screen.** `NewGameScreen` reads `mapCareerHere()` (the page's one probe, kept), takes its modes from
  `menuModes`, its resume buttons from `resumeButtons` with `appMapPlay()`'s `point` (a map button only on a map desktop),
  starts through `startTarget` (`"map"` → `appMapPlay().getState().open({ kind: "new", name, seed })`), shows "How to play" with
  `mapHelp` for the map career, and, when `refused`, one line: "Your saved map career was made by an older version of the game and cannot be resumed." The
  map career's headline: "Build a company across a map, from 1990 to 2038."; its button: "Choose your city".
- **The crash.** `ErrorBoundary` reloads the page right after `onReset`, so an IndexedDB `remove()` started there
  would race the reload. `main.tsx`'s `forgetSave` therefore only touches `localStorage`, synchronously, each in its
  own try: it removes `MAP_PLAYING_KEY` and sets `MAP_FORGET_KEY`. On the next load `refreshMapPoint` sees the mark,
  removes the save, then the mark, and offers no map save.
- **What the first screen's bundle may import.** `App.tsx`, `main.tsx`, `NewGameScreen.tsx`, `menu.ts`, `mapPlay.ts`,
  `useMapPlay.ts`, `mapSave.ts` and `mapHelp.ts` import from `src/map`, `src/ai/map`, `src/world`, `mapStore.ts`,
  `useMap.ts` and `src/ui/map/MapCareerScreen.tsx` only with `import type` (the screen by `lazy` alone), so the race
  and phones never load the map's rules or three. Step 4 checks the build.
- **`office-check.mjs`:** `startCareer` clicks the Mode group's `{ name: /Classic career/ }` when that button is there
  (`count() > 0`, read after the name field shows), else `{ name: /Career/ }` as today: runs 10 and 11 start a career
  in the browser launched with `--disable-3d-apis`, whose first screen has no "Classic career". The resume button of
  run 6 is `Resume your classic career (${FIRST_YEAR})`. Nothing else changes.

- [ ] **Step 1: Write the tests.**

  ```ts
  // src/ui/menu.test.ts
  it("Career is the map career on a desktop that can draw it, today's career elsewhere", () => {
    expect(menuModes(true).map((mode) => mode.key)).toEqual(["race", "career", "classic"]);
    expect(menuModes(false).map((mode) => [mode.key, mode.label, mode.sub])).toEqual([
      ["race", "Quick race", "5 years"],
      ["career", "Career", "1990 to 2038"],
    ]);
    expect(startTarget("career", true)).toBe("map");
    expect(startTarget("career", false)).toBe("career");
    expect(startTarget("classic", true)).toBe("career");
    expect(startTarget("race", true)).toBe("race");
  });

  // src/state/mapPlay.test.ts
  it("a map career in play on reload reopens it, ahead of a lone classic save", () => {
    const flag = { getItem: (key: string) => (key === MAP_PLAYING_KEY ? "1" : null) };
    expect(createMapPlay(flag, true).getState().intent).toEqual({ kind: "resume" });
    expect(createMapPlay(flag, false).getState().intent).toBeNull();
    expect(createMapPlay(null, true).getState().intent).toBeNull();
  });
  ```

  And, each with its assertions:
  - `menu.test.ts`: `"the machine is probed once, on the first ask"` (`onceProbe` with counting fakes: no call
    before the first ask, one of each after three); `"resume buttons on a map desktop name the map career and the classic one"`; `"elsewhere they are
    today's"` (labels equal `"Resume your career (1995)"` and `"Resume your race (Q3)"` for those points).
  - `mapPlay.test.ts`: `"open and close"` (`close(point)` clears `intent` and keeps `point`); **(Review Focus 4)** `"a
    refused save is removed, and is a note, not a button"` (a memory store holding a save of version 2:
    `refreshMapPoint` leaves `point` null and `refused` true, and the store empty; a second `refreshMapPoint` leaves
    `refused` true; `open` clears it); `"a save it can play gives its
    point"`; `"a save marked after a crash is removed on the next load"` (`MAP_FORGET_KEY` set beside a save it could
    play: the store empty, the mark gone, `point` null, `refused` false); `"a store that cannot be read is no save"` (`read` rejects: `point` null, `refused` false); `"no IndexedDB
    is no save"` (`saves` null).
  - `oneWorld.test.ts`: `"taking over runs the live teardown once, with the warning"`; `"a released world is not taken
    down again"`; `"releasing another world's teardown changes nothing"`.
  - `oneWorld.mounts.test.ts`, with the fakes of `mountWorld.test.ts` and `mountMapWorld.test.ts` (both worlds faked,
    the DOM stubbed): **(Review Focus 5)** `"a map world mounted while an office world is up takes it down, and the
    other way round"` (the office handle's `dispose` called once and `console.warn` with `SECOND_WORLD`; then the
    reverse).
  - `Interaction.rings.test.ts`, on `Interaction.ground.test.ts`'s canvas stub with a picker giving tile 7 at `(-2,
    0.08, 1)` left of x 400 and tile 9 at `(2, 0.08, -1)` right of it (Phase 3's ledger): `"a hover on one tile and a
    selection on another show two rings"` (tap (100, 300), move (600, 300), `update`: `root.children[0]` visible at
    (2, 0.1, −1), `root.children[1]` visible at (−2, 0.1, 1)); `"a registered object holding the selected key is ringed
    where it stands, not where the picker says"` (a box registered with target `{ kind: "tile", tile: 7 }` at x 5, z 5;
    `setSelected` that target; the selected ring's x and z close to 5). These pin Phase 3's behaviour: expected PASS
    when first run; a failure is a bug in `Interaction.ts`, fixed there.
- [ ] **Step 2: Run them.** `npx vitest run src/ui/menu.test.ts src/state/mapPlay.test.ts src/world/core/oneWorld.test.ts
  src/world/oneWorld.mounts.test.ts src/world/interaction/Interaction.rings.test.ts`. Expected: FAIL for all but the
  two ring tests (no modules).
- [ ] **Step 3: Implement** as above.
- [ ] **Step 4: Run them, then the checks, then the bundle and today's career in the browser.**

  ```bash
  npx vite build
  grep -l "A map career needs one Incumbent and three startups." dist/assets/*.js
  grep -l "WebGLRenderer" dist/assets/*.js
  ```

  Expected: each `grep` lists only the two labs' entry chunks and chunks the app loads lazily (the map career's screen
  and what it imports, the office), never `index-*.js` nor the `format` chunk the race preloads (Phase 3's ledger: that
  chunk may hold the inert `MAP_CAREER` numbers, never the map's rules); say in the report what each listed file is.
  Task 8's run 6 checks the same in the browser. And no chunk the map career loads imports a lab's entry chunk
  (`lab-*.js`, `mapLab-*.js`): at e3fa153 the `MapWorldView` chunk imports some twenty bindings back from `mapLab-*.js`
  (Phase 3's ledger; measured on a build), which would run the map lab's entry in the game. Fix it in `vite.config.ts`
  (`build.rollupOptions.output.manualChunks`, the modules the map lab and `MapWorldView` share sent to a chunk of their
  own), then check with `grep -o 'from"./[A-Za-z0-9_-]*\.js"' dist/assets/MapWorldView-*.js` (or the chunk that holds
  it) listing no `lab-` or `mapLab-` file, and `node scripts/map-check.mjs --no-build` exiting 0. Then `node
  scripts/career-check.mjs --no-build` and `node scripts/office-check.mjs --no-build`, each exit 0.
- [ ] **Step 5: Commit.**

  ```bash
  git add src/world/core/oneWorld.ts src/world/core/oneWorld.test.ts src/world/oneWorld.mounts.test.ts \
    src/world/interaction/Interaction.rings.test.ts src/world/mountWorld.ts src/world/map/mountMapWorld.ts src/ui/menu.ts \
    src/ui/menu.test.ts src/state/mapPlay.ts src/state/mapPlay.test.ts src/ui/useMapPlay.ts src/App.tsx src/main.tsx \
    src/ui/screens/NewGameScreen.tsx scripts/office-check.mjs vite.config.ts
  git commit -m "app: on a desktop that can draw it, Career is the map career and Classic career today's; one world at a time"
  ```

### Task 8: The browser check (`scripts/map-career-check.mjs`)

**Files:**
- Create: `scripts/map-career-check.mjs`
- Modify: `README.md` (a row for the check under `map-check.mjs`'s; in Structure, `ui/map` and `state/` name the map
  career's screen, store and save)

**Interfaces:**
- Consumes: `window.__mapCareer` (Task 6); the first screen's words (Task 7); `window.__officeProbe`'s presence for
  the classic career (as `office-check.mjs` reads it).
- Produces: `node scripts/map-career-check.mjs [--no-build] [--shots <dir>] [--only <n,n>]`, exit 0 when every run
  passes, 1 otherwise.

It mirrors `scripts/map-check.mjs`: its argument handling, build, server (port **4184**, `vite preview --strictPort`,
refused when the port answers, killed on every way out), `watchConsole` (any console error or warning but the "GPU
stall due to ReadPixels" line, and any page error, fails), the analytics stub, and contexts at 1280 × 800 with eight
cores (the map world on "high"), the tour marked seen (`MAP_TOUR_KEY`) unless a run says otherwise. The runs:

1. **The first screen:** "Quick race", "Career" (pressed) and "Classic career" in the Mode group; no resume button.
2. **A career, three years:** Career, name "Check Co", seed 1, "Choose your city". The home choice: status running,
   `candidates()` at least 1, each candidate's label on the canvas. Click the last candidate's tile at its
   `project(cityTile(id))` point; "Make … your home"; then "End 1990" is visible and `hq()` is that city. Open an office:
   the first of `openable()`, clicked on the canvas, the order's button, "Do it" (should seed 1 have no city openable
   in 1990, the run uses the first seed of 2 to 20 that has one, and prints it): `ordersLeft()` one
   less, `offices()` one more. A campaign in the home city the same way.
   "End 1990": the rivals' strip shows, "Skip"; the report opens, shows "Elsewhere" or a city row and the rent line;
   close it. Screenshot `map-career-1991-1280x800.png`; the viewport set to 1024 × 768: "End 1991" in view without
   page scroll, screenshot `map-career-1991-1024x768.png`; back to 1280 × 800. Two more years with no orders, to "End
   1993". Every rival turn under 200 ms (`rivalTimes()`, C4), and `where()` is "worker" (warmed at the choice, so no
   entry holds the worker's boot). From the first screen on, no request for a lab's entry chunk (`lab-*.js`,
   `mapLab-*.js`). The choice's screenshot, taken before the click: `map-career-choice-1280x800.png`.
3. **A reload mid-year:** in 1993, one scout; reload the page: the map career is back on its own, in 1993, with
   `ordersLeft()` as before the reload and the scout in "This year's orders". Then a reload while the rivals move:
   "End 1993", and as soon as the rivals' strip shows, reload: the map career is back with 1993 finished, its report
   open, and, once closed, "End 1994" (Review Focus 1). Then "Save and leave": the first screen
   offers "Resume your career (1994)"; it resumes. Then "New game", "Abandon game": no map resume button. Then a
   refused save: with `MAP_PLAYING_KEY` set, `{ version: 99 }` put under the save's key (`page.evaluate` through
   IndexedDB), and a reload: the first screen, the line "Your saved map career was made by an older version…", no map
   resume button; a second reload: the first screen, the line gone, the flag unset.
4. **A whole career:** a fresh page, seed 1, the generator's home (the first candidate), then "End {year}", "Skip" and
   the report closed each year until the end screen shows "You win" or "Career over" with a year from 1990 to 2038, in
   at most 49 years; no console error. Screenshot `map-career-end-1280x800.png`.
5. **The classic career beside it:** a fresh page; "Classic career", seed 1: the career's screen with
   `[data-office]` and "End 1990"; a year played; "Save and leave": "Resume your classic career (1991)" and no map
   button. Then "Career" starts a map career: no `[data-office]`, the map running. Choose a home and reload: the map career is back, not the classic
   career that `gameStore` reopens for a lone save (Decision 10); "Save and leave" offers both resume buttons.
6. **The race:** a fresh page, Quick race, seed 20417: "End Q1" shows; no request for a chunk named `MapCareerScreen-`
   or `MapWorldView-`, nor for any lab's entry chunk; none of the race's scripts holds "A map career needs one Incumbent and three startups." or
   "WebGLRenderer".
7. **A phone and a machine without WebGL:** at 390 × 844 with touch (Playwright's "iPhone 13"): the Mode group has
   "Quick race" and "Career" only; Career starts today's career ("End 1990", no canvas). At 1280 × 800 with
   `--disable-3d-apis`: the same.

Screenshots go to a fresh temporary folder (printed), and with `--shots <dir>` there too. It prints one line per run,
then every failure, and exits 1 if there is any.

- [ ] **Step 1: Write `scripts/map-career-check.mjs`** as above.
- [ ] **Step 2: Run it.** `node scripts/map-career-check.mjs --shots <a folder outside the repository>`. Expected: exit
  0, every run passing, the rivals' turns under 200 ms in the worker. A failure is fixed in the module that causes it,
  with its own node test where one can show it; stage each module fixed and its test by path in this task's commit.
- [ ] **Step 3: Look at the screenshots:** the home choice shows a few patches of map in fog with the cities offered
  labelled; the playing screen shows the map, your banner and tint, the column readable at 1280 × 800 and at 1024 × 768
  without page scroll; the end screen as the career's. Note anything that does not read, and say so in the report.
- [ ] **Step 4: Update `README.md`** (the row: `node scripts/map-career-check.mjs [--no-build] [--shots <dir>] [--only
  n,n]` "Builds the app and plays the map career in headless Chromium: the home choice, orders, three years, a reload
  mid-year, a whole career, the classic career beside it, and the race and phones untouched."), run the checks, and
  commit.

  ```bash
  git add scripts/map-career-check.mjs README.md
  git commit -m "scripts: map-career-check.mjs, the map career in the browser: the home choice, orders, a reload mid-year and a whole career"
  ```

## Done when

Run in this order, with each output kept for the owner:

```bash
npx tsc -b && npx eslint . --max-warnings=0 && npm test
git diff --stat --diff-filter=a b0d38b0 -- ':(glob)src/**/*.test.ts'
diff <(npm run -s sim | sed -E 's/ +[0-9]+\.[0-9]s/ Xs/g') \
     <(sed -E 's/ +[0-9]+\.[0-9]s/ Xs/g' docs/superpowers/plans/2026-11-30-map-career-phase-1-baseline/sim.txt)
diff <(npm run -s sim:career | sed -E 's/ +[0-9]+\.[0-9]s/ Xs/g') \
     <(sed -E 's/ +[0-9]+\.[0-9]s/ Xs/g' docs/superpowers/plans/2026-11-30-map-career-phase-1-baseline/sim-career.txt)
diff <(npm run -s sim:map -- games=100 | sed -E 's/ +[0-9]+\.[0-9]s/ Xs/g') \
     <(sed -E 's/ +[0-9]+\.[0-9]s/ Xs/g' docs/superpowers/plans/2026-12-03-map-career-phase-4-baseline/sim-map.txt)
node scripts/map-career-check.mjs --shots <a folder outside the repository>
node scripts/map-check.mjs --no-build
node scripts/career-check.mjs --no-build
node scripts/office-check.mjs --no-build
node scripts/world-check.mjs --no-build
```

Expected: no type errors and no lint output; every test passes, both golden tests included; the `git diff` and the
three `diff`s print nothing; every browser check exits 0.

Then the build plan's last line for Phase 4: **the owner plays a whole career, 1990 to 2038, on a desktop browser, and
wants to play a second.** His notes from that play are the input to Phase 2's tuning (A1, decision 5) and to Phase 5.
