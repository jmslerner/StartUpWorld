#!/usr/bin/env node
/**
 * The browser checks of the 3D map: builds the app, serves `dist` with `vite preview`, and drives the map lab page
 * (`/map-lab.html`) in headless Chromium through `window.__mapLab`. All at 1280x800.
 *
 *   node scripts/map-check.mjs [--shots <dir>] [--json <file>] [--no-build]
 *
 * Runs, for each of the two map sizes (36 x 25 and 128 x 80):
 *   1. the map revealed, on "high" quality with shadows: draw calls, no frame in the second quiet second, a screenshot;
 *   2. hover at 20 points, and on the middle of every city on the canvas, on "low" quality (see QUALITY below);
 *   3. the map as the game opens (the player's fog): the same measures, a screenshot.
 * Then once: reduced motion; another map in a live page, framed whole in the call that loads it; a lost graphics
 * context brought back through "Reload 3D view"; the page without WebGL; twenty mounts.
 *
 * `--shots <dir>` also saves the screenshots at device scale 2 into <dir>. `--json <file>` writes the measurements.
 * `--no-build` serves the `dist` that is there. Exits with 1 when any check fails. Not part of `npm test`: it needs a
 * browser and takes minutes.
 */
import { spawn, spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { connect } from "node:net";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);
const { chromium } = require("playwright");

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const PORT = 4183;
const BASE = `http://localhost:${PORT}`;
const PAGE = "/map-lab.html";

/** The one console message allowed: headless Chromium's software renderer logs it whenever the world draws. */
const ALLOWED_CONSOLE = /GPU stall due to ReadPixels/;
const VIEWPORT = { width: 1280, height: 800 };
const SIZES = ["36x25", "128x80"];
const TILES = { "36x25": 900, "128x80": 10240 };
/** The most draw calls a quiet map takes: eleven meshes, and the eight that cast drawn again in the shadow pass. */
const DRAW_CALLS_MOST = 19;
/** The phase's ceiling for a map's draw calls (MAP_DRAW_CEILING). */
const DRAW_CALLS_CEILING = 100;
/**
 * `detectQuality` reads `navigator.hardwareConcurrency`: headless Chromium here reports four, which is "low" (no shadow
 * pass), while a desktop with more cores gets "high". Every context is given its cores. Run 2 stays on "low": it draws
 * frames for many seconds while the pointer moves, and on "high" the quality governor may shed the shadows partway
 * through (they are its first rung at a device pixel ratio of 1), which would move the draw calls it compares.
 */
const CORES = { high: 8, low: 4 };
/** How close to the canvas's edge a point may be and still be tried, in px. */
const INSET = 24;
const HOVER_POINTS = 20;
const HOVER_WAIT_MS = 2000;
const CITIES_LEAST = 10;
/** The words the map shows (src/world/map/mapWords.ts). */
const UNAVAILABLE = "The 3D map cannot be shown on this device.";
const RELOAD = "Reload 3D view";

// ---------------------------------------------------------------------------------------------------------------
// Arguments

const argValue = (name) => {
  const at = process.argv.indexOf(name);
  if (at === -1) return null;
  const value = process.argv[at + 1];
  if (value === undefined || value.startsWith("--")) {
    console.error(`${name} needs a value`);
    process.exit(2);
  }
  return resolve(value);
};
const shotsDir = argValue("--shots");
const jsonFile = argValue("--json");
const build = !process.argv.includes("--no-build");

/** The lab's query for a map: `years=10&reveal=1` is the map revealed, `years=0` the player's fog as the game opens. */
const query = (size, revealed) => `?seed=1&size=${size}&years=${revealed ? 10 : 0}${revealed ? "&reveal=1" : ""}&panel=0`;

// ---------------------------------------------------------------------------------------------------------------
// The server, killed on every way out

