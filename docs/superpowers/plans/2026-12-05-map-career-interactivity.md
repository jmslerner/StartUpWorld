# Map career interactivity: hover cards, a path preview, sound, animated rival moves, drag to walk

> **For agentic workers:** Execute task by task. Checks only per task (owner decision 13); one review of the whole
> interactivity diff at the end. Steps use checkbox syntax.

**Goal:** Make the map career feel alive on a desktop browser. The owner asked (5 Dec 2026) whether the game's
libraries could make it more interactive and then said "at least one, build the interactivity items". Five items were
proposed: animate rivals' moves, a path preview and drag-to-walk for a dev team, sound in the map career, hover cards,
and an optional postprocessing outline.

**Architecture:** Every item is rendering or sound over the rules' state and never writes it. Each has a pure module
that answers "what" (tested in node) and a thin layer that draws or plays it. The world gets only optional, additive
calls (`setPath`, a motion change, `tileAt`), so the office world, the lab page, the tests and a first map work as
before. Nothing new loads in the Quick race or the Classic career: all of it lives in the map career's chunk.

**Tech Stack:** The repo's own: React 19, three 0.187 used directly, zustand, Vitest 4 (node), Vite 7, Playwright's
Chromium for the browser checks. **No new dependency.**

**Scout reports** (read the one for your task; they hold line-numbered hook points and risks, and are written for
this plan): `.superpowers/sdd/2026-12-05-map-career-interactivity/scout-{world,ui,audio,rivals,checks}.md`.

## Decisions (the controller's calls, owner can veto)

