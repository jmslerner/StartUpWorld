import { lazy, Suspense, useCallback, useEffect, useId, useLayoutEffect, useMemo, useRef, useState, type RefObject } from "react";
import { MAP_CAREER } from "../../config";
import { rulesForTurn } from "../../engine/career";
import type { Plan } from "../../engine/types";
import type { MapAction, MapCareerState } from "../../map";
import { mapSceneFor } from "../../scene/mapScene";
import { workingCompany } from "../../state/mapDraft";
import type { MapIntent } from "../../state/mapPlay";
import { mapPointOf, type MapPoint } from "../../state/mapSave";
import { browserStorage, gameStore } from "../../state/useGame";
import { appMap, useMap } from "../../state/useMap";
import { MAP_WORDS } from "../../world/map/mapWords";
import type { MapSceneSource, MapViewState } from "../../world/map/mountMapWorld";
import type { InteractableHit } from "../../world/types/handle";
import type { InteractableTarget } from "../../world/types/interaction";
import type { MapChange, MapCity, MapScene, MapWorldHandle } from "../../world/types/map";
import { hasFinePointer, prefersReducedMotion } from "../../world/ui/environment";
import { WorldBoundary } from "../../world/ui/WorldShell";
import { careerHiringView } from "../careerHiring";
import { officeMoveView } from "../careerPlan";
import { careerReportView, rivalCareerRows } from "../careerReport";
import { buyersBySeat, careerStatusView, datedYear, timelineView } from "../careerTimeline";
import { nextStep, observeTour, shouldStartTour, startTour, type TourState, type TourWatch } from "../careerTour";
import { CareerStatus } from "../components/CareerStatus";
import { CareerTour } from "../components/CareerTour";
import { EventBanner } from "../components/EventBanner";
import { HowToPlayDialog } from "../components/HowToPlay";
import { PlanningPanel } from "../components/PlanningPanel";
import { ProjectionCard } from "../components/ProjectionCard";
import { QuarterReport } from "../components/QuarterReport";
import { ResourceBar } from "../components/ResourceBar";
import { RivalsPanel } from "../components/RivalsPanel";
import { SoundMenu } from "../components/SoundMenu";
import { Timeline } from "../components/Timeline";
import { YearSummary } from "../components/YearSummary";
import { moneyInBillions } from "../format";
import { EndView } from "../screens/EndScreen";
import { BUTTON, BUTTON_ON, HINT, PRIMARY, TONE } from "../styles";
import { useDialog } from "../useDialog";
import { eventView, reportView, resourceView, rivalsView } from "../viewModel";
import { wordsFor } from "../words";
import { changeForBeat, oneShot } from "./beatChange";
import { CityPanel } from "./CityPanel";
import { HomeChoicePanel } from "./HomeChoicePanel";
import { homeChoiceView } from "./homeChoice";
import { cardsAllowed, type HoverCard } from "./hoverCard";
import { createHoverStore, type ChipHover } from "./hoverStore";
import { MapCityLabels } from "./MapCityLabels";
import { MapHoverCard } from "./MapHoverCard";
import { MapTeamMarks } from "./MapTeamMarks";
import { MapWalkDrag } from "./MapWalkDrag";
import { MapWalkPath } from "./MapWalkPath";
import { tileView, rivalOfficesView } from "./mapCity";
import { mapHelp } from "./mapHelp";
import { offersTeamOrder, ordersView, type OrderOption, type TeamRow } from "./mapOrders";
import { mapPlanningView } from "./mapPlan";
import { installMapProbe } from "./mapProbe";
import { createMapSound, mapPan } from "./mapSound";
import { mapTabFor, mapTourSteps, readMapTourSeen, writeMapTourSeen } from "./mapTour";
import { mapYearView } from "./mapYear";
import { MapYearLines } from "./MapYearLines";
import { askOrder, openQuestion, type AskedOrder, type OrderMoment } from "./orderQuestion";
import { Ask, OrdersPanel } from "./OrdersPanel";
import { RivalMoves } from "./RivalMoves";
import { beatLines, BEAT_MS, beatsVisible, endsAtOnce, nextBeat, resumedPlayFrom, type BeatPace } from "./rivalBeats";
import { RivalOffices } from "./RivalOffices";
import { teamFocus } from "./teamFocus";
import type { TeamName } from "./teamMarks";
import type { MoveOrder } from "./walkDrag";

/** The 3D map, and three.js with it, loaded only once the map career's screen is up. */
const MapWorldView = lazy(() => import("../../world/map/MapWorldView"));

const CONFIG = MAP_CAREER;
const NO_VIEW: MapViewState = { status: "starting", handle: null };
const NO_CITIES: readonly MapCity[] = [];
const NO_TEAMS: readonly TeamName[] = [];
const NO_ROWS: readonly TeamRow[] = [];

