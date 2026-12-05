import { Analytics } from "@vercel/analytics/react";
import { lazy, Suspense, useCallback, useEffect, useState } from "react";
import { refreshMapPoint } from "./state/mapPlay";
import { indexedDbSaveStore, type MapPoint } from "./state/mapSave";
import { browserStorage, gameStore, useGame } from "./state/useGame";
import { tagChunkLoad } from "./ui/chunkLoad";
import { MapCareerCatch } from "./ui/components/MapCareerCatch";
import { moneyInBillions } from "./ui/format";
import { EndScreen } from "./ui/screens/EndScreen";
import { GameScreen } from "./ui/screens/GameScreen";
import { NewGameScreen } from "./ui/screens/NewGameScreen";
import { appMapPlay, useMapPlay } from "./ui/useMapPlay";

// The map career's screen, with the map's rules and three.js, loads only when a map career is opened: the race and
// phones never fetch it. A load that fails is a ChunkLoadError, which MapCareerCatch alone catches.
const mapCareerScreen = () => lazy(tagChunkLoad(() => import("./ui/map/MapCareerScreen")));

// A career's money reads in billions from $1B; the race's never does. Set before any screen reads the new state.
moneyInBillions(gameStore.getState().config.career !== undefined);
gameStore.subscribe((state) => moneyInBillions(state.config.career !== undefined));

/** Which screen is up: no game yet, a game in progress (with its report after each year or quarter), or a finished one. */
const Screen = () => {
  const playing = useGame((state) => state.game !== null && state.draft !== null);
  const over = useGame((state) => state.over);
  // The last year's or quarter's report is read first; closing it reveals the ending.
  const reading = useGame((state) => state.reportOpen && state.lastLog !== null);
  // A year or quarter that could not be played goes to the crash screen, which can clear the save and start over.
  const failure = useGame((state) => state.failure);
  if (failure !== null) throw failure;
  if (!playing) return <NewGameScreen />;
  if (over && !reading) return <EndScreen />;
  return <GameScreen />;
};

/** The map career's screen while one is opened (a reload reopens one that was in play), else the classic screens. */
const App = () => {
  // The first render, once: a map career reopened on a reload goes ahead of a lone classic save, which the classic
  // store has already put in play; that one is left, its save kept for the first screen to offer.
  useState(() => {
    if (appMapPlay().getState().intent !== null && gameStore.getState().game !== null) gameStore.getState().leave();
    return null;
  });
  const [saves] = useState(() => indexedDbSaveStore());
  // A lazy component keeps a failed load for good: after one, the next opening asks for the chunk again.
  const [MapCareerScreen, setMapCareerScreen] = useState(() => mapCareerScreen());
  const intent = useMapPlay((state) => state.intent);

  // The map save the first screen offers is read from the save itself, on mount and each time the map career closes:
  // a refused save is removed and told, and a point handed back for a save that was never written is not offered.
  useEffect(() => {
    void refreshMapPoint(appMapPlay(), saves, browserStorage());
  }, [saves]);
  const onClose = useCallback(
    (point: MapPoint | null) => {
      appMapPlay().getState().close(point);
      void refreshMapPoint(appMapPlay(), saves, browserStorage());
    },
    [saves],
  );
  // The chunk did not load: the first screen, with every save as it was (the crash screen would have cleared them).
  const onUnloaded = useCallback(() => {
    setMapCareerScreen(() => mapCareerScreen());
    onClose(null);
  }, [onClose]);

  return (
    <>
      {intent !== null ? (
        <MapCareerCatch onUnloaded={onUnloaded}>
          <Suspense fallback={null}>
            <MapCareerScreen intent={intent} onClose={onClose} />
          </Suspense>
        </MapCareerCatch>
      ) : (
        <Screen />
      )}
      <Analytics />
    </>
  );
};

export default App;
