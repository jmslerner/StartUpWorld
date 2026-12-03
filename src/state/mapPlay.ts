// Which game the app shows: the map career's screen while an intent is set. Task 7 adds the rest (the store of the
// intent, the map save the first screen can offer, and a refused save); this phase starts with the intent alone.

/** What the map career's screen is opened for: a new career, or the one in the save. */
export type MapIntent = { readonly kind: "new"; readonly name: string; readonly seed: number } | { readonly kind: "resume" };
