# Map Career Build Plan: StartUpWorld as a 4X

> **For agentic workers:** Build one phase at a time (Part C). For each phase: explore, give the owner a short plan and
> wait for his OK; then write the phase's task plan to `docs/superpowers/plans/` with superpowers:writing-plans and
> carry it out with superpowers:subagent-driven-development (recommended) or superpowers:executing-plans. An agent
> without those skills follows the same steps by hand. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Turn the career into a turn-based 4X on a generated hex map: one company from 1990 to 2038 against three
computer-run rivals, built on the career's tested rules and balance.

**Architecture:** A pure, seeded map engine in `src/map/` sits on top of the career engine in `src/engine/`. A year
plays in Civilization's sequence: the player's actions take effect at once, then each rival acts in turn on the board
as it stands, then the year resolves through the career's fourteen steps, with the market split tile by tile. Rivals
have two layers, the career's company planner and a new map layer. They run in a Web Worker in the browser and
directly in node for the simulator. A new `HexMapSystem` draws the map in the existing three.js world.

**Tech Stack:** React 19, TypeScript, Zustand, Tailwind 3, Vite 7, Vitest 4, three 0.187.0 (pinned, `WebGLRenderer`,
no react-three-fiber), and IndexedDB through the browser's own API.

**Spec:** Part B of this file is complete on its own. The reasoning and the game-design precedents behind it are in the
Phase 0 spec, `docs/superpowers/specs/2026-11-30-4x-map-design.md`; the claude.ai project keeps a copy under
`claude/specs/`. Where the two differ, this file wins.

## Global Constraints

- Browser only: no Steam build and no desktop app.
- `three` stays at 0.187.0 with `WebGLRenderer`, mounted from one `useEffect`; no react-three-fiber.
- No new framework or heavy dependency. IndexedDB through the browser API, with no wrapper library.
- `src/map/` and `src/ai/map/` are pure: no React, DOM, three.js, clock or `Math.random`.
- Every roll comes from `streamSeed`. New `STREAM` ids are appended; existing ids never change.
- Every number lives in `src/config.ts` under `MAP_CAREER`. `MAP_CAREER_DESIGN` in `src/config.design.ts` keeps the
  starting values, as `CAREER_DESIGN` does.
- The Quick race and today's career do not change. These stay identical: `src/sim/raceGolden.test.ts`, the career golden
  test added in Phase 1, the career black-box tests, and the `npm run sim` and `npm run sim:career` reports on seed 1
  (timings aside).
- The map career runs only where WebGL 2 works and `(min-width: 1024px) and (pointer: fine)` matches (`canDrawOffice`
  and `DESKTOP_QUERY` in `src/ui/officeView.ts`). Elsewhere, "Career" is today's career in 2D.
- Under 100 draw calls on a 128×80 map.
- Original look, names and words: no art, names, interface or music from Civilization or any other game.
- A new branch and small commits; never merge into `main` or deploy. (Since 3 Dec 2026 the work runs in a cloud session that pushes this branch; A1, decision 9.)
- Ask the owner before changing a rule. Numbers may be tuned freely, each change logged with its reason.

## Review Focus

1. **A seat changes hands.** A company goes out and a newcomer later takes its seat. The newcomer must inherit no
   offices, tile users, fog or orders from the company before it. Pinned in Phase 1, Task 8.
2. **The player is poached after setting the year's split**, so the split asks for more people than remain. The year
   end refits it with the career's note ("Team split refitted to …"). It must not throw or pay a person who has left.
   Pinned in Phase 1, Task 8.
3. **A company opens a year with cash at or below $0**, for instance the year after a rescue. Every order with a cost is
   blocked and gives its reason; free actions still work. Pinned in Phase 1, Task 7.
4. **A game is saved partway through the rivals' turns and resumed.** The rivals still to move choose the same actions,
   and the year ends identically. Pinned in Phase 1, Task 10.
5. **Empty cases**: a tile no company reaches, private candidates nobody can hire, one company left in the game. No
   division by zero; unserved users are counted, and spare private candidates join the shared pool. Pinned in Phase 1,
   Task 9.

---

## How to use this file in VS Code

1. Save this file in the repo as `docs/superpowers/plans/2026-11-30-map-career.md`, beside the career's plans.
2. Open the repo in VS Code with your coding agent. Claude Code with the superpowers plugin fits best, since the repo's
   plans were written for it. GitHub Copilot's agent mode or Codex can follow it too, because every file, name, number
   and check is written out.
3. Make the branch and commit this file to it:
   `git switch -c map-career && git add docs/superpowers/plans/2026-11-30-map-career.md && git commit -m "docs: map career build plan"`.
4. Paste the Phase 1 prompt below. When the agent says a phase is done, run that phase's "Done when" checks yourself
   before you start the next one.

**Prompt for Phase 1**

```text
Read docs/superpowers/plans/2026-11-30-map-career.md in full. Then read docs/career-rules.md, src/engine/index.ts,
src/engine/types.ts, src/engine/resolveTurn.ts and src/config.ts, and explore the rest of the repo as far as you need.

Give me a short plan for Phase 1 only: what you will build, what you will reuse, the files you will add or change,
which way endYear will reuse the career's fourteen steps (option a or b in Phase 1, Task 8), and anything in the build
plan that clashes with the code as it is. Wait for my OK before writing code.

After my OK, stay on the branch map-career. Write the Phase 1 task plan to docs/superpowers/plans/ (use
superpowers:writing-plans if you have it), then build it task by task, test first, with a commit per task. Don't push
or deploy. Ask me before changing any rule in the build plan; tune numbers freely and log why. When Phase 1 is done,
show me each "Done when" check and its output.
```

**Prompt for each later phase** (put the phase number in place of N)

```text
Read docs/superpowers/plans/2026-11-30-map-career.md, Phase N in Part C, plus docs/map-career-rules.md and the task
plans of the phases before it. Give me a short plan for Phase N: what you will build, reuse, add and change, and any
clash with the code as it is now. Wait for my OK. Then write the Phase N task plan to docs/superpowers/plans/ and build
it test first, with a commit per task, on the branch map-career. Don't push or deploy, and ask me before changing a
rule. Finish by showing me each "Done when" check and its output.
```

**Which way to run it.** Claude Code with superpowers offers two ways:

- **Subagent-driven (recommended).** A fresh subagent builds each task, and a fresh reviewer checks it before the next
  task starts. The whole branch gets a final review. This is the most thorough way, and it costs a fresh context per
  task and per review.
- **Native.** One session builds every task, then one reviewer checks the branch. This is faster and cheaper, with no
  independent review until the end.

Subagent-driven fits this plan. The engine's tasks hand their types to each other, and a mistake in the rules does not
crash anything: it quietly shifts the balance or breaks replays. A reviewer on each task catches that early. The
career was built the same way.

---

## Part A. Decisions and assumptions

### A1. What the owner has decided

| # | Decision | When |
|---|---|---|
| 1 | A turn-based strategy game in the style of Civilization V, against computer-run rivals | 30 Nov 2026 |
| 2 | A browser game: no Steam build, no desktop app | 30 Nov 2026 |
| 3 | three.js stays the 3D engine | career spec, carried over |
| 4 | Phase 0, the spec, comes before any code | 30 Nov 2026 |
| 4.1 | **(b) Civilization's sequence**: your orders take effect at once, then each rival moves in turn, seeing your moves | 30 Nov 2026 |
| 4.2 | **One mode, the career**: the map game is the career, not a third mode | 30 Nov 2026 |
| 4.3 | **(a) Business rivalry on the map**: companies compete for tiles; where two reach the same tile, its users split by pull using the race's formula, tile by tile; poaching stays; a weakened rival can be bought out | 30 Nov 2026 |
| 4.4 | **(a) Desktop browsers with WebGL 2 and a window of 1024 px or more**; phones and machines without WebGL keep the race and the career in 2D | 30 Nov 2026 |
| 4.5 | **(c) The whole career, 1990 to 2038** | 30 Nov 2026 |
| 4.6 | **(a) Generated each game from hand-made city types**: tech valley, finance hub, university town, power town, consumer metro and offshore talent hub; the generator places and names them | 30 Nov 2026 |
| 5 | **Phases 3 and 4 come next, on today's numbers.** Phase 2's last task (tuning) waits until the owner has played the prototype | 3 Dec 2026 |
| 6 | **The menu (D1, question 6): a "Classic career" entry on desktop** keeps today's career, with its 3D office and market, reachable. The Quick race stays as it is | 3 Dec 2026 |
| 7 | **Choosing a home (D1, question 5): the player starts at a random place on the map and picks the home city from the few cities a few hexes around it.** Rivals' homes are placed as before | 3 Dec 2026 |
| 8 | **No layout work for phones**: the map career is for desktop browsers only, as decision 4.4 has it | 3 Dec 2026 |
| 9 | **This work continues from a cloud session**, which pushes the `map-career` branch so nothing is lost; nothing is merged into `main` or deployed without the owner | 3 Dec 2026 |
| 10 | **Dev teams, the map career's first walking units** (B20). After playing the map career the owner found it hard and asked for units a company can buy to help it build. One kind of unit, the dev team, for every company; then one pass of tuning with teams in play | 4 Dec 2026 |
| 10.1 | **Units walk the map**, a few hexes a year. This reverses A2 #5 for units; scouting and opening offices stay orders with a range | 4 Dec 2026 |
| 10.2 | **A team's job is product work**: it builds the product faster, and does nothing else | 4 Dec 2026 |
| 10.3 | **The rivals hire and move teams too, from 1990** | 4 Dec 2026 |
| 10.4 | **Units first, then tuning**: Phase 2's tuning (its Task 5) runs once, with teams in play, as the last task of Phase 4b (C3) | 4 Dec 2026 |
| 11 | **Dev teams take ground** (B8, B20). A team becomes "a small office on wheels": it gives its company presence on its own tile and the six round it, even where the company has no office, and adds to an office's presence. It keeps its Product work. This reverses decision 10.2's "and does nothing else": the simulator showed that a team keeps a company alive (it goes under in 24% of careers with teams, 36% without) but does not help it win, and that what wins is ground | 5 Dec 2026 |
| 12 | **Buyouts are built now** (B11), ahead of the rest of Phase 5. Open question D1.3 is answered: rivals may not buy the player's company in this version, so A2 #8 stands | 5 Dec 2026 |
| 13 | **Harden what is live**: the full tuning on the full set of runs, the whole-branch review that was skipped, and polish (a van you can see; a team's upkeep shown exactly). New features are built with checks only and no reviewer on each task; one review of the whole branch, once, in the hardening. For this build that reverses the reviewer on each task that "Which way to run it" recommends | 5 Dec 2026 |

**The calls approved with decision 10** (4 Dec 2026):

- A team works in any city, not only where its company has an office.
- A rival's teams show only on tiles the player has in view now.
- Careers in progress are migrated to the new save, not refused (B16).
- Every team costs the same; the cap limits how many a company holds.
- The tuning keeps at least one team for every rival style. If a target can be met only with a style at none, the owner
  is asked first.
- A seventh balance target: the never-hires pilot wins 0.4 to 0.8 of the baseline bot's share (B18). Teams help, but
  are not a must.
- The off switch: `map.units.cap.max` is 0 in `MAP_DESIGN` and 4 in `MAP_CAREER`. Every test on the design's numbers
  plays with no team, and `set=map.units.cap.max=0` replays the game as it was before teams.

**The calls told to the owner with decisions 11 to 13** (5 Dec 2026). Each is reversible in a number or a few lines;
the owner was asked to say if any should change. The last one was added as the build plan was written, and is still
the owner's to confirm.

- A takeover is answered at once and carried out as the year closes; no bid is made in the last year (B11).
- A bought rival's dev teams become the buyer's, up to the buyer's cap counted with its new branches; the rest
  disband.
- A rival's "runway under a year" is shown as "short of cash", though its cash stays private.
- One bid a company a year; the first accepted bid holds, and nobody outbids.
- A company cannot be bought before it has closed a year. Rivals' bids are told to the player wherever they happen.
  The buyer does not inherit the bought company's view of the map.
- A team's presence counts for winning users only: scouting, where a branch may open, where a company may poach,
  private candidates and a city's bonus still need an office.
- The map's nearest zoom becomes about 8 times, so that a van reads as a van.
- Three more off switches, as decision 10's: `map.reach.teamPresence`, `map.cpu.teamGround` and
  `map.buyout.perYear` are 0 in `MAP_DESIGN`. With the three at 0 the map simulator prints the baseline saved on
  5 Dec 2026, line for line.
- A buyout's price is never less than a year of the bought company's payroll (B11): a company with no users is worth
  $0 by the career's valuation, and would otherwise cost nothing. `map.buyout.floorSalaryYears` at 0 gives B11's
  price as first written.

### A2. Assumptions this plan makes

These are flagged for the owner. The agent builds on them unless the owner says otherwise.

1. **What "career mode only" means.** On a capable desktop, "Career" starts the map career. Phones and machines
   without WebGL 2 keep today's career in 2D. The Quick race stays as it is, because decision 4.4 names it. Hiding the
   Quick race, or keeping a "Classic career" entry on desktop, is a one-line change.
2. **Today's 3D career views.** On desktop, today's career and its 3D office and market are no longer reachable. The 3D
   office returns as the map's office screen in Phase 5. The 3D market view retires unless the owner wants the "Classic
   career" entry.
3. **One turn is one year, so a career is 49 turns.** The career's numbers then carry over unchanged: eras, the 28
   dated cards, platform shifts, listing, rescue, newcomers and the office ladder. Phase 0 had proposed quarters, for
   2022 to 2038 only.
4. **The engine contract under 4.1(b).** Actions apply one at a time, so the engine gains steps: `startYear`,
   `applyAction` and `endYear`. The project's contract still holds for a whole year:
   `resolveYear(state, every company's actions, seed) → (state, log)` replays exactly, and every roll is seeded. What
   changes is when a rival decides: on the board as it stands at its move, not as it was when the year opened.
5. **No walking units.** *Superseded on 4 Dec 2026 by decision 10 (A1): dev teams walk the map (B20). Scouting and
   opening offices stay orders with a range, as below.* Scouting and opening offices are orders with a range, not pieces moved tile by tile. With a
   year per turn, a piece would take years to cross the map. Offworld Trading Company also cut scouts and engineers so
   that players could think about the market (D2). Phase 0 had proposed research teams and launch teams.
6. **The career's way of winning stays**: the largest founder's stake after 2038. Phase 0's market-dominance victory is
   not built, because it would change the career's rule (open question 1).
7. **The script pack's events come to the player only, and only from 2022.** The pack is written about AI-era
   companies, and its agent stories fit only from 2027. Before 2022, the career's era decks and dated cards serve every
   company, as now.
8. **The pack's cast appear by name in the event text only.** Executive seats as a game mechanic stay open (question
   2). In v1, rivals do not bid for the player's company (question 3). *Decided 5 Dec 2026 (A1, decision 12): this
   stands.*