let server = null;
const stopServer = () => {
  if (!server || server.exitCode !== null || server.signalCode !== null) return;
  try {
    process.kill(-server.pid, "SIGTERM");
  } catch {
    try {
      server.kill("SIGTERM");
    } catch {
      // Already gone.
    }
  }
};
process.on("exit", stopServer);
for (const signal of ["SIGINT", "SIGTERM", "SIGHUP"]) {
  process.on(signal, () => {
    stopServer();
    process.exit(130);
  });
}
process.on("uncaughtException", (error) => {
  console.error(error);
  stopServer();
  process.exit(1);
});
process.on("unhandledRejection", (error) => {
  console.error(error);
  stopServer();
  process.exit(1);
});

/** Whether something already listens on `port` at `host`. */
const answers = (host, port) =>
  new Promise((done) => {
    const socket = connect({ host, port });
    socket.setTimeout(1000);
    socket.once("connect", () => {
      socket.destroy();
      done(true);
    });
    socket.once("timeout", () => {
      socket.destroy();
      done(false);
    });
    socket.once("error", () => done(false));
  });

const startServer = async () => {
  // vite gives up on a taken port (--strictPort), but whatever holds it would still answer the polling below.
  for (const host of ["127.0.0.1", "::1"]) {
    if (await answers(host, PORT)) throw new Error(`port ${PORT} is already in use (on ${host}): stop whatever holds it and run again`);
  }
  server = spawn("npx", ["vite", "preview", "--port", String(PORT), "--strictPort"], {
    cwd: ROOT,
    detached: true,
    stdio: ["ignore", "pipe", "pipe"],
  });
  let output = "";
  server.stdout.on("data", (chunk) => (output += chunk));
  server.stderr.on("data", (chunk) => (output += chunk));
  const until = Date.now() + 30000;
  while (Date.now() < until) {
    if (server.exitCode !== null) throw new Error(`vite preview exited:\n${output}`);
    // Only once vite says where it serves is an answer on the port vite's own.
    if (!output.includes("Local:")) {
      await new Promise((done) => setTimeout(done, 200));
      continue;
    }
    try {
      const response = await fetch(`${BASE}${PAGE}`);
      if (response.ok) return;
    } catch {
      // Not listening yet.
    }
    await new Promise((done) => setTimeout(done, 200));
  }
  throw new Error(`vite preview did not answer on port ${PORT}:\n${output}`);
};

// ---------------------------------------------------------------------------------------------------------------
// Checks

const failures = [];
const check = (ok, what) => {
  if (!ok) failures.push(what);
  return ok;
};

/** Every console error and warning, and every page error, but the allowed message. */
const watchConsole = (page) => {
  const bad = [];
  page.on("console", (message) => {
    const type = message.type();
    if ((type === "error" || type === "warning") && !ALLOWED_CONSOLE.test(message.text())) bad.push(`${type}: ${message.text()}`);
  });
  page.on("pageerror", (error) => bad.push(`page error: ${error.message}`));
  return bad;
};

/** A context at 1280x800 whose page reports `cores` processor cores, so the world takes the quality they mean. */
const newContext = (browser, cores, extra = {}) =>
  browser.newContext({ viewport: VIEWPORT, ...extra }).then(async (context) => {
    await context.addInitScript((n) => Object.defineProperty(Navigator.prototype, "hardwareConcurrency", { get: () => n }), cores);
    return context;
  });

const open = async (context, search) => {
  const page = await context.newPage();
  const bad = watchConsole(page);
  await page.goto(`${BASE}${PAGE}${search}`);
  await page.waitForFunction(() => window.__mapLab !== undefined);
  await page.evaluate(() => window.__mapLab.ready);
  return { page, bad };
};

const stats = (page) => page.evaluate(() => window.__mapLab.stats());

/** Frames drawn in the second of the next two seconds. */
const framesInSecondQuietSecond = (page) =>
  page.evaluate(
    () =>
      new Promise((done) => {
        const lab = window.__mapLab;
        setTimeout(() => {
          const from = lab.stats().framesDrawn;
          setTimeout(() => done(lab.stats().framesDrawn - from), 1000);
        }, 1000);
      })
  );

/** `count` entries of `list` taken evenly through it. */
const evenly = (list, count) => Array.from({ length: Math.min(count, list.length) }, (_, i) => list[Math.floor(((i + 0.5) * list.length) / count)]);

