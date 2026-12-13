#!/usr/bin/env node
/**
 * The browser check of the map career: builds the app, serves `dist` with `vite preview`, and plays the map career in
 * headless Chromium through the first screen, the map's canvas and `window.__mapCareer` (src/ui/map/mapProbe.ts).
 *
 *   node scripts/map-career-check.mjs [--no-build] [--shots <dir>] [--only <n,n>] [--parts <name,name>]
 *
 * The runs, each on a fresh page at 1280x800 whose browser reports eight cores (the map on "high"), the tours marked
 * seen:
 *   1. the first screen: "Quick race", "Career" (pressed) and "Classic career" in the Mode group; no resume button;
 *   2. a career, three years: the home chosen on the canvas, an office opened and a campaign run (its question over the
 *      whole page at 1280x800 and 1024x768, "End 1990" disabled while it is open), "End 1990", the rivals' strip and Skip, the year's report with the map's lines, the column at 1280x800 and 1024x768, two more years;
 *      every rival's turn under 200 ms, in the worker, and no lab's entry chunk ever fetched;
 *   3. a reload mid-year (a scout kept); End and a reload at once (the page back consistent, see below); a reload
 *      with one rival moved and saved and the next held (holdableRivals): the rest of the rivals, then the report;
 *      "Save and leave"; a new career given up while choosing (only "Back to the first screen" and "Keep choosing"), the
 *      saved one still offered; its resume, "Abandon game"; a save from another version and a malformed one, each
 *      refused once, then forgotten;
 *   4. a whole career, the generator's home, every year skipped through to the end screen;
 *   5. the classic career beside it: its 3D office, a year, its resume button; then a map career, which a reload
 *      reopens ahead of the classic save (Decision 10), and both resume buttons;
 *   6. the race: no map career chunk, no lab entry, none of its scripts holding the map career's words or three's
 *      renderer;
 *   7. a phone ("iPhone 13") and a desktop without WebGL: no "Classic career", and Career is today's career, no canvas;
 *   8. dev teams: a hire on the canvas (the van's two draw calls, its mark with the team's number, the reach drawn, the
 *      map at 1280x800 and 1024x768), a walk to the farthest tile in reach, its button brought into view in the column
 *      at both sizes, a reload mid-year and a click on the team's mark, the year's report with what the teams cost,
 *      the rivals' vans and marks only on tiles in view, a new year's reach, "Show" bringing the team back onto the
 *      canvas from a far corner, and no reach while the rivals' strip is up; then a save from before dev teams
 *      (rewriteSave), resumed with no team and saved again as this build's, and the van from as near as the camera
 *      goes, the map drawn MAP_ZOOM_MAX times as large as in the frame the career opened on;
 *   9. dev teams take ground: a career from the first candidate, a hire at the headquarters and a walk to the farthest tile
 *      in reach in 1990, the City panel's "Your dev team gives you presence here." on the team's tile and every tile of the
 *      ground in view; then years, the rivals' strip skipped and each report closed, until a report says "Dev teams won
 *      you N users." (a company wins users only once its product has launched, in the year it launches or after, so
 *      1990's own report may be the one: eight years at most, and the next of seeds 1 to 20 when the player goes out
 *      first or no report comes), with that report and the map with the team's tile selected in a screenshot each;
 *  10. buyouts, from the bid to the takeover: a career from the first candidate, in 1990 the Orders panel's group "Buy
 *      out a rival" with a button for each rival, each blocked ("has not closed a year yet."); in 1991, on a save
 *      staged in the page (the player's cash $1B, every rival's $0: stageBuyout), a bid for the first rival the rules
 *      let it make, its reasons under its button ("It is short of cash: +30%"), its question naming the price, and
 *      the panel saying the board's answer; on a no every bid blocked ("One bid a year.") and the run begins again on
 *      the next seed, six at most; on a yes End 1991 with the strip not skipped ("... has agreed to be bought, and
 *      gave no orders."), the report's "You bought ", and in 1992 the Rivals tab's "bought by you in 1991", the same
 *      after a reload and a save of this build's version; then a save from before buyouts (rewriteSave: a version 3
 *      save with no last valuations), resumed in 1991 and saved again as this build's after one order, and the same
 *      save made of a year stopped between two rivals' moves, which resumes with the rest of the rivals, then the
 *      report, and saves as this build's. The group and the report in a screenshot each, at 1280x800 and 1024x768.
 *  11. hover, path, sound, motion and drag (four parts, each on pages of its own, `--parts hover,path,sound,motion`
 *      plays some of them): hover: a card over a candidate city while choosing, over the headquarters naming it with
 *      "Offices: yours", over a city the saved game says was never seen ("Not explored yet" and no more), inside the
 *      map's box at the canvas's corners once zoomed, none while the map is panned, with the pointer off the map, over
 *      the rivals' strip (which stands over the card's layer), an open report, an order's question or the start tour's
 *      card, and the same draw calls at rest after the hovers as before; path: with Dev team 1 focused, the pointer over
 *      a tile in reach gives the map a path that ends there and the card the walk's words, which match the walk
 *      button's cost once the tile is clicked, "Too far: n moves, m left" and no path beyond the moves left, no path
 *      with no team in focus or the pointer off the map; a drag from the team's chip past 6 px names the team to the
 *      probe, carries the chip under the pointer, shows the path and the words, and its drop walks the team as the
 *      button does (no order taken, the camera still, the team saved and kept by a reload); Escape, a drop on the
 *      team's own tile and one on the panel send nothing, and a drag on the empty map still pans; sound: the cues the
 *      probe says were asked for are a home's, a hire's, a walk's and End's, each once and in that order, none by a
 *      hover or a selection, none for the report's closing or a reload with the report open; the header holds its title
 *      and its three buttons whole, in one row, at both sizes; from the menu's "Mute all" the same orders, a year and
 *      its report ask for nothing, and with the sound on again End asks again (the probe records the asks, not what
 *      the speakers play); motion: one dev team hired and the years played at their own pace on seed 5 or 13 until a
 *      year in which a rival's dev team walks between two tiles the player has in view: its chip moves over several
 *      frames, no motion lasts more than a move's 900 ms, the map is not animating when the report opens and then
 *      draws no frame in a quiet second, a rival's chip's card names its company and no more, every rival's turn
 *      stays under 200 ms in the worker, and the map with the vans and a tile selected takes 21 draw calls at the
 *      most; that year again with "Skip" pressed in the frame the chip is seen moving ends the motion at once, the
 *      chips where they stop, the report and the team as without; and again under reduced motion (a "Continue", no
 *      motion at all, the same report and team). Screenshots at 1280x800 are named map-career-hover, -hover-corner,
 *      -path, -too-far, -drag, -glide and -header, and 1024x768 map-career-sound.
 *
 * A known limitation, left for the owner: a reload in the moment between End and the save that holds it (an IndexedDB
 * write, a few ms) loses the End with the page, as any unload before a write does; the save is then the year as it was
 * before End, which plays on. Run 3 checks only that such a reload comes back consistent.
 *
 * Every page fails on any console error or warning but the software renderer's "GPU stall due to ReadPixels", and on
 * any page error. Screenshots go to a fresh temporary folder (printed), and with `--shots <dir>` there too. Prints one
 * line per run, then every failure, and exits 1 if there is any. `--no-build` serves the `dist` that is there. Not part
 * of `npm test`: it needs a browser and takes minutes.
 */
import { spawn, spawnSync } from "node:child_process";
import { copyFileSync, mkdirSync, mkdtempSync, readdirSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { connect } from "node:net";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { stubAnalytics } from "./race-text.mjs";

const require = createRequire(import.meta.url);
const { chromium, devices } = require("playwright");

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const PORT = 4184;
const BASE = `http://localhost:${PORT}`;

/** The one console message allowed: headless Chromium's software renderer logs it whenever a world draws. */
const ALLOWED_CONSOLE = /GPU stall due to ReadPixels/;
const DESKTOP = { width: 1280, height: 800 };
const SMALL_DESKTOP = { width: 1024, height: 768 };
/** `detectQuality` reads `navigator.hardwareConcurrency`: eight cores is "high", as on a desktop. */
const CORES = 8;
/** The phone the owner played on, as Playwright describes it. */
const IPHONE = devices["iPhone 13"];

const MAP_TOUR_KEY = "startupworld:map-tour:v1";
const TOUR_KEY = "startupworld:tour:v1";
/** src/state/mapSave.ts. */
const MAP_PLAYING_KEY = "startupworld:map:playing";
const MAP_DB = "startupworld";
const MAP_DB_STORE = "mapCareer";
const MAP_SAVE_ID = "current";
/** src/state/mapSave.ts: this build's saves, the saves from before buyouts and the saves from before dev teams. */
const MAP_SAVE_VERSION = 4;
const BEFORE_BUYOUTS_VERSION = 3;
const BEFORE_TEAMS_VERSION = 1;

const FIRST_YEAR = 1990;
const LAST_YEAR = 2038;
const MOST_YEARS = LAST_YEAR - FIRST_YEAR + 1;
/** C4: the most a rival's whole turn may take, in ms. */
const RIVAL_MS = 200;
/** A dialog ignores a click this soon after it opens (src/ui/useDialog.ts, SETTLE_MS), with a margin. */
const SETTLE_MS = 600;
/** src/config.ts, MAP_CAREER.map.units.moves: the hexes a dev team walks in a year. */
const TEAM_MOVES = 3;
/** Run 9: the most years it ends, from the first, looking for a report that counts the users a dev team won. */
const GROUND_YEARS_MOST = 8;
/** src/ui/map/mapCity.ts, GROUND_WORDS: the City panel's line on a tile where the player's dev team gives it presence. */
const GROUND_WORDS = "Your dev team gives you presence here.";
/** src/ui/map/mapYear.ts: the year's report's line for the users the teams won, up to the count. */
const WON_WORDS = "Dev teams won you ";
/** Run 10: the most seeds it tries, from the first, looking for a board that says yes to its bid. */
const BUYOUT_SEEDS_MOST = 6;
/** Run 10, stageBuyout: the player's cash; every rival's is 0. */
const STAGED_CASH = 1_000_000_000;
/** src/ui/map/OrdersPanel.tsx: the title of the group of bids. */
const BUYOUT_GROUP = "Buy out a rival";
/** src/map/actions.ts, actionBlocker: the end of the reason a company that has closed no year gives, and the reason once a company has bid. */
const NOT_CLOSED_WORDS = "has not closed a year yet.";
const ONE_BID_WORDS = "One bid a year.";
/** src/ui/map/mapOrders.ts: a reason under a bid, for a rival whose runway is under the line (map.buyout.reasons.runway, 0.3). */
const SHORT_OF_CASH_WORDS = "It is short of cash: +30%";
/** src/ui/map/rivalBeats.ts: after the rival's name, the line a rival that has agreed to be bought gets in the strip. */
const BOUGHT_STRIP_WORDS = "has agreed to be bought, and gave no orders.";
/** src/ui/map/mapYear.ts: how a report begins the lines on a company the player bought. */
const BOUGHT_REPORT_WORDS = "You bought ";
/** The most draw calls of a career's map at rest with a tile selected and a van on it: map-check's 19, and the ring's 2. */
const TEAM_DRAW_CALLS_MOST = 21;
/** The map is at rest once no frame is drawn for this long, in ms. */
const REST_MS = 1000;
/** One wheel event zooms by 240 px of travel at most (src/world/interaction/Interaction.ts, MAX_WHEEL_STEP_PX). */
const WHEEL_STEP_PX = 240;
/** src/world/map/mapLayout.ts, MAP_ZOOM_MAX: the map's camera at its nearest, in times the frame a career opens on. */
const MAP_ZOOM_MAX = 8;
/**
 * Each such event brings the camera 1.47 times nearer, seven of them about fifteen times: enough from as far out as it
 * goes (0.6 times the frame a career opens on: src/world/core/CameraRig.ts, ZOOM_MIN) to its nearest, where it stops.
 */
const ZOOM_WHEELS = 7;
/**
 * The seeds runs 2, 8, 9 and 10 try, in order: run 2 for one with a city to open an office in during 1990, run 8 for one
 * that leaves a rival's dev team out of the player's view in 1991, run 9 for one whose player is still in the game when a
 * report first counts the users a team won, run 10 (its first BUYOUT_SEEDS_MOST) for one whose board says yes to a bid.
 */
const SEEDS = Array.from({ length: 20 }, (_, i) => i + 1);
const RACE_SEED = "20417";

/** A lab's entry chunk: the game never loads one (vite.config.ts keeps the shared map modules out of them). */
const LAB_ENTRY = /\/assets\/(lab|mapLab)-[^/]*\.js(\?|$)/;
/** The map career's own chunks: the race never loads them. */
const MAP_CHUNK = /\/assets\/(MapCareerScreen|MapWorldView)-/;
const MAP_WORDS_IN_SCRIPT = ["A map career needs one Incumbent and three startups.", "WebGLRenderer"];
/** src/ui/menu.ts, REFUSED_NOTE. */
const REFUSED_LINE = "Your saved map career cannot be resumed by this version of the game.";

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
  return value;
};
const shotsArg = argValue("--shots");
const shotsDir = shotsArg === null ? null : resolve(shotsArg);
const onlyArg = argValue("--only");
const only = onlyArg === null ? null : new Set(onlyArg.split(",").map(Number));
const partsArg = argValue("--parts");
/** Run 11's parts to play (default all four): "hover", "path", "sound", "motion". */
const onlyParts = partsArg === null ? null : new Set(partsArg.split(","));
const build = !process.argv.includes("--no-build");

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
      const response = await fetch(`${BASE}/`);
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
/** The run in progress, which names every failure. */
let current = "";
/** A failure that lets the run go on. */
const check = (ok, what) => {
  if (!ok) failures.push(`${current}: ${what}`);
  return ok;
};
/** A failure the run cannot go on from: it ends the run. */
class Stop extends Error {}
const must = (ok, what) => {
  if (!ok) throw new Stop(what);
};

const sleep = (ms) => new Promise((done) => setTimeout(done, ms));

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

let reportShots = "";
/** The page the run in progress opened last: shown in a screenshot when the run stops. */
let lastPage = null;
/** The run's contexts, closed once the run is over and any screenshot of its stop is taken. */
const leftOpen = [];
/** A screenshot into the report's folder, and into --shots too. */
const shot = async (page, name) => {
  const path = join(reportShots, name);
  await page.screenshot({ path });
  if (shotsDir !== null) copyFileSync(path, join(shotsDir, name));
  return path;
};

/**
 * A fresh context (fresh storage) and a page in it: eight cores, the tours seen, the analytics stubbed, its console
 * watched and its requests kept. `device` stands in for the plain viewport; `holdRivals` installs holdableRivals.
 */
const freshPage = async (browser, { device = null, tour = false, holdRivals = false } = {}) => {
  const { defaultBrowserType: _browserType, ...asDevice } = device ?? {};
  const context = await browser.newContext(device === null ? { viewport: DESKTOP } : asDevice);
  await context.addInitScript((n) => Object.defineProperty(Navigator.prototype, "hardwareConcurrency", { get: () => n }), CORES);
  if (!tour) {
    await context.addInitScript((keys) => {
      try {
        for (const key of keys) if (localStorage.getItem(key) === null) localStorage.setItem(key, "done");
      } catch {
        // Blocked storage reads as seen.
      }
    }, [MAP_TOUR_KEY, TOUR_KEY]);
  }
  if (holdRivals) await context.addInitScript(holdableRivals);
  const page = await context.newPage();
  lastPage = page;
  const bad = watchConsole(page);
  const urls = [];
  page.on("request", (request) => urls.push(request.url()));
  await stubAnalytics(page);
  return { context, page, bad, urls };
};

const consoleClean = (bad) => check(bad.length === 0, `console: ${bad.join(" | ")}`);
const noLabEntry = (urls) => {
  const lab = urls.find((url) => LAB_ENTRY.test(url));
  check(lab === undefined, `a lab's entry chunk was requested: ${lab}`);
};

// ---------------------------------------------------------------------------------------------------------------
// The page

const modes = (page) => page.getByRole("group", { name: "Mode" });
const modeButton = (page, name) => modes(page).getByRole("button", { name });
const RACE_MODE = /^Quick race/;
const CAREER_MODE = /^Career/;
const CLASSIC_MODE = /^Classic career/;
const dialog = (page) => page.locator('[role="dialog"]');
const endButton = (page, when) => page.getByRole("button", { name: `End ${when}`, exact: true });
const strip = (page) => page.locator('section[aria-label="Your rivals move"]');
const skipButton = (page) => strip(page).getByRole("button", { name: "Skip", exact: true });
const ordersPanel = (page) => page.locator('section[aria-label="Orders"]');
const mapCanvas = (page) => page.locator('[data-tutorial="map"] canvas');
const resumeMap = (page) => page.getByRole("button", { name: /^(Resume your career|See how your career ended)/ });
const firstScreen = (page) => page.getByLabel("Name your startup");

/** The map career's probe, called by name with JSON arguments; null with no probe. */
const probe = (page, method, ...args) =>
  page.evaluate(([method, args]) => {
    const found = window.__mapCareer;
    return found === undefined ? null : found[method](...args);
  }, [method, args]);

/** Waits until the probe is there and `phase()` is one of `phases`. */
const phaseIs = (page, phases, timeout = 30000) =>
  page.waitForFunction((phases) => window.__mapCareer !== undefined && phases.includes(window.__mapCareer.phase()), phases, { timeout });

/**
 * In the page: polls the map save in IndexedDB until it says what `want` asks, within 10 s, then answers with where
 * the year's movers stand in it. `want` is one of:
 *   { kind: "scout" }: this year's orders hold a scout;
 *   { kind: "home", city }: the career's home is `city`;
 *   { kind: "rivalMoved" }: the year is open, a rival is still to move, and at least one has moved;
 *   { kind: "unit", number, tile }: the player's dev team of that number stands on `tile`;
 *   { kind: "version", version }: the save is of that version;
 *   { kind: "planning", turn }: the save is of that turn's planning, its report closed (`saved` is given a `year`).
 * The answer: `moved` and `waiting`, the names of this year's rivals that have moved and that are still to move.
 */
const saveSays = ([db, storeName, id, want]) =>
  new Promise((done, fail) => {
    const until = Date.now() + 10000;
    const request = indexedDB.open(db, 1);
    request.onerror = () => fail(request.error);
    request.onsuccess = () => {
      const connection = request.result;
      const read = () =>
        new Promise((got, failed) => {
          const get = connection.transaction(storeName, "readonly").objectStore(storeName).get(id);
          get.onsuccess = () => got(get.result);
          get.onerror = () => failed(get.error);
        });
      const movers = (save) => {
        const { turnOrder, mover } = save.state.map;
        const name = (companyId) => save.state.companies[companyId].name;
        const player = turnOrder.indexOf(0);
        return { moved: turnOrder.slice(player + 1, mover).map(name), waiting: turnOrder.slice(Math.max(mover, player + 1)).map(name) };
      };
      const holds = (save) => {
        if (save === undefined || save === null) return false;
        switch (want.kind) {
          case "scout":
            return save.actions[save.actions.length - 1][0].some((action) => action.kind === "scout");
          case "home":
            return save.home === want.city;
          case "rivalMoved": {
            const { turnOrder, mover, open } = save.state.map;
            return open && mover < turnOrder.length && turnOrder[mover] !== 0 && movers(save).moved.length >= 1;
          }
          case "unit":
            // A save from before dev teams has no list.
            return (save.state.map.units ?? []).some((unit) => unit.companyId === 0 && unit.number === want.number && unit.tile === want.tile);
          case "version":
            return save.version === want.version;
          case "planning":
            return save.state.turn === want.turn && save.reportOpen === false;
          default:
            return false;
        }
      };
      const look = async () => {
        const save = await read();
        if (holds(save)) {
          connection.close();
          done(movers(save));
        } else if (Date.now() > until) {
          connection.close();
          fail(new Error(`the save never showed ${JSON.stringify(want)}`));
        } else setTimeout(() => look().catch(fail), 5);
      };
      look().catch(fail);
    };
  });
/** Waits until the map save says what `want` asks (see saveSays); a year is given to the page as the turn it is. */
const saved = (page, want) =>
  page.evaluate(saveSays, [MAP_DB, MAP_DB_STORE, MAP_SAVE_ID, want.kind === "planning" ? { ...want, turn: want.year - FIRST_YEAR + 1 } : want]);

/**
 * For run 3 only, from the page's first script: the page's Worker, with a switch that holds the rivals. Once the check
 * sets `window.__rivalHold.after` to N, the worker's replies after the next N are never delivered, so the year stays
 * with the next rival to move, its board saved, until the reload. The game is not changed: until the switch is set
 * every reply goes through, and a reload starts with it unset. The check reloads well inside the runner's patience
 * (WORKER_PATIENCE_MS, 5 s), after which the runner would play the held rival on the page instead.
 */
const holdableRivals = () => {
  const Base = window.Worker;
  if (typeof Base !== "function") return;
  const hold = { after: null, passed: 0, held: 0 };
  window.__rivalHold = hold;
  class HeldWorker extends Base {
    get onmessage() {
      return super.onmessage;
    }
    set onmessage(listener) {
      super.onmessage =
        typeof listener !== "function"
          ? listener
          : (event) => {
              if (hold.after !== null) {
                if (hold.passed >= hold.after) {
                  hold.held += 1;
                  return;
                }
                hold.passed += 1;
              }
              listener(event);
            };
    }
  }
  window.Worker = HeldWorker;
};

/** Waits until the map is drawn. */
const mapRunning = (page, timeout = 30000) =>
  page.waitForFunction(() => window.__mapCareer?.status() === "running", null, { timeout });

/** Name, seed and the start button on the first screen, in the mode given. */
const startFromMenu = async (page, mode, seed, name = "Check Co") => {
  await firstScreen(page).waitFor();
  await modeButton(page, mode).click();
  await firstScreen(page).fill(name);
  const seedBox = page.getByPlaceholder("for example 20417");
  if (!(await seedBox.isVisible())) await page.getByText("Replay a game with its seed").click();
  await seedBox.fill(String(seed));
  await page.locator("form button[type=submit]").click();
};

/** A dialog's button that closes it, then the pause before the page takes clicks again. */
const closeDialog = async (page, name) => {
  const box = dialog(page);
  await box.waitFor();
  await page.waitForTimeout(SETTLE_MS);
  await box.getByRole("button", { name, exact: true }).click();
  await box.waitFor({ state: "detached" });
  await page.waitForTimeout(SETTLE_MS);
};

