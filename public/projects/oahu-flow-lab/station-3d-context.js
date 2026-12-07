import * as THREE from './vendor/three/three.module.js';

const clamp = (value, low, high) => Math.max(low, Math.min(high, value));
const pointOK = point => Array.isArray(point) && point.length >= 2 && point.slice(0, 2).every(Number.isFinite);

/** Context is north-up: X is east, Z is south, and elevations are station-relative. */
export function sampleTerrain(terrain, x, z) {
  if (!terrain?.elevations?.length || terrain.columns < 2 || terrain.rows < 2 || !(terrain.step > 0)) return 0;
  const origin = terrain.origin || [-terrain.size / 2, -terrain.size / 2];
  const u = clamp((x - origin[0]) / terrain.step, 0, terrain.columns - 1);
  const v = clamp((z - origin[1]) / terrain.step, 0, terrain.rows - 1);
  const col = Math.min(Math.floor(u), terrain.columns - 2), row = Math.min(Math.floor(v), terrain.rows - 2);
  const fx = u - col, fz = v - row;
  const at = (r, c) => Number.isFinite(terrain.elevations[r * terrain.columns + c]) ? terrain.elevations[r * terrain.columns + c] : 0;
  return (at(row, col) * (1 - fx) + at(row, col + 1) * fx) * (1 - fz)
    + (at(row + 1, col) * (1 - fx) + at(row + 1, col + 1) * fx) * fz;
}

/** Only the illustrative station's immediate footprint is leveled, not its neighborhood. */
export function stationSiteHeight(terrain, dimensions, x, z) {
  const height = sampleTerrain(terrain, x, z), angle = (dimensions.bearing || 0) * Math.PI / 180;
  const localX = x * Math.cos(angle) + z * Math.sin(angle), localZ = -x * Math.sin(angle) + z * Math.cos(angle);
  const distance = Math.max(Math.abs(localX) - (dimensions.width / 2 + 5), Math.abs(localZ) - (dimensions.length / 2 + 6));
  const blend = clamp(distance / 12, 0, 1), smooth = blend * blend * (3 - 2 * blend);
  return height * smooth;
}

export function createDrapedSurface({ width, depth = width, centerX = 0, centerZ = 0, columns = 128, rows = columns, heightAt, offset = 0 }) {
  const geometry = new THREE.PlaneGeometry(width, depth, columns, rows);
  geometry.rotateX(-Math.PI / 2);
  const positions = geometry.attributes.position;
  for (let i = 0; i < positions.count; i++) {
    const x = positions.getX(i) + centerX, z = positions.getZ(i) + centerZ;
    positions.setXYZ(i, x, heightAt(x, z) + offset, z);
  }
  geometry.computeVertexNormals();
  return geometry;
}

function cleanRing(ring) {
  const result = (ring || []).filter(pointOK).map(point => new THREE.Vector2(point[0], point[1]));
  if (result.length > 2 && result[0].distanceToSquared(result.at(-1)) < .0001) result.pop();
  return result;
}

function insideFootprint(x, z, rings) {
  let inside = false;
  for (const ring of rings) for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const a = ring[i], b = ring[j];
    if ((a.y > z) !== (b.y > z) && x < (b.x - a.x) * (z - a.y) / (b.y - a.y) + a.x) inside = !inside;
  }
  return inside;
}

/** Clip a sightline to a footprint's extrusion, respecting angled walls and courtyards. */
export function footprintObstructsView(from, to, building) {
  let start = 0, end = .995;
  for (let axis = 0; axis < 3; axis++) {
    const delta = to[axis] - from[axis], min = building.min[axis], max = building.max[axis];
    if (Math.abs(delta) < 1e-9) { if (from[axis] < min || from[axis] > max) return false; continue; }
    let enter = (min - from[axis]) / delta, leave = (max - from[axis]) / delta;
    if (enter > leave) [enter, leave] = [leave, enter];
    start = Math.max(start, enter); end = Math.min(end, leave);
    if (start > end) return false;
  }
  const x = from[0] + (to[0] - from[0]) * start, z = from[2] + (to[2] - from[2]) * start;
  const dx = (to[0] - from[0]) * (end - start), dz = (to[2] - from[2]) * (end - start);
  if (insideFootprint(x, z, building.rings) || insideFootprint(x + dx, z + dz, building.rings)) return true;
  for (const ring of building.rings) for (let i = 0; i < ring.length; i++) {
    const a = ring[i], b = ring[(i + 1) % ring.length], ex = b.x - a.x, ez = b.y - a.y;
    const cross = dx * ez - dz * ex;
    if (Math.abs(cross) < 1e-9) continue;
    const rx = a.x - x, rz = a.y - z;
    const t = (rx * ez - rz * ex) / cross, u = (rx * dz - rz * dx) / cross;
    if (t >= 0 && t <= 1 && u >= 0 && u <= 1) return true;
  }
  return false;
}