/** The figures every map row shows, read from a page that has come to rest. */
const measure = async (page, row, label) => {
  row.quietFrames = await framesInSecondQuietSecond(page);
  check(row.quietFrames === 0, `${label}: ${row.quietFrames} frames drawn in the second quiet second`);
  const still = await stats(page);
  Object.assign(row, { status: still.status, quality: still.quality, shadows: still.shadows, drawCalls: still.drawCalls, triangles: still.triangles, tiles: still.tiles });
  check(still.status === "running", `${label}: status ${still.status}, not running`);
  return still;
};

/** What a map at rest on "high" has to be: shadows on, between 1 and 19 draw calls, every tile drawn. */
const checkHigh = (still, size, label) => {
  check(still.quality === "high" && still.shadows === true, `${label}: quality ${still.quality}, shadows ${still.shadows}, not high with shadows`);
  check(still.tiles === TILES[size], `${label}: ${still.tiles} tiles, not ${TILES[size]}`);
  check(still.drawCalls > 0 && still.drawCalls <= DRAW_CALLS_MOST, `${label}: ${still.drawCalls} draw calls, not 1 to ${DRAW_CALLS_MOST}`);
  check(still.drawCalls < DRAW_CALLS_CEILING, `${label}: ${still.drawCalls} draw calls, not under ${DRAW_CALLS_CEILING}`);
};

/** Run 1 and run 3: the map at rest on "high", and a screenshot of it (at scale 2 too with --shots). */
const restingRun = async (browser, size, revealed, reportShots) => {
  const name = revealed ? "revealed" : "start";
  const label = `${size} ${name}`;
  const file = `map-${size}-${name}-${VIEWPORT.width}x${VIEWPORT.height}.png`;
  const row = { size, shown: name, screenshot: file };
  const context = await newContext(browser, CORES.high);
  try {
    const { page, bad } = await open(context, query(size, revealed));
    checkHigh(await measure(page, row, label), size, label);
    await page.screenshot({ path: join(reportShots, file) });
    check(bad.length === 0, `${label}: console: ${bad.join(" | ")}`);
    row.console = bad;
  } finally {
    await context.close();
  }
  if (shotsDir) {
    const sharp = await newContext(browser, CORES.high, { deviceScaleFactor: 2 });
    try {
      const { page, bad } = await open(sharp, query(size, revealed));
      const quiet = await framesInSecondQuietSecond(page);
      check(quiet === 0, `${label}, scale 2: ${quiet} frames drawn in the second quiet second`);
      await page.screenshot({ path: join(shotsDir, file) });
      check(bad.length === 0, `${label}, scale 2: console: ${bad.join(" | ")}`);
    } finally {
      await sharp.close();
    }
  }
  return row;
};

/** Move the pointer to a canvas point and wait for the tile `expected` to be reported. Says what was reported. */
const hoverAt = async (page, canvas, point, expected) => {
  await page.mouse.move(canvas.x + point.x, canvas.y + point.y);
  try {
    await page.waitForFunction((tile) => window.__mapLab.hovered() === tile, expected, { timeout: HOVER_WAIT_MS });
    return { ok: true, got: expected };
  } catch {
    return { ok: false, got: await page.evaluate(() => window.__mapLab.hovered()) };
  }
};

