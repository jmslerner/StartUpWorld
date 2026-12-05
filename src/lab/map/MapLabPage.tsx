import { lazy, Suspense, useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore, type RefObject } from "react";
import { placeCityLabels, type PlacedCityLabel } from "../../ui/map/cityLabels";
import { createLabelFollower } from "../../ui/labelFollow";
import type { LabelRect } from "../../ui/marketLabels";
import { MAP_WORDS } from "../../world/map/mapWords";
import { WorldBoundary } from "../../world/ui/WorldShell";
import { MAP_LAB_LIMITS, type MapLabSize } from "./labMaps";
import type { MapLab } from "./mapLab";
import { MAP_LAB_WORDS, MAP_SIZE_NAMES, mapFigureLines, pointerLine } from "./mapLabWords";

/**
 * The map lab page: one map career's map, made from a seed, and the controls that choose it. Everything that decides
 * anything is in ./mapLab.ts and ./labMaps.ts, the labels' places in src/ui/map/cityLabels.ts, and every word in
 * ./mapLabWords.ts; this file only lays them out, as ../OfficeLab.tsx does the office lab's.
 *
 * The 3D map, and three.js with it, loads lazily: the page and its controls are there first, and stay when the view
 * cannot be shown.
 */
const MapWorldView = lazy(() => import("../../world/map/MapWorldView"));

/** How often the figures are read from the renderer. Reading them draws nothing. */
const FIGURES_EVERY_MS = 250;

const SIZES: readonly MapLabSize[] = ["36x25", "128x80"];

interface LabProps {
  lab: MapLab;
}

/** A whole number typed into a field, kept from 0 to `max`; anything that is no number is no change. */
const whole = (value: number, max: number): number | null => (Number.isFinite(value) ? Math.min(max, Math.max(0, Math.floor(value))) : null);

const NumberField = ({ id, label, value, max, onChange }: { id: string; label: string; value: number; max: number; onChange: (value: number) => void }) => (
  <div className="lab-row">
    <label htmlFor={id}>{label}</label>
    <input
      id={id}
      className="lab-input"
      type="number"
      inputMode="numeric"
      min={0}
      max={max}
      value={value}
      onChange={(event) => {
        const next = whole(event.target.valueAsNumber, max);
        if (next !== null) onChange(next);
      }}
    />
  </div>
);

const Figures = ({ lab }: LabProps) => {
  const [lines, setLines] = useState(() => mapFigureLines(lab.stats()).join("\n"));
  useEffect(() => {
    const read = (): void => {
      lab.sample();
      // The same text again is no change, so a view at rest re-renders nothing.
      setLines(mapFigureLines(lab.stats()).join("\n"));
    };
    const timer = window.setInterval(read, FIGURES_EVERY_MS);
    return () => window.clearInterval(timer);
  }, [lab]);
  return (
    <pre className="lab-figures" data-lab-figures>
      {lines}
    </pre>
  );
};

const Controls = ({ lab }: LabProps) => {
  const { options, error, shown, hovered } = useSyncExternalStore(lab.subscribe, lab.getState);

  return (
    <aside className="lab-panel" aria-label={MAP_LAB_WORDS.showControls}>
      <h1>{MAP_LAB_WORDS.title}</h1>
      <p className="lab-quiet">{MAP_LAB_WORDS.intro}</p>

      <section>
        <NumberField id="map-lab-seed" label={MAP_LAB_WORDS.seed} value={options.seed} max={MAP_LAB_LIMITS.seed} onChange={(seed) => lab.load({ seed })} />
        <div className="lab-row">
          <label htmlFor="map-lab-size">{MAP_LAB_WORDS.size}</label>
          <select id="map-lab-size" className="lab-input" value={options.size} onChange={(event) => lab.load({ size: event.target.value as MapLabSize })}>
            {SIZES.map((size) => (
              <option key={size} value={size}>
                {MAP_SIZE_NAMES[size]}
              </option>
            ))}
          </select>
        </div>
        <NumberField id="map-lab-years" label={MAP_LAB_WORDS.years} value={options.years} max={MAP_LAB_LIMITS.years} onChange={(years) => lab.load({ years })} />
        <label className="lab-check">
          <input type="checkbox" checked={options.reveal} onChange={(event) => lab.load({ reveal: event.target.checked })} />
          {MAP_LAB_WORDS.reveal}
        </label>
        {error === null ? null : (
          <p role="alert" className="lab-quiet map-lab-error" data-map-lab-error>
            {error}
          </p>
        )}
      </section>

      <section className="lab-buttons">
        <button type="button" className="lab-button lab-main" onClick={lab.api.resetCamera}>
          {MAP_LAB_WORDS.wholeMap}
        </button>
      </section>

      <section>
        <label className="lab-check">
          <input type="checkbox" checked={shown} onChange={(event) => lab.setShown(event.target.checked)} />
          {MAP_LAB_WORDS.shown}
        </label>
      </section>

      <section>
        <h2>{MAP_LAB_WORDS.figures}</h2>
        <Figures lab={lab} />
        <p className="lab-quiet" data-map-lab-pointer>
          {pointerLine(hovered)}
        </p>
      </section>
    </aside>
  );
};