export function chooseVisibleOverview({ position, target, samples, buildings, fit = point => point }) {
  const visible = point => samples.filter(sample => !buildings.some(building => footprintObstructsView(point, sample, building))).length;
  const overlap = samples.some(point => buildings.some(building => point[1] >= building.min[1] && point[1] <= building.max[1] && insideFootprint(point[0], point[2], building.rings)));
  let best = { position, visible: visible(position), adjusted: false, overlap };
  if (best.visible === samples.length) return best;
  const offset = position.map((value, index) => value - target[index]);
  const distance = Math.hypot(...offset), azimuth = Math.atan2(offset[0], offset[2]), elevation = Math.asin(offset[1] / distance);
  const candidates = [];
  for (const raise of [0, 15, 30, 45, 60]) for (const turn of [0, -30, 30, -60, 60, -90, 90, -135, 135, 180]) {
    if (!raise && !turn) continue;
    candidates.push({ turn, tilt: Math.min(82 * Math.PI / 180, elevation + raise * Math.PI / 180), cost: raise + Math.abs(turn) * .35 });
  }
  candidates.sort((a, b) => a.cost - b.cost);
  for (const candidate of candidates) {
    const angle = azimuth + candidate.turn * Math.PI / 180, horizontal = distance * Math.cos(candidate.tilt);
    const point = fit([target[0] + Math.sin(angle) * horizontal, target[1] + Math.sin(candidate.tilt) * distance, target[2] + Math.cos(angle) * horizontal]);
    const count = visible(point);
    if (count > best.visible) best = { position: point, visible: count, adjusted: true, overlap };
    if (count === samples.length) return best;
  }
  // A concept embedded in historical mapped massing has no completely clear
  // close view. Show the site from above the nearby roofs rather than from a wall.
  const nearby = buildings.filter(building => building.min[0] < target[0] + 250 && building.max[0] > target[0] - 250 && building.min[2] < target[2] + 250 && building.max[2] > target[2] - 250);
  const height = Math.max(180, ...nearby.map(building => building.max[1] - target[1] + 85));
  const overhead = fit([target[0] + Math.sin(azimuth) * height * .11, target[1] + height, target[2] + Math.cos(azimuth) * height * .11]);
  return { position: overhead, visible: visible(overhead), adjusted: true, overlap, overhead: true };
}