/** Click a tile on the map's canvas, where the live world draws it. */
const clickTile = async (page, tile) => {
  const point = await probe(page, "project", tile);
  must(point !== null, `tile ${tile} has no point on the canvas`);
  const canvas = await mapCanvas(page).boundingBox();
  must(canvas !== null, "the map has no canvas");
  must(point.x >= 0 && point.y >= 0 && point.x <= canvas.width && point.y <= canvas.height, `tile ${tile} is drawn at ${JSON.stringify(point)}, off the canvas (${canvas.width}x${canvas.height})`);
  await page.mouse.click(canvas.x + point.x, canvas.y + point.y);
};

/**
 * The map's figures (the probe's `stats()`) once it has come to rest: the pointer is moved off the map, onto the
 * company's name, so no tile is hovered and no hover ring drawn; then the first REST_MS in which no frame is drawn,
 * within 15 s. `rested` says whether one came. Null with no world.
 */
const mapAtRest = async (page) => {
  const title = await page.locator('aside[aria-label="Your company"] h1').boundingBox();
  must(title !== null, "the page has no company name to rest the pointer on");
  await page.mouse.move(title.x + 4, title.y + title.height / 2);
  return page.evaluate(
    ([restMs, patienceMs]) =>
      new Promise((done) => {
        const until = Date.now() + patienceMs;
        let last = null;
        const look = () => {
          const stats = window.__mapCareer?.stats() ?? null;
          if (stats !== null && stats.framesDrawn === last) done({ ...stats, rested: true });
          else if (Date.now() > until) done(stats === null ? null : { ...stats, rested: false });
          else {
            last = stats?.framesDrawn ?? null;
            setTimeout(look, restMs);
          }
        };
        look();
      }),
    [REST_MS, 15000],
  );
};

/** The map's scale on the canvas: how far apart the live world draws its first two tiles, in CSS px; null without one. */
const mapScale = (page) =>
  page.evaluate(() => {
    const a = window.__mapCareer?.project(0) ?? null;
    const b = window.__mapCareer?.project(1) ?? null;
    return a === null || b === null ? null : Math.hypot(b.x - a.x, b.y - a.y);
  });

/**
 * Zoom in on a tile as far as the camera goes: the pointer over it, then ZOOM_WHEELS wheel events toward it, then the
 * pointer off the map and the map at rest. Nothing is clicked, so the selection stays; the screen has no control that
 * gives the camera back.
 */
const zoomOn = async (page, tile) => {
  const point = await probe(page, "project", tile);
  must(point !== null, `tile ${tile} has no point on the canvas`);
  const canvas = await mapCanvas(page).boundingBox();
  must(canvas !== null, "the map has no canvas");
  must(point.x >= 0 && point.y >= 0 && point.x <= canvas.width && point.y <= canvas.height, `tile ${tile} is drawn at ${JSON.stringify(point)}, off the canvas (${canvas.width}x${canvas.height})`);
  await page.mouse.move(canvas.x + point.x, canvas.y + point.y);
  for (let i = 0; i < ZOOM_WHEELS; i++) await page.mouse.wheel(0, -WHEEL_STEP_PX);
  await mapAtRest(page);
};

/**
 * An order for the tile selected: its button, then "Do it" once the question takes clicks. Returns the button's words.
 * `whileAsked`, if given, runs while the question is open.
 */
const giveOrder = async (page, label, whileAsked = null) => {
  const button = ordersPanel(page).getByRole("button", { name: label }).first();
  await button.waitFor({ timeout: 5000 });
  const words = (await button.locator("span").first().innerText()).trim();
  must(await button.isEnabled(), `"${words}" is blocked: ${await button.getAttribute("title")}`);
  await button.click();
  if (whileAsked !== null) {
    await dialog(page).waitFor({ timeout: 5000 });
    await whileAsked();
  }
  await closeDialog(page, "Do it");
  return words;
};

/**
 * Where the order's question stands: its overlay covering the viewport, its box and "Do it" wholly inside it, outside
 * the Orders panel, and the page behind it inert.
 */
const askPlaced = (page) =>
  dialog(page).evaluate((overlay) => {
    const rect = (element) => {
      const box = element.getBoundingClientRect();
      return { x: Math.round(box.x), y: Math.round(box.y), w: Math.round(box.width), h: Math.round(box.height) };
    };
    const width = document.documentElement.clientWidth;
    const height = document.documentElement.clientHeight;
    const inside = (box) => box.x >= 0 && box.y >= 0 && box.x + box.w <= width && box.y + box.h <= height;
    const doIt = [...overlay.querySelectorAll("button")].find((button) => button.textContent.trim() === "Do it");
    const whole = rect(overlay);
    const panel = rect(overlay.firstElementChild);
    const button = doIt === undefined ? null : rect(doIt);
    const covers = whole.x <= 0 && whole.y <= 0 && whole.x + whole.w >= width - 1 && whole.y + whole.h >= height - 1;
    const inOrders = overlay.closest('section[aria-label="Orders"]') !== null;
    const pageInert = document.querySelector('aside[aria-label="Your company"]')?.closest("[inert]") != null;
    return {
      ok: covers && inside(panel) && button !== null && inside(button) && !inOrders && pageInert,
      viewport: { w: width, h: height },
      overlay: whole,
      panel,
      doIt: button,
      inOrders,
      pageInert,
    };
  });

/** A record put where the map career's save is kept, and the flag that a map career is in play. */
const plantSave = (page, record) =>
  page.evaluate(
    ([flagKey, db, storeName, id, value]) =>
      new Promise((done, fail) => {
        localStorage.setItem(flagKey, "1");
        const request = indexedDB.open(db, 1);
        request.onupgradeneeded = () => {
          if (!request.result.objectStoreNames.contains(storeName)) request.result.createObjectStore(storeName);
        };
        request.onerror = () => fail(request.error);
        request.onsuccess = () => {
          const connection = request.result;
          const tx = connection.transaction(storeName, "readwrite");
          tx.objectStore(storeName).put(value, id);
          tx.oncomplete = () => {
            connection.close();
            done();
          };
          tx.onerror = () => fail(tx.error);
        };
      }),
    [MAP_PLAYING_KEY, MAP_DB, MAP_DB_STORE, MAP_SAVE_ID, record],
  );

/**
 * The map save made one from before dev teams or before buyouts, as `version` says (BEFORE_TEAMS_VERSION or
 * BEFORE_BUYOUTS_VERSION): `lastValuation` taken out of its map, and for the older one `units` too, its version set to
 * `version`, put back where it was, and the flag that a map career is in play set. All of it in the page: the record
 * holds typed arrays, which would cross `page.evaluate` only by the grace of the serializer of the Playwright installed
 * here. Answers with what the save was: its version, how many teams its map held (null with no list) and how many last
 * valuations (null with no list).
 */
const rewriteSave = (page, version) =>
  page.evaluate(
    ([flagKey, db, storeName, id, version, beforeTeams]) =>
      new Promise((done, fail) => {
        const request = indexedDB.open(db, 1);
        request.onerror = () => fail(request.error);
        request.onsuccess = () => {
          const connection = request.result;
          const tx = connection.transaction(storeName, "readwrite");
          const store = tx.objectStore(storeName);
          let was = null;
          const get = store.get(id);
          get.onsuccess = () => {
            const save = get.result;
            if (save === undefined || save === null) return;
            const { units, lastValuation, ...rest } = save.state.map;
            was = { version: save.version, units: Array.isArray(units) ? units.length : null, valuations: Array.isArray(lastValuation) ? lastValuation.length : null };
            // A save from before dev teams has no teams, and none from before buyouts has last valuations.
            const map = version === beforeTeams ? rest : { ...rest, units };
            store.put({ ...save, version, state: { ...save.state, map } }, id);
          };
          tx.oncomplete = () => {
            connection.close();
            if (was === null) fail(new Error("there is no map save to rewrite"));
            else {
              localStorage.setItem(flagKey, "1");
              done(was);
            }
          };
          tx.onerror = () => fail(tx.error);
        };
      }),
    [MAP_PLAYING_KEY, MAP_DB, MAP_DB_STORE, MAP_SAVE_ID, version, BEFORE_TEAMS_VERSION],
  );

/**
 * The map save made the board of run 10: the player's cash STAGED_CASH and every rival's 0 (a rival that burns cash
 * then has no runway left), in the companies and in the year book's copies of them, put back where it was, and the flag
 * that a map career is in play set. All of it in the page, as rewriteSave does. The staged save no longer replays from
 * its record, which the run does not ask of it. Answers with the cash the companies had.
 */
const stageBuyout = (page) =>
  page.evaluate(
    ([flagKey, db, storeName, id, rich]) =>
      new Promise((done, fail) => {
        const request = indexedDB.open(db, 1);
        request.onerror = () => fail(request.error);
        request.onsuccess = () => {
          const connection = request.result;
          const tx = connection.transaction(storeName, "readwrite");
          const store = tx.objectStore(storeName);
          let was = null;
          const get = store.get(id);
          get.onsuccess = () => {
            const save = get.result;
            if (save === undefined || save === null) return;
            // Seat 0 is the player's.
            const cashOf = (seat) => (seat === 0 ? rich : 0);
            was = save.state.companies.map((company) => company.cash);
            const companies = save.state.companies.map((company, seat) => ({ ...company, cash: cashOf(seat) }));
            const books = save.state.map.books.map((book, seat) => ({ ...book, opened: { ...book.opened, cash: cashOf(seat) } }));
            store.put({ ...save, state: { ...save.state, companies, map: { ...save.state.map, books } } }, id);
          };
          tx.oncomplete = () => {
            connection.close();
            if (was === null) fail(new Error("there is no map save to stage"));
            else {
              localStorage.setItem(flagKey, "1");
              done(was);
            }
          };
          tx.onerror = () => fail(tx.error);
        };
      }),
    [MAP_PLAYING_KEY, MAP_DB, MAP_DB_STORE, MAP_SAVE_ID, STAGED_CASH],
  );

/**
 * Start a map career with `seed`, the screen on its home choice; returns the candidates. `shotName` takes the choice's
 * screenshot once every candidate is labelled.
 */
const beginChoice = async (page, seed, shotName = null) => {
  await page.goto(`${BASE}/`);
  await startFromMenu(page, CAREER_MODE, seed);
  await phaseIs(page, ["choosing"]);
  await mapRunning(page);
  const candidates = await probe(page, "candidates");
  must(Array.isArray(candidates) && candidates.length >= 1, `the home choice offers ${JSON.stringify(candidates)}`);
  // Each candidate's name over the canvas.
  for (const id of candidates) {
    await page.locator(`[data-map-label="city:${id}"]`).waitFor({ timeout: 10000 }).catch(() => undefined);
    check((await page.locator(`[data-map-label="city:${id}"]`).count()) === 1, `seed ${seed}: city ${id}, a candidate, has no label on the canvas`);
  }
  if (shotName !== null) await page.waitForTimeout(500).then(() => shot(page, shotName));
  return candidates;
};

/** Make the city on the tile clicked the home: "Make … your home", then "End 1990". */
const chooseOnCanvas = async (page, cityId) => {
  const tile = await probe(page, "cityTile", cityId);
  must(tile !== null, `city ${cityId} has no tile`);
  await clickTile(page, tile);
  const make = page.getByRole("button", { name: /^Make .+ your home$/ });
  await make.waitFor({ timeout: 5000 });
  await make.click();
  await endButton(page, FIRST_YEAR).waitFor({ timeout: 15000 });
  await phaseIs(page, ["planning"]);
};

/** Make the first city in the home list the home, through the list. */
const chooseFromList = async (page) => {
  await page.locator('section[aria-label="Choose your home"] li button').first().click();
  const make = page.getByRole("button", { name: /^Make .+ your home$/ });
  await make.waitFor({ timeout: 5000 });
  await make.click();
  await endButton(page, FIRST_YEAR).waitFor({ timeout: 15000 });
  await phaseIs(page, ["planning"]);
};

/**
 * "End {year}", the rivals' strip, "Skip", then the year's report; returns it open. Fails if the strip never shows.
 */
const endYear = async (page, year) => {
  await endButton(page, year).click();
  await strip(page).waitFor({ timeout: 5000 });
  await skipButton(page).click();
  await dialog(page).waitFor({ timeout: 15000 });
  return dialog(page);
};

/** A year with no orders: End, Skip, the report closed, and the next End shown. */
const playYear = async (page, year) => {
  await endYear(page, year);
  await closeDialog(page, `Plan ${year + 1}`);
  await endButton(page, year + 1).waitFor();
};

/** The Orders panel lists a scout under "Taken this year". */
const scoutTaken = async (page) => {
  const taken = ordersPanel(page).locator("h3", { hasText: "Taken this year" }).locator("xpath=following-sibling::ul[1]");
  return (await taken.count()) === 1 && (await taken.innerText()).includes("Scouted round a tile");
};

/** The page needs no scroll, and the element is wholly inside the viewport. */
const inViewNoScroll = (locator) =>
  locator.evaluate((element) => {
    const box = element.getBoundingClientRect();
    const root = document.scrollingElement ?? document.documentElement;
    return {
      inView: box.top >= 0 && box.left >= 0 && box.bottom <= window.innerHeight && box.right <= window.innerWidth,
      pageScrolls: root.scrollHeight > window.innerHeight + 1 || root.scrollWidth > window.innerWidth + 1,
      box: { top: Math.round(box.top), bottom: Math.round(box.bottom), right: Math.round(box.right) },
    };
  });

// ---------------------------------------------------------------------------------------------------------------
// The runs

/** 1. The first screen. */
const firstScreenRun = async (browser) => {
  const { context, page, bad } = await freshPage(browser);
  try {
    await page.goto(`${BASE}/`);
    await firstScreen(page).waitFor();
    const labels = await modes(page).getByRole("button").allInnerTexts();
    const firsts = labels.map((label) => label.split("\n")[0].trim());
    check(JSON.stringify(firsts) === JSON.stringify(["Quick race", "Career", "Classic career"]), `the Mode group reads ${JSON.stringify(firsts)}`);
    check((await modeButton(page, CAREER_MODE).getAttribute("aria-pressed")) === "true", "Career is not pressed");
    check((await page.getByRole("button", { name: /^(Resume|See how)/ }).count()) === 0, "a fresh first screen offers a resume button");
    check((await page.locator("form button[type=submit]").innerText()).trim() === "Choose your city", "the start button does not say \"Choose your city\"");
    consoleClean(bad);
    return `modes ${firsts.join(", ")}; Career pressed; no resume button`;
  } finally {
    leftOpen.push(context);
  }
};

/** The seed run 2 plays, once found, for run 3 to start its career the same way. */
let careerSeed = null;

/** 2. A career, three years. */
const threeYearsRun = async (browser) => {
  const { context, page, bad, urls } = await freshPage(browser);
  try {
    // The first seed with a city to open an office in during 1990, from the last candidate's home.
    let seed = null;
    let home = null;
    for (const each of SEEDS) {
      const candidates = await beginChoice(page, each, "map-career-choice-1280x800.png");
      const status = await probe(page, "status");
      check(status === "running", `seed ${each}: the map is ${status} while choosing`);
      const last = candidates[candidates.length - 1];
      await chooseOnCanvas(page, last);
      check((await probe(page, "hq")) === last, `seed ${each}: hq() is ${await probe(page, "hq")}, not the city chosen, ${last}`);
      if ((await probe(page, "openable")).length > 0) {
        seed = each;
        home = last;
        break;
      }
      // Nothing to open: this career is given up and the next seed tried.
      await page.getByRole("button", { name: "New game", exact: true }).click();
      await closeDialog(page, "Abandon game");
    }
    must(seed !== null, `no seed of ${SEEDS[0]} to ${SEEDS[SEEDS.length - 1]} has a city to open an office in during 1990`);
    careerSeed = seed;
    if (seed !== 1) console.log(`  run 2 plays seed ${seed}: seed 1 has no city to open an office in during 1990`);

    // An office in the first city that can take one.
    const target = (await probe(page, "openable"))[0];
    const ordersBefore = await probe(page, "ordersLeft");
    const officesBefore = await probe(page, "offices");
    await clickTile(page, await probe(page, "cityTile", target));
    const opened = await giveOrder(page, /^Open an office in /);
    await page.waitForFunction((n) => window.__mapCareer.offices() === n, officesBefore + 1, { timeout: 5000 }).catch(() => undefined);
    const ordersAfterOpen = await probe(page, "ordersLeft");
    check(ordersAfterOpen === ordersBefore - 1, `after "${opened}" ${ordersAfterOpen} orders are left, not ${ordersBefore - 1}`);
    check((await probe(page, "offices")) === officesBefore + 1, `after "${opened}" the map shows ${await probe(page, "offices")} offices, not ${officesBefore + 1}`);

    // A campaign in the home city. Its question stands over the whole page at both desktop sizes, the page behind it
    // inert and "End 1990" disabled while it is open.
    await clickTile(page, await probe(page, "cityTile", home));
    const campaign = await giveOrder(page, /^Run a campaign in /, async () => {
      for (const [size, label] of [
        [DESKTOP, "1280x800"],
        [SMALL_DESKTOP, "1024x768"],
      ]) {
        await page.setViewportSize(size);
        await page.waitForTimeout(400);
        const placed = await askPlaced(page);
        check(placed.ok, `at ${label} the order's question is not over the page: ${JSON.stringify(placed)}`);
        check(await endButton(page, FIRST_YEAR).isDisabled(), `at ${label} "End ${FIRST_YEAR}" is enabled while the order's question is open`);
        if (size === DESKTOP) await shot(page, "map-career-confirm-1280x800.png");
      }
      await page.setViewportSize(DESKTOP);
      await page.waitForTimeout(400);
    });
    check(await endButton(page, FIRST_YEAR).isEnabled(), `"End ${FIRST_YEAR}" is still disabled once the order's question is answered`);
    check((await probe(page, "ordersLeft")) === ordersAfterOpen - 1, `after "${campaign}" ${await probe(page, "ordersLeft")} orders are left, not ${ordersAfterOpen - 1}`);

    // 1990 ends: the rivals' strip, Skip, the report with the map's lines.
    const report = await endYear(page, FIRST_YEAR);
    const onMap = report.locator('section[aria-label="On the map"]');
    check((await onMap.count()) === 1, 'the report has no "On the map" part');
    if ((await onMap.count()) === 1) {
      const rows = await onMap.locator("tbody tr").count();
      check(rows >= 1, 'the report\'s "On the map" has neither "Elsewhere" nor a city row');
      check((await onMap.innerText()).includes("Rent"), 'the report\'s "On the map" has no rent line');
    }
    await closeDialog(page, `Plan ${FIRST_YEAR + 1}`);
    await endButton(page, FIRST_YEAR + 1).waitFor();

    // The column at both desktop sizes.
    await page.waitForTimeout(500);
    await shot(page, "map-career-1991-1280x800.png");
    const at1280 = await inViewNoScroll(endButton(page, FIRST_YEAR + 1));
    check(at1280.inView && !at1280.pageScrolls, `at 1280x800 "End 1991" is at ${JSON.stringify(at1280.box)}, the page ${at1280.pageScrolls ? "scrolls" : "does not scroll"}`);
    await page.setViewportSize(SMALL_DESKTOP);
    await page.waitForTimeout(800);
    const at1024 = await inViewNoScroll(endButton(page, FIRST_YEAR + 1));
    check(at1024.inView && !at1024.pageScrolls, `at 1024x768 "End 1991" is at ${JSON.stringify(at1024.box)}, the page ${at1024.pageScrolls ? "scrolls" : "does not scroll"}`);
    await shot(page, "map-career-1991-1024x768.png");
    await page.setViewportSize(DESKTOP);
    await page.waitForTimeout(300);

    // Two more years with no orders.
    await playYear(page, FIRST_YEAR + 1);
    await playYear(page, FIRST_YEAR + 2);
    check(await endButton(page, FIRST_YEAR + 3).isVisible(), '"End 1993" is not shown');

    const times = await probe(page, "rivalTimes");
    const where = await probe(page, "where");
    const slow = times.filter((ms) => ms >= RIVAL_MS);
    check(times.length > 0, "no rival's turn was timed");
    check(slow.length === 0, `${slow.length} of ${times.length} rival turns took ${RIVAL_MS} ms or more: ${slow.map((ms) => Math.round(ms)).join(", ")}`);
    check(where === "worker", `the rivals played on ${where}, not in the worker`);
    noLabEntry(urls);
    consoleClean(bad);
    rivalTimings.push(...times);
    const most = times.length === 0 ? 0 : Math.max(...times);
    return `seed ${seed}, home ${home}; "${opened}", "${campaign}"; to End 1993; ${times.length} rival turns in the ${where}, the longest ${most.toFixed(1)} ms`;
  } finally {
    leftOpen.push(context);
  }
};
/** Every rival turn timed in run 2, for the report. */
const rivalTimings = [];

