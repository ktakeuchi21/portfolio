import { SUN, buildLighting } from './station-3d-light.js?v=4.0.0';
import * as THREE from './vendor/three/three.module.js';
import { OrbitControls } from './vendor/three/OrbitControls.js';
import { buildStationModel } from './station-3d-model.js?v=4.1.0';
import { buildStationContext, createDrapedSurface } from './station-3d-context.js?v=4.0.0';

let sequence = 0;
const clamp = (value, low, high) => Math.max(low, Math.min(high, value));
const finitePoint = value => Array.isArray(value) && value.length === 3 && value.every(Number.isFinite);
const vector = values => new THREE.Vector3(...values);
const icons = {
  left: '<path d="m14 5-7 7 7 7"/>', right: '<path d="m10 5 7 7-7 7"/>',
  up: '<path d="m5 14 7-7 7 7"/>', down: '<path d="m5 10 7 7 7-7"/>',
  plus: '<path d="M12 5v14M5 12h14"/>', minus: '<path d="M5 12h14"/>',
  save:'<path d="M3 7h4l2-3h6l2 3h4v13H3z"/><circle cx="12" cy="13" r="4"/>',
  sun:'<circle cx="12" cy="12" r="4"/><path d="M12 1v2m0 18v2M1 12h2m18 0h2M4 4l2 2m12 12 2 2M4 20l2-2M18 6l2-2"/>',
  reset: '<path d="M4 10a8 8 0 1 1 1 7M4 4v6h6"/>',
  expand: '<path d="M8 3H3v5m13-5h5v5M3 16v5h5m13-5v5h-5"/>',
};
const icon = key => `<svg viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${icons[key]}</svg>`;
const button = (action, label, symbol, text = '') => `<button type="button" data-station3d-action="${action}" aria-label="${label}" title="${label}">${icon(symbol)}${text ? `<span>${text}</span>` : ''}</button>`;