/** Run 2: hover at 20 points, then on every city on the canvas. At 36 x 25 also what it costs to rest with the ring up. */
const hoverRun = async (browser, size) => {
  const label = `${size} hover`;
  const row = { size, shown: "hover" };
  const context = await newContext(browser, CORES.low);
  try {
    const { page, bad } = await open(context, query(size, true));
    const before = await measure(page, row, label);
    check(before.quality === "low", `${label}: quality ${before.quality}, not low`);
    check(before.tiles === TILES[size], `${label}: ${before.tiles} tiles, not ${TILES[size]}`);

    const canvas = await page.locator("canvas").boundingBox();
    const toggle = await page.locator(".lab-toggle").first().boundingBox().catch(() => null);
    check(canvas !== null, `${label}: no canvas box`);
    if (canvas === null) return row;
    // The toggle's box in the canvas's own pixels.
    const off = toggle === null ? null : { x0: toggle.x - canvas.x, y0: toggle.y - canvas.y, x1: toggle.x + toggle.width - canvas.x, y1: toggle.y + toggle.height - canvas.y };
    const usable = (p) =>
      p !== null && p.x >= INSET && p.x <= canvas.width - INSET && p.y >= INSET && p.y <= canvas.height - INSET &&
      !(off !== null && p.x >= off.x0 && p.x <= off.x1 && p.y >= off.y0 && p.y <= off.y1);

    const { width, project, cities } = await page.evaluate(() => {
      const lab = window.__mapLab;
      const tiles = lab.hoverTiles(3);
      return {
        width: lab.scene().width,
        project: tiles.map((tile) => ({ tile, at: lab.project(tile), right: lab.project(tile + 1) })),
        cities: lab.scene().cities.map((city) => ({ id: city.id, tile: city.tile, at: lab.cityPoint(city.id) })),
      };
    });

    // The points: each with the tile it has to pick.
    const centres = project.filter((each) => usable(each.at));
    const points = [];
    if (size === "36x25") {
      const chosen = evenly(centres, 10);
      for (const each of chosen) points.push({ kind: "centre", tile: each.tile, at: each.at });
      const edges = centres.filter((each) => each.tile % width < width - 1 && usable(each.right) && !chosen.includes(each));
      for (const each of evenly(edges, 10)) {
        points.push({ kind: "edge", tile: each.tile, at: { x: each.at.x + 0.4 * (each.right.x - each.at.x), y: each.at.y + 0.4 * (each.right.y - each.at.y) } });
      }
    } else {
      for (const each of evenly(centres, HOVER_POINTS)) points.push({ kind: "centre", tile: each.tile, at: each.at });
    }
    check(points.length === HOVER_POINTS, `${label}: ${points.length} hover points found, not ${HOVER_POINTS}`);
    const misses = [];
    row.hoverHits = 0;
    for (const point of points) {
      const result = await hoverAt(page, canvas, point.at, point.tile);
      if (result.ok) row.hoverHits++;
      else misses.push(`${point.kind} of tile ${point.tile} gave ${result.got}`);
    }
    check(misses.length === 0, `${label}: ${row.hoverHits} of ${points.length} points picked their tile (${misses.join("; ")})`);

    // The middle of every city piece on the canvas picks its city's tile.
    const tried = cities.filter((city) => usable(city.at));
    const wrong = [];
    row.citiesTried = tried.length;
    row.citiesHovered = 0;
    for (const city of tried) {
      const result = await hoverAt(page, canvas, city.at, city.tile);
      if (result.ok) row.citiesHovered++;
      else wrong.push(`city ${city.id} (tile ${city.tile}) gave ${result.got}`);
    }
    check(tried.length >= CITIES_LEAST, `${label}: only ${tried.length} cities on the canvas, fewer than ${CITIES_LEAST}`);
    check(wrong.length === 0, `${label}: ${row.citiesHovered} of ${tried.length} cities picked their tile (${wrong.join("; ")})`);

    if (size === "36x25") {
      // The pointer stays on the last city: its ring is two more passes (the ring and the pass that draws it again).
      const quiet = await framesInSecondQuietSecond(page);
      check(quiet === 0, `${label}: ${quiet} frames drawn in the second quiet second after the pointer stopped`);
      const after = await stats(page);
      row.drawCallsAfter = after.drawCalls;
      check(after.drawCalls === before.drawCalls + 2, `${label}: ${after.drawCalls} draw calls with the ring up, not ${before.drawCalls} + 2`);
    }
    check(bad.length === 0, `${label}: console: ${bad.join(" | ")}`);
    row.console = bad;
  } finally {
    await context.close();
  }
  return row;
};

