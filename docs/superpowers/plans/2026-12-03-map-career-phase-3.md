# Map Career Phase 3 Implementation Plan: the 3D map

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or
> superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** The map career's hex map drawn in 3D with the career's own three.js parts, readable at a glance and under 100
draw calls at 36 × 25 and at 128 × 80, shadows included: terrain, cities by type, fog, each company's tiles tinted,
office banners in company colours, a hover ring and city labels, on a lab page, proven by a browser check. No game
screen yet (Phase 4).

**Architecture:** `src/scene/mapScene.ts` turns a map career's state into a `MapScene` of plain data through the
player's fog (`mapViewFor`), as `marketScene.ts` does for the market. Under `src/world/map/`, pure modules lay the hexes
out and find the tile under a pixel by following the camera's ray down past what stands on the map (a city's piece, a
banner's flag) to the ground (`mapLayout.ts`, `hexPicking.ts`); `HexMapSystem.ts` draws a map of any size in ten
instanced meshes; `MapWorld.ts` is a second, smaller world built from the career's own `GpuLifetime`, `CameraRig`,
`Lighting`, `Interaction` and `RenderLoop`, so `World.ts`, `WorldViews.ts` and `WorldHandle` stay as they are (a
departure from the build plan, put to the owner below). `Interaction` gains one optional seam: a ground picker it asks
wherever no registered object is under the pointer; its own rings then mark the tile. `map-lab.html` mounts the map
world, and `scripts/map-check.mjs` drives it in headless Chromium.

**Tech Stack:** TypeScript 5.9 (strict), React 19, three 0.187.0 (`WebGLRenderer`, `InstancedMesh`), zustand's vanilla
store, Vitest 4 in node, Vite 7, Playwright's pre-installed Chromium. No new dependency.

**Spec:** `docs/superpowers/plans/2026-11-30-map-career.md`: B3 to B6 and B17, C1 and C2, and Phase 3 in C3, with the
owner's decisions of 3 Dec 2026 (A1, 5 to 9). `docs/map-career-rules.md` records how Phases 1 and 2 settled the rules
the map draws.

## Global Constraints

- **Branch `map-career`.** One commit per task, message `area: sentence` as in `git log`, ending with the attribution
  lines your session's instructions give. Never merge into `main`, never deploy; pushing the branch is for the session
  that runs this plan (A1, decision 9).
