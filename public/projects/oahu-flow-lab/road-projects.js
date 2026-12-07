/**
 * Road experiments and their current access status. Speed, capacity and diversion
 * defaults are editable assumptions, not design standards or measured demand.
 * All new construction paths are schematic and are disabled initially.
 */
const standardBounds = { diversionPct: [0, 80], speedMph: [5, 60], capacityPerHour: [50, 2400] };
const defaults = (speedMph, capacityPerHour, accessMode = 'daily', enabled = false) => ({ enabled, diversionPct: 20, speedMph, capacityPerHour, accessMode });
export const ROAD_PROJECTS = Object.freeze([
  {
    id: 'makakilo', name: 'Makakilo Drive extension', shortName: 'Makakilo', color: '#397a9a', status: 'New road concept', baseline: false,
    description: 'Connect upper Makakilo Drive to Kualakaʻi Parkway for another way out of Makakilo. Compare it with the existing route down Makakilo Drive and along Farrington Highway.',
    geometryNotes: 'Extension between existing road-inventory endpoints.',
    sources: [{ label: 'Hawaiʻi Legislature: Makakilo–Kualakaʻi proposal (HB821, 2025)', url: 'https://data.capitol.hawaii.gov/sessions/session2025/Bills/HB821_.HTM' }, { label: 'Honolulu: ʻEwa Development Plan', url: 'https://codelibrary.amlegal.com/codes/honolulu/latest/honolulu/0-0-0-25776' }],
    accessModes: ['daily', 'emergency'], defaults: defaults(30, 1000), bounds: standardBounds,
  },
]);
