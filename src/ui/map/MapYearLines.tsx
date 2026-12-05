import { count, money, moneyExact, signed } from "../format";
import { LABEL, TONE } from "../styles";
import type { MapYearView } from "./mapYear";

interface MapYearLinesProps {
  view: MapYearView;
}

/** One figure on a line: a label, a dotted leader, the figure, as the report's own lines. */
const Figure = ({ label, value }: { label: string; value: string }) => (
  <div className="flex items-baseline gap-2">
    <span className="shrink-0 text-mist">{label}</span>
    <span aria-hidden className="min-w-4 flex-1 translate-y-[-0.2em] border-b border-dotted border-white/15" />
    <span className="shrink-0 text-right tabular-nums text-gray-100">{value}</span>
  </div>
);

/** The year's events in words, one a line. */
const Lines = ({ lines }: { lines: readonly string[] }) =>
  lines.length === 0 ? null : (
    <ul className="mb-2 space-y-0.5 text-gray-100">
      {lines.map((line, index) => (
        <li key={`${index}:${line}`}>{line}</li>
      ))}
    </ul>
  );

/**
 * The map's part of the year's report: offices opened and closed, dev teams hired and disbanded, the year's buyouts, users
 * city by city, what the map and the teams cost, the teams' share of the year's Product work and the users their presence
 * won. The buyouts' lines, the player's own and the rivals', stand after the offices' and the teams' in one list.
 */
export const MapYearLines = ({ view }: MapYearLinesProps) => (
  <section aria-label="On the map" className="mt-4">
    <h3 className={`${LABEL} mb-1.5`}>On the map</h3>
    <Lines lines={[...view.offices, ...view.teams.lines, ...(view.buyouts ?? [])]} />
    {view.byCity.length > 0 && (
      <table className="mb-2 w-full text-left tabular-nums">
        <thead>
          <tr className="text-[0.6rem] uppercase tracking-[0.14em] text-mist/60">
            <th className="font-normal">Users</th>
            <th className="text-right font-normal">Won</th>
            <th className="text-right font-normal">Lost</th>
          </tr>
        </thead>
        <tbody>
          {view.byCity.map((row) => (
            <tr key={row.name}>
              <td className="text-mist">{row.name}</td>
              <td className={`text-right ${row.won > 0 ? TONE.good : "text-gray-100"}`}>{signed(row.won, count)}</td>
              <td className="text-right text-gray-100">{signed(-row.lost, count)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    )}
    <div className="space-y-1">
      <Figure label="Rent" value={money(-view.rent)} />
      {view.compute > 0 && <Figure label="Compute" value={money(-view.compute)} />}
      {view.orders > 0 && <Figure label="Offices and campaigns" value={money(-view.orders)} />}
      {view.teams.hired > 0 && <Figure label="Dev teams hired" value={moneyExact(-view.teams.hired)} />}
      {view.teams.upkeep > 0 && <Figure label="Dev team upkeep" value={moneyExact(-view.teams.upkeep)} />}
      {view.privateHires > 0 && <Figure label="Hired from your cities' own candidates" value={count(view.privateHires)} />}
    </div>
    {view.teams.work !== null && <p className="mt-1 text-mist">{view.teams.work}</p>}
    {view.teams.ground !== undefined && <p className="mt-1 text-mist">{view.teams.ground}</p>}
    {view.unserved > 0 && <p className="mt-1 text-mist/70">{count(view.unserved)} new users lived where no launched product reached them, and went without.</p>}
  </section>
);
