# Ledger: map career Phase 1

The running record of the plan `2026-11-30-map-career-phase-1.md`: how it was run, what each task did, what its
review found, and every decision taken where the plan left something open. The briefs, reports and review
packages it mentions were scratch files and are not kept; the commits it names are the record.

## Standing rulings on how this plan is run

- Ruling: a task reviewer runs after Tasks 5 to 12 only; Tasks 1 to 4 rest on their own tests and my read of the
  report — the owner approved exactly this on 30 Nov 2026 ("Say so if you want a reviewer on every task") — costs:
  a defect in tasks 1 to 4 is caught only by later tasks or the final review.
- Ruling: models — implementers: T1 T2 T3 T6 T8 T12 sonnet; T4 T5 T7 T10 T11 opus; T9 fable. Reviewers: sonnet for
  T5 T6 T8 T12, opus for T7 T9 T10 T11; final whole-branch review on fable. Implementers at effort high (owner's
  recorded preference). — the owner flagged subagent usage on 30 Nov 2026 — costs: a cheaper model may need a fix
  round; escalate one tier if it does.
- Ruling: no new worktree; work in the main checkout on map-career as the owner asked.

## Pre-flight scan

| Tasks | Produces against consumes | Found |
|---|---|---|
| 2 ↔ 3 | `TileIndex` declared in hex.ts, re-exported by types.ts | Ruling: types.ts re-exports it from hex.ts; hex.ts imports nothing from types.ts |
| 3 ↔ 4 | types, `MapRules.grid.noiseCell`, `MAP_TEST` | agree |
| 3 ↔ config | config.ts imports `CityType` from src/map/types.ts as a type only | agree; no runtime cycle |
| 4 ↔ 5 | `generateMap` gives spread and tries; Task 5 needs `Generated.fallback` | Ruling: fallback = spread > homes.maxSpread |
| 5 ↔ 6 | reach.ts and fog.ts created in 5, extended in 6 | agree |
| 5 ↔ 7 | `emptyBook`, `buildMapState`, `handMap` | agree |
| 7 ↔ 9 | `startYear` in year.ts (7), `endYear` added (9); `offWork`, `climateFor` | agree |
| 8 ↔ 9 | `spreadByWeights`, `takeFromTiles`, `splitTileMarket` | agree |
| 9 ↔ 10 | `endYear`, `resolveYear`; Task 10's report-note test needs them | agree |
| 9 kit | `oneTileCareer(config)` but the parity test needs "the same setup" | Ruling: `oneTileCareer(config, setup = FOUR_SEATS)`; tell Task 9's implementer |
| 10 ↔ 11 | `takeRivalTurn`, `takeBaselineTurn`; runMap.ts created in 11 with `playMapCareer` | agree |
| 11 ↔ 12 | runMap.ts extended; index.ts created in 11 | agree |
| 12 ↔ 1 | sim.ts, args.ts and runCareer.ts change; the saved reports must still match | agree: exports only, usage text is not in a report |
| 12 args | "no existing test file is edited except one line" but another args test may pin the usage text | Ruling: update any expectation that pins the mode or usage text, and report it |

| Task | Its own text | Found |
|---|---|---|
| 1 | copies `digest` from raceGolden.test.ts | plan-mandated duplication of 8 lines: a test file exports nothing. Ruling: accept |
| 2 | tile 899's neighbours "2 or 3" | it has 3; the test may assert 3 |
| 3 | `MAP_CAREER.map` and `MAP_DESIGN` are two equal literals | plan-mandated, as CAREER and CAREER_DESIGN. Ruling: accept |
| 4 | 225 water, 135 hills = floor(900 × share) | agree |
| 5 to 8 | tests against code | agree |
| 9 | mirrors about 210 lines of resolveTurn's sequence | plan-mandated duplication the owner approved (option b). Ruling: a reviewer finding on it is adjudicated as accepted; the parity test is the guard |
| 10 to 12 | tests against code | agree |