---

## Part B. The map career

Part B is the plan's design for the owner to review, apart from the owner decisions it cites from A1. Every number is a
starting value for the simulator to tune; a rule changes only with the owner's OK. "The career" means today's rules, as
recorded in `docs/career-rules.md`. "Salary" means the year's salary per person.

### B1. A year

1. **The year opens** (`startYear`).
   - The year's card is already revealed, as in the career: by step 14 of the year before, or by the game's setup.
   - Each company's order budget is set (B7).
   - Every dev team's moves are set to `units.moves` (B20).
   - The turn order is fixed: the player first, then the rivals still in the game in hype order. Hype order uses the
     engine's `byHypeOrder`, with tie keys from `STREAM.mapTurnOrder`.
   - From 2022 a story event may come to the player (B13, Phase 5).
2. **The player's turn.** Actions take effect at once, in the order given (B7). `endTurn` passes the move.
3. **Each rival's turn**, in order. A rival sees the board as it stands, including the player's actions, through the
   same fog and public facts (B5), and acts under the same rules. A rival that has agreed to be bought this year gives
   no order (B11).
4. **The year resolves** (`endYear`) through the career's fourteen steps, with these changes:

   | Step | In the map career |
   |---|---|
   | 1. Plans checked | The settings are checked as the career checks a plan, with branch staff (B6) taken off the people available. Marketing is cut to the cash in hand when the company ended its turn, rounded down to the marketing step: the career's ruling 23, read at End Turn. |
   | 3. Raise | Nothing closes here. A raise or a listing closed when it was taken (B7). |
   | 4. Work | A tech valley office adds its bonus (B4). Each dev team then adds its work where it stands (B20). |
   | 6. Market | Split tile by tile (B8). A company's presence on a tile is its offices' plus its dev teams' (decision 11). |
   | 7. Poaching | None at this step. Each poach resolved when it was ordered. |
   | 8. Hiring | Private candidates first, then the shared pool as in the career (B9). |
   | 9. Revenue and costs | Rent, compute and the dev teams' upkeep are added (B10). The year's costs include the one-off costs paid during the turn, a dev team's price among them. |
   | 12. Going out | A company that goes out leaves the map: its offices close, its dev teams go, and its users return to their tiles' pools. A company that agreed to be bought this year goes out here as acquired, and its buyout closes once the books have: its users, people, cash, offices and dev teams move to the buyer (B11). |
   | 14. Next year | A newcomer taking a seat gets a new home (B6) and no dev team. From Phase 5, research meters fill and callbacks fall due. |

### B2. The engine contract

- **Pure functions.** `startYear`, `applyAction` and `endYear` are pure functions of `(state, …, seed, config)`. They
  live in `src/map/year.ts` and `src/map/actions.ts`; C2 gives the signatures.
- **A year at a time.** `resolveYear(state, actions, seed, config) → { state, log }` plays a whole year from each
  company's list of actions: the project's contract, applied one year at a time. `replayMapCareer(record)` rebuilds a
  game from its setup, seed and actions.
- **Each action rolls from its own stream:**
  `streamSeed(streamSeed(seed, turn, STREAM.mapAction, companyId), actionIndex, STREAM.mapAction)`.
  `actionIndex` counts that company's actions in the year. The same action at the same point always rolls the same, so
  reloading a save cannot reroll a poach.
- **New `STREAM` ids,** appended after `entrant: 11`: `mapGen: 12`, `mapTurnOrder: 13`, `mapAction: 14`, `mapCpu: 15`,
  `mapStory: 16`, `mapResearch: 17`.
- **No undo,** as in Civilization. Settings can change until End Turn. Every other action is final, and the panel asks
  the player to confirm the costly ones.
- **`Company` is unchanged.** The map adds nothing to `Company`; per-company map facts live in `state.map`, indexed by
  company id.
- **Illegal actions throw.** `applyAction` throws on an action that `actionBlocker` rejects. Screens and rivals ask
  `actionBlocker` first, so a recorded game holds only legal actions.

### B3. The map and its generator (decision 4.6)

- **The grid.** Pointy-top hexes in axial coordinates, stored as an offset rectangle with odd rows shifted. Tile index
  = row × width + column. The math follows the Red Blob Games guide: https://www.redblobgames.com/grids/hexagons/.
- **Size and terrain.** 36 × 25 = 900 tiles. Seeded value noise makes the terrain: about 25% water and 15% hills, the
  rest land. Terrain changes the look and the demand (below); it slows nothing down but a dev team (B20).
- **Cities.** 14 per game, drawn from a bag of types (B4). Each stands on land, at least 5 hexes from any other city
  and off the map's outer ring. Names come from hand-written lists per type in `src/map/cityNames.ts`: original, no
  real cities, and never two alike.
- **Demand.** A tile's demand sums, over the cities within 3 hexes of it, the city type's demand × 0.5^distance. Hills
  count × 0.5 and water counts 0. The result is scaled so that the whole map sums to 1.
- **Homes.**
  - The Incumbent's home is a consumer metro, with branches in the two nearest other cities.
  - Each startup's home is a different city that is not a consumer metro, at least 6 hexes from every other home.
  - The player's home is drawn like the others' (open question 5).
- **Fairness.** Civilization IV found that advantages the player did not choose feel unfair (D2).
  - A startup's score is the demand within 10 hexes of its home; demand within 4 hexes of another company's home counts
    half.
  - The spread is (best score − worst score) ÷ best score, over the three startups.
  - A map is kept once its spread is 0.10 or less. Try k draws from `streamSeed(seed, k, STREAM.mapGen)`.
  - If no map qualifies after 50 tries, keep the fairest. The log records the spread.

### B4. City types