export function buildStationContext(data, dimensions = {}) {
  const group = new THREE.Group();
  group.name = 'Mapped neighborhood and elevation context';
  group.userData.actualFootprints = true;
  const geometries = new Set(), materials = new Set();
  const trackGeometry = value => (geometries.add(value), value);
  const material = options => { const value = new THREE.MeshStandardMaterial(options); materials.add(value); return value; };
  const terrain = data.terrain;
  const rawHeight = (x, z) => sampleTerrain(terrain, x, z);
  const heightAt = (x, z) => stationSiteHeight(terrain, { width: dimensions.width || 18, length: dimensions.length || 76, bearing: dimensions.bearing || 0 }, x, z);
  const span = terrain?.size || data.imagery?.widthMeters || 8000;
  const terrainMaterial = material({ color: '#b8c3a0', roughness: 1, metalness: 0 });
  const terrainMesh = new THREE.Mesh(trackGeometry(createDrapedSurface({ width: span, heightAt, columns: Math.max(32, (terrain?.columns || 129) - 1), rows: Math.max(32, (terrain?.rows || 129) - 1), offset: -.14 })), terrainMaterial);
  terrainMesh.receiveShadow = true;
  terrainMesh.name = 'Public elevation terrain with dated aerial';
  group.add(terrainMesh);

  const positions = [], colors = [], color = new THREE.Color();
  let buildingCount = 0, estimatedHeights = 0;
  const buildingVolumes = [];
  const triangle = (a, b, c, tint) => { color.set(tint); for (const point of [a, b, c]) { positions.push(...point); colors.push(color.r, color.g, color.b); } };
  for (const building of data.buildings || []) {
    const rings = (building.rings || []).map(cleanRing).filter(ring => ring.length >= 3);
    if (!rings.length || !Number.isFinite(building.height) || building.height <= 0) continue;
    const outer = rings[0], holes = rings.slice(1), all = rings.flat();
    const roof = Math.max(...all.map(point => rawHeight(point.x, point.y))) + Math.max(2.5, building.height);
    const faces = THREE.ShapeUtils.triangulateShape(outer, holes);
    if (!faces.length) continue;
    buildingVolumes.push({ rings, min: [Math.min(...all.map(p => p.x)), Math.min(...all.map(p => rawHeight(p.x, p.y))), Math.min(...all.map(p => p.y))], max: [Math.max(...all.map(p => p.x)), roof, Math.max(...all.map(p => p.y))] });
    // Footprint positions are factual; roof forms and facades are deliberately abstract.
    for (const [a, b, c] of faces) triangle([all[a].x, roof, all[a].y], [all[c].x, roof, all[c].y], [all[b].x, roof, all[b].y], '#bdc2b8');
    for (const ring of rings) for (let i = 0; i < ring.length; i++) {
      const a = ring[i], b = ring[(i + 1) % ring.length];
      const bottomA = [a.x, rawHeight(a.x, a.y), a.y], bottomB = [b.x, rawHeight(b.x, b.y), b.y];
      const topA = [a.x, roof, a.y], topB = [b.x, roof, b.y];
      triangle(bottomA, bottomB, topB, '#dfded4'); triangle(bottomA, topB, topA, '#dfded4');
    }
    buildingCount++;
    if (!building.heightSource || /estimate|default|assum/i.test(building.heightSource)) estimatedHeights++;
  }
  if (positions.length) {
    const geometry = trackGeometry(new THREE.BufferGeometry());
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    geometry.computeVertexNormals(); geometry.computeBoundingSphere();
    const mesh = new THREE.Mesh(geometry, material({ vertexColors: true, roughness: .96, metalness: 0, side: THREE.DoubleSide }));
    mesh.name = `${buildingCount} mapped building footprints`;
    // Simplified massing does not need self-shadowing; avoid acne on broad roofs.
    mesh.receiveShadow = false; mesh.castShadow = true;
    group.add(mesh);
  }

  const roadPositions = [];
  let roadCount = 0;
  for (const road of data.roads || []) {
    const points = (road.points || []).filter(pointOK), width = clamp(road.width || 6, 2, 35);
    if (points.length < 2) continue;
    roadCount++;
    for (let index = 0; index < points.length - 1; index++) {
      const from = points[index], to = points[index + 1], dx = to[0] - from[0], dz = to[1] - from[1], distance = Math.hypot(dx, dz);
      if (distance < .01) continue;
      const steps = Math.max(1, Math.ceil(distance / 18)), nx = -dz / distance * width / 2, nz = dx / distance * width / 2;
      const point = (fraction, side) => {
        const x = from[0] + dx * fraction + nx * side, z = from[1] + dz * fraction + nz * side;
        return [x, heightAt(x, z) + .24, z];
      };
      for (let step = 0; step < steps; step++) {
        const a = point(step / steps, -1), b = point(step / steps, 1), c = point((step + 1) / steps, 1), d = point((step + 1) / steps, -1);
        roadPositions.push(...a, ...b, ...c, ...a, ...c, ...d);
      }
    }
  }
  if (roadPositions.length) {
    const geometry = trackGeometry(new THREE.BufferGeometry());
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(roadPositions, 3));
    geometry.computeVertexNormals(); geometry.computeBoundingSphere();
    const mesh = new THREE.Mesh(geometry, material({ color: '#87938a', roughness: 1, side: THREE.DoubleSide, transparent: true, opacity: .62, depthWrite: false }));
    mesh.name = 'Mapped surrounding street alignments'; mesh.receiveShadow = true; mesh.renderOrder = 1;
    group.add(mesh);
  }

  let background = { x: 0, z: -1, height: -Infinity };
  for (let z = -2000; z <= 2000; z += 200) for (let x = -2000; x <= 2000; x += 200) {
    if (Math.hypot(x, z) < 500) continue;
    const height = rawHeight(x, z);
    if (height > background.height) background = { x, z, height };
  }
  const heading = Math.atan2(background.x, background.z);
  const eyeX = -Math.sin(heading) * 570, eyeZ = -Math.cos(heading) * 570;
  let disposed = false;
  return {
    group, heightAt, rawHeight, terrainMesh, terrainMaterial, span, buildingCount, roadCount, estimatedHeights,
    chooseOverview: options => chooseVisibleOverview({ ...options, buildings: buildingVolumes }),
    // Terrain behind the station is visible from ground level as well as from orbit.
    neighborhoodView: { id: 'neighborhood', label: 'Neighborhood', mode: 'orbit', position: [eyeX, Math.max(330, rawHeight(eyeX, eyeZ) + 220), eyeZ], target: [0, 5, 0] },
    dispose() { if (disposed) return; disposed = true; for (const geometry of geometries) geometry.dispose(); for (const value of materials) value.dispose(); },
  };
}
