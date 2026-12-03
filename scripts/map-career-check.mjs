#!/usr/bin/env node
/**
 * The browser check of the map career: builds the app, serves `dist` with `vite preview`, and plays the map career in
 * headless Chromium through the first screen, the map's canvas and `window.__mapCareer` (src/ui/map/mapProbe.ts).
 *
 *   node scripts/map-career-check.mjs [--no-build] [--shots <dir>] [--only <n,n>]
 *
 * The runs, each on a fresh page at 1280x800 whose browser reports eight cores (the map on "high"), the tours marked
 * seen:
 *   1. the first screen: "Quick race", "Career" (pressed) and "Classic career" in the Mode group; no resume button;
 *   2. a career, three years: the home chosen on the canvas, an office opened and a campaign run, "End 1990", the rivals'
 *      strip and Skip, the year's report with the map's lines, the column at 1280x800 and 1024x768, two more years;
 *      every rival's turn under 200 ms, in the worker, and no lab's entry chunk ever fetched;
 *   3. a reload mid-year (a scout kept), a reload while the rivals move (the year finished on its own), "Save and
 *      leave" and its resume, "Abandon game", and a save from another version refused once, then forgotten;
 *   4. a whole career, the generator's home, every year skipped through to the end screen;
 *   5. the classic career beside it: its 3D office, a year, its resume button; then a map career, which a reload
 *      reopens ahead of the classic save (Decision 10), and both resume buttons;
 *   6. the race: no map career chunk, no lab entry, none of its scripts holding the map career's words or three's
 *      renderer;
 *   7. a phone ("iPhone 13") and a desktop without WebGL: no "Classic career", and Career is today's career, no canvas.
 *
 * Every page fails on any console error or warning but the software renderer's "GPU stall due to ReadPixels", and on
 * any page error. Screenshots go to a fresh temporary folder (printed), and with `--shots <dir>` there too. Prints one
 * line per run, then every failure, and exits 1 if there is any. `--no-build` serves the `dist` that is there. Not part
 * of `npm test`: it needs a browser and takes minutes.
 */
import { spawn, spawnSync } from "node:child_process";
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync } from "node:fs";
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

const FIRST_YEAR = 1990;
const LAST_YEAR = 2038;
const MOST_YEARS = LAST_YEAR - FIRST_YEAR + 1;
/** C4: the most a rival's whole turn may take, in ms. */
const RIVAL_MS = 200;
/** A dialog ignores a click this soon after it opens (src/ui/useDialog.ts, SETTLE_MS), with a margin. */
const SETTLE_MS = 600;
/** The seeds run 2 tries, in order, for one with a city to open an office in during 1990. */
const SEEDS = Array.from({ length: 20 }, (_, i) => i + 1);
const RACE_SEED = "20417";

/** A lab's entry chunk: the game never loads one (vite.config.ts keeps the shared map modules out of them). */
const LAB_ENTRY = /\/assets\/(lab|mapLab)-[^/]*\.js(\?|$)/;
/** The map career's own chunks: the race never loads them. */
const MAP_CHUNK = /\/assets\/(MapCareerScreen|MapWorldView)-/;
const MAP_WORDS_IN_SCRIPT = ["A map career needs one Incumbent and three startups.", "WebGLRenderer"];
const REFUSED_LINE = "Your saved map career was made by an older version";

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
 * watched and its requests kept. `device` stands in for the plain viewport.
 */
const freshPage = async (browser, { device = null, tour = false } = {}) => {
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
 * In the page: watches the map save in IndexedDB until it holds the player's End of the year open now, and says how
 * far the rivals had got in it: `midYear` with a rival still to move, `moved` of the `rivals` after the player.
 */
const endInSave = ([db, storeName, id]) =>
  new Promise((done, fail) => {
    const until = Date.now() + 5000;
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
      let years = null;
      const look = async () => {
        const save = await read();
        if (years === null) years = save.actions.length;
        const ended = save.actions.length > years || save.actions[save.actions.length - 1][0].some((action) => action.kind === "endTurn");
        if (ended) {
          connection.close();
          const { turnOrder, mover, open } = save.state.map;
          const player = turnOrder.indexOf(0);
          done({
            midYear: open && mover < turnOrder.length && turnOrder[mover] !== 0,
            moved: Math.max(0, mover - player - 1),
            rivals: turnOrder.length - player - 1,
          });
        } else if (Date.now() > until) {
          connection.close();
          fail(new Error("the End never reached the save"));
        } else setTimeout(() => look().catch(fail), 2);
      };
      look().catch(fail);
    };
  });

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

