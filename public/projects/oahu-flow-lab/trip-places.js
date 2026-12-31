import { MARKET_CENTERS } from './rail-model.js?v=5.7.0';

// Public reference points match the simulator's trip endpoints. Extra pins come
// from the bundled stop, station and HOLIS street-address data.
const names = {
  downtown: ['Downtown Honolulu', 'Honolulu', 'Downtown', 'Town', 'Honolulu downtown', 'Honolulu city'],
  airport: [
    'Honolulu Airport',
    'HNL',
    'Airport',
    'Daniel K Inouye International Airport',
    'Honolulu International Airport',
    'HNL Airport',
  ],
  alamoana: ['Ala Moana Center', 'Ala Moana', 'Ala Moana Mall', 'Ala Moana Shopping Center'],
  waikiki: ['Waikīkī', 'Waikiki Beach', 'Waikiki Honolulu'],
  ewa: ['ʻEwa Beach', 'Ewa'],
  uh: ['UH Mānoa', 'University of Hawaii at Manoa', 'University of Hawaii', 'UH', 'UH Manoa Campus', 'Manoa'],
  haleiwa: ['Haleʻiwa', 'North Shore', 'Haleiwa town'],
  pearlharbor: ['Pearl Harbor', 'Pearl Harbour'],
};
const extraPlaces = [
  ['hale', 'Honolulu Hale', 21.30495, -157.85652, 'City Hall'],
  ['tower', 'Aloha Tower', 21.30673, -157.86558, 'Aloha Tower Marketplace'],
  ['capital', 'Hawaiʻi State Capitol', 21.3074, -157.85732, 'State Capitol'],
  ['dole', 'Dole Plantation', 21.52606, -158.03805],
  ['kualoa', 'Kualoa Ranch', 21.519298, -157.835757],
  ['sealife', 'Sea Life Park', 21.313028, -157.663117],
  ['waimanalo', 'Waimānalo Beach Park', 21.331151, -157.695202, 'Waimanalo'],
  ['ktc', 'Kapolei Transit Center', 21.331844, -158.082475],
  ['makakilo', 'Makakilo', 21.356, -158.085],
  ['waialua', 'Waialua', 21.575, -158.124],
  ['waikele', 'Waikele', 21.4, -158.007, 'Waikele Premium Outlets'],
  ['kakaako', 'Kakaʻako', 21.29618, -157.8528],
  ['chinatown', 'Chinatown', 21.312, -157.864],
  ['diamond', 'Diamond Head', 21.267, -157.802, 'Leahi'],
  ['manoa', 'Mānoa Valley', 21.321, -157.81, 'Manoa Valley'],
];
export const places = [
  ...Object.values(MARKET_CENTERS).map((p) => ({
    ...p,
    name: names[p.id]?.[0] || p.name,
    aliases: names[p.id]?.slice(1) || [],
    kind: names[p.id] && ['airport', 'alamoana', 'uh'].includes(p.id) ? 'Landmark' : 'Area',
  })),
  ...extraPlaces.map(([id, name, lat, lon, ...aliases]) => ({
    id,
    name,
    lat,
    lon,
    aliases,
    kind: ['hale', 'tower', 'capital', 'dole', 'kualoa', 'sealife', 'ktc', 'diamond'].includes(id)
      ? 'Landmark'
      : 'Area',
  })),
];
export const examples = [
  ['kapolei', 'downtown', 'Kapolei → Downtown'],
  ['airport', 'waikiki', 'HNL Airport → Waikīkī'],
  ['kailua', 'alamoana', 'Kailua → Ala Moana'],
];

