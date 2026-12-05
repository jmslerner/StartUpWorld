import { count, money, percent } from "../format";
import { HINT, LABEL } from "../styles";
import type { TileView } from "./mapCity";

interface CityPanelProps {
  /** The selected tile; null while none is selected. */
  view: TileView | null;
}

/** "Zipp has 1 dev team here." */
const rivalTeams = (name: string, held: number): string => `${name} has ${held} dev ${held === 1 ? "team" : "teams"} here.`;

/**
 * What the player knows of the selected tile: its ground, or its city and who has an office there; then the dev teams
 * on it and what a team works at there, on any tile, with a city or without, and the ground a team of the player's gives.
 */
export const CityPanel = ({ view }: CityPanelProps) => {
  if (view === null) {
    return (
      <section aria-label="Selected tile" className="panel-surface rounded-xl p-3">
        <h2 className={LABEL}>Tile</h2>
        <p className={`${HINT} mt-2`}>Select a tile on the map.</p>
      </section>
    );
  }
  const { city, teams } = view;
  return (
    <section aria-label="Selected tile" className="panel-surface rounded-xl p-3">
      <h2 className={LABEL}>{city === null ? "Tile" : city.name}</h2>
      {city === null ? (
        <p className="mt-2 text-sm text-gray-100">{view.ground}</p>
      ) : (
        <div className="mt-2 space-y-1.5 text-xs text-gray-200/90">
          <p className="text-sm text-gray-100">{city.type}</p>
          <p>{city.bonus}.</p>
          {!city.bonus.includes(city.market) && <p>It is {city.market}.</p>}
          <p>
            {city.privateHires === 0
              ? "No private hires: its candidates are everyone's."
              : `${city.privateHires} private ${city.privateHires === 1 ? "hire" : "hires"} a year: a company with an office here gets first pick of them.`}
          </p>
          <p>A branch here pays {money(city.rent)} a year in rent.</p>
          <p>
            {city.offices.length === 0
              ? "Nobody has an office here."
              : `Offices: ${city.offices.map((office) => `${office.you ? "yours" : office.name}${office.hq ? " (headquarters)" : ""}`).join(", ")}.`}
          </p>
          {city.yourShare !== null && <p>Your share of the users in view round it: {percent(city.yourShare)}.</p>}
        </div>
      )}
      {(teams.yours.length > 0 || teams.rivals.length > 0 || teams.rate !== null || teams.ground !== undefined) && (
        <div className="mt-2 space-y-1.5 text-xs text-gray-200/90">
          {teams.yours.length > 0 && <p>Your dev teams here: {teams.yours.join(", ")}.</p>}
          {teams.rivals.map((rival) => (
            <p key={rival.name}>{rivalTeams(rival.name, rival.count)}</p>
          ))}
          {teams.rate !== null && <p>{teams.rate}</p>}
          {teams.ground !== undefined && <p>{teams.ground}</p>}
        </div>
      )}
      {view.yourUsers > 0 && <p className={`${HINT} mt-2`}>{count(view.yourUsers)} of your users are on this tile.</p>}
    </section>
  );
};