/** Run 4: the 36 x 25 revealed map with reduced motion. */
const reducedRun = async (browser) => {
  const label = "reduced motion";
  const context = await newContext(browser, CORES.high, { reducedMotion: "reduce" });
  try {
    const { page, bad } = await open(context, query("36x25", true));
    const quiet = await framesInSecondQuietSecond(page);
    check(quiet === 0, `${label}: ${quiet} frames drawn in the second quiet second`);
    const still = await stats(page);
    check(still.status === "running" && still.tiles === 900, `${label}: status ${still.status} with ${still.tiles} tiles`);
    check(bad.length === 0, `${label}: console: ${bad.join(" | ")}`);
    return { quietFrames: quiet, drawCalls: still.drawCalls, console: bad };
  } finally {
    await context.close();
  }
};

/**
 * Load another map in the page and, in the same call and before any frame, read where the four corner tiles are
 * drawn: all on the canvas, and the map's right and left points more than half its width apart.
 */
const loadFramed = (page, size) =>
  page.evaluate((size) => {
    const lab = window.__mapLab;
    lab.load({ size });
    const { width, height } = lab.scene();
    const canvas = document.querySelector("canvas");
    const corners = [0, width - 1, (height - 1) * width, width * height - 1].map((tile) => lab.project(tile));
    return { corners, clientWidth: canvas.clientWidth, clientHeight: canvas.clientHeight };
  }, size);

/** Run 5: another map in a live page, framed whole at once, and nothing left behind when the first comes back. */
const anotherMap = async (browser) => {
  const label = "another map in a live page";
  const context = await newContext(browser, CORES.high);
  try {
    const { page, bad } = await open(context, query("36x25", true));
    const first = await measure(page, {}, `${label}, 36x25`);
    const result = { geometries: first.geometries, textures: first.textures };

    const step = async (size) => {
      const stage = `${label}, ${size}`;
      const framesBefore = (await stats(page)).framesDrawn;
      const { corners, clientWidth, clientHeight } = await loadFramed(page, size);
      const onCanvas = corners.every((p) => p !== null && p.x >= 0 && p.x <= clientWidth && p.y >= 0 && p.y <= clientHeight);
      check(onCanvas, `${stage}: a corner tile is off the canvas (${clientWidth}x${clientHeight}) in the call that loads it: ${JSON.stringify(corners)}`);
      const spread = corners[1] !== null && corners[2] !== null ? Math.abs(corners[1].x - corners[2].x) : 0;
      check(spread > clientWidth / 2, `${stage}: the right and left points are ${Math.round(spread)} px apart, not more than half of ${clientWidth}`);
      await page.waitForFunction((from) => window.__mapLab.stats().framesDrawn > from, framesBefore, { timeout: 20000 });
      const row = {};
      const still = await measure(page, row, stage);
      check(still.tiles === TILES[size], `${stage}: ${still.tiles} tiles, not ${TILES[size]}`);
      return { still, spread: Math.round(spread), onCanvas };
    };

    const large = await step("128x80");
    check(large.still.drawCalls < DRAW_CALLS_CEILING, `${label}: 128x80 took ${large.still.drawCalls} draw calls, not under ${DRAW_CALLS_CEILING}`);
    const back = await step("36x25");
    check(back.still.geometries === result.geometries && back.still.textures === result.textures,
      `${label}: geometries/textures ${back.still.geometries}/${back.still.textures} after the way back, ${result.geometries}/${result.textures} before`);
    check(bad.length === 0, `${label}: console: ${bad.join(" | ")}`);
    return { before: result, large: { drawCalls: large.still.drawCalls, spread: large.spread }, back: { geometries: back.still.geometries, textures: back.still.textures, spread: back.spread }, console: bad };
  } finally {
    await context.close();
  }
};