type Tab = "plan" | "city" | "rivals";

/** The screen's one source of maps: the latest scene it was shown, told to the map world as it changes. */
interface ShownScene extends MapSceneSource {
  /** `change`, what moved from the scene before, is held for the world to take once with the scene. */
  show(scene: MapScene, change?: MapChange): void;
  /** The scene shown, or null before the first. */
  peek(): MapScene | null;
}

const shownScene = (): ShownScene => {
  let scene: MapScene | null = null;
  const pending = oneShot<MapChange>();
  const listeners = new Set<() => void>();
  return {
    get: () => {
      if (scene === null) throw new Error("The map career's screen has no map to show yet.");
      return scene;
    },
    change: pending.take,
    peek: () => scene,
    subscribe: (listener) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    show: (next, change) => {
      if (next === scene) return;
      scene = next;
      pending.put(change);
      for (const listener of [...listeners]) listener();
    },
  };
};

/** The rivals' moves on show: the year as the player ended it, its plan, and how the moves are paced. */
interface BeatPlay extends BeatPace {
  readonly from: MapCareerState;
  readonly draft: Plan;
}

interface QuitProps {
  /**
   * While choosing nothing of this career is saved, and the save on disk, if any, is an earlier career's: the dialog
   * offers only going back to the first screen, which keeps that save, or choosing on.
   */
  choosing: boolean;
  busy: boolean;
  onSave: () => void;
  onAbandon: () => void;
  onKeep: () => void;
}

/** "New game": save and leave, abandon, or keep playing; while choosing, back to the first screen or keep choosing. */
const QuitDialog = ({ choosing, busy, onSave, onAbandon, onKeep }: QuitProps) => {
  const titleId = useId();
  const keepRef = useRef<HTMLButtonElement | null>(null);
  const keep = useDialog(onKeep, keepRef);
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-ink/80 p-4 backdrop-blur-sm" role="dialog" aria-modal="true" aria-labelledby={titleId}>
      <div className="panel-surface w-full max-w-sm rounded-xl p-4">
        <h2 id={titleId} className="text-sm font-semibold text-gray-100">
          New game
        </h2>
        <p className={`${HINT} mt-1`}>{choosing ? "No city is chosen yet, so there is nothing to save." : "Save this career to resume it later, or give it up."}</p>
        <div className="mt-4 flex flex-col gap-2">
          <button type="button" disabled={busy} onClick={onSave} className={`${BUTTON} px-3 py-2 text-sm`}>
            {choosing ? "Back to the first screen" : "Save and leave"}
          </button>
          {!choosing && (
            <button type="button" disabled={busy} onClick={onAbandon} className="rounded-lg bg-red-500/20 px-3 py-2 text-sm font-semibold text-red-400 hover:bg-red-500/30 disabled:opacity-40">
              Abandon game
            </button>
          )}
          <button ref={keepRef} type="button" disabled={busy} onClick={keep} className={PRIMARY}>
            {choosing ? "Keep choosing" : "Keep playing"}
          </button>
        </div>
      </div>
    </div>
  );
};

interface MapCareerScreenProps {
  intent: MapIntent;
  /** The screen is done: the point of the save it left, or null when there is none to offer. */
  onClose: (point: MapPoint | null) => void;
}

/**
 * The map career: the map on the left, and on the right a column that scrolls on its own with the career's timeline,
 * status, resources and event, the plan, the city and the rivals in tabs, and End at the bottom. While choosing, the
 * column holds the home choice alone. Laid out for a desktop window, 1024 × 768 and up. Default-exported, so the app
 * loads it lazily.
 */
