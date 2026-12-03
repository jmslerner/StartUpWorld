/** The home choice screen's view: the cities offered, and what clicking a tile on the map means. */
import { MAP_CAREER } from "../../config";
import type { MapCareerConfig } from "../../config";
import { mapViewFor } from "../../map";
import type { HomeChoice, MapCareerState, TileIndex } from "../../map";
import { PLAYER_ID } from "../../state/player";
import { bonusWords, cityTypeName, marketWords } from "./cityWords";
import { privateHiresIn } from "./mapCity";

export interface HomeOption {
  readonly cityId: number;
  readonly tile: number;
  readonly name: string;
  readonly type: string;
  readonly bonus: string;
  readonly market: string;
  readonly privateHires: number;
}

export interface HomeChoiceView {
  readonly options: readonly HomeOption[];
  readonly picked: HomeOption | null;
  readonly note: string | null;
}

/** `preview` is `homePreview`'s state: only the cities offered are in view. `tile` is the one selected on the map. */
export const homeChoiceView = (
  preview: MapCareerState,
  choice: HomeChoice,
  tile: TileIndex | null,
  config: MapCareerConfig = MAP_CAREER,
): HomeChoiceView => {
  const view = mapViewFor(preview, PLAYER_ID);
  const options = choice.candidates.flatMap((id): HomeOption[] => {
    const city = view.cities.find((seen) => seen.id === id);
    if (city === undefined) return [];
    return [
      {
        cityId: city.id,
        tile: city.tile,
        name: city.name,
        type: cityTypeName(city.type),
        bonus: bonusWords(city.type, config),
        market: marketWords(city.type, config),
        privateHires: privateHiresIn(preview, city.type, config),
      },
    ];
  });
  if (tile === null) return { options, picked: null, note: null };
  const picked = options.find((option) => option.tile === tile) ?? null;
  if (picked !== null) return { options, picked, note: null };
  const note = view.fog[tile] === 0 ? "Not explored yet: choose one of the cities listed." : "Choose a city.";
  return { options, picked: null, note };
};
