import { useLayoutEffect, useState, type RefObject } from "react";
import { createLabelFollower } from "../labelFollow";
import type { LabelRect } from "../marketLabels";
import type { MapCity, MapWorldHandle } from "../../world/types/map";
import { placeCityLabels, type PlacedCityLabel } from "./cityLabels";

interface MapCityLabelsProps {
  /** The live map world; null while there is none, and then no label shows. */
  handle: MapWorldHandle | null;
  /** The cities of the map shown. */
  cities: readonly MapCity[];
  /** The box that holds the map's canvas: the labels' layer covers exactly the canvas within it. */
  boxRef: RefObject<HTMLDivElement | null>;
  /** What covers the canvas: no label touches any of these. */
  avoid: readonly RefObject<HTMLElement | null>[];
}

interface Placed {
  readonly frame: { readonly left: number; readonly top: number; readonly width: number; readonly height: number };
  readonly labels: readonly PlacedCityLabel[];
}

const NOTHING: Placed = { frame: { left: 0, top: 0, width: 0, height: 0 }, labels: [] };

/**
 * The cities' names over the map. They follow where the world draws the map: placed again right after each frame it
 * draws, and on the next animation frame after a resize, as the map lab's labels are. Never a target, never focused;
 * hidden from screen readers, since the panels name the same cities.
 */
export const MapCityLabels = ({ handle, cities, boxRef, avoid }: MapCityLabelsProps) => {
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
      const rects = avoid.flatMap((ref): LabelRect[] => {
        const element = ref.current;
        if (element === null) return [];
        const rect = element.getBoundingClientRect();
        return [{ left: rect.left - at.left, top: rect.top - at.top, right: rect.right - at.left, bottom: rect.bottom - at.top }];
      });
      const next: Placed = {
        frame: { left: at.left - boxAt.left, top: at.top - boxAt.top, width: at.width, height: at.height },
        labels: placeCityLabels({ cities, marks: handle.mapMarks(), cell: { width: at.width, height: at.height }, avoid: rects }),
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
    for (const element of [boxRef.current, ...avoid.map((ref) => ref.current)]) if (element !== null) resized?.observe(element);
    window.addEventListener("resize", follower.wake);
    follower.wake();
    return () => {
      follower.stop();
      stopFrames();
      resized?.disconnect();
      window.removeEventListener("resize", follower.wake);
    };
  }, [handle, cities, boxRef, avoid]);

  if (handle === null || placed.labels.length === 0) return null;
  return (
    <div aria-hidden="true" data-map-labels className="pointer-events-none absolute z-[5] select-none overflow-hidden" style={placed.frame}>
      {placed.labels.map((label) => (
        <div
          key={label.key}
          data-map-label={label.key}
          className="absolute box-border overflow-hidden whitespace-nowrap rounded-[3px] bg-ink/80 px-[6px] py-[3px] font-mono text-[11px] leading-[14px] text-gray-100"
          style={{ left: label.left, top: label.top, width: label.width, height: label.height }}
        >
          {label.text}
        </div>
      ))}
    </div>
  );
};
