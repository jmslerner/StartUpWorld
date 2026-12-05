// The app's one MapPlay (which game it shows, and the map save the first screen can offer), and the hook its screens
// read it with. Made on its first call, so importing this file does nothing: no store, no WebGL probe.

import { useStore } from "zustand";
import type { StoreApi } from "zustand/vanilla";
import { createMapPlay, type MapPlay } from "../state/mapPlay";
import { browserStorage } from "../state/useGame";
import { mapCareerHere } from "./menu";

let play: StoreApi<MapPlay> | null = null;

/** The app's MapPlay, made on the first call and kept for the page's life. */
export const appMapPlay = (): StoreApi<MapPlay> => {
  if (play === null) play = createMapPlay(browserStorage(), mapCareerHere());
  return play;
};

/** Select state straight from the app's MapPlay (a stored value or an action), never a freshly built object. */
export const useMapPlay = <T>(selector: (state: MapPlay) => T): T => useStore(appMapPlay(), selector);
