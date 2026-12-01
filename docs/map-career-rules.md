# StartUpWorld: map career rules

The map career is StartUpWorld's third game: the career (`docs/career-rules.md`) played on a map of hexes and cities.
The same four companies, the same years from 1990 to 2038, the same fourteen steps; what changes is where the users
are. Each company opens offices in cities, reaches the hexes around them, and wins the users on the hexes it reaches.
Its design is in `docs/superpowers/plans/2026-11-30-map-career.md` (Part B). This file is the record kept as the map
career is built. It says in what order a year is played, how each point the design left open was settled, which
numbers were added, and which numbers tuning changed and why. "The career" means the rules in `docs/career-rules.md`,
which the map career does not change: `MAP_CAREER` is the career's numbers plus a `map` block, and tuning the map
changes only that block. The numbers are in `src/config.ts` under `MAP_CAREER.map`; `MAP_DESIGN` in
`src/config.design.ts` freezes the block's starting values. Rule tests run on `MAP_TEST` (`src/map/testKit.ts`).

## Order of a year

A year has four phases.

1. **The year opens** (`startYear`).
   - The year's card is already revealed, as in the career: by step 14 of the year before, or by the game's setup.
   - Each company's order budget is set: 3 orders, plus 1 per branch, at most 8.
   - The turn order is fixed: the player first, then the rivals still in the game in hype order, with tie keys from
     `STREAM.mapTurnOrder`.
   - From 2022 a story event may come to the player (Phase 5).
2. **The player's turn.** Actions take effect at once, in the order given. `endTurn` passes the move.
3. **Each rival's turn**, in order. A rival sees the board as it stands, including the player's actions, through the
   same fog and public facts, and acts under the same rules.
4. **The year resolves** (`endYear`) through the career's fourteen steps, with the changes below.

A line under a step says what the map career changes there; a step with no line is played as in the career.

1. Plans are checked.
   - The settings are checked as the career checks a plan, with the branch staff taken off the people available.
   - Marketing is cut to the cash in hand when the company ended its turn, rounded down to the marketing step: the
     career's ruling 23, read at End Turn.
2. Layoffs.
   - Layoffs never take branch staff or the person raising (ruling 6).
3. The raise closes.
   - Nothing closes here. A raise or a listing closed when it was taken, at the opening valuation.
4. Work is done.
   - A tech valley office adds its bonus to Product work (x 1.1).
5. Product quality: gain, then decay, then the launch test.
6. Market: churn, then the pool is split by pull.
   - Split tile by tile: new users spread by demand, churn taken off each company's tiles, released users joined to
     their tiles' pools, each pool split by pull x presence (x 1.5 on a campaign's tiles). A tile no launched company
     reaches signs nobody up, and the report counts its users as unserved.
7. Poach attempts, in hype order.
   - None at this step. Each poach resolved when it was ordered; the person joins the poacher as the year ends
     (ruling 4).
8. Hiring, one candidate at a time in hype order.
   - Private candidates first, within each company's capacity, hire limit and campus cap; those it does not hire join
     the shared pool, which works as in the career (ruling 10).
9. Revenue and costs.
   - Rent and compute are added. The year's costs include the one-off costs paid during the turn (ruling 8).
10. Hype.
    - The valuation the year closes at carries the finance hub's x 1.1 for a company with an office there
      (ruling 3).
11. IPO check.
12. Bankruptcy, then the board vote.
    - A company that goes out leaves the map: its offices close, and its users return to their tiles' pools.
    - After a rescue the valuation is worked out again with the finance hub's factor (ruling 3).
13. Last company standing, then the ranking at the last turn.
    - The final ranking uses the valuation with the finance hub's factor (ruling 3).
14. The funding climate ticks down and next year's card is drawn.
    - A newcomer taking a seat gets a new home: its HQ goes in the non-metro city with the fewest offices, ties to the
      lowest city id, with a fog that starts fresh. From Phase 5, research meters fill and callbacks fall due.

