import { geo } from './motion-model.js?v=5.9.0';
const colors = { car: '#126355', walk: '#536865', rail: '#7845ab', bus: '#146cbb', ferry: '#007e88' };
const types = { car: 'Drive', walk: 'Walk', rail: 'Rail', bus: 'Bus', ferry: 'Ferry' };
const point = ([x, y]) => {
  const { lat, lon } = geo([x, y]);
  return [lat, lon];
};
let land;
function coastline() {
  return (land ??= fetch('data/geography.geojson')
    .then((r) => r.json())
    .catch(() => {
      land = null;
      return null;
    }));
}

// The preview uses only the island outline and street geometry already in Flow Lab.
// Rendering locally keeps home and work locations out of map tile requests.
export function routeMap(container, legend, roads, market) {
  const L = window.L;
  if (!L) {
    container.hidden = true;
    return { show() {}, destroy() {} };
  }
  const map = L.map(container, {
    scrollWheelZoom: false,
    attributionControl: false,
    preferCanvas: true,
    zoomSnap: 0.25,
    minZoom: 9,
    maxZoom: 18,
    zoomAnimation: false,
  });
  let disposed = false;
  const streets = L.layerGroup().addTo(map),
    paths = L.featureGroup().addTo(map);
  const roadsByClass = roads.filter((r) => r.lines.length);
  const landPane = map.createPane('trip-land');
  landPane.style.zIndex = 350;
  coastline().then((outline) => {
    if (!disposed && outline)
      L.geoJSON(outline, {
        pane: 'trip-land',
        interactive: false,
        style: { weight: 1, color: '#a6c9bc', fillColor: '#edf1e5', fillOpacity: 1 },
      }).addTo(map);
  });
  function redraw() {
    const zoom = map.getZoom(),
      bounds = map.getBounds().pad(0.22);
    const main = [],
      local = [];
    for (const r of roadsByClass) {
      const major = ['motorway', 'trunk', 'primary'].includes(r.roadClass);
      if (!major && zoom < 13 && (!['secondary', 'tertiary'].includes(r.roadClass) || zoom < 11)) continue;
      if (!bounds.contains([r.center[1], r.center[0]])) continue;
      for (const line of r.lines) (major ? main : local).push(line.map(([lon, lat]) => [lat, lon]));
    }
    streets.clearLayers();
    for (const [lines, color, weight] of [
      [local, '#d0dacd', 1],
      [main, '#bdc9bb', zoom > 12 ? 2 : 1.2],
    ]) {
      if (lines.length) L.polyline(lines, { color, weight, interactive: false }).addTo(streets);
    }
    paths.bringToFront();
  }
  map.on('moveend', redraw);
  const ends = [market.origin, market.destination];
  ends.forEach(({ lat, lon, name }, i) => {
    const icon = L.divIcon({
      className: 'tp-marker' + (i ? ' tp-to' : ''),
      html: i ? 'B' : 'A',
      iconSize: [24, 24],
      iconAnchor: [12, 12],
    });
    const label = document.createElement('span');
    label.textContent = name;
    L.marker([lat, lon], { title: name, alt: name, icon })
      .bindTooltip(label, { direction: 'top', offset: [0, -11] })
      .addTo(map);
  });
  let bounds;
  const fit = () => map.fitBounds(bounds, { padding: [35, 30], maxZoom: 16, animate: false });
  const observer = new ResizeObserver(() => {
    if (!disposed && bounds && container.clientWidth && container.clientHeight) {
      map.invalidateSize({ pan: false });
      fit();
    }
  });
  observer.observe(container);
  return {
    show(legs, title) {
      paths.clearLayers();
      const seen = new Set(),
        lines = [];
      for (const leg of legs) {
        if (!colors[leg.mode]) continue;
        seen.add(leg.mode);
        const line = leg.mode === 'car' && lines.at(-1)?.mode === 'car' ? lines.at(-1) : null;
        if (line) line.points.push(point(leg.path.at(-1)));
        else lines.push({ mode: leg.mode, points: leg.path.map(point) });
      }
      for (const casing of [true, false])
        for (const { mode, points } of lines) {
          const walk = mode === 'walk';
          L.polyline(points, {
            interactive: false,
            weight: (walk ? 3 : 4) + (casing ? 3 : 0),
            color: casing ? 'white' : colors[mode],
            opacity: casing ? 0.85 : 1,
            dashArray: walk && !casing ? '2 6' : null,
          }).addTo(paths);
        }
      bounds = paths.getBounds().extend(ends.map((p) => [p.lat, p.lon]));
      fit();
      legend.replaceChildren();
      const heading = document.createElement('b');
      heading.textContent = title;
      legend.append(heading);
      for (const mode of seen) {
        const el = document.createElement('span');
        el.style.setProperty('--edge', colors[mode]);
        el.textContent = types[mode];
        legend.append(el);
      }
      container.setAttribute('aria-label', title + ' from ' + ends[0].name + ' to ' + ends[1].name);
    },
    destroy() {
      disposed = true;
      observer.disconnect();
      map.remove();
    },
  };
}
