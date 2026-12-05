// What one company may see of the map (docs/map-career-rules.md, B5): itself in full, rivals in public, and the map
// through its fog. Every array in a view is a copy: nothing a screen or a bot does to a view reaches the state.

import type { CompanyId } from "../engine/types";
import { viewFor } from "../engine/view";
import { citySeen } from "./fog";
import type { MapCareerState, MapCompanyView } from "./types";

export const mapViewFor = (state: MapCareerState, companyId: CompanyId): MapCompanyView => {
  const { map } = state;
  const fog = map.fog[companyId] as Uint8Array;
  const seen = new Set(map.cities.filter((city) => citySeen(map, companyId, city.id)).map((city) => city.id));
  return {
    career: viewFor(state, companyId),
    fog: fog.slice(),
    cities: map.cities.filter((city) => seen.has(city.id)),
    offices: map.offices.filter((office) => office.companyId === companyId || seen.has(office.cityId)),
    units: map.units.filter((unit) => unit.companyId === companyId || fog[unit.tile] === 2),
    tileUsers: map.tileUsers.map((row, id) => {
      const shown = row.slice();
      if (id !== companyId) {
        for (let tile = 0; tile < shown.length; tile++) {
          if (fog[tile] !== 2) shown[tile] = 0;
        }
      }
      return shown;
    }),
    ordersLeft: map.ordersLeft[companyId] as number,
  };
};
