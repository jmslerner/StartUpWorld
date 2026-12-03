# Map career Phase 4: ledger

The build record of docs/superpowers/plans/2026-12-03-map-career-phase-4.md, kept when the working folder was removed: every task review, fix round, ruling and deferred minor, and the final review.


Owner approved the plan and Departures 1 and 2 on 3 Dec 2026. Plan reviewed (17 defects fixed, 267a36d).
Context files: global-constraints.md (Global Constraints + checks + Review Focus), shared-contract.md.

## Pre-flight scan

Scanned 3 Dec 2026 against the plan's 1,358 lines, the shared contract and the repo at c72a6ca (read-only; `resolveTurn.ts` not opened). Line numbers are the plan's.

### Pairs of tasks that share a file or an interface

| Tasks | Produces -> consumes (exact names) | Finding |
|---|---|---|
| 1 -> 3 | `createMapCareer(setup, seed, config, home?)`, `homeChoiceOf(...).generated` -> `MapSave.home: number` | Agree. Gap: Task 3's `saveOf` fixture (l.721) says "the generator's home" but names no call that yields the number, and Task 3's Consumes (l.704-708) lists no Task 1 name. Use `homeChoiceOf(setup, 1).generated`. |
| 1 -> 4 | `homePreview(setup, seed, config) -> { state, choice }`, `createMapCareer(..., cityId)`, `MapCareerRecord.home?`, `replayMapCareer` passing `record.home` -> `start`, `chooseHome`, the replay test (l.789-792, 872-874) | Agree. `MapCareerRecord.years` is `(MapAction[] \| null)[][]` (types.ts:133); `MapSave.actions` is assignable. |
| 1 -> 5 | `HomeChoice`, `homePreview` -> `homeChoiceView(preview, choice, tile, config)` | Agree. Its two notes ("Choose a city.", "Not explored yet: ...") are reachable only because Task 1 pins "no city but those offered is in view". |
| 1 -> 8 | Departure 2 (other candidates stay seen) -> run 2 opens an office in 1990 | Agree, with the fallback seed 2-20 for a one-candidate seed (9% of seeds). |
| 2 -> 4 | `RivalRunner.play(state, id, seed): Promise<MapTurn>`, `warm()`; `MapTurn {state, actions, events}` -> `RivalBeat {companyId, actions, events, state}`, `held`/`deferred` fixtures | Agree. The store warms on `chooseHome` and `resume`, as Task 2 says (l.629-631). Fixtures must implement all five `RivalRunner` members. |
| 2 -> 6 | `createRivalRunner(spawn)`, `WorkerLike`, `RivalRequest/RivalReply` -> `useMap.ts`'s `asWorkerLike`, `mapProbe.rivalTimes()/where()` | Agree on types. Gap: `useMap.ts` exports are not named in the contract (l.232); `mapProbe` needs the runner (`timings()`, `where()`), which the store does not expose. |
| 2 -> 8 | `timings()` (ms), `where()` -> run 2 "under 200 ms", "worker" | Agree. |
| 3 -> 4 | `MapSave`, `memorySaveStore`, `createMapSaver`, `parseMapSave`, `MAP_PLAYING_KEY` -> store | Agree. `MapGame.actions = MapSave["actions"]`, `milestones: CareerRecord`, `draft: Plan` all match. |
| 3 -> 7 | `indexedDbSaveStore`, `parseMapSave`, `mapPointOf`, `MapPoint`, `MAP_PLAYING_KEY`, `MAP_FORGET_KEY` -> `mapPlay.ts`, `menu.ts`, `main.tsx` | Agree. All are type-only or already in the first-screen bundle (shape.ts, careerRecord.ts). |
| 4 -> 5 | `workingCompany` (mapDraft) -> `mapPlanningView` | Agree (`available = headcount - 1 - layoffs` matches mapDraft's test). |
| 4 -> 6 | `MapGame` fields and methods -> `MapCareerScreen`, `mapProbe`, `useMap` | CONFLICT: Leaving is "`await leave()`, then `onClose(mapPointOf(state))`" (l.1055), but `leave()` clears `state` to null (l.808-809), so the point is read from nothing. Also during "choosing" nothing is saved (l.790-791), yet "Save and leave" would offer `mapPointOf(preview)` = a "Resume your career (1990)" button over an empty store. |
| 4 -> 7 | `flag` shapes (`setItem/removeItem` vs `getItem`), `resume()` clearing the flag -> `createMapPlay`, `refreshMapPoint` | Agree. A refused save is removed by Task 7's refresh, not by the store's `resume()`; that split is consistent. Contract wording of `setSaved(point, refused)` hides that `refused` must be "or-ed" with its current value (l.1154). |
| 5 -> 6 | `testBoard.ts` (`board`, `tileAt`, `cityName`), `OrdersPanel`, `CityPanel`, `HomeChoicePanel`, `RivalOffices`, `PlanningPanel.mapOrders` -> screen and `rivalBeats.test.ts` | Agree. |
| 6 -> 7 | `MapIntent` (declared in `mapPlay.ts` by Task 6, filled by Task 7), `MapCareerScreen` props `{intent, onClose(point \| null)}`, `mapHelp` -> `App`, `NewGameScreen` | Agree. Cosmetic: the contract lists `MapIntent` under the "Task 7" banner (l.454, 465); the file list and Task 6 say Task 6. Task 6's "throwaway" `App.tsx` edit (l.1106-1108) is not committed, but nothing says to revert it before Step 4's `career-check`/`office-check`, or before Task 7 `git add src/App.tsx`. |
| 6 -> 8 | `window.__mapCareer` (`phase, year, candidates, hq, ordersLeft, openable, cityTile, project, offices, rivalTimes, where`; `stats` unused) -> run 2 | Agree. |
| 7 -> 8 | Mode labels, "Choose your city", "Resume your career (1994)", "Resume your classic career (1991)", the refused-save line -> runs 1-7 | Agree. Run 3 starts "in 1993" with the career left by run 2 (l.1291), so `--only 3` has no career to resume (l.1270 offers `--only`). |
| 7 -> 1..6 (shared files) | `mountWorld.ts`/`mountMapWorld.ts` `SECOND_WORLD` | Agree: both existing constants are the same string, so moving it to `oneWorld.ts` changes no word; the existing mount tests keep their own copies and pass. |

### Each task against itself

| Task | Tests vs code | Files created vs touched/committed | Produces vs contract |
|---|---|---|---|
| 1 | Agree. The count of 9 is right (14 cities - 3 rival homes - 2 branches; `cities.count` 14, `incumbentBranches` 2). Defect: "without a home, nothing changes" (l.577) compares `f(x)` with `f(x, undefined)`, which can hardly fail (see below). | Agree; every created or modified file is in the commit. `docs/map-career-rules.md` is touched but absent from the Global Constraints' list of existing files touched (l.45-56). | Agree. |
| 2 | Agree. The error text "takeRivalTurn plays a computer seat." is takeTurn.ts:64 word for word. | Agree. | Agree. |
| 3 | Gap: the tests call `opening()` (l.730) but only `saveOf(state)` is described (l.721); `opening()` lives in Task 2's test file. "remove waits..." (l.763) has no stated assertion. The "writes go one at a time" test asserts `inFlight() === 1` straight after `save()`, which holds only if the first write starts synchronously inside `save()`; the plan does not say so. | Agree. | Agree. |
| 4 | Agree. | Agree. | Agree. Ruling needed on `leave()` while choosing (see 4 -> 6). Beats already played are not in the save, so after a mid-rivals reload the report's `beats` hold only the rest; Task 8 run 3 does not check them. |
| 5 | Agree. `projectYear` returns `MapProjection extends Projection`, so the fourth argument of `planningView` fits. | Agree; all 17 listed files are in the commit. | Agree (`key: "list"` for `goPublic` is odd but harmless). |
| 6 | Agree. The expected tour ids match careerTour.ts's existing ones plus `city`, `office`. | Agree; the six modified files and every new test file are in the commit. Gap: no test for `EndView`, the `extra` props or `sections`; they are no-ops only by assertion. | Agree. |
| 7 | CONFLICT: Step 4 says a failing ring test "is a bug in `Interaction.ts`, fixed there" (l.1226-1227), but `src/world/interaction/Interaction.ts` is in no Files block, no `git add` and no Global Constraints list. The two ring tests also pass before any change (l.1229-1230), so they cannot fail first. | Agree otherwise; all 16 files in the commit. | Agree. `onceProbe` test uses fakes that return true, so the `&&` short-circuit case is unspecified. |
| 8 | CONFLICT: run 3 depends on run 2's state (see 7 -> 8). Interfaces say `window.__officeProbe` (l.1268) but run 5 checks `[data-office]`; office-check.mjs uses `[data-office]`. Step 2 lets any module be fixed and staged by path, outside the Global list of touched files. | Agree (`README.md` is absent from the Global list). | Agree. |

### Defects a reviewer would call out in what the plan mandates

1. **A near-vacuous test.** Task 1, "without a home, nothing changes" (l.577-578): `createMapCareer(setup, seed, MAP_TEST)` against the same call with `undefined` runs one code path twice. The sim diff and the golden tests are what pin "unchanged". Drop it or compare with a stored value.
2. **Tests that cannot fail first.** Task 7's two `Interaction.rings` tests (l.1220-1227) are expected to pass on first run. They are Phase 3 debt placed in a routing task.
3. **Verbatim duplication the plan requires.** (a) Task 7: `oneWorld.mounts.test.ts` takes "the fakes of `mountWorld.test.ts` and `mountMapWorld.test.ts`" and the ring tests take `Interaction.ground.test.ts`'s canvas stub; the existing tests cannot be edited, so these are copies. A new shared helper file would do. (b) Task 5's `testBoard.ts` repeats the board and `tileAt` of `mapScene.test.ts`, itself copied from `view.test.ts`. (c) The `opening()` fixture (createMapCareer, startYear, endTurn) is written again in Tasks 2, 3 and 4 (`fresh`/`chosen`). (d) Task 4's `resume()` "plays the rest of the year as `playYear` does from its second step" (l.806-807): one shared function must serve both, or the rivals loop and year-end block are duplicated.
4. **Existing `*.test.ts` edits: none.** Every task adds new test files; the plan's file list and `git diff --diff-filter=a` check agree. Task 7 is the only one that could be pushed into editing one, through the `SECOND_WORLD` move; it is not needed, because the existing constants stay put.

## Pre-flight rulings
- Ruling P1 (Tasks 4/6 leave): the screen reads mapPointOf(state) BEFORE leave(), and calls onClose(null) when phase is "choosing" (nothing saved yet) — leave() clears state; resuming an unsaved choice would offer an empty career — cost if wrong: one line in Task 6.
- Ruling P2 (Task 7 Interaction.ts): add src/world/interaction/Interaction.ts as "Modify only if a ring test fails"; commit it only then — the plan's Step 4 already says to fix it there — cost: none.
- Ruling P3 (Task 8 run 3 vs --only): run 3 starts its own career by the first steps of run 2, so --only 3 works alone — cost: a few seconds of run time.
- Ruling P4 (Task 6 throwaway App.tsx edit): revert it before Step 4's checks; Task 7 must never commit it — cost: none.
- Ruling P5 (Task 1 "without a home, nothing changes" compares f(x) with f(x, undefined)): drop that test; the golden tests and the empty sim diffs pin "no home = unchanged" — a near-vacuous test is a review defect — cost: none.
- Ruling P6 (Task 7 Interaction.rings tests pass first): allowed as characterization tests (the Phase 3 ledger's carry-over asks to pin existing two-ring behaviour); implementer records them as characterization, not RED — cost: none.
- Ruling P7 (duplication): opening() fixture is defined once in a test-helper module created by the first task that needs it (Task 2) and imported by Tasks 3 and 4; Task 5's testBoard.ts and Task 7's fakes may not edit existing test files, so they reuse exported non-test helpers where these exist and otherwise duplicate minimally — accepted, because existing test files are frozen — cost: a little duplication in tests.
- Ruling P8 (Task 4 resume vs playYear): resume() and the year's rivals loop share one function — pin in Task 4's brief.
- Minor pins for briefs: Task 3 (opening() import; saveOf home from homeChoiceOf(...).generated; first write starts synchronously so inFlight()===1); useMap.ts exports must be named in Task 7's brief, mapProbe needs runner timings()/where(); Task 7 setSaved ORs refused; Task 8 uses [data-office] not __officeProbe; Task 8 may touch README.md and docs/map-career-rules.md and modules it must fix (record each).
Task 1: dispatched (BASE c72a6ca, implementer af815821e9d84fce9, sonnet)
Task 1: implementer DONE_WITH_CONCERNS (26cfd77; concerns: setup.ts<->home.ts import cycle, 60 s scan test); review dispatched (ad09acbb4321fcb5e, sonnet)
Task 1: minor (deferred): home.test.ts 500-map scan ~13 s (cut MAP_CAREER seeds to 50-100 to save time)
Task 1: minor (deferred): setup.ts <-> home.ts import cycle (safe, function-body use only; no note at import)
Task 1: minor (deferred): generateMap runs twice per call with a home and in homePreview
Task 1: minor (deferred): docs rows sit before cpu.scoutBelowCities; viewRadius < cities.minSpacing not noted in config.ts
Task 1: complete (commits c72a6ca..26cfd77, review clean)
Task 2: dispatched (BASE 26cfd77, implementer ae5b25c2ed2eb79a3, sonnet)
Task 2: implementer DONE (c42e74e; opening() exported from src/map/testKit.ts)
Task 2: minor (deferred): timings() returns the live array (return a snapshot) — carry to Task 4
Task 2: minor (deferred): untested branches: late reply after drop at runner level, postMessage throws, dispose while pending, timer cleared on reply / no drop at PATIENCE-1
Task 2: minor (deferred): spawn/postMessage errors swallowed without a comment
Task 2: minor (deferred): testKit.ts header says MAP_TEST only though opening() uses MAP_CAREER; import order
Task 2: minor (deferred): mapRivals.test.ts plays a rival turn at module scope
Task 2: complete (commits 26cfd77..c42e74e, review clean)
Task 3: dispatched (BASE c42e74e, implementer ab1a2ddfb8ac9115b, sonnet)
Task 3: implementer DONE (ee4d57a)
Task 3: review Needs fixes — 3 Important (IDB adapter: unhandled rejection of `done`; onblocked leaks connection; no onversionchange/onclose invalidation); fix round 1 sent to implementer (FIX_BASE ee4d57a)
Task 3: minor (deferred): onError that throws leaves busy stuck (guard with try/catch)
Task 3: minor (deferred): no tests for valid lastLog surviving parse, failure with job queued behind, rejecting remove(), real transaction path
Task 3: minor (deferred): "milestones of another size" case passes a string; companies count not checked === 4; actions inner entries unchecked; lastLog.map only isRecord
Task 3: fix round 1/5 (3 addressed, 0 open — IDB unhandled rejection, onblocked leak, stale cached connection; commits ee4d57a..5c8a91e)
Task 3: minor (deferred): transaction-throw catch clears `opened` unconditionally without db.close() (rare race orphans a connection)
Task 3: complete (commits c42e74e..5c8a91e, review clean after 1 fix round)
Task 4: dispatched (BASE 5c8a91e, implementer af10ae0425c5e83be, sonnet)
Task 4: implementer DONE (1494bd0; concerns: leave/abandon order differs from brief; draft/report saves; beats lost on mid-year resume)
Task 4: review Needs fixes — 1 Important (no career check after resume()'s read and before leave/abandon's clearFlag); deviations (a) clear-first leave, (b) draft/report saves, (c) beats empty after mid-year resume — accepted by reviewer; fix round 1 sent (FIX_BASE 1494bd0)
Task 4: minor (deferred): beats comment should say mid-year resume holds only later movers (offered as optional in round 1)
Task 4: minor (deferred): act returns null (taken) when applyAction throws
Task 4: minor (deferred): abandon swallows a failed remove() silently
Task 4: minor (deferred): mapStore.test.ts:292-293 waits on Promise.resolve and casts parseMapSave without null check
Task 4: minor (deferred): untested interleavings: late reply after new start, rivals.play rejecting, reload after last rival before endYear, abandon during rivals, resume with report open
Task 4: minor (deferred): `unsaved: saves === null` repeated 5x; held/deferred fixture warm() trap
Task 4: fix round 1/5 (1 addressed, 0 open — career checks after resume read and around leave/abandon clearFlag; commits 1494bd0..2be20e4)
Task 4: minor (deferred): no dedicated test for abandon with a late flag, nor for the null-save path of a late resume
Task 4: complete (commits 5c8a91e..2be20e4, review clean after 1 fix round)
Task 5: dispatched (BASE 2be20e4, implementer a5d7393b62dcf21eb, sonnet)
Task 5: implementer DONE (1949f45; concerns: true minus sign; rivalOfficesView omits rivals with no seen office; own bonus words for power town/none types; no render tests)
Task 5: review Needs fixes — 3 Important (yourShare test uses fog-0 column not seen-out-of-view; private hires copy hiring.ts formula; market words repeated for no-bonus types); fog audit clean; career/race unchanged; fix round 1 sent (FIX_BASE 1949f45; also singular "private hire" and offshore wording)
Task 5: minor (deferred): two below-$0 warnings on the Plan tab (ordersView "needs its one rescue" with − vs ProjectionCard "is rescued once" with -)
Ruling T5-1: Task 6 shows ONE below-$0 warning on the Plan tab — the shared ProjectionCard's (planningView), not ordersView's — the shared card is already the career's wording and two differently worded warnings confuse — cost if wrong: one line in Task 6
Task 5: minor (deferred): raise amount repeats actions.ts:227-228; homeChoice.ts silently drops an unseen candidate; duplicate "../../map" import lines; OrdersPanel confirm flow untested (no jsdom)
Task 5: fix round 1/5 (3 addressed, 0 open — share test on seen-out-of-view tile, privateCandidatesIn shared with rules, market words once + offshore wording; commits 1949f45..6a11069; sim:map unchanged)
Task 5: minor (deferred): panel market-line skip relies on string matching, no component test
Task 5: complete (commits 2be20e4..6a11069, review clean after 1 fix round)
Task 6: dispatched (BASE 6a11069, implementer af9a95887b0178127, opus; pins P1, P4, T5-1)
Task 6: implementer DONE_WITH_CONCERNS (bbda2f5; reduced motion shows all moves at once; home list sets tile directly before first map click; $2.00M format; New game dialog; tour/help partly career-worded)
Task 6: review Needs fixes — 5 Important (mid-year resume: panels frozen-bug + no rivals strip; help text wrong for map career [plan-mandated]; reduced motion hides rival lines; stale select after Reload 3D view / bypass before first click; copied logic)
Ruling T6-1 (help, plan-mandated): mapHelp also drops careerHelp's "Sound" section and replaces "One year at a time" with map-career wording (orders, End, rivals one after another); the tour's "Report tab on a phone" line is reworded for desktop — the spec wants correct player instructions; the brief's list of two sections was incomplete — cost if wrong: a few help lines
Ruling T6-2 (reduced motion): the rivals' strip shows all lines at once and stays until the player presses Continue, which opens the report — B17 reduces motion, not information; matches "all at once; the report opens after" — cost if wrong: one button
Ruling T6-3 (duplication): readMapTourSeen/writeMapTourSeen and MapCityLabels' follower stay copied in this phase (the phase's touched-files list forbids editing careerTour.ts/MapLabPage.tsx); reducedMotionNow must import prefersReducedMotion instead — cost: two small duplicates for a later cleanup
Task 6: minor (deferred): $2.00M vs $2.0M (accepted, game's money()); Keep playing enabled while leaving; Save and leave label while choosing; leave point for an unsaved game (Task 7 save check); App.tsx gameStore subscription resets moneyInBillions (Task 7 keep gameStore quiet); world rebuilt from end screen's last report; stale onClose in resume .then; untested asWorkerLike/installMapProbe/leave-point; runId comment in world/types/map.ts; GPU stall console noise
Carry to Task 8: a save resumed mid-year now shows the remaining rivals' strip before the report — run 3's reload-during-rivals expectation must allow the strip first, then the report and 'End' of the next year
Task 6: fix round 1/5 (5 addressed, 0 open — mid-year resume play, help text, reduced-motion Continue, selection seam, prefersReducedMotion; commits bbda2f5..aed256b)
Task 6: minor (deferred): findings 1/3/4 have no component-level test (browser runs only); mapHelp.ts header comment long line; resumed play freezes panels at resume point
Task 6: complete (commits 6a11069..aed256b, review clean after 1 fix round)
Task 7: dispatched (BASE aed256b, implementer a9b99ced18f0a46b7, opus; pins P2, P6, office-check selector, setSaved OR, gameStore quiet, unsaved point, probe once)
Task 7: implementer DONE (38b6af9; ring tests characterization, Interaction.ts untouched; own first-screen paragraph; refreshMapPoint on every close; vite onlyExplicitManualChunks; sims not run)
Task 7: review Needs fixes — 1 Important (lazy MapCareerScreen has no error boundary; a chunk-load failure reaches the crash reset, which erases every save); routing, guard, Decision 10, crash path, office-check edit, bundle split verified
Ruling T7-1: re-grade reviewer Minor 3 (a forget mark whose remove failed is not cleared when a new map career starts, so the new career's save is deleted on the next load) to Important and fix it in round 1 — its effect is silent loss of a player's save — cost if wrong: a few lines
Task 7: minor (deferred): every load probes WebGL (canDraw before desktop) and opens IndexedDB, race/phone included; refused note not gated on mapCareer and stale after other games; flash after Save and leave from an unsaved game; NewGameScreen dates resume with imported CAREER; mounts test lacks afterEach cleanup; bare refreshMapPoint has no stale-reply guard
Task 7: fix round 1/5 (2 addressed, 0 open — MapCareerCatch for chunk-load failure; clearForgetMark at chooseHome; commits 38b6af9..5212187)
Task 7: minor (deferred): clearForgetMark runs before the first write lands (double storage failure could resurrect a crashed save); MapCareerCatch/App wiring untested in code; chunkLoad.test near-tautological assertion; no player note after a chunk failure
Task 7: minor (deferred, final review should weigh): only the MapCareerScreen import is tagged — a nested lazy chunk inside the screen (e.g. the 3D world) failing to load still reaches the crash screen
Task 7: complete (commits aed256b..5212187, review clean after 1 fix round)
Task 8: dispatched (BASE 5212187, implementer abb97c14d79f53296, opus; pins P3, strip-first resume, [data-office], Decision 10 in run 6, no lab chunk)
Task 8: implementer DONE (1317100; check 7/7 runs pass; mapProbe status() added; concerns: End lost if reloaded before its write lands 1/6; run 3 accepts strip-first or report; seed 1 idle bankrupt 1995; readability at 1024)
Task 8: review Needs fixes — 3 Important (run 3 accepts strip-first or report-at-once and always reloads with 0 rivals moved, so mid-rival resume never exercised; early-reload End loss sidestepped silently; fixed 300 ms sleeps for scout/home saves)
Ruling T8-1: run 3 must exercise a real mid-rival reload — hold the rivals (a probe/test hook or a delayed worker for that run only) so at least one rival has moved and the save holds it, then assert the strip with the remaining rivals comes first, then the report, then End of the next year — Review Focus 1 asks for it in the browser — cost: a test-only hook
Ruling T8-2: the End lost when reloading within ms of End is a known limitation for the owner, not fixed in Phase 4 (the save stays consistent; the player presses End again); the check adds an immediate-reload sub-step asserting the page comes back consistent with no console error — cost if wrong: one extra click for a player who reloads instantly
Task 8: minor (deferred): status() assert at :545 redundant; run 6 string search lacks a positive control; endSaved rejection may go unhandled; years <= MOST_YEARS tautological; run 4 never reaches 2038/You win (seed 1 idle goes bankrupt 1995)
Task 8: fix round 1/5 (3 addressed, 0 open — real mid-rival reload with held worker, immediate-reload consistency sub-step, polls instead of sleeps; commits 1317100..9449d91)
Task 8: minor (deferred): the hold relies on useMap.ts assigning onmessage (fails loudly if changed); hold count includes any worker message after mapRunning
Task 8: complete (commits 5212187..9449d91, review clean after 1 fix round)
Final review: dispatched over c72a6ca..9449d91
Final review: With fixes — 2 Important (I-1 order confirm dialog confined to the Orders panel below the fold, End left enabled; I-2 Abandon while choosing deletes the previous map career) + minors; full suite, guard, map-career-check 7/7 and bundle check confirmed by reviewer
Final: Ruling: fix wave takes I-1, I-2 (with the choosing dialog relabelled), M-1 (probe desktop() before canDraw()), M-5 (refused note "cannot be resumed by this version"), M-2 (a node test that plays a map career to its last year through the store and asserts it ends) — all reach the owner's first session; cost if wrong: small
Final: Ruling: M-3 (reload while choosing returns to the first screen) stays as planned (Ruling P1) and is told to the owner as a known limit — cost if wrong: a re-rolled start
Final: Ruling: M-4 (a crash in the map career clears every save after Try Again) stays with today's policy (Decision 12); offered to the owner as a later change — cost if wrong: a crash costs other saves
Final: Ruling (declined-to-judge items): early raise prices = Phase 2 tuning; "of 60K" totals are the career's own components and B5 allows totals; rival tint on in-view tiles while choosing is B5; two tabs on one save out of scope as for classic saves; +12 KB first load is planned; Career preselected after classic is Decision 9; told-not-animated is Departure 5; full-state write per tweak is coalesced; instant-reload End loss is Ruling T8-2 — each stands as the plan or spec has it
Final: fix wave dispatched (FIX_BASE 9449d91)
Final: fix wave (I-1, I-2, M-1, M-5, M-2 addressed, 0 open; commits 9449d91..fbb3fb0); scoped re-review clean
Final: minor (deferred): no browser step leaves a question open across End (pure test covers it); Abandon during an in-flight resume untested (resume's career guard covers it); run 3 notes print out of order; plan doc quotes the old refused-note words as history; full-career test seeds depend on today's rules
Final: verified by controller at fbb3fb0 — tsc, eslint, npm test 207 files / 3714 tests pass; no-edited-tests guard prints nothing
Phase 4 complete (c72a6ca..fbb3fb0)
