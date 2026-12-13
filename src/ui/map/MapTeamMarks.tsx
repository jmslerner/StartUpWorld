import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type RefObject } from "react";
import { createLabelFollower } from "../labelFollow";
import type { Vec3Like } from "../../world/types/geometry";
import type { MapScene, MapWorldHandle } from "../../world/types/map";
import { chipOf, type ChipHover } from "./hoverStore";
import { MARK_FONT_PX, placeTeamMarks, teamAnchors, teamMarks, type PlacedTeamMark, type TeamMark, type TeamName } from "./teamMarks";
import { shiftAnchors } from "./teamShift";

interface MapTeamMarksProps {
  /** The live map world; null while there is none, and then no mark shows. */
  handle: MapWorldHandle | null;
  /** The scene the map shows: a mark for each of its vans. */
  scene: MapScene | null;
  /** The player's teams as the panels name them, for their marks' numbers. */
  own: readonly TeamName[];
  /** The box that holds the map's canvas: the marks' layer covers exactly the canvas within it. */
  boxRef: RefObject<HTMLDivElement | null>;
  /** A click on a mark: its team's tile is the one to show. */
  onPick: (tile: number) => void;
  /** The pointer came onto a mark (its chip), or left it, or the mark it was on is gone (null): for the hover card. */
  onChip?: (chip: ChipHover | null) => void;
  /** The number of the player's team whose chip may be dragged onto a tile now (MapWalkDrag.tsx), or null: its chip shows a hand. */
  grab?: number | null;
}

interface Placed {
  readonly frame: { readonly left: number; readonly top: number; readonly width: number; readonly height: number };
  readonly marks: readonly PlacedTeamMark[];
}

const NOTHING: Placed = { frame: { left: 0, top: 0, width: 0, height: 0 }, marks: [] };

/** The rivals' marks under the cities' names, the player's own over them: both under the hover card (z 8) and the rivals' strip (z 10). */
const LAYERS = [
  { own: false, order: "z-[4]" },
  { own: true, order: "z-[6]" },
] as const;

/**
 * A dark line round every mark and a soft shadow under it: it reads on pale land, on the brightened reach and on a
 * tile tinted in its own company's colour.
 */
const OUTLINE = "0 0 0 1.5px rgba(13, 15, 18, 0.92), 0 1px 3px rgba(0, 0, 0, 0.55)";

/**
 * A small chip under every dev team's van the map draws, so a team is found at any zoom: the player's with its number
 * in the company's colour, a rival's smaller, in its own colour. They follow where the world draws the map, as the
 * cities' labels do: placed again right after each frame it draws, and on the next animation frame after a resize. A
 * click on one shows its tile; the wheel over one zooms the map, as beside it; the pointer on one is told to the hover
 * card, which names the team (a chip has no title of its own, so two tips never stack). The player's chip names its team
 * and tile in `data-team-unit` and `data-team-tile`, for the drag that walks the team (MapWalkDrag.tsx reads them on the
 * press). Never focused, and hidden from screen readers: the Orders panel's rows and "Show" name the same teams.
 */