| Type | Demand | Rent factor | Private candidates (share of the year's) | Bonus for a company with an office there |
|---|---|---|---|---|
| Consumer metro | 3.0 | 1.0 | 0 | none: the largest market |
| Tech valley | 1.5 | 1.5 | 0.25 | Product work × 1.1 |
| Finance hub | 1.5 | 1.5 | 0 | valuation × 1.1 |
| University town | 1.0 | 0.5 | 0.25 | research meter × 1.25 (Phase 5) |
| Power town | 0.5 | 0.5 | 0 | compute × 0.6 (from 2022) |
| Offshore talent hub | 0.5 | 0.5 | 0.5 | none: the most candidates |

The bag holds 3 consumer metros, 2 tech valleys, 2 finance hubs, 3 university towns, 2 power towns and 2 offshore
talent hubs. A bonus counts once per company, so two finance hub offices still give × 1.1. Private candidates count
for each office.

### B5. Fog and public facts

- **Fog levels.** Each company has a fog level for every tile:
  - unexplored (0)
  - seen (1): revealed at some point
  - in view (2): within the company's reach (B6) or within `units.sight` of one of its dev teams (B20), worked out
    again whenever its offices or its teams change
- **At the start,** every tile within 4 hexes of each of a company's offices is seen.
- **What fog hides:**
  - a city's existence, type and name, until the city is seen
  - the users on tiles out of view
  - the terrain of unexplored tiles
  - rivals' dev teams on tiles out of view
- **What stays public everywhere, as in the race:** each company's users, team size, hype, quality and last raise, and
  which companies have offices in any city the viewer has seen. Cash stays private.
- **Scouting** is an order. It reveals every tile within 3 hexes of a target tile, and the target must lie within 8
  hexes of one of the company's offices.

### B6. Offices and reach

- **The HQ** stands in the home city and can never close or move. The career's office ladder (Garage 4 … Campus 150)
  still applies to the whole company, moving bill included.
- **Branches.** One office per company per city. A branch opens in a seen city within 10 hexes of one of the company's
  offices. It needs the opening cost in cash and one person to staff it, with at least one person still left for work.
- **Staff.** Each branch takes one person off work, as a raise does. People available for work = headcount − layoffs −
  1 in a year the company raised − branches.
- **Reach.** The HQ reaches 3 hexes and a branch 2. Presence at distance d is 0.7^d. A company's presence on a tile is
  the highest over its offices. In the market a dev team's presence is added to it (B8, decision 11); everything else
  that reads reach reads the offices alone.
- **Closing a branch** is free and refunds nothing. Its person goes back to work next year. Its users stay with the
  company and churn as usual.
- **Going out.** A company that goes out loses all its offices.
- **Newcomers.** A newcomer (the career's rule C8) gets its HQ in the non-metro city with the fewest offices, with ties
  going to the lowest city id. Its fog starts fresh.

### B7. Actions

| Action | Orders | One-off cost | Legal when | Effect, at once |
|---|---|---|---|---|
| `settings` | 0 | none | until End Turn, as often as wanted | sets the split, marketing, price, layoffs and hire limit used at the year's end |
| `raise` 10, 20 or 30% | 0 | none | the career's rules: 1K users, the cooldown, not public | the career's raise at the opening valuation: cash in, equity and seats change; one person off work this year |
| `goPublic` | 0 | none | the career's rules: qualified, not public | the career's listing: cash, equity and seats at once; its hype comes with the year's hype, at the career's step 10 |
| `scout` | 1 | none | target within 8 hexes of an office | reveals radius 3 |
| `openOffice` | 1 | 1.0 × salary × (1 + 0.5 × branches open) | as B6 says | the branch opens; reach and view from now |
| `closeOffice` | 0 | none | a branch | the branch closes |
| `campaign` | 1 | 0.5 × salary | a city where the company has an office; once per city a year | pull × 1.5 on that office's reach this year |
| `poach` | 1 | the career's poach cost | a rival that has an office in a city where the company also has one; once a year; not when the team already fills the campus (ruling 34) | the career's chance, rolled now. The person leaves the rival at once, works for nobody this year, and joins as the year ends |
| `hireUnit` | 1 | 0.5 × salary | a seen city where the company has an office, under its cap (B20) | a dev team stands on the city's tile with the year's moves |
| `moveUnit` | 0 | none | a seen tile of land or hills, reached over seen ground within the team's moves left (B20) | the team walks there; its sight is in view from now |
| `disbandUnit` | 0 | none | one of the company's teams | the team goes, and pays no upkeep this year |
| `buyout` | 1 | the price (B11), paid only on a yes | a weakened rival that a computer plays; one bid a year; none in the last year (B11) | the board's answer, rolled now. On a yes the price is paid at once, and the merger is carried out as the year closes |
| `choose` (Phase 5) | 0 | depends on the choice | a story event is open | its effects, at once |
| `research` (Phase 5) | 0 | none | a draw is waiting | the card's effect from now on |
| `endTurn` | 0 | none | always | passes the move |

- **Orders a year:** 3, plus 1 per branch, at most 8. Orders not used are lost.
- **One-off costs** are paid from cash in hand at the moment of the order, and never take cash below $0. They count in
  the year's costs, both for profit and for qualifying to list.
- **A raise** taken earlier in the turn is cash in hand for the orders that follow it.

### B8. The tile market (decision 4.3)

This replaces the career's step 6. Every count is whole users. Splits use the largest remainder, with ties going to the
lower index.

1. **New users.** Take the career's new users for the year: the era's curve × the card × the wave, rounded once
   (ruling 42). Multiply by `market.newUsersScale`, then spread them over the tiles by demand.
2. **Churn.** Each company loses the career's churn on its users. That total comes off its tiles in proportion to the
   users on each, and each tile's share goes into that tile's pool.
3. **Released users.** Users released by a company that went out, or lost to a card, wait on their tiles (`tileCarry`)
   and join those tiles' pools.
4. **The split.** Each tile's pool goes to the launched companies that reach the tile, in proportion to pull ×
   presence. Pull is the race's formula on the year's numbers, × 1.5 on a campaign's tiles.
   - **Presence is the offices' plus the teams'** (decision 11). A company's presence on a tile is its offices'
     presence there (B6) plus its dev teams': a team gives 0.5 on the tile it stands on and 0.5 × 0.7 on the six
     round it, and over a company's teams the highest counts. Nothing caps the sum. A company reaches a tile where
     that presence is above 0, so a team wins users where its company has no office.
   - A campaign multiplies the whole presence on the tiles its office reaches, and nothing beyond them.
   - Users a team won stay with the company when the team walks on, and churn as usual, as B6 has it for a closed
     branch.
5. **Unserved users.** A tile that no launched company reaches signs nobody up. Its pool leaves the market, and the
   report counts it as unserved.
6. **Other moves.** Any other rule that moves users, such as a card or a buyout, moves them on the tiles in proportion.
7. **The anchor.** With every company present at 1 on every tile, each company's users match what the career's market
   gives, within one user per tile.

### B9. Hiring by reach

- **Private candidates.** Each office in a city with a private share s gives its company round(s × the year's
  `hiring.candidatesPerTurn`) candidates that only that company may hire.
- **Hiring order.** The company hires its private candidates first, within its hiring capacity, its hire limit and the
  campus cap. Those it does not hire join the shared pool.
- **The shared pool** works as in the career: the era's candidates, plus the cards' extras, plus the people freed by
  companies that went out, taken one at a time in hype order.

### B10. Money

- **Rent.** Each branch costs 0.5 × salary × its city's rent factor a year. The HQ pays no rent; the career's moving bill
  already covers it.
- **Compute,** from 2022 on: users × the era's standard price × the era's share. The shares are 0.2 in `winter-ai`,
  0.35 in `agents` and 0.25 in `ambient`. An office in a power town multiplies compute by 0.6, and research cards can
  cut it further.
- **Dev teams** (B20). Each team a company holds as the year ends costs 1.0 × salary a year in upkeep. A team's price,
  0.5 × salary, is a one-off cost of the turn (B7).
- **Valuation.** The career's valuation, × 1.1 with an office in a finance hub.
- **Costs.** The career's costs (salaries, marketing, hiring fees, severance, moving), plus rent, compute, the dev
  teams' upkeep and the turn's one-off costs. A buyout's price is paid from cash but is not one of the year's costs,
  because it buys a company rather than running one.

### B11. Poaching and buyouts

- **Poaching** stays (decision 4.3). It is now an order (B7), and it needs a city where both companies have offices.
- **Buyouts** (built in Phase 4c: A1, decision 12):
  - **Who can be bought.** Only a company a computer plays: nobody can buy the player's company (D1.3). A rival is
    weakened when any of these holds:
    - its closing valuation last year is at most 0.5 × the buyer's (and the buyer's is above $0)
    - its runway is under a year (the bots' runway with no order). Its cash stays private: the panel says it is
      "short of cash"
    - it has been rescued
  - **Not before it has closed a year,** and not in the game's last year.
  - **The price** is the target's closing valuation from last year × 1.3, paid from cash in hand, and never less
    than a year of the target's payroll (1.0 × its head count × the year's salary).
  - **One bid a company a year.** The first accepted bid holds: nobody else may bid for a company that has said yes.
  - **The board answers at once.** The chance it accepts is 0.5 plus the reasons below, clamped to 0.1 to 0.9. The
    panel lists the reasons for the player. The roll is keyed by the seed, the year, the buyer and the target, so a
    reload cannot change it.

    | Reason | Change |
    |---|---|
    | runway under a year | +0.3 |
    | rescued | +0.2 |
    | the buyer's hype above its own | +0.1 |
    | a Bootstrapper, unless its runway is under a year | −0.3 |
    | public | −0.2 |

  - **On acceptance** the buyer pays the price at once, and the target gives no more orders that year. **The merger
    is carried out as the year closes:** the target's year is played like any other, then it goes out, with a new
    `OutReason`, `"acquired"`, and no failure test:
    - its users move to the buyer tile by tile
    - its offices become the buyer's in cities where the buyer has none (its HQ becomes a branch), and the rest close
    - its people join the buyer up to the campus cap, and the rest are freed
    - its cash, if above $0, goes to the buyer
    - its dev teams become the buyer's up to the buyer's cap, counted with its new branches; the rest disband
    - the buyer sees its new branches' reach, and takes nothing else of what the target had seen
  - **A buyer that is itself out as the year closes** takes nothing: the target's users wait on their tiles.
  - **A refused offer** costs the order only.
  - **The seat** is refilled two years later, as in the career.
  - **Bids are public news:** every company is told of every bid and its answer, wherever it happens.

### B12. Research (Phase 5)

- **The meter.** Each year a company adds its Product effective work to its research meter (× 1.25 with a university
  town office).
- **A draw.** When the meter reaches 10, the company draws four cards from those it can still take. It keeps one at the
  start of its next turn, and the other three go back. Each draw after that needs 1.5 times as much (10, 15, 22.5, …),
  and there is at most one draw a year.

| Card | From | Effect |
|---|---|---|
| Search ads | 1995 | marketing works × 1.15 |
| Content delivery network | 1998 | branch reach + 1 |
| Cloud migration | 2008 | rent × 0.8 |
| App stores | 2008 | pull × 1.1 on consumer metro tiles |
| Remote-first hiring | 2010 | +1 private candidate a year |
| Data platform | 2012 | churn − 1 point |
| Open weights | 2023 | compute × 0.7 |
| Agent support desk | 2027 | churn − 1 point, rent × 0.9 |

### B13. Events

- **For every company:** the career's era decks and its 28 dated cards, unchanged.
- **For the player, from 2022 (Phase 5):** the 14 events in the script pack *StartupWorld: The Next Round*, which is in
  the claude.ai project.
  - **When they fire.** At most one a year, with chance 0.5. The seed picks among the events whose trigger holds, and
    each event fires once a game.
  - **Play pauses only for a choice.** Each of the three choices shows tags for its direction, not numbers: cash now,
    runway later, users, hype, quality, compute, control.
  - **Callbacks.** A choice's callback is a short card without a choice. It fires the stated number of years later.
  - **The story record** lives in the state, seeded and replayed. It keeps what fired, what was chosen and what falls
    due.
  - **The cast** appear by name in the text, in their roles: Priya Shah (finance lead), Lena Ortiz (CTO), Jules Park
    (head of data), Sloane Bell (communications lead) and Trent Voss (lead investor, Apex Predatory Capital).

**Starting triggers.** Runway, shares and costs in this table are last year's.

| # | Event (id) | Trigger |
|---|---|---|
| 1 | The GPU Landlord (`gpu_landlord`) | compute is 20% or more of costs, and runway is under 2 years |
| 2 | Agent All-Hands (`agent_all_hands`) | from 2027, a team of 10 or more |
| 3 | Waterfront Property (`waterfront_property`) | has raised 3 times or more |
| 4 | A Single Source of Revenue (`single_source_of_revenue`) | Waterfront Property fired a year or more ago |
| 5 | The Moat Has a Download Button (`moat_download_button`) | from 2023, quality of 70 or more and Product at 40% or more of the split |
| 6 | The Agent Has Receipts (`agent_has_receipts`) | from 2028, after Agent All-Hands has fired |
| 7 | Ten Megawatts of PowerPoint (`ten_megawatts_of_powerpoint`) | an office in a power town, or compute at 25% or more of costs |
| 8 | State of the Slide (`state_of_the_slide`) | raised last year, or quality rose 20 or more last year |
| 9 | Your Apology Has Been Indexed (`apology_indexed`) | 3 offices or more |
| 10 | We Updated Your Privacy (`silent_training_opt_in`) | 1M users or more |
| 11 | Congratulations on Your Valuation (`unicorn_terms_trap`) | valuation between $0.5B and $1B, and not public |
| 12 | Founder Mode, Observer Seat (`vc_rescue_board_control`) | runway under 1 year, not yet rescued, and at least one investor seat |
| 13 | The Founder Is the Product (`founder_personal_brand_spiral`) | hype of 60 or more |
| 14 | Revenue, With a Return Address (`circular_compute_revenue`) | from 2024, compute at 30% or more of costs and revenue up 50% or more |

**Effects.** The pack's "suggested tradeoff" line sets each choice's direction. Phase 5 writes the values into config,
within these bounds:

| Effect | Bound |
|---|---|
| cash | ±20% of last year's costs |
| users | ±10% |
| hype | ±15 |
| quality | ±10 |
| multipliers on churn, compute or rent | 0.7 to 1.3, for at most 3 years |

**The pattern: The GPU Landlord.**

| Choice | Tags | Effects | Callback, two years on |
|---|---|---|---|
| A. Meter the expensive features | margins up, growth down | compute × 0.8 for 3 years; churn + 1 point for 2 years | hype + 5 ("An enterprise buyer asks for predictable usage pricing…") |
| B. Reserve the capacity | cash later, risk | compute × 0.7 for 3 years | cash − 15% of last year's costs ("The new model needs a third as much compute…") |
| C. Make the model cheaper | quality down, margins up | compute × 0.85 for 3 years; quality − 5 | hype + 5 ("Routine requests are finally profitable…") |

**The Minor tier, from 2022:**

- the 28 dashboard lines, in the ticker
- the Series A to N lines on each raise, lettered by the company's raise count
- the three endings, on the end screen when their condition holds
- one advisor line from the cast in the planning panel

### B14. Rivals

- **Same rules, same fog, same public facts.** Rivals play by the player's rules, see through their own fog and get the
  same public facts. Their cash is private.
- **The company layer** is the career's planner, `chooseCpuPlan`. It sets each rival's settings, raise and listing. In
  Phase 2 its one-year projection becomes map-aware (`projectYear`): it counts users only on tiles the company reaches.
- **The map layer** (`src/ai/map/mapLayer.ts`) scores the legal orders, takes the best, applies it, and repeats until
  the orders run out or nothing scores above 0. Its noise comes from `STREAM.mapCpu`. No order is taken that would
  leave less runway than the personality's minimum.
- **The unit step** (`src/ai/map/unitLayer.ts`, B20) comes after the plan's poach and before the map layer's orders. It
  draws no noise, and it plays in three passes:
  1. **Disband.** While its runway with no order is under `cpu.teamDisbandRunway` (0.5 years), the company's
     highest-numbered team goes.
  2. **Hire.** While it holds fewer teams than its style's most and its cap, and a hire leaves its style's least runway,
     it hires a team in the office city where a new team would work best.
  3. **Walk.** Each team with all its moves walks toward the seen city where it would do the most work over the years
     left.
  The baseline bot plays the same step: it holds at most 2 teams, and hires while 1.5 years of runway stay.
  From decision 11 a place's worth, in the hire and in the walk, is the team's work there plus `cpu.teamGround` (25)
  × the share of the year's new users its presence would win there, from one market estimate a move. A rival's
  teams count in it only where the company's own offices reach, so the sight of a rival's team does not turn a team
  round. At 0 the bots weigh work alone.

| Order | Score |
|---|---|
| expand | demand newly reached × (1 − rivals' share there) × the era's revenue per user × expand weight, plus the personality's favour for the city type, minus (the opening cost + 3 years' rent) |
| scout | the unexplored tiles in range, while fewer than 2 seen cities are open to it |
| campaign | contested users on the office's tiles × 0.5 × campaign weight, minus its cost |
| poach | the career's poach logic, wherever the two companies share a city |
| buyout | the target's users × revenue per user × 3 years, minus the price, when the chance of acceptance is 0.5 or more |

| Map weight | Blitzscaler | Bootstrapper | Incumbent |
|---|---|---|---|
| Expand weight | 1.5 | 0.6 | 1.0 |
| Least runway left after an order (years) | 1 | 3 | 1.5 |
| Most branches | 13 | 3 | 13 |
| Campaign weight | 0.5 | 0.5 | 1.5 |
| Most dev teams | 2 | 2 | 1 |
| Buys out | no | no | yes |
| Favours | consumer metros | university towns, power towns | finance hubs, tech valleys |

- **The Incumbent's bid** (decision 12). A style that buys lists a bid for each rival the rules let it bid for
  (B11) whose chance is 0.5 or more and whose price leaves its least runway; the score is the table's. The baseline
  bot never bids. A rival that has agreed to be bought ends its turn with no order.
- **Where it runs.** `takeRivalTurn` plays a rival's whole turn: choose, apply, repeat, end turn. The browser runs it in
  a Web Worker (`src/ai/map/worker.ts`). The simulator calls it directly.

### B15. Winning and losing

The career's rules apply unchanged (C7, C10).

- After 2038, the largest founder's stake among the companies still in the game wins. Ties go to the higher valuation,
  then the lower seat. If nobody is left, the outcome is a wipeout.
- A company's first failure is rescued; its second is final. The app ends the player's session after a second failure,
  as it does today.

### B16. Saves

- **Where.** One IndexedDB database, `startupworld`, with a store `mapCareer` holding one record:
  `{ version, setup, seed, actions, state }`.
- **When.** The game saves after every action and at End Turn.
- **Loading** uses the state. The actions are kept for replays and bug reports.
- **Versions.** A record from another version is not loaded, and the new-game screen says why, as `careerSave.ts`
  does. A record from before dev teams (version 1) is migrated instead (decision 10): it gets an empty list of teams,
  and the career plays on under the new rules, so its rivals may hire teams from its current year. The years it
  recorded hold no team, and replay as they were. A record from before buyouts (version 3) is migrated too
  (decision 12): it gains last year's closing valuations, from its last report, and its rivals may bid from its
  current year.
- **Mid-turn saves.** A game saved during the rivals' turns resumes at the next mover. The rivals still to move are
  pure functions of the state and the seed, so the year ends the same way (Review Focus 4).

### B17. Screens and 3D (decision 4.4)

- **Where it runs.** When `canDrawOffice()` and `DESKTOP_QUERY` both pass, "Career" on the new-game screen starts the
  map career; otherwise it starts today's career in 2D. The Quick race is untouched.
- **The map:** `src/world/map/HexMapSystem.ts`, a `WorldSystem` beside `MarketSystem` and `OfficeSystem`.
  - One `InstancedMesh` per terrain type, and cities as low-poly instanced pieces, one look per type.
  - Offices as markers in each company's colour.
  - Dev teams (B20) as small vans in their company's colour, at the front of their tile: one for each team, four
    places a tile, in one more instanced mesh. Selecting a tile that holds one of your teams with moves left draws
    the tiles it can reach this year brighter, through the tiles' own colours.
  - Each tile in view tinted for the company with the most users on it; fog drawn as per-instance colour.
  - Hover by casting a ray to the ground plane and converting the hit to a hex (`hexPicking.ts`), never by raycasting
    each tile.
  - City labels through `labelFollow.ts`, only for cities on screen.
  - Drawing only when something changes, through `FrameLoop`.
  - The career's isometric `CameraRig`, allowed to zoom further out for a strategic view and, on the map, in to
    about 8 times, so that a van reads as a van (decision 13), and the career's low-poly palette.
- **Panels:**
  - **Resource bar:** the career's.
  - **Planning panel:** the career's plan, the orders list with the orders left, and the projected cash at the year's
    end, with a warning below $0. A "Dev teams" group in the orders: how many you hold of how many you may, and their
    upkeep; a row for each team (where it stands, what it works at there, its moves left, and a button that shows it);
    and, for the selected tile, hiring a team, walking each team there, or disbanding one. A blocked button gives the
    rules' reason; hiring and disbanding ask first. A team's price and upkeep are shown to the half thousand. A "Buy
    out a rival" group (B11): for each rival, the price, the chance and the reasons that move it, the rules' reason
    when it cannot be bought, and a question first.
  - **City panel:** type, bonus, demand, private candidates, who is there and your share; the dev teams on the tile
    (yours, and rivals' you have in view), and what a team works at there ("A dev team here works at × 2"); where
    one of your teams gives you presence, a line that says so.
  - **Rivals panel:** each rival's public facts and the offices you can see. A bought rival is said to be bought,
    and by whom.
  - **Year's report:** the career's, plus offices opened and closed, users by city, unserved users, private hires,
    rent and compute; dev teams hired and disbanded, their upkeep and price, their share of your Product work and
    the users they won you; a buyout's takeover, line by line.
  - **Rivals' moves:** a rival's hire is told only when the city is in your view, and a rival's walk only when it ends
    in your view. Every bid and its answer is told, wherever it happens.
  - **Help and tour:** How to play has a "Dev teams" section, which says what ground a team takes, and a "Buying a
    rival" section; the tour's orders step has one sentence on teams.
  - **Phase 5:** the choice card and the research pick.
- **Rivals' turns** animate together and can be skipped: offices opening, campaigns pulsing, a poached person leaving.
  The screens stay usable meanwhile, and reduced motion is respected, as in the career.
- **The tour.** The career's tour gains map steps: your city, opening an office, ending the turn.
- **The office screen** (Phase 5, Minor). Clicking one of your offices opens the career's 3D office.

### B18. The `MAP_CAREER` config

`MAP_CAREER` is the career's tuned numbers (`CAREER`) plus a `map` block. Tuning the map career changes only its own
values, never `CAREER`. `MAP_CAREER_DESIGN` freezes the starting values. Four of them differ on purpose, each an
off switch: `units.cap.max` is 0 in `MAP_DESIGN` and 4 in `MAP_CAREER` (decision 10); `reach.teamPresence` is 0 and
0.5, and `cpu.teamGround` 0 and 25 (decision 11); `buyout.perYear` is 0 and 1 (decision 12).

```text
map.grid         width 36 · height 25 · waterShare 0.25 · hillsShare 0.15 · hillsDemand 0.5
map.cities       count 14 · minSpacing 5 · edgeMargin 1
                 bag: consumerMetro 3 · techValley 2 · financeHub 2 · universityTown 3 · powerTown 2 · offshoreHub 2
map.cityTypes    demand / rentFactor / privateShare / bonus
                 consumerMetro 3.0 / 1.0 / 0 / none             techValley 1.5 / 1.5 / 0.25 / productWork 1.1
                 financeHub 1.5 / 1.5 / 0 / valuation 1.1       universityTown 1.0 / 0.5 / 0.25 / research 1.25
                 powerTown 0.5 / 0.5 / 0 / compute 0.6          offshoreHub 0.5 / 0.5 / 0.5 / none
map.demand       radius 3 · falloff 0.5
map.homes        incumbentBranches 2 · minHomeSpacing 6 · fairnessRange 10 · contestedRadius 4 · contestedWeight 0.5
                 maxSpread 0.10 · tries 50
map.fog          startRadius 4 · scoutRange 8 · scoutRadius 3
map.reach        hqRadius 3 · branchRadius 2 · presenceFalloff 0.7
                 teamPresence 0.5 (MAP_DESIGN: 0, a team takes no ground) · teamRadius 1 (B8, B20)
map.offices      expansionRange 10 · openSalaryYears 1.0 · openGrowth 0.5 · rentSalaryYears 0.5 · staff 1
map.orders       base 3 · perBranch 1 · max 8
map.campaign     salaryYears 0.5 · pull 1.5
map.market       newUsersScale 1
map.compute      firstYear 2022 · shareByEra winter-ai 0.2 · agents 0.35 · ambient 0.25
map.units        cap base 1 · perBranch 1 · max 4 (MAP_DESIGN: max 0, no teams) · moves 3 · hillsCost 2 · sight 2 (B20)
                 devTeam: priceSalaryYears 0.5 · upkeepSalaryYears 1 · work 1.0 · openGround 0.5
                          crowding 1, 0.75, 0.6, 0.5 (for 1, 2, 3, 4 or more teams on a tile)
                          talent consumerMetro 1 · techValley 2 · financeHub 1 · universityTown 1.5 · powerTown 0.75
                                 · offshoreHub 1.25
map.cpu          for each personality: expandWeight · minRunway · maxBranches · campaignWeight · buys · favours ·
                 maxTeams (B14) · teamDisbandRunway 0.5 · teamGround 25 (MAP_DESIGN: 0, the bots weigh work alone)
map.baseline     minRunway 3 · scouts yes · campaigns no · poaches no · buys no · maxTeams 2 · teamRunway 1.5
map.research     firstAt 10 · growth 1.5 · draw 4 · the deck (B12)                                           Phase 5
map.buyout       perYear 1 (MAP_DESIGN: 0, no buyouts) · weakRatio 0.5 · weakRunway 1 · premium 1.3
                 floorSalaryYears 1 · base 0.5 · min 0.1 · max 0.9 · botYears 3 · botBidAt 0.5
                 reasons (B11): runway +0.3 · rescued +0.2 · hype +0.1 · bootstrapper −0.3 · public −0.2
map.story        firstYear 2022 · chance 0.5 · the events (B13)                                              Phase 5
map.sim          careers 1000 · firstSeed 1 · the career's checkpointYears, overspendYear and loopholeMargin 0.03
                 targets: the career's five, plus neverExpandsBelow 0.5 and neverHiresShare 0.4 to 0.8
```

### B19. Tiers

- **Core (Phases 1 to 4, 4b and 4c):** the map and its generator, fog, offices and reach, the tile market, hiring by
  reach, rent and compute, poaching as an order, dev teams (B20) and the ground they take, buyouts (B11, moved here
  by decision 12), the career's rules, the three personalities, the simulator, the 3D map, the screens and the saves.
- **Major (Phase 5):** research cards, and the 14 events with their choices and callbacks.
- **Minor (Phase 5):** the ticker, the Series A to N lines, the endings, the advisor lines and the office screen.

### B20. Dev teams (decision 10)

A dev team is a crew of developers a company hires to build its product faster. It walks the map, and as the year ends
it adds Product work where it stands. From decision 11 it also takes ground: it gives its company presence where it
stands. Every company may hire teams, the rivals from 1990 as the player does. Every number below is a starting value
for the tuning (Phase 4b, Task 11, and Phase 4c); `docs/map-career-rules.md` (rulings 31 to 44) records how each
point is played.

- **The model.** A team is `{ kind: "devTeam", companyId, number, tile, hiredTurn, movesLeft }` in `state.map.units`,
  sorted by company, then number. Its number is the company's lowest free number from 1, so the panel can name it
  ("Dev team 2").
- **A team is not a person.** It has no salary, needs no office space and does no hiring; it is never off work, and
  it counts neither for the office ladder nor for the campus cap.
- **Hiring.** An order (B7), in a city the company has seen and has an office in. The price is 0.5 × the year's salary,
  paid at once. The team stands on the city's tile with the year's moves.
- **The cap.** A company holds at most 1 team, plus 1 for each branch, and 4 in all. A company that closes branches
  keeps the teams it has; it hires no more until it is under its cap again.
- **Walking.** A team has 3 moves a year. They are set again when the year opens, a team may walk in the year it is
  hired, and moving is free and may be split over the year.
  - Entering a land tile costs 1 move, a hills tile 2. Water is never entered.
  - A team walks only on ground its company has seen, so a walk never shows what fog hides.
  - Other teams and cities never block a team, and any number of teams may share a tile.
- **Sight.** The tiles within 2 hexes of a team are in its company's view (B5), so walking also explores.
- **Work.** As the year ends (B1, step 4), each team adds 1.0 × its tile's talent × crowding to its company's Product
  work, after the tech valley's factor. The catch-up multiplier applies to it, as to the rest.

  | Where the team stands | Talent |
  |---|---|
  | Tech valley | × 2 |
  | University town | × 1.5 |
  | Offshore talent hub | × 1.25 |
  | Consumer metro, finance hub | × 1 |
  | Power town | × 0.75 |
  | Open ground (no city) | × 0.5 |

  Teams of any company on one tile crowd each other: each works × 1 alone, × 0.75 with two there, × 0.6 with three and
  × 0.5 with four or more. Nobody is locked out. A team works in any city, not only where its company has an office.
- **Presence** (decision 11). A team is "a small office on wheels": it gives its company presence of 0.5 on the tile
  it stands on and 0.5 × 0.7 on the six round it, even where the company has no office, and that is added to an
  office's presence where it has one (B8). Over a company's teams the highest counts on a tile. The presence counts
  for winning users only: scouting, where a branch may open, where a company may poach, private candidates and a
  city's bonus still need an office. Users a team won stay with the company when it walks on, and churn as usual.
  With `reach.teamPresence` at 0 a team gives none, as before decision 11.
- **Money** (B10). Each team held as the year ends costs 1 × salary a year in upkeep. A team disbanded during the year
  pays none. The price is a one-off cost of the turn.
- **Disbanding** is free: the team goes, and its upkeep stops.
- **Going out and newcomers.** A company that goes out loses its teams. A newcomer starts with none. A bought
  company's teams become its buyer's, up to the buyer's cap (B11).
- **What a player sees of rivals' teams:** only those on tiles the player has in view now (B5, B17).
- **The rivals** hire and walk teams in their unit step (B14), weighing a team's work and the ground it would take.
- **The save** keeps the teams; a career saved before teams is migrated (B16).
- **The off switch.** With `units.cap.max` at 0 there are no dev teams in the game: no hire is allowed, and a year
  plays as it did before teams. `MAP_DESIGN` holds 0, so every test on the design's numbers plays with no team.

---

## Part C. Build

### C1. Files

```text
src/map/                    the map career's rules: pure, with a test file beside each module
  hex.ts                    axial and offset coordinates, distance, neighbours, range, ring, hex ↔ point
  types.ts                  the map's state, actions, events, logs and record
  generate.ts               generateMap: terrain, cities, names, demand, homes, fairness
  cityNames.ts              hand-written name lists for each city type
  setup.ts                  createMapCareer: the career's opening state plus the map
  fog.ts                    reveal, view, scouting
  reach.ts                  presence on each tile; offices within range
  actions.ts                actionBlocker, applyAction
  market.ts                 splitTileMarket
  hiring.ts                 private candidates, then the shared pool
  money.ts                  rent, compute, one-off costs, the valuation bonus
  year.ts                   startYear, endYear, resolveYear, the turn order
  view.ts                   mapViewFor: what one company may see
  project.ts                projectYear (Phase 2)
  replay.ts                 replayMapCareer
  units.ts                  dev teams: walk costs, reach, sight, work, the cap and the prices (Phase 4b, B20)
  ground.ts                 a team's presence, a campaign's boost, and the two added to the offices' (Phase 4c, B8)
  buyout.ts                 who is weakened, the price, the board's chance, the year's deals (Phase 4c, B11)
  research.ts story.ts                                                                  (Phase 5)
  index.ts                  the public surface
src/ai/map/                 mapLayer.ts · companyLayer.ts · unitLayer.ts (Phase 4b) · takeTurn.ts · worker.ts
src/sim/                    runMap.ts · mapReport.ts · mapPilots.ts · careerGolden.test.ts; args.ts accepts mode=map
scripts/sim.ts              mode=map; package.json gets "sim:map": "tsx scripts/sim.ts mode=map"
src/config.ts               MapRules, MapCareerConfig, MAP_CAREER; src/config.design.ts gets MAP_CAREER_DESIGN
src/engine/rng.ts           the six new STREAM ids (B2)
src/scene/mapScene.ts       the map as plain data for the 3D world
src/world/map/              HexMapSystem.ts · hexPicking.ts · mapLayout.ts
map-lab.html, src/lab/map/  the lab page, added to vite.config.ts's inputs
scripts/map-check.mjs       the map's browser check; scripts/map-career-check.mjs checks the playable career
src/ui/map/                 MapCareerScreen.tsx, the panels, and their view models (.ts) with tests
src/state/                  mapStore.ts · mapSave.ts
src/ui/screens/NewGameScreen.tsx   "Career" starts the map career where it can run
docs/map-career-rules.md    the record: the order of a year, rulings, the tuning log (as docs/career-rules.md)
```

### C2. Shared contract

These names cross phases. Each phase's task plan uses them exactly as written.

```ts
// src/map/types.ts
export type TileIndex = number;                        // row * width + column
export type Terrain = 0 | 1 | 2;                       // water, land, hills
export type FogLevel = 0 | 1 | 2;                      // unexplored, seen, in view
export type CityType = "consumerMetro" | "techValley" | "financeHub" | "universityTown" | "powerTown" | "offshoreHub";

export interface City { readonly id: number; readonly name: string; readonly type: CityType; readonly tile: TileIndex }

export interface MapGrid {
  readonly width: number;
  readonly height: number;
  readonly terrain: Uint8Array;                        // per tile
  readonly demand: Float64Array;                       // per tile; sums to 1
  readonly cityAt: Int16Array;                         // per tile: the city on it, -1 for none
}

export interface Office { readonly companyId: CompanyId; readonly cityId: number; readonly hq: boolean; readonly openedTurn: number }

export interface MapState {
  readonly grid: MapGrid;                              // fixed for the game
  readonly cities: readonly City[];
  readonly offices: readonly Office[];
  readonly tileUsers: readonly Uint32Array[];          // by company id
  readonly tileCarry: Uint32Array;                     // users waiting to join each tile's next pool
  readonly fog: readonly Uint8Array[];                 // by company id
  readonly turnOrder: readonly CompanyId[];            // this year's movers
  readonly mover: number;                              // index into turnOrder; turnOrder.length once all have moved
  readonly ordersLeft: readonly number[];              // by company id
  readonly actionsTaken: readonly number[];            // by company id: the next action's index, for its rolls
  readonly campaigns: readonly { readonly companyId: CompanyId; readonly cityId: number }[];
  readonly poached: readonly CompanyId[];              // companies that have poached this year
}
export interface MapCareerState extends GameState { readonly map: MapState }

export type MapAction =
  | { readonly kind: "settings"; readonly allocation: Allocation; readonly marketing: number; readonly price: PriceTier;
      readonly layoffs: number; readonly hireLimit: number | null }
  | { readonly kind: "raise"; readonly percent: number }
  | { readonly kind: "goPublic" }
  | { readonly kind: "scout"; readonly tile: TileIndex }
  | { readonly kind: "openOffice"; readonly cityId: number }
  | { readonly kind: "closeOffice"; readonly cityId: number }
  | { readonly kind: "campaign"; readonly cityId: number }
  | { readonly kind: "poach"; readonly targetId: CompanyId }
  | { readonly kind: "endTurn" };                       // Phase 5 adds buyout, choose and research

// One per thing that happened, for the screens and the log. Kinds: settings, raised, listed, scouted, officeOpened,
// officeClosed, campaign, poachWon, poachLost, turnEnded (Phase 5 adds its own).
export type MapEvent = { readonly kind: string; readonly companyId: CompanyId } & Readonly<Record<string, unknown>>;
export interface MapStep { readonly state: MapCareerState; readonly events: readonly MapEvent[] }

// The map's part of the year's log: each company's actions and their events, users won and lost per city by company,
// unserved users, private hires, rent and compute by company, and the generator's spread in year 1.
export interface MapLog { /* fields as listed above, named in Phase 1's task plan */ }
export interface MapYearLog { readonly career: TurnLog; readonly map: MapLog }

export interface MapCareerRecord {
  readonly setup: GameSetup;
  readonly seed: number;
  // Per year, by company id. null = the company keeps last year's settings and ends its turn.
  readonly years: readonly (readonly (readonly MapAction[] | null)[])[];
}

// What one company may see: itself in full, rivals in public, the map through its fog.
export interface MapCompanyView {
  readonly career: CompanyView;
  readonly fog: Uint8Array;
  readonly cities: readonly City[];                    // seen cities only
  readonly offices: readonly Office[];                 // offices in seen cities only
  readonly tileUsers: readonly Uint32Array[];          // by company id; zero on tiles out of view
  readonly ordersLeft: number;
}

// src/config.ts
export interface MapCareerConfig extends CareerGameConfig { readonly map: MapRules }
export const MAP_CAREER: MapCareerConfig;

// src/map/
export const generateMap: (seed: number, config?: MapCareerConfig) =>
  { grid: MapGrid; cities: readonly City[]; homes: readonly number[]; spread: number; tries: number };
export const createMapCareer: (setup: GameSetup, seed: number, config?: MapCareerConfig) => MapCareerState;
export const startYear: (state: MapCareerState, seed: number, config?: MapCareerConfig) => MapStep;
export const actionBlocker: (state: MapCareerState, companyId: CompanyId, action: MapAction, config?: MapCareerConfig) => string | null;
export const applyAction: (state: MapCareerState, companyId: CompanyId, action: MapAction, seed: number, config?: MapCareerConfig) => MapStep;
export const endYear: (state: MapCareerState, seed: number, config?: MapCareerConfig) => { state: MapCareerState; log: MapYearLog };
export const resolveYear: (state: MapCareerState, actions: readonly (readonly MapAction[] | null)[], seed: number,
  config?: MapCareerConfig) => { state: MapCareerState; log: MapYearLog };
export const splitTileMarket: (input: {
  readonly pools: Uint32Array;                         // per tile: new + churned + carried
  readonly presence: readonly Float64Array[];          // by company id, per tile; all 0 for a company not launched or out
  readonly pull: readonly number[];                    // by company id: the race's pull on the year's numbers
  readonly boost: readonly Float64Array[];             // by company id, per tile: 1.5 on campaign tiles, else 1
}) => { readonly won: readonly Uint32Array[]; readonly unserved: number };
export const mapViewFor: (state: MapCareerState, companyId: CompanyId) => MapCompanyView;
export const replayMapCareer: (record: MapCareerRecord, config?: MapCareerConfig) =>
  { state: MapCareerState; logs: readonly MapYearLog[] };

// src/ai/map/takeTurn.ts
export const takeRivalTurn: (state: MapCareerState, companyId: CompanyId, seed: number, config?: MapCareerConfig) =>
  { state: MapCareerState; actions: readonly MapAction[]; events: readonly MapEvent[] };
export const takeBaselineTurn: typeof takeRivalTurn;   // the simulator's bot in the player's seat

// Phase 4b, dev teams (B20). src/map/types.ts:
export type UnitKind = "devTeam";
export interface MapUnit {
  readonly kind: UnitKind;
  readonly companyId: CompanyId;
  readonly number: number;                             // the company's lowest free number from 1: "Dev team 2"
  readonly tile: TileIndex;
  readonly hiredTurn: number;
  readonly movesLeft: number;
}
// MapState gains `readonly units: readonly MapUnit[]` (by company id, then number), and MapCompanyView
// `readonly units: readonly MapUnit[]` (its own, and rivals' on tiles in its view). MapAction gains
//   | { readonly kind: "hireUnit"; readonly unitKind: UnitKind; readonly cityId: number }
//   | { readonly kind: "moveUnit"; readonly unit: number; readonly tile: TileIndex }
//   | { readonly kind: "disbandUnit"; readonly unit: number }
// with the events unitHired, unitMoved and unitDisbanded. MapLog gains, only in a year in which a company held a team
// as the year closed or hired one, `readonly units?: { readonly work: readonly number[]; readonly upkeep: readonly
// number[]; readonly hired: readonly number[] }` (by company id).

// src/map/units.ts
export const walkCosts: (map: MapState, companyId: CompanyId, from: TileIndex, budget: number, config?: MapCareerConfig) =>
  { readonly cost: Int32Array; readonly prev: Int32Array };   // per tile; -1 where the walk does not reach
export const unitWork: (map: MapState, companyId: CompanyId, config?: MapCareerConfig, fog?: Uint8Array) => number;

// src/ai/map/unitLayer.ts
export interface UnitPolicy { readonly most: number; readonly runway: number | null; readonly disbandBelow: number | null }
export const unitPolicyOf: (state: MapCareerState, companyId: CompanyId, config: MapCareerConfig) => UnitPolicy;

// Phase 4c, ground and buyouts (B8, B11, B20). The phase plan's Shared contract has every name; these cross phases.
// src/map/ground.ts
export interface Ground { readonly office: Float64Array; readonly team: Float64Array; readonly presence: Float64Array;
  readonly boost: Float64Array }                       // presence = office + team, per tile
export const groundOf: (map: MapState, companyId: CompanyId, config: MapCareerConfig) => Ground;
// src/map/types.ts: MapAction gains `| { readonly kind: "buyout"; readonly targetId: CompanyId }`, with the events
// buyoutWon and buyoutLost; MapState gains `readonly lastValuation: readonly number[]` (by company id); MapLog gains
// `units.won?` (the users each company's teams won) and `buyouts?` (each deal closed, with what moved).
// src/engine/types.ts: OutReason gains "acquired". No engine function produces it.
// src/map/buyout.ts
export const buyoutPrice: (state: MapCareerState, targetId: CompanyId, config?: MapCareerConfig) => number;
export const buyoutOdds: (state: MapCareerState, buyerId: CompanyId, targetId: CompanyId, config?: MapCareerConfig) =>
  { readonly chance: number; readonly reasons: readonly { readonly reason: BuyoutReason; readonly change: number }[] };
```

The engine never writes into an array it was given: it copies the array (`slice()`) before writing.

### C3. Phases

#### Phase 1. The map rules engine (Core, no screens)

**Goal:** the map career plays headless, seeded and replayable, with the race and today's career untouched.

Each task below becomes one task in the phase plan, test first.

- [ ] **Task 1: A golden record of the career.**
  - Add `src/sim/careerGolden.test.ts`, modelled on `raceGolden.test.ts`. It digests three seeded careers (the bot and
    three CPUs), so any change to today's career fails it.
  - Save the output of `npm run sim` and `npm run sim:career` on seed 1, for the diff at the end of the phase.
- [ ] **Task 2: Hex math** (`hex.ts`). Tests:
  - `distance` is symmetric, and 0 only from a hex to itself.
  - `ring(h, r)` has 6r tiles for r ≥ 1, and `range(h, 3)` has 37.
  - Offset ↔ axial round-trips every tile of a 36 × 25 grid.
  - `pointToHex(hexToPoint(h))` returns h for every tile.
  - A corner tile's neighbours stay on the grid.
- [ ] **Task 3: Config and streams.** Add `MapRules`, `MapCareerConfig`, `MAP_CAREER`, `MAP_CAREER_DESIGN` and the six
  `STREAM` ids. Tests:
  - `MAP_CAREER` without `map` equals `CAREER`.
  - `MAP_CAREER_DESIGN` equals `MAP_CAREER` at the start.
  - Every `STREAM` value is unique, and the eleven old ones are unchanged.
  - The city-type bag sums to `cities.count`.
- [ ] **Task 4: The generator** (`generate.ts`, `cityNames.ts`). Tests on seeds 1 to 1,000:
  - 14 cities, matching the bag.
  - Each city is on land, off the outer ring, and at least 5 hexes from every other city.
  - City names are unique and come from their type's list.
  - Demand is never negative, is 0 on water, and sums to 1 within 1e-9.
  - Homes follow B3.
  - The kept map is the first of its tries with a spread of 0.10 or less, or the fairest of 50.
    `npm run sim:map` reports the share of seeds that needed that fallback.
  - The same seed gives an identical map; seeds 1 and 2 give different maps.
- [ ] **Task 5: The opening state** (`setup.ts`). Tests:
  - `createMapCareer(setup, seed)` without `map` equals `createGame(setup, MAP_CAREER)`.
  - The Incumbent has an HQ and 2 branches; each startup has an HQ.
  - The Incumbent's tile users sum to its archetype's 10K, all within its reach.
  - Every tile within 4 hexes of a company's offices is seen.
  - Orders left are 0 until `startYear`.
- [ ] **Task 6: Fog, reach and the view** (`fog.ts`, `reach.ts`, `view.ts`). Tests:
  - Presence is 0.7^d out to 3 hexes from an HQ and 2 from a branch, and is the highest over the company's offices.
  - Opening an office puts its reach in view at once.
  - A scout whose target is 9 hexes from every office is blocked.
  - A scout reveals exactly radius 3.
  - `mapViewFor` never shows a city its company has not seen, nor tile users out of view.
  - Rivals' offices show only in seen cities.
- [ ] **Task 7: Actions** (`actions.ts`, `money.ts`). One test for each row of B7 and for each block reason, including:
  - Opening an office in a city 11 hexes away is blocked, and so is a second office in the same city.
  - Opening an office that would leave nobody to work is blocked.
  - Opening costs grow with each branch: salary × 1, then 1.5, then 2.
  - One-off costs come from cash in hand and never take it below $0.
  - Orders left are 3 plus branches, at most 8.
  - A raise's cash pays for an office opened after it in the same turn.
  - A poach needs a shared city and is allowed once a year. It rolls the same on replay and moves the person at once.
  - **(Review Focus 3)** With cash at $0, every order that has a cost is blocked with its reason, while settings,
    scouting and closing an office still work.
- [ ] **Task 8: The year** (`year.ts`, `hiring.ts`).
  - First decide how `endYear` reuses the career's steps, and say which in the Phase 1 plan:
    - (a) export the steps of `resolveTurn` as functions with hooks for the market, hiring and costs, proven unchanged
      by both golden tests; or
    - (b) build `endYear` from the engine's helpers, in the same order.
  - Tests:
    - The player moves first, and rivals follow in hype order.
    - A company that is out does not move.
    - A rival's view includes the office the player opened this year.
    - Branch staff do no work.
    - Rent, compute (from 2022) and the turn's one-off costs are in the year's costs.
    - A power town office makes compute × 0.6.
    - Marketing is cut to the cash in hand at End Turn, rounded down to the marketing step.
    - Private candidates go to their company first, and spare ones join the shared pool.
    - A tech valley office makes Product work × 1.1, and a finance hub office makes the valuation × 1.1.
    - **(Review Focus 2)** A player poached after setting the split ends the year with the split refitted and the
      career's note.
    - **(Review Focus 1)** A newcomer in a seat starts with only its HQ, no tile users and fresh fog.
- [ ] **Task 9: The tile market** (`market.ts`). Tests:
  - With every company present at 1 on every tile, each company's users match the career's market within one user
    per tile (the anchor, B8).
  - A lone company on a tile takes the tile's whole pool.
  - A campaign's × 1.5 shifts a contested tile.
  - Users are conserved: new + churned + carried = won + unserved.
  - Churn comes off tiles in proportion.
  - **(Review Focus 5)** A tile that nobody reaches adds to `unserved`, nothing anywhere is NaN, and one company left in
    the game takes every tile it reaches.
- [ ] **Task 10: Replay** (`replay.ts`). Tests:
  - 200 careers played by the bots replay from their records to identical states and logs, with typed arrays compared
    element by element.
  - `resolveYear` gives the same year as stepping through it.
  - **(Review Focus 4)** A year stopped after any mover and resumed from that state ends identical.
- [ ] **Task 11: Bots and the simulator, first cut.**
  - `takeBaselineTurn` uses the career's baseline plan. It opens an office in the seen city in range with the most
    demand newly reached, when 3 years of runway or more would be left; otherwise it scouts toward the nearest
    unexplored tile.
  - `takeRivalTurn`, with a map layer that only expands for now.
  - `runMap.ts`; `mode=map` in `args.ts` and `scripts/sim.ts`; `"sim:map"` in `package.json`.
  - Test: `npx tsx scripts/sim.ts mode=map games=20` prints a report.

**Done when:**

- `npm test` passes, both golden tests included.
- `npm run sim` and `npm run sim:career` print the reports saved in Task 1, timings aside.
- `npm run sim:map` plays 1,000 careers headless and prints a report. Its targets may still fail.

#### Phase 2. Rivals and balance (Core)

**Goal:** rivals that play the map in ways the player can read, and a map career that passes its targets.

*3 Dec 2026 (A1, decision 5): Tasks 1 to 4 are built. Task 5, the tuning, and this phase's "Done when" wait until the
owner has played the prototype of Phases 3 and 4.*

*4 Dec 2026 (A1, decision 10): Task 5 runs once, with dev teams in play, as Phase 4b's Task 11. Its "Done when" adds
the seventh target and Phase 4b's.*

- [ ] **Task 1: `projectYear`** (`src/map/project.ts`). The career's one-year projection, counting users only on the
  tiles the company reaches. The company layer and the planning panel both use it. Test: with full presence everywhere
  it equals the career's projection.
- [ ] **Task 2: The map layer's three personalities** (B14), with their weights in config. Tests:
  - Over 50 seeds, the Blitzscaler's median branch count in 2000 is above the Bootstrapper's.
  - The Bootstrapper never has more than 3 branches.
  - The Incumbent campaigns in a city that a rival has entered.
  - No order leaves a rival with less than its minimum runway.
- [ ] **Task 3: Pilots** (`mapPilots.ts`): never expands; expands whenever it can; campaigns with every order; poaches
  every year.
- [ ] **Task 4: The report** (`mapReport.ts`).
  - The career's report, plus: offices by style at the checkpoint years, the share of demand reached, unserved users,
    private hires, and wins by the type of the home city.
  - Targets: the career's five (B18), plus "the never-expands pilot wins less than 0.5 of the bot's share".
- [ ] **Task 5: Tune.** Change numbers only, with `set=` trials as the career did. Log each change and its reason in
  `docs/map-career-rules.md`, under the career's headings: numbers changed, the five batches, what the balance rests
  on, and what was tried.

**Done when:**

- `npm run sim:map` passes every target on seeds 1, 100001, 110001, 120001 and 130001, at 1,000 careers each.
- `npm run sim:map -- games=5000 seed=200001` flags no pilot.
- `docs/map-career-rules.md` lists every number changed, and why.

#### Phase 3. The 3D map (UI, part 1)

**Goal:** the map drawn fast and readably, before any screen depends on it.

- [ ] **Task 1: `mapScene.ts`.** The map as plain data, from the state and the player's view: tiles with terrain, fog
  and tint; cities; offices; labels. Tests: fogged tiles carry no owner tint, and a rival's office shows only in a seen
  city.
- [ ] **Task 2: `mapLayout.ts` and `hexPicking.ts`.** Convert hex ↔ world, and a ray to the ground plane → hex. Tests,
  pure math: every tile's centre picks back to that tile, and points near an edge pick the nearer tile.
- [ ] **Task 3: `HexMapSystem.ts`.** Instanced terrain, cities, offices, fog colour, tint and a hover ring through
  `Interaction`, drawn on demand through `FrameLoop`.
- [ ] **Task 4: The lab page.** `map-lab.html` and `src/lab/map/`, with `window.__mapLab` hooks to load a seed or a map
  size, hover a tile and lose the graphics context, as the office lab does. Add the page to `vite.config.ts`'s inputs.
- [ ] **Task 5: `scripts/map-check.mjs`**, modelled on `world-check.mjs`.

**Done when** `node scripts/map-check.mjs` passes:

- Maps of 36 × 25 and 128 × 80 each draw in under 100 draw calls.
- Hover picks the right tile at 20 sampled points.
- No frame is drawn in the second of two quiet seconds.
- A lost graphics context comes back through "Reload 3D view".
- There are no console errors.
- It writes screenshots at 1280 × 800.

#### Phase 4. The map career, playable (UI, part 2)

**Goal:** the owner plays a whole map career on a desktop.

- [ ] **Task 1: `mapStore.ts`.** The player's actions, End Turn, the rivals' turns through the worker with an animation
  queue, and the year's report.
- [ ] **Task 2: `worker.ts`.** Runs `takeRivalTurn` off the main thread, falling back to the main thread when workers
  fail. Test: both give the same result.
- [ ] **Task 3: The screens** (B17). `MapCareerScreen.tsx`, the planning panel with orders, the city panel, the rivals
  panel, the year's report, the career's end screen and the tour's map steps. View models go in `.ts` files with tests,
  as the career's `src/ui/career*.ts` do.
- [ ] **Task 4: Routing.** "Career" starts the map career where `canDrawOffice()` and `DESKTOP_QUERY` both pass, and
  today's career otherwise. The resume buttons follow the same rule.
  On desktop a "Classic career" entry starts today's career (A1, decision 6), and its resume button stays.
- [ ] **Task 5: `mapSave.ts`** (B16). Save to IndexedDB and resume, with tests against an in-memory stand-in.
- [ ] **Task 5b: Choosing the home city** (A1, decision 7). Before the first year the player sees the map in fog
  with only a few hexes round a random start in view, and the cities there to choose from, and clicks one to make it the
  HQ. The choice is part of the game's setup, so a replay and a save hold it. The candidates come from the seed: the
  generator's home for the player plus the other free cities within a few hexes of it (numbers in `MAP_CAREER`), never
  a rival's home or the Incumbent's branch city. The simulator's pilots keep the generator's home, so the map
  reports and golden tests do not move.
- [ ] **Task 6: `scripts/map-career-check.mjs`.** In headless Chromium:
  - At 1280 × 800: start a career, open an office, run a campaign, end three turns, then reload mid-year and resume.
    Fail on any console error.
  - At 390 × 844: "Career" opens today's career.

**Done when:**

- `node scripts/map-career-check.mjs`, `node scripts/career-check.mjs` and `node scripts/world-check.mjs` all pass.
- `npm test` passes.
- The owner plays a whole career, 1990 to 2038, and wants to play a second.

#### Phase 4b. Dev teams (Core; A1, decision 10)

**Goal:** every company may hire dev teams that walk the map and build its product faster, the rivals from 1990 as the
player does (B20); then one pass of tuning, with teams in play, brings the map career to its targets.

The phase plan is `docs/superpowers/plans/2026-12-04-map-career-units.md`. Each task below is one task in it, test
first. It comes ahead of Phase 2's Task 5, which becomes its Task 11.

- [x] **Task 0: Baselines and spec.** The simulator's three reports match their saved baselines; decision 10, B20 and
  rulings 31 to 40 are written.
- [ ] **Task 1: Config, state shape and save.** `map.units` and the bots' and the simulator's new numbers in
  `MAP_CAREER` and `MAP_DESIGN` (`units.cap.max` 0 there); `MapUnit`, `MapState.units` and the view's teams; a new save
  version, with version 1 migrated.
- [ ] **Task 2: The teams' arithmetic** (`src/map/units.ts`): walk costs, reach, sight, talent, crowding, the cap and
  the prices.
- [ ] **Task 3: Actions and fog.** Hire, walk and disband, each with the rules' reasons; a team's sight in view; moves
  set again as each year opens.
- [ ] **Task 4: The year and the projection.** The teams' work, upkeep and price in `endYear` and in `projectYear`;
  going out and newcomers; the log's block on teams; ruling 24's runway with upkeep.
- [ ] **Task 5: The bots' unit step** (`src/ai/map/unitLayer.ts`).
- [ ] **Task 6: The simulator.** Two pilots, the seventh target and the report's block on teams.
- [ ] **Task 7: The panels' words.** Orders, the city, the year's report, the rivals' moves, How to play and the tour.
- [ ] **Task 8: The 3D map.** A van for each team, four places a tile, and the reach drawn brighter.
- [ ] **Task 9: The screen.** The focused team and its reach, the panels' new lines, and a store test.
- [ ] **Task 10: The browser checks.** `map-check` at 19 draw calls at rest; `map-career-check` gains a run on teams.
- [ ] **Task 11: Tune** (Phase 2's Task 5, with teams in play). Numbers only, each change logged.

**Done when:**

- `npm test` passes. The only existing test files edited are the ones the phase plan lists
  (`src/ui/map/mapHelp.test.ts`, one constant).
- `npm run sim` and `npm run sim:career` print the reports saved in Phase 1, timings aside. With teams switched off
  (`set=map.units.cap.max=0`), `npm run sim:map -- games=100` prints Phase 4's saved report down to its timings.
- `node scripts/map-check.mjs` and `node scripts/map-career-check.mjs` pass, and so do `career-check`, `world-check`
  and `office-check`.
- `npm run sim:map -- strict=1` passes every target on seeds 1, 100001, 110001, 120001 and 130001, at 1,000 careers
  each, and `npm run sim:map -- games=5000 seed=200001` flags no pilot and holds the never-hires band.
- The owner, on a desktop, hires a dev team in 1990, walks it to a tech valley, and sees its work in the year's report.

#### Phase 4c. Teams take ground, buyouts, hardening (Core; A1, decisions 11 to 13)

**Goal:** a dev team takes ground where it stands (B8, B20); a company can buy a weakened rival, and nobody can buy
the player's (B11); and what is live is hardened: the deferred defects, one review of the whole branch, and the full
tuning on the full set of runs.

The phase plan is `docs/superpowers/plans/2026-12-05-map-career-ground-and-buyouts.md`. Each task below is one task
in it, test first, built with checks only (decision 13) until the one review of Task 17.

- [x] **Task 0: Baselines, spec and plan.** The simulator's reports match their saved baselines, and a new one is
  saved for the map career as it stands; decisions 11 to 13 and rulings 41 to 52 are written.
- [ ] **Task 1: A nearer camera for the map,** so that a van reads as a van.
- [ ] **Task 2: A dev team's price and upkeep shown exactly.**
- [ ] **Task 3: The ground's numbers and arithmetic** (`src/map/ground.ts`), switched off in `MAP_DESIGN`.
- [ ] **Task 4: The year, the projection and the log.** A tile's pool split by the offices' presence plus the
  teams'; the users teams won in the log.
- [ ] **Task 5: The bots value ground** beside a team's work.
- [ ] **Task 6: The simulator.** The users teams won at each checkpoint; one pilot played alone.
- [ ] **Task 7: The ground in the panels' words.**
- [ ] **Task 8: The browser check's run on a team's ground.**
- [ ] **Task 9: Buyouts' numbers, types and pure module** (`src/map/buyout.ts`), and the `"acquired"` reason.
- [ ] **Task 10: The buyout order.**
- [ ] **Task 11: The merger as the year closes, and the save's version 4.**
- [ ] **Task 12: The Incumbent's bids, the buy pilot and the simulator.**
- [ ] **Task 13: Buyouts in the panels' words.**
- [ ] **Task 14: The screen, and the browser check's run on a buyout.**
- [ ] **Task 15: The deferred defects worth fixing.**
- [ ] **Task 16: Measure,** before the tuning.
- [ ] **Task 17: The one whole-branch review, and its fix wave.**
- [ ] **Task 18: Tune.** Numbers only, each change logged.
- [ ] **Task 19: Done when.**

**Done when:**

- `npm test` passes. The only existing test files edited are the ones the phase plan lists.
- `npm run sim` and `npm run sim:career` print the reports saved in Phase 1, timings aside. With the three new
  switches off, `npm run sim:map -- games=100` prints the report saved on 5 Dec 2026; with teams off as well,
  Phase 4's.
- Every browser check passes, with `map-career-check`'s runs on a team's ground and on a buyout.
- `npm run sim:map -- strict=1` passes every target on seeds 1, 100001, 110001, 120001 and 130001, at 1,000 careers
  each, and on 5,000 careers from seed 200001 no pilot is flagged and the never-hires band holds.
- The owner, on a desktop, walks a team beyond an office's reach and sees the users it won in a year's report; and
  bids for a weakened rival, and sees it become the company's as the year closes.

#### Phase 5. Content (Major, then Minor)

**Goal:** the Major tier, then the Minor tier, each built engine first, then the simulator, then the screens.

- [ ] **Task 1: Buyouts** (B11). *Moved to Phase 4c by decision 12 (5 Dec 2026): built there as its Tasks 9 to 14,
  which carry these four tests; nothing of it is left for this phase.* `buyout.ts`, the `"acquired"` reason, the
  board's reasons listed in the panel, the Incumbent's bids, and a "buys whenever it can" pilot. Tests:
  - Each acceptance reason changes the chance as B11 says.
  - A refused offer costs only the order.
  - A merger moves users, offices, people and cash as B11 says.
  - A buyout's price is not one of the year's costs.
- [ ] **Task 2: Research** (B12). The meter, the draw, the pick, and the eight cards as data in config. Tests:
  - There is at most one draw a year.
  - The threshold grows 1.5 times after each draw.
  - A card's effect applies from that turn on.
- [ ] **Task 3: Story events** (B13). The events and their triggers as data in config, the choice card, callbacks, and
  the story record in the state and the replay. The simulator plays the events with the bot choosing by seed. Tests:
  - An event fires only from its year, and only once.
  - A callback falls due the stated number of years later, and survives a save and a replay.
  - Choices show tags, never numbers.
- [ ] **Task 4: The Minor tier.** The ticker, the Series A to N lines, the endings, the advisor lines, and the office
  screen opened from the map.

**Done when:**

- Every Phase 2 target still passes with the Major tier on.
- The bot's win share with random story choices is within 3 points of its share without the events.
- The browser checks pass.
- The owner decides when to merge and deploy.

### C4. Performance

- Tile data lives in typed arrays. The state crosses to the worker by structured clone.
- Under 100 draw calls on a 128 × 80 map (Phase 3's check). With dev teams the map is drawn in at most 11 meshes: 19
  draw calls at rest on "high" (17 before teams), 23 at most.
- A rival's turn takes under 200 ms in the worker on a mid-range laptop, as measured by `map-career-check.mjs`.
- 1,000 map careers simulate in under 10 minutes. The career takes about 30 seconds.

### C5. When the work is done

As the project asks: say how to run it, show the balance report, list every number changed and why
(`docs/map-career-rules.md`), and note the known gaps.

---

## Part D. Open questions and references

### D1. Open questions for the owner

1. **Market dominance.** Should holding half of all users for four years be a second way to win, as Phase 0 proposed?
   It changes the career's rule, so it waits for your call.
2. **Executive seats.** Should the pack's five cast members get executive seats, filled by your own hires?
3. **Buyouts of the player.** *Decided 5 Dec 2026 (A1, decision 12): no. Rivals may not buy your company in this
   version.* May rivals buy your company out, and if so, when?
4. **Map size.** How big should the map be, and how many cities, once you have played it? It starts at 36 × 25 with 14
   cities.
5. **Choosing a home.** *Decided 3 Dec 2026 (A1, decision 7): yes, from the few cities near a random start.* Should you pick your home city after seeing the map, as Offworld Trading Company lets players
   pick their headquarters (D2)?
6. **The menu.** *Decided 3 Dec 2026 (A1, decision 6): a "Classic career" entry on desktop; the Quick race stays.* Should there be a "Classic career" entry on desktop? Should the Quick race be hidden?
7. **Earlier events.** Should written event packs cover 1990 to 2021?

### D2. Precedents

These come from GameGene. Each link is tagged by its source: "makers' words" rests on an interview or talk by the
game's makers; a "GameGene judgement" is GameGene's summary of a pattern across many games.

| Where in this plan | Precedent |
|---|---|
| Orders from a budget (B7) | Old World gives one pool of orders for every kind of action ([makers' words](https://gamegene.app/en/library/records/claims/a071ee69-5153-4406-bc74-3389212aa16d)) |
| No walking units (A2, item 5; superseded by decision 10) | Offworld Trading Company cut scouts and engineers so that players could think about the market ([makers' words](https://gamegene.app/en/library/records/claims/cc069da6-f43a-47fb-abbe-23c051f89857)); Civilization V's one unit per tile ([makers' words](https://gamegene.app/en/library/records/claims/c39890e0-a71d-4ee1-9f26-8a3d548172fb)) |
| Where a dev team stands decides its work (B20) | [Make where a unit stands decide the advantage](https://gamegene.app/en/joseki/make-position-matter) (GameGene judgement) |
| A cap on dev teams, not upkeep alone (B20) | Civilization IV's city upkeep and Civilization V's unhappiness each only slowed a flood of cities, as Civilization IV's lead designer saw it; so upkeep only delays, and the cap does the stopping ([GameGene record](https://gamegene.app/en/library/records/claims/fb70e4f2-df0d-4d15-aa63-6cf89e7ff088)) |
| Buyouts (B11) | Offworld turned bought-out rivals into subsidiaries, so that a failing company stopped swaying the result ([makers' words](https://gamegene.app/en/library/records/claims/e16f2458-a0fa-4597-a529-339ab1522696)) |
| Hand-made pieces, generated layout (B3) | [Hand-make the pieces, and let generation arrange them](https://gamegene.app/en/joseki/generate-the-layout-hand-make-the-pieces) (GameGene judgement) |
| Fair starts (B3) | Civilization IV dropped horses found only on some continents, because advantages the player had not chosen felt unfair ([makers' words](https://gamegene.app/en/library/records/claims/123d5d70-5751-4176-bc18-5e1b9b7815c1)) |
| A small map (B3) | [Spend on density, not extent](https://gamegene.app/en/joseki/density-over-extent) (GameGene judgement) |
| A board that reads at a glance (B17) | The Battle of Polytopia's low-poly, high-contrast map ([makers' words](https://gamegene.app/en/library/records/claims/4692a905-6fb8-4798-94b8-fc592bf211ed)) |
| Each office costs more than the last (B7) | Northgard makes each new territory cost more ([makers' words](https://gamegene.app/en/library/records/claims/fe3a9840-c45b-4529-84b0-af4949cb5302)) |
| Research drawn, not picked from a tree (B12) | Old World's four tech cards ([makers' words](https://gamegene.app/en/library/records/claims/e350c107-ab10-4ade-8bf9-17e2d7a79421)) |
| A board's reasons, listed (B11) | Crusader Kings II sums visible reasons into one opinion ([makers' words](https://gamegene.app/en/library/records/claims/f2bb468f-9f44-472d-bc62-1faeeabd16bd)) |
| Pausing only for a choice (B13) | Civilization III's three kinds of message ([makers' words](https://gamegene.app/en/library/records/claims/c5719131-d78b-439e-a747-0b2aeea77dd0)) |
| Casting the pack's roles (B13) | Wildermyth casts its heroes into written roles ([makers' words](https://gamegene.app/en/library/records/claims/e76bda7b-358c-4a51-b7ea-39a60b2dd213)) |
| Consequences that follow from the choice (B13) | Crusader Kings II ([makers' words](https://gamegene.app/en/library/records/claims/5f40ac7b-0ef2-4d5b-811f-3dcb1d4e1e31)) |