## Progress

- Task 1: dispatched, BASE c068244 (sonnet)
- Task 1: complete (commits c068244..7f40337, no reviewer by ruling; controller checked the diff)
- Task 2: dispatched, BASE 7f40337 (sonnet)
- Task 2: complete (commits 7f40337..dadaf41, no reviewer by ruling; controller checked exports and tests). Note for later briefs: the fence is plain text, so no comment in src/map may spell a forbidden word (window., document., Math.pow and so on).
- Task 3: dispatched, BASE dadaf41 (sonnet)
- Task 3: complete (commits dadaf41..aafb6db, no reviewer by ruling; controller read types.ts, MAP_CAREER.map and testKit.ts against C2, B18 and B14: they match)
- Task 4: dispatched, BASE aafb6db (opus)
- Task 4: complete (commits aafb6db..7721bdd, no reviewer by ruling; DONE_WITH_CONCERNS)
  - Concern: on the design numbers 536 of seeds 1 to 1,000 fall back (no try in 50 within spread 0.10); median kept spread 0.105, 90th percentile 0.176, worst 0.304. One draw costs about 0.07 ms.
  - Ruling: an observation about a number, not a defect; no rule changes. After Task 12, measure the fallback share against `map.homes.tries` and tune that one number in MAP_CAREER if it helps (the owner allows tuning numbers), logging it in docs/map-career-rules.md and replacing the "equals at the start" config test — the bar of 0.10 is the owner's fairness rule, and draws are cheap — costs if wrong: half of all maps stay less fair than B3 intends until Phase 2.
- Task 5: dispatched, BASE 7721bdd (opus); reviewer after it: sonnet
- Task 5: implemented 4684ea8 (DONE_WITH_CONCERNS: buildMapState throws when a company with users reaches no demand; extra export cityOf; both noted as observations). Review dispatched (sonnet).
- Task 5: complete (commits 7721bdd..4684ea8, review clean: spec ✅, approved, 4 Minor not acted on). ⚠️ items resolved: the trailer "Claude Fable 5.2" is the plan's constraint and stays; test evidence is in the report.
  - Note for later briefs: `buildMapState` throws when a company with users reaches no demand, so every hand-built map must give the Incumbent (seat 3 of FOUR_SEATS, 10K users) an office that reaches land. `reach.ts` also exports `cityOf`.