export function normalized(text) {
  return String(text)
    .normalize('NFKD')
    .replace(/[\u0300-\u036f'ʻ’‘ʼ.´]/g, '')
    .toLowerCase()
    .replace(/[‐‑–—−]/g, '-')
    .replace(/(\d\d)\s*-\s*0+(?=\d)/g, '$1-')
    .replace(/[^a-z0-9-]+/g, ' ')
    .trim();
}
const words = {
  street: 'st',
  avenue: 'ave',
  highway: 'hwy',
  hwy: 'hwy',
  road: 'rd',
  pkwy: 'pkwy',
  parkway: 'pkwy',
  drive: 'dr',
  bl: 'blvd',
  boulevard: 'blvd',
  plaza: 'plz',
  place: 'pl',
  circle: 'cir',
  court: 'ct',
  lane: 'ln',
  terrace: 'ter',
  north: 'n',
  south: 's',
  east: 'e',
  west: 'w',
  kam: 'kamehameha',
};
const keys = (s) =>
  normalized(s)
    .split(' ')
    .map((w) => (Object.hasOwn(words, w) ? words[w] : w))
    .join(' ');
const title = (s) => s.toLowerCase().replace(/(^|\s|\-)[a-z]/g, (c) => c.toUpperCase());
const kindLabels = {
  Area: 'Town or neighborhood',
  Landmark: 'Landmark',
  Station: 'Station area',
  Stop: 'Transit stop',
};
const score = (q, key) =>
  q === key ? 0 : key.startsWith(q) ? 1 : key.includes(' ' + q) ? 2 : key.includes(q) && q.length >= 3 ? 3 : 9;
function pin(name, id, kind, lon, lat, desc, aliases = []) {
  return { name, id, kind, lon, lat, desc, aliases };
}
const searchable = (p) => ({
  ...p,
  desc: p.desc || kindLabels[p.kind],
  terms: [p.name, ...(p.aliases || [])].map(normalized),
});
export const numberQuery = (s) => /^\s*\d/.test(s);
export function localIndex() {
  const entries = places.map(searchable);
  let groups = null;
  function addStops(stops, stations) {
    for (const s of stations) {
      const name = s.name.replace(' · ferry–rail interchange', '');
      entries.push(
        searchable(
          pin(
            name + ' station',
            'rail-' + s.id,
            'Station',
            s.lon,
            s.lat,
            s.kind === 'existing'
              ? 'Skyline station'
              : s.kind === 'planned'
                ? 'Planned station'
                : 'Proposed station',
            [name, ...(s.aliases || [])],
          ),
        ),
      );
    }
    for (const stop of stops) {
      entries.push(
        searchable(
          pin(title(stop.name), 'gt-' + stop.id, 'Stop', stop.lon, stop.lat, 'Stop ' + stop.id, [
            'Stop ' + stop.id,
          ]),
        ),
      );
    }
  }
  function addAddresses(data) {
    groups = data.streets.map(([street, city, zip, points]) => ({
      street,
      city,
      zip,
      points,
      key: keys(street),
      town: keys(city),
    }));
  }
  function addressSearch(value) {
    if (!groups) return [];
    const original = value.replace(/\s*(?:#|\b(?:apt|apartment|unit|suite|ste)\b\.?)\s*[-\w]+/gi, ' ');
    const query = keys(original)
      .replace(/\s+(?:usa|united states)$/, '')
      .replace(/\s+(\d{5})(?:-\d{4})?$/, ' $1');
    const zip = query.match(/\s(96[78]\d{2})$/)?.[1];
    const [no, ...rest] = query
      .replace(/\s+96[78]\d{2}$/, '')
      .replace(/\s+(?:hi|hawaii|oahu|oahu hi)$/, '')
      .split(' ');
    const q = rest.join(' ');
    if (!no || !q) return [];
    const hits = new Map();
    for (const { key, street, town, city, zip: z, points } of groups) {
      if (zip && z !== zip) continue;
      const part = town && q.endsWith(' ' + town) ? q.slice(0, -town.length - 1) : q;
      const rank =
        key === part ? 0 : key.startsWith(part) ? 1 : key.replace(/^[nsew] /, '').startsWith(part) ? 2 : 9;
      if (rank === 9) continue;
      for (let i = 0; i < points.length; i += 3) {
        const n = points[i].toLowerCase();
        if (n !== no && !(n.includes('-') && n.replace('-', '') === no)) continue;
        const name =
          points[i] + ' ' + street.replace(/^[Nsew]\b/i, (c) => c.toUpperCase()) + (city ? ', ' + city : '');
        const id = name + ' ' + z;
        if (!hits.has(id))
          hits.set(id, {
            ...pin(
              name,
              'addr-' + points[i + 1] + '-' + points[i + 2],
              'Address',
              points[i + 1] / 1e5 - 159,
              points[i + 2] / 1e5 + 21,
              'Street address' + (z ? ' · ' + z : ''),
            ),
            rank,
          });
      }
    }
    return [...hits.values()].sort((a, b) => a.rank - b.rank || a.name.localeCompare(b.name)).slice(0, 7);
  }
  function search(value) {
    if (numberQuery(value)) return addressSearch(value);
    const q = normalized(value)
      .replace(/\s+(?:hi|hawaii|oahu)(?: 96[78]\d{2})?$/, '')
      .replace(/\s+96[78]\d{2}$/, '');
    if (!q) return [];
    const groups = [[], [], [], []];
    for (const p of entries) {
      if (p.kind === 'Stop' && q.length < 3) continue;
      const rank = Math.min(...p.terms.map((key) => score(q, key)));
      if (rank < 4 && groups[rank].length < 7) groups[rank].push({ ...p, rank });
    }
    return groups.flat().slice(0, 7);
  }
  return {
    search,
    addStops,
    addAddresses,
    get hasAddresses() {
      return !!groups;
    },
  };
}