/** Run 6. */
const lostContext = async (browser) => {
  const label = "lost context";
  const context = await newContext(browser, CORES.high);
  try {
    const { page, bad } = await open(context, query("36x25", true));
    await framesInSecondQuietSecond(page);
    await page.evaluate(() => window.__mapLab.loseContext());
    await page.waitForFunction(() => window.__mapLab.stats().status === "context-lost", null, { timeout: 10000 });
    const reload = page.getByRole("button", { name: RELOAD });
    await reload.waitFor({ state: "visible", timeout: 5000 });
    await reload.click();
    await page.waitForFunction(() => window.__mapLab.stats().status === "running", null, { timeout: 20000 });
    await page.waitForFunction(() => window.__mapLab.stats().tiles > 0 && window.__mapLab.stats().framesDrawn > 0, null, { timeout: 20000 });
    const after = await stats(page);
    check(after.tiles === 900, `${label}: ${after.tiles} tiles after the reload, not 900`);
    check(bad.length === 0, `${label}: console: ${bad.join(" | ")}`);
    return { status: after.status, tiles: after.tiles, framesDrawn: after.framesDrawn, drawCalls: after.drawCalls, console: bad };
  } finally {
    await context.close();
  }
};

/** Run 7. */
const withoutWebGL = async () => {
  const label = "without WebGL";
  const browser = await chromium.launch({ args: ["--disable-3d-apis"] });
  try {
    const page = await browser.newPage({ viewport: VIEWPORT });
    const errors = [];
    const consoleLines = [];
    page.on("pageerror", (error) => errors.push(error.message));
    page.on("console", (message) => {
      if (message.type() === "error" || message.type() === "warning") consoleLines.push(`${message.type()}: ${message.text()}`);
    });
    await page.goto(`${BASE}${PAGE}${query("36x25", true)}`);
    await page.waitForFunction(() => window.__mapLab !== undefined);
    await page.evaluate(() => window.__mapLab.ready);
    const status = (await stats(page)).status;
    const noteShown = await page.getByText(UNAVAILABLE).first().isVisible();
    check(status === "unsupported", `${label}: status ${status}, not unsupported`);
    check(noteShown, `${label}: the note is not shown`);
    check(errors.length === 0, `${label}: page errors: ${errors.join(" | ")}`);
    return { status, noteShown, pageErrors: errors, console: consoleLines };
  } finally {
    await browser.close();
  }
};

/** Run 8. */
const mountTwenty = async (browser) => {
  const label = "twenty mounts";
  const context = await newContext(browser, CORES.high);
  try {
    const { page, bad } = await open(context, query("36x25", true));
    const counts = await page.evaluate(async () => {
      const lab = window.__mapLab;
      const seen = [];
      for (let n = 0; n < 20; n++) {
        await lab.unmount();
        const { geometries, textures } = lab.stats();
        seen.push({ geometries, textures });
        // Driven back to back, the page runs none of its timers in between (drawing and React's own tasks go first),
        // so the timers that hand each disposed context back wait until the end, and past sixteen contexts the
        // browser evicts the oldest with a warning. Nobody clicks that fast: one timer's pause lets them run.
        await new Promise((next) => setTimeout(next, 0));
        await lab.mount();
      }
      return seen;
    });
    const first = counts[0];
    const last = counts[counts.length - 1];
    check(first.geometries === last.geometries && first.textures === last.textures,
      `${label}: geometries/textures ${first.geometries}/${first.textures} after the first unmount, ${last.geometries}/${last.textures} after the last`);
    const running = await stats(page);
    check(running.status === "running" && running.tiles === 900, `${label}: after the last mount status ${running.status} with ${running.tiles} tiles`);
    check(bad.length === 0, `${label}: console: ${bad.join(" | ")}`);
    return { first, last, console: bad };
  } finally {
    await context.close();
  }
};

// ---------------------------------------------------------------------------------------------------------------

