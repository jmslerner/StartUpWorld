/**
 * What the pointer is over on the map career's screen: the tile the map says it is over, the word the map gave it, and
 * the dev team's chip it is on, if any. A tiny store outside React: the screen writes it as the map and the chips tell
 * it, and the hover card (MapHoverCard.tsx) reads it, so a pointer moving from tile to tile re-renders the card and
 * nothing else on the screen.
 */

/** A dev team's chip under the pointer. */
export interface ChipHover {
  /** Its company's seat; 0 is the player. */
  readonly seat: number;
  /** The number of the player's team; null on a rival's chip, and on a chip of the player's the panels do not name. */
  readonly unit: number | null;
  /** The tile its van stands on. */
  readonly tile: number;
}

export interface HoverValue {
  /** The tile under the pointer on the map; null over nothing. */
  readonly tile: number | null;
  /** The map's word for it: a city's name, else the ground's. Kept for the browser checks; the card says more. */
  readonly label: string | null;
  readonly chip: ChipHover | null;
}

export interface HoverStore {
  /** The value now. The same object until something changes, so that a subscription can compare by identity. */
  get(): HoverValue;
  /** Change the fields given. Listeners are told once, and only if a field differs. */
  set(patch: Partial<HoverValue>): void;
  /** Told after each change. The function returned takes the listener off. */
  subscribe(listener: () => void): () => void;
}

/** The chip a mark stands for: the player's names its team by the number written on it. */
export const chipOf = (mark: { readonly seat: number; readonly own: boolean; readonly text: string; readonly tile: number }): ChipHover => ({
  seat: mark.seat,
  unit: mark.own && mark.text !== "" ? Number(mark.text) : null,
  tile: mark.tile,
});

/** Over nothing: the one object every empty value is. */
export const NO_HOVER: HoverValue = Object.freeze({ tile: null, label: null, chip: null });

const sameChip = (a: ChipHover | null, b: ChipHover | null): boolean =>
  a === b || (a !== null && b !== null && a.seat === b.seat && a.unit === b.unit && a.tile === b.tile);

export const createHoverStore = (): HoverStore => {
  let value: HoverValue = NO_HOVER;
  const listeners = new Set<() => void>();
  return {
    get: () => value,
    set: (patch) => {
      const next: HoverValue = {
        tile: patch.tile === undefined ? value.tile : patch.tile,
        label: patch.label === undefined ? value.label : patch.label,
        chip: patch.chip === undefined ? value.chip : patch.chip,
      };
      if (next.tile === value.tile && next.label === value.label && sameChip(next.chip, value.chip)) return;
      value = next.tile === null && next.label === null && next.chip === null ? NO_HOVER : next;
      for (const listener of [...listeners]) {
        // One that left while an earlier one was being told is told no more.
        if (!listeners.has(listener)) continue;
        // A card that cannot be drawn is no reason to stop the others, nor to throw into whatever moved the pointer.
        try {
          listener();
        } catch (error) {
          console.error("A hover listener failed.", error);
        }
      }
    },
    subscribe: (listener) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
  };
};
