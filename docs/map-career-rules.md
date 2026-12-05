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
   - Every dev team's moves are set again, to `units.moves` (ruling 32).
   - From 2022 a story event may come to the player (Phase 5).
2. **The player's turn.** Actions take effect at once, in the order given. `endTurn` passes the move.
3. **Each rival's turn**, in order. A rival sees the board as it stands, including the player's actions, through the
   same fog and public facts, and acts under the same rules. A rival that has agreed to be bought this year gives no
   order: its turn is the end of its turn, and it keeps last year's settings (ruling 47).
4. **The year resolves** (`endYear`) through the career's fourteen steps, with the changes below.

A line under a step says what the map career changes there; a step with no line is played as in the career.

1. Plans are checked.
   - The settings are checked as the career checks a plan, with the branch staff taken off the people available.
   - Marketing is cut to the cash in hand when the company ended its turn, rounded down to the marketing step: the
     career's ruling 23, read at End Turn.
   - The check is made as the year ends, on the company as it then stands: its head count less the people off work
     (ruling 6). So a company poached from after it set its split has the split refitted, with the career's note. A
     company that set nothing keeps last year's settings, refitted to the people it has.
   - The resolved plan then says what the company did in its turn: its raise percent, its poach target and whether
     it went public.
2. Layoffs.
   - Layoffs never take branch staff or the person raising (ruling 6).
   - The payroll is the head count the year opened with, less the layoffs.
3. The raise closes.
   - Nothing closes here. A raise or a listing closed when it was taken, at the opening valuation.
4. Work is done.
   - The work is that of everyone on the payroll who was not poached away, shared out by the split. The people off
     work are left out of the split, so they do no department's work (ruling 16).
   - A tech valley office adds its bonus to Product work (x 1.1).
   - Each dev team then adds its work to its company's Product work where it stands as the year ends: `devTeam.work`
     x its tile's talent x its crowding, which counts every company's teams on the tile. It is added after the tech
     valley's factor, and a team is not on the payroll (ruling 33).
   - A team's work is as it was before teams took ground: the presence it gives (ruling 41) is counted at step 6 and
     changes nothing here.
5. Product quality: gain, then decay, then the launch test.
6. Market: churn, then the pool is split by pull.
   - Split tile by tile: new users spread by demand, churn taken off each company's tiles, released users joined to
     their tiles' pools, each pool split by pull x presence (x 1.5 on a campaign's tiles). A tile no launched company
     reaches signs nobody up, and the report counts its users as unserved.
   - A company's churn is the career's count. A campaign's tiles are those its office in that city reaches. A
     company's share in its report is its share of every pool together, the unserved ones included.
   - The log counts the users each company won and lost by city: a tile's city is the nearest within the demand
     radius, the lower id on a tie, and a tile near no city is counted under none.
   - A company's presence on a tile is its offices' plus its dev teams': `reach.teamPresence` on a team's own tile,
     falling by `reach.presenceFalloff` a hex out to `reach.teamRadius`, the highest over its teams (ruling 41). A
     campaign's boost applies to the whole presence on the tiles its office reaches, and nowhere else (ruling 42).
   - In a year with a team, the log counts the users each company's teams won: on each tile, the users it won x its
     teams' part of its presence there, summed and rounded once (ruling 43).
7. Poach attempts, in hype order.
   - None at this step. Each poach resolved when it was ordered; the person joins the poacher as the year ends
     (ruling 4).
8. Hiring, one candidate at a time in hype order.
   - Private candidates first, within each company's capacity, hire limit and campus cap; those it does not hire join
     the shared pool, which works as in the career (ruling 10).
   - The log's candidates and picks are the shared pool's; its private hires are listed by company.
9. Revenue and costs.
   - Rent and compute are added. The year's costs include the one-off costs paid during the turn (ruling 8).
   - Salaries are for the payroll less anyone poached away (ruling 4): branch staff and the person raising are paid.
     Rent is for the branches open as the year ends, and compute is charged on the users the year closes with.
   - Cash pays the year's total less what was paid when it was ordered, so nothing is paid twice.
   - The costs gain a year's upkeep for each dev team the company holds as the year ends, and the prices of the teams
     it hired during the turn: one-off costs, paid at the hire and left out of last year's costs, where the upkeep
     stays, as rent does (ruling 34).
10. Hype.
    - The valuation the year closes at carries the finance hub's x 1.1 for a company with an office there that was
      open as the year opened (ruling 3).
11. IPO check.
12. Bankruptcy, then the board vote.
    - A company that goes out leaves the map: its offices close, and its users return to their tiles' pools. They
      wait on the tiles they were on, and they are all that is carried into the next year (ruling 9).
    - After a rescue the valuation is worked out again with the finance hub's factor (ruling 3).
    - A company that goes out loses its dev teams as the year closes, after paying the year's upkeep for them. A
      rescued company keeps its teams (ruling 36).
    - A company that agreed to be bought this year goes out here as "acquired", with no failure test: it is neither
      bankrupt nor rescued nor fired, whatever its cash (ruling 47).
13. Last company standing, then the ranking at the last turn.
    - The final ranking uses the valuation with the finance hub's factor (ruling 3).
    - Closing the books: what a company carries forward as last year's costs leaves out the moving bill and
      everything paid when it was ordered (rulings 8 and 18).
    - Then each buyout of the year closes, in the order accepted: the bought company's users move to the buyer tile by
      tile, its people up to the last office's size, its cash above $0, its offices where the buyer has none and its
      dev teams up to the buyer's cap; the buyer's view is worked out again (ruling 48). A buyer that is itself out as
      the year closes takes nothing, and the bought company's users wait on their tiles (ruling 49).
    - The valuation each company closed at is kept for next year's bids; 0 for a seat left empty (ruling 45).
14. The funding climate ticks down and next year's card is drawn.
    - A newcomer taking a seat gets a new home: its HQ goes in the non-metro city with the fewest offices, ties to the
      lowest city id, with a fog that starts fresh. From Phase 5, research meters fill and callbacks fall due.
    - A newcomer takes nothing from the company whose seat it has: no office, no users on any tile, no year book.
    - A newcomer starts with no dev team. The teams of the company whose seat it has went before it was seated, so
      its fresh fog holds none of their sight, and its first team is Dev team 1 (ruling 36).
    - The seat of a bought company is refilled as any other, two years on; the newcomer takes nothing of it.
    - Users a card takes from a company come off its tiles in proportion and wait on those tiles (ruling 9).
    - The year is then closed: no movers, no orders left, no campaigns, and a fresh year book for every company.

On a map of one tile where every company has its HQ, with no compute charged, a year is the career's year to the last
character of its state and its log (`src/map/year.parity.test.ts`), except in three kinds of year:

- a year in which no company has pull: the career keeps the pool for the next year, and the map counts it unserved
  (ruling 9);
- a year with a poach: the target pays no salary for the person poached, who does no work for it (ruling 4), and the
  fee is left out of last year's costs (ruling 18);
- a year in which a company raises and its layoffs would take the person raising: the map's layoffs never take them
  (ruling 6).

## Rulings on open points

The owner approved rulings 1 and 2 on 30 Nov 2026.

1. A company that has raised this year cannot go public until the next (the career's ruling 21, under actions that
   apply at once). A public company cannot raise, as in the career.