const main = async () => {
  if (build) {
    const built = spawnSync("npx", ["vite", "build"], { cwd: ROOT, stdio: ["ignore", "ignore", "inherit"] });
    if (built.status !== 0) throw new Error("vite build failed");
  }
  await startServer();
  const reportShots = mkdtempSync(join(tmpdir(), "map-check-"));
  if (shotsDir) mkdirSync(shotsDir, { recursive: true });

  const browser = await chromium.launch();
  const rows = [];
  const once = {};
  /** A check that may throw: that is one more failure, and the report goes on. */
  const guarded = async (label, run) => {
    try {
      return await run();
    } catch (error) {
      const message = String(error?.message ?? error).split("\n")[0];
      check(false, `${label}: ${message}`);
      return { error: message };
    }
  };
  try {
    for (const size of SIZES) {
      for (const [name, run] of [
        ["revealed", () => restingRun(browser, size, true, reportShots)],
        ["hover", () => hoverRun(browser, size)],
        ["start", () => restingRun(browser, size, false, reportShots)],
      ]) {
        const row = await guarded(`${size} ${name}`, run);
        rows.push({ size, shown: name, ...row });
        console.log(`${size} ${name}: ${row.error ?? `${row.drawCalls} calls`}`);
      }
    }
    once.reduced = await guarded("reduced motion", () => reducedRun(browser));
    once.another = await guarded("another map in a live page", () => anotherMap(browser));
    once.lostContext = await guarded("lost context", () => lostContext(browser));
    once.mounts = await guarded("twenty mounts", () => mountTwenty(browser));
  } finally {
    await browser.close();
  }
  once.withoutWebGL = await guarded("without WebGL", () => withoutWebGL());

  const cell = (value, width) => String(value ?? "-").padStart(width);
  console.log("");
  console.log("size    shown     quality shadows  calls triangles  tiles quiet  hover cities  screenshot");
  for (const row of rows) {
    if (row.error) continue;
    console.log(
      `${row.size.padEnd(7)} ${String(row.shown).padEnd(9)} ${String(row.quality).padEnd(7)} ${String(row.shadows).padEnd(7)} ${cell(row.drawCalls, 6)} ${cell(row.triangles, 9)} ${cell(row.tiles, 6)} ${cell(row.quietFrames, 5)}` +
        ` ${cell(row.hoverHits === undefined ? "-" : `${row.hoverHits}/${HOVER_POINTS}`, 6)} ${cell(row.citiesTried === undefined ? "-" : `${row.citiesHovered}/${row.citiesTried}`, 6)}  ${row.screenshot ?? "-"}`
    );
  }
  console.log("");
  const { reduced, another, lostContext: lost, withoutWebGL: bare, mounts } = once;
  console.log(`reduced motion: ${reduced.error ?? `${reduced.quietFrames} frames in the second quiet second, ${reduced.drawCalls} draw calls`}`);
  console.log(
    `another map in a live page: ${another.error ?? `128x80 ${another.large.drawCalls} draw calls, corners ${another.large.spread} px apart; back at 36x25 geometries/textures ${another.back.geometries}/${another.back.textures} (were ${another.before.geometries}/${another.before.textures}), corners ${another.back.spread} px apart`}`
  );
  console.log(`lost context, then "${RELOAD}": ${lost.error ?? `${lost.status}, ${lost.tiles} tiles, ${lost.framesDrawn} frames drawn`}`);
  console.log(`without WebGL: ${bare.error ?? `status ${bare.status}, note ${bare.noteShown ? "shown" : "missing"}, ${bare.pageErrors.length} page errors`}`);
  console.log(
    `twenty mounts: ${mounts.error ?? `geometries/textures ${mounts.first.geometries}/${mounts.first.textures} after the first unmount, ${mounts.last.geometries}/${mounts.last.textures} after the last`}`
  );
  console.log(`screenshots at scale 1: ${reportShots}`);
  if (shotsDir) console.log(`screenshots at scale 2: ${shotsDir}`);

  if (jsonFile) {
    mkdirSync(dirname(jsonFile), { recursive: true });
    writeFileSync(jsonFile, `${JSON.stringify({ rows, once, failures, reportShots, shotsDir }, null, 2)}\n`);
  }
  if (failures.length > 0) {
    console.log(`\n${failures.length} failed:`);
    for (const failure of failures) console.log(`  - ${failure}`);
    process.exitCode = 1;
  } else console.log("\nall checks passed");
};

try {
  await main();
} catch (error) {
  console.error(error);
  process.exitCode = 1;
} finally {
  stopServer();
}