## Rulings on open points

The owner approved rulings 1 and 2 on 30 Nov 2026.

1. A company that has raised this year cannot go public until the next (the career's ruling 21, under actions that
   apply at once). A public company cannot raise, as in the career.
2. No startup's home is a city where the Incumbent starts with a branch.
3. The finance hub's x 1.1 applies wherever that company's valuation is worked out: a raise, a listing, the year's
   close, after a rescue and the final ranking. It multiplies the funding climate handed to `valuationOf`, so the
   valuation is rounded once.
4. A poach keeps the career's floor: the target needs `poachFloor(rules)` people now. The person leaves at once; the
   target pays no salary for them this year; they join the poacher as the year ends.
5. A branch closed during the year: its person still does no work that year, it pays no rent that year, and a
   campaign in its city lapses. The order budget is fixed when the year opens.
6. People available for work = head count - layoffs - 1 in a year the company raised - branches open - branches
   closed this year, never below 0. Layoffs never take branch staff or the person raising. Nothing closes by itself.
7. The Incumbent's starting users are spread over the tiles it reaches, by demand x presence, by largest remainder.
8. The year's costs include rent, compute and the turn's one-off order costs (B7). What a company carries forward as
   last year's costs leaves out the moving bill (the career's ruling 41) and the one-off order costs; rent and compute
   stay in.
9. `state.carryOverUsers` always equals the sum of `tileCarry`. Unserved users leave the market (B8); they are not
   carried. `sum(tileUsers[c]) === companies[c].users` for every company, always.
10. The shared hiring pool is the career's: the era's candidates, the card's extras, people freed by companies that
    went out, and everyone laid off this year, then the spare private candidates.
11. New users are rounded again after `market.newUsersScale`. Rent, compute and one-off costs are whole dollars
    (`Math.round`).
12. A city is seen when its tile is. A new branch puts its reach in view; only the game's start reveals 4 hexes.
13. The player is every seat whose controller is not a computer style (`!isCpuKind`), in seat order; they move first.
    The Incumbent is the seat with archetype `"incumbent"`.
14. A record's action list need not end with `endTurn`: `resolveYear` ends the turn itself. `[]` and `null` both mean
    "keep last year's settings and end the turn".
15. The expand score of B14 is read, for Phase 1, as: (demand newly reached among seen tiles x the company's expected
    share there x the year's new users x the price of the company's tier x `cpu.rentYears` x expand weight x
    (1 + `cpu.favour` for a favoured city type)) - (opening cost + `cpu.rentYears` x the branch's rent). Phase 2 owns
    the final form.

## Numbers added to B18

Four numbers are not in the design's table (B18) and were added so that the rules above have a number to read.

| Number | Value | Why |
|---|---|---|
| `grid.noiseCell` | 6 | The side, in hexes, of the cells the generator's value noise is drawn on. The design says terrain is smooth but not how smooth: 6 makes water and hills come in bodies a few cities wide, not speckle. |
| `cpu.rentYears` | 3 | The years of a branch's rent that an expand score subtracts (ruling 15). B14 says "3 years' rent" in the text; it is a number, so it lives in the config. |
| `cpu.favour` | 0.25 | The share a favoured city type adds to an expand score (ruling 15). B14 says a personality "favours" some types but gives no size. |
| `sim.leaderYear` | 2010 | The year whose leader is checked against `leaderHoldsBelow`: the career's own year, kept so the map's simulator reads the same checkpoint. |

## Tuning log

Nothing tuned yet. `MAP_CAREER_DESIGN` equals `MAP_CAREER`, and the simulator will list any number that moves from it.

### Where the starting numbers stood

### What reading of C4 the map career is tuned on

### Numbers changed

| Number | Start | Now | Why |
|---|---|---|---|

### The five batches

### What the balance rests on

### What was tried and did not work