/** An order for the tile selected: its button, then "Do it" once the question takes clicks. Returns the button's words. */
const giveOrder = async (page, label) => {
  const button = ordersPanel(page).getByRole("button", { name: label }).first();
  await button.waitFor({ timeout: 5000 });
  const words = (await button.locator("span").first().innerText()).trim();
  must(await button.isEnabled(), `"${words}" is blocked: ${await button.getAttribute("title")}`);
  await button.click();
  await closeDialog(page, "Do it");
  return words;
};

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

    // A campaign in the home city.
    await clickTile(page, await probe(page, "cityTile", home));
    const campaign = await giveOrder(page, /^Run a campaign in /);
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
  const { context, page, bad, urls } = await freshPage(browser);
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
    await page.waitForTimeout(300); // the save after the order is written
    await page.reload();
    await phaseIs(page, ["planning"]);
    await endButton(page, 1993).waitFor({ timeout: 15000 });
    check((await probe(page, "year")) === 1993, `after the reload the year is ${await probe(page, "year")}, not 1993`);
    check((await probe(page, "ordersLeft")) === left, `after the reload ${await probe(page, "ordersLeft")} orders are left, not ${left}`);
    const taken = ordersPanel(page).locator("h3", { hasText: "Taken this year" }).locator("xpath=following-sibling::ul[1]");
    check((await taken.count()) === 1 && (await taken.innerText()).includes("Scouted round a tile"), "after the reload the scout is not among this year's orders");
    notes.push(`a reload in 1993 kept the scout and ${left} orders left`);

    // A reload while the rivals move: the year finishes on its own.
    await mapRunning(page);
    // The reload comes as soon as the strip shows and the End is in the save: a reload before that write is done
    // loses the End with the page, as any unload before a write does, and would test the browser, not the game.
    const endSaved = page.evaluate(endInSave, [MAP_DB, MAP_DB_STORE, MAP_SAVE_ID]);
    await endButton(page, 1993).click();
    await strip(page).waitFor({ timeout: 5000 });
    const atReload = await endSaved;
    await page.reload();
    await page.waitForFunction(() => window.__mapCareer !== undefined, null, { timeout: 30000 });
    // The rest of the rivals on show first when the reload came before the last of them, then the report. Which one
    // comes first is not checked: the rivals may finish between the save read above and the reload.
    const first = await page
      .waitForFunction(
        () => (document.querySelector('section[aria-label="Your rivals move"]') !== null ? "strip" : document.querySelector('[role="dialog"]') !== null ? "report" : false),
        null,
        { timeout: 20000 },
      )
      .then((handle) => handle.jsonValue());
    if (first === "strip") {
      check((await strip(page).innerText()).includes("1993"), "the resumed rivals' strip does not say 1993");
      const skip = skipButton(page);
      if (await skip.isVisible().catch(() => false)) await skip.click().catch(() => undefined);
    }
    await dialog(page).waitFor({ timeout: 20000 });
    check((await probe(page, "phase")) === "planning", `with the report open the phase is ${await probe(page, "phase")}`);
    check((await probe(page, "year")) === 1994, `with the report open the year is ${await probe(page, "year")}, not 1994`);
    await closeDialog(page, "Plan 1994");
    await endButton(page, 1994).waitFor({ timeout: 5000 });
    notes.push(
      `a reload while the rivals moved (${atReload.midYear ? `${atReload.moved} of ${atReload.rivals} moved in the save at the End` : "the year already done in the save at the End"}) finished 1993 (${first === "strip" ? "the rest of the rivals shown first" : "the report at once"})`,
    );

    // Save and leave, then resume.
    await page.getByRole("button", { name: "New game", exact: true }).click();
    await closeDialog(page, "Save and leave");
    await firstScreen(page).waitFor();
    const resume = page.getByRole("button", { name: "Resume your career (1994)", exact: true });
    await resume.waitFor({ timeout: 5000 });
    await resume.click();
    await endButton(page, 1994).waitFor({ timeout: 15000 });
    check((await probe(page, "year")) === 1994, `the resumed career is in ${await probe(page, "year")}`);
    notes.push('"Save and leave" offered "Resume your career (1994)", which resumed');

    // Abandon: no map resume button.
    await page.getByRole("button", { name: "New game", exact: true }).click();
    await closeDialog(page, "Abandon game");
    await firstScreen(page).waitFor();
    await page.waitForTimeout(500);
    check((await resumeMap(page).count()) === 0, '"Abandon game" left a map resume button');
    notes.push('"Abandon game" left none');

    // A save from another version: refused once, told, then forgotten.
    await page.evaluate(
      ([flagKey, db, storeName, id]) =>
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
            tx.objectStore(storeName).put({ version: 99 }, id);
            tx.oncomplete = () => {
              connection.close();
              done();
            };
            tx.onerror = () => fail(tx.error);
          };
        }),
      [MAP_PLAYING_KEY, MAP_DB, MAP_DB_STORE, MAP_SAVE_ID],
    );
    await page.reload();
    await firstScreen(page).waitFor({ timeout: 15000 });
    const line = page.getByText(REFUSED_LINE);
    await line.waitFor({ timeout: 5000 }).catch(() => undefined);
    check(await line.isVisible(), `the first screen does not say "${REFUSED_LINE}…"`);
    check((await resumeMap(page).count()) === 0, "a refused save is offered as a resume button");
    await page.reload();
    await firstScreen(page).waitFor({ timeout: 15000 });
    await page.waitForTimeout(500);
    check((await page.getByText(REFUSED_LINE).count()) === 0, "a second reload still says the save was refused");
    check((await page.evaluate((key) => localStorage.getItem(key), MAP_PLAYING_KEY)) === null, "the map career's flag is still set");
    check((await resumeMap(page).count()) === 0, "a second reload offers a map resume button");
    notes.push("a save from version 99 was refused once, then forgotten");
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
    await page.waitForTimeout(300);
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

// ---------------------------------------------------------------------------------------------------------------

const RUNS = [
  [1, "The first screen", firstScreenRun],
  [2, "A career, three years", threeYearsRun],
  [3, "A reload mid-year", reloadRun],
  [4, "A whole career", wholeCareerRun],
  [5, "The classic career beside it", classicRun],
  [6, "The race", raceRun],
  [7, "A phone and a machine without WebGL", phoneRun],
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
