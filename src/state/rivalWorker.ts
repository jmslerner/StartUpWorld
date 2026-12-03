// The rivals' worker: it runs in a Web Worker, off the page's thread, so a rival's turn (the map layer scoring every
// tile) never freezes the screen. It is the only file that touches `self`; the turn itself is `answerRival`, pure and
// tested in src/ai/map. The page spawns it through src/state/mapRivals.ts.

import { answerRival } from "../ai/map/worker";
import type { RivalReply, RivalRequest } from "../ai/map/worker";

interface WorkerScope {
  onmessage: ((event: { readonly data: RivalRequest }) => void) | null;
  postMessage(message: RivalReply): void;
}

const scope = self as unknown as WorkerScope;

scope.onmessage = (event) => scope.postMessage(answerRival(event.data));