/** 3. A reload mid-year, a reload while the rivals move, leaving, abandoning, and a refused save. */
const reloadRun = async (browser) => {
  const { context, page, bad, urls } = await freshPage(browser, { holdRivals: true });
  const notes = [];
  try {
    // Run 2's first steps, then on to 1993 with no orders.
    const seed = careerSeed ?? 1;
    const candidates = await beginChoice(page, seed);
    const home = candidates[candidates.length - 1];
    await chooseOnCanvas(page, home);
    for (let year = FIRST_YEAR; year < FIRST_YEAR + 3; year++) await playYear(page, year);

    // A scout in 1993, then a reload: the year as it was.
    const before = await probe(page, "ordersLeft");
    await clickTile(page, await probe(page, "cityTile", home));
    const scoutButton = ordersPanel(page).getByRole("button", { name: /^Scout round this tile/ });
    await scoutButton.waitFor({ timeout: 5000 });
    await scoutButton.click();
    await page.waitForFunction((n) => window.__mapCareer.ordersLeft() === n, before - 1, { timeout: 5000 });
    const left = await probe(page, "ordersLeft");
    await saved(page, { kind: "scout" });
    await page.reload();
    await phaseIs(page, ["planning"]);
    await endButton(page, 1993).waitFor({ timeout: 15000 });
    check((await probe(page, "year")) === 1993, `after the reload the year is ${await probe(page, "year")}, not 1993`);
    check((await probe(page, "ordersLeft")) === left, `after the reload ${await probe(page, "ordersLeft")} orders are left, not ${left}`);
    check(await scoutTaken(page), "after the reload the scout is not among this year's orders");
    notes.push(`a reload in 1993 kept the scout and ${left} orders left`);

    // End, and a reload at once, with no wait for the save (a known limitation: a reload before End's write is
    // done loses the End). The page comes back consistent: 1993 still to play with its orders, or 1993 ending.
    await mapRunning(page);
    await endButton(page, 1993).click();
    await page.reload();
    await phaseIs(page, ["planning", "rivals"]);
    const phase = await probe(page, "phase");
    const backIn = await probe(page, "year");
    let early;
    if (phase === "planning" && backIn === 1993) {
      await endButton(page, 1993).waitFor({ timeout: 15000 });
      check((await probe(page, "ordersLeft")) === left, `a reload at End came back to 1993 with ${await probe(page, "ordersLeft")} orders left, not ${left}`);
      check(await scoutTaken(page), "a reload at End came back to 1993 without its scout");
      check((await strip(page).count()) === 0 && (await dialog(page).count()) === 0, "a reload at End came back to 1993 planning with the strip or a report up");
      early = "1993 still to play, its scout kept";
    } else {
      check(phase === "rivals" || (phase === "planning" && backIn === 1994), `a reload at End came back in phase ${phase}, year ${backIn}`);
      if (phase === "rivals") {
        await strip(page).waitFor({ timeout: 10000 });
        check((await strip(page).innerText()).includes("1993"), "a reload at End: the rivals' strip does not say 1993");
        await skipButton(page).click().catch(() => undefined);
      }
      await dialog(page).waitFor({ timeout: 20000 });
      check((await probe(page, "year")) === 1994, `a reload at End: the report opened in ${await probe(page, "year")}, not 1994`);
      await closeDialog(page, "Plan 1994");
      await endButton(page, 1994).waitFor({ timeout: 5000 });
      early = phase === "rivals" ? "1993 ending, the rivals' strip first" : "1993 ended, its report open";
    }
    notes.push(`a reload at once after End: ${early}`);

    // A reload with at least one rival moved and saved, the next one held: the rest of the rivals, then the report.
    const year = await probe(page, "year");
    await mapRunning(page);
    await page.evaluate(() => {
      window.__rivalHold.after = 1;
    });
    const atReload = saved(page, { kind: "rivalMoved" });
    atReload.catch(() => undefined);
    await endButton(page, year).click();
    const { moved, waiting } = await atReload;
    await page.reload();
    await page.waitForFunction(() => window.__mapCareer !== undefined, null, { timeout: 30000 });
    const first = await page
      .waitForFunction(
        () => (document.querySelector('section[aria-label="Your rivals move"]') !== null ? "strip" : document.querySelector('[role="dialog"]') !== null ? "report" : false),
        null,
        { timeout: 20000 },
      )
      .then((handle) => handle.jsonValue());
    must(first === "strip", `a reload with ${moved.join(", ")} moved and ${waiting.join(", ")} to move opened the report before the rest of the rivals' moves`);
    check((await probe(page, "phase")) === "rivals", `the resumed year is in phase ${await probe(page, "phase")}, not rivals`);
    // Each rival still to move shows; none that moved before the reload shows again.
    const shownAll = await page
      .waitForFunction(
        (names) => {
          const text = document.querySelector('section[aria-label="Your rivals move"]')?.textContent ?? "";
          return names.every((name) => text.includes(name)) ? text : false;
        },
        waiting,
        { timeout: 15000 },
      )
      .then((handle) => handle.jsonValue())
      .catch(() => null);
    check(shownAll !== null, `the resumed strip never showed every rival still to move (${waiting.join(", ")})`);
    if (shownAll !== null) {
      check(shownAll.includes(String(year)), `the resumed strip does not say ${year}`);
      const again = moved.filter((name) => shownAll.includes(name));
      check(again.length === 0, `the resumed strip shows again ${again.join(", ")}, who moved before the reload: ${JSON.stringify(shownAll)}`);
    }
    await dialog(page).waitFor({ timeout: 20000 });
    check((await probe(page, "phase")) === "planning", `with the report open the phase is ${await probe(page, "phase")}`);
    check((await probe(page, "year")) === year + 1, `with the report open the year is ${await probe(page, "year")}, not ${year + 1}`);
    await closeDialog(page, `Plan ${year + 1}`);
    await endButton(page, year + 1).waitFor({ timeout: 5000 });
    notes.push(`a reload with ${moved.join(", ")} moved: ${waiting.join(", ")} shown, then the report, then "End ${year + 1}"`);
    const next = year + 1;

    // Save and leave, then resume.
    await page.getByRole("button", { name: "New game", exact: true }).click();
    await closeDialog(page, "Save and leave");
    await firstScreen(page).waitFor();
    const resume = page.getByRole("button", { name: `Resume your career (${next})`, exact: true });
    await resume.waitFor({ timeout: 5000 });

    // A new career given up while its home is being chosen: nothing of it is saved, so the dialog offers only going
    // back or choosing on, and going back keeps the career saved above.
    await startFromMenu(page, CAREER_MODE, seed + 1);
    await phaseIs(page, ["choosing"]);
    await page.getByRole("button", { name: "New game", exact: true }).click();
    await dialog(page).waitFor();
    const whileChoosing = (await dialog(page).getByRole("button").allInnerTexts()).map((words) => words.trim());
    must(
      JSON.stringify(whileChoosing) === JSON.stringify(["Back to the first screen", "Keep choosing"]),
      `while choosing, "New game" offers ${JSON.stringify(whileChoosing)}, not "Back to the first screen" and "Keep choosing"`,
    );
    await closeDialog(page, "Back to the first screen");
    await firstScreen(page).waitFor();
    await resume.waitFor({ timeout: 5000 }).catch(() => undefined);
    check(await resume.isVisible(), `after going back from choosing, the first screen no longer offers "Resume your career (${next})"`);
    notes.push(`going back while choosing kept "Resume your career (${next})"`);

    await resume.click();
    await endButton(page, next).waitFor({ timeout: 15000 });
    check((await probe(page, "year")) === next, `the resumed career is in ${await probe(page, "year")}, not ${next}`);
    notes.push(`"Save and leave" offered "Resume your career (${next})", which resumed`);

    // Abandon: no map resume button.
    await page.getByRole("button", { name: "New game", exact: true }).click();
    await closeDialog(page, "Abandon game");
    await firstScreen(page).waitFor();
    await page.waitForTimeout(500);
    check((await resumeMap(page).count()) === 0, '"Abandon game" left a map resume button');
    notes.push('"Abandon game" left none');

    // A save from another version, then a malformed record of this version: each refused once, told, then forgotten.
    for (const [record, what] of [
      [{ version: 99 }, "a save from version 99"],
      [{ version: 1, setup: "not a setup", state: null }, "a malformed save of version 1"],
    ]) {
      await plantSave(page, record);
      await page.reload();
      await firstScreen(page).waitFor({ timeout: 15000 });
      const line = page.getByText(REFUSED_LINE);
      await line.waitFor({ timeout: 5000 }).catch(() => undefined);
      check(await line.isVisible(), `${what}: the first screen does not say "${REFUSED_LINE}"`);
      check((await resumeMap(page).count()) === 0, `${what} is offered as a resume button`);
      await page.reload();
      await firstScreen(page).waitFor({ timeout: 15000 });
      await page.waitForTimeout(500);
      check((await page.getByText(REFUSED_LINE).count()) === 0, `${what}: a second reload still says the save was refused`);
      check((await page.evaluate((key) => localStorage.getItem(key), MAP_PLAYING_KEY)) === null, `${what}: the map career's flag is still set`);
      check((await resumeMap(page).count()) === 0, `${what}: a second reload offers a map resume button`);
      notes.push(`${what} was refused once, then forgotten`);
    }
    noLabEntry(urls);
    consoleClean(bad);
    return notes.join("; ");
  } finally {
    leftOpen.push(context);
  }
};

/** 4. A whole career. */
const wholeCareerRun = async (browser) => {
  const { context, page, bad, urls } = await freshPage(browser);
  try {
    await page.goto(`${BASE}/`);
    await startFromMenu(page, CAREER_MODE, 1);
    await phaseIs(page, ["choosing"]);
    const candidates = await probe(page, "candidates");
    await chooseFromList(page);
    check((await probe(page, "hq")) === candidates[0], `the first in the list made ${await probe(page, "hq")} the home, not the generator's ${candidates[0]}`);
    const endLine = page.getByText(/^(You win|Career over) · \d{4}$/);
    let years = 0;
    for (let year = FIRST_YEAR; years < MOST_YEARS; year++) {
      if ((await endLine.count()) > 0) break;
      await endButton(page, year).waitFor({ timeout: 15000 });
      const report = await endYear(page, year);
      years += 1;
      const close = report.getByRole("button", { name: /^(Plan \d{4}|See how it ended)$/ });
      const name = (await close.innerText()).trim();
      await closeDialog(page, name);
      if (name === "See how it ended") break;
    }
    await endLine.waitFor({ timeout: 10000 });
    const words = (await endLine.textContent()).trim();
    const endYearShown = Number(words.slice(-4));
    check(endYearShown >= FIRST_YEAR && endYearShown <= LAST_YEAR, `the end screen is dated ${endYearShown}`);
    check(years <= MOST_YEARS, `${years} years were played`);
    await page.waitForTimeout(300);
    await shot(page, "map-career-end-1280x800.png");
    noLabEntry(urls);
    consoleClean(bad);
    return `"${words}" after ${years} years`;
  } finally {
    leftOpen.push(context);
  }
};

/** 5. The classic career beside the map career. */
const classicRun = async (browser) => {
  const { context, page, bad, urls } = await freshPage(browser);
  try {
    await page.goto(`${BASE}/`);
    await startFromMenu(page, CLASSIC_MODE, 1);
    await endButton(page, FIRST_YEAR).waitFor({ timeout: 15000 });
    await page.locator("[data-office]").waitFor({ timeout: 15000 });
    check((await page.locator("[data-office]").count()) === 1, "the classic career has no [data-office]");
    // A year played: it plays out, then its summary.
    await page.waitForTimeout(SETTLE_MS);
    await endButton(page, FIRST_YEAR).click();
    await dialog(page).waitFor({ timeout: 30000 });
    await closeDialog(page, `Plan ${FIRST_YEAR + 1}`);
    await endButton(page, FIRST_YEAR + 1).waitFor();
    // The classic career's "New game" opens its choices in the header, not in a dialog.
    await page.getByRole("button", { name: "New game", exact: true }).click();
    await page.getByRole("button", { name: "Save and leave", exact: true }).click();
    await firstScreen(page).waitFor();
    await page.waitForTimeout(500);
    check(await page.getByRole("button", { name: "Resume your classic career (1991)", exact: true }).isVisible(), 'the first screen does not offer "Resume your classic career (1991)"');
    check((await resumeMap(page).count()) === 0, "the first screen offers a map resume button with no map career saved");

    // Career starts a map career beside it.
    await startFromMenu(page, CAREER_MODE, 1);
    await phaseIs(page, ["choosing"]);
    await mapRunning(page);
    check((await page.locator("[data-office]").count()) === 0, "the map career shows a [data-office]");
    const candidates = await probe(page, "candidates");
    await chooseFromList(page);
    const home = await probe(page, "hq");
    check(home === candidates[0], `the home is ${home}, not ${candidates[0]}`);

    // A reload reopens the map career, not the classic career the classic store reopens for a lone save.
    await saved(page, { kind: "home", city: home });
    await page.reload();
    await phaseIs(page, ["planning"]);
    await endButton(page, FIRST_YEAR).waitFor({ timeout: 15000 });
    check((await probe(page, "hq")) === home, `after the reload the home is ${await probe(page, "hq")}, not ${home}`);
    check((await page.locator("[data-office]").count()) === 0, "after the reload the classic career's office is on the page");
    check((await endButton(page, FIRST_YEAR + 1).count()) === 0, 'after the reload the classic career\'s "End 1991" is on the page');

    await page.getByRole("button", { name: "New game", exact: true }).click();
    await closeDialog(page, "Save and leave");
    await firstScreen(page).waitFor();
    await page.waitForTimeout(500);
    const buttons = await page.getByRole("button", { name: /^Resume your/ }).allInnerTexts();
    const names = buttons.map((label) => label.trim());
    check(names.includes("Resume your career (1990)") && names.includes("Resume your classic career (1991)"), `the first screen offers ${JSON.stringify(names)}`);
    noLabEntry(urls);
    consoleClean(bad);
    return `classic office and a year; map career reopened by a reload ahead of the classic save; offers ${names.join(" and ")}`;
  } finally {
    leftOpen.push(context);
  }
};

/** 6. The race. */
const raceRun = async (browser) => {
  const { context, page, bad, urls } = await freshPage(browser);
  try {
    await page.goto(`${BASE}/`);
    await startFromMenu(page, RACE_MODE, RACE_SEED, "Race Co");
    await endButton(page, "Q1").waitFor({ timeout: 15000 });
    await page.waitForTimeout(500);
    const map = urls.find((url) => MAP_CHUNK.test(url));
    check(map === undefined, `the race requested ${map}`);
    noLabEntry(urls);
    const scripts = [...new Set(urls.map((url) => new URL(url).pathname).filter((path) => /^\/assets\/[^/]+\.js$/.test(path)))];
    check(scripts.length > 0, "the race requested no script under assets/");
    for (const path of scripts) {
      const text = readFileSync(resolve(ROOT, `dist${path}`), "utf8");
      for (const words of MAP_WORDS_IN_SCRIPT) check(!text.includes(words), `the race's ${path} holds "${words}"`);
    }
    // The search can find them: some chunk of the build holds each.
    const built = readdirSync(resolve(ROOT, "dist/assets")).filter((name) => name.endsWith(".js")).map((name) => readFileSync(resolve(ROOT, "dist/assets", name), "utf8"));
    for (const words of MAP_WORDS_IN_SCRIPT) check(built.some((text) => text.includes(words)), `no chunk of the build holds "${words}", so the search proves nothing`);
    consoleClean(bad);
    return `"End Q1" shown; ${scripts.length} scripts, none of the map career's`;
  } finally {
    leftOpen.push(context);
  }
};

/** Run 7's check on one machine: the Mode group without "Classic career", and Career as today's career. */
const todaysCareerOnly = async (browser, options, where) => {
  const { context, page, bad, urls } = await freshPage(browser, options);
  try {
    await page.goto(`${BASE}/`);
    await firstScreen(page).waitFor();
    const labels = (await modes(page).getByRole("button").allInnerTexts()).map((label) => label.split("\n")[0].trim());
    check(JSON.stringify(labels) === JSON.stringify(["Quick race", "Career"]), `${where}: the Mode group reads ${JSON.stringify(labels)}`);
    await startFromMenu(page, CAREER_MODE, 1);
    await endButton(page, FIRST_YEAR).waitFor({ timeout: 15000 });
    await page.waitForTimeout(500);
    check((await page.locator("canvas").count()) === 0, `${where}: the career draws a canvas`);
    check((await page.evaluate(() => window.__mapCareer === undefined)), `${where}: the map career's probe is on the page`);
    const map = urls.find((url) => MAP_CHUNK.test(url));
    check(map === undefined, `${where}: the career requested ${map}`);
    check(bad.length === 0, `${where}: console: ${bad.join(" | ")}`);
    return `${where}: ${labels.join(", ")}; Career is today's, no canvas`;
  } finally {
    leftOpen.push(context);
  }
};

/** 7. A phone, and a desktop without WebGL. */
const phoneRun = async (browser) => {
  const phone = await todaysCareerOnly(browser, { device: IPHONE }, "iPhone 13");
  const bare = await chromium.launch({ args: ["--disable-3d-apis"] });
  try {
    const noGl = await todaysCareerOnly(bare, {}, "1280x800 without WebGL");
    return `${phone}; ${noGl}`;
  } finally {
    await bare.close();
  }
};

/** Two answers of the probe hold the same. */
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
/** The summary line of the Orders panel's "Dev teams" group: "1 of 1 dev team · $50K a year". */
const teamsSummary = (page) => ordersPanel(page).locator("h3", { hasText: "Dev teams" }).locator("xpath=following-sibling::p[1]");
/** A tab of the column: "Plan" (the orders), "City" (the selected tile) or "Rivals". */
const showTab = (page, name) => page.getByRole("group", { name: "Show" }).getByRole("button", { name, exact: true }).click();
/** Of `tiles`, those the player does not have in view. */
const notInView = (page, tiles) => page.evaluate((tiles) => tiles.filter((tile) => !window.__mapCareer.inView(tile)), tiles);
/** A dev team's mark sits this near the point its tile is drawn at, at most, on a map seen whole: about a tile, in CSS px. */
const MARK_NEAR_PX = 40;
/** "Show" leaves a tile at least this far inside the canvas, in CSS px (src/world/map/MapWorld.ts, SHOW_TILE_MARGIN). */
const SHOW_MARGIN_PX = 48;
/**
 * The dev teams' marks on the page (src/ui/map/MapTeamMarks.tsx): each one's seat, tile, number and title, its centre
 * in the canvas's CSS px, and whether the whole of it is inside the canvas's box.
 */
const teamMarksOn = (page) =>
  page.evaluate(() => {
    const canvas = document.querySelector('[data-tutorial="map"] canvas')?.getBoundingClientRect();
    if (canvas === undefined) return [];
    return [...document.querySelectorAll("[data-team-mark]")].map((mark) => {
      const box = mark.getBoundingClientRect();
      return {
        seat: Number(mark.dataset.teamSeat),
        tile: Number(mark.dataset.teamMark.split(":")[1]),
        text: mark.textContent,
        // The hover card names a team now; a chip keeps its words in `data-team-title`, with no native tip of its own.
        title: mark.dataset.teamTitle ?? "",
        x: box.left + box.width / 2 - canvas.left,
        y: box.top + box.height / 2 - canvas.top,
        inside: box.left >= canvas.left && box.top >= canvas.top && box.right <= canvas.right && box.bottom <= canvas.bottom,
      };
    });
  });
/** Waits, 5 s at most, until the page shows `count` marks of the player's teams (`own`) or of the rivals'. */
const marksShown = (page, own, count) =>
  page
    .waitForFunction(
      ([own, count]) => [...document.querySelectorAll("[data-team-mark]")].filter((mark) => (mark.dataset.teamSeat === "0") === own).length === count,
      [own, count],
      { timeout: 5000 },
    )
    .catch(() => undefined);
/**
 * Whether an element is wholly inside the visible part of the column it scrolls in (its nearest ancestor that
 * scrolls) and of the window, to within a pixel, once that has been so for a moment or 2 s have passed: nothing here
 * scrolls it.
 */
const wholeInColumn = (locator) =>
  locator.evaluate(
    (element) =>
      new Promise((done) => {
        let column = element.parentElement;
        while (column !== null && !/(auto|scroll)/.test(getComputedStyle(column).overflowY)) column = column.parentElement;
        const until = Date.now() + 2000;
        const look = () => {
          const box = element.getBoundingClientRect();
          const within = column === null ? { top: 0, bottom: window.innerHeight } : column.getBoundingClientRect();
          const top = Math.max(0, within.top);
          const bottom = Math.min(window.innerHeight, within.bottom);
          const whole = box.height > 0 && box.top >= top - 1 && box.bottom <= bottom + 1;
          if (whole || Date.now() > until) done({ whole, box: { top: Math.round(box.top), bottom: Math.round(box.bottom) }, column: { top: Math.round(top), bottom: Math.round(bottom) } });
          else setTimeout(look, 50);
        };
        look();
      }),
  );
/** The column the Orders panel scrolls in, back at its top: where a player who has read the year's figures leaves it. */
const columnToTop = (page) =>
  ordersPanel(page).evaluate((element) => {
    let column = element.parentElement;
    while (column !== null && !/(auto|scroll)/.test(getComputedStyle(column).overflowY)) column = column.parentElement;
    column?.scrollTo(0, 0);
  });
/** The camera drawn back as far as it goes, the pointer over the middle of the map; then the map at rest. */
const zoomOut = async (page) => {
  const canvas = await mapCanvas(page).boundingBox();
  must(canvas !== null, "the map has no canvas");
  await page.mouse.move(canvas.x + canvas.width / 2, canvas.y + canvas.height / 2);
  for (let i = 0; i < ZOOM_WHEELS + 2; i++) await page.mouse.wheel(0, WHEEL_STEP_PX);
  await mapAtRest(page);
};

/**
 * Run 8's first year on `seed`, from the first screen to 1991's planning: steps 1 to 3, then "End 1990" and its
 * report. Returns the tile the team stands on, how many of the rivals' teams stand out of the player's view in 1991,
 * and what the year did, in words.
 */
