# SDD ledger — plan: /home/user/StartUpWorld/docs/superpowers/plans/2026-12-03-map-career-phase-3.md

Spec: docs/superpowers/plans/2026-11-30-map-career.md (B3-B6, B17, C1-C3 Phase 3, A1 decisions 5-9 of 3 Dec 2026).
Owner approved this plan on 3 Dec 2026, including the separate map world (the plan's "departure" section). Branch map-career; the owner allowed pushing it (A1, decision 9).
Plan commit: 65cb0b7. Context files for dispatches: global-constraints.md (plan lines 28-181: Global Constraints, The checks, Review Focus, the departure, Decisions), shared-contract.md (plan lines 182-485: File structure, Shared contract).

## History before this ledger
- The plan was written and reviewed (2 reviewers, revised) by a workflow run of this session (wf_83252b7a-3bf), which also built Task 1 (65cb0b7..2482511, pushed). The owner then asked for this skill; the workflow was stopped while Task 1's review was running (no tree changes). Task 1's implementer reply is recorded in task-1-report.md. Task 1 now gets its review under this skill.

## Pre-flight scan
| Tasks | Produces → consumes | Found |
|---|---|---|
| 1 → 2 | MapScene types (src/world/types/map.ts), mapSceneFor → mapLayout/hexPicking/testKit | consistent: T2 consumes "Task 1's types"; T1 built at 2482511 per the contract |
| 1 → 3 | src/world/types/map.ts Task 1 part → T3 appends its part to the same file | append-only by design (File structure); no conflict |
| 2 → 3 | mapLayout, tileCentre, tileAtPoint, footingOf, mapFrame, cityMarks, pickColumns, pickTile, handScene → HexMapSystem, Interaction ground picker | consistent with Shared contract |
| 3 → 4 | createMapWorld, WorldUnsupportedError (MapWorld.ts), MapWorldHandle/Stats/ScreenMarks → mountMapWorld, MapWorldView, lab | consistent |
| 4 → 5 | window.__mapLab hooks, "Reload 3D view" → map-check.mjs | consistent |
| each task alone | tests vs code, created vs later-touched files | plan was reviewed for this by two reviewers and revised (65cb0b7); no self-contradiction found in the Files/Interfaces chain |
| Global | "no existing test file edited" guard | prints nothing at d18164c and at 2482511 |
Pre-flight: clean.

## Tasks
Task 1: ⚠️ resolved by controller — the reviewer could not see that mapViewFor shows a rival's office only in a seen city and the player's own everywhere; src/map/view.ts:16-17 filters cities to seen ones and offices to own or seen-city ones. Holds.
Task 1: complete (commits 65cb0b7..2482511, review clean)
Task 1: minor (deferred): a hand-built state can put the player's office on a fog-0 tile (scene holds a city on ground 3); unreachable in play (own office puts its tile in view); a test pinning the outcome would help Task 3.
Task 1: minor (deferred): offices' slot has no clamp to 3 (unreachable with four seats and one office per company per city); a comment would help.
Task 1: minor (deferred): runId is the same for a new career on the same seed and size; Phase 4 should know.
Task 2: dispatched implementer (sonnet), BASE 2482511, agent a546e5de8b70d45d3
Task 2: implementer DONE 463fd0d; report notes code was written before tests and RED was produced by moving the modules aside (process deviation, recorded for the reviewer)
Task 2: review dispatched (sonnet) on 2482511..463fd0d; commit pushed early to protect it from a container restart (review gate unchanged)
Task 2: ⚠️ resolved by controller — "no existing test file edited" guard run at 463fd0d prints nothing; the commit adds five new files only.
Task 2: complete (commits 2482511..463fd0d, review clean)
Task 2: minor (deferred): mapLayout.test "the whole map's frame" builds a CameraRig and only asserts toBeDefined on its projection (the bounds are checked by hand formulas); tie it to the rig or drop the rig.
Task 2: minor (deferred): hexPicking.test.ts:210 HEX_INNER declared after use and hard-codes 0.5; import HEX_SIZE.
Task 2: minor (deferred): mapLayout.ts:73 origin is {-0,-0} on a 1x1 map (no bug today; a +0 normalisation is cheap).
Task 2: process note: implementer wrote code before tests and produced RED by moving modules aside; reviewer found the tests exercise real behaviour (lattice check against src/map/hex.ts, camera lean, edges).
Task 3: dispatched implementer (opus), BASE 463fd0d, agent a4630e42fc6d92157; carried pointers to Task 1 and Task 2 minors
Task 3: implementer DONE_WITH_CONCERNS 20843f8 (observations only: stale hover label until the pointer moves; float32 test tolerance; parked finding (a) drawn as a dimmed city on steel land, pinned by a test; two guards beyond the brief). tests 3,518 pass; office-check exit 0; both map sizes 17 draw calls. Pushed. Review dispatched (opus) on 463fd0d..20843f8.
Task 3: ⚠️ resolved by controller — tsc/eslint/test/build: GitHub CI on 20843f8 (below); office-check exit 0 is the implementer's run on this exact code; MapWorld's WebGL behaviour and the pieces' look are proven by Task 5's map-check by design (plan).
Task 3: complete (commits 463fd0d..20843f8, review clean)
Task 3: minor (deferred): hover label not re-reported when a new scene changes the same tile's label; setMap does not mark hover dirty (ring may lag 0.25 s). Phase 4's hover chip should re-report.
Task 3: minor (deferred): mapPieces "a tile fits its hex" does not pin pointy-top orientation.
Task 3: minor (deferred): locate allocates a hit object per frame while a tile is selected.
Task 3: minor (deferred): Interaction.ground.test lacks hover+selected rings on two tiles, and a registered entry holding the selected key with a picker set.
Task 3: minor (deferred): dead `if (!mesh) continue;` in drawCities.
Task 4: dispatched implementer (opus), BASE 20843f8, agent a9d01bb0034cde7c3; carried pointer to Task 3's hover minors
Task 3: CI on 20843f8 green (typecheck, lint, test, build)
Task 4: implementer DONE_WITH_CONCERNS 8689965 (observations: hover line keeps old word after load until pointer moves (Task 3 parked); new build input split app chunks: main 252->185 kB plus a shared 70 kB chunk; small extras beyond brief; createMapLab throws if the asked map can't be built). 3,547 tests; office-check exit 0; lab 17 draw calls. Pushed.
Task 4: review (opus): spec ✅, Needs fixes — 1 Important: mapLab.ts:183-187 a failed build discards its cause (no console.error); test needs a console.error spy.
Task 4: ⚠️ items: suite/tsc/eslint/office-check from report — GitHub CI on 8689965 green; browser look is Task 5's check; fence: new files import only src/world and zustand (reviewer read imports) and boundary.test passes in CI.
Task 4: minor (deferred): race's preloaded `format` chunk now holds ~2-3 kB of inert MAP_CAREER config (no three, no map code); MapWorldView chunk imports mapLayout/mapWords back from the mapLab entry chunk (note for Phase 4 routing).
Task 4: minor (deferred): CityLabels reads lab.handle() during render; use useSyncExternalStore; `placed` not cleared on world/map change (one stale frame).
Task 4: minor (deferred): STATUS_WORDS and number copied from labWords.ts instead of exported/shared.
Task 4: minor (deferred): each keystroke in a number field rebuilds the map synchronously (slow on 128x80 with many years).
Task 4: minor (deferred): a first map that cannot be built throws in createMapLab with no fallback.
Task 4: minor (deferred): mountMapWorld duplicates mountWorld's guard (plan-mandated; owner approved; shared guard waits for Phase 4 Task 4).
Task 4: fix round 1/5 (1 addressed, 0 open — failed build now logs its cause; commits 8689965..153b8eb)
Task 4: minor (deferred): mapLab.test.ts:118 console.error spy restored after the expects, not in finally/afterEach.
Task 4: minor (deferred): typing in a number field logs one console error per keystroke while a seed cannot be drawn.
Task 4: complete (commits 20843f8..153b8eb, review clean after 1 fix round)
Task 5: dispatched implementer (sonnet), BASE 153b8eb
Task 5: implementer DONE 8f5890e: map-check exit 0 twice; 17/17 draw calls revealed, 6/7 start maps; hover 20/20 both sizes; cities 14/14 and 48/48; quiet 0 frames; reload brings 900 tiles back; twenty mounts clean. Pushed. Review dispatched (sonnet).
Task 5: ⚠️ resolved by controller — project() after load and hovered() kinds are runtime properties proven by the implementer's two passing runs (corners 1046 px apart; hover 20/20); controller viewed the 36x25 revealed and start screenshots: map reads clearly, fog hides all but the home patch.
Task 5: complete (commits 153b8eb..8f5890e, review clean)
Task 5: minor (deferred): map-check.mjs:335-339 a city can pass trivially if its tile is already hovered (move the pointer off first).
Task 5: minor (deferred): :290 early return skips the console check (failure still recorded).
Task 5: minor (deferred): run 7 does not fail on console lines on the no-WebGL page (by design).
Task 5: minor (deferred): run 5 does not check a selection on a tile the new map lacks (Task 3's test covers it).
Final review: dispatched (opus) on 65cb0b7..8f5890e with the ledger's deferred minors for triage
Final review (opus): With fixes. Important 1: stale hover label after a new scene under a resting pointer; setMap does not mark hover dirty. Important 2: MapWorldView exposes no selection (onSelect/selected) though plan Decision 11 assumed the start view needs nothing more; Phase 4 Task 5b needs it.
Final: minor (deferred): HexMapSystem recomputes company colours per tile per show (allocations at 128x80).
Final: minor (deferred): MapWorld.setMap wakes the loop even for the same scene object (direct handle callers).
Final: minor (deferred): mapMarks uses the rig's viewport with no inset (harmless).
Final: carry into Phase 4 plan: runId needs a career identity (same seed and size keeps old camera/selection); shared one-world guard at routing; recheck race format chunk at routing; Interaction.ground tests for two rings and entry-held selected key when selection is used.
Final: Declined-to-judge lines recorded by reviewer (rival banner in long-seen city per mapViewFor; city ids as React keys; 128x80 playability per D1 q4; phone/keyboard per decision 8; Phase 5 world swap; one world vs two; look screenshots) — Ruling: all stand as out of Phase 3's scope per plan/owner decisions — cost if wrong: revisit in Phase 4/5.
Final: fix wave dispatched (opus) for Important 1 and 2, plus running and recording the plan's Done-when checks, FIX_BASE 8f5890e.
Final: fix wave DONE 8301f56, 8c63671 (pushed). Done when at 8c63671: tests 3,558 pass; guard empty; build ok; map-check, office-check, world-check, career-check exit 0; both sim diffs empty. CI green on 8c63671. Re-review dispatched.
Final: re-review of fix wave: both findings ADDRESSED, no new breakage. Final review clean. Phase 3 done at 8c63671.
