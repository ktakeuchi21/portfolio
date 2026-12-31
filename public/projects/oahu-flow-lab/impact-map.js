// Local UTM display geometry is rounded to metres. Measurements come from
// the unsimplified audit geometries rather than the display paths.
export function createImpactMap(root, D, go) {
  const $ = (id) => root.querySelector('#env-' + id),
    entries = Object.entries;
  const opts = (k, t) => `<option value="${k}">${t}</option>`;
  const stations = { ...D.oldStations, ...D.pins };
  const tabs = { network: D.presets, rail: D.rail, pins: D.pins, other: D.other };
  let tab,
    key,
    density = [],
    baseReady = false,
    alive = true;
  const shade = new Image();
  shade.src = new URL('./data/island-shade.webp', import.meta.url);
  const canvas = $('map'),
    ctx = canvas.getContext('2d'),
    paths = {},
    colors = {
      coast: '#345ea3',
      marine: '#278ca5',
      federal: '#867084',
      density: '#935456',
      parks2: '#669445',
      wet: '#7f63aa',
      critical: '#a475ac',
      flood: '#5e86c0',
      dhhl: '#997052',
      ag: '#a48b3b',
      conserve: '#82924e',
      citypark: '#6c9d41',
      sma: '#6988a4',
      water: '#388dbc',
      farm: '#b18137',
      habitat: '#ac7698',
      none: '#d8e5e3',
    };
  const layerNames = {
    ...D.zones,
    density: 'Residential buildings',
    parks2: 'State parks & reserves',
    coast: 'Coastal storm +3.2 ft',
    critical: 'Critical habitat',
    dhhl: 'Hawaiian home lands',
    farm: 'Agricultural lands',
    flood: 'Flood hazard',
    habitat: 'Coral & seagrass',
    federal: 'Federal zoning',
    sma: 'Coastal planning area',
    none: 'No overlay',
  };
  const sty = {
    a: '#bc4616',
    b: '#007668',
    same: '#344c49',
    now: '#586e85',
    muted: '#7d938d',
    bus: '#216997',
    ferry: '#5a4aa5',
    road: '#a55317',
  };
  const files = new Map();
  function read(key) {
    if (!files.has(key))
      files.set(
        key,
        fetch(new URL(`./data/impact-${key}.json?v=5.8.0`, import.meta.url))
          .then((r) => {
            if (!r.ok) throw Error('Map unavailable');
            return r.json();
          })
          .catch((error) => {
            files.delete(key);
            throw error;
          }),
      );
    return files.get(key);
  }
  async function loadOverlay() {
    const choice = $('layer').value;
    $('map-status').textContent = 'Loading map…';
    try {
      const base = await read('base');
      if (!alive) return;
      if (!baseReady) {
        for (const [name, path] of entries(base))
          if (name === 'density') density = path;
          else paths[name] = new Path2D(path);
        baseReady = true;
        draw();
      }
      if (!['none', 'density'].includes(choice) && !paths[choice])
        paths[choice] = new Path2D(await read(choice));
      if (choice === $('layer').value && alive) {
        $('map-status').textContent = '';
        draw();
      }
    } catch {
      if (choice === $('layer').value && alive)
        $('map-status').textContent = 'Map layer unavailable. Select again to retry.';
    }
  }
  let W = 0,
    H = 0,
    x0 = 0,
    y0 = 0,
    scale = 0,
    fitScale = 0,
    active = [],
    bounds = [],
    hitlist = [],
    dots = [],
    txt = [],
    drag = null,
    raf = 0;
  function setupMap() {
    active = [];
    bounds = [];
    dots = [];
    txt = [];
    const l = tabs[tab][key];
    const add = (v, c, k, w = 3, fit = true) => {
      active.push({ v, c, k, w });
      if (fit) bounds.push(...v);
    };
    const dot = (p, k, mark = false) => dots.push({ p, k, mark });
    let list = [];
    if (tab === 'network') {
      for (const [k, leg] of entries(D.rail)) {
        if (l.edits.includes(k) || l.skip.includes(k)) add(leg.line, 'a', k, 3.1);
        else add(leg.line, 'same', k, 2.55);
      }
      l.edits.forEach((k) => add(D.rail[k].alt, 'b', k, 3.3));
      list = [
        ...(key === 'original' ? [] : [['ori', 'Original only']]),
        ...(l.edits.length ? [['', 'Revised']] : []),
        ['same', key === 'original' ? 'Proposed rail' : 'Unchanged'],
        ['op', 'Operating Skyline'],
      ];
      const served = new Set(
        entries(D.rail)
          .filter(([id]) => !l.skip.includes(id))
          .flatMap(([, row]) => row.ends),
      );
      for (const [k, d] of entries(D.pins)) if (served.has(k)) dot(d.pos, k);
      for (const route of l.remove)
        if (D.other[route]?.mode === 'ferry') for (const v of D.other[route].line) add(v, 'a', null, 2);
    } else if (tab === 'rail') {
      add(l.line, 'a', key, 3.7);
      if (l.alt) add(l.alt, 'b', key, 4);
      for (const i of l.ends) {
        dot(stations[i].pos, i, true);
        txt.push([stations[i].name.split(' ·')[0], stations[i].pos]);
      }
      list = [['ori', 'As drawn'], ...(l.alt ? [['', 'Corridor test']] : []), ['dot', 'Station']];
    } else if (tab === 'pins') {
      const [x, y] = l.pos;
      bounds = [
        [x - 300, y - 300],
        [x + 300, y + 300],
      ];
      for (const [k, v] of entries(D.rail)) if (v.ends.includes(key)) add(v.line, 'a', k, 2.6, false);
      for (const k of ['iroquoisFerry', 'ewaHonoluluFerry'])
        for (const v of D.other[k].line)
          if (v.some(([r, s]) => Math.hypot(x - r, y - s) < 3)) add(v, 'ferry', null, 2.5, false);
      dot(l.pos, key, true);
      txt.push([l.name.split(' ·')[0], l.pos]);
      list = [
        ['dot', 'Station pin'],
        ['', 'Rings at 25, 50 & 100 m'],
      ];
    } else {
      for (const v of l.line) add(v, l.mode, key, 3.5);
      for (const p of l.stops || []) dot(p, null, l.mode === 'ferry');
      list = [
        ['', l.mode === 'road' ? 'Road option' : l.mode === 'bus' ? 'Bus service' : 'Ferry path', sty[l.mode]],
        ...(l.n ? [['dot', l.mode === 'bus' ? 'Stops' : 'Landings']] : []),
      ];
    }
    $('legend').innerHTML =
      list
        .map(
          ([c, n, col]) =>
            `<span><em class="${c}" ${col ? 'style="border-color:' + col + '"' : ''}></em>${n}</span>`,
        )
        .join('') + '<span style="margin-left:auto">Drag to pan</span>';
    resize(true);
  }
  function resize(reset = false) {
    const box = canvas.getBoundingClientRect();
    if (!box.width || !box.height) return;
    const dpr = Math.min(devicePixelRatio, 2);
    if (W !== box.width || H !== box.height || canvas.width !== Math.round(box.width * dpr)) {
      W = box.width;
      H = box.height;
      canvas.width = Math.round(W * dpr);
      canvas.height = Math.round(H * dpr);
      reset = true;
    }
    if (reset && bounds.length) {
      const u = bounds.map((q) => q[0]),
        v = bounds.map((q) => q[1]);
      const lo = Math.min(...u),
        hi = Math.max(...u),
        north = Math.min(...v),
        south = Math.max(...v);
      fitScale = Math.min(
        (W - (tab === 'network' ? 40 : 72)) / Math.max(450, hi - lo),
        (H - (tab === 'network' ? 88 : 111)) / Math.max(470, south - north),
      );
      scale = fitScale;
      x0 = (lo + hi) / 2;
      y0 = (north + south) / 2 - (tab === 'network' ? 9 : 12) / scale;
    }
    draw();
  }
  function screen(p) {
    return [(p[0] - x0) * scale + W / 2, (p[1] - y0) * scale + H / 2];
  }
  function project(p) {
    return [(p[0] - W / 2) / scale + x0, (p[1] - H / 2) / scale + y0];
  }
  function draw() {
    if (alive && !raf) raf = requestAnimationFrame(paint);
  }
  function paint() {
    raf = 0;
    if (!W || !scale || !baseReady || !alive) return;
    const dpr = canvas.width / W;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = '#d8ebf0';
    ctx.fillRect(0, 0, W, H);
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    ctx.save();
    ctx.translate(W / 2, H / 2);
    ctx.scale(scale, scale);
    ctx.translate(-x0, -y0);
    ctx.fillStyle = '#f4f4e9';
    ctx.fill(paths.land, 'evenodd');
    if (shade.complete && shade.naturalWidth) {
      ctx.save();
      ctx.clip(paths.land, 'evenodd');
      const [a, b, c] = D.corners;
      ctx.transform(
        (b[0] - a[0]) / shade.width,
        (b[1] - a[1]) / shade.width,
        (c[0] - a[0]) / shade.height,
        (c[1] - a[1]) / shade.height,
        a[0],
        a[1],
      );
      ctx.globalAlpha = scale > 0.1 ? 0.08 : 0.23;
      ctx.drawImage(shade, 0, 0);
      ctx.restore();
    }
    ctx.lineWidth = 1 / scale;
    ctx.strokeStyle = '#96b8b8';
    ctx.stroke(paths.land);
    const layer = $('layer').value;
    if (paths[layer]) {
      ctx.save();
      ctx.globalAlpha = 0.38;
      ctx.fillStyle = colors[layer];
      ctx.fill(paths[layer], 'evenodd');
      ctx.globalAlpha = 0.75;
      ctx.strokeStyle = colors[layer];
      ctx.lineWidth = 0.7 / scale;
      ctx.stroke(paths[layer]);
      ctx.restore();
    }
    if (layer === 'density') {
      const col = ['#be80754f', '#af5f5480', '#8f39349e'];
      for (const [x, y, n] of density) {
        if (Math.abs(x - x0) > W / scale / 2 + 200 || Math.abs(y - y0) > H / scale / 2 + 200) continue;
        ctx.fillStyle = col[n];
        ctx.fillRect(x, y, 196, 196);
      }
    }
    if (
      scale > 0.09 &&
      (tab === 'pins' || tab === 'rail') &&
      !['iroquois-terminal', 'hickam-terminal'].includes(key)
    ) {
      ctx.strokeStyle = '#a2ada768';
      ctx.lineWidth = 2.6 / scale;
      ctx.stroke(paths.streets);
      ctx.strokeStyle = '#fff';
      ctx.lineWidth = 1.45 / scale;
      ctx.stroke(paths.streets);
    }
    ctx.strokeStyle = '#ffffffb5';
    ctx.lineWidth = (scale > 0.05 ? 2.2 : 1) / scale;
    if (scale > 0.012) ctx.stroke(paths.minor);
    ctx.strokeStyle = '#ffffffd9';
    ctx.lineWidth = (scale > 0.045 ? 3 : 1.25) / scale;
    ctx.stroke(paths.road);
    ctx.strokeStyle = '#85979496';
    ctx.lineWidth = (scale > 0.02 ? 0.93 : 0.47) / scale;
    ctx.stroke(paths.road);
    ctx.restore();
    hitlist = [];
    function stroke(v, c, w, k) {
      const points = v.map(screen);
      const line = new Path2D();
      for (const [i, [x, y]] of points.entries())
        if (!i) line.moveTo(x, y);
        else line.lineTo(x, y);
      ctx.save();
      if (c === 'a') ctx.setLineDash([6, 5]);
      if (c !== 'muted') {
        ctx.lineWidth = w + 2;
        ctx.strokeStyle = '#ffffffd4';
        ctx.stroke(line);
      }
      ctx.strokeStyle = sty[c];
      ctx.lineWidth = w;
      ctx.stroke(line);
      ctx.restore();
      if (k) hitlist.push({ line, k });
    }
    if (tab !== 'network') for (const v of Object.values(D.rail)) stroke(v.line, 'muted', 1.05);
    D.old.forEach((v) => stroke(v, 'now', 2.35));
    for (const { v, c, w, k } of active) stroke(v, c, w, k);
    function circ(x, y, r, fill, outline, lw) {
      ctx.beginPath();
      ctx.arc(x, y, r, 0, 2 * Math.PI);
      ctx.fillStyle = fill;
      ctx.fill();
      ctx.strokeStyle = outline;
      ctx.lineWidth = lw;
      ctx.stroke();
    }
    if (tab === 'pins') {
      const [x, y] = screen(D.pins[key].pos);
      for (const r of [100, 50, 25]) circ(x, y, r * scale, '#148c7420', '#1f796a', 1.1);
    }
    for (const d of dots) {
      const [x, y] = screen(d.p);
      circ(
        x,
        y,
        d.mark ? 5 : tab === 'other' ? 2.7 : 2.6,
        '#fff',
        d.mark ? sty.b : sty.same,
        d.mark ? 2.2 : 1.5,
      );
    }
    const boxes = [
      [4, 4, $('layer').parentElement.offsetWidth + 20, 52],
      [W - 60, 5, W - 3, 130],
      [0, H - 45, 145, H],
    ];
    function label(t, p, sel = false) {
      const [x, y] = screen(p);
      if (x < -5 || x > W + 5 || y < -5 || y > H + 5) return;
      ctx.font = (sel ? '650 13' : '550 11.5') + 'px -apple-system,BlinkMacSystemFont,sans-serif';
      const w = ctx.measureText(t).width + 10;
      for (const [dx, dy] of [
        [-w / 2, -30],
        [-w / 2, 10],
        [10, -9],
        [-w - 10, -9],
        [-w / 2, 27],
      ]) {
        const X = Math.min(W - w - 4, Math.max(x + dx, 4)),
          Y = y + dy;
        if (Y < 3 || Y > H - 20) continue;
        if (boxes.some(([left, top, right, bottom]) => X < right && X + w > left && Y < bottom && Y + 19 > top))
          continue;
        ctx.strokeStyle = '#fcfdf9';
        ctx.lineWidth = 3.8;
        ctx.strokeText(t, X + 5, Y + 14);
        ctx.fillStyle = sel ? '#163c35' : '#445f55';
        ctx.fillText(t, X + 5, Y + 14);
        boxes.push([X - 3, Y - 3, X + w + 3, Y + 22]);
        return;
      }
    }
    for (const a of txt) label(a[0], a[1], true);
    if (tab !== 'pins')
      for (const [t, p] of entries(D.cities))
        if (
          (W > 480 ||
            ![
              'Lāʻie',
              'Hauʻula',
              'Waimea',
              'Nānākuli',
              'Pearl City',
              'ʻEwa Beach',
              'Waiʻanae',
              'Mililani',
              'Kāneʻohe',
            ].includes(t)) &&
          !txt.some(([name]) => name.includes(t))
        )
          label(t, p);
    const size =
        [1, 2, 5, 10, 20, 50, 100, 200, 500, 1000, 2000, 5000, 10000, 20000]
          .filter((m) => m * scale <= 86)
          .pop() || 1,
      u = 15,
      f = H - 16;
    ctx.strokeStyle = '#214b4d';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(u, f - 4);
    ctx.lineTo(u, f);
    ctx.lineTo(u + size * scale, f);
    ctx.lineTo(u + size * scale, f - 4);
    ctx.stroke();
    ctx.font = '600 11px -apple-system, sans-serif';
    ctx.strokeStyle = '#f3faf8';
    ctx.lineWidth = 3;
    ctx.strokeText(size < 1000 ? size + ' m' : size / 1000 + ' km', u, f - 9);
    ctx.fillStyle = '#214b4d';
    ctx.fillText(size < 1000 ? size + ' m' : size / 1000 + ' km', u, f - 9);
    ctx.font = '650 11px sans-serif';
    ctx.fillText('N', W - 29, H - 15);
    ctx.beginPath();
    ctx.moveTo(W - 25, H - 43);
    ctx.lineTo(W - 30, H - 30);
    ctx.lineTo(W - 25, H - 33);
    ctx.lineTo(W - 20, H - 30);
    ctx.closePath();
    ctx.fill();
  }
  function zoom(f, u = [W / 2, H / 2]) {
    let p = project(u);
    scale = Math.max(Math.min(0.003, fitScale), Math.min(Math.max(1.7, fitScale * 4), scale * f));
    const q = project(u);
    x0 += p[0] - q[0];
    y0 += p[1] - q[1];
    draw();
  }
  const mouse = (e) => {
    const b = canvas.getBoundingClientRect();
    return [e.clientX - b.x, e.clientY - b.y];
  };
  function pickMap(x, y) {
    if (tab === 'network' || tab === 'rail') {
      for (const d of dots) {
        if (!D.pins[d.k]) continue;
        const [u, v] = screen(d.p);
        if (Math.hypot(u - x, v - y) < 7) return go('pins', d.k);
      }
      if (tab === 'network') {
        ctx.save();
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        ctx.lineWidth = 15;
        const hit = [...hitlist].reverse().find((v) => ctx.isPointInStroke(v.line, x, y));
        ctx.restore();
        if (hit) go('rail', hit.k);
      }
    }
  }
  canvas.onpointerdown = (e) => {
    if (!e.isPrimary) return;
    canvas.setPointerCapture(e.pointerId);
    drag = { p: mouse(e), x: x0, y: y0 };
  };
  canvas.onpointermove = (e) => {
    if (!drag || !e.isPrimary) return;
    const p = mouse(e);
    x0 = drag.x + (drag.p[0] - p[0]) / scale;
    y0 = drag.y + (drag.p[1] - p[1]) / scale;
    draw();
  };
  canvas.onpointerup = (e) => {
    if (!drag || !e.isPrimary) return;
    const p = mouse(e);
    const tap = Math.hypot(drag.p[0] - p[0], drag.p[1] - p[1]) < 4;
    drag = null;
    if (tap) pickMap(...p);
  };
  canvas.onpointercancel = () => (drag = null);
  canvas.addEventListener(
    'wheel',
    (e) => {
      if (!e.ctrlKey && !e.metaKey) return;
      e.preventDefault();
      zoom(e.deltaY < 0 ? 1.23 : 0.81, mouse(e));
    },
    { passive: false },
  );
  canvas.onkeydown = (e) => {
    const k = e.key;
    if (k === 'Home') resize(true);
    else if (k === '+' || k === '=') zoom(1.45);
    else if (k === '-') zoom(1 / 1.45);
    else if (k.startsWith('Arrow')) {
      x0 += ((k === 'ArrowRight' ? 1 : k === 'ArrowLeft' ? -1 : 0) * 50) / scale;
      y0 += ((k === 'ArrowDown' ? 1 : k === 'ArrowUp' ? -1 : 0) * 50) / scale;
      draw();
    } else return;
    e.preventDefault();
  };
  $('plus').onclick = () => zoom(1.55);
  $('minus').onclick = () => zoom(1 / 1.55);
  $('fit').onclick = () => resize(true);
  $('layer').innerHTML = [
    'density',
    'wet',
    'parks2',
    'critical',
    'dhhl',
    'ag',
    'farm',
    'flood',
    'coast',
    'citypark',
    'conserve',
    'marine',
    'habitat',
    'water',
    'sma',
    'federal',
    'none',
  ]
    .map((i) => opts(i, layerNames[i]))
    .join('');
  $('layer').onchange = () => {
    $('swatch').style.background = colors[$('layer').value];
    $('densityKey').hidden = $('layer').value !== 'density';
    loadOverlay();
    draw();
  };
  shade.onload = draw;
  function loadLayer() {
    $('layer').value =
      tab === 'network'
        ? 'density'
        : tab === 'pins'
          ? 'flood'
          : tab === 'other'
            ? D.other[key].mode === 'ferry'
              ? 'habitat'
              : 'flood'
            : {
                windward4: 'parks2',
                windward3: 'critical',
                northShore0: 'ag',
                northShore1: 'dhhl',
                eastWest26: 'parks2',
                northShore3: 'parks2',
                northShore4: 'density',
                windward1: 'density',
                eastWest21: 'density',
                eastWest0: 'density',
                eastWest2: 'dhhl',
                eastWest3: 'wet',
                eastWest6: 'dhhl',
              }[key] || 'flood';
    $('layer').onchange();
  }
  const observer = new ResizeObserver(() => resize());
  observer.observe(canvas.parentElement);
  return {
    show(section, id) {
      const change = section !== tab || (section !== 'network' && id !== key);
      tab = section;
      key = id;
      if (change) loadLayer();
      setupMap();
    },
    destroy() {
      alive = false;
      observer.disconnect();
      cancelAnimationFrame(raf);
      shade.onload = null;
    },
  };
}
