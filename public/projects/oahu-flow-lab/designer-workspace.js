/** View navigation changes presentation only; scenario state and the clock stay mounted. */
const VIEWS = {
  compare: ['Compare traffic', ''],
  simulation: ['Proposed network', 'Select a time to start playback. Compare traffic with current service below the map.'],
  transit: ['Routes and service', 'Check a line to include it. Select its name to edit.'],
  roads: ['Lanes and roads', 'Change a weekday lane or test a road connection.'],
  results: ['Results', 'Compare trips and costs.'],
  impact: ['Environmental & community impact', 'Compare routes before changing your design.'],
  fares: ['Fares & funding', 'Compare each policy with HOLO.'],
  growth: ['Population growth', 'Change the year or population to see which routes fill up first.'],
  saved: ['Saved designs', 'Save, reopen or compare a design.'],
};
const RESULT_ANCHORS = new Set(['rail-results-heading', 'road-results', 'service-results', 'rail-method', 'rail-service-results', 'rail-service-platform-details']);
export function createDesignerWorkspace({onResize = () => {}, onViewChange = () => {}, resultsDescription, onScene = () => {}} = {}) {
  const $ = id => document.getElementById(id), body = document.body;
  let view = 'simulation';
  const navLinks = [...document.querySelectorAll('.designer-nav [data-view-link]')];
  // These views live in Compare. The Growth tab has its own #growth route.
  const scenes = new Map([...document.querySelectorAll('#views [data-scene]')]
    .filter(link=>!['future-demand','fare-policies'].includes(link.dataset.scene))
    .map(link=>[link.hash.slice(1),link.dataset.scene]));
  let scene;
  const controlScroll = new Map();
  const scrollPosition = () => ({left: window.scrollX, top: window.scrollY});
  // Restore only after the new layout exists. The browser clamps shorter views;
  // no deferred scroll should override a later click, wheel or touch gesture.
  const restoreScroll = position => window.scrollTo({...position, behavior: 'instant'});
  function resize(action) { onResize(); if (action) requestAnimationFrame(action); }
  function selectView(next, {history = 'push', scroll = false, focus = false, preserveScroll = true, pane = next === view ? body.dataset.designerPane : 'controls'} = {}) {
    if (!Object.hasOwn(VIEWS, next)) return;
    const position = preserveScroll && !scroll ? scrollPosition() : null;
    const changed = next !== view;
    const controls = $('rail-controls');
    if (changed && ['transit', 'roads'].includes(view)) controlScroll.set(view, controls.scrollTop);
    view = next;
    body.dataset.designerView = next;
    body.dataset.designerPane = pane;
    const editing = next === 'transit' || next === 'roads';
    $('designer-workspace').hidden = !editing && next !== 'simulation';
    $('rail-controls').hidden = !editing;
    $('transit-controls').hidden = next !== 'transit';
    $('road-controls').hidden = next !== 'roads';
    $('comparison-view').hidden = next !== 'compare';
    $('designer-context').hidden = next === 'compare';
    const nextAction = $('design-next');
    const compare = next === 'compare' || next === 'simulation';
    nextAction.href = compare ? '#transit' : '#compare';
    nextAction.dataset.viewLink = compare ? 'transit' : 'compare';
    nextAction.firstChild.textContent = compare ? 'Edit routes ' : 'Compare traffic ';
    $('results-view').hidden = next !== 'results';
    $('impact-view').hidden = next !== 'impact';
    $('fares-view').hidden = next !== 'fares';
    $('growth-view').hidden = next !== 'growth';
    $('saved-view').hidden = next !== 'saved';
    $('back-to-simulation').hidden = next === 'simulation';
    $('workspace-heading').textContent = VIEWS[next][0];
    $('workspace-description').textContent = next === 'results' && resultsDescription ? resultsDescription() : VIEWS[next][1];
    navLinks.forEach(link => link.dataset.viewLink === next ? link.setAttribute('aria-current', 'page') : link.removeAttribute('aria-current'));
    updatePaneButtons();
    if (history && location.hash !== `#${next}`) window.history[history === 'replace' ? 'replaceState' : 'pushState'](null, '', `#${next}`);
    if (changed) onViewChange(next);
    const selectedScene = next==='compare' ? scenes.get(location.hash.slice(1)) || 'compare' : null;
    if (scene !== selectedScene) {
      scene = selectedScene;
      onScene(scene);
    }
    resize();
    if (changed && editing) controls.scrollTop = controlScroll.get(next) || 0;
    const destination = ['simulation','compare'].includes(next) ? navLinks.find(link => link.dataset.viewLink === next) : $('designer-context');
    if (scroll) (['simulation','compare'].includes(next) ? destination.closest('.designer-nav') : destination).scrollIntoView({block: 'start'});
    else if (position) restoreScroll(position);
    if (focus) destination.focus({preventScroll: true});
  }
  function updatePaneButtons() {
    document.querySelectorAll('button[data-designer-pane]').forEach(button => button.setAttribute('aria-pressed', String(button.dataset.designerPane === body.dataset.designerPane)));
  }
  function showMap(action, {history = 'push'} = {}) {
    if (!['simulation', 'transit', 'roads'].includes(view)) selectView('simulation', {history});
    body.dataset.designerPane = 'map'; updatePaneButtons(); resize(action);
    if (matchMedia('(max-width: 940px)').matches) $('designer-context').scrollIntoView({block: 'start'});
  }
  function followHash({scroll = false, focus = false, preserveScroll = true} = {}) {
    const target = location.hash.slice(1);
    if (scenes.has(target)) { selectView('compare',{history:false, scroll, focus, preserveScroll}); return; }
    if (Object.hasOwn(VIEWS,target)) { selectView(target, {history: false, scroll, focus, preserveScroll}); return; }
    if (RESULT_ANCHORS.has(target)) {
      selectView('results', {history: false, preserveScroll});
      if (target === 'rail-method') $('model-notes-details').open = true;
      if (target === 'rail-service-platform-details' && $(target)) $(target).open = true;
      const element=$(target);
      if (scroll) element?.scrollIntoView({block: 'start'});
      if (focus && element) {element.setAttribute('tabindex','-1');element.focus({preventScroll:true});}
      return;
    }
    if (target === 'rail-controls') { selectView(view === 'roads' ? 'roads' : 'transit', {history: false, scroll, focus, preserveScroll, pane: 'controls'}); return; }
    if (target === 'rail-library-heading') { selectView('saved', {history: false, scroll, focus, preserveScroll}); return; }
    if (target === 'design-map') { showMap(undefined, {history:false}); return; }
    selectView('simulation', {history: false, scroll, focus, preserveScroll});
  }
  function onClick(event) {
    const link = event.target.closest('a[href^="#"]');
    if (!link || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    const target = link.getAttribute('href').slice(1);
    if (!Object.hasOwn(VIEWS,target) && !scenes.has(target) && !RESULT_ANCHORS.has(target) && !['rail-controls','rail-library-heading','design-map'].includes(target)) return;
    event.preventDefault();
    if (location.hash !== `#${target}`) window.history.pushState(null, '', `#${target}`);
    const workspaceTab = navLinks.includes(link) || link.id==='design-next' || link.closest('.view-picker');
    followHash({scroll: !workspaceTab, focus: !workspaceTab});
  }
  document.addEventListener('click', onClick);
  // Render the destination before native Back/Forward scroll restoration. Do
  // not compete with the browser by scrolling to the workspace heading again.
  const onPopState = () => followHash({preserveScroll: false});
  const onHash = () => followHash({scroll: RESULT_ANCHORS.has(location.hash.slice(1)), preserveScroll: false});
  window.addEventListener('popstate', onPopState);
  window.addEventListener('hashchange', onHash);
  document.querySelectorAll('button[data-designer-pane]').forEach(button => button.addEventListener('click', () => {
    const position = scrollPosition();
    body.dataset.designerPane = button.dataset.designerPane; updatePaneButtons(); resize();
    restoreScroll(position);
  }));
  // Native links stay in the regular tab order; arrow keys are an optional shortcut.
  document.querySelector('.designer-nav').addEventListener('keydown', event => {
    const index = navLinks.indexOf(event.target);
    if (index < 0 || !['ArrowRight','ArrowLeft','Home','End'].includes(event.key)) return;
    event.preventDefault();
    navLinks[event.key === 'Home' ? 0 : event.key === 'End' ? navLinks.length - 1 : (index + (event.key === 'ArrowRight' ? 1 : -1) + navLinks.length) % navLinks.length].focus({preventScroll: true});
  });
  followHash({scroll:RESULT_ANCHORS.has(location.hash.slice(1)), preserveScroll: false});
  return {selectView, showMap, get view() { return view; }, destroy() {document.removeEventListener('click', onClick); window.removeEventListener('popstate', onPopState); window.removeEventListener('hashchange', onHash);}};
}
