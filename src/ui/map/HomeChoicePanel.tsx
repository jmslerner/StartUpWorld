import { BUTTON, BUTTON_ON, HINT, LABEL, PRIMARY } from "../styles";
import type { HomeChoiceView } from "./homeChoice";

interface HomeChoicePanelProps {
  view: HomeChoiceView;
  /** The player selects an option: its tile is the one to select on the map. */
  onPick: (tile: number) => void;
  /** The player makes the picked city its home. */
  onChoose: (cityId: number) => void;
}

/** The cities the player may start in, each with what it is worth; the picked one can be made the home. */
export const HomeChoicePanel = ({ view, onPick, onChoose }: HomeChoicePanelProps) => {
  const { picked } = view;
  return (
    <section aria-label="Choose your home" className="panel-surface rounded-xl p-3">
      <h2 className={LABEL}>Choose your home</h2>
      <ul className="mt-2 space-y-1.5">
        {view.options.map((option) => (
          <li key={option.cityId}>
            <button
              type="button"
              aria-pressed={picked?.cityId === option.cityId}
              onClick={() => onPick(option.tile)}
              className={`${picked?.cityId === option.cityId ? BUTTON_ON : BUTTON} w-full px-3 py-2 text-left`}
            >
              <span className="block text-sm text-gray-100">
                {option.name}, {option.type}
              </span>
              <span className={`${HINT} block`}>
                {option.bonus}
                {option.bonus.includes(option.market) ? "" : `; ${option.market}`}
                {option.privateHires > 0 ? `; ${option.privateHires} private ${option.privateHires === 1 ? "hire" : "hires"} a year` : ""}.
              </span>
            </button>
          </li>
        ))}
      </ul>
      {view.note !== null && <p className={`${HINT} mt-2`}>{view.note}</p>}
      {picked !== null && (
        <button type="button" onClick={() => onChoose(picked.cityId)} className={`${PRIMARY} mt-3 w-full`}>
          Make {picked.name} your home
        </button>
      )}
    </section>
  );
};