- Task 6: dispatched, BASE 4684ea8 (sonnet); reviewer after it: sonnet
- Task 6: implemented 64e5eb9 (DONE). Review dispatched (sonnet).
- Task 6: complete (commits 4684ea8..64e5eb9, review clean: spec ✅, approved, 4 Minor cosmetic not acted on). ⚠️ resolved: `tilesWithin` clipping is tested in Task 2's hex.test.ts; `inView` is exercised by Task 5's and Task 6's fog tests.
- Task 7: dispatched, BASE 64e5eb9 (opus); reviewer after it: opus
- Task 7: implemented 9336929 (DONE_WITH_CONCERNS: 'unavailable' listing blocker given its own sentence; offices.staff read nowhere, a literal 1 is used; free actions never blocked by cash; scouted.revealed = tiles newly seen). Observations; review dispatched (opus).
- Task 7: complete (commits 64e5eb9..9336929, review clean: spec ✅, approved, no Critical or Important)
  - ⚠️ resolved: the trailer is present (checked with git log).
  - Ruling: the finance hub's × 1.1 is read from the offices the company has at the moment a valuation is worked out, so a hub branch opened earlier in the turn counts for a raise taken after it — B7: "Actions take effect at once, in the order given" — costs if wrong: a one-line change in `climateFor`'s callers. Task 9's implementer adds the sentence to ruling 3 in docs/map-career-rules.md.
  - Task 7: minor (deferred): `map.offices.staff` is never read; `offWork` and the open-office check use a literal 1 (the plan's contract wrote it so, B18 lists the number). For the final fix wave: give `offWork` the config and read `staff`.
  - Task 7: minor (deferred): `costOf` and `effectOf` each work the cost out; `costOf` ends in `default: return 0`, so a later paid action kind would skip the cash check silently.
  - Task 7: minor (deferred): the order kinds are listed twice (`Order` type and `ORDER_KINDS`).
  - Task 7: minor (deferred): `withCompany` in actions.ts and `withMapCompany` in testKit.ts are the same helper.
  - Task 7: minor (deferred): close a branch and reopen one in the same city the same year, and a second campaign there is allowed (B7: once per city a year); harmless, only one takes effect.
  - Task 7: minor (deferred): `listingBlocker`'s "unavailable" gets an invented sentence; it cannot happen in a map career.
  - Task 7: minor (deferred): untested orderings in `actionBlocker` (no orders left before "not seen" / "No such tile"; cost last); no cost test on an era whose salary differs from the base.
- Task 8: dispatched, BASE 9336929 (sonnet); reviewer after it: sonnet
- Task 8: implemented b823775 (DONE). Note for Task 9: `takeFromTiles` is not clamped; pass a total at most the tile users' sum. Review dispatched (sonnet).
- Task 8: complete (commits 9336929..b823775, review clean: spec ✅, approved, no Critical or Important)
  - ⚠️ carried into Task 9's dispatch: `takeFromTiles` does not clamp; its total must be at most the tile users' sum.
  - Task 8: minor (deferred): `splitTileMarket` would give NaN if positive finite weights summed to Infinity (cannot happen with real pulls); `takeFromTiles` relies on `splitByWeights`' rounding never exceeding a tile's users when the total equals the sum (100 random cases pass).
- Task 9: dispatched, BASE b823775 (fable); reviewer after it: opus
- Task 9: implemented 361fed4 (DONE_WITH_CONCERNS). Parity: all 100 seeds reach 2038 and match the career every year (3.3 s); a second parity case seats a newcomer (12 seeds). `npm test` 17.1 s, 3346 tests. resolveTurn.ts diff checked by the controller: the eight `export` keywords and the comment, nothing else.
  - Observations, not defects: year.ts is 640 lines; the builder added rulings 16 to 20 to docs/map-career-rules.md (off-work = left out of the split, as the raiser; year end reads offices as they stand; lastCosts leaves out the poach fee; no non-metro city for a newcomer throws; the empty log after the game's end); `resolveYear` throws on a state stopped mid-year (Task 11 finishes the turns and calls `endYear`); `handMap` takes an optional setup.
  - Review dispatched (opus).
- Task 9: complete (commits b823775..361fed4, review: spec ✅, approved, no Critical; 1 Important labelled plan-mandated)
  - Ruling: the Important finding (about 100 to 210 lines of the career's year mirrored in year.ts: closeBooks, endings, doWork, closeAccounts, step 14) stands as built — the owner approved option (b) with mirrored lines on 30 Nov 2026, and the parity test (112 careers, exact JSON) is the guard — costs if wrong: a career rule change must be made twice; the reviewer's later fix (extract `closeCompany` and an endings helper in resolveTurn.ts under both golden tests) goes to the owner as an option.
  - ⚠️ resolved: trailer present (git log); "one person fewer in the split" means ruling 16's reading, which B6 ("as a raise does") and parity in raise years require; rulings 16 to 20 are the builder's and go to the owner in the final report, 16 and 17 first.
  - Task 9: minor (deferred): docs/map-career-rules.md:88-90 and year.ts:4-5 claim parity "to the last character" with one exception; a poach year and a raise year with deep layoffs (ruling 6) differ too. Fix the wording.
  - Task 9: minor (deferred): `endYear` is about 155 lines with steps 11 to 14 and the log inline; year.ts is 640 lines.
  - Task 9: minor (deferred): with `null` settings a refit is silent (the career's behaviour), so Review Focus 6's note appears only when settings were sent.
- Task 10: dispatched, BASE 361fed4 (opus); reviewer after it: opus
- Task 10: implemented a4763f8 (DONE_WITH_CONCERNS). Review dispatched (opus).
  - Finding: on generated maps no rival ever opens an office in Phase 1. Cities are at least 5 hexes apart (`cities.minSpacing`), the start fog reveals 4 (`fog.startRadius`), and rivals get scouting only in Phase 2, so a rival never sees a city to expand to. Seeds 1 to 20, 10 years: rivals opened 0 offices, the baseline bot 32 (MAP_TEST) and 27 (MAP_CAREER_DESIGN).
  - Finding: ruling 15's expand score is negative at the plan's market sizes (turn 1: a branch worth about $9,000 against $70,000 to $130,000), so the rival tests run with `newUsersScale` 20 on a crowded hand board.
  - Ruling: accept both for Phase 1 and change nothing in the build plan's rules — the build plan gives rivals "a map layer that only expands for now" and makes Phase 2 ("Rivals and balance") the owner of scouting, the three personalities and the score's final form; Phase 1's goal is an engine that plays, replays and reports — costs if wrong: Phase 1's simulator shows only the bot expanding, so whole-career runs exercise rivals' branches only through the Incumbent's two starting ones. Task 12 records both findings in docs/map-career-rules.md for Phase 2, and the owner hears them in the final report with the options (rival scouting by B14's own rule; reading "demand newly reached" as a share of all users in the market, which is public, not of the year's new users).
- Task 10: complete (commits 361fed4..a4763f8, review: spec ✅ with one Minor deviation, approved, no Critical; 1 Important labelled plan-mandated)
  - The Important finding is the one already ruled on above (rivals never expand on generated maps; the score is negative): accepted for Phase 1, recorded for Phase 2 by Task 12, and put to the owner in the final report. The reviewer confirmed it from the config values.
  - ⚠️ resolved: trailer present (git log).
  - Task 10: minor (deferred): mapLayer.ts:81-82 reads rivals' `launched` and `out` from `state.companies`, not from the view (same values; the read rule's letter).
  - Task 10: minor (deferred): the runway check adds only the new branch's rent, so two branches opened in one turn can leave a rival slightly under its minimum (the brief's formula).
  - Task 10: minor (deferred): no test pins ruling 15's terms (favour, share against visible rivals, tier price, noise); the determinism test runs where rivals have no candidates; `scoutChoice`'s "reveals nothing" branch and `baseline.scouts: false` are untested.
- Task 11: dispatched, BASE a4763f8 (opus)
- Task 11: implemented dbad8c3 (DONE). 200 bot careers replay identically; resume after any mover matches; no earlier task needed a fix. replay.test.ts about 22 s; npm test 27.6 s. Review dispatched (sonnet: the diff is 4 small files, so the ruling's opus is scaled down).
- Task 11: complete (commits a4763f8..dbad8c3, review clean: spec ✅, approved, no Critical or Important). ⚠️ resolved: the trailer follows the plan's constraint; test evidence is in the report.
  - Task 11: minor (deferred): src/map/index.ts is hand-kept and no test compares it with the modules' exports.
  - Task 11: minor (deferred): the resume test runs the remaining movers through `takeRivalTurn`, assuming no player seat moves later (true today: the player always moves first).
- Task 12: dispatched, BASE dbad8c3 (sonnet); reviewer after it: sonnet
- Task 12: implemented aa743e6 (DONE). sim:map: 1,000 careers in 58.5 s; fallback 53.6%; on the starting numbers four of five targets fail narrowly (Incumbent 42.9%, bot wins 35.1%, ends early 39.5%, lists 36.9%; lead 35.1% passes). Review dispatched (sonnet).
- Task 12: complete (commits dbad8c3..aa743e6, review clean: spec ✅, approved, no Critical or Important). The reviewer checked from the diff that the race's and the career's paths in scripts/sim.ts, args.ts and runCareer.ts are untouched.
  - Task 12: minor (deferred): runMap.test.ts's "records the map's facts" checks only types and >= 0; compare with the play's own state and logs.
  - Task 12: minor (deferred): the report's branches table counts the Incumbent's two starting branches, so "Incumbent 100% with a branch" is not expansion; subtract them or say so.
  - Task 12: minor (deferred): the career report's "Loophole checks: none run" and "not measured" blocks print in every map report; `foundedOf` in runMap.ts twins a private helper of runCareer.ts.
  - ⚠️ resolved: the 1,000-career report shows 0 branches for the Blitzscaler and the Bootstrapper at every checkpoint year and only the starting two for the Incumbent, which bears out finding 2.
- Fairness measured by the controller (seeds 1 to 1,000, `drawMap`): tries 50 → 53.6% fall back; 100 → 28.1%; 150 → 15.3%; 200 → 8.4%; 250 → 5.1%; 300 → 2.9%; 400 → 1.1% (worst kept spread 0.141, average 80.9 draws, 0.070 ms a draw).
- Ruling: tune `map.homes.tries` 50 → 400 in MAP_CAREER as an added Task 13; MAP_DESIGN keeps 50 — the owner allows numbers to be tuned with the reason logged, and the fairness bar is the owner's rule — costs if wrong: one number to set back; maps for a given seed differ from the starting numbers'.
- Task 13: dispatched, BASE aa743e6 (sonnet); no reviewer of its own: the final whole-branch review covers it
- Task 13: complete (commits aa743e6..19934ff; no reviewer of its own). sim:map on the tuned number: fallback 1.1%, median kept spread 0.073; targets: Incumbent 46.2% FAIL, bot wins 33.2% PASS, ends early 40.8% FAIL, lists 37.8% FAIL, lead 36.4% PASS; 53.4 s.
- Done-when check 2, first pass at 19934ff: `npm run sim` and `npm run sim:career` on seed 1 match the saved reports with times masked (both diffs empty).
- Final whole-branch review (fable) of c068244..19934ff: ready to merge with fixes. No Critical. The reviewer ran `npm test` (3,370 pass) and fuzzed 100 careers with 15,534 random legal actions: no invariant broken.
  - Important 1: the baseline bot traps itself at one worker (opens branches until two people work, a 40/40/20 split of two has no recruiter, it never hires again): median team 3 at every checkpoint year; the recorded targets are this bot's. Ruling: record it as finding 4 in the rules record in the fix wave and change no bot — the bot's policy is the build plan's Task 11 wording, so changing it is the owner's call — costs if wrong: Phase 2 starts by fixing the bot before it can read any target.
  - Minors taken into the fix wave (fix-wave-brief.md): one function for the year's new users; `offices.staff` and `cities.count` read; config tests on MAP_DESIGN; the tuned run and the parity wording in the rules record; `costOf` exhaustive; four test gaps; the branches table's note; the fence and the exponent operator; a small fuzz test.
  - Left for the owner (not built): the bot's policy; a poach's roll keyed by action count (a free settings action shifts it; B2 as written); the finance hub counted for a branch opened and closed in one turn (ruling 3's "at the moment"); rival scouting and the expand score; commit aa743e6's trailer names Sonnet 5.5 where the other twelve name Fable 5.2.
  - Deferred to Phase 2 or later by the reviewer's triage: the T7 second campaign, order-kind list, `withCompany` twin and "unavailable" sentence; T8 numeric edges; T9 `endYear` length and the silent refit on null settings; T10 rivals read from state, the two-branch runway check, ruling 15's terms; T11 hand-kept index and the resume test's assumption; T12 empty loophole blocks and `foundedOf`.
- Fix wave: dispatched, FIX_BASE 19934ff (opus)
- Fix wave: implemented 19934ff..76731b1 in three commits (f488fed, 597b583, 76731b1), DONE_WITH_CONCERNS: all ten fixes done; 161 files, 3,377 tests pass; the new fuzz takes about 3 s (14 poaches, 171 closures, 510 campaigns).
  - Observations: the three commits' trailer names Opus 5.5 (the model that wrote them), not the plan's Fable 5.2; `fittedSettings` now takes the config; ruling 6's text still describes `offices.staff` 1; fix 4 also moved one more line of config.test.ts to MAP_DESIGN.
  - Trailers across the branch are now mixed: twelve commits name Fable 5.2 (the session's model, which the plan's constraint asked for, though Sonnet, Opus and Fable subagents wrote them), aa743e6 names Sonnet 5.5, and the fix wave's three name Opus 5.5. No history is rewritten; the owner hears it.
  - Scoped re-review dispatched (sonnet). The "Done when" checks are running at 76731b1.
- Fix wave: re-review (sonnet) of 19934ff..76731b1: all ten findings ADDRESSED, no new Critical or Important breakage, no behaviour change at the shipped numbers. Minor left: ruling 6's text in docs/map-career-rules.md is written for `offices.staff` 1.
- Final review clean after its one fix wave. Head 76731b1.
- "Done when", run by the controller at 76731b1:
  - `npm test`: 161 files, 3,377 tests pass in 28.8 s, with `careerGolden.test.ts` and `raceGolden.test.ts`.
  - `npm run sim` and `npm run sim:career` on seed 1 against the reports saved in Task 1, times masked: both diffs empty.
  - `npm run sim:map`: 1,000 careers in 53.2 s, report printed. Targets: Incumbent 46.2% FAIL; bot wins 33.2% PASS; ends early 40.8% FAIL; lists 37.8% FAIL; leader of 2010 36.4% PASS. Fairness fallback 1.1%.

## After Phase 1: the owner's decisions of 1 Dec 2026

The final report left six points open. The owner took the recommendation on each.

- Decision 1, built as 6624550: the baseline bot opens a branch only while `baseline.minWorkers` (3) people stay at work (ruling 22; a number added to B18).
- Decision 2, built as 3a98f5a: a rival's expand score counts the users in the market, not only the year's new ones (ruling 15 reworded). Rivals still cannot see a city without scouting, which is Phase 2's.
- Decision 3, built as 3d68bd5: a finance hub lifts a valuation only for an office that was open as the year opened (rulings 3 and 17 reworded).
- Decision 4, built as 2a0d682: a poach's roll is keyed by the seed, the year and the company (ruling 21, in place of B2's key for a poach).
- Decision 5, in ecd12f6: rulings 16 to 20 are confirmed by the owner.
- Decision 6: the commit trailers stay mixed; no history is rewritten.
- Review (sonnet) of 087df84..ecd12f6: spec ✅, approved, no Critical or Important. Minor (deferred): the test "the baseline bot hires after its first branch" asserts exact counts (3 of 10 seeds in the game in 2010, all 3 grown) that any later rule or number change will move.
- Checks at ecd12f6, run by the controller: `npm test` 161 files, 3,384 tests, 28.3 s, both golden tests and the parity test among them; `npm run sim` and `npm run sim:career` on seed 1 match the saved reports; nothing under `src/engine` changed.
- `npm run sim:map` on the new rules, 1,000 careers: Incumbent 34.4% PASS; bot wins 38.2% FAIL; ends early 56.7% FAIL (median year 1995, before the bot has a branch); lists 43.7% PASS; leader of 2010 40.2% PASS. The bot's median team at the checkpoint years is 3, 9, 34, 123, 150, 150, where it was 3 throughout.
- The "Done when" comparison's mask was too narrow: a batch that takes 100 seconds or more shifts the padding before its time, and the diff showed three lines that differed in spaces only. The plan's commands now mask the padding too (`s/ +[0-9]+\.[0-9]s/ Xs/g`).
- Under heavy load the two slowest tests can pass their limits (the 200 replayed careers, 120 s, normally 20 to 28 s; the generator's sweep, 60 s). They passed on every run on a quiet machine.
