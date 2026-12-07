/**
 * Display-only trains on the hypothetical station links. Each marker is one
 * planned departure, with at most 100 markers sampled for long/dense services.
 * Leg travel uses the model's average leg running time (not physical trajectory
 * integration); intermediate station dwell is explicit. Day playback supplies
 * the same continuous simulation clock used by traffic and scheduled transit.
 * An optional standalone preview runs at 10×. Departures stop at service close;
 * trains already en route finish their run before leaving the map.
 * These markers are never presented as real vehicle positions or GTFS service.
 */

import {vehicleGlyph} from './transit-icons.js?v=3.6.0';
import {lineLegPaths,preparePath,pointAlongPath} from './transit-route-geometry.js?v=3.6.0';

const MOTION_MULTIPLIER = 10;
const MAX_MARKERS_PER_DIRECTION = 50;
const FRAME_MS = 1000 / 30;
const validColor = value => /^#[0-9a-f]{6}$/i.test(value || '') ? value : '#7650a8';

export function createDesignTrains(map, { lineId = 'concept', name = 'Concept line', shortName = 'R', color = '#7650a8' } = {}) {
  const L = window.L;
  const group = L.layerGroup().addTo(map), markers = new Map();
  let icon, markerColor = validColor(color), lineName = name, vehicleName = 'train';
  let scenario = null, selectedHour = 0, visible = true, running = true, destroyed = false, externalClock = false;
  let signature = '', motionMinutes = 0, lastFrame = 0, lastPaint = 0, rafId = null;
  let forwardTimeline = [], reverseTimeline = [];

  function clearMarkers() {
    group.clearLayers();
    markers.clear();
  }

  function timeline(reverse = false) {
    const stations = scenario.stations, legs = scenario.legMinutes,paths=lineLegPaths(scenario);
    const dwell = scenario.config.dwellSeconds / 60, segments = [];
    let minute = 0;
    for (let step = 0; step < stations.length - 1; step++) {
      const fromIndex = reverse ? stations.length - 1 - step : step;
      const toIndex = reverse ? fromIndex - 1 : fromIndex + 1;
      const run = legs[Math.min(fromIndex, toIndex)];
      const points=paths[Math.min(fromIndex,toIndex)];
      segments.push({ from: stations[fromIndex], to: stations[toIndex], path:preparePath(reverse?[...points].reverse():points), start: minute, end: minute + run, dwell: false });
      minute += run;
      if (step < stations.length - 2 && dwell > 0) {
        segments.push({ from: stations[toIndex], to: stations[toIndex], start: minute, end: minute + dwell, dwell: true });
        minute += dwell;
      }
    }
    return segments;
  }

  function position(segments, age) {
    const segment = segments.find(s => age >= s.start && age < s.end);
    if (!segment) return null;
    const fraction = segment.end > segment.start ? (age - segment.start) / (segment.end - segment.start) : 0;
    return {...(segment.path?pointAlongPath(segment.path,fraction):{lat:segment.from.lat,lon:segment.from.lon}),dwell:segment.dwell};
  }

  function draw() {
    const result = scenario;
    if (!visible || !result?.valid || result.enabled === false || result.blocked || !result.operations || result.operations.operatingTrains === 0 || result.operations.oneWayMinutes <= 0) {
      if (markers.size) clearMarkers();
      return;
    }
    const headway = result.config.headwayMinutes;
    // Decimal-hour conversion can land a few floating-point ulps before an
    // exact departure or arrival. Nanominute precision keeps those boundaries
    // deterministic without changing any perceptible animation timing.
    const sinceOpening = Math.round(((selectedHour - result.operations.serviceStartHour) * 60 + (externalClock ? 0 : motionMinutes)) * 1e9) / 1e9;
    const serviceMinutes = (result.operations.serviceEndHour - result.operations.serviceStartHour) * 60;
    const active = new Set();
    for (const reverse of [false, true]) {
      // A one-vehicle service alternates ends. Simultaneous opposing starts
      // would display a second vessel/bus that the fleet model did not fund.
      const plannedOffset=result.departureOffsetsMinutes?.[reverse?'reverse':'forward'];
      const offsetMinutes=Number.isFinite(plannedOffset)?plannedOffset:reverse&&result.operations.operatingTrains===1?headway/2:0;
      const directionMinutes=sinceOpening-offsetMinutes;
      const lastDeparture = Math.min(Math.floor(directionMinutes / headway), Math.ceil((serviceMinutes-offsetMinutes) / headway) - 1);
      const phase = directionMinutes - lastDeparture * headway;
      const count = Math.max(0, Math.min(lastDeparture + 1, Math.ceil((result.operations.oneWayMinutes - phase) / headway)));
      const shown = Math.min(count, MAX_MARKERS_PER_DIRECTION);
      const segments = reverse ? reverseTimeline : forwardTimeline;
      for (let slot = 0; slot < shown; slot++) {
        // Sample actual departures uniformly only if the line exceeds the cap.
        const offset = count > shown ? Math.floor(slot * count / shown) : slot;
        const departure = lastDeparture - offset, age = phase + offset * headway;
        const point = position(segments, age);
        if (!point) continue;
        const key = `${lineId}-${reverse ? 'reverse' : 'forward'}-${departure}`;
        active.add(key);
        let marker = markers.get(key);
        if (!marker) {
          const destination = reverse ? result.stations[0].name : result.stations.at(-1).name;
          marker = L.marker([point.lat, point.lon], { icon, interactive: false, keyboard: false, zIndexOffset: 120,
            title: `${lineName} · ${vehicleName} toward ${destination} · ${headway}-minute interval${count > shown ? ' · marker sampling' : ''}` }).addTo(group);
          const element = marker.getElement();
          if (element) {
            element.style.color = markerColor;
            element.dataset.lineId = lineId;
            element.dataset.trainId = key;
            element.dataset.vehicleMode = result.mode||'rail';
            element.setAttribute('aria-hidden', 'true');
          }
          markers.set(key, marker);
        } else marker.setLatLng([point.lat, point.lon]);
      }
    }
    for (const [key, marker] of markers) if (!active.has(key)) {
      group.removeLayer(marker);
      markers.delete(key);
    }
  }

  function frame(now) {
    if (destroyed || externalClock) return;
    // Refresh this reference even when hidden or paused, so neither can cause a
    // large elapsed-time jump. Stall recovery is deliberately capped at 100 ms.
    const elapsed = lastFrame ? Math.min(100, Math.max(0, now - lastFrame)) : 0;
    lastFrame = now;
    if (running && !document.hidden && visible && scenario?.valid) motionMinutes += elapsed / 60000 * MOTION_MULTIPLIER;
    if (!document.hidden && now - lastPaint >= FRAME_MS) {
      lastPaint = now;
      draw();
    }
    rafId = requestAnimationFrame(frame);
  }

  function visibilityChanged() { lastFrame = 0; }
  document.addEventListener('visibilitychange', visibilityChanged);
  rafId = requestAnimationFrame(frame);

  return {
    setScenario(result, hour, show = true) {
      if (destroyed) return;
      const nextSignature = JSON.stringify([Boolean(result?.valid),
        result?.stations?.map(s => [s.lat, s.lon, s.name]), result?.legMinutes,
        result?.config?.headwayMinutes, result?.config?.dwellSeconds,
        result?.operations?.serviceStartHour, result?.operations?.serviceEndHour,
        result?.operations?.operatingTrains, result?.departureOffsetsMinutes, result?.blocked,
        result?.enabled, result?.name, result?.shortName, result?.color,result?.mode,result?.legPaths]);
      scenario = result; visible = Boolean(show);
      if (nextSignature !== signature) {
        signature = nextSignature; motionMinutes = 0; lastFrame = 0;
        clearMarkers();
        markerColor = validColor(result?.color || color); lineName = result?.name || name;
        const mode=result?.mode||'rail';vehicleName=mode==='ferry'?'ferry':mode==='bus'?'bus':'train';
        icon = L.divIcon({ className: `rail-train-icon concept-${mode}-icon`, html: vehicleGlyph(mode), iconSize: [24, 24], iconAnchor: [12, 12] });
        forwardTimeline = result?.valid ? timeline(false) : [];
        reverseTimeline = result?.valid ? timeline(true) : [];
      }
      this.setTime(hour);
    },
    setTime(hour) {
      if (destroyed) return;
      selectedHour = Number.isFinite(Number(hour)) ? Math.max(0, Math.min(23.999999, Number(hour))) : 0;
      motionMinutes = 0;
      lastFrame = 0;
      draw();
    },
    setExternalClock(value) {
      if (destroyed || externalClock === Boolean(value)) return;
      externalClock = Boolean(value);
      lastFrame = 0;
      if (externalClock) {
        if (rafId !== null) cancelAnimationFrame(rafId);
        rafId = null;
      } else if (rafId === null) rafId = requestAnimationFrame(frame);
    },
    setRunning(value) {
      running = Boolean(value);
      lastFrame = 0;
    },
    destroy() {
      if (destroyed) return;
      destroyed = true;
      if (rafId !== null) cancelAnimationFrame(rafId);
      document.removeEventListener('visibilitychange', visibilityChanged);
      clearMarkers();
      map.removeLayer(group);
    },
  };
}
