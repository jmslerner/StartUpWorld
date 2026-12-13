/**
 * Where the hover card goes: beside the pointer, kept whole inside the box that holds the map. Pure, in CSS px from the
 * box's top left corner; the card (MapHoverCard.tsx) writes the result as a transform.
 */

export interface CardPlace {
  readonly x: number;
  readonly y: number;
}

export interface CardPlaceInput {
  /** The pointer, from the box's top left corner. */
  readonly pointer: { readonly x: number; readonly y: number };
  /** The card's size. */
  readonly card: { readonly width: number; readonly height: number };
  /** The box's size. */
  readonly box: { readonly width: number; readonly height: number };
}

/** The card's top left corner is this far right of and below the pointer, so the pointer does not stand on it. */
export const CARD_OFFSET = { x: 16, y: 18 } as const;
/** The card stays at least this far inside the box on every side. */
export const CARD_MARGIN = 8;

/**
 * Down and to the right of the pointer; left of it where the card would pass the box's right edge, above it where it
 * would pass the bottom edge; then clamped to CARD_MARGIN inside the box. A box too small for the card keeps the card's
 * top left corner in view.
 */
export const placeCard = ({ pointer, card, box }: CardPlaceInput): CardPlace => {
  const right = pointer.x + CARD_OFFSET.x;
  const below = pointer.y + CARD_OFFSET.y;
  const x = right + card.width > box.width - CARD_MARGIN ? pointer.x - CARD_OFFSET.x - card.width : right;
  const y = below + card.height > box.height - CARD_MARGIN ? pointer.y - CARD_OFFSET.y - card.height : below;
  return {
    x: Math.max(CARD_MARGIN, Math.min(x, box.width - CARD_MARGIN - card.width)),
    y: Math.max(CARD_MARGIN, Math.min(y, box.height - CARD_MARGIN - card.height)),
  };
};
