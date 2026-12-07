/** Official GTFS timetable playback. All times are Honolulu service-day seconds.
 * Positions are schedule interpolations, never observations of actual vehicles.
 */
const DAY = 86400;
const indexes = new WeakMap();

export function shiftDate(date, days) {
  const value = new Date(`${date}T12:00:00Z`);
  value.setUTCDate(value.getUTCDate() + days);
  return value.toISOString().slice(0, 10);
}

function getIndex(data) {
  if (!indexes.has(data)) {
    const byService = new Map();
    for (const trip of data.trips) {
      if (!byService.has(trip.serviceId)) byService.set(trip.serviceId, []);
      byService.get(trip.serviceId).push(trip);
    }
    indexes.set(data, { byService, services: new Map(), trips: new Map(), departures: new Map() });
  }
  return indexes.get(data);
}

export function activeServiceIds(date, data) {
  const index = getIndex(data);
  if (index.services.has(date)) return new Set(index.services.get(date));
  const weekday = (new Date(`${date}T12:00:00Z`).getUTCDay() + 6) % 7;
  const ids = new Set(data.calendar.filter(c => c.startDate <= date && date <= c.endDate && c.days[weekday]).map(c => c.serviceId));
  for (const exception of data.calendarDates) {
    if (exception.date === date) {
      if (exception.type === 1) ids.add(exception.serviceId);
      else ids.delete(exception.serviceId);
    }
  }
  index.services.set(date, ids);
  return new Set(ids);
}

export function tripsForDate(date, data) {
  const index = getIndex(data);
  if (!index.trips.has(date)) {
    const trips = [];
    for (const id of activeServiceIds(date, data)) trips.push(...(index.byService.get(id) || []));
    index.trips.set(date, trips);
  }
  return index.trips.get(date);
}

/** [[arrival seconds, stop id, distance metres along shape, departure seconds]]. */
export function decodeTripTimes(trip, data) {
  const pattern = data.patterns[trip.patternId];
  const stops = data.stopPatterns[pattern.stopPatternId];
  const departures = pattern.departures || pattern.arrivals;
  return stops.map((stop, i) => [trip.startTime + pattern.arrivals[i], stop[0], stop[1], trip.startTime + departures[i]]);
}

export function tripTimeRange(trip, data) {
  const pattern = data.patterns[trip.patternId];
  return [trip.startTime + pattern.arrivals[0], trip.startTime + pattern.arrivals.at(-1)];
}

/** Include yesterday's trips after 24:00, according to yesterday's service calendar. */
export function activeTrips(date, timeSecs, data) {
  const active = [];
  for (const serviceDayOffset of [-1, 0]) {
    const serviceDate = shiftDate(date, serviceDayOffset);
    const seconds = timeSecs - serviceDayOffset * DAY;
    for (const trip of tripsForDate(serviceDate, data)) {
      const [start, end] = tripTimeRange(trip, data);
      if (seconds >= start && seconds < end) active.push({ trip, serviceDate, seconds, serviceDayOffset });
    }
  }
  return active;
}

function upperBound(values, target) {
  let lo = 0, hi = values.length;
  while (lo < hi) {
    const mid = (lo + hi) >>> 1;
    if (values[mid] <= target) lo = mid + 1;
    else hi = mid;
  }
  return lo;
}

/** Accept raw trip with GTFS seconds or activeTrips record with its own seconds. */
export function vehiclePosition(tripOrRecord, timeSecs, data) {
  const trip = tripOrRecord.trip || tripOrRecord;
  const seconds = tripOrRecord.trip ? tripOrRecord.seconds : timeSecs;
  const pattern = data.patterns[trip.patternId];
  const stops = data.stopPatterns[pattern.stopPatternId];
  const offset = seconds - trip.startTime;
  if (offset < pattern.arrivals[0] || offset > pattern.arrivals.at(-1)) return null;
  const current = Math.max(0, Math.min(stops.length - 1, upperBound(pattern.arrivals, offset) - 1));
  const next = Math.min(current + 1, stops.length - 1);
  const departure = (pattern.departures || pattern.arrivals)[current];
  const nextArrival = pattern.arrivals[next];
  const progress = nextArrival > departure ? Math.max(0, Math.min(1, (offset - departure) / (nextArrival - departure))) : 0;
  const distanceMeters = stops[current][1] + progress * (stops[next][1] - stops[current][1]);
  const shape = data.shapes[trip.shapeId];
  const distances = data.shapeDistances[trip.shapeId];
  if (!shape?.length || !distances?.length) return null;
  const si = Math.max(0, Math.min(shape.length - 2, upperBound(distances, distanceMeters) - 1));
  const a = shape[si], b = shape[si + 1];
  const span = distances[si + 1] - distances[si];
  const fraction = span > 0 ? Math.max(0, Math.min(1, (distanceMeters - distances[si]) / span)) : 0;
  const lon = a[0] + (b[0] - a[0]) * fraction;
  const lat = a[1] + (b[1] - a[1]) * fraction;
  const bearing = (Math.atan2((b[0] - a[0]) * Math.cos(lat * Math.PI / 180), b[1] - a[1]) * 180 / Math.PI + 360) % 360;
  return { lon, lat, bearing, nextStopId: stops[next][0], previousStopId: stops[current][0], distanceMeters, scheduled: true };
}

function departuresForDate(date, data) {
  const index = getIndex(data);
  if (!index.departures.has(date)) {
    const byStop = new Map();
    for (const trip of tripsForDate(date, data)) {
      const pattern = data.patterns[trip.patternId];
      const stops = data.stopPatterns[pattern.stopPatternId];
      const departures = pattern.departures || pattern.arrivals;
      // Exclude the terminal arrival: it is not a departure for this trip.
      for (let i = 0; i < stops.length - 1; i++) {
        if (stops[i][2] === 1) continue; // Official GTFS: no pickup at this call.
        const stopId = stops[i][0];
        if (!byStop.has(stopId)) byStop.set(stopId, []);
        byStop.get(stopId).push({ trip, departure: trip.startTime + departures[i] });
      }
    }
    for (const rows of byStop.values()) rows.sort((a,b) => a.departure - b.departure);
    index.departures.set(date, byStop);
    // Retain a few dates to limit memory while exploring the whole feed calendar.
    if (index.departures.size > 5) index.departures.delete(index.departures.keys().next().value);
  }
  return index.departures.get(date);
}

export function upcomingDepartures(stopId, timeSecs, date, data, limit = 8) {
  const found = [];
  for (const serviceDayOffset of [-1, 0, 1]) {
    const serviceDate = shiftDate(date, serviceDayOffset);
    if (serviceDate > data.meta.endDate) continue;
    for (const row of departuresForDate(serviceDate, data).get(String(stopId)) || []) {
      const departureSeconds = row.departure + serviceDayOffset * DAY;
      const waitSeconds = departureSeconds - timeSecs;
      if (waitSeconds >= 0 && waitSeconds <= DAY) found.push({ trip: row.trip, routeId: row.trip.routeId, headsign: row.trip.headsign, serviceDate, departureSeconds, waitSeconds, stopId: String(stopId), serviceDayOffset });
    }
  }
  return found.sort((a,b) => a.waitSeconds - b.waitSeconds).slice(0, limit);
}
