import { HINT, LABEL } from "../styles";
import type { RivalOfficesRow } from "./mapCity";

interface RivalOfficesProps {
  rows: readonly RivalOfficesRow[];
}

/** Under the career's rivals panel: each rival's offices in the cities the player has seen. */
export const RivalOffices = ({ rows }: RivalOfficesProps) => (
  <section aria-label="Offices you can see" className="panel-surface rounded-xl p-3">
    <h2 className={LABEL}>Offices you can see</h2>
    {rows.length === 0 ? (
      <p className={`${HINT} mt-2`}>No rival has an office in a city you have seen.</p>
    ) : (
      <ul className="mt-2 space-y-1 text-xs text-gray-200/90">
        {rows.map((row) => (
          <li key={row.id}>
            <span className="text-gray-100">{row.name}</span>: {row.cities.join(", ")}
          </li>
        ))}
      </ul>
    )}
  </section>
);