- **Stage files by path:** never `git add -A` or `git add .`.
- **Never read `src/engine/resolveTurn.ts` whole** (the repo's `CLAUDE.md`). This phase has no reason to open it.
- **The Quick race and today's career do not change.** `src/sim/raceGolden.test.ts`, `src/sim/careerGolden.test.ts` and
  the career's black-box tests pass after every task, unedited. No existing test file is edited: new behaviour gets new
  test files, so `git diff --stat --diff-filter=a b0d38b0 -- ':(glob)src/**/*.test.ts'` prints nothing.
- **Six files the career's 3D views use are touched, each so that it does exactly what it did when the new part is
  not used:** `src/world/types/interaction.ts` (a target kind and two types), `src/world/targets.ts` (one case),
  `src/world/interaction/Interaction.ts` (`setGroundPicker`), `src/world/core/RenderLoop.ts` (a wider type),
  `src/world/market/MarketSystem.ts` (a wider parameter type) and `src/world/types.ts` (one re-export). `World.ts`,
  `WorldViews.ts`, `mountWorld.ts`, `ui/stage.ts`, `Lighting.ts` and `WorldHandle` are not touched. Because Tasks 3 and
  4 touch what today's career draws with, or how the app is built, the career's own browser check of its 3D office and
  market (`scripts/office-check.mjs`) runs after each of them (The checks, below).
- **`src/map/` and `src/ai/map/` are not touched;** they stay pure (`src/map/boundary.test.ts`).
- **The world's fence** (`src/world/boundary.test.ts`): `three` is imported only under `src/world`; nothing under
  `src/world`, tests included, imports from `src/engine`, `src/ai`, `src/sim`, `src/state`, `src/scene`, `src/ui`,
  `src/lab`, `src/config.*`, `src/App.*` or `src/main.*`, by any chain, type imports counted; `src/scene` takes only
  types from `src/world/types`, and its tests may load nothing that loads three; nothing from `src/main.tsx` reaches the
  world. The world keeps its own copy of the hex maths; only tests read `src/map/hex.ts` (it imports nothing).
- **Numbers.** `MAP_CAREER` gains no number: this phase draws and decides nothing. Drawing constants (sizes, heights,
  colours) live in `src/world/map/`, as every world system keeps its own. The lab's two map sizes and its 48-city bag
  live in `src/lab/map/`.
- **Desktop browsers only:** the lab and the check run at 1280 × 800; no phone layout work (A1, decision 8).
- **Original look, names and words:** nothing from Civilization or any other game. Plain language in anything a player
  reads. No AI model names in code, comments or docs.
- **three 0.187.0 with `WebGLRenderer`,** no react-three-fiber. `GpuLifetime.disposeTree` does not free an
  `InstancedMesh`'s instance buffers: call `mesh.dispose()` on every one you take down. `mat()` and `vertexMat()` return
  shared cached materials: never change one. A geometry baked with a key (`bakeModel("map:…", …)`) is cached: never
  dispose it. Set instance colours before an instanced mesh is first drawn, and give every map mesh
  `frustumCulled = false`.
- **Module scope does no work** (node tests import modules that use three). `react-refresh/only-export-components`:
  components and helpers in separate files. Tests run in node on `src/**/*.test.ts` only, so logic goes in `.ts` files.
- TypeScript: `erasableSyntaxOnly` (no enums, no parameter properties), `verbatimModuleSyntax` (`import type`),
  `noUnusedLocals`, `noUnusedParameters`. ESLint runs with `--max-warnings=0`.
- **Browsers:** Playwright's Chromium is installed: `createRequire(import.meta.url)("playwright")`, then
  `chromium.launch()`. Never install browsers. Kill every server you start.

### The checks

Run after every task, before its commit:

```bash
npx tsc -b && npx eslint . --max-warnings=0 && npm test
```

Expected: no type errors, no lint output, every test passes (3,453 tests in 164 files at d18164c, about 95 s on this
machine; this phase adds about a hundred). Two slow tests can time out under heavy load only: run them again alone
before suspecting the change.

**Today's career in the browser.** `scripts/office-check.mjs` drives the career's 3D office and market in headless
Chromium: a person moved by pointing, a company's card opened by clicking its building, the world taken down on every
way out, the race never loading the office. It is the only check that drives the paths Task 3 changes in
`Interaction`, `RenderLoop` and `MarketSystem` (`world-check.mjs` opens lab offices with no pointer and no market;
`career-check.mjs` runs without WebGL). It passed at d18164c when this plan was written (`node
scripts/office-check.mjs`, building first: exit 0, every assertion passed, about 9 minutes). Run it after Task 3 and
after Task 4, each time after `npx vite build`, as `node scripts/office-check.mjs --no-build`, expecting exit 0; and
once more for Done when.

## Review Focus

1. **Fog leaks into the picture.** What the player has not seen must not show by colour, height, shape, label or
   picking: an unexplored tile's ground, a city on it, a rival's users off view, a rival's office in an unseen city.
   Expect every unexplored tile drawn as the same land prism in the same steel colour, picked at the same height and
   labelled "Not explored yet". Pinned in Task 1 (`"an unexplored tile carries no ground"`, `"fogged tiles carry no
   owner tint"`, `"a rival's office shows only in a seen city"`), Task 2 (`"unexplored tiles stand at one height"`)
   and Task 3 (`"an unexplored tile is land in the fog's colour, labelled as unexplored"`).
2. **The pointer on a tall city, beside one, near an edge, or off the map.** A city's piece or a banner's flag picks
   the city, not the tile behind it; the ground behind a city, where nothing of the city stands in front of it, picks
   its own tile; a point near a shared edge picks the nearer tile; a point beyond the rim, the shifted end of an odd
   row included, picks nothing, never a tile of the row before or after. What stands up is picked as an upright
   column round it (a city's piece within `CITY_RADIUS`, a flag within half its width), a close fit, not the drawn
   shape. Pinned in Task 2 and in Task 5's run 2 (the middle of every city piece on the canvas picks its city).
3. **Four companies in one city.** Hand-made boards and late years put up to four offices in one city. Expect four
   banners, one slot each by seat, apart from each other and from the city piece. Pinned in Task 1 (`"offices take
   slots 0 to 3 in their city, by seat"`) and Task 3 (`"four offices in one city stand apart"`).
4. **Ties and leftovers in the owner tint.** Two companies with equal users on a tile (the lower seat wins), a tile in
   view with no users (no tint), a company that went out (no tint, no banner), the player's own users left on a tile
   out of view after a branch closed (no tint). Pinned in Task 1, and the tint as drawn in Task 3 (`"a tile in view is
   drawn in its owner's tint, on land and on hills"`).
5. **A new map in a live view.** Another seed or size in the same page, or the view reloaded after a lost context: the
   map is framed whole at once, a selection on a tile the new map lacks drops without a throw, and no geometry or
   texture is left behind; the same scene object again changes nothing. Pinned in Task 3 (`"another size is laid out
   anew and frees the old meshes"`, `"a target the picker no longer knows hides the ring"`) and Task 5 (run 5: another
   map in a live page, its four corner tiles on the canvas and spread across it in the same call as the load; twenty
   mounts).

## A departure from the build plan, for the owner

The build plan's Architecture says "A new `HexMapSystem` draws the map in the existing three.js world", and B17 makes it
"a `WorldSystem` beside `MarketSystem` and `OfficeSystem`". This plan draws it in **a second, smaller world**
(`MapWorld.ts`), made from the same parts (`GpuLifetime`, `CameraRig`, `Lighting`, `Interaction`, `SystemRunner`,
`RenderLoop`) and carrying no office, people or market.

- **Why:** `World.ts`, `WorldViews.ts` and `WorldHandle`, which today's career draws with, stay untouched, so no change
  for the map can move the career's office or market. `HexMapSystem` is a plain `WorldSystem` either way: if the owner
  prefers one world, it can be registered in `World.ts` as a third view later without redrawing anything.
- **What it costs, in Phase 5:** B17's office screen ("Clicking one of your offices opens the career's 3D office")
  becomes a swap of worlds, not a view switch on one canvas. Each visit takes the map world down and builds an office
  world, and the way back builds the map world again: the renderer, the shaders and the instanced meshes are made anew
  each way, and the map's camera is back on the whole map unless the screen remembers where it was.
- **Only one world at a time:** the art kit's caches belong to the module, and a world that is disposed empties them
  under any other. `mountMapWorld.ts` keeps its own one-map-world guard, as `mountWorld.ts` keeps its own. No page of
  this phase holds both worlds (the map lab has only the map, the app only the office), so one guard shared by both
  mounts waits for Phase 4 Task 4 (routing), where the Classic career and the map career first share a page.

This goes to the owner with the phase's short plan, as the build plan asks, before Task 3 builds on it.

## Decisions the build plan leaves open

Each task below is written on them.

1. **A hex is 0.5 world units, centre to corner.** The 128 × 80 map is then about 72 units deep on screen, inside the
   camera's clip range (its near plane cuts ground about 84.5 units below the view's centre), so `CameraRig` is not
   changed.
2. **Zoom 1 is the whole map,** framed at once whenever another map is shown; the rig's own limits (0.6 to 2.6 times)
   apply. Measured with `CameraRig` on the lab's 1264 × 784 view: at 36 × 25 a hex is 20.5 px across its flats and
   23.7 px point to point at zoom 1, and 53 to 62 px at the closest; at 128 × 80, 6.2 and 7.2 px at zoom 1 and 16 to
   19 px at the closest. Enough for the check; not for playing on the large map (D1, question 4 leaves the size open).
3. **The map lies as the office does:** columns along world x, rows along world z, seen by the fixed camera as a
   diamond. No rotation, so the pan limit stays tight.
4. **Tiles are targets of a new kind,** `{ kind: "tile"; tile }`, found by arithmetic: `Interaction` asks a ground picker
   wherever no registered object is under the pointer, and draws its usual rings round the tile (a circle inside the
   hex). A city is its tile; its hover label is its name. Picking follows the ray down: each thing that stands up is
   an upright column round it (a city's piece within `CITY_RADIUS` of its centre, a banner's flag within half its
   width of the flag's middle), the column the ray meets highest wins, and else the flat ground (water lower). Hills
   are picked at the land's top: their mounds stand well inside the hex, so a column of the whole hex would take the
   ground behind them.
5. **The world keeps its own copy of the odd-r hex maths** (`mapLayout.ts`), as it keeps its own `Team`; a test holds it
   to `src/map/hex.ts` tile by tile.
6. **The look.** Pale land (`C.bone`) so the companies' tints read; sage hills (`0xbbc79c`) with low mounds; blue water
   (`C.water`), set lower; unexplored tiles in the app's steel (`STEEL`, `0x2e3742`); a thin line of the page between
   tiles; tiles only seen, dimmed; tiles in view mixed half-way to their owner's colour. **Each company keeps one
   colour for the whole career**, so a colour on the map always means the same company: the player the classic look's
   first accent (`PLAYER_COLOUR`, `C.red`), each rival the market's `colourOf` against it (blue, green, purple). The
   market's own colours follow the era: the player is teal in 1990 and red in 1995, takes blue in 2007 (seat 1's
   colour in every other era, while seat 1 turns coral) and green in 2022 (seat 2's since 1995). On a map, where
   colour alone says whose tile and whose banner it is, that would pass colours between companies. Every pair is told
   apart by a ΔE of at least 9 (measured while planning: 9.75 at worst, seen land against seen hills). Six original
   city pieces, tallest to lowest; flag banners round the city, an HQ's larger.
7. **"Show everything" lives only in the lab,** which sets the player's fog to all in view before it makes the scene.
   The game cannot reach it.
8. **Owner-tint ties go to the lower seat,** the engine's usual tie.
9. **Hover reaches the page only with a fine pointer,** as in the office.
10. **The browser check runs the world on "high" quality,** shadows on, as a desktop with more than four cores does:
    headless Chromium here reports four, which `detectQuality` takes for "low", where no shadow pass is drawn. Only
    its hover run stays on "low", for the reason Task 5 gives.
11. **Choosing the home city (A1, decision 7) is Phase 4's, Task 5b.** The map world draws whatever fog and cities the
    scene holds, and a city is already a target to hover and select, so the view before the first year (a few hexes in
    view round a random start, the cities there to choose from) needs nothing more from this phase than a page that
    can hear and set the selection. Final review, 3 Dec 2026: the view gave the page neither, so `MapWorldView` gained
    `onSelect(target, select)` (each change of the selection, with the stage's select, as the office's `onTap` hands
    it), built on `watchMapSelection` in `mountMapWorld.ts`.

## File structure

```text
src/world/types/map.ts            MapScene and its parts (Task 1); MapWorldHandle, MapWorldStats, MapScreenMarks (Task 3)
src/world/types.ts                + export * from "./types/map"                                            (Task 1)
src/scene/mapScene.ts             mapSceneFor, sameMapScene                                                (new, Task 1)
src/world/map/mapLayout.ts        sizes and heights; mapLayout, tileCentre, tileAtPoint, footingOf, mapFrame, cityMarks (new, Task 2)
src/world/map/hexPicking.ts       ISO_LEAN, PickColumn, pickColumns, pickTile                              (new, Task 2)
src/world/map/testKit.ts          handScene: a MapScene made by hand, for tests only                       (new, Task 2)
src/world/types/interaction.ts    + the "tile" target, GroundHit, GroundPicker                             (Task 3)
src/world/targets.ts              + case "tile"                                                            (Task 3)
src/world/interaction/Interaction.ts  + setGroundPicker; the ground in hover, tap, rings and project      (Task 3)
src/world/core/RenderLoop.ts      frames.layout typed `object`, nothing else                               (Task 3)
src/world/market/MarketSystem.ts  colourOf takes Pick<MarketCompany, "seat" | "state">, nothing else       (Task 3)
src/world/map/mapLook.ts          the colours: ground, fog, owner tint, the player's one colour            (new, Task 3)
src/world/map/mapPieces.ts        the baked pieces: three tiles, six cities, one banner                    (new, Task 3)
src/world/map/mapWords.ts         every word the map view shows                                            (new, Task 3)
src/world/map/HexMapSystem.ts     the WorldSystem                                                          (new, Task 3)
src/world/map/MapWorld.ts         createMapWorld; re-exports WorldUnsupportedError                         (new, Task 3)
src/world/map/mountMapWorld.ts    the map's stage, mountMapWorld (with its one-map-world guard), watchMapStage (new, Task 4)
src/world/map/MapWorldView.tsx    the view: canvas, lost card, "Reload 3D view"                            (new, Task 4)
src/ui/map/cityLabels.ts          placeCityLabels                                                          (new, Task 4)
src/lab/map/labMaps.ts            the lab's maps: options, configs, careers, scenes, hover tiles           (new, Task 4)
src/lab/map/mapLab.ts             createMapLab: the page's store and window.__mapLab                       (new, Task 4)
src/lab/map/mapLabWords.ts, MapLabPage.tsx, main.tsx, mapLab.css                                           (new, Task 4)
map-lab.html; vite.config.ts      the page, and its build input                                            (Task 4)
scripts/map-check.mjs             the browser check                                                        (new, Task 5)
README.md                         the map lab, the map in src/world, the check's row                       (Task 5)
```

Each new `.ts` module has a test file beside it (`<name>.test.ts`), except `testKit.ts`, `mapWords.ts` (words only;
`mountMapWorld.test.ts` reads the one shared with the office) and `MapWorld.ts` (it needs WebGL; Task 5 proves it).
`Interaction`'s seam is tested in a new file, `src/world/interaction/Interaction.ground.test.ts`.

## Shared contract

Names that cross tasks. Each task uses them exactly as written.

```ts
// ── src/world/types/map.ts ──────────────────────────────────────────────────────── Task 1
/** The six kinds of city, as the world draws them: the rules' CityType, word for word. */
export type MapCityType = "consumerMetro" | "techValley" | "financeHub" | "universityTown" | "powerTown" | "offshoreHub";
/** What the player knows of a tile's ground: 0 water, 1 land, 2 hills, 3 not explored yet (its ground withheld). */
export type MapGround = 0 | 1 | 2 | 3;
export interface MapCity { readonly id: number; readonly name: string; readonly type: MapCityType; readonly tile: number }
export interface MapOffice {
  readonly seat: number;          // 0 is the player
  readonly cityId: number;
  readonly tile: number;          // its city's tile
  readonly hq: boolean;
  readonly slot: number;          // 0 to 3: its rank by seat among the offices in its city
}
export interface MapCompany { readonly seat: number; readonly name: string; readonly state: MarketSeatState }
export interface MapScene {
  readonly runId: string;         // `${seed}:${width}x${height}`: another one is another map
  readonly width: number;
  readonly height: number;
  readonly ground: Uint8Array;    // per tile, row by row: a MapGround; 3 exactly where fog is 0
  readonly fog: Uint8Array;       // per tile: 0 unexplored, 1 seen, 2 in view
  readonly owner: Int8Array;      // per tile in view: the seat with the most users, the lower on a tie; else -1
  readonly cities: readonly MapCity[];        // the cities the player has seen and any it has an office in, by id
  readonly offices: readonly MapOffice[];     // the offices in those cities, by city id, then seat
  readonly companies: readonly MapCompany[];  // in seat order
}
// ── Task 3 adds ──
export interface MapScreenMarks { readonly cities: readonly { readonly id: number; readonly at: ScreenPoint }[] }
export interface MapWorldStats {
  readonly quality: QualityLevel; // what the world was made at
  readonly shadows: boolean;      // the sun casts: true on "high" until the quality governor sheds the shadows
  readonly drawCalls: number;     // of the last frame drawn, the shadow pass included while `shadows`
  readonly triangles: number;
  readonly geometries: number;
  readonly textures: number;
  readonly framesDrawn: number;
  readonly tiles: number;         // width × height of the map shown; 0 before one and once disposed
}
export interface MapWorldHandle {
  /** Draw this map. The same object again changes nothing; another run or size is framed whole, at once. */
  setMap(scene: MapScene): void;
  resize(width: number, height: number): void;
  setSelected(target: InteractableTarget | null): void;
  /** Where a target is drawn, in canvas CSS px (a tile: the centre of its footing); null when it is not on the map. */
  project(target: InteractableTarget): ScreenPoint | null;
  /** Where a world point is drawn, in canvas CSS px, with the camera as it stands; null once disposed. */
  projectPoint(point: Vec3Like): ScreenPoint | null;
  /** Where each city shown is drawn, those on the canvas only; null before a map. */
  mapMarks(): MapScreenMarks | null;
  /** Back to the whole map. */
  resetCamera(): void;
  setPaused(paused: boolean): void;
  stats(): MapWorldStats;
  loseContext(): void;
  restoreContext(): void;
  onFrame(listener: () => void): () => void;
  dispose(): void;
}

// ── src/scene/mapScene.ts ───────────────────────────────────────────────────────── Task 1
export interface MapSceneInput { readonly state: MapCareerState; readonly seed: number }
export const mapSceneFor: (input: MapSceneInput) => MapScene;
export const sameMapScene: (a: MapScene, b: MapScene) => boolean;

// ── src/world/map/mapLayout.ts ──────────────────────────────────────────────────── Task 2
export const HEX_SIZE = 0.5;        // centre to corner
export const TILE_TOP = 0.08;       // the top of land and of unexplored tiles; the hills' base
export const WATER_TOP = 0.04;
export const HILLS_TOP = 0.2;       // a hills tile's mounds at their peak (drawn only: hills are picked at TILE_TOP)
export const CITY_TOP: Readonly<Record<MapCityType, number>> = {   // a piece's height above TILE_TOP
  consumerMetro: 0.9, financeHub: 0.8, powerTown: 0.65, universityTown: 0.55, techValley: 0.45, offshoreHub: 0.35 };
export const CITY_RADIUS = 0.26;    // a piece stays within this of its tile's centre
export const BANNER_TOP = 0.42;     // a branch's banner above TILE_TOP; an HQ's is HQ_SCALE times as large
export const HQ_SCALE = 1.35;
export const FLAG_WIDTH = 0.16;     // a branch's flag at the top of its pole, flying sideways; an HQ's is HQ_SCALE times
export const FLAG_HEIGHT = 0.1;
/** Screen right on the ground, (√½, −√½): where the flags on slots 0 and 2 fly; those on 1 and 3 fly the other way. */
export const FLAG_SIDE: Vec2;
/** Banner places round a city, as the camera sees them: right, left, front right, front left. 0.34 from the centre. */
export const OFFICE_SLOTS: readonly Vec2[] = [{ x: 0.24, z: -0.24 }, { x: -0.24, z: 0.24 }, { x: 0.34, z: 0 }, { x: 0, z: 0.34 }];
export const MAP_TOP: number;       // TILE_TOP + the larger of the tallest CITY_TOP and BANNER_TOP × HQ_SCALE (0.98)
export const RING_RADIUS = 0.36;    // the hover and selection rings: inside the hex (its inner radius is 0.433)
export const LABEL_LIFT = 0.12;     // a city label's point above its piece
export const MAP_PAN_MARGIN = 1.5;  // as the office's
export const MAP_FRAME_FILL = 0.85; // as the office's
export interface MapLayout {
  readonly width: number;
  readonly height: number;
  readonly origin: Vec2;            // tile 0's centre: the box round every tile's centre is centred on (0, 0)
  readonly bounds: { readonly minX: number; readonly maxX: number; readonly minZ: number; readonly maxZ: number };
}
export interface MapMarks { readonly cities: readonly { readonly id: number; readonly at: Vec3Like }[] }
export const mapLayout: (width: number, height: number) => MapLayout;
export const tileCentre: (layout: MapLayout, tile: number) => Vec2;
export const tileAtPoint: (layout: MapLayout, point: Vec2) => number;   // -1 off the grid
export const footingOf: (ground: MapGround) => number;                  // WATER_TOP for water, else TILE_TOP
export const mapFrame: (layout: MapLayout) => LayoutFrame;
export const cityMarks: (layout: MapLayout, scene: MapScene) => MapMarks;

// ── src/world/map/hexPicking.ts ─────────────────────────────────────────────────── Task 2
/** How far the ray under a pixel moves across the ground per unit it climbs toward the camera: (1, 1). */
export const ISO_LEAN: Vec2;
/** Something that stands on a tile, as the picker sees it: an upright column round (x, z), from `bottom` to `top`. */
export interface PickColumn {
  readonly tile: number;
  readonly x: number;
  readonly z: number;
  readonly radius: number;
  readonly bottom: number;
  readonly top: number;
}
/** Every city's piece, then every office's flag, in the scene's order. */
export const pickColumns: (layout: MapLayout, scene: MapScene) => PickColumn[];
/**
 * The tile drawn at the pixel whose ground point (y = 0) is `at`, or -1: the column the ray meets highest, else the
 * flat ground, read from `ground` (the scene's codes: water at WATER_TOP, every other code at TILE_TOP).
 */
export const pickTile: (layout: MapLayout, at: Vec2, ground: ArrayLike<number>, columns: readonly PickColumn[],
  lean?: Vec2) => number;

// ── src/world/map/testKit.ts ────────────────────────────────────────────────────── Task 2
export interface HandSceneSpec {
  readonly width: number;
  readonly height: number;
  readonly ground?: (tile: number) => 0 | 1 | 2;     // default land
  readonly fog?: (tile: number) => 0 | 1 | 2;        // default 2; the ground is 3 wherever the fog is 0
  readonly owner?: (tile: number) => number;         // default -1; forced to -1 where the fog is not 2
  readonly cities?: readonly { readonly type: MapCityType; readonly col: number; readonly row: number }[];
  readonly offices?: readonly { readonly seat: number; readonly cityId: number; readonly hq: boolean }[];
  readonly runId?: string;                           // default `hand:${width}x${height}`
}
/** Cities named `City <id>`; four companies, the player and three rivals; slots by seat, as the scene builder gives. */
export const handScene: (spec: HandSceneSpec) => MapScene;

// ── src/world/types/interaction.ts ──────────────────────────────────────────────── Task 3
export type InteractableTarget = /* the seven kinds there are */ | { kind: "tile"; tile: number };
export interface GroundHit {
  readonly target: InteractableTarget;
  readonly label: string;
  readonly at: Vec3Like;            // the centre of its footing: where its ring is drawn, and what project() gives
  readonly radius: number;          // its ring's radius
}
export interface GroundPicker {
  pick(screen: ScreenPoint): GroundHit | null;            // what lies under a canvas point (CSS px)
  locate(target: InteractableTarget): GroundHit | null;   // where a target it gave stands now; null once gone
}
// src/world/targets.ts: targetKey({ kind: "tile", tile: 7 }) === "tile:7"
// src/world/interaction/Interaction.ts: setGroundPicker(picker: GroundPicker | null): void

// ── src/world/map/mapLook.ts, mapPieces.ts, mapWords.ts, HexMapSystem.ts, MapWorld.ts ── Task 3
export const GROUND_COLOURS: Readonly<Record<MapGround, number>>;   // C.water, C.bone, 0xbbc79c, STEEL
export const OWNER_TINT = 0.5;
export const CITY_SEEN = 0x9a9a9a;
export const seenColour: (colour: number) => number;                // darken(desaturate(colour, 0.35), 0.3)
export const tileColour: (ground: MapGround, fog: number, owner: number | null) => number;
/** The player's colour for the whole career: the classic look's first accent, C.red. A rival's is colourOf(it, this). */
export const PLAYER_COLOUR: number;                                 // PHASE_THEMES.classic[0].accents[0]
export const tileGeometry: (ground: 0 | 1 | 2) => THREE.BufferGeometry;      // bakeModel key `map:tile:${ground}`
export const cityGeometry: (type: MapCityType) => THREE.BufferGeometry;      // key `map:city:${type}`
export const bannerGeometry: () => THREE.BufferGeometry;                     // key "map:banner"
export const MAP_WORDS: {
  readonly opening: "Opening the map…";
  readonly unavailable: "The 3D map cannot be shown on this device.";
  readonly view: "A 3D map of the cities, the companies' offices and the land each company reaches.";
  readonly lost: "The 3D map stopped drawing.";
  readonly reload: "Reload 3D view";
  readonly ground: { readonly 0: "Water"; readonly 1: "Open land"; readonly 2: "Hills"; readonly 3: "Not explored yet" };
};
export const MAP_DRAW_CEILING = 100;
export class HexMapSystem implements WorldSystem {
  readonly root: THREE.Group;       // named "map"
  show(scene: MapScene): void;
  layout(): MapLayout | null;
  hitAt(point: Vec2): GroundHit | null;   // `point`: the ground point (y = 0) under a pixel
  locate(target: InteractableTarget): GroundHit | null;
  marks(): MapMarks | null;
  meshCount(): number;              // visible meshes under root
  tileCount(): number;              // width × height of the scene shown; 0 before one
  // applyFrame and update do nothing; busy() is false; dispose() takes everything down
}
export const createMapWorld: (canvas: HTMLCanvasElement, callbacks: WorldCallbacks,
  options?: Pick<WorldOptions, "quality" | "reducedMotion">) => MapWorldHandle;   // throws WorldUnsupportedError
export { WorldUnsupportedError } from "../core/GpuLifetime";   // MapWorld.ts re-exports it, as World.ts does

// ── src/world/map/mountMapWorld.ts, MapWorldView.tsx ────────────────────────────────── Task 4
export interface MapSceneSource { get(): MapScene; subscribe(listener: () => void): () => void }
export interface MapViewState { readonly status: StageStatus; readonly handle: MapWorldHandle | null }
export interface MapStageState {
  readonly status: StageStatus; readonly handle: MapWorldHandle | null; readonly hover: InteractableHit | null;
  readonly selected: InteractableTarget | null; readonly size: StageSize }
export interface MapStage { readonly store: StoreApi<MapStageState>; select(target: InteractableTarget | null): void; reset(): void }
export const INITIAL_MAP_STAGE: MapStageState;
export const createMapStage: () => MapStage;
export const mountMapWorld: (canvas: HTMLCanvasElement, viewport: HTMLElement, stage: MapStage, source: MapSceneSource) => () => void;
export const watchMapStage: (stage: MapStage, listener: (state: MapViewState) => void) => () => void;
export interface MapWorldViewProps {
  source: MapSceneSource;
  onState?: (state: MapViewState) => void;
  onHover?: (hit: InteractableHit | null) => void;   // every change of what the pointer is over
  onSelect?: (target: InteractableTarget | null, select: (target: InteractableTarget | null) => void) => void;
}
// Final review, 3 Dec 2026: onSelect and watchMapSelection added, so a page hears each change of the selection and
// sets or clears it with the select it is handed (Phase 4's home-city choice).
export const watchMapSelection: (stage: MapStage, listener: (target: InteractableTarget | null) => void) => () => void;
// MapWorldView.tsx: export default MapWorldView

// ── src/ui/map/cityLabels.ts ────────────────────────────────────────────────────── Task 4
export interface CityLabelInput {
  readonly cities: readonly MapCity[];
  readonly marks: MapScreenMarks | null;
  readonly cell: { readonly width: number; readonly height: number };
  readonly avoid: readonly LabelRect[];
}
export interface PlacedCityLabel {
  readonly key: string; readonly cityId: number; readonly text: string;
  readonly left: number; readonly top: number; readonly width: number; readonly height: number }
export const placeCityLabels: (input: CityLabelInput) => PlacedCityLabel[];

// ── src/lab/map/labMaps.ts, mapLab.ts ───────────────────────────────────────────── Task 4
export type MapLabSize = "36x25" | "128x80";
export interface MapLabOptions { readonly seed: number; readonly size: MapLabSize; readonly years: number; readonly reveal: boolean }
export const MAP_LAB_DEFAULTS: MapLabOptions;          // { seed: 1, size: "36x25", years: 0, reveal: false }
export const labMapConfig: (size: MapLabSize) => MapCareerConfig;
export const labMapCareer: (options: MapLabOptions) => MapCareerState;
export const labMapScene: (options: MapLabOptions) => MapScene;
export const hoverTiles: (scene: MapScene, hexes: number) => number[];
export const mapLabOptionsFromQuery: (query: string) => MapLabOptions & { readonly panelOpen: boolean };
export type MapLabStatus = StageStatus | "off" | "failed";
export interface MapLabState {
  readonly options: MapLabOptions; readonly scene: MapScene; readonly error: string | null; readonly panelOpen: boolean;
  readonly shown: boolean; readonly status: MapLabStatus; readonly hovered: InteractableHit | null }
export interface MapLabStats extends MapWorldStats { readonly status: MapLabStatus; readonly framesLastSecond: number }
export interface MapLab {
  readonly source: MapSceneSource;      // one object for the lab's life
  readonly api: MapLabApi;
  getState(): MapLabState;
  subscribe(listener: () => void): () => void;
  load(options: Partial<MapLabOptions>): void;
  setPanelOpen(open: boolean): void;
  setShown(shown: boolean): void;
  viewState(view: MapViewState): void;  // the view's onState
  viewFailed(): void;                   // the view's code did not load, or broke while drawing
  hover(hit: InteractableHit | null): void;   // the view's onHover
  handle(): MapWorldHandle | null;      // the live world, for the labels
  sample(): void;
  stats(): MapLabStats;
}
export interface MapLabApi {                            // window.__mapLab
  readonly ready: Promise<void>;
  load(options: Partial<MapLabOptions>): void;
  options(): MapLabOptions;
  scene(): MapScene;
  project(tile: number): ScreenPoint | null;
  /** Where the middle of city `id`'s piece is drawn: (c.x, TILE_TOP + CITY_TOP[type] / 2, c.z); null without one. */
  cityPoint(id: number): ScreenPoint | null;
  hovered(): number | null;
  hoverTiles(hexes: number): number[];
  stats(): MapLabStats;
  resetCamera(): void;
  loseContext(): void;
  restoreContext(): void;
  mount(): Promise<void>;
  unmount(): Promise<void>;
}
export const createMapLab: (query: string, now: () => number, build?: (options: MapLabOptions) => MapScene) => MapLab;
// build defaults to labMapScene. MapLabPage.tsx: export const MapLabPage = ({ lab }: { lab: MapLab }) => …
```

---

### Task 1: The map as plain data (`mapScene.ts`)

**Files:**
- Create: `src/world/types/map.ts` (the Task 1 part), `src/scene/mapScene.ts`, `src/scene/mapScene.test.ts`
- Modify: `src/world/types.ts` (append `export * from "./types/map";`)

**Interfaces:**
- Consumes: `mapViewFor`, `MapCareerState` (`src/map/index.ts`); `publicCompany` (`src/engine/index.ts`);
  `MarketSeatState` (`src/world/types/market.ts`). Tests: `handMap`, `MAP_TEST`, `withMap`, `oneTileCareer`,
  `newMapCareer` (`src/map/testKit.ts`), `refreshView` (`src/map/fog.ts`).
- Produces: the `MapScene` types, `MapSceneInput`, `mapSceneFor`, `sameMapScene`.

**How the scene is made,** with `view = mapViewFor(state, 0)` and `grid = state.map.grid`:
- `ground[t]` is 3 where `view.fog[t]` is 0, else `grid.terrain[t]`. The scene holds no demand and no `cityAt`.
- `fog` is `view.fog` (already a copy).
- `owner[t]` is -1 unless `view.fog[t] === 2`; there, the seat with the most users in `view.tileUsers[seat][t]`, the
  lower seat on a tie, and -1 when the most is 0.
- `cities`: `view.cities`, plus any city in which `view.offices` holds an office of seat 0 that `view.cities` lacks; in
  id order, as `{ id, name, type, tile }`.
- `offices`: every office of `view.offices`, as `{ seat: companyId, cityId, tile, hq, slot }`, sorted by city id then
  seat; `slot` is its index within its city's group.
- `companies`: `state.companies.map(publicCompany)`: `state` is `"out"` when `out !== null`, else `"player"` for seat 0,
  else `"rival"`.
- `runId` is `${seed}:${width}x${height}`. The scene carries no era: nothing the map draws changes with the year's
  era (each company keeps one colour for the whole career). `MapSceneInput` takes no config: nothing the scene holds
  needs one.
- `sameMapScene` compares every field: typed arrays element by element, lists field by field.

- [ ] **Step 1: Write `src/scene/mapScene.test.ts`.** The board is `view.test.ts`'s: `handMap` 36 × 25 on `MAP_TEST`,
  `ROW = 12`, `tileAt(col) = ROW * 36 + col`; city 0 a consumer metro at column 6 (the player's HQ), city 1 a tech valley
  at 20 (never seen), city 2 a consumer metro at 30 (the Incumbent's HQ, seat 3), city 3 a finance hub at 9 (the
  Incumbent's branch); then `refreshView(game.map, 3, MAP_TEST)`. On one row, distance is the difference of columns: the
  player sees columns 2 to 10 and has 3 to 9 in view. Helpers: `scene(state)` is
  `mapSceneFor({ state, seed: 7 })`; `withTileUsers(state, seat, tile, users)` and
  `withFog(state, seat, tile, level)` copy the row they change.

  ```ts
  it("fogged tiles carry no owner tint", () => {
    const game = board();
    const fog = game.map.fog[0] as Uint8Array;
    const shown = scene(game);
    for (let tile = 0; tile < fog.length; tile++) if (fog[tile] !== 2) expect(shown.owner[tile]).toBe(-1);
    // The Incumbent's users on column 10, which the player has seen but has not in view, tint nothing.
    expect(fog[tileAt(10)]).toBe(1);
    expect((game.map.tileUsers[3] as Uint32Array)[tileAt(10)]).toBeGreaterThan(0);
    expect(shown.owner[tileAt(10)]).toBe(-1);
    // Nor do the player's own users left there, as after a branch closed.
    expect(scene(withTileUsers(game, 0, tileAt(10), 500)).owner[tileAt(10)]).toBe(-1);
  });

  it("a rival's office shows only in a seen city", () => {
    const game = board();
    const offices = (state: MapCareerState) => scene(state).offices.map((office) => [office.seat, office.cityId]);
    expect(offices(game)).toEqual([[0, 0], [3, 3]]);
    expect(scene(game).cities.map((city) => city.id)).toEqual([0, 3]);
    // Seen is enough: once city 2's tile is seen (fog 1), the city and the Incumbent's HQ in it show as they stand.
    const seen = withFog(game, 0, tileAt(30), 1);
    expect(offices(seen)).toEqual([[0, 0], [3, 2], [3, 3]]);
    expect(scene(seen).cities.map((city) => city.id)).toEqual([0, 2, 3]);
  });
  ```

  And these, each with its assertions:
  - `"an unexplored tile carries no ground"`: for every tile, `ground[t] === (fog[t] === 0 ? 3 : terrain[t])`; a copy of
    the state with the terrain of an unexplored tile changed (water ↔ hills) gives a scene for which `sameMapScene` is
    true.
  - `"each tile in view is tinted for the company with the most users on it, the lower seat on a tie"`: on column 9
    (in view, the Incumbent's users there, the player's 0) `owner` is 3; with the player given exactly as many there,
    0; with one fewer, 3; a tile in view with no users anywhere, -1.
  - `"a company that went out tints nothing and has no office"`: the Incumbent patched `out` (an `Exit`), its offices
    removed and its `tileUsers` row zeroed (as `endYear` leaves a company that went out): `companies[3].state` is
    `"out"`, no office has seat 3, no tile's `owner` is 3.
  - `"the player's own office shows even in a city its fog has not reached, and so does the city"`: the office
    `{ companyId: 0, cityId: 1, hq: false, openedTurn: 1 }` added without touching the fog: city 1 and `[0, 1]` show.
  - `"offices take slots 0 to 3 in their city, by seat"`: a 9 × 9 `handMap` with one city at (4, 4) holding the HQs of
    all four seats: `offices.map((o) => [o.seat, o.slot])` is `[[0, 0], [1, 1], [2, 2], [3, 3]]`, each with the city's
    tile.
  - `"companies are in seat order: the player, then rivals"`: `["player", "rival", "rival", "rival"]` and the names of
    `state.companies`.
  - `"the run is the seed and the size"`: `runId` `"7:36x25"`; with seed 8, `"8:36x25"`.
  - `"the same input gives an equal scene, and a changed tile is told apart"`: two calls are `sameMapScene`; a copy
    with one `owner` entry changed is not; so with one office's slot changed.
  - `"the state's arrays are never handed out"`: filling the scene's `ground`, `fog` and `owner` leaves the state's fog
    and terrain equal to a `structuredClone` taken before; `scene.fog !== state.map.fog[0]`.
  - `"it makes a 1 x 1 map and a 128 x 80 one"`: `oneTileCareer()`: width 1, height 1, `fog[0]` 2, `owner[0]` 3 (only
    the Incumbent has users); `newMapCareer(1, withMap({ grid: { width: 128, height: 80 } }))`: every array 10,240 long,
    `cities` exactly the cities the player has seen.
- [ ] **Step 2: Run it.** `npx vitest run src/scene/mapScene.test.ts`. Expected: FAIL (no module `./mapScene`).
- [ ] **Step 3: Implement** `src/world/types/map.ts` (the Task 1 part of the contract, its doc comments as written
  there), the one line in `src/world/types.ts`, and `src/scene/mapScene.ts` (`mapSceneFor`, `sameMapScene`), with a
  file comment in `marketScene.ts`'s manner: it reads the rules, takes only types from the world, sees only what
  `mapViewFor` shows the player, and is pure.
- [ ] **Step 4: Run it, then the checks.** `npx vitest run src/scene/mapScene.test.ts`. Expected: PASS. Then the checks.
- [ ] **Step 5: Commit.**

  ```bash
  git add src/world/types/map.ts src/world/types.ts src/scene/mapScene.ts src/scene/mapScene.test.ts
  git commit -m "scene: the map as plain data for the 3D world, seen through the player's fog"
  ```

### Task 2: Hex ↔ world, and a ray to the hex (`mapLayout.ts`, `hexPicking.ts`)

**Files:**
- Create: `src/world/map/mapLayout.ts`, `src/world/map/hexPicking.ts`, `src/world/map/testKit.ts`,
  `src/world/map/mapLayout.test.ts`, `src/world/map/hexPicking.test.ts`

**Interfaces:**
- Consumes: Task 1's types; `ISO_AZIMUTH`, `ISO_ELEVATION`, `LayoutFrame` (`src/world/office/framing.ts`, no three);
  `Vec2`, `Vec3Like` (`src/world/types`). Tests only: `hexToPoint`, `pointToHex`, `toAxial`, `toTile`, `neighbourTiles`
  from `src/map/hex.ts`; `CameraRig`.
- Produces: everything under `mapLayout.ts`, `hexPicking.ts` and `testKit.ts` in the Shared contract.

**The maths.** No three in either file.
- `mapLayout`: a tile's unshifted centre is `x = √3 · HEX_SIZE · (col + (row & 1) / 2)`, `z = 1.5 · HEX_SIZE · row`
  (`col = tile % width`, `row = floor(tile / width)`); `origin` is minus the middle of the box round every unshifted
  centre, so a 1 × 1 map has its tile at (0, 0); `bounds` is that box, moved by `origin`.
- `tileAtPoint`: `point − origin`, cube rounding at `HEX_SIZE` (the arithmetic of `pointToHex` in `src/map/hex.ts`,
  copied with its `+ 0`, which turns a negative zero into a plain one: without it tile 0 can come back as −0, and
  Vitest's `toBe` and `toEqual` both tell −0 from 0), then odd-r offset: `row = r`, `col = q + (r − (r & 1)) / 2`; -1
  unless `0 ≤ row < height` and `0 ≤ col < width`.
- `mapFrame`: as `marketFrame` (`src/world/market/marketLayout.ts`), over the corners of `bounds` grown by `HEX_SIZE`,
  each at y 0 and at `MAP_TOP`, with 0.6 of padding on every side.
- `cityMarks`: each city of the scene at `(centre.x, TILE_TOP + CITY_TOP[type] + LABEL_LIFT, centre.z)`, in the scene's
  order.
- `FLAG_SIDE` is `{ x: cos(ISO_AZIMUTH), z: −sin(ISO_AZIMUTH) }`, the camera's screen right on the ground.
- `ISO_LEAN` is `{ x: sin(ISO_AZIMUTH) / tan(ISO_ELEVATION), z: cos(ISO_AZIMUTH) / tan(ISO_ELEVATION) }`.
- `pickColumns`: for each city of the scene, `{ tile, x: c.x, z: c.z, radius: CITY_RADIUS, bottom: TILE_TOP, top:
  TILE_TOP + CITY_TOP[type] }`; then for each office, its flag. With `s` `HQ_SCALE` for an HQ and 1 for a branch, the
  pole at `c + OFFICE_SLOTS[slot]` and `side` `FLAG_SIDE` (its negative on slots 1 and 3): `(x, z)` is the flag's
  middle, `pole + side · FLAG_WIDTH · s / 2`; `radius` `FLAG_WIDTH · s / 2`; `bottom` `TILE_TOP + (BANNER_TOP −
  FLAG_HEIGHT) · s`; `top` `TILE_TOP + BANNER_TOP · s`. The pole under the flag is too thin to pick.
- `pickTile` follows the ray down from the camera. At height `h` the ray is over `at + lean · h`.
  1. **What stands up.** For each column, the highest `h` in `[bottom, top]` at which the ray is within `radius` of
     `(x, z)`: `|at − (x, z) + lean · h|² = radius²` is a quadratic in `h` whose roots `h1 ≤ h2` bound the heights
     inside the column's circle, so that height is `min(h2, top)` when it is at least `max(h1, bottom)`, and the column
     is missed otherwise (no real roots included). The column met highest gives its tile; the first in order wins a tie.
  2. **Else the ground,** flat at two heights: the tile `t` under `at + lean · TILE_TOP`, unless it is off the grid or
     water (`ground[t] === 0`); then the tile under `at + lean · WATER_TOP`, which is water's top or a land tile's side
     wall, or -1 off the grid. Hills are picked at `TILE_TOP`: their mounds stand inside the hex, and a ray down from
     any point of them meets the land's top still on the hills tile. An unexplored tile (code 3) is land here.

  Heights stay plain numbers (float64), never kept in a `Float32Array`: there 0.08 reads back as 0.0799999982, below
  `0.08 − 1e-9`.

- [ ] **Step 1: Write the tests.** `SIZES` is 36 × 25, 128 × 80, 1 × 1 and 2 × 3. The first test below goes in
  `mapLayout.test.ts`, the second (`ISO_LEAN`) in `hexPicking.test.ts`.

  ```ts
  // mapLayout.test.ts
  it("a tile's centre is the rules' hexToPoint at HEX_SIZE, moved by the origin", () => {
    for (const [width, height] of SIZES) {
      const layout = mapLayout(width, height);
      for (let tile = 0; tile < width * height; tile++) {
        const point = hexToPoint(toAxial(tile, width), HEX_SIZE);
        expect(tileCentre(layout, tile).x).toBeCloseTo(point.x + layout.origin.x, 9);
        expect(tileCentre(layout, tile).z).toBeCloseTo(point.y + layout.origin.z, 9);
      }
    }
  });

  // hexPicking.test.ts
  it("ISO_LEAN is the camera's: a point and the ground under its pixel are ISO_LEAN times its height apart", () => {
    const rig = new CameraRig();
    rig.setViewport(1280, 800);
    rig.setFraming({ x: 3, z: -2 }, 25.6, { instant: true });
    for (const point of [{ x: 0, y: MAP_TOP, z: 0 }, { x: 4.2, y: 0.3, z: -6.1 }, { x: -10, y: TILE_TOP, z: 7 }]) {
      const ground = rig.screenToGround(rig.project(point));
      expect(ground.x + ISO_LEAN.x * point.y).toBeCloseTo(point.x, 6);
      expect(ground.z + ISO_LEAN.z * point.y).toBeCloseTo(point.z, 6);
    }
  });
  ```

  `mapLayout.test.ts` also:
  - `"the box round every tile's centre is centred on the world's origin"` (1e-9), for each size.
  - `"tileAtPoint agrees with the rules' pointToHex and toTile on and round the map"`: for 36 × 25, 2 × 3 and 1 × 1, on
    a lattice every `HEX_SIZE / 7` over `bounds` grown by `2 * HEX_SIZE`, `tileAtPoint(layout, p)` equals
    `toTile(pointToHex({ x: p.x - origin.x, y: p.z - origin.z }, HEX_SIZE), width, height)`. The points that disagree
    are collected and `expect(mismatches).toEqual([])` runs once per size: an `expect` per point at 128 × 80 (1.35
    million points) takes 6.6 s, over Vitest's 5 s limit, and the centre test above already covers 128 × 80.
  - **(Review Focus 2)** `"a point off the grid is -1, never a tile of the row before or after"`: the would-be centres of
    (column -1, row 2), (column `width`, row 3), (column 0, row -1) and (column 0, row `height`) give -1 on 36 × 25.
  - **(Review Focus 2)** `"a point near an edge goes to the nearer tile"`: for every tile `t` of 36 × 25 and each `n` of
    `neighbourTiles(t, 36, 25)`, `c(t) + 0.45 (c(n) − c(t))` gives `t` and `c(t) + 0.55 (c(n) − c(t))` gives `n`.
  - `"the whole map's frame holds every corner at the ground and at MAP_TOP"`: for 36 × 25 and 128 × 80, each such
    corner's screen-right and screen-up coordinates lie within `width / 2` and `height / 2` of the target's.
  - `"the largest map stays inside the camera's clip range"`: `mapFrame(mapLayout(128, 80)).height + 2 * MAP_PAN_MARGIN`
    is below 84 (the camera stands 120 from the view's centre with its near plane at 0.5, so ground more than
    `119.5 × tan(35.26°)`, about 84.5, below the centre is cut).
  - `"MAP_TOP is the tallest piece"`: `MAP_TOP` is 0.98 (1e-12).
  - `"cityMarks puts a mark over each city's piece"`: a `handScene` 9 × 9 with a consumer metro at (4, 4): one mark,
    `at` `(c.x, TILE_TOP + 0.9 + LABEL_LIFT, c.z)`.
  - `"footingOf: water lower, the rest at the land's top"`.

  `hexPicking.test.ts` also. "Taken down to the ground" is the 3D point `p` moved to `p − ISO_LEAN · p.y` at y 0, the
  ground point under its pixel; `c(t)` is `tileCentre(layout, t)`. On the 9 × 9 boards the city is at (4, 4), tile 40,
  and the tile behind it on screen, north-west, is (3, 3), tile 30.
  - `"every tile's centre picks back to that tile"`: `handScene` 36 × 25 and 128 × 80 with ground `tile % 3` and no
    city: for every tile, the ground point `c − ISO_LEAN · footingOf(ground)` picks the tile.
  - `"pickColumns stands a column on each city and each flag"`: a 9 × 9 `handScene` with an offshore hub holding the
    player's HQ (slot 0) and a rival's branch (slot 1): three columns, in order: the city's, `CITY_RADIUS` round
    `c(40)` from `TILE_TOP` to `TILE_TOP + 0.35`; the HQ's flag, round `c(40) + OFFICE_SLOTS[0] + FLAG_SIDE ·
    FLAG_WIDTH · HQ_SCALE / 2`, `FLAG_WIDTH · HQ_SCALE / 2` wide, from `TILE_TOP + (BANNER_TOP − FLAG_HEIGHT) ·
    HQ_SCALE` to `TILE_TOP + BANNER_TOP · HQ_SCALE`; the branch's flag on the other side of its pole, at scale 1.
  - **(Review Focus 2)** `"the top of a city's piece picks the city's tile, not the one behind it"`: a consumer metro:
    the point `(c.x, TILE_TOP + 0.85, c.z)` taken down to the ground picks tile 40 with the scene's columns, and another
    tile with none.
  - **(Review Focus 2)** `"the ground behind a short city picks its own tile"`: an offshore hub with no office: the
    centre of tile 30's top, `(c(30).x, TILE_TOP, c(30).z)` taken down to the ground, picks tile 30. (Under a column of
    the whole hex as tall as the piece it would pick the city, as for every type: the ray from there enters the city's
    hex about 0.40 high.)
  - **(Review Focus 2)** `"a banner's flag picks its city"`: for each slot `s`, an offshore hub holding offices of seats
    0 to `s`, seat `s`'s an HQ (so on slot `s`), the others branches: the middle of seat `s`'s flag,
    `c(40) + OFFICE_SLOTS[s] ± FLAG_SIDE · FLAG_WIDTH · HQ_SCALE / 2` (minus on slots 1 and 3) at
    `TILE_TOP + (BANNER_TOP − FLAG_HEIGHT / 2) · HQ_SCALE`, taken down to the ground, picks tile 40. On the side slots,
    0 and 1, the same point picks another tile once seat `s`'s office is taken away (30 and 39 when this was
    planned); a front slot's flag stands over the city's own ground, so that point picks 40 either way.
  - **(Review Focus 2)** `"hills are picked at the land's top"`: tile 40 hills, the rest land: the top of a mound,
    `(c.x + 0.12, HILLS_TOP, c.z)` taken down, picks 40; the point of tile 30's top 0.1 from their shared edge,
    `c(40) + 0.5 (c(30) − c(40)) + 0.1 · unit(c(30) − c(40))` at `TILE_TOP`, taken down, picks 30.
  - **(Review Focus 1)** `"unexplored tiles stand at one height"`: a 9 × 9 `handScene` of water with fog 0 everywhere
    (so ground 3 everywhere): every tile's centre at `TILE_TOP`, taken down, picks it, and the point
    `c(40) + 0.47 (c(30) − c(40))` at `TILE_TOP`, taken down, picks 40, as land would. With fog 2 (the water seen) the
    same point picks 30: the ray goes on down to the water's top, over tile 30 by then.
  - `"water is picked at its own top, and a land tile's side wall in front of it"`: a water tile's centre at
    `WATER_TOP`, taken down, picks it; a point on that water tile at `WATER_TOP`, 0.02 short of its edge with a land
    tile to its east (tile + 1), taken down, picks the land tile, whose side wall stands between it and the camera.
  - **(Review Focus 2)** `"a pixel off the map picks nothing"`: on 36 × 25, all land: a ground point 20 units beyond
    each side of `bounds` gives -1; so does the ground point (y 0) 0.1 · (1, 1) beyond the front corner tile's
    outermost vertex (tile 899, `c(899) + (0.433, 0.25)`). The point `c(899) + (0.433, 0.25) + 0.01 · (1, 1)` at
    `TILE_TOP`, taken down, picks 899: going down, the ray meets that tile's side wall, which is drawn there.
  - `"points near an edge pick the nearer tile on flat ground"`: all land, `c(t) + 0.45 (c(n) − c(t))` at `TILE_TOP`,
    taken down to the ground, picks `t`, for every tile of 36 × 25 and each of its neighbours.
- [ ] **Step 2: Run them.** `npx vitest run src/world/map`. Expected: FAIL (no modules).
- [ ] **Step 3: Implement** `mapLayout.ts`, `hexPicking.ts` and `testKit.ts`, the constants with the values and comments
  of the Shared contract. `handScene` builds the `MapScene` as the scene builder would: ground 3 where the fog is 0,
  owner -1 where the fog is not 2, offices sorted by city then seat with their slots, companies
  `[player, rival, rival, rival]` named `"Seat 0"` to `"Seat 3"`.
- [ ] **Step 4: Run them, then the checks.** Expected: PASS.
- [ ] **Step 5: Commit.**

  ```bash
  git add src/world/map/mapLayout.ts src/world/map/hexPicking.ts src/world/map/testKit.ts src/world/map/mapLayout.test.ts src/world/map/hexPicking.test.ts
  git commit -m "world: the map's hex layout and picking: tile centres, the whole map's frame, and the camera's ray followed down past cities and flags to the tile it meets"
  ```

### Task 3: `HexMapSystem`: the map drawn by instancing, hovered through `Interaction`, in its own world

**Files:**
- Create: `src/world/map/mapLook.ts`, `src/world/map/mapPieces.ts`, `src/world/map/mapWords.ts`,
  `src/world/map/HexMapSystem.ts`, `src/world/map/MapWorld.ts`; tests `src/world/map/mapLook.test.ts`,
  `src/world/map/mapPieces.test.ts`, `src/world/map/HexMapSystem.test.ts`,
  `src/world/interaction/Interaction.ground.test.ts`
- Modify: `src/world/types/map.ts` (the Task 3 part), `src/world/types/interaction.ts`, `src/world/targets.ts`,
  `src/world/interaction/Interaction.ts`, `src/world/core/RenderLoop.ts`, `src/world/market/MarketSystem.ts`

**Interfaces:**
- Consumes: Tasks 1 and 2; `bakeModel`, `vertexMat`, `circlePoints`, `C`, `STEEL`, `PHASE_THEMES`, `mixColor`,
  `darken`, `desaturate` (`src/world/core/palette.ts`); `shadowed` (`core/geometry.ts`); `colourOf`
  (`market/MarketSystem.ts`); `QualityLevel` (`src/world/types`); for `MapWorld`: `GpuLifetime` and
  `WorldUnsupportedError` (`core/GpuLifetime.ts`), `CameraRig`, `Lighting`, `Interaction`, `SystemRunner`,
  `RenderLoop`, `qualityGovernor`, `detectQuality`, `prefersReducedMotion`. Tests: `labOf`, `colorDistance`
  (`core/colors.ts`).
- Produces: the Task 3 part of the Shared contract.

**The seam in `Interaction`.** New: `private ground: GroundPicker | null`, `private groundHover: GroundHit | null` (the
hover's hit while `hoverKey` is a ground target's key), `private selectedTarget: InteractableTarget | null`, and
`setGroundPicker(picker)` (stores it, `hoverDirty = true`). The rest changes only where the store finds nothing:
- `updateHover`: the store's pick as now; when it is null, `ground?.pick(pointer)`. `setHover(entry, ground = null)`
  keys a ground hit by `targetKey(hit.target)`, keeps it in `groundHover`, and reports
  `{ target, label, screen: rig.project(hit.at) }`.
- `handleTap`: the same order; `select(key, target)` now also keeps `selectedTarget`; `onSelect` is told the ground hit
  as above. `setSelected(target)` passes the target too.
- `update`: a ground hover (not the selected key) puts the hover ring at
  `{ x: at.x, y: at.y + 0.02, z: at.z, halfX: radius, halfZ: radius, yaw: 0, radius }`; a selected target that is in
  no store entry is looked up by `ground?.locate(selectedTarget)` each frame, ringed the same way, and its `at` is what
  `trackSelectedAnchor` projects; no hit hides the ring.
- `project(target)`: the store's entry as now; else `ground?.locate(target)` projected; else null.
- `dispose`: forgets the picker. With no picker set, every path is as today.

**The other two career files.** `RenderLoop.ts`: `RenderLoopDeps.frames` becomes `{ readonly layout: object }` (doc: a
new `layout` object means the stage was rebuilt), `adaptiveLayout` becomes `object | null`, and `OfficeLayout` leaves its
type import. `MarketSystem.ts`: `colourOf(company: Pick<MarketCompany, "seat" | "state">, player: number)`.

**The look** (`mapLook.ts`, pure: it imports `core/colors.ts` only). `tileColour(ground, fog, owner)`: ground 3 is
`STEEL` whatever else; fog below 2 is `seenColour(GROUND_COLOURS[ground])`, never tinted; in view it is
`GROUND_COLOURS[ground]`, mixed `OWNER_TINT` toward `owner` when that is not null. `PLAYER_COLOUR` is
`PHASE_THEMES.classic[0].accents[0]`; a company's colour, for its tint and its banner alike, is
`colourOf(company, PLAYER_COLOUR)`, the same in every year of the career.

**The pieces** (`mapPieces.ts`). Every piece is baked once with its key and stands on y 0 at its own origin.
- Tiles, baked white so the instance colour is the colour drawn: `plate(circlePoints(0.97 * HEX_SIZE, 6, Math.PI / 6),
  TILE_TOP, 0xffffff)` for land (ground 1); the same `WATER_TOP` thick for water; hills are the land tile with two
  six-sided mounds, flat-shaded, each within 0.16 of its peak, the peaks at `HILLS_TOP` and `HILLS_TOP - 0.05`, 0.12
  either side of the centre along x (so they stay inside the hex, where picking at the land's top finds the hills tile
  under every point of them). The 3% left between tiles shows the page: a thin dark line round every hex.
- Cities, each within `CITY_RADIUS` and exactly `CITY_TOP[type]` tall, in colours of `C`:

  | Type | Silhouette |
  |---|---|
  | consumerMetro | A skyline on a round paved plaza (`paving`): four towers 0.11 wide whose tops stand 0.9, 0.7, 0.55 and 0.4 above y 0, the plaza included; glass and pale stone (`glass`, `greyLight`, `cream`, `blue`), a dark band (`navy`) every 0.15 |
  | financeHub | One slim tower 0.14 wide on a low square podium (`marble`), its shaft in dark glass bands (`navy`, `marbleLight`), stepped in twice near the top and crowned in `brass` |
  | powerTown | A waisted cooling tower (a lathe in `concrete`, 0.45 tall) beside a thin chimney to 0.65 (`white`, two `red` bands) and a low hall (`greyDark`) |
  | universityTown | A long hall (`cream`, a `terracotta` roof) with a dome (`teal`) and a slim clock tower to 0.55 (`brick`), on a lawn disc (`grass`) |
  | techValley | Two low glass slabs (`glass`, `white`) of 0.2 and 0.28 joined by a bridge, a rooftop garden (`leaf`), and a dish on a mast to 0.45 (`chrome`) |
  | offshoreHub | Three small office blocks (`white`, `coral` roofs) on a quay of planks (`walnut`), and a crane to 0.35 (`yellow`) |

- The banner: a pole 0.012 in radius and `BANNER_TOP` tall, baked `0xd0d0d0`, with a `FLAG_WIDTH` × `FLAG_HEIGHT` flag
  hung from its top (from `BANNER_TOP − FLAG_HEIGHT` to `BANNER_TOP`, and from the pole's axis out to `FLAG_WIDTH`),
  baked white, flying toward screen right (`FLAG_SIDE`: built along +x and turned π/4 about y, so it also faces the
  camera), on a foot disc 0.04 in radius. Times the instance colour, the flag is the company's colour and the pole a
  darker shade of it. `pickColumns` assumes exactly this flag.

**`HexMapSystem`.**
- `show(scene)`: the same object again does nothing. When `width`, `height` or `runId` differs from the last scene's
  (or there was none), a new `mapLayout` is made, and the three terrain meshes, named `"map:water"`, `"map:land"` and
  `"map:hills"`, are made anew, each `new THREE.InstancedMesh(tileGeometry(kind), vertexMat(), width * height)` with
  `receiveShadow` true and `castShadow` false; the old ones are taken off and `dispose()`d. Then every tile becomes an
  instance, in tile order, of the mesh of its ground (3 goes to land), at `(centre.x, 0, centre.z)`, coloured
  `tileColour(ground, fog, owner >= 0 ? colourOf(companies[owner], PLAYER_COLOUR) : null)`. Each mesh's `count` is
  its tiles; it is `visible` while it has any.
- Cities: one mesh per type, named `` `map:city:${type}` ``, an instance per city of the scene in its order, at
  `(centre.x, TILE_TOP, centre.z)`, coloured white where the city's tile is in view and `CITY_SEEN` elsewhere; casting
  and receiving shadows. Banners: one mesh, `"map:banners"`, an instance per office in the scene's order, at
  `centre + OFFICE_SLOTS[slot]` with y `TILE_TOP`, scaled `HQ_SCALE` for an HQ, turned half round (yaw π) on the left
  slots 1 and 3 so every flag flies away from its city, coloured `colourOf(companies[seat], PLAYER_COLOUR)`, casting
  shadows. A city or banner mesh is made when first needed, with room for what the scene has, and made anew, larger,
  only when a scene needs more instances than it holds. Every map mesh has `frustumCulled = false` and is `visible` only
  while its `count` is above 0; mark `instanceMatrix` and `instanceColor` for upload after writing them.
- `columns = pickColumns(layout, scene)` is kept with the scene. `hitAt(point)`: `pickTile(layout, point, scene.ground,
  columns)`; null for -1 or with no scene; else `{ target: { kind: "tile", tile }, label: the name of the city on that
  tile, else MAP_WORDS.ground[ground[tile]], at: { x: c.x, y: footingOf(ground[tile]), z: c.z }, radius: RING_RADIUS
  }`. `locate(target)`: the same hit for `{ kind: "tile", tile }` with `0 <= tile < width × height`; null for anything
  else.
- `marks()` is `cityMarks(layout, scene)`; `meshCount()` counts visible meshes under `root` as `MarketSystem` does.
- Draw calls: ten meshes at most, the rings two each while shown, and on "high" quality each caster (six city meshes
  and the banners) once more in the shadow pass: 21 at most, at any map size.

**`MapWorld.ts`.** `createMapWorld` mirrors `World.ts`'s constructor, handle and `dispose`, with these differences:
- No `SceneFrames`, office, people, effects, market, `WorldViews` or sound. The runner registers `"lighting"`, then
  `"map"` (the `HexMapSystem`, its root added to the scene). The lighting stays at its morning key, where colours are
  drawn as authored.
- `interaction.setGroundPicker({ pick: (screen) => map.hitAt(rig.screenToGround(screen, scratch)), locate: (target) =>
  map.locate(target) })`.
- `RenderLoop` gets `frames: { get layout() { return map.layout() ?? NO_MAP; } }` (`NO_MAP` a frozen `{}`), so a new map
  warms the quality governor up, and `afterUpdate: () => {}`. Its `lighting` is
  `{ setShadowsEnabled: (on) => { shadows = shadows && on; lighting.setShadowsEnabled(on); } }`, with `let shadows =
  quality === "high"`: the world's own note of whether the sun still casts, since `Lighting` keeps that private and is
  not touched.
- `setMap(scene)`: `map.show(scene)`; when `map.layout()` is not the layout last framed: `rig.setBounds(layout.bounds,
  MAP_PAN_MARGIN)`, `lighting.setBounds(layout.bounds)`, `const frame = mapFrame(layout)`,
  `rig.setFraming(frame.target, frame.height, { instant: true, fitWidth: frame.width, fill: MAP_FRAME_FILL })`,
  `interaction.setSelected(null)`. Then `loop.wake()`.
- `mapMarks()`: `map.marks()` projected with `rig.project`, keeping those with `0 ≤ x ≤ width` and `0 ≤ y ≤ height` of
  the rig's viewport. `projectPoint(point)`: `rig.project(point)`, null once disposed. `resetCamera()`: `rig.reset()`,
  then wake. `stats()`: as `World.stats()` without `figures` and `hidden`, with `quality`, `shadows` and
  `tiles: disposed ? 0 : map.tileCount()`.
- The file re-exports `WorldUnsupportedError` from `../core/GpuLifetime`, as `World.ts` does, so the mount and its test
  take both names from `./MapWorld`.

- [ ] **Step 1: Write the tests.**

  `Interaction.ground.test.ts`, on the event-capturing canvas stub of `Interaction.test.ts` (lines 709 to 731), with
  `setPointerCapture: () => undefined`, a rig at 800 × 600 framed on (0, 0) at 12, `reducedMotion` true, and this picker:

  ```ts
  const HIT: GroundHit = { target: { kind: "tile", tile: 7 }, label: "Open land", at: { x: -2, y: 0.08, z: 1 }, radius: 0.36 };
  /** Tile 7 under the left half of the canvas, nothing under the right. */
  const picker: GroundPicker = {
    pick: (screen) => (screen.x < 400 ? HIT : null),
    locate: (target) => (target.kind === "tile" && target.tile === 7 ? HIT : null),
  };

  it("hover asks the ground picker where no registered object is, and reports its hit", () => {
    const { interaction, rig, hovers, move } = setup(picker);
    move(100, 300);
    interaction.update(0.016, 0.016);
    expect(hovers.at(-1)?.target).toEqual({ kind: "tile", tile: 7 });
    expect(hovers.at(-1)?.label).toBe("Open land");
    expect(hovers.at(-1)?.screen.x).toBeCloseTo(rig.project(HIT.at).x, 6);
    const ring = interaction.root.children[0] as THREE.Object3D; // the hover ring (made first)
    expect(ring.visible).toBe(true);
    expect(ring.position.x).toBeCloseTo(-2, 9);
    expect(ring.position.y).toBeCloseTo(0.1, 9); // at.y + the 0.02 lift
    expect(ring.position.z).toBeCloseTo(1, 9);
    move(600, 300);
    interaction.update(0.016, 0.032);
    expect(hovers.at(-1)).toBeNull();
    expect(ring.visible).toBe(false);
  });
  ```

  Also:
  - `"a registered object under the pointer is hovered before the ground"`: a box registered at
    `rig.screenToGround({ x: 100, y: 300 })`: the hover is the box's target.
  - `"a tap on the ground selects its target, and the selected ring stands where locate says"`: `onSelect` hears tile 7;
    after `update`, the second ring is visible at x −2, z 1; `project({ kind: "tile", tile: 7 })` is
    `rig.project(HIT.at)`.
  - **(Review Focus 5)** `"a target the picker no longer knows hides the ring"`: `setSelected({ kind: "tile", tile: 8 })`
    then `update`: no throw, the second ring hidden, `project` of it null.
  - `"without a ground picker, empty ground is nothing"`: `setup(null)`, `move(100, 300)`, `update`: `onHover` never
    called; `setGroundPicker(null)` after a ground hover makes the next `update` report null.

  `mapLook.test.ts`:
  - **(Review Focus 1)** `"an unexplored tile has one colour, whatever its owner"`: `tileColour(3, 0, null)` and
    `tileColour(3, 0, 0xff0000)` are both `STEEL`.
  - `"a tile only seen is dimmed and never tinted"`: `tileColour(1, 1, 0xff0000) === seenColour(C.bone)`; its L* (from
    `labOf`) is below `tileColour(1, 2, null)`'s.
  - `"a tile in view is its ground's colour, mixed half-way to its owner's"`.
  - `"each company keeps one colour for the whole career"`: `PLAYER_COLOUR` is `PHASE_THEMES.classic[0].accents[0]`,
    and the four seats' colours, `colourOf({ seat, state: seat === 0 ? "player" : "rival" }, PLAYER_COLOUR)`, are
    `C.red`, `C.blue`, `C.leaf` and `C.purple`. (The map takes no era, so no year can change them.)
  - `"the four companies' tints and the grounds are told apart"`: with those four colours, the colours land, hills,
    water, `STEEL`, the three seen grounds, and each seat's tint on land and on hills are pairwise at least 9 apart by
    `colorDistance`, except one seat's tint on land against the same seat's on hills (9.75 at worst while planning:
    seen land against seen hills).

  `mapPieces.test.ts`:
  - `"each city piece stands on its tile, within CITY_RADIUS, exactly as tall as CITY_TOP says"`: from each geometry's
    bounding box: `min.y` ≥ −1e-6, `max.y` within 0.005 of `CITY_TOP[type]`, `max(|x|, |z|)` ≤ `CITY_RADIUS`.
  - `"the six pieces differ in height by at least 0.1"`: `CITY_TOP`'s values, sorted, step by at least `0.1 - 1e-9`
    (0.9 − 0.8 and 0.65 − 0.55 are both 0.09999999999999998 in floating point).
  - `"a tile fits its hex"`: each tile's bounding box has `max(|x|, |z|)` ≤ `HEX_SIZE`; land and water are `TILE_TOP`
    and `WATER_TOP` thick; hills peak at `HILLS_TOP` (0.005), and every vertex of theirs above `TILE_TOP + 1e-6` lies
    within 0.28 of the centre (the mounds inside the hex, as picking assumes).
  - `"a banner is BANNER_TOP tall, its flag flying FLAG_WIDTH toward screen right"`: `max.y` within 0.005 of
    `BANNER_TOP`; `max.x` and `−min.z` within 0.005 of `FLAG_WIDTH · √½` (the flag's far edge, from the pole's axis);
    `min.x` and `−max.z` no lower than −0.045 (the foot disc, 0.04 in radius).
  - `"each piece is baked once"`: `cityGeometry("techValley") === cityGeometry("techValley")`, the same for tiles and
    the banner.

  `HexMapSystem.test.ts`, on `handScene`s; `full(width, height)` has ground `tile % 3`, every fog level (2 on the first
  half of the rows; below that, 1 on even columns and 0 on odd ones), an owner on every fifth tile (`owner: (t) =>
  t % 5 === 0 ? t % 4 : -1`, which the kit keeps only in view), one city of each type (three in view, three only seen)
  and an office of each seat:
  - `"a map of any size is drawn in at most ten meshes"`: `meshCount()` ≤ 10, the same for `full(36, 25)` and
    `full(128, 80)`; the three terrain meshes' `count`s sum to `width * height`.
  - `"under 100 draw calls even where shadows draw every caster again"`: `meshCount()` + the visible meshes that cast
    shadows + 4 (the two rings, two passes each) `< MAP_DRAW_CEILING`.
  - `"a tile is an instance of its ground's mesh, in tile order, at its centre, in tileColour's colour"`: for a sample
    of tiles, the instance index is the number of earlier tiles in the same mesh; `getMatrixAt` translates to
    `(c.x, 0, c.z)`; `getColorAt(i).getHex()` equals `tileColour(...)` with the owner's colour.
  - **(Review Focus 4)** `"a tile in view is drawn in its owner's tint, on land and on hills"`: on `full(36, 25)`, tile
    10 (land, seat 2's) and tile 20 (hills, the player's): `getColorAt(i).getHex()` is
    `tileColour(g, 2, colourOf(companies[s], PLAYER_COLOUR))` with each one's ground and seat, and that company colour
    is the one its seat's banner is drawn in; tile 13 (land in view, no owner) is `C.bone`, untinted.
  - **(Review Focus 1)** `"an unexplored tile is land in the fog's colour, labelled as unexplored"`: its instance is in
    `"map:land"` coloured `STEEL`; `hitAt` over it says `"Not explored yet"`.
  - `"a city shown is an instance of its type's mesh on its tile, dimmed where only seen"`: white in view, `CITY_SEEN`
    otherwise.
  - `"a banner per office, at its slot, in its company's colour; an HQ's is larger"`: position
    `c + OFFICE_SLOTS[slot]` at y `TILE_TOP`; scale `HQ_SCALE` for an HQ, 1 for a branch; turned π about y on slots 1
    and 3, not on 0 and 2.
  - **(Review Focus 3)** `"four offices in one city stand apart"`: four banners in one city are at least 0.2 apart from
    each other and at least `CITY_RADIUS + 0.05` from the tile's centre.
  - `"hitAt names the tile under a ground point, and locate finds it again"`: for a city tile and a water tile, the hit
    for the ground point under the footing's centre has the tile, the city's name or `"Water"`, `at.y` the footing, and
    `radius` `RING_RADIUS`; `locate` of the target equals it.
  - **(Review Focus 2)** `"hitAt and locate know nothing beyond the map"`: a ground point 50 units off is null;
    `locate({ kind: "tile", tile: width * height })` and `locate({ kind: "company", seat: 0 })` are null; before any
    `show`, `hitAt` is null.
  - **(Review Focus 5)** `"the same scene again changes nothing; one of the same map keeps the layout"`, and
    `"another size is laid out anew and frees the old meshes"`: with `dispose` spied on the old terrain meshes, showing
    `full(128, 80)` after `full(36, 25)` disposes all three and `layout()` is a new object.
  - `"nothing moves, and dispose takes everything down"`: `busy()` false after every `show`; after `dispose`, `root` has
    no children and no parent.
- [ ] **Step 2: Run them.** `npx vitest run src/world/map src/world/interaction`. Expected: FAIL (no modules, no
  `setGroundPicker`).
- [ ] **Step 3: Implement,** in this order: the types (`interaction.ts`, the Task 3 part of `map.ts`), `targets.ts`
  (`` case "tile": return `tile:${target.tile}`; ``), `Interaction.ts`, `RenderLoop.ts`, `MarketSystem.ts`, then
  `mapLook.ts`, `mapWords.ts`, `mapPieces.ts`, `HexMapSystem.ts` and `MapWorld.ts`.
- [ ] **Step 4: Run them, then the checks.** Expected: PASS, with `src/world/interaction/Interaction.test.ts`,
  `src/world/core/RenderLoop.test.ts`, `src/world/market/MarketSystem.test.ts` and `src/world/targets.test.ts` passing
  unedited. Then today's career in the browser, since `Interaction`, `RenderLoop` and `MarketSystem` changed:
  `npx vite build && node scripts/office-check.mjs --no-build`. Expected: exit 0, as on d18164c (among its steps, a
  person moved by pointing, a company's card opened by clicking its building in the market, and the world taken down
  on every way out).
- [ ] **Step 5: Commit.**

  ```bash
  git add src/world/types/map.ts src/world/types/interaction.ts src/world/targets.ts src/world/interaction/Interaction.ts src/world/interaction/Interaction.ground.test.ts src/world/core/RenderLoop.ts src/world/market/MarketSystem.ts src/world/map/mapLook.ts src/world/map/mapLook.test.ts src/world/map/mapPieces.ts src/world/map/mapPieces.test.ts src/world/map/mapWords.ts src/world/map/HexMapSystem.ts src/world/map/HexMapSystem.test.ts src/world/map/MapWorld.ts
  git commit -m "world: the hex map drawn in ten instanced meshes at any size, hovered and selected through the interaction layer, in a world of its own"
  ```

### Task 4: The lab page (`map-lab.html`, `src/lab/map/`, `window.__mapLab`)

**Files:**
- Create: `src/world/map/mountMapWorld.ts`, `src/world/map/MapWorldView.tsx`, `src/ui/map/cityLabels.ts`,
  `src/lab/map/labMaps.ts`, `src/lab/map/mapLab.ts`, `src/lab/map/mapLabWords.ts`, `src/lab/map/MapLabPage.tsx`,
  `src/lab/map/main.tsx`, `src/lab/map/mapLab.css`, `map-lab.html`; tests `src/world/map/mountMapWorld.test.ts`,
  `src/ui/map/cityLabels.test.ts`, `src/lab/map/labMaps.test.ts`, `src/lab/map/mapLab.test.ts`,
  `src/lab/map/mapLabWords.test.ts`
- Modify: `vite.config.ts`

**Interfaces:**
- Consumes: Tasks 1 to 3; `createMapWorld` and `WorldUnsupportedError` (`src/world/map/MapWorld.ts`); `detectQuality`,
  `prefersReducedMotion`, `hasFinePointer` (`src/world/ui/environment.ts`); `SHELL_WORDS` (`src/world/ui/shellWords.ts`,
  test only); `StageStatus`, `StageSize` (`src/world/ui/stage.ts`); `WorldBoundary` (`src/world/ui/WorldShell.tsx`);
  `createLabelFollower` (`src/ui/labelFollow.ts`); `LABEL_FONT_PX`, `LABEL_CHAR_PX`, `LABEL_LINE_PX`, `LABEL_PAD_X`,
  `LABEL_PAD_Y`, `LabelRect` (`src/ui/marketLabels.ts`); `framesSince` (`src/lab/lab.ts`); `newGameSetup`
  (`src/ai/names.ts`); `CAREER_PITCHES` (`src/engine/index.ts`); `isCpuKind` (`src/engine/career.ts`);
  `createMapCareer`, `startYear`, `endYear`, `tileDistance`, `neighbourTiles` (`src/map`); `takeRivalTurn`,
  `takeBaselineTurn` (`src/ai/map/takeTurn.ts`); `MAP_CAREER` (`src/config.ts`); `mapLayout`, `tileCentre`, `TILE_TOP`,
  `CITY_TOP` (`src/world/map/mapLayout.ts`, no three) for `cityPoint`.
- Produces: the Task 4 part of the Shared contract.

**The mount** (`mountMapWorld.ts`) mirrors `mountWorld.ts` and `watchStage` with these differences: its stage is a
`MapStage` (`createMapStage`: a vanilla store starting at `INITIAL_MAP_STAGE`, frozen: `"starting"`, no handle, no
hover, nothing selected, size 0 × 0; `select(target)` calls `handle?.setSelected(target)` and sets `selected`; `reset()`
puts the start back); the world comes from `createMapWorld(canvas, callbacks, { quality: detectQuality(), reducedMotion:
prefersReducedMotion() })`, both names imported from `./MapWorld`; the callbacks set `hover` (only when
`hasFinePointer()`), `selected`, and the status on a lost and a restored context; there is no sound, anchor, tap channel
or debug global; scenes come from a `MapSceneSource` into `handle.setMap`, synchronously in the source's listener, and
a scene of another `runId` first calls `stage.select(null)`. Its one-map-world guard is `mountWorld.ts`'s, copied: a
module-level `liveTeardown`, and a mount while one is held warns with `mountWorld.ts`'s `SECOND_WORLD` words and takes
the held one down first. `mountWorld.ts` is not touched (A departure from the build plan, above).

**The view** (`MapWorldView.tsx`) mirrors `WorldView.tsx`: a `MapStageView` keyed by a generation that "Reload 3D view"
bumps, mounting through one `useEffect(() => mountMapWorld(...), [stage, source])`, telling `onState` through
`watchMapStage` and `onHover` through a subscription to the store's `hover`; the canvas's `aria-label` is
`MAP_WORDS.view`; `"unsupported"` shows `<div className="world-stage-note"><div role="status" className="world-note">`
with `MAP_WORDS.unavailable`; `"context-lost"` shows `world.css`'s lost card with `MAP_WORDS.lost` and the button
`MAP_WORDS.reload`. It imports `../world.css`.

**City labels** (`cityLabels.ts`, pure). A label is its city's name, 11 px monospaced: `width = name.length ×
LABEL_CHAR_PX + 2 × LABEL_PAD_X`, `height = LABEL_LINE_PX + 2 × LABEL_PAD_Y`, centred on its mark's x with its bottom on
the mark's y, key `` `city:${id}` ``. Labels are placed nearest the camera first (larger mark y; then lower id); one is
left out when it would leave the cell, touch an `avoid` rectangle or overlap a label already placed. A city with no mark
has no label.

**The lab's maps** (`labMaps.ts`).
- `labMapConfig("36x25")` is `MAP_CAREER`; `"128x80"` is `MAP_CAREER` with the grid 128 × 80 and the cities
  `{ ...cities, count: 48, bag: 8 of each type }` (the most a map can name is 10 a type).
- `labMapCareer(options)`: `createMapCareer(newGameSetup(seed, "Your Startup", "human", CAREER_PITCHES), seed, config)`;
  then `years` years, each played as `playMapCareer` plays one (`src/sim/runMap.ts`): `startYear`, every mover in
  `turnOrder` by `takeRivalTurn` for a computer seat and `takeBaselineTurn` for seat 0, `endYear`, stopping early if the
  career has an outcome. With `reveal`, a copy whose seat-0 fog is all 2: only for the drawing, after the years, so the
  bots played on their own fog.
- `labMapScene(options)` is `mapSceneFor({ state: labMapCareer(options), seed: options.seed })`.
- `hoverTiles(scene, hexes)`: in tile order, the tiles of ground 1 at least `hexes` hexes from every city of the scene
  whose six neighbours are all on the grid and of ground 1.
- `mapLabOptionsFromQuery(query)` reads numbers as the office lab's `readCount` does (`src/lab/labScene.ts`): `seed`
  and `years` are digits only, and above the top (`0xffffffff`, 48) they are the top; anything else given is 0; left
  out, the default (seed 1, years 0). `size` is exactly `"36x25"` or `"128x80"`, else the default `"36x25"`.
  `reveal=1` reveals; `panel=0` closes the controls.

**The lab** (`mapLab.ts`) mirrors `src/lab/lab.ts`: the same store, `when`, `ready`, `framesSince` samples,
`"off"` and `"failed"`, `mount` and `unmount`. Its state is
`{ options, scene, error: string | null, panelOpen, shown, status, hovered: InteractableHit | null }`; `source` hands
out `state.scene`. `load(partial)`: the same options again do nothing; otherwise `build` makes the scene and the
source's listeners are told before `load` returns (so the world is framed on the new map within the same call, as
Task 5's run 5 reads it), and when `build` throws, the scene and options shown stay and `error` says
`MAP_LAB_WORDS.cannotDraw(seed)`. `hover(hit)` keeps the
view's hover; `api.hovered()` is its tile when it is a tile, else null. `api.project(tile)` asks the live handle for
`{ kind: "tile", tile }`. `api.cityPoint(id)`: for city `id` of the scene shown, `handle.projectPoint({ x: c.x, y:
TILE_TOP + CITY_TOP[type] / 2, z: c.z })` with `c = tileCentre(mapLayout(width, height), tile)`; null without a live
handle or such a city. `api.hoverTiles(hexes)` is `hoverTiles(state.scene, hexes)`. `handle()` gives the live handle
(for the labels), `stats()` the live or last world's `MapWorldStats` (0, `"low"` and false before one) with `status`
and `framesLastSecond`.

**The page.** `MapLabPage.tsx` lays out `OfficeLab.tsx`'s page with `lab.css`'s classes: in `.lab-view-box`, the view
(`lazy(() => import("../../world/map/MapWorldView"))` inside `WorldBoundary`, whose fallback and Suspense placeholder
say `MAP_WORDS.unavailable` and `MAP_WORDS.opening`), and over it, while the status is `"running"`, a layer of city
labels (`aria-hidden`, no pointer events), placed with `placeCityLabels` after every frame the world draws and on the
next animation frame after a resize, as `CareerOffice.tsx` places the market's (lines 216 to 262), avoiding the
`.lab-toggle` button. The controls: seed, map size, years played, "Show the whole map", a "Whole map" button
(`resetCamera`), "Show the 3D view", the figures every 250 ms (`mapFigureLines`), the pointer's line and the error line.
`mapLab.css` sizes `.map-lab-label` as the label maths assumes (11 px monospaced, line 14 px, padding 3 px and 6 px).
`main.tsx` imports `../lab.css` and `./mapLab.css`, declares `Window.__mapLab?: MapLabApi`, makes the lab with
`createMapLab(window.location.search, () => performance.now())` (as `src/lab/main.tsx` does: a bare `performance.now`
throws "Illegal invocation" when called), sets `window.__mapLab = lab.api` and renders
`<StrictMode><MapLabPage lab={lab} /></StrictMode>`. `map-lab.html` is `office-lab.html` titled "Map lab", loading
`/src/lab/map/main.tsx`. `vite.config.ts`'s inputs gain `mapLab: 'map-lab.html'`.

**The words** (`mapLabWords.ts`): `MAP_LAB_WORDS` (title "Map lab"; intro "A map career's map, drawn from a seed.
Nothing here is saved and nothing reaches the game."; "Controls", "Hide controls", "Seed", "Map size", "Years played",
"Show the whole map", "Whole map", "Show the 3D view", "Figures", "Pointer", "The 3D view is switched off.",
``cannotDraw: (seed) => `No map could be drawn for seed ${seed}.` ``), `mapFigureLines(stats)` and `pointerLine(hit)`:
- `mapFigureLines(stats)`, one line each: the view's status in the office lab's words (`"View: running"`,
  `"View: switched off"`, …, as `src/lab/labWords.ts` writes them), `"Quality: high, shadows on"` (or `low`, `off`),
  `"Draw calls: 17"`, `"Triangles: 123,456"`, `"Tiles: 10,240"`, `"Frames in the last second: 0"`.
- `pointerLine(hit)`: `"Pointer: Open land, tile 412"` for a tile, `"Pointer: none"` for nothing.

- [ ] **Step 1: Write the tests.**
  - `mountMapWorld.test.ts`, with the fakes of `src/world/mountWorld.test.ts` (lines 1 to 240: the hoisted fake handle,
    the fake `WorldUnsupportedError` class, `vi.mock` of the world module and `../ui/environment`, the observer and
    document stubs), the world module here being `./MapWorld`: `vi.mock("./MapWorld", () => ({ createMapWorld:
    fakes.createMapWorld, WorldUnsupportedError: fakes.WorldUnsupportedError }))`, the fake handle a `MapWorldHandle`'s
    methods:
    - `"feeds the world its first map, and every later one within the source's own call; the same map again is no
      change"`: `setMap` has been called before the fake source's `set` returns.
    - `"a map of another run clears the selection"`: `setSelected(null)` is called on the handle.
    - `"a device without WebGL 2 is unsupported, with nothing to take down"`: `createMapWorld` throws the fake
      `WorldUnsupportedError`; status `"unsupported"`, no `console.error`; the teardown resets the stage.
    - `"the teardown leaves no observer or listener and the stage at its start; a second call does nothing"`.
    - `"the pointer's hover reaches the stage only with a fine pointer"`.
    - **(Review Focus 5)** `"only one map view lives at a time: a second mount takes down the first"`: two
      `mountMapWorld` calls without a teardown between: the first handle's `dispose` ran before the second
      `createMapWorld`, `console.warn` once with `mountWorld.ts`'s words, and the first teardown, called late, leaves
      the second world up.
    - `"the reload button reads as the office's"`: `MAP_WORDS.reload === SHELL_WORDS.reload` and both are
      `"Reload 3D view"`.
  - `cityLabels.test.ts`: `"a city with no mark has no label"`; `"a label is the city's name, centred over its mark"`
    (exact `left`, `top`, `width` from the formula); `"labels nearer the camera are placed first, and one that would
    overlap is left out"`; `"no label leaves the cell or sits under what covers it"`.
  - `labMaps.test.ts` (`60_000` for the 128 × 80 tests):
    - `"the lab's first map is the career's opening, through the player's fog"`: `labMapScene(MAP_LAB_DEFAULTS)` is
      `sameMapScene` with `mapSceneFor({ state: createMapCareer(newGameSetup(1, "Your Startup", "human",
      CAREER_PITCHES), 1, MAP_CAREER), seed: 1 })`.
    - `"the large map is 128 x 80 with 48 cities, 8 of each type"`: with `reveal`, `scene.cities` has 48 entries.
    - `"reveal shows every city, office and tile in view"`: `fog` all 2; `cities` and `offices` as long as the state's.
    - `"years are played by the bots, and the same options give the same map"`: `years: 10` gives `turn` 11; two calls
      are `sameMapScene`.
    - `"hover tiles are land, clear of every city, with land all round"`: each tile and its six neighbours have ground
      1, and each is at least `hexes` from every city.
    - `"the address gives the options, as the office lab reads its numbers"`:
      `"?seed=9&size=128x80&years=3&reveal=1&panel=0"` gives all five; `""` gives `MAP_LAB_DEFAULTS` with the panel
      open; `"?size=9x9&years=99&seed=-4"` gives size `"36x25"`, years 48 (above the top) and seed 0 (not digits);
      `"?seed=99999999999&years=1.5"` gives seed `0xffffffff` and years 0.
  - `mapLab.test.ts`, with a fake handle cast `as unknown as MapWorldHandle` (as `lab.test.ts` does) and a fake `build`:
    - `"ready resolves once the view runs, or says it cannot"`.
    - `"load shows the new map and tells the source's listeners before it returns; the same options again do
      nothing"`.
    - `"a map that cannot be drawn keeps the one shown and says why"`: a `build` that throws for seed 13.
    - `"hovered is the tile the view last said, and project asks the live world for that tile"`.
    - `"cityPoint asks the live world for the middle of the city's piece"`: with a `handScene` 9 × 9 holding a power
      town at (4, 4) as the scene, `cityPoint(0)` hands `projectPoint` `(c.x, TILE_TOP + 0.65 / 2, c.z)` and returns
      its answer; an unknown id, or no live handle, gives null.
    - `"the figures are 0 before any world, and a world's once it runs"`: `quality` and `shadows` included.
    - `"mount and unmount resolve once the view is up, and down"`.
  - `mapLabWords.test.ts`, as `src/lab/labWords.test.ts` tests the office lab's words:
    - `"has a plain word for everything, and no word twice"`.
    - `"writes the world's figures, one to a line"`: from a stats object (`quality` "high", `shadows` true, 17 draw
      calls, 123,456 triangles, 10,240 tiles, 0 frames), exactly the six lines above; with `shadows` false,
      `"Quality: high, shadows off"`; with `quality` "low", `"Quality: low, shadows off"`.
    - `"says in words how the view stands"`: each of the six statuses, in the office lab's words.
    - `"names what the pointer is over"`: a tile hit labelled "Open land" for tile 412 gives `"Pointer: Open land,
      tile 412"`; null gives `"Pointer: none"`.
- [ ] **Step 2: Run them.** `npx vitest run src/world/map src/ui/map src/lab/map`. Expected: FAIL (no modules).
- [ ] **Step 3: Implement.** `src/world/mountWorld.ts` and its test stay as they are.
- [ ] **Step 4: Run them, then the checks.** Expected: PASS. Then `npx vite build`: it builds `dist/map-lab.html`. A new
  build input can move what goes in which chunk, so run today's career in the browser again:
  `node scripts/office-check.mjs --no-build`. Expected: exit 0 (its step 1 also checks that the race loads no script
  holding three's renderer).
- [ ] **Step 5: Look at it once.** Start `npx vite --port 4184 --strictPort` in the background, open
  `http://localhost:4184/map-lab.html?reveal=1&years=10&panel=0` at 1280 × 800 with a short Playwright script
  (`chromium.launch()`; a context given `addInitScript(() => Object.defineProperty(Navigator.prototype,
  "hardwareConcurrency", { get: () => 8 }))`, so the world runs on "high" as on a desktop, not on the "low" that the
  four cores headless Chromium reports here would give; `page.goto`; `waitForFunction(() =>
  window.__mapLab?.stats().status === "running")`; wait two seconds; print `window.__mapLab.stats()` and every console
  error or warning; take a screenshot outside the repository), then kill the server. Expected: `tiles` 900, `quality`
  "high", `shadows` true, draw calls under 100, no console error, and in the screenshot pale land, blue water, sage
  hills, tinted tiles, six kinds of city with their shadows, banners and labels. Fix anything else here.
- [ ] **Step 6: Commit.**

  ```bash
  git add src/world/map/mountMapWorld.ts src/world/map/mountMapWorld.test.ts src/world/map/MapWorldView.tsx src/ui/map/cityLabels.ts src/ui/map/cityLabels.test.ts src/lab/map/labMaps.ts src/lab/map/labMaps.test.ts src/lab/map/mapLab.ts src/lab/map/mapLab.test.ts src/lab/map/mapLabWords.ts src/lab/map/mapLabWords.test.ts src/lab/map/MapLabPage.tsx src/lab/map/main.tsx src/lab/map/mapLab.css map-lab.html vite.config.ts
  git commit -m "lab: map-lab.html draws any seed's map at 36x25 or 128x80, with city labels and window.__mapLab for the browser check"
  ```

### Task 5: The browser check (`scripts/map-check.mjs`)

**Files:**
- Create: `scripts/map-check.mjs`
- Modify: `README.md` (a row for the check under `world-check.mjs`'s; in Structure, `lab/` names the map lab and
  `world/` the map career's hex map)

**Interfaces:**
- Consumes: `window.__mapLab` (Task 4) on `/map-lab.html`; the words `"Reload 3D view"` and
  `"The 3D map cannot be shown on this device."`.
- Produces: `node scripts/map-check.mjs [--shots <dir>] [--json <file>] [--no-build]`, exit 0 when every check passes, 1
  otherwise.

It mirrors `scripts/world-check.mjs`: its argument handling, build, server (port **4183**, `vite preview
--strictPort`, refused when the port answers, killed on every way out), `watchConsole` (any console error or warning
but the "GPU stall due to ReadPixels" line, and any page error, fails), `framesInSecondQuietSecond`, the lost context,
the run without WebGL and the twenty mounts, with `window.__mapLab` for `window.__officeLab`, a page opened with
`waitForFunction(() => window.__mapLab !== undefined)` then `window.__mapLab.ready`, and every context at
1280 × 800.

**The quality.** Headless Chromium here reports four cores, which `detectQuality` takes for "low": no shadow pass,
while the owner's desktop draws one. So every context is given the quality with an init script,
`context.addInitScript((cores) => Object.defineProperty(Navigator.prototype, "hardwareConcurrency", { get: () => cores
}), n)`: 8 cores, so "high", for every run but run 2, and 4, so "low", for run 2. Run 2 draws frames for many seconds
while the pointer moves, and on "high" the quality governor may shed the shadows partway through (at a device pixel
ratio of 1 they are its first rung), which would move the draw calls it compares; where the pointer lands does not
depend on the quality. A page's `stats()` tells `quality` and `shadows`, and every row prints both. The runs:

1. **Each size revealed:** `?seed=1&size=S&years=10&reveal=1&panel=0` for `36x25` and `128x80`: status `"running"`;
   `quality` `"high"` and `shadows` true; `tiles` is 900 or 10,240; no frame in the second quiet second; draw calls
   above 0 and at most 17 (ten meshes, and the seven that cast drawn again in the shadow pass; nothing is hovered, so
   no ring); screenshot `map-S-revealed-1280x800.png`.
2. **Hover at 20 points on each size,** on a fresh revealed page of that size at "low". The canvas's box from
   `page.locator("canvas").boundingBox()`, the toggle's from `.lab-toggle`. Candidates are `__mapLab.hoverTiles(3)`,
   taken evenly through the list, kept when the tile's `project` (and, for an edge point, its right-hand neighbour
   `tile + 1`'s) lies at least 24 px inside the canvas and off the toggle. At 36 × 25: ten tile centres, and ten points
   40% of the way from a tile's centre to its right-hand neighbour's, each expecting the tile itself. At 128 × 80:
   twenty centres. For each: `page.mouse.move(left + x, top + y)`, then wait up to 2 s for `__mapLab.hovered()` to be
   the expected tile; record what it was. Fewer than 20 points found is a failure. **Then every city on the canvas:**
   for each city of the scene whose `__mapLab.cityPoint(id)` lies at least 24 px inside the canvas and off the toggle,
   the same move and wait, expecting the city's tile (the middle of its piece: picking above the land's top, which the
   tile points, three hexes from any city, never reach); at least ten cities on each size, and every one tried picks
   its tile. Then, at
   36 × 25: after the second quiet second, the draw calls are the quiet ones before the hovering plus 2 (the hover
   ring's two passes), and no frame is drawn in the second quiet second.
3. **Each size at the start:** `?seed=1&size=S&years=0&panel=0`, the player's fog as the game opens: quiet; `quality`
   `"high"`, `shadows` true and draw calls at most 17; screenshot `map-S-start-1280x800.png`.
4. **Reduced motion:** the 36 × 25 revealed map in a `reducedMotion: "reduce"` context: no frame in the second quiet
   second.
5. **Another map in a live page:** on the 36 × 25 revealed page, after the quiet seconds note `geometries` and
   `textures`; `load({ size: "128x80" })`, quiet, `tiles` 10,240 and draw calls below 100; `load({ size: "36x25" })`,
   quiet: `tiles` 900, and `geometries` and `textures` as noted. **Framed whole at once:** in the same
   `page.evaluate` as each `load()`, before any frame, `project()` of the four corner tiles (0, w − 1, (h − 1) · w and
   w · h − 1) lies inside the canvas (`0 ≤ x ≤ clientWidth`, `0 ≤ y ≤ clientHeight`), and corners w − 1 and
   (h − 1) · w, the map's right and left points, are more than half the canvas's width apart. A map left at the old
   framing, or gliding to the new one, fails one or the other: 128 × 80 at 36 × 25's framing runs off the canvas, and
   36 × 25 at 128 × 80's spans about a quarter of it.
6. **Lost context,** on a fresh 36 × 25 revealed page: `loseContext()`, status `"context-lost"`, click the button named
   `"Reload 3D view"`, status `"running"` with `tiles` 900 and `framesDrawn` above 0, console clean.
7. **Without WebGL** (`--disable-3d-apis`): status `"unsupported"`, the text "The 3D map cannot be shown on this device."
   visible, no page error.
8. **Twenty mounts:** as `world-check.mjs`'s: `geometries` and `textures` the same after the first and the last unmount,
   then `"running"` with `tiles` 900.

Screenshots go to a fresh temporary folder (printed), and with `--shots <dir>` again at device scale 2. It prints one row
per map run (size, shown, quality, shadows, draw calls, triangles, tiles, frames in the quiet second, hover hits out of
20, cities hovered out of those tried, screenshot), then one line for each of runs 5 to 8, then every failure, and
exits 1 if there is any.

- [ ] **Step 1: Write `scripts/map-check.mjs`** as above.
- [ ] **Step 2: Run it.** `node scripts/map-check.mjs --shots <a folder outside the repository>`. Expected: exit 0;
  runs 1 and 3 on "high" with shadows, at most 17 draw calls on both sizes; 20 of 20 hover points and every city tried
  on each size; 0 frames in every quiet second; each new map framed whole in the call that loads it; the reload brings
  the map back; no console error; four screenshots at 1280 × 800. A failure here is fixed in the module that causes it,
  with its own test where a node test can show it; stage each module fixed and its test by path in this task's commit,
  beside the two files below.
- [ ] **Step 3: Look at the screenshots** against the look in "Decisions the build plan leaves open", item 6: land,
  water, hills and fog told apart at a glance; the six city pieces told apart; banners in four colours; the player's
  tiles and the rivals' in their colours; labels only on cities on the canvas; the cities' shadows, which fall across
  neighbouring tiles, leave whose tile is whose readable, and show no striped shadow acne at 128 × 80, where the 2048²
  shadow map spans about 131 units (0.064 a texel, coarser than the light's 0.035 normal bias). Note anything that
  does not read, and say so in the report.
- [ ] **Step 4: Update `README.md`** (the row: `node scripts/map-check.mjs [--no-build] [--shots <dir>] [--json
  <file>]` "Builds the app and checks the map on the map lab page: draw calls at both sizes with shadows, hover,
  rest, another map in a live page, a lost context."), run the checks, and commit.

  ```bash
  git add scripts/map-check.mjs README.md
  git commit -m "scripts: map-check.mjs, the map's browser check: draw calls at both sizes with shadows, hover at 20 points and on every city, rest, a lost context and screenshots"
  ```

## Done when

`node scripts/map-check.mjs` passes:

- Maps of 36 × 25 and 128 × 80 each draw in under 100 draw calls.
- Hover picks the right tile at 20 sampled points.
- No frame is drawn in the second of two quiet seconds.
- A lost graphics context comes back through "Reload 3D view".
- There are no console errors.
- It writes screenshots at 1280 × 800.

And, run in this order with each output kept for the owner:

```bash
npx tsc -b && npx eslint . --max-warnings=0 && npm test
git diff --stat --diff-filter=a b0d38b0 -- ':(glob)src/**/*.test.ts'
diff <(npm run -s sim | sed -E 's/ +[0-9]+\.[0-9]s/ Xs/g') \
     <(sed -E 's/ +[0-9]+\.[0-9]s/ Xs/g' docs/superpowers/plans/2026-11-30-map-career-phase-1-baseline/sim.txt)
diff <(npm run -s sim:career | sed -E 's/ +[0-9]+\.[0-9]s/ Xs/g') \
     <(sed -E 's/ +[0-9]+\.[0-9]s/ Xs/g' docs/superpowers/plans/2026-11-30-map-career-phase-1-baseline/sim-career.txt)
node scripts/map-check.mjs --shots <a folder outside the repository>
node scripts/office-check.mjs --no-build
node scripts/world-check.mjs --no-build
node scripts/career-check.mjs --no-build
```

Expected: no type errors and no lint output; every test passes, both golden tests included; the `git diff` and the two
`diff`s print nothing; `map-check.mjs` passes as above, its runs 1 and 3 on "high" with shadows; `office-check.mjs`
(today's career's 3D office and market in the browser, pointer included), `world-check.mjs` and `career-check.mjs`
exit 0.