export const MapTeamMarks = ({ handle, scene, own, boxRef, onPick, onChip, grab = null }: MapTeamMarksProps) => {
  const [placed, setPlaced] = useState<Placed>(NOTHING);
  // The marks as one string, and read back from it: the same list while nothing of them changes, though the scene and
  // the rows are made anew with every tile selected. So the layer is placed again only when a mark changes.
  const marksKey = useMemo(() => JSON.stringify(teamMarks(scene, own)), [scene, own]);
  const marks = useMemo(() => JSON.parse(marksKey) as TeamMark[], [marksKey]);
  const anchorsKey = useMemo(() => JSON.stringify(teamAnchors(scene)), [scene]);
  const anchors = useMemo(() => JSON.parse(anchorsKey) as Vec3Like[], [anchorsKey]);

  useLayoutEffect(() => {
    if (handle === null || marks.length === 0) return;
    let last = "";
    const place = (): void => {
      const box = boxRef.current;
      const canvas = box?.querySelector("canvas");
      if (!box || !canvas) return;
      const at = canvas.getBoundingClientRect();
      const boxAt = box.getBoundingClientRect();
      const next: Placed = {
        frame: { left: at.left - boxAt.left, top: at.top - boxAt.top, width: at.width, height: at.height },
        // A van on its way is where it is drawn, not at the end of its walk: its chip goes with it.
        marks: placeTeamMarks({
          marks,
          points: shiftAnchors(anchors, handle.motion?.().shifts ?? null).map((anchor) => handle.projectPoint(anchor)),
          cell: { width: at.width, height: at.height },
        }),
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
    if (boxRef.current !== null) resized?.observe(boxRef.current);
    window.addEventListener("resize", follower.wake);
    follower.wake();
    return () => {
      follower.stop();
      stopFrames();
      resized?.disconnect();
      window.removeEventListener("resize", follower.wake);
    };
  }, [handle, marks, anchors, boxRef]);

  // The wheel over a mark is the map's: handed on to the canvas under it, so a player zooms in on a team by pointing at
  // it. Listened for on the layer itself, not through React, since the page must not scroll or zoom under it either.
  const layerRef = useCallback(
    (layer: HTMLDivElement | null) => {
      if (layer === null) return;
      const onWheel = (event: WheelEvent): void => {
        const canvas = boxRef.current?.querySelector("canvas");
        if (!canvas) return;
        event.preventDefault();
        const { deltaX, deltaY, deltaMode, ctrlKey, clientX, clientY } = event;
        canvas.dispatchEvent(new WheelEvent("wheel", { deltaX, deltaY, deltaMode, ctrlKey, clientX, clientY, bubbles: true, cancelable: true }));
      };
      layer.addEventListener("wheel", onWheel, { passive: false });
      return () => layer.removeEventListener("wheel", onWheel);
    },
    [boxRef],
  );

  // Only the marks of the scene shown now: one placed for a van that is gone is not drawn while the next placing is awaited.
  const shown = useMemo(() => placed.marks.filter((mark) => marks.some((each) => each.key === mark.key)), [placed, marks]);

  // The mark the pointer is on, for the hover card. A mark that goes while it is under the pointer sends no leave of its
  // own, so the card is told here, as it goes.
  const hovered = useRef<string | null>(null);
  useEffect(() => {
    if (hovered.current === null || shown.some((mark) => mark.key === hovered.current)) return;
    hovered.current = null;
    onChip?.(null);
  }, [shown, onChip]);
  useEffect(() => () => onChip?.(null), [onChip]);

  if (handle === null || shown.length === 0) return null;
  // Two layers, the cities' names between them (MapCityLabels, z 5): a rival's mark never covers a city's name, and no
  // name covers one of the player's own.
  return (
    <>
      {LAYERS.filter(({ own }) => shown.some((mark) => mark.own === own)).map(({ own, order }) => (
        <div
          key={order}
          ref={layerRef}
          aria-hidden="true"
          data-team-marks={own ? "own" : "rivals"}
          className={`pointer-events-none absolute select-none overflow-hidden ${order}`}
          style={placed.frame}
        >
          {shown
            .filter((mark) => mark.own === own)
            .map((mark) => (
              <div
                key={mark.key}
                data-team-mark={mark.key}
                data-team-seat={mark.seat}
                data-team-title={mark.title}
                data-team-unit={mark.own && mark.text !== "" ? mark.text : undefined}
                data-team-tile={mark.tile}
                onPointerEnter={(event) => {
                  // A finger has no hover: only a mouse or a pen is over a mark.
                  if (event.pointerType === "touch") return;
                  hovered.current = mark.key;
                  onChip?.(chipOf(mark));
                }}
                onPointerLeave={() => {
                  if (hovered.current !== mark.key) return;
                  hovered.current = null;
                  onChip?.(null);
                }}
                onClick={() => onPick(mark.tile)}
                className={`pointer-events-auto absolute box-border flex ${own && grab !== null && mark.text === String(grab) ? "cursor-grab" : "cursor-pointer"} items-center justify-center font-mono font-bold leading-none ${own ? "rounded-[4px]" : "rounded-[3px]"}`}
                style={{
                  left: mark.left,
                  top: mark.top,
                  width: mark.width,
                  height: mark.height,
                  fontSize: MARK_FONT_PX,
                  background: mark.fill,
                  color: mark.ink,
                  boxShadow: OUTLINE,
                }}
              >
                {mark.text}
              </div>
            ))}
        </div>
      ))}
    </>
  );
};
