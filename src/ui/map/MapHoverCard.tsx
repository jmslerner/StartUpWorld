import { useEffect, useLayoutEffect, useMemo, useRef, useSyncExternalStore, type RefObject } from "react";
import type { MapCareerConfig } from "../../config";
import { mapViewFor } from "../../map";
import type { MapCareerState } from "../../map";
import { PLAYER_ID } from "../../state/player";
import { createLabelFollower } from "../labelFollow";
import { placeCard } from "./cardPlace";
import { cardOrNone, type HoverCard } from "./hoverCard";
import type { HoverStore } from "./hoverStore";
import type { TeamRow } from "./mapOrders";
import type { TeamFocus } from "./teamFocus";
import { walkPreview } from "./walkPath";

interface MapHoverCardProps {
  /** What the pointer is over: written by the screen as the map and the team chips tell it. */
  store: HoverStore;
  /** The year's state the map shows; the card says what that state lets the player know. */
  state: MapCareerState | null;
  /** The player's teams as the panels list them, for a chip's card. */
  rows: readonly TeamRow[];
  /** The team in focus: a tile's card opens with what its walk there costs. */
  focus: TeamFocus;
  /** Whether cards may show now: a fine pointer, the player planning, and no strip, dialog, report or tour over the map. */
  enabled: boolean;
  /** The box that holds the map: the card stays inside it and follows the pointer over it. */
  boxRef: RefObject<HTMLDivElement | null>;
  config: MapCareerConfig;
  /** Told the card shown whenever that changes, and null when there is none: for the browser checks' probe. */
  onCard?: (card: HoverCard | null) => void;
}

/** Where the card waits while the pointer's place is not known: out of the box, where nobody sees it. */
const OFFSCREEN = "translate3d(-9999px, -9999px, 0)";
const noop = (): void => undefined;

/**
 * The card beside the pointer over the map: the tile's, or a dev team chip's (hoverCard.ts). Its words are made when
 * the store changes, which is once for each tile the pointer crosses, so the screen is not drawn again for a pointer
 * move. It follows the pointer without React: one passive `pointermove` listener on the map's box, coalesced into one
 * animation frame, writes the card's transform and nothing else; the box's rect and the card's size are kept, and read
 * again only when either is resized or the words change. Not a target (`pointer-events-none`) and hidden from screen
 * readers: the City tab and the Orders panel say the same. Under the rivals' strip, an order's question and every dialog.
 */
export const MapHoverCard = ({ store, state, rows, focus, enabled, boxRef, config, onCard }: MapHoverCardProps) => {
  const hover = useSyncExternalStore(store.subscribe, store.get);
  // The player's view of the state, made once for each state shown: a hover then costs one tile's reading.
  const view = useMemo(() => (enabled && state !== null ? mapViewFor(state, PLAYER_ID) : null), [enabled, state]);
  // The words of the focused team's walk to the tile under the pointer, if it has one.
  const walk = useMemo(() => walkPreview(focus, hover.tile)?.text ?? null, [focus, hover.tile]);
  const card = useMemo(
    () => (state === null || view === null ? null : cardOrNone(state, view, hover, rows, config, walk)),
    [state, view, hover, rows, config, walk],
  );

  const cardEl = useRef<HTMLDivElement | null>(null);
  const placeNow = useRef<() => void>(noop);

  // The probe is told what the card shows.
  useEffect(() => {
    onCard?.(card);
    return () => onCard?.(null);
  }, [card, onCard]);

  // A chip is left, as far as the page can tell, whenever cards go off: no event of its own comes for a chip that was
  // under the pointer as a dialog opened.
  useEffect(() => {
    if (!enabled) store.set({ chip: null });
  }, [enabled, store]);

  // New words are another size: placed again before they are painted.
  useLayoutEffect(() => {
    placeNow.current();
  }, [card]);

  useEffect(() => {
    const box = boxRef.current;
    const el = cardEl.current;
    if (!enabled || box === null || el === null) return;
    // The pointer from the box's top left corner, null until it moves over the box after the cards came on, and
    // again once it leaves: a pointer left where it was before a dialog is no place for a card.
    let pointer: { readonly x: number; readonly y: number } | null = null;
    let rect = box.getBoundingClientRect();
    let size = { width: el.offsetWidth, height: el.offsetHeight };
    const write = (): void => {
      if (pointer === null) {
        el.style.transform = OFFSCREEN;
        return;
      }
      const at = placeCard({ pointer, card: size, box: rect });
      el.style.transform = `translate3d(${at.x}px, ${at.y}px, 0)`;
    };
    const follower = createLabelFollower(write, {
      request: (callback) => window.requestAnimationFrame(callback),
      cancel: (id) => window.cancelAnimationFrame(id),
    });
    const onMove = (event: PointerEvent): void => {
      pointer = { x: event.clientX - rect.left, y: event.clientY - rect.top };
      follower.wake();
    };
    const onEnter = (): void => {
      rect = box.getBoundingClientRect();
    };
    const onLeave = (): void => {
      pointer = null;
      follower.wake();
    };
    const measure = (): void => {
      rect = box.getBoundingClientRect();
      size = { width: el.offsetWidth, height: el.offsetHeight };
      follower.wake();
    };
    box.addEventListener("pointermove", onMove, { passive: true });
    box.addEventListener("pointerenter", onEnter, { passive: true });
    box.addEventListener("pointerleave", onLeave, { passive: true });
    const resized = typeof ResizeObserver === "function" ? new ResizeObserver(measure) : null;
    resized?.observe(box);
    resized?.observe(el);
    placeNow.current = () => {
      size = { width: el.offsetWidth, height: el.offsetHeight };
      write();
    };
    write();
    return () => {
      follower.stop();
      box.removeEventListener("pointermove", onMove);
      box.removeEventListener("pointerenter", onEnter);
      box.removeEventListener("pointerleave", onLeave);
      resized?.disconnect();
      placeNow.current = noop;
      el.style.transform = OFFSCREEN;
    };
  }, [enabled, boxRef]);

  return (
    <div
      ref={cardEl}
      aria-hidden="true"
      hidden={card === null}
      data-hover-card=""
      className="panel-surface pointer-events-none absolute left-0 top-0 z-[8] max-w-[17rem] select-none rounded-lg px-2.5 py-1.5 text-xs text-gray-100"
      style={{ transform: OFFSCREEN }}
    >
      {card !== null && (
        <>
          <div className="font-semibold">{card.title}</div>
          {card.lines.map((line, index) => (
            <div key={`${index}:${line}`} className="text-mist">
              {line}
            </div>
          ))}
        </>
      )}
    </div>
  );
};