2. No startup's home is a city where the Incumbent starts with a branch.
3. The finance hub's x 1.1 applies wherever that company's valuation is worked out: a raise, a listing, the year's
   close, after a rescue and the final ranking. It multiplies the funding climate handed to `valuationOf`, so the
   valuation is rounded once. It counts only for a finance hub office the company has that was open as the year
   opened: an office it opened by an order this year (an `openOffice` action for that city in its year book) counts
   from next year, so a branch cannot be opened, used for a raise or a listing, and closed in one turn. Offices from
   the game's start and a newcomer's HQ were open as their first year opened, so they count at once (`climateFor`).
   (the owner, 1 Dec 2026)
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
    share there x the users in the market x the price of the company's tier x `cpu.rentYears` x expand weight x
    (1 + `cpu.favour` for a favoured city type)) - (opening cost + `cpu.rentYears` x the branch's rent). The users in
    the market are the users of every company still in the game, which are public (the company's own and each
    rival's), plus the year's new users. Phase 2 owns the final form. (the owner, 1 Dec 2026)

The owner confirmed rulings 16 to 20 on 1 Dec 2026.

16. Being off work means being left out of the split, as it does for the person raising in the career. The year's
    effective work is still that of everyone on the payroll who was not poached away, branch staff and the person
    raising included; a department's share of it is its people over that same number. So each person off work takes
    one person's share of the work with them, and is paid.
17. The year's end reads the offices as they stand when it runs. A branch opened this year reaches its tiles, pays
    rent, gives its private candidates and its city's bonus that same year, except the finance hub's bonus (ruling 3);
    a branch closed this year does none of these (ruling 5). (the owner, 1 Dec 2026)
18. Last year's costs (ruling 8) leave out a poach's fee too: it is paid when the poach is ordered, like an office or
    a campaign.
19. A newcomer's home needs a city that is not a consumer metro. On a map with none, which the generator never
    draws, the year's end throws.
20. A year resolved after the game's end changes nothing: the state is returned as it is, with the career's closed
    log and a map log of the usual shape in which nothing happened.
21. A poach succeeds when `nextFloat01(streamSeed(seed, turn, STREAM.mapAction, companyId)).value < chance`: its roll
    is keyed by the seed, the year and the company. A company poaches at most once a year, so the key is unique. This
    replaces B2's key for a poach, the count of the company's actions in the year, under which a free `settings`
    action before a poach changed its roll. `actionSeed` keeps B2's key for the rolls later phases add.
    (the owner, 1 Dec 2026)
22. The baseline bot opens a branch only when at least `baseline.minWorkers` people would still be at work
    afterwards: its head count, less the people off work now (ruling 6), less the new branch's `offices.staff`, is at
    least `baseline.minWorkers`. Rivals are not changed. (the owner, 1 Dec 2026)
23. `projectYear` is the career's projection with the market counted tile by tile. A tile the company does not reach
    adds nothing to its pool. On a tile it reaches, its share is its pull x its presence x its campaign boost over
    that plus each rival's estimated pull x that rival's presence from the offices the company can see. The year's
    new users on a tile are the engine's own split by demand. A rival's expected churn falls on the tiles where the
    company can see that rival's users, in proportion. Rent, compute and the turn's one-off costs are in the costs. A
    raise, a listing or a poach already taken this turn is read from the year book, not taken twice.
    (the owner, 1 Dec 2026)
24. Runway after an order is (cash - the order's cost) / (last year's costs - last year's revenue + the rent of every
    branch the company opened this year + the rent the order adds). Before a first year the costs are the payroll. No
    limit when that burn is 0 or less. Bots and the baseline use the same sum. (the owner, 1 Dec 2026)
25. A rival's turn. The plan is asked once, as the move begins. Its raise or listing goes first. A poach the plan asks
    for goes next (ruling 28). Then the map layer scores every legal order that leaves the style's least runway and
    takes the best above 0, again and again, until no order is left or none scores above 0. Scores are compared as
    plain numbers: an expansion's and a campaign's are dollars, a scout's is a count of tiles. On a tie an expansion
    beats a campaign beats a scout, then the lower city id. (the owner, 1 Dec 2026)
26. Scout (B14). A rival scouts only while fewer than `cpu.scoutBelowCities` (2) cities are open to it and it is under
    its style's most branches. A city is open when the company has seen it, has no office there, and it lies within
    `offices.expansionRange` of one of its offices. The scout is Phase 1's: toward the unexplored tile nearest its
    offices. Its score is the number of unexplored tiles it would reveal. It is free, so ruling 24 does not apply.
    (the owner, 1 Dec 2026)
27. Campaign (B14). For a launched company, in a city where it has an office: (the users expected in this year's pools
    on that office's tiles where a rival it can see is present x `cpu.campaignGain` (0.5) x the style's campaign
    weight x its tier's price) - the campaign's cost, then x (1 + noise x (draw - 0.5)). The users expected on a tile
    are the year's new users there, the users waiting there, the rivals' expected churn there and the company's own
    users there x its churn rate at the quality and price it has now. A rival is present on a tile when its estimated
    pull x its presence there is above 0: one that is not launched and not about to launch takes nothing from a pool.
    (the owner, 1 Dec 2026)
28. Poach (B14). The career's planner decides, as it does in the career, among the rivals the company shares a city
    with by the offices it can see. The map layer orders that poach if the rules allow it and it leaves the style's
    least runway (ruling 24). (the owner, 1 Dec 2026)
29. Pilots play the baseline's plan in the player's seat and change only its orders. Never expands: no orders. Expands
    whenever it can: an office in the seen city with the most demand newly reached whenever the rules allow one,
    whatever runway or team is left, else a scout. Campaigns with every order: a campaign in each city where it has an
    office, lowest city id first, then the baseline's orders. Poaches every year: a poach of the rival with the most
    users among those the rules let it poach (ties: higher quality, lower seat), then the baseline's orders. A pilot is
    flagged when it wins more than the baseline bot by more than `sim.loopholeMargin`, on the same seeds. The
    never-expands pilot is a target, not a flag. (the owner, 1 Dec 2026)
30. The home choice. The player (seat 0, the first startup) is offered its generator home and then the free cities
    nearest it: a city is free when it is no company's home and none of the Incumbent's branch cities, and is offered
    when it lies within `homeChoice.radius` hexes of the generator's home, nearest first (the lower id on a tie), the
    whole offer cut to `homeChoice.most` cities. While choosing, the player sees `homeChoice.viewRadius` hexes round
    each city offered and nothing else, so no rival's home is in view. Once it has chosen, what it saw stays seen: its
    fog is the opening fog with that ground raised to at least seen. A career with no home chosen takes the
    generator's home, as the simulator's pilots do, and is the career it was before the choice existed.
    (the owner, 3 Dec 2026)

Rulings 31 to 40 settle the dev teams of decision 10 (B20). The owner approved them with the plan for dev teams on
4 Dec 2026. Every number they name is in `MAP_CAREER.map.units`, and `units.cap.max` at 0 switches the teams off: no
hire is allowed, and a year plays as it did before teams.

31. **Hiring a dev team, and the cap.** A team is hired by an order, in a city the company has seen and has an office
    in, for `devTeam.priceSalaryYears` of the year's salary, paid from the cash in hand at once. It stands on the
    city's tile with the year's `units.moves`, and its number is the company's lowest free number from 1. A company
    holds at most `units.cap.base` + `units.cap.perBranch` × its branches open now, and never more than
    `units.cap.max`. A company that closes branches keeps the teams it holds, even above its cap; it hires no more until
    it is under it. After the checks every action has, a hire is refused for the first of: "No orders left this
    year."; "Dev teams are not part of this game." (`units.cap.max` is 0); "That city has not been seen."; "A dev team
    is hired at one of the company's own offices."; "No room for another dev team: N at most with B branches."; then
    the price against the cash in hand, as every order's cost is checked. (decision 10, 4 Dec 2026)
32. **Walking.** A walk is free and takes no order. A team may walk to a tile of land or hills its company has seen,
    over seen ground only: entering a land tile costs 1 move and a hills tile `units.hillsCost`; water is never
    entered. Other teams and cities never block a team, and any number of teams may share a tile. A walk costs the
    cheapest way there (`walkCosts` in `src/map/units.ts`). A team has `units.moves` a year, set again as each year
    opens; it may spend them in several walks, and may walk in the year it is hired. After the checks every action
    has, a walk is refused for the first of: "No such dev team."; "No such tile."; "Dev team N is already there.";
    "That ground has not been seen."; "A dev team cannot walk on water."; "No way there over ground the company has
    seen."; "Too far this year: it takes K moves and Dev team N has M left." A tile not seen is refused as not seen,
    whatever its ground, so a walk never tells what fog hides. (decision 10, 4 Dec 2026)
33. **Work and crowding.** As the year ends (step 4), each team adds `devTeam.work` × its tile's talent × its crowding
    to its company's Product work, after the tech valley's factor (B4). The catch-up multiplier then applies to the
    whole, as in the career. A tile's talent is its city type's `devTeam.talent`, or `devTeam.openGround` on a tile
    with no city. The crowding counts the teams of every company on the tile as the year ends: for n teams it is
    `devTeam.crowding[n − 1]`, and its last entry for more. A team is not one of the company's people: it is paid no
    salary, is never off work, and counts for neither the office ladder nor hiring. (decision 10, 4 Dec 2026)
34. **The teams' money.** Each team a company holds as the year ends costs `devTeam.upkeepSalaryYears` of the year's
    salary, in the year's costs. A team disbanded during the year costs none, as a branch closed during the year pays
    no rent (ruling 5). The price is a one-off cost under ruling 8: in the year's costs, paid when it was ordered, and
    left out of last year's costs; the upkeep stays in them, as rent does. Unlike an office's cost, the price has no
    line in the year book's `paid`: the year's end reads it from the year's `unitHired` events. A company with no cash
    cannot hire, but it can still walk and disband its teams. (decision 10, 4 Dec 2026)
35. **Sight and fog.** A tile within `units.sight` of one of a company's teams is in its view, as a tile its offices
    reach is; the view is worked out again after every hire, walk and disband. A company sees a rival's team only on
    a tile it has in view now. In `projectYear` (ruling 23), the crowd on a tile counts the company's own teams and
    only the rivals' teams it can see there. (Extends ruling 23; decision 10, 4 Dec 2026)
36. **Going out and newcomers.** A company that goes out loses its teams as the year closes (step 12), after paying
    that year's upkeep. A newcomer taking its seat starts with none, so its first team is Dev team 1. A rescued
    company keeps its teams. (decision 10, 4 Dec 2026)
37. **The bots' unit step.** A bot plays it after the plan's poach and before the map layer's orders (ruling 25), as
    three passes, and draws nothing.
    - **Disband.** While the company has a team and its runway with no order (ruling 24) is under
      `cpu.teamDisbandRunway`, its highest-numbered team goes. The upkeep of a team held last year is in last year's
      costs, so a disband does not lift that runway: in practice every team goes.
    - **Hire.** While it holds fewer teams than both its style's `maxTeams` and its cap, the hire is allowed, and
      ruling 24's runway, with the price as the order's cost and the upkeep as its rent, leaves the style's
      `minRunway`, it hires a team in the office city where a new team would work best, counting the teams it can see
      there; the lower city id on a tie.
    - **Walk.** Each team with all its moves, by number, walks toward the seen city, reachable over seen ground, where
      it would do the most work over the years left: `(years left − years on the way) × its work there + years on the
      way × its work on open ground`. The years left count this one. The years on the way are those that end with the
      team still walking, `ceil(cost ÷ units.moves) − 1`, so a city reached this year counts from this year. Staying
      is a target too. Ties go to staying, then the shorter walk, then the lower city id. The team walks along the
      cheapest way, as far as its moves reach this year.
    Ruling 24's burn adds the upkeep of the teams the company hired this year. The baseline bot plays the same step
    with `baseline.maxTeams` and `baseline.teamRunway`. (Extends ruling 25; decision 10, 4 Dec 2026)
38. **The pilots and the seventh target.** Every pilot keeps the baseline's dev teams, the never-expands pilot too, so
    the sixth target still measures offices. Two pilots are added, played only when `units.cap.max` is above 0: "Never
    hires dev teams", the baseline holding none; and "Hires dev teams whenever it can", a loophole pilot that holds as
    many as its cap allows, asks no runway and never disbands. The seventh target: the never-hires pilot's win share
    is from 0.4 to 0.8 of the baseline bot's (`sim.targets.neverHiresShare`), compared to a billionth. A baseline bot
    that never wins fails it, and nothing is divided. Like a flag, it is decided on 5,000 careers. (Extends ruling 29;
    decision 10, 4 Dec 2026)
39. **Saves from before dev teams.** A save made before dev teams (version 1) is migrated as it is read: its state
    gets an empty list of teams, and it takes this build's version. Its career plays on under the new rules, so its
    rivals may hire teams from its current year. The years it recorded hold no team, and replay as they were. A save
    of any other version is refused, as before. A team in a save must belong to one of the game's companies, have a
    whole number of 1 or more that no other team of its company has, stand on a tile of the map that is not water, and
    have a whole number of moves left, 0 or more, and the list is in order, by company, then number; a save that breaks
    any of these is refused. (decision 10, 4 Dec 2026)
40. **The teams in the log.** A year's map log has a `units` block (each company's team work, upkeep and hire price)
    only in a year in which a company held a team as the year closed, or hired one during it. The log of a year with
    no team is as it was before teams. (decision 10, 4 Dec 2026)

Rulings 41 to 52 settle the owner's decisions 11 and 12 of 5 Dec 2026: dev teams take ground, and a weakened rival can
be bought (B8, B11 and B20). The calls inside them that the owner was told of as calls (when a takeover closes, what
becomes of a bought rival's teams, one bid a year, "short of cash", the market-only presence) are in A1 of the build
plan. Three numbers switch them off, and `MAP_DESIGN` holds each at its off value: `reach.teamPresence` 0 (a team
gives no presence), `cpu.teamGround` 0 (the bots weigh work alone) and `buyout.perYear` 0 (no bid is allowed).

41. **A team's presence.** A dev team gives its company presence: `reach.teamPresence` on the tile it stands on, and
    that x `reach.presenceFalloff` for each hex out to `reach.teamRadius`, on every tile of the grid there. Over a
    company's teams the highest counts on a tile, never the sum. A company's presence on a tile is its offices' (B6)
    plus its teams', with no cap: a team on an HQ's tile makes 1.5. It counts for the market only, at step 6 and in
    the projection. What is in view, a scout's range, where a branch may open, the poach's shared city, private
    candidates and a city's bonus are still the offices' alone; a team's own sight (ruling 35) is as it was, and
    `reach.teamRadius` is never more than `units.sight`. A team keeps its Product work (ruling 33). Users a team won
    are the company's users like any others: they stay on their tiles when the team walks on or is disbanded, and
    churn as all users do, as B6 has it for a closed branch. With `reach.teamPresence` at 0 a team gives none, and a
    year plays as it did before. (decision 11, 5 Dec 2026)
42. **The split and the projection, with teams.** Each tile's pool goes to the launched companies that reach it by
    pull x presence x boost, the presence as ruling 41 has it. A campaign's boost is set on the tiles its office
    reaches and applies to the whole presence there, the team's part included; off those tiles a team's presence has
    no boost, and two campaigns over one tile boost it once. A company that is not launched wins nothing, with a
    team or without. In `projectYear` (ruling 23) the company's own presence counts its own teams; a rival's counts
    its offices in sight and its teams on tiles the company has in view now, and no others. (Extends rulings 23 and
    35; decision 11, 5 Dec 2026)
43. **The users teams won, in the log.** In a year whose log has the teams' block (ruling 40), and with
    `reach.teamPresence` above 0, the block has `won`, by company: on each tile, the users the company won x its
    teams' presence / (its offices' presence + its teams'), summed over the tiles and rounded once. With the presence
    at 0 the block has no such key, and the log is what it was. (Extends ruling 40; decision 11, 5 Dec 2026)
44. **The bots weigh the ground.** In the unit step (ruling 37) a place's worth to a team is its work there plus
    `cpu.teamGround` x the users the team would win there this year / the year's new users on the whole map. The
    users it would win: over the tiles within `reach.teamRadius` of the place that the company has seen, (the year's
    new users and the users waiting there, and the rivals' expected churn there) x (the company's share with the
    team - its share without it), each share its pull x presence x boost over that plus the rivals' estimated pull x
    presence. The pull is the company's own of last year, so a company that has not launched weighs work alone. A
    hire reads this for a new team in each office city. A walk reads it for staying and for each seen city, with the
    walking team left out of "without"; the years on the way count open ground's work and no ground. The market is
    estimated once a move, before the step's first disband, on the board with a rival's teams counted only where the
    company's offices reach: what a team's own sight shows comes and goes with its walk, and a worth that read it
    would turn the team round, year after year. With `cpu.teamGround` or `reach.teamPresence` at 0 nothing is
    estimated and the step is ruling 37's. It draws nothing. (Extends ruling 37; decision 11, 5 Dec 2026)
45. **Who can be bought, and the price.** Only a company a computer plays can be bought: a bid for any other seat
    is refused, whoever makes it, so the player's company is never bought (D1.3). A rival is weakened, to a buyer,
    when any of these holds: its closing valuation last year is at most `buyout.weakRatio` x the buyer's, and the
    buyer's is above 0; its runway with no order (ruling 24) is under `buyout.weakRunway` years; it has been
    rescued. The price is the rival's closing valuation last year x `buyout.premium`, and never less than
    `buyout.floorSalaryYears` x its head count x the year's salary: by the career's valuation a company with no
    users is worth $0, and without the floor it would be given away with its cash and its people. Last year's
    valuations are kept in the state (`map.lastValuation`): each company's close, a rescue's new valuation counted,
    and 0 for a seat whose company has closed no year. (decision 12, 5 Dec 2026; the floor was added with the build
    plan and told to the owner as an open choice)
46. **A bid's refusals, in order.** After the checks every action has, a bid is refused for the first of: "No orders
    left this year."; "Buyouts are not part of this game." (`buyout.perYear` is 0); "That company cannot be bought."
    (no such company, the bidder itself, or one that is out); "That company is not for sale." (a seat no computer
    plays); "No bids in the last year."; "One bid a year." (it has made `buyout.perYear` bids this year, won or
    lost); "X has already agreed to be bought."; "X has not closed a year yet."; "X is not for sale yet: a rival can
    be bought once it is short of cash, has been rescued, or, when your company is worth something, is worth N% of it
    or less."; then the price against the cash in hand, as every order's cost is checked. (decision 12, 5 Dec 2026)
47. **The answer now, the merger as the year closes.** A bid is an order, and the target's board answers at once. The
    chance it accepts is `buyout.base` plus the change of each reason that holds, held between `buyout.min` and
    `buyout.max`: short of cash (its runway under `buyout.weakRunway`); rescued; the buyer's hype above its own; a
    Bootstrapper, unless it is short of cash; public. The roll is keyed by the seed, the year, the buyer and the
    target (`actionSeed`), so nothing done before it and no reload changes it, and it is not the poach's number
    (ruling 21). Refused, a bid costs the order and nothing else. Accepted, the price is paid at once from the cash
    in hand, and is no line of the year's costs (B10). The company that agreed gives no more orders that year,
    nobody else may bid for it, and its year is played like any other; at step 12 it goes out as "acquired", with no
    failure test. No bid is allowed in the last year: the merger would come after the ranking. (decision 12 and the
    calls told with it, 5 Dec 2026)
48. **What moves in a merger, and in what order.** After the books close and before a newcomer is seated, each deal in
    the order accepted (the movers' order, then each mover's own):
    1. The bought company's users become the buyer's, tile by tile; none goes to a pool.
    2. Its people join the buyer up to the last office's size, and the rest join the shared hiring pool. The buyer's
       office does not move now: if it is too small, the career's move comes, and is paid, as next year closes.
    3. Its cash, if above $0, becomes the buyer's.
    4. Each of its offices in a city where the buyer has none becomes the buyer's branch, its HQ like the rest, open
       as of next year; the others close.
    5. Its dev teams, lowest numbers first, join the buyer up to the buyer's cap counted with its new branches, each
       with the buyer's lowest free number and hired as of next year; the rest go.
    6. The buyer's view is worked out again from its offices and teams. It takes nothing of the bought company's fog.
    The log's `buyouts` lists each deal with what moved; a year with none has no such key. The seat is refilled two
    years later, as in the career. Users still equal the tiles' sum for every company (ruling 9). (decision 12 and
    the calls told with it, 5 Dec 2026)
49. **A buyer that is out as the year closes takes nothing,** whether it went bankrupt, was fired, or was itself
    bought that year. Its target is still out as "acquired" and the price is spent; the target's users wait on their
    tiles for next year's pools and its people are freed, as when any company goes out. (decision 12, 5 Dec 2026)
50. **The bots' bids, and the pilot.** A style with `buys` (the Incumbent) lists a bid for each rival the rules let
    it bid for whose chance is at least `buyout.botBidAt` and whose price leaves its `minRunway` (ruling 24). The
    score is the target's users x the price of the target's tier x `buyout.botYears`, less the price, with the
    style's noise drawn from a stream of the bid's own, so no other order's draw moves. On a tie an expansion beats a
    campaign beats a bid beats a scout. The baseline bot never bids. A loophole pilot, "Buys out whenever it can",
    bids for the rival with the most users among those the rules allow (ties: higher quality, lower seat) with no
    runway asked, then plays the baseline's orders; its batch is played only when `buyout.perYear` is above 0.
    (Extends rulings 25 and 29; decision 12, 5 Dec 2026)
51. **The save's version 4.** The state holds last year's valuations, so the save's version is 4. A version 3 save is
    migrated as it is read: the valuations come from its last report (for a company in the game that still holds its
    seat; 0 for any other), and are all 0 with no report. A version 1 save gets its empty list of teams first
    (ruling 39). The valuations must be one finite number of 0 or more for each company. A rival's milestone may say
    it was bought, and by whom. The player's own milestones may not, and a save whose player went out as bought is
    refused. (Extends ruling 39; decision 12, 5 Dec 2026)
52. **What the player is told.** Every bid is public news: the rivals' moves tell each bid and its answer, wherever it
    happens. A rival's cash stays private: a runway under the line is said as "short of cash", with no amount. The
    reasons that move a board are listed with the bid, in words that name no rival's style, which the game shows
    only once it is over. A bought rival is said to be bought, and by whom, wherever a company's exit is told; its
    users and people are not said to be "set free" as a bankrupt rival's are: they went to its buyer, or, when the
    buyer went out too, the year's report says so. (decision 12 and the calls told with it, 5 Dec 2026)

## Numbers added to B18

Ten numbers are not in the design's table (B18) and were added so that the rules above have a number to read.

| Number | Value | Why |
|---|---|---|
| `grid.noiseCell` | 6 | The side, in hexes, of the cells the generator's value noise is drawn on. The design says terrain is smooth but not how smooth: 6 makes water and hills come in bodies a few cities wide, not speckle. |
| `cpu.rentYears` | 3 | The years of a branch's rent that an expand score subtracts (ruling 15). B14 says "3 years' rent" in the text; it is a number, so it lives in the config. |
| `cpu.favour` | 0.25 | The share a favoured city type adds to an expand score (ruling 15). B14 says a personality "favours" some types but gives no size. |
| `sim.leaderYear` | 2010 | The year whose leader is checked against `leaderHoldsBelow`: the career's own year, kept so the map's simulator reads the same checkpoint. |
| `baseline.minWorkers` | 3 | The fewest people the baseline bot keeps at work when it opens a branch (ruling 22). With three at work its 40/40/20 split still has a recruiter, so it keeps hiring; with two it had none and never hired again (finding 4). |
| `cpu.campaignGain` | 0.5 | The share of a contested pool that a campaign's score counts as won (ruling 27). B14 writes "x 0.5" in the text of its campaign score; it is a number, so it lives in the config. |
| `homeChoice.radius` | 8 | How far from the generator's home a city may lie and still be offered as the player's home (ruling 30). The design says the player may choose a home, not how far from the one it is given. |
| `homeChoice.most` | 4 | The most cities offered, the generator's home among them (ruling 30). |
| `homeChoice.viewRadius` | 3 | The hexes the player sees round each city offered while choosing (ruling 30). Cities stand at least `cities.minSpacing` 5 apart, so no city but those offered is in view. |
| `cpu.scoutBelowCities` | 2 | A rival scouts while fewer seen cities than this are open to it (ruling 26). B14 writes "fewer than 2 seen cities" in the text of its scout score; it is a number, so it lives in the config. |

Decision 10 (4 Dec 2026) added the dev teams' numbers. B18 lists them too; why each starts where it does is here. All
are starting values for the tuning.

| Number | Value | Why |
|---|---|---|
| `units.cap` | base 1 · perBranch 1 · max 4; `MAP_DESIGN`: max 0 | One team from the first year, one more for each branch, four at most (ruling 31). `MAP_DESIGN` holds max 0, the off switch: every test on the design's numbers plays with no team, and `set=map.units.cap.max=0` plays the game as it was before teams. It is a number because the simulator's `set=` takes no true or false. |
| `units.moves` | 3 | A year's walk (ruling 32). Cities stand at least `cities.minSpacing` 5 apart, so a team reaches a neighbouring city in about two years. |
| `units.hillsCost` | 2 | What entering a hills tile costs. A whole number, at least 1 and at most `units.moves`, as the walk's bucket queue needs. |
| `units.sight` | 2 | The hexes round a team in its company's view (ruling 35): less than a scout's radius of 3, so scouting still sees further. |
| `units.devTeam.priceSalaryYears` | 0.5 | Half a first branch's opening cost. The startups' crisis is cash in 1992 and 1993, so a first team has to stay cheap. |
| `units.devTeam.upkeepSalaryYears` | 1 | A team costs what a person costs each year. |
| `units.devTeam.work` | 1.0 | About one product person's work in a startup of three, and about 2% of a 100-person Incumbent's. The era's `quality.gainPerWork` already scales what a unit of work buys, so there is no table by era. |
| `units.devTeam.talent` | techValley 2 · universityTown 1.5 · offshoreHub 1.25 · consumerMetro 1 · financeHub 1 · powerTown 0.75 | Where a team stands decides its work (D2): the tech valleys and university towns are worth the walk. |
| `units.devTeam.openGround` | 0.5 | A team between cities works at half. |
| `units.devTeam.crowding` | 1, 0.75, 0.6, 0.5 | For 1, 2, 3, and 4 or more teams of any company on one tile. Two teams in one tech valley each do a university town's work; nobody is locked out. |
| `cpu.personalities.*.maxTeams` | Blitzscaler 2 · Bootstrapper 2 · Incumbent 1 | The most teams each style keeps (ruling 37). The tuning keeps every style at 1 or more unless the owner says otherwise. |
| `cpu.teamDisbandRunway` | 0.5 | A bot disbands its teams when its runway with no order is under half a year (ruling 37). |
| `baseline.maxTeams` | 2 | The baseline bot, the player's stand-in, keeps at most two. |
| `baseline.teamRunway` | 1.5 | The runway a hire must leave the baseline bot. Its office gate, `baseline.minRunway` 3, would keep it from a first team in 1990. |
| `sim.targets.neverHiresShare` | 0.4 to 0.8 | The seventh target (ruling 38): teams help, but are not a must. |

Decisions 11 and 12 (5 Dec 2026) added the ground's and the buyouts' numbers. B18 lists them too. All are starting
values for the tuning.

| Number | Value | Why |
|---|---|---|
| `reach.teamPresence` | 0.5; `MAP_DESIGN`: 0 | A team's presence on its own tile (ruling 41): half an office's, so a team takes ground without replacing a branch. `MAP_DESIGN` holds 0, the off switch. |
| `reach.teamRadius` | 1 | Its own tile and the six round it. A whole number, never more than `units.sight`, so the ground a team takes is ground it sees. |
| `cpu.teamGround` | 25; `MAP_DESIGN`: 0 | What the bots give the ground beside the work (ruling 44): winning a twenty-fifth of the year's new users is worth one unit of Product work. At 0 they weigh work alone. |
| `buyout.perYear` | 1; `MAP_DESIGN`: 0 | The bids a company may make a year (ruling 46). `MAP_DESIGN` holds 0, the off switch; it is a number because the simulator's `set=` takes no true or false. |
| `buyout.weakRatio` · `weakRunway` | 0.5 · 1 | B11's: worth half the buyer or less; a runway under a year. |
| `buyout.premium` | 1.3 | B11's: the price over last year's closing valuation. |
| `buyout.floorSalaryYears` | 1 | The least a company costs: a year of its payroll (ruling 45). At 0 the price is B11's alone, and a company with no users costs nothing. |
| `buyout.base` · `min` · `max` · `reasons` | 0.5 · 0.1 · 0.9 · short of cash +0.3, rescued +0.2, hype +0.1, a Bootstrapper -0.3, public -0.2 | B11's table (ruling 47). |
| `buyout.botYears` · `botBidAt` | 3 · 0.5 | B14's: a bot values a target's users at three years of revenue, and bids only at an even chance or better (ruling 50). |

## What Phase 1 found, left for Phase 2

Four things the first simulator runs showed. Phase 1 changed only the first, and only a number. The owner settled the
third and the fourth on 1 Dec 2026 (rulings 15 and 22); Phase 2 settled the second (ruling 26). Every simulator figure
in this file is the baseline bot's. The targets of the first two runs in the tuning log are those of the bot of
finding 4, stuck at three people for most of its careers, so they are no baseline for tuning; the third run's, on the
owner's decisions, are not that trapped bot's.

1. **Fairness.** On the starting numbers, 536 of seeds 1 to 1,000 find no map within the spread of 0.10 in 50 tries
   and keep the fairest. The median kept spread is 0.105, the 90th percentile 0.176 and the worst 0.304. One draw
   costs about 0.07 ms, so more tries are cheap. Phase 1 then raised `homes.tries` to 400, which leaves about 1% of
   maps falling back; the bar of 0.10 is unchanged (see "Numbers changed").
2. **Rivals never open an office on a generated map.** Cities are at least 5 hexes apart (`cities.minSpacing`), a
   company's starting fog reveals 4 (`fog.startRadius`), and rivals get scouting only in Phase 2 (B14), so a rival
   never sees a city to expand to. Only the baseline bot, which scouts, expands. Over seeds 1 to 20 and ten years the
   rivals opened no office and the bot about 30. Settled by ruling 26: a rival scouts while fewer than 2 seen cities
   are open to it, so it comes to see the cities it can expand to.
3. **The expand score of ruling 15 is negative at the plan's market sizes.** In 1990 a branch is worth about $9,000
   against $70,000 to $130,000 of opening cost and rent. One option for Phase 2: read "demand newly reached" as a
   share of all the users in the market, which is public, and not of the year's new users. Settled by ruling 15 as
   reworded: the score counts the users in the market. Ruling 26 settled finding 2 for Phase 2: a rival on a generated map
   scouts until it sees a city to expand to.
4. **The baseline bot traps itself at three people.** It opens a branch whenever its runway allows
   (`src/ai/map/mapLayer.ts`, `src/ai/map/takeTurn.ts`), then refits its split to the people left
   (`src/ai/map/companyLayer.ts`). With a team of 3, one branch leaves 2 people at work, and the bot's 40/40/20 split
   of 2 people has no recruiter. Its recruiting work is then 0, so it never hires again, and no bot ever closes a
   branch. In the tuned 1,000-career report its median team is 3 at all six checkpoint years, against 4, 10, 28, 56,
   81 and 116 in the career's saved report; its career ends early in 40.8% of careers, against 18.9%; and in 150
   careers its split had exactly one worker in 3,539 of its 4,566 years. Two options for the owner, neither built:
   open a branch only while a set number of people stay at work, or keep one recruiter while the hire limit is above
   0. Phase 1 does not change the bot. Settled by ruling 22: the bot opens a branch only while three people stay at
   work.

## How the simulator measures the targets

`npm run sim:map` plays the map career on the same seeds eight times and prints one report: by the baseline bot, and by
seven pilots, the last of them the buy pilot, which is played only with buyouts on (`buyout.perYear` above 0).

1. **The baseline bot's batch.** The baseline bot in the player's seat, against the three computer styles. The report is
   the career's own (`formatCareerReport`, read against `MAP_CAREER.map.sim`) with the map's facts under it: the map,
   the branches each style has as each checkpoint year closes with the share of the demand they reach, the dev teams
   each style holds as those years close with the Product work they added that year (only in a run where a team was
   hired) and, in a run where a team won users, the users each style's teams won that year, then, in a run where any
   company bid, the buyouts (the bids and the buyouts closed per career, the share of careers with a buyout, the share
   of the buyouts each style that bought made, and the median year of a buyout, which has no row when none closed), and
   the wins by the type of the home city (a 1990 company's win only; the Incumbent's home is always a consumer metro
   and is left out). The career's two blocks on what the final year and reading the timeline are worth are not printed:
   the map career has no such pilots.
2. **The never-expands pilot's batch.** The baseline's plan and its dev teams, with no office and no scout: its only
   orders are its dev teams' hires (rulings 29 and 38). It is the sixth target.
3. **The never-hires pilot's batch.** The baseline bot holding no dev team (ruling 38). It is the seventh target.
4. **The loophole pilots' batches:** expands whenever it can, campaigns with every order, poaches every year, hires dev
   teams whenever it can (as many as its cap allows, with no runway asked and no team ever disbanded), and, last, buys
   out whenever it can: a bid for the rival with the most users among those the rules let it bid for (ties: higher
   quality, lower seat), with no runway asked, and then the baseline's orders (ruling 50).

The two pilots that are about dev teams, the never-hires pilot and the one that hires whenever it can, are played only
when `units.cap.max` is above 0. With `set=map.units.cap.max=0` the run is the one of before dev teams: five batches
(six with buyouts on), four pilots, six targets and three loophole verdicts, with no line for the seventh target and no
block for the teams. The buy pilot is played only when `buyout.perYear` is above 0: with it at 0 no bid is allowed, and
the pilot would play the baseline's turn. With `set=map.buyout.perYear=0` the run is the seven batches of before
buyouts, with no row for that pilot and no Buyouts block, since nobody bids. The block reads the baseline bot's batch,
where the Incumbent is the one style with `buys` and so the one that bids (the baseline bot never does: `baseline.buys`
is false and no code offers it a bid); it has a "Bought by" row for each style that bought.

A pilot is **flagged** when its win share is above the baseline bot's by more than `sim.loopholeMargin` (3 points),
compared to a billionth. A flag is decided on 5,000 careers (`games=5000`): on fewer, two win shares move a point or two
from chance, and the report says so under the loophole table.

**The sixth target.** The never-expands pilot's win share must be below `neverExpandsBelow` (0.5) times the baseline
bot's. It reads `P% of B%`: the pilot's share of wins, then the baseline bot's. A baseline bot that never wins leaves no
share to be under, so the check reads FAIL and nothing is divided.

**The seventh target.** The never-hires pilot's win share must be from 0.4 to 0.8 of the baseline bot's
(`neverHiresShare`), both ends in, compared to a billionth. It reads `P% of B%`, as the sixth does. A baseline bot that
never wins fails it, and nothing is divided. Its line is printed under the sixth, PASS or FAIL, whenever the pilot's
batch was played. Like a flag, it is decided on 5,000 careers (ruling 38): on fewer, a ratio of two win shares moves by
chance.

`pilots=0` plays the baseline bot's batch alone, for trials while tuning: the loophole table reads "none run", the
sixth target "not measured in this run", and the seventh has no line. `pilot=<name>` plays the baseline bot's batch and
that one pilot's, for the trials of a target or a row that one pilot decides (the names are `neverExpands`,
`alwaysExpands`, `campaigner`, `poacher`, `neverHires`, `alwaysHires` and `buyer`): its batch stands where it stands in a full run,
the never-expands pilot's as the sixth target, the never-hires pilot's as the seventh and any other as a one-row loophole
table, and what was not played reads as it does with `pilots=0`. `pilot=` is refused beside `pilots=`, and a pilot about
dev teams is refused when `units.cap.max` is 0. `pilots=` and `pilot=` are for `mode=map` and are an error with another
mode. `strict=1` exits with code 1 when any of the six fails; the seventh, printed under them, is decided on
5,000 careers as a flag is, and does not change the exit code. A batch of 100 careers takes about a minute on the build
machine (the eight batches of a run of 100, with everything on, took 462 s, the baseline bot's 58 s of them), so a batch
of 1,000 takes about ten minutes, the spec's limit (C4), and the full run of eight, with buyouts on, about an hour and
a quarter.

## Interactivity (5 Dec 2026)

Five things make the map career feel alive on a desktop browser. None of them writes the rules' state or the save, and
each is off for a touch screen (hover and drag need a fine pointer; the Orders buttons stay). The plan is
`docs/superpowers/plans/2026-12-05-map-career-interactivity.md`.

- **Hover cards.** A small card beside the pointer for the tile under it or a dev team's chip, built from the same
  view the City panel reads, so it never tells what the fog hides: unexplored ground says only "Not explored yet", a
  rival's chip says only "<Rival>'s dev team". At most four lines. Shown while the player is planning and while a
  home is being chosen; never over the rivals' strip, an open report, an order's question, a dialog or the tour.
- **A path preview.** With one of the player's teams selected, the tiles of its cheapest walk to the tile under the
  pointer are drawn in violet, and the card gives the cost ("Dev team 1: 3 of 3 moves") or says "Too far: 4 moves, 3
  left". It recolours tiles, so it costs no draw call.
- **Drag to walk.** Pick up the selected team's chip and drop it on a tile inside its reach: the team walks, at the
  price the button charges. A drop anywhere else, Escape, the mouse wheel or a lost pointer cancels. The camera never
  moves during a drag.
- **Sound.** The Classic career's sound engine and menu, in the map career's header: cues for hiring and walking a
  team, opening and closing an office, a campaign, a scout, a raise, going public, a poach, a bid and its answer, a
  refused order, the year's close and the ending. A rival's move is heard only if the strip tells it, and a walk
  only if it began and ended in view. The cue picks are first guesses kept in one table (`mapSound.ts`) to be
  auditioned in the audio lab; nobody has heard them yet. A muted game asks for no sound.
- **Rival motion.** A rival's team glides between two tiles the player can see (about a third of a second inside the
  strip's window), and an office opened or a campaign pulses its city. A walk with an unseen end grows or shrinks in
  place. Skip, reduced motion, a resume and a new map show the final scene at once. Walks between two seen tiles are
  rare (about 3 in 160 seed-years), so most rival moves show as a van appearing or leaving.

Not built: the optional postprocessing outline. The map is instanced meshes, so an outline pass cannot single out one
van or city, it would render the scene about three times a frame (the draw-call check would stop meaning anything) and
the selection ring already outlines the ground.

The one review of this work (four readers; two independent checkers for each serious finding) found no Critical
defect. Four findings were graded Important by their readers and Minor by both checkers; three small defects were fixed
(a touch screen is no longer told to drag; a motion that fails mid-frame ends as the scene stands; two stale comments).
Left, named: run 11's sound part never sees a rival's cue or a year's cue and its dialog-gate checks could not fail for
that gate; `--parts` with a misspelt name runs nothing and still reports passed; the ending's sting replays once on the
first close of a reloaded last report; the header's title is cut to 140 px at 1024 px; How to play does not mention
hovering, the path, dragging or sound, and four older help tests pin that the help never says "sound" (changing it means
changing them).

## Tuning log

One number is tuned so far (below). `MAP_CAREER_DESIGN` is the starting values; the simulator lists any number that
moves from it.

### Where the starting numbers stood

This is `npm run sim:map`: 1,000 careers from seed 1, on the starting numbers, at the end of Phase 1, with rivals
that do not yet expand.

```
Targets
  FAIL  No CPU type wins more than 40.0%                     highest: Incumbent 42.9% (1990 company 31.4%)
  FAIL  Baseline bot wins 15.0% to 35.0%                     35.1%
  FAIL  Baseline bot's career ends early in 10.0% to 30.0%   39.5%
  FAIL  Baseline bot goes public in 40.0% to 80.0%           36.9%
  PASS  The leader of 2010 wins in less than 60.0%           35.1%
  Never-expands pilot: not measured until Phase 2

The map
  Needed the fairness fallback                       53.6%
  Median spread of the map kept                      0.105
  Median users nobody served, per career        57,903,281
  Median private hires, per career                      78
```

The same two blocks from the run on the shipped numbers (`homes.tries` at 400), 1,000 careers from seed 1:

```
Targets
  FAIL  No CPU type wins more than 40.0%                     highest: Incumbent 46.2% (1990 company 34.0%)
  PASS  Baseline bot wins 15.0% to 35.0%                     33.2%
  FAIL  Baseline bot's career ends early in 10.0% to 30.0%   40.8%
  FAIL  Baseline bot goes public in 40.0% to 80.0%           37.8%
  PASS  The leader of 2010 wins in less than 60.0%           36.4%
  Never-expands pilot: not measured until Phase 2

The map
  Needed the fairness fallback                        1.1%
  Median spread of the map kept                      0.073
  Median users nobody served, per career        57,561,413
  Median private hires, per career                      77
```

After the owner's decisions of 1 Dec 2026: the bot keeps three at work (ruling 22), a rival's expand score counts the
users in the market (ruling 15), a finance hub lifts a valuation from the year after it opens (ruling 3), and a poach
rolls by the seed, the year and the company (ruling 21). The same 1,000 careers from seed 1 on the shipped numbers. The
bot's median team is 3, 9, 34, 123, 150 and 150 at the six checkpoint years, against 3 at all six before, and every
bot still in the game has a branch from 2000 on. Its career ends early in 56.7% of careers, against 40.8%, in a median
year of 1995, when no bot in the game yet has a branch; it wins 38.2%. The Blitzscaler and the Bootstrapper
still have no branch at any checkpoint year (finding 2).

```
Targets
  PASS  No CPU type wins more than 40.0%                     highest: Incumbent 34.4% (1990 company 18.2%)
  FAIL  Baseline bot wins 15.0% to 35.0%                     38.2%
  FAIL  Baseline bot's career ends early in 10.0% to 30.0%   56.7%
  PASS  Baseline bot goes public in 40.0% to 80.0%           43.7%
  PASS  The leader of 2010 wins in less than 60.0%           40.2%
  Never-expands pilot: not measured until Phase 2

The map
  Needed the fairness fallback                        1.1%
  Median spread of the map kept                      0.073
  Median users nobody served, per career        55,247,962
  Median private hires, per career                      94
```

### What reading of C4 the map career is tuned on

### Numbers changed

| Number | Start | Now | Why |
|---|---|---|---|
| `map.homes.tries` | 50 | 400 | On 50 tries, 53.6% of maps found no spread within 0.10 and kept the fairest, and the worst kept spread was 0.304. At 400 only 1.1% fall back and the worst is 0.141, for about 6 ms a map on average (28 ms at worst). The bar `homes.maxSpread` stays 0.10. |

What the number of tries bought, measured with `drawMap` over seeds 1 to 1,000. One draw costs 0.070 ms.

| `map.homes.tries` | maps that fall back | worst kept spread | 90th percentile | average draws a map |
|---|---|---|---|---|
| 50 | 53.6% | 0.304 | 0.176 | 37.5 |
| 100 | 28.1% | 0.232 | 0.134 | 57.7 |
| 150 | 15.3% | 0.206 | 0.111 | 68.1 |
| 200 | 8.4% | 0.159 | 0.099 | 73.8 |
| 250 | 5.1% | 0.150 | 0.098 | 77.1 |
| 300 | 2.9% | 0.145 | 0.097 | 79.1 |
| 400 | 1.1% | 0.141 | 0.096 | 80.9 |

### Provisional numbers with dev teams in play (5 Dec 2026)

Nine more numbers of `MAP_CAREER.map` are tuned, provisionally. They are the set the tuning scout carried forward
from its round 6 (71 trials, each 250 or 1,000 careers with `pilots=0`, all but two from seed 1), adopted on 5 Dec 2026
so that the owner can play a game a startup can survive, before the full tuning is made. The full tuning may move any
of them, and it fills the three sections below. `MAP_DESIGN` keeps the starting values. Before dev teams and before any
tuning, the stand-in player (the baseline bot in the player's seat) won 2% of careers and its career ended early in 88%
(100 careers; the scout's 1,000 careers from seed 1 read 3.5% and 83.5%).

| Number | Start | Now | Why |
|---|---|---|---|
| `map.market.newUsersScale` | 1 | 2.75 | A company reaches only part of the map's market, so at the career's size a startup does not live through its first years. A larger market trades early ends for listings, about one for one: 2.6 read 33.3% and 75.5%, and 3 read listings over 80%. |
| `map.offices.openSalaryYears` | 1 | 3 | At a year's salary a startup opened branches faster than it hired and ended with every person staffing a branch and nobody at work. At three it hires first: the stand-in's median team in 2010 went from 6 people to 50. |
| `map.campaign.salaryYears` | 0.5 | 2 | At half a year's salary every rival campaigned in every city every year. At two a company campaigns where it pays and keeps its orders for branches; the stand-in's wins and the 2010 leader's came down 2 to 3 points with no more careers ended. |
| `map.units.devTeam.upkeepSalaryYears` | 1 | 0.25 | At a whole salary a first team turned a young company's small profit into a loss, and three Blitzscalers in ten were out by 1995. At a quarter the four companies are the most even of any trial, and the Blitzscaler grows (82 people in 2038, where it stayed at 4). |
| `map.cpu.personalities.incumbent.maxBranches` | 13 | 5 | With no cap the Incumbent won 70% of careers and more. It holds five branches at most, two of them from the start. |
| `map.cpu.personalities.incumbent.expandWeight` | 1 | 0.5 | It asks twice as much of a city before it opens there, so it reaches its fifth branch about 2010 and not in the first years. |
| `map.cpu.personalities.bootstrapper.maxBranches` | 3 | 13 | At three branches the Bootstrapper won 2% of careers. It has no cap of its own now, as the other two styles. |
| `map.cpu.personalities.bootstrapper.expandWeight` | 0.6 | 0.3 | It grows its team first and spreads late, and overtakes an Incumbent that has stopped: the leader of 2010 won in 57.2% of careers where it won in 65.5%. |
| `map.baseline.teamRunway` | 1.5 | 3 | The stand-in player hires a dev team only with three years of runway left, as it does for a branch. At a year and a half it hired in 1990 and was rescued in 1992 in four careers of ten. |

The readings, on 1,000 careers from seed 1 with dev teams on and `pilots=0`. They are the scout's trial 64, and the
same run made again on the numbers as adopted (`npm run sim:map -- games=1000 seed=1 pilots=0`) gave the same report
line for line, with the dev teams' block the scout's simulator did not print yet: the stand-in's median is one team as
1995 closes (96% of those in the game hold a team) and two from 2000 on.

```
Targets
  PASS  No CPU type wins more than 40.0%                     highest: Bootstrapper 32.2% (1990 company 30.6%)
  PASS  Baseline bot wins 15.0% to 35.0%                     26.6%
  FAIL  Baseline bot's career ends early in 10.0% to 30.0%   30.5%
  PASS  Baseline bot goes public in 40.0% to 80.0%           77.9%
  PASS  The leader of 2010 wins in less than 60.0%           50.9%
  Never-expands pilot: not measured in this run
```

What is still open:

- **Early ends read 30.5% where the band ends at 30%.** One target of the five fails, by half a point. The scout puts
  the market's size that would pass both it and the listings between about 2.78 and 2.88 on seed 1, with a point of
  room at most on each side.
- **Only seed 1 has been run on 1,000 careers and made again here.** The scout also ran these nine numbers once on
  1,000 careers from seed 100001, in a seventh round that was stopped before it was written up (its trial 66, not made
  again here): Bootstrapper 31.8%, the stand-in wins 31.4%, ends early 27.9%, goes public 81.4%, the leader of 2010
  wins 48.3%. On that batch the early ends pass and the listings fail, by 1.4 points, where seed 1 has it the other
  way round. The three other seed batches are not run.
- **The runs with the pilots and the five batches are not made:** the sixth target, the loophole table and the 5,000
  careers are not measured on these numbers.
- **The seventh target reads about 1.0 where the band asks 0.4 to 0.8.** A player who never hires a dev team wins about
  as often as one who does (1.01 to 1.38 times its share in the scout's seven pairs of 250 careers). No number of the
  teams moved it; it is a question the owner has been asked.

Two tests follow the numbers. `src/map/config.units.test.ts` lists the upkeep among the `units` numbers that differ
from the design's. `src/state/mapStore.fullCareer.test.ts` pins two careers by seed, and both seeds moved: seed 1 now
lasts to 2038 and seed 5 has the player fired in 2007 (seeds 12 and 1 before).

The check "the map with teams off" of the units' build plan now needs each of the eight numbers outside `map.units`
set back to its start:

```
set=map.units.cap.max=0 set=map.market.newUsersScale=1 set=map.offices.openSalaryYears=1 set=map.campaign.salaryYears=0.5 set=map.cpu.personalities.incumbent.maxBranches=13 set=map.cpu.personalities.incumbent.expandWeight=1 set=map.cpu.personalities.bootstrapper.maxBranches=3 set=map.cpu.personalities.bootstrapper.expandWeight=0.6 set=map.baseline.teamRunway=1.5
```

### Where the build stopped (5 Dec 2026)

The owner stopped the build after Part B (buyouts) and Task 15 of Part C (the deferred defects). Built, joined and
checked: teams take ground, buyouts and their screens, browser runs 1 to 10, and Task 15's eleven fixes and pins. Not
done: the rest of Task 16's readings and its profile of the simulator, Task 17's one whole-branch review, Task 18's
tuning and Task 19's final batches. So the numbers in `MAP_CAREER.map` are still the provisional ones, "The five
batches" and "What the balance rests on" below stay empty, and nothing in this build has had a second reader.

Two readings were finished before the stop: seed 1, 1,000 careers, the baseline bot's batch (`pilots=0`), with the
shipped numbers and with Part A switched off (`set=map.reach.teamPresence=0 set=map.cpu.teamGround=0`).

| Reading | Shipped | Part A off |
|---|---|---|
| Baseline bot wins (band 15 to 35%) | 32.3% | 26.4% |
| Its career ends early (band 10 to 30%) | 26.7% | 30.3% (fails) |
| It goes public (band 40 to 80%) | 81.8% (fails) | 77.9% |
| The leader of 2010 wins (under 60%) | 52.9% | 51.1% |
| Highest style's wins (under 40%) | 31.0% (Bootstrapper) | 31.7% (Bootstrapper) |
| Buyout bids per career | 0.09 | 0.12 |
| Buyouts closed per career | 0.06 | 0.08 |
| Careers with a buyout | 5.0% | 7.0% |
| Median year of a buyout; bought by the Incumbent | 2001; 100% | 2002; 100% |
| The batch took | 586 s | 527 s |

What the readings say. Ground for dev teams is worth about six points of wins to the baseline bot, takes about four
points off its early ends and puts about four on its listings, which is what pushes "goes public" over 80%. Buyouts
are rare and are the Incumbent's alone: a bid is about one career in eleven. On 100 careers the buy-out pilot won as
often as the baseline bot (31.0% to 31.0%) and was not flagged, and the never-hires pilot read about 0.9 of the bot
(band 0.4 to 0.8). The speed margin is thin: the baseline bot's 1,000 careers took 586 s (limit 600 s), and 637 s in
another hour; an A/B of the buyout work against the commit before it showed about +1%, so the drift came with Part A
and the machine, not with buyouts.

What comes next, in the plan's order (`docs/superpowers/plans/2026-12-05-map-career-ground-and-buyouts.md`, Tasks
16 to 19): profile the simulator and recover the seconds; the one review and its fix wave; then tune, starting with
`map.reach.teamPresence` (shipped 0.5) against the seventh target and `map.market.newUsersScale` against the
listings band; then the five strict batches and the 5,000 careers.

### The five batches

### What the balance rests on

### What was tried and did not work