1. **Built:** hover cards (with a card on a team's chip), a path preview with its cost for a selected dev team, sound
   in the map career, animated rival moves, and drag-to-walk from the team's chip.
2. **Skipped: the postprocessing outline.** The scene is all instanced meshes, so an outline pass cannot pick out
   one van or city; it would render the scene about three times a frame (the draw-call check would no longer mean
   anything) and the selection ring already outlines the ground. If an outline of a hovered city is wanted later, the
   scout's inverted-hull idea (one extra draw call while hovered) is the way.
3. **Drag-to-walk starts from the team's chip, not from the van on the canvas.** A press on the canvas pans the
   camera today, and the chip already sits under the van. The `Interaction` layer, which the office world shares, is
   not touched. A drop on a tile the preview shows as reachable sends the same `moveUnit` order the button sends;
   anywhere else, or Escape, cancels. The button stays: it is the keyboard's and touch's way.
4. **Hover only with a fine pointer, and only while the player is planning or choosing a home** (not during the
   rivals' strip, a dialog, the tour or the report; the choosing phase was added by Task 1's ruling, since the map is
   how a home is chosen). Cards are hidden from assistive technology like the city labels: the City tab and
   the Orders panel hold the same facts.
5. **Nothing may reveal what the fog hides:** a card, a path, a cue or a glide is built from what the player's own
   view shows, by the same rule the rivals' strip uses.
6. **Sound reuses the Classic career's audio** (`src/audio`, the recipes in `sounds.ts`, its mute and volume), adds no
   file and no dependency, and puts the existing sound menu in the map career's header.
7. **Motion is opt-in and ends by itself:** a rival's van glides about a third of a second inside the strip's
   per-rival window; Skip, reduced motion, a resume and a new map snap to the final scene exactly; the frame loop
   rests again afterwards (no frames in a quiet second).

## Global Constraints

- Desktop only. Hover and drag need a fine pointer; touch keeps the Orders buttons.
- Nothing a player reads says "turn" or "quarter" (years and moves instead); no real company, product or person
  names; no model identifier anywhere in code, comments, docs or commit text.
- `src/map`, `src/ai`, `src/sim`, `src/engine`, `src/state` (but a new test file) and the configs do not change. The
  save does not change. With a state-equality test per item: playing a year with the item on and off gives equal
  states and logs.
- The map's draw calls at rest stay 19 (`scripts/map-check.mjs`, asserted); with a van and a selection 21
  (`map-career-check`); a path, a hover and a glide add no draw call at rest. A rival's move stays under 200 ms in the
  browser (run 2).
- No existing test file is edited. The guard `git diff --stat --diff-filter=a 033427d -- ':(glob)src/**/*.test.ts'`
  must keep printing exactly: `src/ai/map/takeTurn.units.test.ts`, `src/state/mapSave.units.test.ts`,
  `src/ui/map/mapHelp.test.ts`, `src/ui/map/mapOrders.units.test.ts`, `src/ui/map/mapTour.units.test.ts`.
  `HexMapSystem.test.ts` pins `busy()` false for plain scenes: motion must be strictly opt-in.
- Rendering and sound never wait the rules, never throw into the store (a throwing listener crashes the game: every
  subscriber catches), and never run on a render that did not change what they show (a pointer move never re-renders
  the whole screen: refs, a tiny store and one animation frame, not React state).
- Three builders edit `src/ui/map/MapCareerScreen.tsx`, `src/ui/map/mapProbe.ts`, `src/world/types/map.ts`,
  `src/world/map/MapWorld.ts` and `src/world/map/HexMapSystem.ts` at once, in different checkouts, and the controller
  joins them: keep your edits in those files to a few lines each (an import, one hook call, one prop, one method),
  put the logic in your own new files, and say in your report which lines you touched.
- The checks of every task: `npx tsc -b && npx eslint . --max-warnings=0 && npm test`, the guard, and, for a task
  that changes how anything draws, `npx vite build` then `scripts/map-check.mjs` (browser lock). The race, the career
  and the map simulators are not asked: no rule changes.

## Review Focus

1. **The fog.** A card, a path, a cue and a glide never show a rival's cash, its out-of-view moves, an unseen city or a
   walk's hidden end. A walk that starts or ends out of view grows or shrinks in place and plays no footsteps.
2. **Rest.** After any of these the frame loop rests (no frames in the quiet second); a tween that cannot end, or a
   Skip that does not snap it, is a finding.
3. **State.** The rules' state and the save are equal with each item on and off.
4. **A throwing audio or card listener** never crashes a game; a muted game makes no sound; reload with the report
   open never replays a year's cue.
5. **No fine pointer, reduced motion, a resume, the tour, a dialog:** nothing breaks and nothing shows over a dialog.

## Tasks, and who builds what

| # | Task | Checkout | Waits for |
|---|---|---|---|
| 1 | Hover store and cards | main | |
| 2 | Path preview | main | 1 |
| 3 | Sound in the map career | side (`units-side`) | |
| 4 | Rival motion | tune (`units-tune`) | |
| 5 | Drag from the team's chip | main | 2 |
| 6 | Browser run 11, README, screenshots | main | joins of 3 and 4 |
| 7 | One review of the interactivity diff, its fix wave, the push | main | 6 |

### Task 1: Hover store and cards

**Read:** `scout-ui.md` (item 4), `scout-world.md` (hover and picking).

**Files:** Create `src/ui/map/hoverStore.ts`, `hoverCard.ts`, `cardPlace.ts`, `MapHoverCard.tsx` with
`hoverStore.test.ts`, `hoverCard.test.ts`, `hoverCard.words.test.ts`, `cardPlace.test.ts`. Modify
`src/ui/map/MapCareerScreen.tsx` (keep the hover hit, not only its label; mount the card), `MapTeamMarks.tsx` (a
chip's enter and leave), `mapProbe.ts` (read-only `hoverCard()` for the browser check).

**Behaviour:**
- `tileCard(state, view, tile, config) -> {title, lines[]}` (at most four short lines) built from the tile view only,
  so the fog rule is inherited: unexplored ground says only "Not explored yet"; open ground and hills say the ground,
  the work rate a team would have there, the player's own teams on it, a rival's team only where it is in view and
  "Your dev team gives you presence here" only when it does; a seen city says its name, its kind, whose offices are
  there that the player may know, and what a branch there costs a year. `teamCard` for the player's chip: its name,
  where it works and at what rate, its moves left, the crowding line; a rival's chip: "<Rival>'s dev team" and no more.
- The card follows the pointer through one passive `pointermove` listener on the canvas box, coalesced into one
  animation frame, writing only a transform; the card's size and the box's rect are cached (ResizeObserver).
  `placeCard` is pure and keeps the card inside the box, flipping at the right and bottom edges.
- It replaces the small hover chip at the bottom left (the label stays in the probe). It sits under the rivals' strip,
  an order's question and every dialog, and is `aria-hidden`.
- A tiny `createHoverStore` (get, set, subscribe) holds `{tile, label, chip}`; the screen stops putting hover in React
  state, so a hover no longer re-renders the whole column.
- [ ] Tests first (red), then the code. Named tests: unexplored ground says only that; a city card never names a
  rival office the fog hides; a card has at most four lines; "turn" and "quarter" appear in no card (words test over a
  sweep of states); `placeCard` keeps the card inside the box at all four corners; the store notifies once per
  change; a throwing subscriber does not stop the others.

### Task 2: Path preview

**Read:** `scout-world.md` (item 2A), `scout-ui.md` (item 2).

**Files:** Create `src/ui/map/walkPath.ts` + `walkPath.test.ts`. Modify `src/ui/map/teamFocus.ts` (the walk's `prev`
beside `reach`; its test file is new: `teamFocus.path.test.ts`), `src/world/types/map.ts`, `src/world/map/MapWorld.ts`,
`src/world/map/HexMapSystem.ts` (+ `HexMapSystem.path.test.ts`), `MapCareerScreen.tsx`, `mapProbe.ts`.

**Behaviour:** With a dev team focused (its own tile selected) and a fine pointer over a tile, the tiles of the
cheapest walk to it are drawn in a path colour (a hue apart from the reach's lightening), and the card (Task 1) says
"Dev team 2: 3 of 5 moves" or "Too far: 7 moves, 5 left" or, on water and unexplored ground, nothing about a walk.
The path is an imperative `handle.setPath(tiles | null)` that recolours instances through the same colour function the
reach uses, restores the previous path's tiles, and is re-applied after every `show()` (a scene change rewrites every
colour). It is never part of `MapScene`, so a hover does not rebuild the scene. Zero draw calls.
- [ ] Tests first. Named tests: the path follows `walkCosts`' links from the hovered tile back to the team and its
  length is the walk's cost; the cost equals the one the Orders button prints; a tile outside the reach has no path;
  `setPath` colours exactly the path's instances and `setPath(null)` restores them byte for byte; a `show()` after
  `setPath` keeps the path; draw calls and `busy()` are unchanged.

### Task 3: Sound in the map career

**Read:** `scout-audio.md` whole.

**Files:** Create `src/ui/map/mapSound.ts` + tests (a fake audio harness; the cue tables for the player's own orders,
the year's close and the rivals' told moves; the through-the-store test), edit `rivalBeats.ts` only to share its
visibility filter (the existing rival-beat tests stay unedited and green), `MapCareerScreen.tsx` (install the watcher,
the sound menu in the header), `mapProbe.ts` (read-only `sounds()`).

**Behaviour:** As the scout's proposal: cues for a hire, a walk (footsteps by moves, panned by screen position), a
disband, an office opened or closed, a campaign, a scout, a raise, going public, a poach, a bid answered, the year's
close and the milestones; rival cues follow the strip's beats (not the store's), quieter, and only for what is told;
a refusal; muted means silent; a resume or reload with the report open plays nothing. Every subscriber catches.
- [ ] Tests first. Named tests: a refused order plays the refusal; a rival's move out of view plays nothing; a muted
  game asks for nothing; a throwing player does not propagate; a year's cue is played once.

### Task 4: Rival motion

**Read:** `scout-rivals.md` whole, `scout-world.md` (frame loop, vans).

**Files:** Create `src/scene/mapChange.ts` + test, `src/ui/map/beatChange.ts` + test, `HexMapSystem.motion.test.ts`.
Modify `src/world/types/map.ts`, `HexMapSystem.ts`, `MapWorld.ts`, `mountMapWorld.ts`, `MapCareerScreen.tsx`,
`MapTeamMarks.tsx` (follow or hide a gliding van's chip), `mapProbe.ts` (read-only `animating()`).

**Behaviour:** As the scout's proposal. `mapChangeBetween(before, after, beat)` is pure and fog-safe; `setMap(scene,
change?)` is optional; the world writes the final scene in full and then tweens only the few instances that moved
(van glide about 360 ms, a pulse on an office opened or a campaign in view); `busy()` is true only while it runs;
Skip, reduced motion, a resume and a new map pass no change. No tint tail in this task.
- [ ] Tests first. Named tests: a walk with both ends in view gives one glide; a walk out of view gives none; a walk
  into view starts at the destination; the last frame's matrices equal a fresh `show()` of the final scene, byte for
  byte; `snap()` ends it at once; plain scenes keep `busy()` false; the change is a function of the two scenes and the
  beat only (frozen inputs are not mutated).

### Task 5: Drag from the team's chip

**Read:** `scout-world.md` (item 2B, the chip fallback), `scout-ui.md`.

**Files:** Create `src/ui/map/walkDrag.ts` + test. Modify `MapTeamMarks.tsx`, `MapCareerScreen.tsx`, the world's handle
(`tileAt(screen)`), `mapProbe.ts`.

**Behaviour:** Pointer down on the focused player's team chip starts a drag (pointer capture on the chip, so the
camera never pans); while it lasts the pointer's tile gets the path preview and the chip follows the pointer; a drop
on a tile inside the reach sends `{kind: "moveUnit", unit, tile}` through the same action the button uses; a drop
elsewhere, Escape, a lost capture or a cancelled pointer does nothing and the chip returns. A press that does not
move 6 px stays a click on the chip.
- [ ] Tests first. Named tests: a drop on a reachable tile sends exactly the button's order; a drop out of reach, on
  the team's own tile, Escape, cancel and a lost capture send nothing; a drag never changes the camera.

### Task 6: Browser run 11

**Read:** `scout-checks.md`.

**Files:** Modify `scripts/map-career-check.mjs` (run 11 "Hover, path, sound, motion and drag"; header; the RUNS row),
`scripts/map-check.mjs` only if the scout's world checks need it, `README.md` (the checks table row).

**Asserts:** hovering a city shows its card with its name; hovering a reachable tile with a team focused draws the
path and the card tells its cost; a tile out of reach says so; the card never covers the rivals' strip; sound on
asks for cues and sound off asks for none (the probe records the asks); a year's close animates a rival's van between
two samples and then `animating()` is false and no frames are drawn in the quiet second; Skip ends it; a drag from the
chip to a reachable tile moves the team and Escape cancels; draw calls at rest stay 19 and 21 with a van and a
selection; the console is clean; screenshots at 1280 × 800 are read.

### Task 7: The review of the interactivity diff, and the push

One review of `git diff d013167..HEAD` by three lenses (world and motion; screen, card, path and drag; sound and
probes) with two independent checkers per Critical or Important finding, then one fix wave, then the whole browser
run and the push. A fix that would change a decision above stops and goes to the owner.