interface Placed {
  /** The canvas's box within the view's box: the labels' layer covers exactly the canvas. */
  readonly frame: { readonly left: number; readonly top: number; readonly width: number; readonly height: number };
  readonly labels: readonly PlacedCityLabel[];
}

const NOTHING: Placed = { frame: { left: 0, top: 0, width: 0, height: 0 }, labels: [] };

/**
 * The cities' names over the map, while the view runs. They follow where the world draws the map, as the market's
 * labels do in the career's office (CareerOffice.tsx): placed again right after each frame the world draws, and on the
 * next animation frame after a resize. Clear of the button that opens the controls; never a target, never focused.
 */
const CityLabels = ({ lab, boxRef, toggleRef }: LabProps & { boxRef: RefObject<HTMLDivElement | null>; toggleRef: RefObject<HTMLButtonElement | null> }) => {
  const status = useSyncExternalStore(lab.subscribe, () => lab.getState().status);
  const scene = useSyncExternalStore(lab.subscribe, () => lab.getState().scene);
  const handle = status === "running" ? lab.handle() : null;
  const [placed, setPlaced] = useState<Placed>(NOTHING);

  useLayoutEffect(() => {
    if (handle === null) return;
    let last = "";
    const place = (): void => {
      const box = boxRef.current;
      const canvas = box?.querySelector("canvas");
      if (!box || !canvas) return;
      const at = canvas.getBoundingClientRect();
      const boxAt = box.getBoundingClientRect();
      const relative = (element: Element | null): LabelRect[] => {
        if (element === null) return [];
        const rect = element.getBoundingClientRect();
        return [{ left: rect.left - at.left, top: rect.top - at.top, right: rect.right - at.left, bottom: rect.bottom - at.top }];
      };
      const next: Placed = {
        frame: { left: at.left - boxAt.left, top: at.top - boxAt.top, width: at.width, height: at.height },
        labels: placeCityLabels({ cities: scene.cities, marks: handle.mapMarks(), cell: { width: at.width, height: at.height }, avoid: relative(toggleRef.current) }),
      };
      const key = JSON.stringify(next);
      if (key === last) return;
      last = key;
      setPlaced(next);
    };
    const follower = createLabelFollower(place, {
      request: (callback) => window.requestAnimationFrame(callback),
      cancel: (id) => window.cancelAnimationFrame(id),
    });
    const stopFrames = handle.onFrame(follower.frameDrawn);
    const resized = typeof ResizeObserver === "function" ? new ResizeObserver(() => follower.wake()) : null;
    for (const element of [boxRef.current, toggleRef.current]) if (element !== null) resized?.observe(element);
    window.addEventListener("resize", follower.wake);
    follower.wake();
    return () => {
      follower.stop();
      stopFrames();
      resized?.disconnect();
      window.removeEventListener("resize", follower.wake);
    };
  }, [handle, scene, boxRef, toggleRef]);

  if (handle === null || placed.labels.length === 0) return null;
  return (
    <div className="map-lab-labels" aria-hidden="true" data-map-labels style={placed.frame}>
      {placed.labels.map((label) => (
        <div key={label.key} className="map-lab-label" data-map-label={label.key} style={{ left: label.left, top: label.top, width: label.width, height: label.height }}>
          {label.text}
        </div>
      ))}
    </div>
  );
};

const Note = ({ children }: { children: string }) => (
  <div className="lab-note">
    <div role="status" className="world-note">
      {children}
    </div>
  </div>
);

export const MapLabPage = ({ lab }: LabProps) => {
  const shown = useSyncExternalStore(lab.subscribe, () => lab.getState().shown);
  const panelOpen = useSyncExternalStore(lab.subscribe, () => lab.getState().panelOpen);
  const boxRef = useRef<HTMLDivElement>(null);
  const toggleRef = useRef<HTMLButtonElement>(null);

  return (
    <div className="lab-page">
      <main className="lab-view">
        <div ref={boxRef} className="lab-view-box">
          {shown ? (
            <>
              <WorldBoundary fallback={<Note>{MAP_WORDS.unavailable}</Note>} onError={lab.viewFailed}>
                <Suspense
                  fallback={
                    <div aria-hidden className="world-viewport world-placeholder">
                      {MAP_WORDS.opening}
                    </div>
                  }
                >
                  <MapWorldView source={lab.source} onState={lab.viewState} onHover={lab.hover} />
                </Suspense>
              </WorldBoundary>
              <CityLabels lab={lab} boxRef={boxRef} toggleRef={toggleRef} />
            </>
          ) : (
            <div className="lab-note lab-quiet">{MAP_LAB_WORDS.off}</div>
          )}
        </div>
        <button ref={toggleRef} type="button" className="lab-button lab-toggle" aria-expanded={panelOpen} onClick={() => lab.setPanelOpen(!panelOpen)}>
          {panelOpen ? MAP_LAB_WORDS.hideControls : MAP_LAB_WORDS.showControls}
        </button>
      </main>
      {panelOpen ? <Controls lab={lab} /> : null}
    </div>
  );
};