const MapCareerScreen = ({ intent, onClose }: MapCareerScreenProps) => {
  const { store, rivals } = appMap();
  const phase = useMap((game) => game.phase);
  const career = useMap((game) => game.career);
  const seed = useMap((game) => game.seed);
  const setup = useMap((game) => game.setup);
  const choice = useMap((game) => game.choice);
  const state = useMap((game) => game.state);
  const draft = useMap((game) => game.draft);
  const lastLog = useMap((game) => game.lastLog);
  const reportOpen = useMap((game) => game.reportOpen);
  const beats = useMap((game) => game.beats);
  const milestones = useMap((game) => game.milestones);
  const over = useMap((game) => game.over);
  const unsaved = useMap((game) => game.unsaved);
  const failure = useMap((game) => game.failure);
  const chooseHome = useMap((game) => game.chooseHome);
  const setDraft = useMap((game) => game.setDraft);
  const closeReport = useMap((game) => game.closeReport);
  const openReport = useMap((game) => game.openReport);
  const words = useMemo(() => wordsFor(CONFIG), []);
  const help = useMemo(() => mapHelp(CONFIG), []);

  const [tab, setTab] = useState<Tab>("plan");
  const [helpOpen, setHelpOpen] = useState(false);
  const [quitOpen, setQuitOpen] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const [fullReport, setFullReport] = useState(false);
  const [orderNote, setOrderNote] = useState<string | null>(null);
  const [asked, setAsked] = useState<AskedOrder | null>(null);
  const [play, setPlay] = useState<BeatPlay | null>(null);
  const [view, setView] = useState<MapViewState>(NO_VIEW);
  // What the pointer is over: in a store the hover card reads, not in state, so a pointer crossing tiles draws no screen.
  const [hovers] = useState(createHoverStore);
  const [fine] = useState(hasFinePointer);
  // The card the page shows now, for the browser checks' probe.
  const cardRef = useRef<HoverCard | null>(null);
  // The path of a walk the page has given the map now, for the probe.
  const pathRef = useRef<readonly number[] | null>(null);
  // The team whose chip is being dragged now, for the probe.
  const dragRef = useRef<number | null>(null);
  const [tile, setTile] = useState<number | null>(null);
  const viewRef = useRef<MapViewState>(NO_VIEW);
  // The stage's select, with the world it was handed over by: a reloaded view's new stage hands over its own.
  const selectRef = useRef<{ readonly select: (target: InteractableTarget | null) => void; readonly handle: MapWorldHandle } | null>(null);
  // The tile the page has selected, for re-applying it to a new world.
  const tileRef = useRef<number | null>(null);
  const titleRef = useRef<HTMLHeadingElement | null>(null);
  const boxRef = useRef<HTMLDivElement | null>(null);
  const stripRef = useRef<HTMLElement | null>(null);
  const barRef = useRef<HTMLDivElement | null>(null);
  // The dev teams' orders for the selected tile, in the Orders panel, and the tile they were last brought into view for.
  const teamOrdersRef = useRef<HTMLUListElement | null>(null);
  const scrolledFor = useRef<number | null>(null);
  const [avoid] = useState<readonly RefObject<HTMLElement | null>[]>(() => [stripRef]);
  const [source] = useState(shownScene);
  // Sound: the Classic career's, for what happens on the map. It reads the store and never writes it.
  const [sound] = useState(() => createMapSound({ store }));
  useEffect(() => sound.watch(mapPan(() => viewRef.current.handle, () => boxRef.current?.clientWidth ?? 0)), [sound]);

  // The career asked for: started, or resumed. A resume with no save it can play closes the screen at once.
  const begun = useRef(false);
  useEffect(() => {
    if (begun.current) return;
    begun.current = true;
    const game = store.getState();
    if (intent.kind === "new") {
      game.start(intent.name, intent.seed);
      return;
    }
    void game.resume().then((resumed) => {
      if (!resumed) onClose(null);
    });
  }, [store, intent, onClose]);

  // A career's money reads in billions from $1B. The app sets it from the classic store, which holds no game while
  // this screen is up, so the screen sets it for itself and puts it back as it goes.
  useLayoutEffect(() => {
    moneyInBillions(true);
    return () => moneyInBillions(gameStore.getState().config.career !== undefined);
  }, []);

  useEffect(
    () => installMapProbe({ game: () => store.getState(), view: () => viewRef.current, scene: source.peek, rivals, config: CONFIG, card: () => cardRef.current, path: () => pathRef.current, drag: () => dragRef.current }),
    [store, rivals, source],
  );

  // ── The rivals' moves, one every BEAT_MS after End; the board shown is the one the last move shown left. ──
  const ready = beats.length;
  const yearDone = phase !== "rivals";
  const visible = play === null ? 0 : beatsVisible(play, ready);
  if (play !== null && endsAtOnce(play, yearDone)) setPlay(null);
  // A save resumed in the middle of the rivals' moves: the rest of them play as after End, the panels frozen.
  const resumedFrom = resumedPlayFrom(phase, play !== null, state);
  if (resumedFrom !== null && draft !== null) setPlay({ from: resumedFrom, draft, shown: 1, mode: prefersReducedMotion() ? "still" : "paced" });
  useEffect(() => {
    if (play === null || play.mode !== "paced") return;
    const timer = window.setTimeout(() => {
      const next = nextBeat(visible, ready, yearDone);
      setPlay(next === "over" ? null : { ...play, shown: Math.max(1, next) });
    }, BEAT_MS);
    return () => window.clearTimeout(timer);
  }, [play, visible, ready, yearDone]);
  const shown = play === null ? state : visible > 0 ? (beats[visible - 1]?.state ?? play.from) : play.from;
  // While the rivals' moves are on show, the panels keep the year as the player ended it.
  const panelState = play?.from ?? state;
  const panelDraft = play?.draft ?? draft;
  const busy = phase !== "planning" || play !== null;
  // An order's question, open only in the year and the career it was asked in: one left open never outlives its year.
  const question = openQuestion(asked, { turn: state?.turn ?? null, career, planning: !busy && !over });
  if (asked !== null && question === null) setAsked(null);

  // ── The map ──
  // The player is planning a year, and the rivals' moves are not on show. After End the store is planning again within
  // moments, while the strip still shows the year as it was ended: nothing is focused until the strip is gone.
  const planningNow = phase === "planning" && play === null;
  // The dev team in focus: the player's on the selected tile with moves left. The map draws its reach brighter.
  const focus = useMemo(() => teamFocus(planningNow ? state : null, tile, CONFIG), [planningNow, state, tile]);
  const scene = useMemo(
    () => (shown === null || seed === null ? null : mapSceneFor({ state: shown, seed, career, reach: focus.reach })),
    [shown, seed, career, focus.reach],
  );
  // How many of the rivals' moves were on show with the scene last handed to the map; null when it was no move's. A paced
  // move that comes right after it is handed over with what moved, so the map shows it moving.
  const lastBeat = useRef<number | null>(null);
  useLayoutEffect(() => {
    if (scene === null) return;
    const change = changeForBeat({ pace: play, visible, last: lastBeat.current, before: source.peek(), after: scene, beats });
    lastBeat.current = play === null ? null : visible;
    source.show(scene, change);
  }, [source, scene, play, visible, beats]);
  const onState = useCallback((next: MapViewState) => {
    const before = viewRef.current.handle;
    viewRef.current = next;
    setView(next);
    if (next.handle === before) return;
    // Another world (the first, or one after "Reload 3D view"): the old stage's select is dead, and the page's tile is
    // shown on the new one until the new stage hands over its own select.
    selectRef.current = null;
    const { handle } = next;
    if (handle === null) return;
    // A new world is told of before its first map is set, in the same call: the tile goes on once that call is done.
    queueMicrotask(() => {
      const picked = tileRef.current;
      if (viewRef.current.handle === handle && selectRef.current === null && picked !== null) handle.setSelected({ kind: "tile", tile: picked });
    });
  }, []);
  // The latest word the map gave, never one kept by target.
  const onHover = useCallback(
    (hit: InteractableHit | null) => hovers.set({ tile: hit !== null && hit.target.kind === "tile" ? hit.target.tile : null, label: hit?.label ?? null }),
    [hovers],
  );
  const onChip = useCallback((chip: ChipHover | null) => hovers.set({ chip }), [hovers]);
  const onCard = useCallback((card: HoverCard | null) => {
    cardRef.current = card;
  }, []);
  const onPath = useCallback((path: readonly number[] | null) => {
    pathRef.current = path;
  }, []);
  const onDrag = useCallback((unit: number | null) => {
    dragRef.current = unit;
  }, []);
  const onSelect = useCallback((target: InteractableTarget | null, select: (target: InteractableTarget | null) => void) => {
    const handle = viewRef.current.handle;
    // A view going away tells null with no world left: the page keeps its tile, for the next world.
    if (handle === null) return;
    selectRef.current = { select, handle };
    const tile = target !== null && target.kind === "tile" ? target.tile : null;
    tileRef.current = tile;
    setTile(tile);
  }, []);
  /** Select a tile from the page: through the map's own select once it has handed one over, else here and on the world. */
  const pickTile = useCallback((picked: number) => {
    const target: InteractableTarget = { kind: "tile", tile: picked };
    const held = selectRef.current;
    const handle = viewRef.current.handle;
    if (held !== null && held.handle === handle) {
      held.select(target);
      return;
    }
    // No select from this world yet: the tile is picked here, shown on the world now if there is one, else on the
    // next one as it comes (onState).
    handle?.setSelected(target);
    tileRef.current = picked;
    setTile(picked);
  }, []);
  /** "Show" on a team's row, and a click on a team's mark: its tile selected, and brought into view if it is not. */
  const showTeam = useCallback(
    (picked: number) => {
      pickTile(picked);
      viewRef.current.handle?.showTile(picked);
    },
    [pickTile],
  );

  // ── What the panels show ──
  const planningState = phase === "planning" || phase === "rivals" ? panelState : null;
  const company = useMemo(() => (planningState === null ? null : workingCompany(planningState, CONFIG)), [planningState]);
  const resource = useMemo(() => (planningState === null ? null : resourceView(planningState, CONFIG)), [planningState]);
  const planning = useMemo(() => (planningState === null || panelDraft === null ? null : mapPlanningView(planningState, panelDraft, CONFIG)), [planningState, panelDraft]);
  const hiring = useMemo(
    () => (planningState === null || panelDraft === null || planning === null ? null : careerHiringView(planningState, panelDraft, planning, CONFIG)),
    [planningState, panelDraft, planning],
  );
  const move = useMemo(() => (planning === null ? null : officeMoveView(planning.projection, CONFIG)), [planning]);
  const orders = useMemo(() => (planningState === null || panelDraft === null ? null : ordersView(planningState, panelDraft, tile, CONFIG)), [planningState, panelDraft, tile]);
  // A newly selected tile that offers a dev team an order to take (a hire or a walk that is not blocked): the group's
  // orders for it are brought into view in the column, once for that selection, and the keyboard's focus stays put.
  const teamOrderOffered = orders !== null && !busy && offersTeamOrder(orders.teams);
  useEffect(() => {
    if (scrolledFor.current === tile) return;
    scrolledFor.current = tile;
    if (tile !== null && teamOrderOffered) teamOrdersRef.current?.scrollIntoView({ block: "nearest" });
  }, [tile, teamOrderOffered]);
  const rivalRows = useMemo(() => (planningState === null ? [] : rivalsView(planningState, CONFIG)), [planningState]);
  const rivalCareers = useMemo(() => (planningState === null ? [] : rivalCareerRows(planningState, CONFIG)), [planningState]);
  const buyers = useMemo(() => buyersBySeat(milestones), [milestones]);
  const rivalOffices = useMemo(() => (shown === null || planningState === null ? [] : rivalOfficesView(shown)), [shown, planningState]);
  const city = useMemo(() => (shown === null || tile === null || planningState === null ? null : tileView(shown, tile, CONFIG)), [shown, tile, planningState]);
  const event = useMemo(() => (planningState === null ? null : eventView(planningState.event, planningState, CONFIG)), [planningState]);
  const timeline = useMemo(() => (planningState === null ? null : timelineView(planningState, milestones, CONFIG)), [planningState, milestones]);
  const status = useMemo(() => (planningState === null ? null : careerStatusView(planningState, CONFIG)), [planningState]);
  const home = useMemo(
    () => (phase !== "choosing" || state === null || choice === null ? null : homeChoiceView(state, choice, tile, CONFIG)),
    [phase, state, choice, tile],
  );
  const beatsShown = useMemo(() => beats.slice(0, visible).map(beatLines), [beats, visible]);

  // ── The year's report, once the rivals' moves are done ──
  const reading = play === null && reportOpen && lastLog !== null && state !== null;
  const report = useMemo(() => (reading && lastLog !== null && state !== null ? reportView(state, lastLog.career, CONFIG) : null), [reading, state, lastLog]);
  const careerReport = useMemo(
    () => (reading && lastLog !== null && state !== null ? careerReportView(state, lastLog.career, milestones, CONFIG) : null),
    [reading, state, lastLog, milestones],
  );
  const yearLines = useMemo(() => (reading && lastLog !== null && state !== null ? mapYearView(state, lastLog) : null), [reading, state, lastLog]);
  const datedNext = useMemo(() => (lastLog === null ? null : datedYear(lastLog.career.nextEvent, lastLog.career.turn + 1, CONFIG)), [lastLog]);
  const ended = over && !reportOpen && play === null && state !== null;
  // The rivals' moves sound as the strip shows them, and the year's cue as its report opens.
  const soundShown = useRef(0);
  useEffect(() => {
    sound.shown(beats, soundShown.current, visible);
    soundShown.current = visible;
  }, [sound, beats, visible]);
  useEffect(() => {
    if (reading) sound.reportOpened();
  }, [sound, reading]);

  // ── The start tour, as the career's: once, in the first year, before any report, in a browser that has not seen it ──
  const [seenBefore] = useState(() => readMapTourSeen(browserStorage()));
  const [tourEnd, setTourEnd] = useState<"done" | "skipped" | null>(null);
  const [tour, setTour] = useState<TourState | null>(null);
  const [tourStarted, setTourStarted] = useState(false);
  const [tabbedFor, setTabbedFor] = useState<number | null>(null);
  const steps = useMemo(() => mapTourSteps(CONFIG), []);
  const turnNow = planningNow && state !== null ? state.turn : null;
  const allocationNow = planningNow ? (draft?.allocation ?? null) : null;
  const marketingNow = draft?.marketing ?? null;
  const priceNow = draft?.price ?? null;
  const tourWatch = useMemo<TourWatch | null>(
    () =>
      turnNow === null || allocationNow === null || marketingNow === null || priceNow === null
        ? null
        : { turn: turnNow, allocation: allocationNow, marketing: marketingNow, price: priceNow },
    [turnNow, allocationNow, marketingNow, priceNow],
  );
  const endTour = useCallback((how: "done" | "skipped") => {
    setTourEnd(how);
    setTour(null);
  }, []);
  useEffect(() => {
    if (tourEnd !== null) writeMapTourSeen(browserStorage(), tourEnd);
  }, [tourEnd]);
  if (!tourStarted && tourWatch !== null && shouldStartTour({ career: true, turn: tourWatch.turn, hasReport: lastLog !== null, seen: seenBefore || tourEnd !== null })) {
    setTourStarted(true);
    setTour(startTour(tourWatch));
  }
  if (tour !== null && tourWatch !== null) {
    const next = observeTour(tour, tourWatch, steps);
    if (next === "finished") endTour("done");
    else if (next !== tour) setTour(next);
  }
  // A step on the orders, the plan or the cash shows the Plan tab, once as the step opens.
  const tourIndex = tour?.index ?? null;
  if (tourIndex !== tabbedFor) {
    setTabbedFor(tourIndex);
    if (tourIndex !== null && mapTabFor(steps[tourIndex]?.target ?? null) === "plan") setTab("plan");
  }
  const onTourNext = useCallback(() => {
    if (tour === null || tourWatch === null) return;
    const next = nextStep(tour, tourWatch, steps);
    if (next === "finished") endTour("done");
    else setTour(next);
  }, [tour, tourWatch, steps, endTour]);
  const onTourSkip = useCallback(() => endTour("skipped"), [endTour]);
  const replayTour = useCallback(() => {
    if (tourWatch !== null) setTour(startTour(tourWatch));
  }, [tourWatch]);

  // ── What the player does ──
  const onOrder = useCallback((action: MapAction) => setOrderNote(sound.answer(store.getState().act(action))), [store, sound]);
  /** The store's year and career now, and whether an order can be given: the screen is not showing the rivals' moves. */
  const momentNow = useCallback((): OrderMoment => {
    const game = store.getState();
    return { turn: game.state?.turn ?? null, career: game.career, planning: game.phase === "planning" && !game.over && play === null };
  }, [store, play]);
  /** A team dropped from its chip onto a tile it can reach: the Move button's own order, given only while the year is the player's to plan. */
  const onWalk = useCallback(
    (order: MoveOrder) => {
      if (momentNow().planning) onOrder(order);
    },
    [momentNow, onOrder],
  );
  const onAsk = useCallback((order: OrderOption) => setAsked(askOrder(order, momentNow())), [momentNow]);
  const cancelAsk = useCallback(() => setAsked(null), []);
  const confirmAsk = useCallback(() => {
    // Checked again against the store: an order is given only in the year it was asked in.
    const still = openQuestion(asked, momentNow());
    setAsked(null);
    if (still !== null) onOrder(still.order.action);
  }, [asked, momentNow, onOrder]);
  const onChange = useCallback((plan: Plan) => setDraft(plan), [setDraft]);
  const onEnd = useCallback(() => {
    const game = store.getState();
    if (play !== null || asked !== null || game.phase !== "planning" || game.reportOpen || game.over || game.state === null || game.draft === null) return;
    const { state: from, draft: ending } = game;
    // Focus leaves the button before the rivals' strip and the report open, so a key held down does not end a second year.
    titleRef.current?.focus({ preventScroll: true });
    setOrderNote(null);
    void game.playYear();
    // The player's End is taken at once (or failed, and the crash screen shows); the rivals then move in their own time.
    if (store.getState().phase !== "rivals") return;
    setPlay({ from, draft: ending, shown: 1, mode: prefersReducedMotion() ? "still" : "paced" });
  }, [store, play, asked]);
  const onSkip = useCallback(() => {
    // What is moving on the map ends where it was going.
    viewRef.current.handle?.snap?.();
    setPlay((now) => (now === null ? null : { ...now, mode: "skipped" }));
  }, []);
  // Reduced motion: every move was on show at once, and stays until the player has read them.
  const onContinue = useCallback(() => {
    if (store.getState().phase !== "rivals") setPlay(null);
  }, [store]);
  const onCloseReport = useCallback(() => {
    // The ending's sound belongs to the click that reveals it.
    sound.reportClosed();
    if (fullReport) titleRef.current?.focus({ preventScroll: true });
    setFullReport(false);
    closeReport();
  }, [closeReport, fullReport, sound]);
  const showFullReport = useCallback(() => setFullReport(true), []);
  const closeHelp = useCallback(() => setHelpOpen(false), []);
  const keepPlaying = useCallback(() => {
    if (!leaving) setQuitOpen(false);
  }, [leaving]);
  const saveAndLeave = useCallback(async () => {
    if (leaving) return;
    setLeaving(true);
    const game = store.getState();
    // Read before leaving, which clears the career. While choosing nothing is saved yet: there is no point to offer.
    const point = game.phase === "choosing" || game.state === null ? null : mapPointOf(game.state);
    await game.leave();
    onClose(point);
  }, [store, leaving, onClose]);
  const abandonGame = useCallback(async () => {
    if (leaving) return;
    setLeaving(true);
    await store.getState().abandon();
    onClose(null);
  }, [store, leaving, onClose]);

  // A rule that failed goes to the app's crash screen.
  if (failure !== null) throw failure;

  if (ended && state !== null) {
    return (
      <EndView
        game={state}
        seed={seed}
        record={milestones}
        config={CONFIG}
        hasReport={lastLog !== null}
        onReport={openReport}
        onNewGame={() => void abandonGame()}
      />
    );
  }

  const choosing = phase === "choosing";
  const reportShown = report !== null;
  const tourStep = tour === null ? undefined : steps[tour.index];
  const asking = question !== null;
  const tourHeld = reportShown || helpOpen || quitOpen || asking || busy || over;
  const tourShown = tour !== null && !tourHeld && tourStep !== undefined && (mapTabFor(tourStep.target) !== "plan" || tab === "plan");
  // Cards on the map: with a fine pointer, while the player plans a year or chooses a home, and under no strip, dialog, report or tour.
  const cardsOn = cardsAllowed({ finePointer: fine, phase, strip: play !== null, dialog: reportShown || helpOpen || quitOpen || asking, tour: tourShown, over });
  const companyName = setup?.seats[0]?.name ?? "";
  const yearWords = panelState === null ? "" : words.when(panelState.turn);

  return (
    <>
      <div inert={reportShown || helpOpen || quitOpen || asking} className="flex h-[100dvh] w-full gap-3 overflow-hidden p-3">
        <div ref={boxRef} data-tutorial="map" className="relative min-w-0 flex-1">
          {scene !== null && (
            <WorldBoundary
              fallback={
                <div className="world-viewport world-placeholder">
                  <div role="status" className="world-note">
                    {MAP_WORDS.unavailable}
                  </div>
                </div>
              }
            >
              <Suspense
                fallback={
                  <div aria-hidden className="world-viewport world-placeholder">
                    {MAP_WORDS.opening}
                  </div>
                }
              >
                <MapWorldView source={source} onState={onState} onHover={onHover} onSelect={onSelect} />
              </Suspense>
            </WorldBoundary>
          )}
          <MapCityLabels handle={view.status === "running" ? view.handle : null} cities={scene?.cities ?? NO_CITIES} boxRef={boxRef} avoid={avoid} />
          <MapTeamMarks
            handle={view.status === "running" ? view.handle : null}
            scene={scene}
            own={orders?.teams.rows ?? NO_TEAMS}
            boxRef={boxRef}
            onPick={showTeam}
            onChip={onChip}
            grab={cardsOn ? (focus.unit?.number ?? null) : null}
          />
          <MapHoverCard store={hovers} state={shown} rows={orders?.teams.rows ?? NO_ROWS} focus={focus} enabled={cardsOn} boxRef={boxRef} config={CONFIG} onCard={onCard} />
          <MapWalkPath store={hovers} focus={focus} handle={view.status === "running" ? view.handle : null} enabled={cardsOn} onPath={onPath} />
          <MapWalkDrag store={hovers} focus={focus} handle={view.status === "running" ? view.handle : null} enabled={cardsOn} boxRef={boxRef} onWalk={onWalk} onDrag={onDrag} />
          {play !== null &&
            (play.mode === "still" ? (
              <RivalMoves beats={beatsShown} year={words.when(play.from.turn)} action="Continue" ready={yearDone} onAction={onContinue} stripRef={stripRef} />
            ) : (
              <RivalMoves beats={beatsShown} year={words.when(play.from.turn)} action="Skip" ready onAction={onSkip} stripRef={stripRef} />
            ))}
        </div>

        <aside aria-label="Your company" className="flex w-[380px] shrink-0 flex-col gap-2 xl:w-[420px]">
          <header className="flex items-center gap-2">
            <h1 ref={titleRef} tabIndex={-1} className="min-w-0 flex-1 truncate text-sm font-semibold text-gray-100 outline-none">
              {companyName}{" "}
              <span className="font-normal text-mist/70">· {choosing ? "Choose your home" : (status?.heading ?? yearWords)}</span>
            </h1>
            <SoundMenu className="shrink-0" />
            <button type="button" onClick={() => setHelpOpen(true)} className={`${BUTTON} shrink-0 px-2 py-1 text-[0.65rem]`}>
              How to play
            </button>
            <button type="button" onClick={() => setQuitOpen(true)} className={`${BUTTON} shrink-0 px-2 py-1 text-[0.65rem]`}>
              New game
            </button>
          </header>
          {unsaved && <p className={`${HINT} ${TONE.caution}`}>This game is not being saved: the browser refused.</p>}

          <div className="min-h-0 flex-1 space-y-3 overflow-y-auto pr-1">
            {choosing && home !== null && <HomeChoicePanel view={home} onPick={pickTile} onChoose={chooseHome} />}
            {!choosing && planningState !== null && panelDraft !== null && company !== null && resource !== null && planning !== null && orders !== null && (
              <>
                {timeline !== null && <Timeline view={timeline} />}
                {status !== null && <CareerStatus view={status} />}
                <ResourceBar view={resource} boardRunwayTurns={rulesForTurn(CONFIG, planningState.turn).board.runwayTurns} words={words} rescueUsed={status !== null && status.rescueYear !== null} compact />
                {event !== null && <EventBanner event={event} words={words} datedYear={datedYear(planningState.event, planningState.turn, CONFIG)} historyEnds={timeline?.historyEnds ?? null} />}

                <div className="flex gap-1.5" role="group" aria-label="Show">
                  {(
                    [
                      ["plan", "Plan"],
                      ["city", "City"],
                      ["rivals", "Rivals"],
                    ] as const
                  ).map(([key, label]) => (
                    <button key={key} type="button" aria-pressed={tab === key} onClick={() => setTab(key)} className={`${tab === key ? BUTTON_ON : BUTTON} flex-1 py-2 text-xs`}>
                      {label}
                    </button>
                  ))}
                </div>

                {tab === "plan" && (
                  <>
                    <div inert={busy} className="space-y-3">
                      {/* One below-$0 warning on this tab: the projection card's, below. */}
                      <OrdersPanel
                        view={{ ...orders, cash: { ...orders.cash, warning: null } }}
                        onOrder={onOrder}
                        onAsk={onAsk}
                        onShow={showTeam}
                        teamOrdersRef={teamOrdersRef}
                        finePointer={fine}
                      />
                      {orderNote !== null && <p className={`${HINT} ${TONE.caution}`}>{orderNote}</p>}
                      <PlanningPanel
                        company={company}
                        turn={planningState.turn}
                        draft={panelDraft}
                        view={planning}
                        config={rulesForTurn(CONFIG, planningState.turn)}
                        words={words}
                        listing={null}
                        career
                        hiring={hiring}
                        mapOrders
                        onChange={onChange}
                      />
                    </div>
                    <div data-tutorial="cash">
                      <ProjectionCard company={company} view={planning} words={words} move={move} />
                    </div>
                  </>
                )}
                {tab === "city" && <CityPanel view={city} />}
                {tab === "rivals" && (
                  <>
                    <RivalsPanel you={resource} rivals={rivalRows} words={words} careers={rivalCareers} buyers={buyers} />
                    <RivalOffices rows={rivalOffices} />
                  </>
                )}
              </>
            )}
            {phase === "off" && <p className={HINT}>{MAP_WORDS.opening}</p>}
          </div>

          {!choosing && planningState !== null && (
            <div ref={barRef} className="panel-surface flex items-center gap-2 rounded-xl px-3 py-2.5">
              <div className="flex-1" />
              <button type="button" data-tutorial="report" disabled={lastLog === null || busy} onClick={openReport} className={`${BUTTON} shrink-0 px-3 py-2 text-xs`}>
                Last report
              </button>
              <button type="button" data-tutorial="end" disabled={busy || over || reportOpen || asking} onClick={onEnd} className={`${PRIMARY} shrink-0`}>
                End {yearWords}
              </button>
            </div>
          )}
        </aside>
      </div>

      {tourShown && tour !== null && tourStep !== undefined && <CareerTour step={tourStep} index={tour.index} count={steps.length} barRef={barRef} onNext={onTourNext} onSkip={onTourSkip} />}
      {report !== null &&
        resource !== null &&
        (careerReport !== null && !fullReport ? (
          <YearSummary career={careerReport} view={report} over={over} words={words} extra={yearLines === null ? undefined : <MapYearLines view={yearLines} />} onFull={showFullReport} onClose={onCloseReport} />
        ) : (
          <QuarterReport
            companyName={resource.companyName}
            view={report}
            over={over}
            words={words}
            career={careerReport}
            datedNext={datedNext}
            historyEnds={timeline?.historyEnds ?? null}
            extra={yearLines === null ? undefined : <MapYearLines view={yearLines} />}
            onClose={onCloseReport}
          />
        ))}
      {helpOpen && <HowToPlayDialog config={CONFIG} sections={help} onClose={closeHelp} onTour={tourWatch === null ? undefined : replayTour} />}
      {question?.order.confirm != null && <Ask question={question.order.confirm} onNo={cancelAsk} onYes={confirmAsk} />}
      {quitOpen && <QuitDialog choosing={choosing} busy={leaving} onSave={() => void saveAndLeave()} onAbandon={() => void abandonGame()} onKeep={keepPlaying} />}
    </>
  );
};

export default MapCareerScreen;