const firstTeamYear = async (page, seed) => {
  const on = `seed ${seed}`;
  await beginChoice(page, seed);
  await chooseFromList(page);
  await mapRunning(page);
  const home = await probe(page, "hq");
  const hqTile = await probe(page, "cityTile", home);
  must(hqTile !== null, `${on}: the headquarters' city, ${home}, has no tile`);

  // 1. A hire on the canvas. Nothing has a van yet: the player moves first, and has hired nobody.
  await clickTile(page, hqTile);
  const before = await mapAtRest(page);
  must(before !== null, `${on}: the map has no figures`);
  check(before.rested, `${on}: before the hire the map never came to rest`);
  const vansBefore = await probe(page, "sceneUnits");
  check(same(vansBefore, []), `${on}: before any hire the map draws the vans ${JSON.stringify(vansBefore)}`);
  const marksBefore = await teamMarksOn(page);
  check(marksBefore.length === 0, `${on}: before any hire the page shows the dev teams' marks ${JSON.stringify(marksBefore)}`);
  const hireable = await probe(page, "hireable");
  check(same(hireable, [home]), `${on}: hireable() is ${JSON.stringify(hireable)}, not the headquarters' city alone, ${home}`);
  const ordersBefore = await probe(page, "ordersLeft");
  await giveOrder(page, /^Hire a dev team here/);
  await page.waitForFunction((tile) => window.__mapCareer.sceneUnits()?.some((van) => van.seat === 0 && van.tile === tile), hqTile, { timeout: 5000 }).catch(() => undefined);
  const hired = await probe(page, "units");
  check(same(hired, [{ number: 1, tile: hqTile, movesLeft: TEAM_MOVES }]), `${on}: after the hire units() is ${JSON.stringify(hired)}, not Dev team 1 on tile ${hqTile} with ${TEAM_MOVES} moves`);
  check((await probe(page, "ordersLeft")) === ordersBefore - 1, `${on}: after the hire ${await probe(page, "ordersLeft")} orders are left, not ${ordersBefore - 1}`);
  const vans = await probe(page, "sceneUnits");
  check(Array.isArray(vans) && vans.some((van) => van.seat === 0 && van.tile === hqTile), `${on}: the map draws no van of the player's on tile ${hqTile}: ${JSON.stringify(vans)}`);
  const reach = await probe(page, "reachable", 1);
  const reachDrawn = await probe(page, "sceneReach");
  check(same(reachDrawn, reach), `${on}: with the headquarters selected the map draws the reach ${JSON.stringify(reachDrawn)}, not reachable(1), ${JSON.stringify(reach)}`);
  // The team's mark: one, with its number and its name, whole inside the canvas, by its van.
  await marksShown(page, true, 1);
  const marks = await teamMarksOn(page);
  const hqAt = await probe(page, "project", hqTile);
  check(
    marks.length === 1 && marks[0].seat === 0 && marks[0].tile === hqTile && marks[0].text === "1" && marks[0].title === "Dev team 1" && marks[0].inside,
    `${on}: after the hire the page shows the marks ${JSON.stringify(marks)}, not one for Dev team 1 on tile ${hqTile}, with its number, inside the canvas`,
  );
  if (marks.length === 1 && hqAt !== null) {
    const away = Math.hypot(marks[0].x - hqAt.x, marks[0].y - hqAt.y);
    check(away <= MARK_NEAR_PX, `${on}: Dev team 1's mark is ${Math.round(away)} px from where its tile is drawn, more than ${MARK_NEAR_PX}`);
  }

  // What a van costs: its mesh, and the same once more in the shadow pass. The count itself is the career's, not pinned.
  const after = await mapAtRest(page);
  must(after !== null, `${on}: the map has no figures after the hire`);
  check(after.rested, `${on}: after the hire the map never came to rest`);
  const lit = before.shadows && after.shadows;
  const unlit = !before.shadows && !after.shadows;
  check(lit || unlit, `${on}: the shadows went off between the readings before and after the hire (${before.drawCalls} and ${after.drawCalls} draw calls), which then do not say what a van costs`);
  if (lit || unlit) {
    const more = lit ? 2 : 1;
    check(after.drawCalls === before.drawCalls + more, `${on}: with a van the map takes ${after.drawCalls} draw calls, not ${before.drawCalls} + ${more} (shadows ${lit ? "on" : "off"})`);
  }
  check(after.drawCalls <= TEAM_DRAW_CALLS_MOST, `${on}: with a van and a tile selected the map takes ${after.drawCalls} draw calls, more than ${TEAM_DRAW_CALLS_MOST}`);

  // The whole map at both desktop sizes, the headquarters selected and the reach on.
  await page.waitForTimeout(500);
  await shot(page, "map-career-teams-1280x800.png");
  await page.setViewportSize(SMALL_DESKTOP);
  await page.waitForTimeout(800);
  await shot(page, "map-career-teams-1024x768.png");
  await page.setViewportSize(DESKTOP);
  await page.waitForTimeout(300);

  // 2. A walk to the farthest tile in reach. Its button asks nothing.
  const far = await probe(page, "farthest", 1);
  must(far !== null, `${on}: Dev team 1 can walk nowhere from the headquarters`);
  await columnToTop(page);
  await clickTile(page, far);
  const walk = ordersPanel(page).getByRole("button", { name: /^Move Dev team 1 here/ });
  await walk.waitFor({ timeout: 5000 });
  // The walk's button came into view in the column by itself, with the click on the tile: the column was at its top,
  // and nothing here has scrolled it.
  const seen = await wholeInColumn(walk);
  check(seen.whole, `${on}: at ${DESKTOP.width}x${DESKTOP.height}, after the click on a tile in reach, the walk's button is at ${JSON.stringify(seen.box)}, not wholly in the column's visible part, ${JSON.stringify(seen.column)}`);
  // The same at the smaller desktop: the column back at its top, as a player may leave it, the team's own tile selected,
  // then the tile in reach again.
  await page.setViewportSize(SMALL_DESKTOP);
  await page.waitForTimeout(800);
  await columnToTop(page);
  await clickTile(page, hqTile);
  await ordersPanel(page).getByRole("button", { name: /^Disband Dev team 1/ }).waitFor({ timeout: 5000 });
  const ownTile = await wholeInColumn(ordersPanel(page).getByRole("button", { name: /^Disband Dev team 1/ }));
  await clickTile(page, far);
  await walk.waitFor({ timeout: 5000 });
  const seenSmall = await wholeInColumn(walk);
  check(seenSmall.whole, `${on}: at ${SMALL_DESKTOP.width}x${SMALL_DESKTOP.height}, after the click on a tile in reach, the walk's button is at ${JSON.stringify(seenSmall.box)}, not wholly in the column's visible part, ${JSON.stringify(seenSmall.column)}`);
  // With the team's own tile selected the group offers only a disband: nothing was brought into view for it, so the
  // button that then came into view was brought there by the click on the tile in reach.
  check(!ownTile.whole, `${on}: at ${SMALL_DESKTOP.width}x${SMALL_DESKTOP.height}, the column at its top, "Disband Dev team 1" was in view already (${JSON.stringify(ownTile.box)} in ${JSON.stringify(ownTile.column)}): the walk's button was not shown to come into view by itself`);
  await page.setViewportSize(DESKTOP);
  await page.waitForTimeout(300);
  const walkWords = (await walk.locator("span").first().innerText()).trim();
  const cost = walkWords.match(/\((\d+) of (\d+) moves\)$/);
  must(cost !== null, `${on}: the walk's button reads "${walkWords}", with no cost`);
  must(await walk.isEnabled(), `${on}: "${walkWords}" is blocked: ${await walk.getAttribute("title")}`);
  await walk.click();
  await page.waitForFunction((tile) => window.__mapCareer.sceneUnits()?.some((van) => van.seat === 0 && van.tile === tile), far, { timeout: 5000 }).catch(() => undefined);
  check((await dialog(page).count()) === 0, `${on}: "${walkWords}" asked a question`);
  const walked = await probe(page, "units");
  const movesLeft = Number(cost[2]) - Number(cost[1]);
  check(same(walked, [{ number: 1, tile: far, movesLeft }]), `${on}: after "${walkWords}" units() is ${JSON.stringify(walked)}, not Dev team 1 on tile ${far} with ${movesLeft} moves left`);
  const sight = await probe(page, "sight", 1);
  const unseen = await notInView(page, sight);
  check(sight.length > 0 && unseen.length === 0, `${on}: of the ${sight.length} tiles in Dev team 1's sight, ${unseen.length} are not in view: ${unseen.join(", ")}`);
  await showTab(page, "City");
  const tileWords = await page.locator('section[aria-label="Selected tile"]').textContent();
  check(tileWords.includes("Your dev teams here: 1."), `${on}: the City panel does not say "Your dev teams here: 1.": ${JSON.stringify(tileWords)}`);
  await showTab(page, "Plan");
  // The team's tile is still the one selected: the reach drawn is what its moves left allow, and none with none left.
  const reachLeft = await probe(page, "reachable", 1);
  const reachLeftDrawn = (await probe(page, "sceneReach")) ?? [];
  check(same(reachLeftDrawn, reachLeft), `${on}: after the walk the map draws the reach ${JSON.stringify(reachLeftDrawn)}, not reachable(1), ${JSON.stringify(reachLeft)}`);

  // 3. A reload mid-year: the team where it stands, with its moves left.
  await saved(page, { kind: "unit", number: 1, tile: far });
  await page.reload();
  await phaseIs(page, ["planning"]);
  await endButton(page, FIRST_YEAR).waitFor({ timeout: 15000 });
  check((await probe(page, "year")) === FIRST_YEAR, `${on}: after the reload the year is ${await probe(page, "year")}, not ${FIRST_YEAR}`);
  check(same(await probe(page, "units"), walked), `${on}: after the reload units() is ${JSON.stringify(await probe(page, "units"))}, not ${JSON.stringify(walked)}`);
  const summary = (await teamsSummary(page).textContent()).trim();
  check(/^1 of 1 dev team\b/.test(summary), `${on}: after the reload the "Dev teams" group says "${summary}", not "1 of 1 dev team"`);
  // No tile is selected after a reload. A click on the team's mark selects its tile: the group then offers its disband.
  await mapRunning(page);
  await marksShown(page, true, 1);
  const disband = ordersPanel(page).getByRole("button", { name: /^Disband Dev team 1/ });
  check((await disband.count()) === 0, `${on}: after the reload, before any click, the team's tile is selected already: "Disband Dev team 1" is offered`);
  const ownMark = page.locator('[data-team-mark][data-team-seat="0"]');
  check((await ownMark.count()) === 1, `${on}: after the reload the page shows ${await ownMark.count()} marks of the player's teams, not one`);
  if ((await ownMark.count()) === 1) {
    await ownMark.click();
    const offered = await disband.waitFor({ timeout: 5000 }).then(() => true, () => false);
    check(offered, `${on}: a click on Dev team 1's mark did not select its tile: "Disband Dev team 1" is not offered`);
  }

  // 4, its first half. 1990 ends: the report shows what the team cost; then the rivals' vans, only where the player sees.
  const report = await endYear(page, FIRST_YEAR);
  const reportWords = await report.textContent();
  for (const line of ["Dev teams hired", "Dev team upkeep"]) check(reportWords.includes(line), `${on}: ${FIRST_YEAR}'s report has no "${line}"`);
  await closeDialog(page, `Plan ${FIRST_YEAR + 1}`);
  await endButton(page, FIRST_YEAR + 1).waitFor();
  await mapRunning(page);
  const rivalVans = ((await probe(page, "sceneUnits")) ?? []).filter((van) => van.seat !== 0);
  const outOfView = await notInView(page, rivalVans.map((van) => van.tile));
  check(outOfView.length === 0, `${on}: the map draws a rival's van on tiles the player does not have in view: ${outOfView.join(", ")}`);
  const hidden = await probe(page, "hiddenRivalUnits");
  // The rivals' marks, the whole map on the canvas: one for each van drawn, on its tile, and so none for a team out of
  // view, whose tile holds no van.
  await marksShown(page, false, rivalVans.length);
  const rivalMarks = (await teamMarksOn(page)).filter((mark) => mark.seat !== 0);
  const markedOutOfView = await notInView(page, rivalMarks.map((mark) => mark.tile));
  check(markedOutOfView.length === 0, `${on}: the page marks a rival's dev team on tiles the player does not have in view: ${markedOutOfView.join(", ")}`);
  const tilesOf = (list) => list.map((each) => `${each.seat}:${each.tile}`).sort();
  check(
    same(tilesOf(rivalMarks), tilesOf(rivalVans)),
    `${on}: the rivals' marks are on ${JSON.stringify(tilesOf(rivalMarks))} (seat:tile), not on the rivals' vans' tiles, ${JSON.stringify(tilesOf(rivalVans))}; ${hidden} of the rivals' teams are out of view`,
  );
  check(rivalMarks.every((mark) => mark.text === "" && /'s dev team$/.test(mark.title)), `${on}: a rival's mark shows a number, or is not named for its company: ${JSON.stringify(rivalMarks)}`);
  return { tile: far, hidden, words: `"${walkWords}", ${after.drawCalls} draw calls with the van (${before.drawCalls} before it); ${rivalVans.length} of the rivals' vans in view in ${FIRST_YEAR + 1}, ${hidden} teams out of view` };
};

/** Run 8, steps 1 to 4, on one page. */
const teamsOnTheMap = async (browser) => {
  const { context, page, bad, urls } = await freshPage(browser);
  try {
    // The first seed that leaves a rival's dev team out of the player's view in 1991.
    let found = null;
    for (const each of SEEDS) {
      const year = await firstTeamYear(page, each);
      if (year.hidden > 0) {
        found = { seed: each, ...year };
        break;
      }
      // Every rival's team is in view: this career is given up and the next seed tried.
      await page.getByRole("button", { name: "New game", exact: true }).click();
      await closeDialog(page, "Abandon game");
    }
    must(found !== null, `no seed of ${SEEDS[0]} to ${SEEDS[SEEDS.length - 1]} leaves a rival's dev team out of the player's view in ${FIRST_YEAR + 1}`);
    if (found.seed !== 1) console.log(`  run 8 plays seed ${found.seed}: on seed 1 every rival's dev team is in the player's view in ${FIRST_YEAR + 1}`);

    // 4, the rest. The team's tile selected in 1991: the reach drawn is a new year's.
    await clickTile(page, found.tile);
    await page.waitForFunction(() => window.__mapCareer.sceneReach() !== null, null, { timeout: 5000 }).catch(() => undefined);
    const reach = await probe(page, "reachable", 1);
    const reachDrawn = await probe(page, "sceneReach");
    check(reach.length > 0 && same(reachDrawn, reach), `in ${FIRST_YEAR + 1}, the team's tile selected, the map draws the reach ${JSON.stringify(reachDrawn)}, not reachable(1), ${JSON.stringify(reach)}`);

    // A rival's van from near, if one is in view. The zoom moves the camera and not the selection, and nothing after
    // it on this page clicks the canvas.
    const rival = ((await probe(page, "sceneUnits")) ?? []).find((van) => van.seat !== 0);
    if (rival !== undefined) {
      await zoomOn(page, rival.tile);
      await shot(page, "map-career-teams-rival-1280x800.png");
      check(same(await probe(page, "sceneReach"), reach), `after the zoom the map draws the reach ${JSON.stringify(await probe(page, "sceneReach"))}: the team's tile is no longer the one selected`);
    }

    // "Show", from a far corner. The camera drawn back, then brought in on the tile drawn farthest from the team's: the
    // team's tile is off the canvas, and so is its mark. "Show Dev team 1" brings the tile, and the mark, back onto it.
    await zoomOut(page);
    const corner = await page.evaluate((team) => {
      const found = window.__mapCareer;
      const canvas = document.querySelector('[data-tutorial="map"] canvas').getBoundingClientRect();
      const from = found.project(team);
      let far = null;
      for (let tile = 0; tile < found.stats().tiles; tile++) {
        const at = found.project(tile);
        if (at === null || at.x < 0 || at.y < 0 || at.x > canvas.width || at.y > canvas.height) continue;
        const away = Math.hypot(at.x - from.x, at.y - from.y);
        if (far === null || away > far.away) far = { tile, away };
      }
      return far?.tile ?? null;
    }, found.tile);
    must(corner !== null, "with the camera drawn back no tile is drawn on the canvas");
    await zoomOn(page, corner);
    const size = await mapCanvas(page).boundingBox();
    const inside = (at) => (at === null ? -Infinity : Math.min(at.x, at.y, size.width - at.x, size.height - at.y));
    const awayAt = await probe(page, "project", found.tile);
    must(inside(awayAt) < 0, `zoomed in on tile ${corner}, the team's tile is still drawn on the canvas, at ${JSON.stringify(awayAt)}`);
    await marksShown(page, true, 0);
    const marksAway = (await teamMarksOn(page)).filter((mark) => mark.seat === 0);
    check(marksAway.length === 0, `with the team's tile off the canvas its mark is still on the page: ${JSON.stringify(marksAway)}`);
    await ordersPanel(page).getByRole("button", { name: "Show Dev team 1", exact: true }).click();
    await marksShown(page, true, 1);
    await mapAtRest(page);
    const backAt = await probe(page, "project", found.tile);
    check(inside(backAt) >= SHOW_MARGIN_PX, `after "Show Dev team 1" the team's tile is drawn at ${JSON.stringify(backAt)}, not at least ${SHOW_MARGIN_PX} px inside the canvas (${size.width}x${size.height})`);
    const marksBack = (await teamMarksOn(page)).filter((mark) => mark.seat === 0);
    check(
      marksBack.length === 1 && marksBack[0].inside && marksBack[0].tile === found.tile,
      `after "Show Dev team 1" the page shows the player's marks ${JSON.stringify(marksBack)}, not Dev team 1's inside the canvas`,
    );
    check(same(await probe(page, "sceneReach"), reach), `after "Show Dev team 1" the map draws the reach ${JSON.stringify(await probe(page, "sceneReach"))}: the team's tile is no longer the one selected`);

    // "End 1991" with the team's tile still selected. The store is planning 1992 within moments, the team's moves new,
    // while the strip still shows 1991's moves: no reach is drawn until the strip is gone.
    await endButton(page, FIRST_YEAR + 1).click();
    await page.waitForFunction((year) => window.__mapCareer.phase() === "planning" && window.__mapCareer.year() === year, FIRST_YEAR + 2, { timeout: 15000 });
    const ended = await page.evaluate(() => ({
      strip: document.querySelector('section[aria-label="Your rivals move"]') !== null,
      reach: window.__mapCareer.sceneReach(),
    }));
    check(ended.strip, `once ${FIRST_YEAR + 2} was open the rivals' strip was gone already: nothing was read with it up`);
    check(ended.reach === null, `with the rivals' strip up after "End ${FIRST_YEAR + 1}" the map draws the reach ${JSON.stringify(ended.reach)}`);
    await skipButton(page).click();

    noLabEntry(urls);
    consoleClean(bad);
    return `seed ${found.seed}: ${found.words}; a new year's reach of ${reach.length} tiles, ${rival === undefined ? "no rival's van in view to zoom in on" : `a rival's van on tile ${rival.tile} from near`}, "Show" from tile ${corner}, no reach with the strip up`;
  } finally {
    leftOpen.push(context);
  }
};

/** Run 8, step 5, on its own page: a save from before dev teams, then the van from near. */
const saveBeforeTeams = async (browser) => {
  const { context, page, bad, urls } = await freshPage(browser);
  try {
    await beginChoice(page, 1);
    await chooseFromList(page);
    const home = await probe(page, "hq");
    await saved(page, { kind: "home", city: home });
    // No order has been given, so the page writes nothing more until one is.
    const was = await rewriteSave(page, BEFORE_TEAMS_VERSION);
    check(was.version === MAP_SAVE_VERSION && was.units === 0, `the save rewritten was of version ${was.version} with ${was.units} teams, not of version ${MAP_SAVE_VERSION} with none`);
    await page.reload();
    // A save the build refuses leaves the first screen up, with its line.
    const resumed = await phaseIs(page, ["planning"]).then(() => true, () => false);
    must(resumed, `the save from before dev teams was not resumed${(await page.getByText(REFUSED_LINE).count()) > 0 ? `: the first screen says "${REFUSED_LINE}"` : ""}`);
    await endButton(page, FIRST_YEAR).waitFor({ timeout: 15000 });
    check((await probe(page, "year")) === FIRST_YEAR, `the save from before dev teams resumed in ${await probe(page, "year")}, not ${FIRST_YEAR}`);
    check((await probe(page, "hq")) === home, `the save from before dev teams resumed with the home ${await probe(page, "hq")}, not ${home}`);
    check(same(await probe(page, "units"), []), `the save from before dev teams resumed with the teams ${JSON.stringify(await probe(page, "units"))}`);
    // A resume writes nothing: the record read was the old one, and it is the old one still.
    const old = await saved(page, { kind: "version", version: BEFORE_TEAMS_VERSION }).then(() => true, () => false);
    check(old, `after the resume, before any order, the save is no longer of version ${BEFORE_TEAMS_VERSION}`);

    // One hire: the next save holds the team, and is this build's.
    await mapRunning(page);
    const hqTile = await probe(page, "cityTile", home);
    await clickTile(page, hqTile);
    await giveOrder(page, /^Hire a dev team here/);
    await saved(page, { kind: "unit", number: 1, tile: hqTile });
    await saved(page, { kind: "version", version: MAP_SAVE_VERSION });

    // The van beside the headquarters' banner, from as near as the camera goes, at both desktop sizes: this page's last
    // act. Nothing has zoomed since the page was loaded, so the map is drawn in the frame a career opens on.
    const whole = await mapScale(page);
    await zoomOn(page, hqTile);
    const near = await mapScale(page);
    must(whole !== null && near !== null, "the map has no world to read its scale from");
    check(Math.abs(near / whole - MAP_ZOOM_MAX) < 0.01, `zoomed in as far as the camera goes, the map is drawn ${(near / whole).toFixed(2)} times as large as in the frame the career opened on, not ${MAP_ZOOM_MAX} times`);
    await shot(page, "map-career-teams-zoom-1280x800.png");
    await page.setViewportSize(SMALL_DESKTOP);
    await page.waitForTimeout(800);
    await shot(page, "map-career-teams-zoom-1024x768.png");

    noLabEntry(urls);
    consoleClean(bad);
    return `a save of version ${BEFORE_TEAMS_VERSION} with no teams resumed in ${FIRST_YEAR} with none, and a hire saved it as version ${MAP_SAVE_VERSION}`;
  } finally {
    leftOpen.push(context);
  }
};

/** 8. Dev teams. */
const teamsRun = async (browser) => {
  const onTheMap = await teamsOnTheMap(browser);
  const oldSave = await saveBeforeTeams(browser);
  return `${onTheMap}; ${oldSave}`;
};

/**
 * Run 9 on one seed, on a page of its own: the first candidate, in 1990 a hire at the headquarters and a walk to the
 * farthest tile in reach, the City panel and the ground there; then years until a report counts the users the teams won.
 * Answers `{ gaveWay }`, in words, when the seed cannot carry the run (the player goes out first, or no report counts
 * them within GROUND_YEARS_MOST years); otherwise what the run found.
 */
const groundOnSeed = async (browser, seed) => {
  const { context, page, bad, urls } = await freshPage(browser);
  // A page that gives way is closed at once; the one that carries the run through, or stops it, stays for the report.
  let keep = true;
  try {
    const on = `seed ${seed}`;
    await beginChoice(page, seed);
    await chooseFromList(page);
    await mapRunning(page);
    const home = await probe(page, "hq");
    const hqTile = await probe(page, "cityTile", home);
    must(hqTile !== null, `${on}: the headquarters' city, ${home}, has no tile`);

    // 1990: a hire at the headquarters, then a walk to the farthest tile in reach, as run 8 takes them.
    await clickTile(page, hqTile);
    await giveOrder(page, /^Hire a dev team here/);
    await page.waitForFunction(() => window.__mapCareer.units().length === 1, null, { timeout: 5000 }).catch(() => undefined);
    const hired = await probe(page, "units");
    check(same(hired, [{ number: 1, tile: hqTile, movesLeft: TEAM_MOVES }]), `${on}: after the hire units() is ${JSON.stringify(hired)}, not Dev team 1 on tile ${hqTile} with ${TEAM_MOVES} moves`);
    const far = await probe(page, "farthest", 1);
    must(far !== null, `${on}: Dev team 1 can walk nowhere from the headquarters`);
    await columnToTop(page);
    await clickTile(page, far);
    const walk = ordersPanel(page).getByRole("button", { name: /^Move Dev team 1 here/ });
    await walk.waitFor({ timeout: 5000 });
    const walkWords = (await walk.locator("span").first().innerText()).trim();
    must(await walk.isEnabled(), `${on}: "${walkWords}" is blocked: ${await walk.getAttribute("title")}`);
    await walk.click();
    await page.waitForFunction((tile) => window.__mapCareer.units().some((unit) => unit.tile === tile), far, { timeout: 5000 }).catch(() => undefined);
    const walked = await probe(page, "units");
    check(walked.length === 1 && walked[0].tile === far, `${on}: after "${walkWords}" units() is ${JSON.stringify(walked)}, not Dev team 1 on tile ${far}`);

    // The team's tile is still the one selected: the City panel speaks of the ground there, and the ground is in view.
    await showTab(page, "City");
    const tileWords = await page.locator('section[aria-label="Selected tile"]').textContent();
    check(tileWords.includes(GROUND_WORDS), `${on}: the City panel does not say "${GROUND_WORDS}" on the team's tile: ${JSON.stringify(tileWords)}`);
    await showTab(page, "Plan");
    const ground = await probe(page, "groundTiles");
    check(ground.includes(far), `${on}: groundTiles() is ${JSON.stringify(ground)}, which does not hold the team's tile, ${far}`);
    const unseen = await notInView(page, ground);
    check(ground.length > 0 && unseen.length === 0, `${on}: of the ${ground.length} tiles of the ground, ${unseen.length} are not in view: ${unseen.join(", ")}`);

    // Years with no orders, until a report counts what the teams won: a company wins users only once its product has
    // launched, in the year it launches or after, so 1990's own report may already count them.
    for (let year = FIRST_YEAR; year < FIRST_YEAR + GROUND_YEARS_MOST; year++) {
      await endButton(page, year).waitFor({ timeout: 15000 });
      const report = await endYear(page, year);
      const close = (await report.getByRole("button", { name: /^(Plan \d{4}|See how it ended)$/ }).innerText()).trim();
      if (close === "See how it ended") {
        consoleClean(bad);
        keep = false;
        return { gaveWay: `the player goes out in ${year}` };
      }
      const won = await probe(page, "teamsWon");
      if (won !== null && won > 0) {
        // The report, before it is closed.
        check((await report.textContent()).includes(WON_WORDS), `${on}: ${year}'s report has no "${WON_WORDS}" though the probe counts ${won} users won by the teams`);
        await page.waitForTimeout(300);
        await shot(page, "map-career-ground-report-1280x800.png");
        await closeDialog(page, close);
        await endButton(page, year + 1).waitFor({ timeout: 15000 });
        // The map with the team's tile selected.
        await mapRunning(page);
        await clickTile(page, far);
        await showTab(page, "City");
        await page.waitForTimeout(500);
        await shot(page, "map-career-ground-1280x800.png");
        noLabEntry(urls);
        consoleClean(bad);
        return { year, won, tile: far, ground: ground.length };
      }
      await closeDialog(page, close);
    }
    consoleClean(bad);
    keep = false;
    return { gaveWay: `no report counts users the teams won in ${GROUND_YEARS_MOST} years` };
  } finally {
    if (keep) leftOpen.push(context);
    else await context.close().catch(() => undefined);
  }
};

/** 9. Dev teams take ground. */
const groundRun = async (browser) => {
  const gaveWay = [];
  let found = null;
  for (const each of SEEDS) {
    const result = await groundOnSeed(browser, each);
    if (result.gaveWay === undefined) {
      found = { seed: each, ...result };
      break;
    }
    gaveWay.push(`seed ${each}: ${result.gaveWay}`);
  }
  must(found !== null, `no seed of ${SEEDS[0]} to ${SEEDS[SEEDS.length - 1]} carries the run through: ${gaveWay.join("; ")}`);
  if (found.seed !== 1) console.log(`  run 9 plays seed ${found.seed}: ${gaveWay.join("; ")}`);
  return `seed ${found.seed}: Dev team 1 walked to tile ${found.tile}, ${found.ground} tiles of ground all in view; ${found.year}'s report counts ${found.won} users won by the teams`;
};

/** A string as a pattern that matches only itself. */
const literal = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/**
 * The Orders panel's bids as the page draws them, one for each rival still in the game, in the panel's order: the
 * button's label and detail, whether it is disabled, its title, the reason it gives for being blocked under it, and the
 * reasons listed under it. Null with no "Buy out a rival" group.
 */
const bidsOnPage = (page) =>
  page.evaluate((title) => {
    const heading = [...document.querySelectorAll('section[aria-label="Orders"] h3')].find((each) => each.textContent.trim() === title);
    if (heading === undefined) return null;
    return [...heading.nextElementSibling.children].map((item) => {
      const button = item.querySelector("button");
      const spans = button.querySelectorAll("span");
      return {
        label: spans[0].textContent.trim(),
        detail: spans[1].textContent.trim(),
        disabled: button.disabled,
        title: button.getAttribute("title"),
        blocked: item.querySelector(":scope > p")?.textContent.trim() ?? null,
        reasons: [...item.querySelectorAll(":scope > ul > li")].map((reason) => reason.textContent.trim()),
      };
    });
  }, BUYOUT_GROUP);

/**
 * Where the group of bids stands in the Orders panel as it is: whether it is there, the elements of it that stand
 * outside the panel's box or hold more than they show, and whether it is wholly in the window.
 */
const bidGroupFits = (page) =>
  page.evaluate((title) => {
    const orders = document.querySelector('section[aria-label="Orders"]');
    const heading = [...orders.querySelectorAll("h3")].find((each) => each.textContent.trim() === title);
    if (heading === undefined) return null;
    const group = heading.parentElement;
    const panel = orders.getBoundingClientRect();
    const box = group.getBoundingClientRect();
    const wide = [...group.querySelectorAll("*")]
      .filter((element) => {
        const at = element.getBoundingClientRect();
        return at.right > panel.right + 0.5 || at.left < panel.left - 0.5 || element.scrollWidth > element.clientWidth + 1;
      })
      .map((element) => `${element.tagName.toLowerCase()} "${(element.textContent ?? "").trim().slice(0, 40)}"`);
    return { wide, whole: box.top >= 0 && box.bottom <= window.innerHeight, box: { top: Math.round(box.top), bottom: Math.round(box.bottom), height: window.innerHeight } };
  }, BUYOUT_GROUP);

/** The title of the group of bids in the Orders panel. */
const buyoutHeading = (page) => ordersPanel(page).locator("h3", { hasText: BUYOUT_GROUP });

/** The group of bids brought to the top of the column, the Plan tab showing. */
const bidGroupToTop = async (page) => {
  await buyoutHeading(page).evaluate((heading) => heading.scrollIntoView({ block: "start" }));
  await page.waitForTimeout(300);
};

/** The group of bids at both desktop sizes: it fits the panel and is in the window, one screenshot each. Ends at DESKTOP. */
const shootBidGroup = async (page, on) => {
  for (const [size, name] of [
    [DESKTOP, "1280x800"],
    [SMALL_DESKTOP, "1024x768"],
  ]) {
    await page.setViewportSize(size);
    await page.waitForTimeout(800);
    await bidGroupToTop(page);
    const fit = await bidGroupFits(page);
    check(fit !== null && fit.wide.length === 0, `${on}: at ${name} the group of bids stands outside the Orders panel or holds more than it shows: ${JSON.stringify(fit?.wide)}`);
    check(fit !== null && fit.whole, `${on}: at ${name} the group of bids is not wholly in the window: ${JSON.stringify(fit?.box)}`);
    await shot(page, `map-career-buyout-group-${name}.png`);
  }
  await page.setViewportSize(DESKTOP);
  await page.waitForTimeout(800);
};

/** The year's report, open, at both desktop sizes with its map lines brought into view, one screenshot each. Ends at DESKTOP. */
const shootBuyoutReport = async (page) => {
  for (const [size, name] of [
    [DESKTOP, "1280x800"],
    [SMALL_DESKTOP, "1024x768"],
  ]) {
    await page.setViewportSize(size);
    await page.waitForTimeout(800);
    await dialog(page).locator('section[aria-label="On the map"]').scrollIntoViewIfNeeded();
    await page.waitForTimeout(300);
    await shot(page, `map-career-buyout-report-${name}.png`);
  }
  await page.setViewportSize(DESKTOP);
  await page.waitForTimeout(800);
};

/** What the Orders panel lists under "Taken this year", in words. */
const takenWords = async (page) => {
  const taken = ordersPanel(page).locator("h3", { hasText: "Taken this year" }).locator("xpath=following-sibling::ul[1]");
  await taken.waitFor({ timeout: 5000 });
  return taken.innerText();
};

/**
 * Run 10, steps 1 to 5, on one seed, on a page of its own: the first candidate; in 1990 the group of bids, all blocked;
 * End 1990; in 1991 a save staged (stageBuyout), the first rival the rules let the player bid for, the bid, the board's
 * answer; on a yes End 1991 and what the strip, the report, the Rivals tab and a reload say. Answers `{ gaveWay }`, in
 * words, when the seed cannot carry the run (no rival is open to a bid, or the board says no); otherwise what it found.
 */
const buyoutOnSeed = async (browser, seed) => {
  const { context, page, bad, urls } = await freshPage(browser);
  // A page that gives way is closed at once; the one that carries the run through, or stops it, stays for the report.
  let keep = true;
  const giveWay = (why) => {
    consoleClean(bad);
    keep = false;
    return { gaveWay: why };
  };
  try {
    const on = `seed ${seed}`;
    const next = FIRST_YEAR + 1;
    await beginChoice(page, seed);
    await chooseFromList(page);
    await mapRunning(page);

    // 1990: a bid for each rival, each blocked for want of a closed year, with the rules' reason.
    const first = await bidsOnPage(page);
    must(first !== null, `${on}: the Orders panel has no "${BUYOUT_GROUP}" group in ${FIRST_YEAR}`);
    const firstBids = await probe(page, "bids");
    check(first.length > 0 && first.length === firstBids.length, `${on}: the group of bids has ${first.length} buttons, and the probe ${firstBids.length} bids`);
    first.forEach((bid, i) => {
      check(bid.label.startsWith("Bid for "), `${on}: in ${FIRST_YEAR} a bid reads ${JSON.stringify(bid.label)}`);
      check(bid.disabled, `${on}: in ${FIRST_YEAR} "${bid.label}" can be pressed`);
      check(bid.blocked !== null && bid.blocked.endsWith(NOT_CLOSED_WORDS), `${on}: in ${FIRST_YEAR} "${bid.label}" says ${JSON.stringify(bid.blocked)}, not "… ${NOT_CLOSED_WORDS}"`);
      check(bid.title === bid.blocked && bid.reasons.length === 0, `${on}: in ${FIRST_YEAR} "${bid.label}" has the title ${JSON.stringify(bid.title)} and the reasons ${JSON.stringify(bid.reasons)}, not its reason alone`);
      check(firstBids[i]?.blocked === bid.blocked, `${on}: in ${FIRST_YEAR} the probe's reason for "${bid.label}" is ${JSON.stringify(firstBids[i]?.blocked)}, not the page's ${JSON.stringify(bid.blocked)}`);
    });
    await playYear(page, FIRST_YEAR);

    // 1991: a board staged in the save, so that a rival is short of cash and the player has the cash to bid.
    await saved(page, { kind: "planning", year: next });
    await stageBuyout(page);
    await page.reload();
    await phaseIs(page, ["planning"]);
    await endButton(page, next).waitFor({ timeout: 15000 });
    await mapRunning(page);
    check((await probe(page, "year")) === next, `${on}: the staged save resumed in ${await probe(page, "year")}, not ${next}`);

    // The first rival, by seat, that the rules let the player bid for.
    const bids = await probe(page, "bids");
    const target = bids.find((bid) => bid.blocked === null);
    if (target === undefined) return giveWay(`in ${next} no rival is open to a bid: ${JSON.stringify(bids.map((bid) => bid.blocked))}`);
    const listed = await bidsOnPage(page);
    must(listed !== null && listed.length === bids.length, `${on}: in ${next} the group of bids has ${listed?.length} buttons, and the probe ${bids.length} bids`);
    const row = listed[bids.indexOf(target)];
    const name = row.label.slice("Bid for ".length);
    check(!row.disabled && row.blocked === null, `${on}: in ${next} "${row.label}" is blocked on the page (${JSON.stringify(row.blocked)}) and not in the probe`);
    check(row.reasons.length > 1 && row.reasons[0].startsWith("A board starts at "), `${on}: under "${row.label}" the reasons read ${JSON.stringify(row.reasons)}, which does not start with the board's start`);
    check(row.reasons.includes(SHORT_OF_CASH_WORDS), `${on}: under "${row.label}" the reasons read ${JSON.stringify(row.reasons)}, which does not hold "${SHORT_OF_CASH_WORDS}"`);
    // The bids that are blocked say why, as the rules do, and list no reasons.
    listed.forEach((bid, i) => {
      if (bids[i].blocked === null) return;
      check(bid.disabled && bid.blocked === bids[i].blocked && bid.reasons.length === 0, `${on}: in ${next} "${bid.label}" is ${JSON.stringify(bid)}, not blocked with the probe's reason ${JSON.stringify(bids[i].blocked)} alone`);
    });
    await shootBidGroup(page, on);

    // The bid: its question names the price, then the board's answer, in the panel.
    const price = /^(.+?) from your cash if its board says yes\./.exec(row.detail)?.[1];
    must(price !== undefined, `${on}: "${row.label}" has the detail ${JSON.stringify(row.detail)}, which names no price`);
    await giveOrder(page, new RegExp(`^Bid for ${literal(name)}`), async () => {
      const asked = await dialog(page).innerText();
      check(asked.includes(`Bid ${price} for ${name}?`), `${on}: the question reads ${JSON.stringify(asked)}, which does not ask "Bid ${price} for ${name}?"`);
    });
    const taken = await takenWords(page);
    const answer = new RegExp(`Bid for ${literal(name)}: its board said (yes|no)`).exec(taken)?.[1];
    must(answer !== undefined, `${on}: after the bid for ${name} "Taken this year" reads ${JSON.stringify(taken)}, which does not say the board's answer`);
    // Whatever the answer, the player has bid once: every bid is blocked, with the rules' words.
    const after = await probe(page, "bids");
    check(after.length === bids.length && after.every((bid) => bid.blocked === ONE_BID_WORDS), `${on}: after the bid the probe's reasons are ${JSON.stringify(after.map((bid) => bid.blocked))}, not "${ONE_BID_WORDS}" each`);
    const afterPage = await bidsOnPage(page);
    check(afterPage !== null && afterPage.every((bid) => bid.disabled && bid.blocked === ONE_BID_WORDS), `${on}: after the bid the group reads ${JSON.stringify(afterPage)}, not every bid blocked with "${ONE_BID_WORDS}"`);
    if (answer === "no") return giveWay(`${name}'s board said no`);

    // End 1991 with the strip let run: the bought rival's line, then Skip, then the report.
    await endButton(page, next).click();
    await strip(page).waitFor({ timeout: 5000 });
    const told = await strip(page)
      .getByText(`${name} ${BOUGHT_STRIP_WORDS}`)
      .waitFor({ timeout: 20000 })
      .then(() => true, () => false);
    check(told, `${on}: the rivals' strip never said "${name} ${BOUGHT_STRIP_WORDS}": ${JSON.stringify(await strip(page).innerText())}`);
    await skipButton(page).click();
    const report = dialog(page);
    await report.waitFor({ timeout: 15000 });
    const reportWords = await report.textContent();
    check(reportWords.includes(BOUGHT_REPORT_WORDS), `${on}: ${next}'s report does not hold "${BOUGHT_REPORT_WORDS}"`);
    check(reportWords.includes(`${BOUGHT_REPORT_WORDS}${name} for ${price}.`), `${on}: ${next}'s report does not say "${BOUGHT_REPORT_WORDS}${name} for ${price}."`);
    await shootBuyoutReport(page);
    await closeDialog(page, `Plan ${next + 1}`);
    await endButton(page, next + 1).waitFor({ timeout: 15000 });

    // 1992: the Rivals tab, the probe, and the save, after a reload.
    const rivalsSays = async (when) => {
      await showTab(page, "Rivals");
      const words = await page.locator('aside[aria-label="Your company"]').innerText();
      check(words.includes(`bought by you in ${next}`), `${on}: ${when} the Rivals tab does not say "bought by you in ${next}": ${JSON.stringify(words.slice(words.indexOf("Rivals")))}`);
      check(!/founder fired/i.test(words), `${on}: ${when} the Rivals tab says "founder fired"`);
      await showTab(page, "Plan");
    };
    check((await probe(page, "boughtBy", target.id)) === "you", `${on}: in ${next + 1} boughtBy(${target.id}) is ${JSON.stringify(await probe(page, "boughtBy", target.id))}, not "you"`);
    await rivalsSays(`in ${next + 1}`);
    await saved(page, { kind: "planning", year: next + 1 });
    await saved(page, { kind: "version", version: MAP_SAVE_VERSION });
    await page.reload();
    await phaseIs(page, ["planning"]);
    await endButton(page, next + 1).waitFor({ timeout: 15000 });
    check((await probe(page, "year")) === next + 1, `${on}: after the reload the year is ${await probe(page, "year")}, not ${next + 1}`);
    check((await probe(page, "boughtBy", target.id)) === "you", `${on}: after the reload boughtBy(${target.id}) is ${JSON.stringify(await probe(page, "boughtBy", target.id))}, not "you"`);
    await rivalsSays("after the reload");

    noLabEntry(urls);
    consoleClean(bad);
    return { price, name, chance: target.chance };
  } finally {
    if (keep) leftOpen.push(context);
    else await context.close().catch(() => undefined);
  }
};

/**
 * Run 10, step 6, on a page of its own: a save from before buyouts, resumed, and saved again as this build's; then a year
 * stopped between two rivals' moves and made such a save again, whose resume plays the rest of the rivals and closes the year.
 */
const saveBeforeBuyouts = async (browser) => {
  const { context, page, bad, urls } = await freshPage(browser, { holdRivals: true });
  try {
    const next = FIRST_YEAR + 1;
    await beginChoice(page, 1);
    await chooseFromList(page);
    await mapRunning(page);
    const home = await probe(page, "hq");
    await playYear(page, FIRST_YEAR);
    await saved(page, { kind: "planning", year: next });
    const was = await rewriteSave(page, BEFORE_BUYOUTS_VERSION);
    check(was.version === MAP_SAVE_VERSION && was.valuations === 4, `the save rewritten was of version ${was.version} with ${was.valuations} last valuations, not of version ${MAP_SAVE_VERSION} with 4`);
    await page.reload();
    // A save the build refuses leaves the first screen up, with its line.
    const resumed = await phaseIs(page, ["planning"]).then(() => true, () => false);
    must(resumed, `the save from before buyouts was not resumed${(await page.getByText(REFUSED_LINE).count()) > 0 ? `: the first screen says "${REFUSED_LINE}"` : ""}`);
    await endButton(page, next).waitFor({ timeout: 15000 });
    await mapRunning(page);
    check((await probe(page, "year")) === next, `the save from before buyouts resumed in ${await probe(page, "year")}, not ${next}`);
    check((await probe(page, "hq")) === home, `the save from before buyouts resumed with the home ${await probe(page, "hq")}, not ${home}`);
    const bids = await probe(page, "bids");
    check(bids.length === 3 && bids.every((bid) => bid.price > 0), `the save from before buyouts resumed with the bids ${JSON.stringify(bids)}, not a priced bid for each of 3 rivals`);
    // A resume writes nothing: the record read was the old one, and it is the old one still.
    const old = await saved(page, { kind: "version", version: BEFORE_BUYOUTS_VERSION }).then(() => true, () => false);
    check(old, `after the resume, before any order, the save is no longer of version ${BEFORE_BUYOUTS_VERSION}`);

    // One order: the next save is this build's.
    await clickTile(page, await probe(page, "cityTile", home));
    const scoutButton = ordersPanel(page).getByRole("button", { name: /^Scout round this tile/ });
    await scoutButton.waitFor({ timeout: 5000 });
    await scoutButton.click();
    await saved(page, { kind: "scout" });
    await saved(page, { kind: "version", version: MAP_SAVE_VERSION });

    // The year ends and stops between two rivals' moves (run 3's hold), and the save is made one from before buyouts
    // again: the resume plays each rival still to move, none again that moved, then the report; the next save is this build's.
    await page.evaluate(() => {
      window.__rivalHold.after = 1;
    });
    const stopped = saved(page, { kind: "rivalMoved" });
    stopped.catch(() => undefined);
    await endButton(page, next).click();
    const { moved, waiting } = await stopped;
    const again = await rewriteSave(page, BEFORE_BUYOUTS_VERSION);
    check(again.version === MAP_SAVE_VERSION && again.valuations === 4, `the save stopped after ${moved.join(", ")} was of version ${again.version} with ${again.valuations} last valuations, not of version ${MAP_SAVE_VERSION} with 4`);
    await page.reload();
    await page.waitForFunction(() => window.__mapCareer !== undefined, null, { timeout: 30000 });
    const first = await page
      .waitForFunction(
        () => (document.querySelector('section[aria-label="Your rivals move"]') !== null ? "strip" : document.querySelector('[role="dialog"]') !== null ? "report" : false),
        null,
        { timeout: 20000 },
      )
      .then((handle) => handle.jsonValue());
    must(first === "strip", `a save from before buyouts with ${moved.join(", ")} moved and ${waiting.join(", ")} to move opened the report before the rest of the rivals' moves`);
    const shownAll = await page
      .waitForFunction(
        (names) => {
          const text = document.querySelector('section[aria-label="Your rivals move"]')?.textContent ?? "";
          return names.every((name) => text.includes(name)) ? text : false;
        },
        waiting,
        { timeout: 15000 },
      )
      .then((handle) => handle.jsonValue())
      .catch(() => null);
    check(shownAll !== null, `the resumed strip never showed every rival still to move (${waiting.join(", ")})`);
    const shownTwice = shownAll === null ? [] : moved.filter((name) => shownAll.includes(name));
    check(shownTwice.length === 0, `the resumed strip shows again ${shownTwice.join(", ")}, who moved before the reload: ${JSON.stringify(shownAll)}`);
    await dialog(page).waitFor({ timeout: 20000 });
    check((await probe(page, "year")) === next + 1, `with the report open the year is ${await probe(page, "year")}, not ${next + 1}`);
    await closeDialog(page, `Plan ${next + 1}`);
    await endButton(page, next + 1).waitFor({ timeout: 5000 });
    await saved(page, { kind: "planning", year: next + 1 });
    await saved(page, { kind: "version", version: MAP_SAVE_VERSION });

    noLabEntry(urls);
    consoleClean(bad);
    return `a save of version ${BEFORE_BUYOUTS_VERSION} with no last valuations resumed in ${next}, and a scout saved it as version ${MAP_SAVE_VERSION}; one stopped after ${moved.join(", ")} moved resumed with ${waiting.join(", ")}, then the report, and saved as version ${MAP_SAVE_VERSION}`;
  } finally {
    leftOpen.push(context);
  }
};

/** 10. Buyouts: from the bid to the takeover, and a save from before them. */
const buyoutRun = async (browser) => {
  const gaveWay = [];
  let found = null;
  for (const each of SEEDS.slice(0, BUYOUT_SEEDS_MOST)) {
    const result = await buyoutOnSeed(browser, each);
    if (result.gaveWay === undefined) {
      found = { seed: each, ...result };
      break;
    }
    gaveWay.push(`seed ${each}: ${result.gaveWay}`);
    console.log(`  run 10, seed ${each}: ${result.gaveWay}`);
  }
  must(found !== null, `no seed of ${SEEDS[0]} to ${SEEDS[BUYOUT_SEEDS_MOST - 1]} says yes to the bid: ${gaveWay.join("; ")}`);
  const oldSave = await saveBeforeBuyouts(browser);
  return `seed ${found.seed}: a bid for each rival blocked in ${FIRST_YEAR}; in ${FIRST_YEAR + 1} ${found.name}'s board (${Math.round(found.chance * 100)}%) said yes to ${found.price}, the strip, the report, the Rivals tab and a reload told the takeover; ${oldSave}`;
};

// ---------------------------------------------------------------------------------------------------------------
// Run 11: hover, path, sound, motion and drag

/** src/ui/map/rivalBeats.ts, BEAT_MS: how long each rival's move is on show, and so the most a motion on the map may take. */
const BEAT_MS = 900;
/** How long a hover waits for the map to pick the tile under the pointer (the world looks again every 0.25 s at rest). */
const HOVER_WAIT_MS = 2000;
/** A chip has moved when it is this far, in CSS px, from where it was; the chip of a van that stands does not move at all. */
const MOVED_PX = 2;
/**
 * The seeds the "motion" part tries, in order, for a year in which a rival's dev team walks between two tiles the player
 * has in view, with one dev team hired at the headquarters and nothing else ordered, from the first home offered: 1993
 * on seed 5, 1996 on seed 13.
 */
const GLIDE_SEEDS = [5, 13];
/** The most years from the first it plays a seed looking for such a walk. */
const GLIDE_YEARS_MOST = 8;
/** src/ui/map/walkPath.ts: the card's words for a walk within the moves left, and for one beyond them. */
const CARD_WALK = /^Dev team (\d+): (\d+) of (\d+) moves?$/;
const CARD_TOO_FAR = /^Too far: (\d+) moves?, (\d+) left$/;
/** src/ui/map/mapOrders.ts: the walk button's words end with its cost: "Move Dev team 1 here (3 of 5 moves)". */
const BUTTON_COST = /\((\d+) of (\d+) moves?\)$/;
/** What nothing a player reads says (How to play and the tour are held to the same words). */
const FORBIDDEN_WORDS = /\b(quarters?|quarterly|turns?)\b|\bQ\d/i;
/** src/ui/map/mapCity.ts: the card's words for ground the player has never seen. */
const UNEXPLORED_WORDS = "Not explored yet";
/** src/ui/map/mapSound.ts: the cues the player's own orders ask for (names of src/audio/sounds.ts): a home, a hire, a walk, End. */
const HOME_CUE = "setup-complete";
const HIRE_CUE = "hire-arrival";
const WALK_CUE = "footsteps";
const END_CUE = "tick";
/** The most the header may be tall, in CSS px: its title and three buttons stand in one row. */
const HEADER_ROW_MOST_PX = 40;
/** The least of its width the company's name keeps, in CSS px, with the sound menu beside it. */
const TITLE_LEAST_PX = 48;

/** A tile's point on the page, where the live world draws it; the run stops when it is not `margin` px inside the canvas. */
const tilePoint = async (page, tile, margin = 0) => {
  const point = await probe(page, "project", tile);
  must(point !== null, `tile ${tile} has no point on the canvas`);
  const canvas = await mapCanvas(page).boundingBox();
  must(canvas !== null, "the map has no canvas");
  must(
    point.x >= margin && point.y >= margin && point.x <= canvas.width - margin && point.y <= canvas.height - margin,
    `tile ${tile} is drawn at ${JSON.stringify(point)}, not ${margin} px inside the canvas (${canvas.width}x${canvas.height})`,
  );
  return { x: canvas.x + point.x, y: canvas.y + point.y };
};
/** The pointer onto a tile of the canvas; where it stands, in page px. */
const pointerOn = async (page, tile, margin = 0) => {
  const at = await tilePoint(page, tile, margin);
  await page.mouse.move(at.x, at.y, { steps: 3 });
  return at;
};
/** The pointer off the map, onto the company's name. */
const pointerOff = async (page) => {
  const title = await page.locator('aside[aria-label="Your company"] h1').boundingBox();
  must(title !== null, "the page has no company name to rest the pointer on");
  await page.mouse.move(title.x + 4, title.y + title.height / 2, { steps: 4 });
};
/** Of `tiles`, those the live world draws `margin` px or more inside the canvas. */
const insideCanvas = (page, tiles, margin) =>
  page.evaluate(
    ([tiles, margin]) => {
      const frame = document.querySelector('[data-tutorial="map"] canvas')?.getBoundingClientRect();
      if (frame === undefined) return [];
      return tiles.filter((tile) => {
        const point = window.__mapCareer.project(tile);
        return point !== null && point.x >= margin && point.y >= margin && point.x <= frame.width - margin && point.y <= frame.height - margin;
      });
    },
    [tiles, margin],
  );
/** `tiles` as the live world draws them, the nearest to the tile `origin` first. */
const nearestFirst = (page, tiles, origin) =>
  page.evaluate(
    ([tiles, origin]) => {
      const probe = window.__mapCareer;
      const from = probe.project(origin);
      const away = (tile) => {
        const point = probe.project(tile);
        return from === null || point === null ? Infinity : Math.hypot(point.x - from.x, point.y - from.y);
      };
      return tiles
        .map((tile) => ({ tile, away: away(tile) }))
        .sort((a, b) => a.away - b.away || a.tile - b.tile)
        .map((each) => each.tile);
    },
    [tiles, origin],
  );
/**
 * The tile the live world draws nearest each corner of the canvas, among those 8 px or more inside it, and how far from
 * the corner: [top left, top right, bottom left, bottom right].
 */
const cornerTiles = (page) =>
  page.evaluate(() => {
    const frame = document.querySelector('[data-tutorial="map"] canvas').getBoundingClientRect();
    const probe = window.__mapCareer;
    const corners = [
      [0, 0],
      [frame.width, 0],
      [0, frame.height],
      [frame.width, frame.height],
    ];
    const best = corners.map(() => ({ tile: null, away: Infinity }));
    const count = probe.stats().tiles;
    for (let tile = 0; tile < count; tile++) {
      const point = probe.project(tile);
      if (point === null || point.x < 8 || point.y < 8 || point.x > frame.width - 8 || point.y > frame.height - 8) continue;
      corners.forEach(([x, y], index) => {
        const away = Math.hypot(point.x - x, point.y - y);
        if (away < best[index].away) best[index] = { tile, away: Math.round(away) };
      });
    }
    return best;
  });
/** The hover card the page shows, once `ok` holds of it, within HOVER_WAIT_MS; the last one read if it never does. */
const cardWhen = async (page, ok) => {
  const until = Date.now() + HOVER_WAIT_MS;
  let card = await probe(page, "hoverCard");
  while (!ok(card) && Date.now() < until) {
    await sleep(40);
    card = await probe(page, "hoverCard");
  }
  return card;
};
/** The card's element: whether it shows, its words, and where it stands against the map's box and the strip. */
const cardElement = (page) =>
  page.evaluate(() => {
    const element = document.querySelector("[data-hover-card]");
    const frame = document.querySelector('[data-tutorial="map"]')?.getBoundingClientRect();
    if (element === null || frame === undefined) return null;
    const style = getComputedStyle(element);
    const box = element.getBoundingClientRect();
    const strip = document.querySelector('section[aria-label="Your rivals move"]');
    return {
      shown: !element.hidden && element.getClientRects().length > 0 && style.visibility !== "hidden",
      ariaHidden: element.getAttribute("aria-hidden"),
      pointerEvents: style.pointerEvents,
      zIndex: Number(style.zIndex),
      stripZIndex: strip === null ? null : Number(getComputedStyle(strip).zIndex),
      text: element.textContent ?? "",
      inside: box.left >= frame.left - 1.5 && box.top >= frame.top - 1.5 && box.right <= frame.right + 1.5 && box.bottom <= frame.bottom + 1.5,
      box: { left: Math.round(box.left), top: Math.round(box.top), right: Math.round(box.right), bottom: Math.round(box.bottom) },
      frame: { left: Math.round(frame.left), top: Math.round(frame.top), right: Math.round(frame.right), bottom: Math.round(frame.bottom) },
    };
  });
/** The tiles of the cities seat 0 has never seen, read from the saved game: the ground truth the card's fog rule is held to. */
const unexploredCityTiles = (page) =>
  page.evaluate(
    ([db, storeName, id]) =>
      new Promise((done, fail) => {
        const request = indexedDB.open(db, 1);
        request.onerror = () => fail(request.error);
        request.onsuccess = () => {
          const connection = request.result;
          const get = connection.transaction(storeName, "readonly").objectStore(storeName).get(id);
          get.onsuccess = () => {
            connection.close();
            const save = get.result;
            if (save === undefined || save === null) {
              fail(new Error("there is no map save to read"));
              return;
            }
            const fog = save.state.map.fog[0];
            done(save.state.map.cities.map((city) => city.tile).filter((tile) => fog[tile] === 0));
          };
          get.onerror = () => fail(get.error);
        };
      }),
    [MAP_DB, MAP_DB_STORE, MAP_SAVE_ID],
  );
/** Where the tiles given are drawn: equal readings are a camera that has not moved. */
const cameraAt = (page, tiles) => Promise.all(tiles.map((tile) => probe(page, "project", tile)));
/** The year's report, as the player reads it, in one line. */
const reportText = async (page) => ((await dialog(page).textContent()) ?? "").replace(/\s+/g, " ").trim();
/** The sounds asked for so far; none with no probe. */
const soundsNow = async (page) => (await probe(page, "sounds")) ?? [];
/** Whether `names` come in `heard` in that order, others between them allowed. */
const inOrder = (heard, names) => {
  let at = 0;
  for (const name of heard) if (name === names[at]) at += 1;
  return at >= names.length;
};
/** Waits, 3 s at most, until the sounds asked for hold `names` in order; the sounds then. */
const heardInOrder = async (page, names) => {
  const until = Date.now() + 3000;
  let heard = await soundsNow(page);
  while (!inOrder(heard, names) && Date.now() < until) {
    await sleep(50);
    heard = await soundsNow(page);
  }
  return heard;
};
/** The header over the column: its title and buttons, where each stands, and the viewport. */
const headerPlaced = (page) =>
  page.evaluate(() => {
    const header = document.querySelector('aside[aria-label="Your company"] header');
    const rect = (element) => {
      const box = element.getBoundingClientRect();
      return { left: box.left, right: box.right, top: box.top, bottom: box.bottom, width: box.width };
    };
    return {
      aside: rect(header.parentElement),
      header: rect(header),
      items: [...header.children].map((element) => ({ name: (element.textContent ?? "").trim(), ...rect(element) })),
      viewport: { width: window.innerWidth, height: window.innerHeight },
    };
  });
/** The header's buttons whole inside the column and the window, side by side, the company's name keeping some room. */
const headerHolds = (placed, label) => {
  const { aside, header, items, viewport } = placed;
  check(items.length === 4, `at ${label} the header holds ${items.length} things, ${JSON.stringify(items.map((item) => item.name))}, not a title and three buttons`);
  const names = items.slice(1).map((item) => item.name);
  check(same(names.map((name) => name.replace(/^Sound (ON|OFF)$/, "Sound")), ["Sound", "How to play", "New game"]), `at ${label} the header's buttons read ${JSON.stringify(names)}`);
  for (const item of items) {
    check(item.left >= aside.left - 0.5 && item.right <= aside.right + 0.5, `at ${label} "${item.name}" stands at ${Math.round(item.left)} to ${Math.round(item.right)}, outside the column, ${Math.round(aside.left)} to ${Math.round(aside.right)}`);
    check(item.left >= 0 && item.right <= viewport.width, `at ${label} "${item.name}" is outside the window`);
  }
  items.slice(1).forEach((item, index) => check(item.left >= items[index].right - 0.5, `at ${label} "${item.name}" overlaps "${items[index].name}"`));
  check(header.bottom - header.top <= HEADER_ROW_MOST_PX, `at ${label} the header is ${Math.round(header.bottom - header.top)} px tall, more than one row, ${HEADER_ROW_MOST_PX}`);
  check(items[0].width >= TITLE_LEAST_PX, `at ${label} the company's name keeps ${Math.round(items[0].width)} px, less than ${TITLE_LEAST_PX}`);
  return `${Math.round(items[0].width)} px of name`;
};

/**
 * A part of run 11: its failures are its own, and a part that cannot go on says so without taking the parts after it.
 * Returns the part's line.
 */
const part = async (name, run) => {
  const whole = current;
  current = `${whole} (${name})`;
  try {
    return `${name}: ${await run()}`;
  } catch (error) {
    const at = String(error?.stack ?? "").match(/map-career-check\.mjs:(\d+)/);
    const message = `${error instanceof Stop ? error.message : String(error?.message ?? error).split("\n")[0]}${at === null ? "" : ` (line ${at[1]})`}`;
    failures.push(`${current}: ${message}`);
    try {
      if (lastPage !== null && !lastPage.isClosed()) await lastPage.screenshot({ path: join(reportShots, `stopped-run-11-${name}.png`) });
    } catch {
      // The page is gone: no picture.
    }
    return `${name}: stopped: ${message}`;
  } finally {
    current = whole;
  }
};

/** A browser that has not seen the start tour: its card is up over the map, and no hover card shows until it is gone. */
const hoverUnderTheTour = async (browser, seed) => {
  const { context, page, bad } = await freshPage(browser, { tour: true });
  try {
    await beginChoice(page, seed);
    await chooseFromList(page);
    await mapRunning(page);
    const tour = page.locator('section[aria-label="Tour"]');
    await tour.waitFor({ timeout: 10000 });
    const hqTile = await probe(page, "cityTile", await probe(page, "hq"));
    await pointerOn(page, hqTile, 20);
    await page.waitForTimeout(600);
    check((await probe(page, "hoverCard")) === null, `a card shows with the start tour's card up: ${JSON.stringify(await probe(page, "hoverCard"))}`);
    await tour.getByRole("button", { name: "Skip the tour", exact: true }).click();
    await tour.waitFor({ state: "detached", timeout: 5000 });
    await page.mouse.move(640, 600, { steps: 3 });
    await pointerOn(page, hqTile, 20);
    const after = await cardWhen(page, (card) => card !== null);
    check(after !== null, "no card shows over the map once the start tour is skipped");
    consoleClean(bad);
    return "none under the start tour";
  } finally {
    leftOpen.push(context);
  }
};

/** Run 11, "hover": the card on the map. */
const hoverPart = async (browser) => {
  const { context, page, bad, urls } = await freshPage(browser);
  try {
    const seed = careerSeed ?? SEEDS[0];
    const candidates = await beginChoice(page, seed);
    // While choosing a home a candidate's card names its city, as the small chip at the bottom left did.
    const candidateTile = await probe(page, "cityTile", candidates[0]);
    await pointerOn(page, candidateTile, 20);
    const candidateLabel = ((await page.locator(`[data-map-label="city:${candidates[0]}"]`).textContent()) ?? "").trim();
    const choosing = await cardWhen(page, (card) => card !== null && card.title !== "" && candidateLabel.startsWith(card.title));
    check(choosing !== null && candidateLabel.startsWith(choosing.title), `while choosing, the card over candidate ${candidates[0]}, "${candidateLabel}", is ${JSON.stringify(choosing)}`);
    await chooseFromList(page);
    await mapRunning(page);
    await saved(page, { kind: "home", city: candidates[0] });
    const rest0 = await mapAtRest(page);
    must(rest0 !== null, "the map has no figures");
    check(rest0.rested, "the map never came to rest before the hovers");
    let restZoomed = null;

    // A city of the player's: its card names it and says the offices there are its own.
    const hq = await probe(page, "hq");
    const hqTile = await probe(page, "cityTile", hq);
    const hqLabel = ((await page.locator(`[data-map-label="city:${hq}"]`).textContent()) ?? "").trim();
    await pointerOn(page, hqTile, 20);
    const named = await cardWhen(page, (card) => card !== null && card.title !== "" && hqLabel.startsWith(card.title));
    check(named !== null && named.title !== "" && hqLabel.startsWith(named.title), `hovering the headquarters, "${hqLabel}", the card is ${JSON.stringify(named)}`);
    check(named !== null && named.lines.length >= 1 && named.lines.length <= 4, `the headquarters' card has ${named?.lines.length} lines, not 1 to 4: ${JSON.stringify(named)}`);
    check(named !== null && named.lines.some((line) => line.startsWith("Offices: yours")), `the headquarters' card does not say the offices are yours: ${JSON.stringify(named)}`);
    const element = await cardElement(page);
    check(element !== null && element.shown, `the card's element does not show over the headquarters: ${JSON.stringify(element)}`);
    if (element !== null) {
      check(element.ariaHidden === "true", `the card is not hidden from assistive technology: aria-hidden is ${element.ariaHidden}`);
      check(element.pointerEvents === "none", `the card takes the pointer: pointer-events is ${element.pointerEvents}`);
      check(element.inside, `the card is not inside the map's box: ${JSON.stringify(element.box)} in ${JSON.stringify(element.frame)}`);
      check(named !== null && element.text.includes(named.title), `the card's text, "${element.text}", does not name the city`);
      check(!FORBIDDEN_WORDS.test(element.text), `the card says a word a player never reads: "${element.text}"`);
    }
    await page.waitForTimeout(300);
    await shot(page, "map-career-hover-1280x800.png");

    // A city the player has never seen: no name, and nothing but that it is unexplored. The saved game says which are.
    const unseen = await insideCanvas(page, await unexploredCityTiles(page), 20);
    check(unseen.length > 0, "no city the player has never seen is on the canvas to hover");
    if (unseen.length > 0) {
      await pointerOn(page, unseen[0], 20);
      const hidden = await cardWhen(page, (card) => card !== null && card.title === UNEXPLORED_WORDS);
      check(hidden !== null && hidden.title === UNEXPLORED_WORDS && hidden.lines.length === 0, `hovering a city never seen (tile ${unseen[0]}) the card is ${JSON.stringify(hidden)}, not "${UNEXPLORED_WORDS}" and no more`);
    }

    // A press and a drag on the canvas is a pan: no card shows while it lasts.
    {
      const at = await pointerOn(page, hqTile, 60);
      await page.mouse.down();
      await page.mouse.move(at.x + 40, at.y + 30, { steps: 6 });
      await page.waitForTimeout(400);
      check((await probe(page, "hoverCard")) === null, `a card shows while the map is panned: ${JSON.stringify(await probe(page, "hoverCard"))}`);
      await page.mouse.up();
    }
    // A zoom does not take the cards away; the map then reaches the corners of the canvas, where the card stays inside.
    {
      const at = await pointerOn(page, hqTile, 20);
      for (let i = 0; i < 3; i++) await page.mouse.wheel(0, -WHEEL_STEP_PX);
      await page.mouse.move(at.x + 2, at.y + 2, { steps: 2 });
      await page.waitForTimeout(700);
      const zoomed = await cardWhen(page, (card) => card !== null);
      check(zoomed !== null, "no card shows after the wheel zoomed the map");
      // The map as zoomed, with the pointer off it: what it takes at rest, for the hovers at the corners to be held to.
      await pointerOff(page);
      restZoomed = await mapAtRest(page);
      const corners = await cornerTiles(page);
      const names = ["top left", "top right", "bottom left", "bottom right"];
      const away = [];
      for (const [index, corner] of corners.entries()) {
        if (corner.tile === null) continue;
        const where = await pointerOn(page, corner.tile, 6);
        await page.waitForTimeout(350);
        const at2 = await cardElement(page);
        away.push(corner.away);
        check(at2 !== null && at2.shown && at2.inside, `at the canvas's ${names[index]} corner (${Math.round(where.x)},${Math.round(where.y)}) the card is ${JSON.stringify(at2)}`);
        if (index === 3) await shot(page, "map-career-hover-corner-1280x800.png");
      }
      check(away.length === 4, `${away.length} of the canvas's four corners have a tile to hover`);
    }

    // The pointer off the map: no card, and the same draw calls at rest as before any hover.
    await pointerOff(page);
    const rest1 = await mapAtRest(page);
    check((await probe(page, "hoverCard")) === null, "the card is still up with the pointer off the map");
    const gone = await cardElement(page);
    check(gone !== null && !gone.shown, `the card's element still shows with the pointer off the map: ${JSON.stringify(gone)}`);
    must(rest1 !== null, "the map has no figures after the hovers");
    check(rest1.rested, "the map never came to rest after the hovers");
    if (rest0.shadows === rest1.shadows) check(rest1.drawCalls === rest0.drawCalls, `after the hovers the map takes ${rest1.drawCalls} draw calls at rest, not the ${rest0.drawCalls} it took before them`);
    // The quality governor may shed the shadows while the hovers go on: then the zoomed map's own reading is the one to hold to.
    if (restZoomed !== null && restZoomed.shadows === rest1.shadows) check(rest1.drawCalls === restZoomed.drawCalls, `after the hovers at the corners the map takes ${rest1.drawCalls} draw calls at rest, not the ${restZoomed.drawCalls} it took before them`);

    // Over the rivals' strip, and over an open report, no card shows; the strip stands over the card where they meet.
    await endButton(page, FIRST_YEAR).click();
    await strip(page).waitFor({ timeout: 5000 });
    {
      const box = await strip(page).boundingBox();
      must(box !== null, "the strip has no box");
      await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2, { steps: 4 });
      await page.waitForTimeout(400);
      check((await probe(page, "hoverCard")) === null, `a card shows over the rivals' strip: ${JSON.stringify(await probe(page, "hoverCard"))}`);
      const under = await cardElement(page);
      check(under !== null && !under.shown, `the card's element shows over the rivals' strip: ${JSON.stringify(under)}`);
      check(under !== null && under.stripZIndex !== null && under.zIndex < under.stripZIndex, `the card (z-index ${under?.zIndex}) is not under the strip (z-index ${under?.stripZIndex})`);
      const corners = await cornerTiles(page);
      if (corners[3].tile !== null) {
        await pointerOn(page, corners[3].tile, 6);
        await page.waitForTimeout(400);
        check((await probe(page, "hoverCard")) === null, `a card shows on the map while the rivals' strip is up: ${JSON.stringify(await probe(page, "hoverCard"))}`);
      }
    }
    await skipButton(page).click();
    await dialog(page).waitFor({ timeout: 15000 });
    await page.mouse.move(640, 400, { steps: 3 });
    await page.waitForTimeout(400);
    check((await probe(page, "hoverCard")) === null, `a card shows with the year's report open: ${JSON.stringify(await probe(page, "hoverCard"))}`);
    await closeDialog(page, `Plan ${FIRST_YEAR + 1}`);
    await endButton(page, FIRST_YEAR + 1).waitFor();
    // And the cards are back once the report is closed.
    await pointerOn(page, hqTile, 6);
    const back = await cardWhen(page, (card) => card !== null);
    check(back !== null, "no card shows over the map again after the report was closed");
    // An order's question over the map: no card either, and Escape closes it.
    await clickTile(page, hqTile);
    await ordersPanel(page).getByRole("button", { name: /^Run a campaign in / }).first().click();
    await dialog(page).waitFor({ timeout: 5000 });
    await page.mouse.move(640, 400, { steps: 3 });
    await page.waitForTimeout(400);
    check((await probe(page, "hoverCard")) === null, `a card shows with an order's question open: ${JSON.stringify(await probe(page, "hoverCard"))}`);
    await page.keyboard.press("Escape");
    await dialog(page).waitFor({ state: "detached", timeout: 5000 });
    await page.waitForTimeout(SETTLE_MS);
    await pointerOff(page);
    consoleClean(bad);
    noLabEntry(urls);
    const tour = await hoverUnderTheTour(browser, seed);
    return `"${hqLabel}" named, its offices "yours", a city never seen "${UNEXPLORED_WORDS}", the card inside the map's box at the corners, none over the strip, an open report, an order's question, a pan or off the map, ${tour}; ${rest1.drawCalls} draw calls at rest after the hovers (${rest0.drawCalls} before the zoom${restZoomed === null ? "" : `, ${restZoomed.drawCalls} after it`}; the shadows ${rest0.shadows} then ${restZoomed?.shadows} then ${rest1.shadows})`;
  } finally {
    leftOpen.push(context);
  }
};

/** Run 11, "path": the walk's path and its words on the card, and the drag from the team's chip. */
const pathPart = async (browser) => {
  const { context, page, bad, urls } = await freshPage(browser);
  try {
    const seed = careerSeed ?? SEEDS[0];
    await beginChoice(page, seed);
    await chooseFromList(page);
    await mapRunning(page);
    const hq = await probe(page, "hq");
    const hqTile = await probe(page, "cityTile", hq);
    await clickTile(page, hqTile);
    await giveOrder(page, /^Hire a dev team here/);
    await page.waitForFunction(() => window.__mapCareer.units().length === 1, null, { timeout: 5000 });
    // The tiles bigger, the headquarters in the middle of the zoom.
    {
      const at = await pointerOn(page, hqTile, 20);
      for (let i = 0; i < 3; i++) await page.mouse.wheel(0, -WHEEL_STEP_PX);
      await page.mouse.move(at.x + 1, at.y + 1);
    }
    const rest0 = await mapAtRest(page);
    must(rest0 !== null, "the map has no figures");
    check(rest0.rested, "with a team and the headquarters selected the map never came to rest");
    const reach = await probe(page, "reachable", 1);
    const reachOnCanvas = await nearestFirst(page, await insideCanvas(page, reach, 30), hqTile);
    must(reachOnCanvas.length >= 2, `${reachOnCanvas.length} of the ${reach.length} tiles in Dev team 1's reach are on the canvas`);
    const far = reachOnCanvas[reachOnCanvas.length - 1];
    const near = reachOnCanvas[0];
    const camera0 = await cameraAt(page, [hqTile, far, near]);

    // 1. The pointer over a tile in reach: the path to it, and the walk's words on the card.
    const farAt = await pointerOn(page, far, 30);
    const handle = await page.waitForFunction(() => window.__mapCareer.walkPath(), null, { timeout: HOVER_WAIT_MS }).catch(() => null);
    const path = handle === null ? null : await handle.jsonValue();
    check(path !== null, `hovering tile ${far}, in Dev team 1's reach, no path is given to the map`);
    const walkCard = await cardWhen(page, (card) => card !== null && CARD_WALK.test(card.lines[0] ?? ""));
    const words = walkCard?.lines[0] ?? "";
    const cardCost = CARD_WALK.exec(words);
    check(cardCost !== null, `hovering tile ${far}, in reach, the card's first line is "${words}", not "Dev team 1: n of m moves"`);
    const cost = cardCost === null ? 0 : Number(cardCost[2]);
    const left = cardCost === null ? 0 : Number(cardCost[3]);
    if (path !== null) {
      const drawn = (await probe(page, "sceneReach")) ?? [];
      check(path.length >= 1 && path[path.length - 1] === far, `the path ends at ${path[path.length - 1]}, not the tile hovered, ${far}: ${JSON.stringify(path)}`);
      check(!path.includes(hqTile), `the path holds the team's own tile: ${JSON.stringify(path)}`);
      check(new Set(path).size === path.length, `the path crosses itself: ${JSON.stringify(path)}`);
      check(path.length <= cost, `the path is ${path.length} tiles, more than its cost, ${cost} moves`);
      check(path.every((tile) => drawn.includes(tile)), `the path leaves the reach drawn: ${JSON.stringify(path)} not in ${JSON.stringify(drawn)}`);
    }
    await page.waitForTimeout(200);
    await shot(page, "map-career-path-1280x800.png");
    // The cost the card tells is the one the walk's button prints once the tile is clicked.
    await page.mouse.click(farAt.x, farAt.y);
    const button = ordersPanel(page).getByRole("button", { name: /^Move Dev team 1 here/ });
    await button.waitFor({ timeout: 5000 });
    const buttonWords = ((await button.locator("span").first().innerText()) ?? "").trim();
    const buttonCost = BUTTON_COST.exec(buttonWords);
    check(buttonCost !== null && Number(buttonCost[1]) === cost && Number(buttonCost[2]) === left, `the card said "${words}" and the button says "${buttonWords}"`);
    // With that tile clicked no team is in focus: no path to another tile, and the card tells no walk.
    await pointerOn(page, near, 30);
    await page.waitForTimeout(600);
    check((await probe(page, "walkPath")) === null, `with no team in focus a path is given to the map: ${JSON.stringify(await probe(page, "walkPath"))}`);
    const plain = await probe(page, "hoverCard");
    check(plain === null || !CARD_WALK.test(plain.lines[0] ?? ""), `with no team in focus the card tells a walk: ${JSON.stringify(plain)}`);
    // The team's own tile selected again: the reach and the focus are back.
    await clickTile(page, hqTile);
    await page.waitForFunction(() => window.__mapCareer.sceneReach() !== null, null, { timeout: 5000 });

    // 2. A tile beyond the moves left says so and draws no path.
    let tooFar = null;
    {
      const all = await page.evaluate(() => Array.from({ length: window.__mapCareer.stats().tiles }, (_, tile) => tile));
      const beyond = (await insideCanvas(page, all, 30)).filter((tile) => tile !== hqTile && !reach.includes(tile));
      const asked = (await nearestFirst(page, beyond, hqTile)).slice(0, 60);
      let tried = 0;
      for (const tile of asked) {
        await pointerOn(page, tile, 30);
        await page.waitForTimeout(220);
        tried += 1;
        const card = await probe(page, "hoverCard");
        if (card !== null && CARD_TOO_FAR.test(card.lines[0] ?? "")) {
          tooFar = { tile, words: card.lines[0] };
          break;
        }
      }
      check(tooFar !== null, `none of ${tried} tiles beyond Dev team 1's reach, nearest first, showed "Too far: n moves, m left"`);
      if (tooFar !== null) {
        const [, needs, have] = CARD_TOO_FAR.exec(tooFar.words);
        check(Number(needs) > Number(have), `"${tooFar.words}" does not say the walk is longer than the moves left`);
        check((await probe(page, "walkPath")) === null, `a path is drawn to tile ${tooFar.tile}, beyond the reach: ${JSON.stringify(await probe(page, "walkPath"))}`);
        await shot(page, "map-career-too-far-1280x800.png");
      }
    }
    // The pointer off the map: no path.
    await pointerOff(page);
    await page.waitForFunction(() => window.__mapCareer.walkPath() === null && window.__mapCareer.hoverCard() === null, null, { timeout: HOVER_WAIT_MS }).catch(() => undefined);
    check((await probe(page, "walkPath")) === null, "the path stays with the pointer off the map");

    // 3. Drag the team's chip to a tile in reach: the path and the walk's words follow, and the drop walks the team.
    const chip = page.locator('[data-team-mark][data-team-unit="1"]');
    await chip.waitFor({ timeout: 5000 });
    check(/cursor-grab/.test((await chip.getAttribute("class")) ?? ""), "the focused team's chip does not show a hand");
    const centre = async (locator) => {
      const box = await locator.boundingBox();
      must(box !== null, "a chip has no box");
      return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
    };
    const ordersBefore = await probe(page, "ordersLeft");
    const unitBefore = (await probe(page, "units"))[0];
    {
      // A press that moves under 6 px is a click, not a drag.
      const press = await centre(chip);
      await page.mouse.move(press.x, press.y);
      await page.mouse.down();
      await page.mouse.move(press.x + 2, press.y + 1);
      check((await probe(page, "walkDrag")) === null, "a press moved 2 px is a drag");
      await page.mouse.up();
      await page.waitForTimeout(200);
    }
    const from = await centre(chip);
    await page.mouse.move(from.x, from.y);
    await page.mouse.down();
    await page.mouse.move(from.x + 3, from.y + 2);
    check((await probe(page, "walkDrag")) === null, "a press moved 3 px is a drag");
    const dropAt = await tilePoint(page, near, 30);
    await page.mouse.move(dropAt.x, dropAt.y, { steps: 8 });
    await page.waitForTimeout(300);
    check((await probe(page, "walkDrag")) === 1, `pressed and moved past 6 px, the probe names the team dragged as ${await probe(page, "walkDrag")}, not 1`);
    const carried = await centre(chip);
    check(Math.abs(carried.x - dropAt.x) < 8 && Math.abs(carried.y - dropAt.y) < 8, `the chip is at (${Math.round(carried.x)},${Math.round(carried.y)}), not under the pointer (${Math.round(dropAt.x)},${Math.round(dropAt.y)})`);
    const dragPath = await probe(page, "walkPath");
    check(Array.isArray(dragPath) && dragPath[dragPath.length - 1] === near, `while dragging, the path is ${JSON.stringify(dragPath)}, not one to tile ${near}`);
    const dragCard = await probe(page, "hoverCard");
    const dragWords = CARD_WALK.exec(dragCard?.lines[0] ?? "");
    check(dragWords !== null, `while dragging, the card's first line is "${dragCard?.lines[0]}", not the walk's words`);
    check(same(await cameraAt(page, [hqTile, far, near]), camera0), "the camera moved during the drag");
    await shot(page, "map-career-drag-1280x800.png");
    await page.mouse.up();
    await page.waitForFunction((tile) => window.__mapCareer.units()[0]?.tile === tile, near, { timeout: 5000 }).catch(() => undefined);
    const unitAfter = (await probe(page, "units"))[0];
    const dragCost = dragWords === null ? 0 : Number(dragWords[2]);
    check(unitAfter?.tile === near && unitAfter.movesLeft === unitBefore.movesLeft - dragCost, `after the drop Dev team 1 is ${JSON.stringify(unitAfter)}, not on tile ${near} with ${unitBefore.movesLeft - dragCost} moves left`);
    check((await probe(page, "ordersLeft")) === ordersBefore, `a walk took an order: ${await probe(page, "ordersLeft")} left, not ${ordersBefore}`);
    check((await dialog(page).count()) === 0, "the drop asked a question");
    check((await probe(page, "walkDrag")) === null, "the drag does not end with the drop");
    check(same(await cameraAt(page, [hqTile, far, near]), camera0), "the camera moved with the drop");
    await saved(page, { kind: "unit", number: 1, tile: near });

    // The team's tile again, for the drags that do nothing: Escape, a drop on the team's own tile, a drop on the panel.
    await page.waitForTimeout(400);
    const walked = (await probe(page, "units"))[0];
    check(walked.movesLeft > 0, `the drop left Dev team 1 with ${walked.movesLeft} moves, none for the drags after it`);
    const chip2 = page.locator('[data-team-mark][data-team-unit="1"]');
    await chip2.waitFor({ timeout: 5000 });
    {
      const at = await centre(chip2);
      await page.mouse.click(at.x, at.y);
    }
    await page.waitForFunction(() => window.__mapCareer.sceneReach() !== null, null, { timeout: 5000 }).catch(() => undefined);
    const reach2 = await probe(page, "reachable", 1);
    const target2 = (await insideCanvas(page, reach2, 30)).find((tile) => tile !== near);
    if (target2 === undefined) check(false, "after the drop no tile in reach is on the canvas for the drags that do nothing");
    else {
      const stands = async () => (await probe(page, "units"))[0];
      const was = await stands();
      // Escape ends the drag at once, the chip goes back, and the button coming up sends nothing.
      {
        const start = await centre(chip2);
        await page.mouse.move(start.x, start.y);
        await page.mouse.down();
        const to = await tilePoint(page, target2, 30);
        await page.mouse.move(to.x, to.y, { steps: 6 });
        await page.waitForTimeout(250);
        check((await probe(page, "walkDrag")) === 1, "a second drag is not under way before Escape");
        await page.keyboard.press("Escape");
        await page.waitForTimeout(200);
        check((await probe(page, "walkDrag")) === null, "Escape does not end the drag");
        const back = await centre(chip2);
        check(Math.abs(back.x - start.x) < 2 && Math.abs(back.y - start.y) < 2, `after Escape the chip is at (${Math.round(back.x)},${Math.round(back.y)}), not back at (${Math.round(start.x)},${Math.round(start.y)})`);
        await page.mouse.move(to.x + 4, to.y + 4, { steps: 3 });
        await page.mouse.up();
        await page.waitForTimeout(300);
        check(same(await stands(), was), `Escape and the button coming up changed Dev team 1: ${JSON.stringify(await stands())}, was ${JSON.stringify(was)}`);
      }
      // A drop on the team's own tile.
      {
        const start = await centre(chip2);
        await page.mouse.move(start.x, start.y);
        await page.mouse.down();
        await page.mouse.move(start.x + 40, start.y - 40, { steps: 4 });
        await page.mouse.move(start.x + 1, start.y - 12, { steps: 4 });
        await page.mouse.up();
        await page.waitForTimeout(300);
        check(same(await stands(), was), `a drop on the team's own tile changed Dev team 1: ${JSON.stringify(await stands())}, was ${JSON.stringify(was)}`);
      }
      // A drop on the panel on the right.
      {
        const title = await page.locator('aside[aria-label="Your company"] h1').boundingBox();
        must(title !== null, "the page has no company name");
        const start = await centre(chip2);
        await page.mouse.move(start.x, start.y);
        await page.mouse.down();
        await page.mouse.move(title.x + 20, title.y + 20, { steps: 8 });
        await page.waitForTimeout(250);
        check((await probe(page, "walkPath")) === null, "over the panel the path is up");
        await page.mouse.up();
        await page.waitForTimeout(300);
        check(same(await stands(), was), `a drop on the panel changed Dev team 1: ${JSON.stringify(await stands())}, was ${JSON.stringify(was)}`);
      }
      check(same(await cameraAt(page, [hqTile, far, near]), camera0), "the camera moved in the drags that sent nothing");
    }
    // A drag that starts on the map and not on a chip still pans the camera.
    {
      const before = await probe(page, "project", hqTile);
      const canvas = await mapCanvas(page).boundingBox();
      must(canvas !== null, "the map has no canvas");
      const x = canvas.x + canvas.width * 0.8;
      const y = canvas.y + canvas.height * 0.8;
      await page.mouse.move(x, y);
      await page.mouse.down();
      await page.mouse.move(x - 90, y - 70, { steps: 6 });
      await page.mouse.up();
      await page.waitForTimeout(400);
      const after = await probe(page, "project", hqTile);
      check(before !== null && after !== null && Math.hypot(after.x - before.x, after.y - before.y) > 20, `a drag on the canvas, off any chip, did not pan the map: ${JSON.stringify(before)} then ${JSON.stringify(after)}`);
    }
    // Draw calls at rest are what a team and a selection cost, and no more, after the path and the drags.
    const rest1 = await mapAtRest(page);
    must(rest1 !== null, "the map has no figures after the drags");
    check(rest1.rested, "after the paths and the drags the map never came to rest");
    check(rest1.drawCalls <= TEAM_DRAW_CALLS_MOST, `with a van and a tile selected the map takes ${rest1.drawCalls} draw calls, more than ${TEAM_DRAW_CALLS_MOST}`);
    if (rest0.shadows === rest1.shadows) check(rest1.drawCalls === rest0.drawCalls, `after the paths and the drags the map takes ${rest1.drawCalls} draw calls at rest, not the ${rest0.drawCalls} it took before them`);
    // The drop is kept: a reload brings the team back where it was dropped.
    await page.reload();
    await phaseIs(page, ["planning"]);
    await endButton(page, FIRST_YEAR).waitFor({ timeout: 15000 });
    check((await probe(page, "units"))[0]?.tile === near, `after a reload Dev team 1 is on tile ${(await probe(page, "units"))[0]?.tile}, not where the drag left it, ${near}`);
    consoleClean(bad);
    noLabEntry(urls);
    return `a path of ${path === null ? 0 : path.length} tiles to tile ${far} and "${words}" (the button: "${buttonWords}"), "${tooFar?.words}" beyond the reach, a drag from the chip to tile ${near} walked the team (${unitBefore.movesLeft} to ${unitAfter?.movesLeft} moves, no order taken), Escape, a drop on its own tile and on the panel sent nothing, the camera still, ${rest1.drawCalls} draw calls at rest (${rest0.drawCalls} before)`;
  } finally {
    leftOpen.push(context);
  }
};

/** Run 11, "sound": the cues asked for with the sound on, and none with it off. */
const soundPart = async (browser) => {
  const seed = careerSeed ?? SEEDS[0];
  const menu = (page) => page.getByRole("button", { name: /^Sound (ON|OFF)$/ });
  const popover = (page) => page.getByRole("dialog", { name: "Sound settings" });
  /** "Mute all" in the menu: opens it, toggles, closes it again. Returns the button's words after. */
  const toggleMute = async (page) => {
    await menu(page).click();
    await popover(page).getByRole("button", { name: "Mute all" }).click();
    const words = ((await menu(page).innerText()) ?? "").trim();
    await page.keyboard.press("Escape");
    await popover(page).waitFor({ state: "detached", timeout: 5000 });
    return words;
  };
  /** The orders of 1990 up to End: a home, a hire, a walk; the sounds asked for after each, by `on`. */
  const ordersOf1990 = async (page, afterEach) => {
    await chooseFromList(page);
    await mapRunning(page);
    await afterEach("the home", [HOME_CUE]);
    const hqTile = await probe(page, "cityTile", await probe(page, "hq"));
    await clickTile(page, hqTile);
    await giveOrder(page, /^Hire a dev team here/);
    await afterEach("the hire", [HOME_CUE, HIRE_CUE]);
    const far = await probe(page, "farthest", 1);
    must(far !== null, "Dev team 1 can walk nowhere from the headquarters");
    await columnToTop(page);
    await clickTile(page, far);
    const walk = ordersPanel(page).getByRole("button", { name: /^Move Dev team 1 here/ });
    await walk.waitFor({ timeout: 5000 });
    await walk.click();
    await page.waitForFunction((tile) => window.__mapCareer.units()[0]?.tile === tile, far, { timeout: 5000 });
    await afterEach("the walk", [HOME_CUE, HIRE_CUE, WALK_CUE]);
  };

  // The sound on: what each order asks for, once, and what End and the year ask for.
  let onLine;
  {
    const { context, page, bad, urls } = await freshPage(browser);
    try {
      await beginChoice(page, seed);
      check(same(await soundsNow(page), []), `choosing a home asked for sounds: ${JSON.stringify(await soundsNow(page))}`);
      check((await menu(page).innerText()).trim() === "Sound ON", `the header's sound button reads "${(await menu(page).innerText()).trim()}", not "Sound ON"`);
      await ordersOf1990(page, async (what, names) => {
        // Once the cue has come, a moment more: a cue asked for twice would show.
        await heardInOrder(page, names);
        await page.waitForTimeout(300);
        const after = await soundsNow(page);
        check(same(after, names), `after ${what} the sounds asked for are ${JSON.stringify(after)}, not ${JSON.stringify(names)}`);
      });
      // The header holds the sound menu with the company's name, at both desktop sizes.
      const wide = headerHolds(await headerPlaced(page), "1280x800");
      await page.setViewportSize(SMALL_DESKTOP);
      await page.waitForTimeout(800);
      const narrow = headerHolds(await headerPlaced(page), "1024x768");
      await menu(page).click();
      await popover(page).waitFor({ timeout: 5000 });
      await page.waitForTimeout(300);
      await shot(page, "map-career-sound-1024x768.png");
      await page.keyboard.press("Escape");
      await popover(page).waitFor({ state: "detached", timeout: 5000 });
      await page.setViewportSize(DESKTOP);
      await page.waitForTimeout(500);
      await shot(page, "map-career-header-1280x800.png");
      // End: a tick, then what the rivals' told moves and the year's close ask for, none of them twice.
      const before = (await soundsNow(page)).length;
      await endYear(page, FIRST_YEAR);
      const heard = await heardInOrder(page, [HOME_CUE, HIRE_CUE, WALK_CUE, END_CUE]);
      check(inOrder(heard, [HOME_CUE, HIRE_CUE, WALK_CUE, END_CUE]), `End did not ask for "${END_CUE}" after the orders: ${JSON.stringify(heard)}`);
      check(!heard.includes("ui-denied"), `a refusal was asked for in a year of orders the rules accepted: ${JSON.stringify(heard)}`);
      await page.waitForTimeout(1200);
      const reading = await soundsNow(page);
      await closeDialog(page, `Plan ${FIRST_YEAR + 1}`);
      await endButton(page, FIRST_YEAR + 1).waitFor();
      await page.waitForTimeout(1200);
      const closed = await soundsNow(page);
      check(same(reading, closed), `closing the report asked for more sounds: ${JSON.stringify(reading)} then ${JSON.stringify(closed)}`);
      // Another year, left with its report open, and a reload: nothing of it is played again.
      await endYear(page, FIRST_YEAR + 1);
      await heardInOrder(page, [END_CUE, END_CUE]);
      const counted = (await soundsNow(page)).filter((name) => name === END_CUE).length;
      check(counted === 2, `two Ends asked for "${END_CUE}" ${counted} times`);
      await page.waitForTimeout(1500);
      await page.reload();
      await phaseIs(page, ["planning"]);
      await mapRunning(page);
      await page.waitForTimeout(1500);
      const resumed = await soundsNow(page);
      check(same(resumed, []), `a reload with the report open asked for sounds: ${JSON.stringify(resumed)}`);
      const reopened = (await dialog(page).count()) === 1;
      consoleClean(bad);
      noLabEntry(urls);
      onLine = `on: ${JSON.stringify([HOME_CUE, HIRE_CUE, WALK_CUE])} for the home, the hire and the walk, "${END_CUE}" for End, ${before} sounds before End and ${closed.length} after the year, none twice, none on a reload (${reopened ? "the report open again" : "no report open"}); the header holds the menu and ${wide} (${narrow} at 1024x768)`;
    } finally {
      leftOpen.push(context);
    }
  }

  // The sound off, from the header's menu: nothing is asked for, and the sound on again asks again.
  let offLine;
  {
    const { context, page, bad, urls } = await freshPage(browser);
    try {
      await beginChoice(page, seed);
      const off = await toggleMute(page);
      check(off === "Sound OFF", `after "Mute all" the header's sound button reads "${off}", not "Sound OFF"`);
      await ordersOf1990(page, async (what) => {
        await page.waitForTimeout(300);
        const heard = await soundsNow(page);
        check(same(heard, []), `with the sound off, ${what} asked for ${JSON.stringify(heard)}`);
      });
      await endYear(page, FIRST_YEAR);
      await page.waitForTimeout(1200);
      check(same(await soundsNow(page), []), `with the sound off, a year asked for ${JSON.stringify(await soundsNow(page))}`);
      await closeDialog(page, `Plan ${FIRST_YEAR + 1}`);
      await endButton(page, FIRST_YEAR + 1).waitFor();
      const on = await toggleMute(page);
      check(on === "Sound ON", `after "Mute all" again the header's sound button reads "${on}", not "Sound ON"`);
      await endButton(page, FIRST_YEAR + 1).click();
      await strip(page).waitFor({ timeout: 5000 });
      const again = await heardInOrder(page, [END_CUE]);
      check(inOrder(again, [END_CUE]), `with the sound on again, End asked for ${JSON.stringify(again)}, not "${END_CUE}"`);
      await skipButton(page).click();
      await dialog(page).waitFor({ timeout: 15000 });
      consoleClean(bad);
      noLabEntry(urls);
      offLine = `off: the same orders, a year and its report asked for nothing, and with the sound on again End asked for "${END_CUE}"`;
    } finally {
      leftOpen.push(context);
    }
  }
  return `${onLine}; ${offLine}`;
};

/**
 * In the page, from now on: every frame's `animating()` and the map's frames drawn, and the centre of every rival's
 * chip. `moved` turns true when a rival's chip moves between two frames while the map animates (a chip follows its van).
 */
const startRecording = (page) =>
  page.evaluate(() => {
    const log = { running: true, frames: [], moved: false };
    const rivalChips = () =>
      [...document.querySelectorAll("[data-team-mark]")]
        .filter((chip) => chip.dataset.teamSeat !== "0")
        .map((chip) => {
          const box = chip.getBoundingClientRect();
          return [chip.dataset.teamMark, box.left + box.width / 2, box.top + box.height / 2];
        });
    let last = new Map();
    const look = () => {
      if (!log.running) return;
      const probe = window.__mapCareer;
      const chips = rivalChips();
      const animating = probe?.animating() ?? false;
      if (animating && chips.some(([key, x, y]) => last.has(key) && Math.hypot(x - last.get(key)[0], y - last.get(key)[1]) > 1)) log.moved = true;
      last = new Map(chips.map(([key, x, y]) => [key, [x, y]]));
      log.frames.push({ t: performance.now(), animating, drawn: probe?.stats()?.framesDrawn ?? null, chips });
      requestAnimationFrame(look);
    };
    window.__motionLog = log;
    requestAnimationFrame(look);
  });
const stopRecording = (page) =>
  page.evaluate(() => {
    const log = window.__motionLog;
    log.running = false;
    return log.frames;
  });
/**
 * What a recording says: how long each stretch of frames in which the map animated lasted, whether it was still at the
 * last frame, and each rival's chip that was away from where it ended, and moved, while it did.
 */
const readRecording = (frames) => {
  const stretches = [];
  let open = null;
  for (const frame of frames) {
    if (frame.animating) {
      open = open ?? { start: frame.t, end: frame.t };
      open.end = frame.t;
    } else if (open !== null) {
      stretches.push(open);
      open = null;
    }
  }
  const stillAtTheEnd = open !== null;
  if (open !== null) stretches.push(open);
  const last = frames[frames.length - 1];
  const finalAt = new Map((last?.chips ?? []).map(([key, x, y]) => [key, [x, y]]));
  const duringMotion = new Map();
  for (const frame of frames) {
    if (!frame.animating) continue;
    for (const [key, x, y] of frame.chips) {
      const list = duringMotion.get(key) ?? [];
      list.push([x, y]);
      duringMotion.set(key, list);
    }
  }
  const glides = [];
  for (const [key, positions] of duringMotion) {
    const end = finalAt.get(key);
    if (end === undefined) continue;
    let spread = 0;
    let away = 0;
    for (const [x, y] of positions) {
      away = Math.max(away, Math.hypot(x - end[0], y - end[1]));
      for (const [x2, y2] of positions) spread = Math.max(spread, Math.hypot(x - x2, y - y2));
    }
    if (spread > MOVED_PX && away > MOVED_PX) glides.push({ key, spread: Math.round(spread), away: Math.round(away), frames: positions.length });
  }
  return { longest: Math.round(Math.max(0, ...stretches.map((each) => each.end - each.start))), count: stretches.length, stillAtTheEnd, glides, frames: frames.length };
};
/**
 * "End", the strip, and the rivals' moves left to play at their own pace until the report opens: the frames recorded
 * from before End, and whether a picture was taken as a chip moved (`shotName`).
 */
const playPacedYear = async (page, year, shotName = null) => {
  await startRecording(page);
  await endButton(page, year).click();
  await strip(page).waitFor({ timeout: 5000 });
  let shotTaken = false;
  const until = Date.now() + 30000;
  while ((await dialog(page).count()) === 0 && Date.now() < until) {
    if (!shotTaken && shotName !== null && (await page.evaluate(() => window.__motionLog.moved))) {
      shotTaken = true;
      await shot(page, shotName);
    }
    await sleep(10);
  }
  must((await dialog(page).count()) === 1, `the year ${year}'s report did not open within 30 s of End`);
  return { frames: await stopRecording(page), shotTaken };
};
/**
 * In the page: clicks "Skip" in the very frame in which a rival's chip is seen to move while the map animates, and
 * keeps the next few frames. `window.__skipOnMotion` holds what it saw.
 */
const skipWhenMoving = (page) =>
  page.evaluate(() => {
    const seen = { clicked: false, animatingAfter: null, after: [], stop: false };
    window.__skipOnMotion = seen;
    const rivalChips = () =>
      new Map(
        [...document.querySelectorAll("[data-team-mark]")]
          .filter((chip) => chip.dataset.teamSeat !== "0")
          .map((chip) => {
            const box = chip.getBoundingClientRect();
            return [chip.dataset.teamMark, [box.left + box.width / 2, box.top + box.height / 2]];
          }),
      );
    let last = new Map();
    const look = () => {
      if (seen.stop) return;
      const probe = window.__mapCareer;
      const chips = rivalChips();
      if (seen.clicked) {
        seen.after.push({ animating: probe.animating(), chips: [...chips] });
        if (seen.after.length < 8) requestAnimationFrame(look);
        return;
      }
      const skip = [...document.querySelectorAll('section[aria-label="Your rivals move"] button')].find((button) => button.textContent.trim() === "Skip");
      const moving = probe.animating() && [...chips].some(([key, [x, y]]) => last.has(key) && Math.hypot(x - last.get(key)[0], y - last.get(key)[1]) > 1);
      last = chips;
      if (skip !== undefined && moving) {
        skip.click();
        seen.clicked = true;
        seen.animatingAfter = probe.animating();
      }
      requestAnimationFrame(look);
    };
    requestAnimationFrame(look);
  });
/** Every rival's chip now: its key and centre. */
const rivalChipsNow = (page) =>
  page.evaluate(() =>
    [...document.querySelectorAll("[data-team-mark]")]
      .filter((chip) => chip.dataset.teamSeat !== "0")
      .map((chip) => {
        const box = chip.getBoundingClientRect();
        return [chip.dataset.teamMark, box.left + box.width / 2, box.top + box.height / 2];
      }),
  );
/** Whether two readings of the rivals' chips hold the same chips, each within a pixel and a half of the other's place. */
const chipsEqual = (a, b) => a.length === b.length && a.every(([key, x, y]) => b.some(([key2, x2, y2]) => key2 === key && Math.hypot(x - x2, y - y2) <= 1.5));

/** "End", the strip's "Continue" (reduced motion shows every move at once), the report closed, the next End shown. */
const playStillYear = async (page, year) => {
  await endButton(page, year).click();
  await strip(page).waitFor({ timeout: 5000 });
  await strip(page).getByRole("button", { name: "Continue", exact: true }).click();
  await dialog(page).waitFor({ timeout: 15000 });
  await closeDialog(page, `Plan ${year + 1}`);
  await endButton(page, year + 1).waitFor();
};
/**
 * A career on `seed` to the planning of `year`: its first home, a dev team hired at the headquarters, every year before
 * `year` played by `play(page, year)`, which closes the report. `reduced` is a browser that asks for reduced motion.
 */
const careerToYear = async (browser, seed, year, { reduced = false, play }) => {
  const made = await freshPage(browser, reduced ? { device: { viewport: DESKTOP, reducedMotion: "reduce" } } : {});
  const { page } = made;
  await beginChoice(page, seed);
  await chooseFromList(page);
  await mapRunning(page);
  const hqTile = await probe(page, "cityTile", await probe(page, "hq"));
  await clickTile(page, hqTile);
  await giveOrder(page, /^Hire a dev team here/);
  for (let each = FIRST_YEAR; each < year; each++) await play(page, each);
  return { ...made, hqTile };
};

/** Run 11, "motion": a rival's van glides in a year's close, the map rests after it, and Skip and reduced motion end it. */
const motionPart = async (browser) => {
  // 1. A year in which a rival's van glides: every year played at its own pace, its frames recorded.
  let found = null;
  const gaveWay = [];
  for (const seed of GLIDE_SEEDS) {
    const { context, page, bad, urls } = await freshPage(browser);
    try {
      await beginChoice(page, seed);
      await chooseFromList(page);
      await mapRunning(page);
      const hqTile = await probe(page, "cityTile", await probe(page, "hq"));
      await clickTile(page, hqTile);
      await giveOrder(page, /^Hire a dev team here/);
      for (let year = FIRST_YEAR; year < FIRST_YEAR + GLIDE_YEARS_MOST && found === null; year++) {
        const played = await playPacedYear(page, year, "map-career-glide-1280x800.png");
        const read = readRecording(played.frames);
        check(!read.stillAtTheEnd, `seed ${seed}, ${year}: the map was still animating when the report opened`);
        check(read.longest <= BEAT_MS, `seed ${seed}, ${year}: a motion lasted ${read.longest} ms, more than one move's ${BEAT_MS}`);
        if (read.glides.length === 0) {
          await closeDialog(page, `Plan ${year + 1}`);
          await endButton(page, year + 1).waitFor();
          continue;
        }
        // The year a rival's van glided: its report is open, and the map must be at rest after the motion's last frame.
        const text = await reportText(page);
        const units = await probe(page, "units");
        check((await probe(page, "animating")) === false, `seed ${seed}, ${year}: the map is animating with the report open`);
        const rest = await mapAtRest(page);
        must(rest !== null, `seed ${seed}, ${year}: the map has no figures after the glide`);
        check(rest.rested, `seed ${seed}, ${year}: after the rival's van glided the map drew a frame in every second of the 15 s that followed`);
        await closeDialog(page, `Plan ${year + 1}`);
        await endButton(page, year + 1).waitFor();
        await clickTile(page, hqTile);
        const withVan = await mapAtRest(page);
        must(withVan !== null, `seed ${seed}, ${year}: the map has no figures with the headquarters selected`);
        check(withVan.rested, `seed ${seed}, ${year}: with the headquarters selected the map never came to rest`);
        check(withVan.drawCalls <= TEAM_DRAW_CALLS_MOST, `seed ${seed}, ${year}: with vans and a tile selected the map takes ${withVan.drawCalls} draw calls, more than ${TEAM_DRAW_CALLS_MOST}`);
        // A rival's chip, hovered: whose team it is, and no more (no cash, no walk).
        const [rivalChip] = await rivalChipsNow(page);
        if (rivalChip === undefined) check(false, `seed ${seed}, ${year}: no rival's chip is on the map to hover after its van glided`);
        else {
          await page.mouse.move(rivalChip[1], rivalChip[2], { steps: 3 });
          const chipCard = await cardWhen(page, (card) => card !== null && /'s dev team$/.test(card.title));
          check(chipCard !== null && /'s dev team$/.test(chipCard.title) && chipCard.lines.length === 0, `hovering a rival's chip the card is ${JSON.stringify(chipCard)}, not "<company>'s dev team" and no more`);
          check((await probe(page, "walkPath")) === null, "a path is drawn over a rival's chip");
          await pointerOff(page);
        }
        const times = await probe(page, "rivalTimes");
        const slow = times.filter((ms) => ms >= RIVAL_MS);
        check(times.length >= 3 * (year - FIRST_YEAR + 1), `seed ${seed}: ${times.length} rival turns timed in ${year - FIRST_YEAR + 1} years`);
        check(slow.length === 0, `${slow.length} of ${times.length} rival turns took ${RIVAL_MS} ms or more with the moves on show: ${slow.map((ms) => Math.round(ms)).join(", ")}`);
        check((await probe(page, "where")) === "worker", `the rivals played on ${await probe(page, "where")}, not in the worker`);
        rivalTimings.push(...times);
        found = { seed, year, text, units, read, withVan, longestTurn: Math.round(Math.max(...times)), shotTaken: played.shotTaken };
      }
      consoleClean(bad);
      noLabEntry(urls);
    } finally {
      leftOpen.push(context);
    }
    if (found === null) gaveWay.push(`seed ${seed}`);
    else break;
  }
  must(found !== null, `no year in ${GLIDE_YEARS_MOST} on seeds ${GLIDE_SEEDS.join(" and ")} showed a rival's van gliding (${gaveWay.join(", ")})`);
  const { seed, year } = found;
  const glide = found.read.glides[0];
  check(glide.frames >= 2, `the rival's chip was seen moving in ${glide.frames} frames only`);

  // 2. The same year again, "Skip" pressed in the frame a rival's van is seen on its way: the van is where it was going at once.
  let skipLine;
  {
    const { context, page, bad } = await careerToYear(browser, seed, year, { play: playYear });
    try {
      await skipWhenMoving(page);
      await endButton(page, year).click();
      await dialog(page).waitFor({ timeout: 30000 });
      const seen = await page.evaluate(() => {
        window.__skipOnMotion.stop = true;
        return window.__skipOnMotion;
      });
      check(seen.clicked, `playing ${year} again on seed ${seed}, no rival's van was seen on its way, and Skip was not pressed`);
      check(seen.animatingAfter === false, `animating() is ${seen.animatingAfter} in the moment after Skip: the motion goes on`);
      check(seen.after.length > 0 && seen.after.every((frame) => !frame.animating), `the map animates in the frames after Skip: ${JSON.stringify(seen.after.map((frame) => frame.animating))}`);
      const rest = await mapAtRest(page);
      must(rest !== null, "the map has no figures after Skip");
      check(rest.rested, "after Skip the map drew a frame in every second of the 15 s that followed");
      const final = await rivalChipsNow(page);
      const last = seen.after[seen.after.length - 1];
      check(last !== undefined && chipsEqual(last.chips.map(([key, [x, y]]) => [key, x, y]), final), `the rivals' chips a few frames after Skip, ${JSON.stringify(last?.chips)}, are not where they are at rest, ${JSON.stringify(final)}`);
      check((await reportText(page)) === found.text, `the report of ${year} differs when Skip ends the year: the state is not the same`);
      check(same(await probe(page, "units"), found.units), `Dev team 1 after ${year} is ${JSON.stringify(await probe(page, "units"))} with Skip, ${JSON.stringify(found.units)} without`);
      check((await probe(page, "animating")) === false, "the map is animating with the report open after Skip");
      consoleClean(bad);
      skipLine = `Skip in the frame the van was seen moving ended it at once, the chips where they stop, the report and the team as without`;
    } finally {
      leftOpen.push(context);
    }
  }

  // 3. Reduced motion: every move shown at once, "Continue", no motion, and the year the same.
  let stillLine;
  {
    const { context, page, bad } = await careerToYear(browser, seed, year, { reduced: true, play: playStillYear });
    try {
      await startRecording(page);
      await endButton(page, year).click();
      await strip(page).waitFor({ timeout: 5000 });
      check((await skipButton(page).count()) === 0, "under reduced motion the strip offers Skip");
      await strip(page).getByRole("button", { name: "Continue", exact: true }).click();
      await dialog(page).waitFor({ timeout: 15000 });
      await page.waitForTimeout(500);
      const frames = await stopRecording(page);
      const read = readRecording(frames);
      check(frames.length > 0 && frames.every((frame) => !frame.animating), `under reduced motion the map animated: ${read.count} stretches, the longest ${read.longest} ms`);
      check(read.glides.length === 0, `under reduced motion a rival's chip moved: ${JSON.stringify(read.glides)}`);
      check((await reportText(page)) === found.text, `the report of ${year} differs under reduced motion: the state is not the same`);
      check(same(await probe(page, "units"), found.units), `Dev team 1 after ${year} is ${JSON.stringify(await probe(page, "units"))} under reduced motion, ${JSON.stringify(found.units)} without`);
      const rest = await mapAtRest(page);
      must(rest !== null, "the map has no figures under reduced motion");
      check(rest.rested, "under reduced motion the map drew a frame in every second of the 15 s after the year");
      consoleClean(bad);
      stillLine = `reduced motion: "Continue", no motion in ${frames.length} frames, the same report and team`;
    } finally {
      leftOpen.push(context);
    }
  }
  return `seed ${seed}, ${year}: a rival's van glided (its chip moved ${glide.spread} px over ${glide.frames} frames, the longest motion ${found.read.longest} ms of ${BEAT_MS}), then the map rested with ${found.withVan.drawCalls} draw calls with a van and a tile selected, the rivals' longest turn ${found.longestTurn} ms${found.shotTaken ? ", a picture taken as it moved" : ""}; ${skipLine}; ${stillLine}`;
};

/** 11. Hover, path, sound, motion and drag. */
const interactivityRun = async (browser) => {
  const lines = [];
  for (const [name, run] of [
    ["hover", hoverPart],
    ["path", pathPart],
    ["sound", soundPart],
    ["motion", motionPart],
  ]) {
    if (onlyParts !== null && !onlyParts.has(name)) continue;
    lines.push(await part(name, () => run(browser)));
    for (const context of leftOpen.splice(0)) await context.close().catch(() => undefined);
  }
  return lines.join("; ");
};

// ---------------------------------------------------------------------------------------------------------------

const RUNS = [
  [1, "The first screen", firstScreenRun],
  [2, "A career, three years", threeYearsRun],
  [3, "A reload mid-year", reloadRun],
  [4, "A whole career", wholeCareerRun],
  [5, "The classic career beside it", classicRun],
  [6, "The race", raceRun],
  [7, "A phone and a machine without WebGL", phoneRun],
  [8, "Dev teams", teamsRun],
  [9, "Dev teams take ground", groundRun],
  [10, "Buyouts", buyoutRun],
  [11, "Hover, path, sound, motion and drag", interactivityRun],
];

const main = async () => {
  if (build) {
    const built = spawnSync("npx", ["vite", "build"], { cwd: ROOT, stdio: ["ignore", "ignore", "inherit"] });
    if (built.status !== 0) throw new Error("vite build failed");
  }
  await startServer();
  reportShots = mkdtempSync(join(tmpdir(), "map-career-check-"));
  if (shotsDir !== null) mkdirSync(shotsDir, { recursive: true });

  const browser = await chromium.launch();
  try {
    for (const [n, name, run] of RUNS) {
      if (only !== null && !only.has(n)) continue;
      current = `${n}. ${name}`;
      const started = Date.now();
      const before = failures.length;
      let line;
      try {
        line = await run(browser);
      } catch (error) {
        // Where in this script it stopped, for a failure Playwright names only by its locator.
        const at = String(error?.stack ?? "").match(/map-career-check\.mjs:(\d+)/);
        const message = `${error instanceof Stop ? error.message : String(error?.message ?? error).split("\n")[0]}${at === null ? "" : ` (line ${at[1]})`}`;
        failures.push(`${current}: ${message}`);
        try {
          if (lastPage !== null && !lastPage.isClosed()) await lastPage.screenshot({ path: join(reportShots, `stopped-run-${n}.png`) });
        } catch {
          // The page is gone: no picture.
        }
        line = `stopped: ${message}`;
      }
      for (const context of leftOpen.splice(0)) await context.close().catch(() => undefined);
      lastPage = null;
      const seconds = ((Date.now() - started) / 1000).toFixed(1);
      console.log(`${current}: ${failures.length === before ? "passed" : "FAILED"} (${seconds}s) ${line}`);
    }
  } finally {
    await browser.close();
  }

  if (rivalTimings.length > 0) {
    const sorted = [...rivalTimings].sort((a, b) => a - b);
    console.log(`rival turns: ${sorted.length}, median ${sorted[Math.floor(sorted.length / 2)].toFixed(1)} ms, longest ${sorted[sorted.length - 1].toFixed(1)} ms`);
  }
  console.log(`screenshots: ${reportShots}`);
  if (shotsDir !== null) console.log(`screenshots also in: ${shotsDir}`);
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