/** One disposable WebGL scene. The caller owns the mount and station selection. */
export function createStation3DViewer(container, station, options={}) {
  const id = `station3d-${++sequence}`, root = document.createElement('section');
  root.className = 'station-3d-viewer';
  root.setAttribute('aria-label', `${station.name} interactive station`);
  root.innerHTML = `<div class="station3d-toolbar">
      <div class="station3d-spots" role="group" aria-label="Viewpoint"></div>
      <select id="${id}-viewpoint" aria-label="Viewpoint" data-station3d-viewpoint></select>
      <div class="station3d-tools">
        <label class="station3d-sun">${icon('sun')}<select aria-label="Lighting" data-light>
          ${Object.entries(SUN).map(([value,{label}])=>`<option value="${value}">${label}</option>`).join('')}
        </select></label>
        ${button('save','Save this view as a PNG','save','Save view')}
        ${button('expand','Expand 3D viewer','expand','Expand')}
      </div>
    </div>
    <div class="station3d-viewport">
      <div class="station3d-modes" role="group" aria-label="Camera control mode"><button type="button" data-station3d-mode="orbit" aria-pressed="true">Orbit</button><button type="button" data-station3d-mode="look" aria-pressed="false">Look around</button></div>
      <div class="station3d-north" aria-label="North reference"><span data-station3d-north aria-hidden="true">↑</span><b>N</b></div>
      <p class="station3d-loading" role="status">Preparing interactive model…</p>
      <div class="station3d-camera-buttons" role="group" aria-label="Camera controls">${button('left', 'Rotate left', 'left')}${button('right', 'Rotate right', 'right')}${button('up', 'Tilt up', 'up')}${button('down', 'Tilt down', 'down')}<span class="station3d-control-divider" aria-hidden="true"></span>${button('zoom-in', 'Zoom in', 'plus')}${button('zoom-out', 'Zoom out', 'minus')}${button('reset', 'Reset to overview', 'reset')}</div>
    </div>
    <div class="station3d-look-positions" hidden><span>Move to another position</span><div><button type="button" data-station3d-action="previous">← Previous spot</button><button type="button" data-station3d-action="next">Next spot →</button></div></div>
    <div class="station3d-caption"><p id="${id}-help" class="station3d-help"></p><p data-station3d-summary></p><p class="station3d-imagery" data-station3d-imagery></p><p class="station3d-context-status" data-station3d-context-status role="status">Loading surrounding terrain and buildings…</p><p class="station3d-context-attribution" data-station3d-context-attribution hidden></p><details class="station3d-sources" data-station3d-sources hidden><summary>Surroundings data</summary><div data-station3d-sources-body></div></details><p class="station3d-announcement" data-station3d-status role="status" aria-live="polite"></p></div>`;
  container.replaceChildren(root);
  const find = selector => root.querySelector(selector), viewport = find('.station3d-viewport'), loading = find('.station3d-loading');
  const help = find('.station3d-help'), status = find('[data-station3d-status]'), select = find('[data-station3d-viewpoint]');
  const imagery = station.imagery || {}, dates = (imagery.acquisitionDates || []).join(', ') || 'capture date unavailable';
  const reducedMotion = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)');
  find('[data-station3d-imagery]').textContent = `Aerial captured ${dates}. ${imagery.widthMeters || 'Unknown'} m across. ${imagery.attribution || imagery.source || ''}`;
  let destroyed = false, released = false, lost = false, frame = null, renderer, controls, model, contextModel, observer, intersection;
  let mode = 'orbit', viewpoints = [], selectedId = 'overview', overviewPristine = true, modelBounds, visible = true, expanded = false, oldOverflow = '';
  let yaw = 0, pitch = 0, drag = null;
  const pointers = new Map(), disposables = new Set(), listeners = [];
  const contextRequest = new AbortController();
  const listen = (target, event, handler, options) => { target.addEventListener(event, handler, options); listeners.push(() => target.removeEventListener(event, handler, options)); };
  const track = resource => { disposables.add(resource); return resource; };
  const disposeTracked = resource => { disposables.delete(resource); resource.dispose?.(); };
  const announce = text => { status.textContent = text; };
  const currentViewport = () => ({ width: Math.max(1, viewport.clientWidth), height: Math.max(1, viewport.clientHeight) });

  function release() {
    if (released) return; released = true;
    if (frame !== null) cancelAnimationFrame(frame); frame = null;
    observer?.disconnect(); intersection?.disconnect();
    contextRequest.abort();
    controls?.dispose(); model?.dispose(); contextModel?.dispose();
    for (const resource of disposables) resource.dispose?.();
    disposables.clear();
    renderer?.renderLists?.dispose(); renderer?.dispose();
  }
  function fallback(message) {
    root.classList.add('station3d-unavailable');
    loading.hidden = false; loading.textContent = message;
    root.querySelectorAll('button,select').forEach(element => { element.disabled = true; });
    renderer?.domElement?.remove();
    help.textContent = 'The aerial and architectural image remain available in the other views.';
    find('[data-station3d-context-status]').textContent = '3D surroundings require a working WebGL viewer.';
    announce('Interactive 3D unavailable. The image views are still available.');
  }
  const sunSelect=find('[data-light]');
  const params=new URLSearchParams(location.search);
  const startSpot=options.spot||params.get('spot')||'overview';
  if(Object.hasOwn(SUN,params.get('light')))sunSelect.value=params.get('light');
  if(options.light&&Object.hasOwn(SUN,options.light))sunSelect.value=options.light;
  function syncAddress(){
    if(options.embedded)return;
    const url=new URL(location.href);
    if(selectedId==='overview')url.searchParams.delete('spot');else url.searchParams.set('spot',selectedId);
    if(sunSelect.value==='daylight')url.searchParams.delete('light');else url.searchParams.set('light',sunSelect.value);
    history.replaceState(null,'',url);
  }
  function addSpot(point){
    const option=new Option(point.label,point.id);
    select.add(option);
    const spot=document.createElement('button');
    spot.type='button';spot.textContent=point.label;spot.dataset.spot=point.id;
    spot.setAttribute('aria-pressed',String(point.id===selectedId));
    find('.station3d-spots').append(spot);
  }
  let scene, camera, ground, lighting;
  function decorateStreets(material,span){
    if(!contextModel || !root.dataset.aerialLoaded || root.dataset.streetDetails) return;
    const trees=contextModel.addStreets(material.map?.image,span);
    root.dataset.streetDetails=String(trees);
    renderer.shadowMap.needsUpdate=true;
    requestRender();
  }
  try {
    renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false, powerPreference: 'low-power' });
    renderer.setPixelRatio(Math.min(globalThis.devicePixelRatio || 1, 2));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.AgXToneMapping; renderer.toneMappingExposure = 1.34;
    renderer.shadowMap.enabled = true; renderer.shadowMap.autoUpdate = false; renderer.shadowMap.needsUpdate = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    scene = new THREE.Scene(); scene.background = new THREE.Color('#dce8ea');

    camera = new THREE.PerspectiveCamera(48, 1, .15, 13000);
    const canvas = renderer.domElement;
    canvas.className = 'station3d-canvas'; canvas.tabIndex = 0;
    canvas.setAttribute('role', 'region'); canvas.setAttribute('aria-label', `${station.name} interactive 3D scene`);
    canvas.setAttribute('aria-describedby', `${id}-help`); canvas.setAttribute('aria-keyshortcuts', 'ArrowLeft ArrowRight ArrowUp ArrowDown + - Home Escape');
    viewport.prepend(canvas);
    model = buildStationModel(station,options); scene.add(model.group);
    lighting = buildLighting(scene,track,matchMedia('(max-width:700px)').matches);
    lighting.apply(sunSelect.value);
    // Fit the station itself in its actual orientation. The short approach
    // tracks can continue out of the frame, especially in portrait mode.
    const {length:L,width:W,deckHeight:H}=model.dimensions;
    modelBounds=new THREE.Box3(new THREE.Vector3(station.id==='makaha'?-16.9:-W/2-1,0,-L/2),new THREE.Vector3(W/2+1,H+4.6,L/2));
    const length = model.dimensions?.length || 70, width = model.dimensions?.width || 18, deck = model.dimensions?.deckHeight || 10;
    viewpoints = (model.viewpoints || []).filter(point => finitePoint(point.position) && finitePoint(point.target));
    if (!viewpoints.some(point => point.id === 'overview')) viewpoints.unshift({ id: 'overview', label: 'Overview', position: [length, length * .7, length], target: [0, deck / 2, 0] });
    if (!viewpoints.some(point => point.id !== 'overview')) viewpoints.push({ id: 'entrance', label: 'Entrance', position: [width * 2, 1.7, length * .65], target: [0, deck * .45, 0] });
    viewpoints.forEach(addSpot);
    find('[data-station3d-summary]').textContent = typeof model.summary === 'string' ? model.summary : `${Math.round(length)} × ${Math.round(width)} m station.`;
    const span = Number.isFinite(imagery.widthMeters) ? clamp(imagery.widthMeters, 100, 3000) : 1000;
    let detailedDepth = span;
    const groundMaterial = track(new THREE.MeshStandardMaterial({ color: '#d5dac7', roughness: 1, metalness: 0 }));
    ground = new THREE.Mesh(track(new THREE.PlaneGeometry(span, span)), groundMaterial);
    ground.rotation.x = -Math.PI / 2; ground.position.y = -.04; ground.receiveShadow = true;
    const anchor = station.proposed || station, center = imagery.center || anchor;
    if ([anchor.lat, anchor.lon, center.lat, center.lon].every(Number.isFinite)) {
      // The exported image is north-up. On this horizontal plane its top edge
      // maps to -Z (north), +X is east, and the model remains at the study pin.
      ground.position.x = (center.lon - anchor.lon) * 111319.49 * Math.cos(anchor.lat * Math.PI / 180);
      ground.position.z = -(center.lat - anchor.lat) * 111319.49;
    }
    const groundCenter = { x: ground.position.x, z: ground.position.z };
    const drapeDetailedGround = () => {
      if (!contextModel) return;
      disposeTracked(ground.geometry);
      ground.geometry = track(createDrapedSurface({ width: span, depth: detailedDepth, centerX: groundCenter.x, centerZ: groundCenter.z, columns: 144, heightAt: contextModel.heightAt, offset: .035 }));
      ground.rotation.set(0, 0, 0); ground.position.set(0, 0, 0);
    };
    scene.add(ground);
    const base = new THREE.Mesh(track(new THREE.PlaneGeometry(span * 3, span * 3)), track(new THREE.MeshStandardMaterial({ color: '#d4ddce', roughness: 1 })));
    base.rotation.x = -Math.PI / 2; base.position.y = -.06; base.receiveShadow = true; scene.add(base);
    controls = new OrbitControls(camera, canvas);
    controls.enableDamping = !reducedMotion?.matches; controls.dampingFactor = .12;
    controls.minDistance = 5; controls.maxDistance = Math.min(600, span * .7);
    controls.minPolarAngle = .08; controls.maxPolarAngle = Math.PI / 2 - .025;
    controls.enablePan = true; controls.screenSpacePanning = false;
    controls.target.set(0, deck * .5, 0);
    controls.addEventListener('change', requestRender);
    const interacted = () => { overviewPristine = false; };
    controls.addEventListener('start', interacted);
    listeners.push(() => controls?.removeEventListener('change', requestRender));
    listeners.push(() => controls?.removeEventListener('start', interacted));
    listen(canvas, 'pointerdown', pointerDown);
    listen(canvas, 'pointermove', pointerMove);
    listen(canvas, 'pointerup', pointerEnd); listen(canvas, 'pointercancel', pointerEnd);
    listen(canvas, 'wheel', event => { if (mode !== 'look') return; event.preventDefault(); zoom(event.deltaY < 0 ? .88 : 1.12); }, { passive: false });
    listen(canvas, 'keydown', keyDown);
    listen(canvas, 'webglcontextlost', event => {
      event.preventDefault(); lost = true;
      if (frame !== null) cancelAnimationFrame(frame); frame = null;
      loading.hidden = false; loading.textContent = 'The 3D graphics context was interrupted. It will resume if the browser restores it; image views remain available.';
    });
    listen(canvas, 'webglcontextrestored', () => { lost = false; loading.hidden = true; renderer.shadowMap.needsUpdate = true; requestRender(); });
    loading.hidden = true;
    setViewpoint(viewpoints.some(point=>point.id===startSpot)?startSpot:'overview');
    listen(sunSelect,'change',()=>{
      lighting.apply(sunSelect.value);renderer.shadowMap.needsUpdate=true;
      syncAddress();requestRender();
    });
    if (imagery.path) {
      const texture = new THREE.TextureLoader().load(imagery.path, loaded => {
        if (destroyed || released) { loaded.dispose(); return; }
        loaded.colorSpace = THREE.SRGBColorSpace;
        loaded.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
        groundMaterial.color.set('#ffffff'); groundMaterial.map = loaded; groundMaterial.needsUpdate = true;
        const imageWidth = loaded.image?.naturalWidth || loaded.image?.width, imageHeight = loaded.image?.naturalHeight || loaded.image?.height;
        if (imageWidth > 0 && imageHeight > 0 && imageWidth !== imageHeight) {
          detailedDepth = span * imageHeight / imageWidth;
          if (contextModel) drapeDetailedGround();
          else { disposeTracked(ground.geometry); ground.geometry = track(new THREE.PlaneGeometry(span, detailedDepth)); }
        }
        root.dataset.aerialLoaded = 'true'; decorateStreets(groundMaterial,span); requestRender();
      }, undefined, () => {
        if (destroyed || released) return;
        root.dataset.aerialLoaded = 'false'; decorateStreets(groundMaterial,span);
        find('[data-station3d-imagery]').textContent += ' Detailed aerial texture could not load.';
        requestRender();
      });
      track(texture);
    }
    fetch(`data/station-context/${encodeURIComponent(station.id)}.json?v=3.15.0`, { signal: contextRequest.signal })
      .then(response => { if (!response.ok) throw new Error('Neighborhood data unavailable'); return response.json(); })
      .then(data => {
        if (destroyed || released) return;
        contextModel = buildStationContext(data, model.dimensions);
        scene.add(contextModel.group); base.visible = false;
        renderer.shadowMap.needsUpdate=true;
        drapeDetailedGround();
        decorateStreets(groundMaterial,span);
        if (overviewPristine && mode === 'orbit') fitOverview();
        controls.maxDistance = Math.max(1800, contextModel.span * .38);
        const point = contextModel.neighborhoodView;
        viewpoints.push(point);
        addSpot(point);
        if(startSpot===point.id && overviewPristine)setViewpoint(point.id);
        root.dataset.mappedStationOverlap=String(contextModel.overlapCount>0);
        const contextStatus = find('[data-station3d-context-status]');
        if (station.id === 'sky10055') { const note = document.createElement('p'); note.className = 'imagery-warning'; note.textContent = 'The stadium aerial and building data predate the 2026 dismantling.'; contextStatus.after(note); }
        if (contextModel.overlapCount) { const note = document.createElement('p'); note.className = 'imagery-warning'; note.textContent = 'Overlapping buildings appear translucent at the station. Choose Neighborhood to see the full footprints.'; contextStatus.after(note); }
        contextStatus.textContent = `${contextModel.buildingCount.toLocaleString()} mapped building footprints · ${contextModel.roadCount.toLocaleString()} street sections · ${Math.round(contextModel.span / 1000)} km terrain context. Choose Neighborhood for a wider view.`;
        root.dataset.contextLoaded = 'true';
        const attribution = find('[data-station3d-context-attribution]');
        attribution.textContent = 'Surroundings: Honolulu / HoLIS buildings and streets · Mapzen terrain · Esri imagery · USGS / Hawaii coastline.';
        attribution.hidden = false;
        const sources = find('[data-station3d-sources-body]');
        const addNote = text => { const p = document.createElement('p'); p.textContent = text; sources.append(p); };
        addNote('The local aerial guides tree placement. Façades, landscaping and vehicles are drawn for scale.');
        for (const source of data.sources || []) {
          const label = typeof source === 'string' ? source : source.name || source.title || source.source || 'Public map source';
          const p = document.createElement('p');
          if (typeof source === 'object' && /^https?:\/\//.test(source.url || '')) {
            const link = document.createElement('a'); link.href = source.url; link.textContent = label; link.target = '_blank'; link.rel = 'noopener noreferrer'; p.append(link);
          } else p.textContent = label;
          sources.append(p);
          if (source.attribution) addNote(source.attribution);
          if (source.details) addNote(source.details.replace(' Retrieval and service edit dates do not date each building.', '').replace(' Individual source-image dates vary; date below is retrieval, not photography date.', ' Mixed source-image dates.').replace('; general background geography, not a legal or survey boundary.', '.'));
          if (source.retrievedAt) addNote(`Retrieved ${source.retrievedAt.slice(0, 10)}.`);
        }
        if (data.statistics?.estimatedHeightCount) addNote(`${data.statistics.estimatedHeightCount.toLocaleString()} buildings have estimated heights.`);
        if (data.fetchedAt) addNote(`Map data retrieved ${data.fetchedAt}.`);
        find('[data-station3d-sources]').hidden = false;
        if (data.imagery?.path) {
          const contextTexture = new THREE.TextureLoader().load(data.imagery.path, loaded => {
            if (destroyed || released) { loaded.dispose(); return; }
            loaded.colorSpace = THREE.SRGBColorSpace;
            loaded.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
            contextModel.terrainMaterial.color.set('#ffffff'); contextModel.terrainMaterial.map = loaded; contextModel.terrainMaterial.needsUpdate = true;
            root.dataset.contextAerialLoaded = 'true'; requestRender();
          }, undefined, () => {
            if (destroyed || released) return;
            root.dataset.contextAerialLoaded = 'false';
            addNote('Wider aerial unavailable; surrounding terrain and buildings remain visible in neutral colors.'); requestRender();
          });
          track(contextTexture);
        }
        requestRender();
      }).catch(error => {
        if (destroyed || released || error.name === 'AbortError') return;
        root.dataset.contextLoaded = 'false';
        find('[data-station3d-context-status]').textContent = 'Surrounding map data could not load. The station and available aerial remain usable.';
      });
    observer = new ResizeObserver(resize); observer.observe(viewport);
    if (globalThis.IntersectionObserver) {
      intersection = new IntersectionObserver(entries => { visible = entries[0]?.isIntersecting !== false; if (visible) requestRender(); });
      intersection.observe(viewport);
    }
    listen(document, 'visibilitychange', () => { if (document.hidden && frame !== null) { cancelAnimationFrame(frame); frame = null; } else requestRender(); });
    listen(document, 'fullscreenchange', () => { updateExpandedLabel(); resize(); });
    listen(document, 'keydown', event => {
      if (!expanded) return;
      if (event.key === 'Escape') { setExpanded(false); event.preventDefault(); return; }
      if (event.key !== 'Tab') return;
      const focusable = [...root.querySelectorAll('button:not([disabled]),select:not([disabled]),canvas[tabindex="0"]')].filter(element => element.getClientRects().length);
      const first = focusable[0], last = focusable.at(-1), active = document.activeElement;
      if (event.shiftKey && (active === first || !root.contains(active))) { event.preventDefault(); last?.focus(); }
      else if (!event.shiftKey && (active === last || !root.contains(active))) { event.preventDefault(); first?.focus(); }
    });
    listen(root, 'click', event => {
      const spot=event.target.closest('[data-spot]');
      if(spot){setViewpoint(spot.dataset.spot);return;}
      const modeButton = event.target.closest('[data-station3d-mode]');
      if (modeButton) { setMode(modeButton.dataset.station3dMode); return; }
      const action = event.target.closest('[data-station3d-action]')?.dataset.station3dAction;
      if (action) perform(action);
    });
    listen(select, 'change', () => setViewpoint(select.value));
    if (reducedMotion?.addEventListener) listen(reducedMotion, 'change', () => { controls.enableDamping = !reducedMotion.matches; requestRender(); });
    resize();
  } catch (error) {
    lost = true;
    release(); fallback('Interactive 3D could not start in this browser. Try a browser with WebGL enabled, or use the aerial and architectural image views.');
  }

  function requestRender() {
    if (destroyed || released || lost || !visible || document.hidden || frame !== null || !renderer) return;
    frame = requestAnimationFrame(() => {
      frame = null;
      if (destroyed || released || lost) return;
      if (mode === 'orbit') controls?.update();
      if (contextModel) camera.position.y = Math.max(camera.position.y, contextModel.heightAt(camera.position.x, camera.position.z) + 1.3);
      const forward = camera.getWorldDirection(new THREE.Vector3());
      find('[data-station3d-north]').style.transform = `rotate(${-Math.atan2(forward.x, -forward.z)}rad)`;
      renderer.render(scene, camera);
    });
  }
  function resize() {
    if (destroyed || released || !renderer || lost || !camera) return;
    const { width, height } = currentViewport();
    camera.aspect = width / height; camera.updateProjectionMatrix(); renderer.setSize(width, height, false);
    if (overviewPristine && mode === 'orbit') fitOverview();
    requestRender();
  }
  function fitOverview() {
    const point = viewpoints.find(item => item.id === 'overview');
    if (!point || !modelBounds || modelBounds.isEmpty()) return;
    const target = vector(point.target);
    const fitPosition = position => {
      const base = vector(position).sub(target), back = base.clone().normalize();
      camera.position.copy(target).add(base); camera.lookAt(target);
      const right = new THREE.Vector3(1, 0, 0).applyQuaternion(camera.quaternion), up = new THREE.Vector3(0, 1, 0).applyQuaternion(camera.quaternion);
      const tanVertical = Math.tan(camera.fov * Math.PI / 360), tanHorizontal = tanVertical * camera.aspect;
      let distance = 2;
      // Fit the long station envelope in this camera basis, including portrait screens.
      for (const x of [modelBounds.min.x, modelBounds.max.x]) for (const y of [modelBounds.min.y, modelBounds.max.y]) for (const z of [modelBounds.min.z, modelBounds.max.z]) {
        const corner = new THREE.Vector3(x, y, z).applyQuaternion(model.group.quaternion).sub(target), depth = corner.dot(back);
        distance = Math.max(distance, depth + 1.12 * Math.abs(corner.dot(right)) / tanHorizontal, depth + 1.12 * Math.abs(corner.dot(up)) / tanVertical);
      }
      return target.clone().addScaledVector(back, distance).toArray();
    };
    let position = fitPosition(point.position);
    if (contextModel) {
      const { width, length, deckHeight } = model.dimensions;
      const samples = [[0, deckHeight + 2, 0]];
      for (const x of [-width * .4, width * .4]) for (const z of [-length * .34, length * .34]) {
        samples.push(new THREE.Vector3(x, deckHeight + 2, z).applyQuaternion(model.group.quaternion).toArray());
      }
      const overview = contextModel.chooseOverview({ position, target: point.target, samples, fit: fitPosition });
      position = overview.position;
      root.dataset.overviewAdjusted = String(overview.adjusted);
      root.dataset.overviewVisibleSamples = String(overview.visible);
      root.dataset.mappedStationOverlap = String(!!contextModel.overlapCount);
      root.dataset.overviewOverhead = String(Boolean(overview.overhead));
    }
    const distance = vector(position).distanceTo(target);
    controls.maxDistance = Math.max(controls.maxDistance, distance * 1.5);
    camera.position.copy(vector(position)); controls.target.copy(target); camera.lookAt(target); controls.update();
  }
  function updateHelp() {
    root.dataset.cameraMode = mode;
    root.querySelectorAll('[data-station3d-mode]').forEach(button => button.setAttribute('aria-pressed', String(button.dataset.station3dMode === mode)));
    find('.station3d-look-positions').hidden = mode !== 'look';
    help.textContent = mode === 'orbit'
      ? 'Drag to orbit, scroll or pinch to zoom, and right-drag to pan. Use the arrow keys to rotate and Home to reset.'
      : 'Drag to look around in 360°. Scroll or pinch to zoom. Use the arrow keys to turn and Home to reset.';
    for (const [action, orbitLabel, lookLabel] of [['left', 'Rotate left', 'Look left'], ['right', 'Rotate right', 'Look right'], ['up', 'Tilt up', 'Look up'], ['down', 'Tilt down', 'Look down']]) {
      const element = find(`[data-station3d-action="${action}"]`), label = mode === 'orbit' ? orbitLabel : lookLabel;
      element.setAttribute('aria-label', label); element.title = label;
    }
    for(const b of root.querySelectorAll('[data-spot]'))b.setAttribute('aria-pressed',String(b.dataset.spot===selectedId));
  }
  function syncLook() {
    const direction = camera.getWorldDirection(new THREE.Vector3());
    yaw = Math.atan2(direction.x, -direction.z); pitch = Math.asin(clamp(direction.y, -1, 1));
  }
  function updateLook() {
    pitch = clamp(pitch, -Math.PI * .46, Math.PI * .46);
    camera.lookAt(camera.position.clone().add(new THREE.Vector3(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), -Math.cos(yaw) * Math.cos(pitch))));
    requestRender();
  }
  function setMode(next, preserve = false) {
    if (!controls || destroyed) return;
    mode = next === 'look' ? 'look' : 'orbit'; controls.enabled = mode === 'orbit';
    overviewPristine = false;
    pointers.clear(); drag = null;
    if (mode === 'look' && ['overview', 'neighborhood'].includes(selectedId) && !preserve) { setViewpoint(viewpoints.find(point => !['overview', 'neighborhood'].includes(point.id)).id); return; }
    if (mode === 'look') syncLook();
    else { controls.target.copy(vector(viewpoints.find(point => point.id === selectedId)?.target || [0, 5, 0])); controls.update(); }
    updateHelp(); requestRender();
  }
  function setViewpoint(pointId) {
    const point = viewpoints.find(item => item.id === pointId); if (!point || !camera) return;
    selectedId = point.id; select.value = point.id; overviewPristine = point.id === 'overview';
    if(contextModel?.overlapCount){
      contextModel.showOverlaps(selectedId==='neighborhood');renderer.shadowMap.needsUpdate=true;
    }
    syncAddress();
    // Street and platform positions use free look; overview and neighborhood use orbit.
    mode = point.id === 'overview' || point.mode === 'orbit' ? 'orbit' : 'look'; controls.enabled = mode === 'orbit';
    controls.enableDamping = false; controls.update();
    camera.position.copy(vector(point.position)); camera.fov = mode === 'look' ? (point.id==='platform'?63:67) : 44; camera.updateProjectionMatrix();
    controls.target.copy(vector(point.target)); camera.lookAt(controls.target);
    if (mode === 'orbit') {
      const { width, height } = currentViewport(); camera.aspect = width / height; camera.updateProjectionMatrix(); if (point.id === 'overview') fitOverview();
    }
    controls.enableDamping = !reducedMotion?.matches; syncLook(); updateHelp();
    announce(`${point.label} viewpoint. ${mode === 'look' ? 'Look around in 360 degrees or choose another position.' : 'Drag or use the buttons to orbit.'}`);
    requestRender();
  }
  function rotate(horizontal, vertical) {
    overviewPristine = false;
    if (mode === 'look') { yaw += horizontal; pitch += vertical; updateLook(); return; }
    const offset = camera.position.clone().sub(controls.target), sphere = new THREE.Spherical().setFromVector3(offset);
    sphere.theta += horizontal; sphere.phi = clamp(sphere.phi - vertical, controls.minPolarAngle, controls.maxPolarAngle);
    camera.position.copy(controls.target).add(new THREE.Vector3().setFromSpherical(sphere)); controls.update(); requestRender();
  }
  function zoom(factor) {
    overviewPristine = false;
    if (mode === 'look') { camera.fov = clamp(camera.fov * factor, 35, 95); camera.updateProjectionMatrix(); }
    else { const offset = camera.position.clone().sub(controls.target); offset.setLength(clamp(offset.length() * factor, controls.minDistance, controls.maxDistance)); camera.position.copy(controls.target).add(offset); controls.update(); }
    requestRender();
  }
  function changeSpot(direction) {
    const spots = viewpoints.filter(point => !['overview', 'neighborhood'].includes(point.id));
    const index = spots.findIndex(point => point.id === selectedId);
    setViewpoint(spots[(index + direction + spots.length) % spots.length].id);
  }
  function saveView() {
    if(!renderer||released||lost)return;
    const canvas=renderer.domElement,ratio=renderer.getPixelRatio(),size=renderer.getSize(new THREE.Vector2());
    const label=station.id+'-'+selectedId+'-'+sunSelect.value;
    try {
      const maxEdge=Math.max(size.x,size.y);
      const scale=Math.min(3,2560/maxEdge);
      renderer.setPixelRatio(scale);
      renderer.render(scene,camera);
      // Copy the freshly rendered frame before WebGL discards its drawing buffer.
      const output=document.createElement('canvas');
      output.width=canvas.width;output.height=canvas.height;
      const ctx=output.getContext('2d');
      ctx.drawImage(canvas,0,0);
      const credit='Oʻahu Flow Lab  ·  '+station.name+'   /   Honolulu HoLIS   ·   Mapzen   ·   Esri, Vantor, Earthstar Geographics, GIS User Community';
      const font=Math.max(11,Math.min(18,output.width/68));
      ctx.font='500 '+font+'px system-ui';
      ctx.fillStyle='rgba(9,29,29,.78)';ctx.fillRect(0,output.height-font*2.35,output.width,font*2.35);
      ctx.fillStyle='#fff';ctx.fillText(credit,font,output.height-font*.8,output.width-2*font);
      output.toBlob(blob=>{
        if(!blob){announce('Could not save the image.');return;}
        const link=document.createElement('a');
        link.href=URL.createObjectURL(blob);link.download=label+'.png';link.click();
        setTimeout(()=>URL.revokeObjectURL(link.href),30000);
        announce('Image saved.');
      },'image/png');
    }catch{announce('Could not save the image.');}
    finally{renderer.setPixelRatio(ratio);requestRender();}
  }
  function perform(action) {
    if (!camera || destroyed) return;
    const step = Math.PI / 12;
    if (action === 'left') rotate(-step, 0);
    else if (action === 'right') rotate(step, 0);
    else if (action === 'up') rotate(0, step / 2);
    else if (action === 'down') rotate(0, -step / 2);
    else if (action === 'zoom-in') zoom(.8);
    else if (action === 'zoom-out') zoom(1.25);
    else if (action === 'save') saveView();
    else if (action === 'reset') setViewpoint('overview');
    else if (action === 'previous') changeSpot(-1);
    else if (action === 'next') changeSpot(1);
    else if (action === 'expand') toggleExpanded();
  }
  function keyDown(event) {
    const action = { ArrowLeft: 'left', ArrowRight: 'right', ArrowUp: 'up', ArrowDown: 'down', '+': 'zoom-in', '=': 'zoom-in', '-': 'zoom-out', '_': 'zoom-out', Home: 'reset' }[event.key];
    if (action) { event.preventDefault(); perform(action); }
  }
  function pointerDown(event) {
    renderer.domElement.focus({ preventScroll: true });
    if (mode !== 'look' || event.button > 0) return;
    pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
    renderer.domElement.setPointerCapture(event.pointerId);
    drag = pointers.size === 2 ? { distance: pointerDistance() } : { x: event.clientX, y: event.clientY };
  }
  function pointerDistance() { const [a, b] = [...pointers.values()]; return a && b ? Math.hypot(a.x - b.x, a.y - b.y) : 0; }
  function pointerMove(event) {
    if (mode !== 'look' || !pointers.has(event.pointerId)) return;
    pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
    if (pointers.size === 2) {
      const distance = pointerDistance(); if (drag?.distance && distance) zoom(drag.distance / distance); drag = { distance };
    } else if (pointers.size === 1) {
      if (drag && Number.isFinite(drag.x)) { yaw -= (event.clientX - drag.x) * .005; pitch += (event.clientY - drag.y) * .005; updateLook(); }
      drag = { x: event.clientX, y: event.clientY };
    }
  }
  function pointerEnd(event) {
    pointers.delete(event.pointerId); drag = pointers.size === 1 ? { ...pointers.values().next().value } : null;
    if (renderer.domElement.hasPointerCapture(event.pointerId)) renderer.domElement.releasePointerCapture(event.pointerId);
  }
  function updateExpandedLabel() {
    const isExpanded = expanded || document.fullscreenElement === root, element = find('[data-station3d-action="expand"]');
    element.setAttribute('aria-label', isExpanded ? 'Exit expanded viewer' : 'Expand 3D viewer'); element.title = element.getAttribute('aria-label');
    element.querySelector('span').textContent = isExpanded ? 'Close' : 'Expand'; element.setAttribute('aria-pressed', String(isExpanded));
  }
  function setExpanded(value) {
    if (value === expanded) return;
    expanded = value; root.classList.toggle('is-expanded', expanded);
    if (expanded) { oldOverflow = document.body.style.overflow; document.body.style.overflow = 'hidden'; }
    else document.body.style.overflow = oldOverflow;
    updateExpandedLabel(); resize();
  }
  async function toggleExpanded() {
    if (document.fullscreenElement === root) { await document.exitFullscreen?.(); return; }
    if (expanded) { setExpanded(false); return; }
    if (root.requestFullscreen) {
      try { await root.requestFullscreen(); if (destroyed && document.fullscreenElement === root) await document.exitFullscreen?.(); return; } catch { /* CSS expansion also works on browsers without fullscreen. */ }
    }
    if (!destroyed) setExpanded(true);
  }
  let previewAngle=0;
  return {
    preview(id,t){
      if(!options.embedded||!renderer||released)return;
      const view=id==='atlas'?'overview':'platform';
      if(selectedId!==view){setViewpoint(view);previewAngle=0}
      const angle=reducedMotion?.matches?0:view==='overview'?t*.095:Math.sin(t*.5)*.14;
      if(angle!==previewAngle){rotate(angle-previewAngle,0);previewAngle=angle}
      this.animate(view==='overview'?Math.min(0,t-4):Math.max(0,t-1)*2,'golden',t);
    },
    animate(secondsFromCall,light,elapsed=secondsFromCall){
      if(!model||!options.embedded||!renderer||released)return;
      if(Object.hasOwn(SUN,light)&&light!==sunSelect.value){
        sunSelect.value=light;lighting.apply(light);renderer.shadowMap.needsUpdate=true;
      }
      const train=model.group.getObjectByName('train');
      if(train){
        const offset=Math.min(26,Math.abs(secondsFromCall));
        train.position.z=-Math.sign(secondsFromCall)*.42*offset*offset;
        train.visible=offset<25;
      }
      const bus=model.group.getObjectByName('transfer-bus');
      if(bus){
        const t=((elapsed+42)%84+84)%84-42;
        const delta=Math.max(0,Math.abs(t)-11);
        bus.position.z=4.64-Math.sign(t)*delta*delta*.15;bus.visible=delta<21;
      }
      const walker=model.group.getObjectByName('walker');
      if(walker){
        const f=((elapsed+9)%18+18)%18;
        walker.position.z=-model.dimensions.length/2+2.1+Math.min(f,18-f)*.86;
        const ease=t=>clamp(t,0,1);
        walker.rotation.y=Math.PI*(ease(f/.42)-ease((f-9)/.42));
        const swing=Math.sin(f*1.56*Math.PI)*.31;
        for(const suffix of ['L','R']){
          const sign=suffix==='L'?1:-1;
          walker.getObjectByName('leg'+suffix).rotation.x=sign*swing;
          walker.getObjectByName('arm'+suffix).rotation.x=-sign*swing*.83;
        }
        walker.position.y=.205-.026*Math.abs(swing/.31);
      }
      requestRender();
    },
    resize,
    destroy() {
      if (destroyed) return; destroyed = true;
      if (expanded) { document.body.style.overflow = oldOverflow; expanded = false; }
      if (document.fullscreenElement === root) document.exitFullscreen?.().catch(() => {});
      for (const remove of listeners) remove(); listeners.length = 0;
      release(); renderer?.forceContextLoss?.(); root.remove();
    },
  };
}
