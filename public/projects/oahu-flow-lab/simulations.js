import {rideControls} from './ride-controls.js?v=5.11.1';
import {extraPanels} from './voyage-panels.js?v=5.11.1';
import {purposes,tripsByPurpose,weatherNames} from './voyage-model.js?v=5.7.0';
import {buildStudy,clamp,fmt,clock,xy,dist,timetables,skylineRuns,CORRIDORS} from './motion-model.js?v=5.9.0';
import {loadIsland,paint} from './motion-traffic.js?v=5.11.0';
import {map2D,reachColors} from './motion-map.js?v=5.7.0';
import {loadSurface,createIsland} from './motion-island.js?v=5.7.0';
import {createPlaybackClock,DAY_RATES,DEFAULT_DAY_RATE} from './playback-clock.js?v=5.11.1';
import {accessGraph,driveGraph,transitReach,drive,reachPlaces} from './motion-routing.js?v=5.7.0';
import {MARKET_CENTERS as places} from './rail-model.js?v=5.7.0';
import {events,testEvent} from './motion-stress.js?v=5.7.0';
import {impact,progress,race,stat,bar} from './motion-analysis.js?v=5.7.0';

const $=id=>document.getElementById(id), options=$('options'), side=$('insights'), query=new URLSearchParams(location.search);
const esc=x=>String(x??'').replace(/[<>&"']/g,ch=>({'<':'&lt;','>':'&gt;','&':'&amp;','"':'&quot;',"'":'&#39;'}[ch]));

const opt=(id,name,sel)=>`<option value="${esc(id)}" ${sel===id?'selected':''}>${esc(name)}</option>`;
const select=(id,title,items,value)=>`<label>${title}<select id="${id}">${Object.entries(items).map(([k,v])=>opt(k,v,String(value))).join('')}</select></label>`;
const slider=(id,title,min,max,step,value,unit='')=>`<label><span class="row"><span>${title}</span><strong id="${id}-value">${value}${unit}</strong></span><input type="range" id="${id}" min="${min}" max="${max}" step="${step}" value="${value}"></label>`;
const switches=(id,items,sel,duo=false)=>`<div id="${id}" class="switches ${duo?'duo':''}">${Object.entries(items).map(([key,label])=>`<button type="button" data-key="${esc(key)}" aria-pressed="${key===String(sel)}">${esc(label)}</button>`).join('')}</div>`;
const legend=items=>items.map(([name,color])=>`<span><i class="swatch" style="--swatch:${color}"></i>${esc(name)}</span>`).join('');
const headings={commute:'Door to door',board:'Railway map',platform:'Station crowds',ferry:'Ferry crossing',growth:'Changing neighborhoods',resilience:'Island disruptions',tour:'A morning on Oʻahu',island:'3D island',compare:'Before & after',race:'Race your commute',reach:'How far can you go?',flows:'Where people travel',ride:'Ride along',time:'Time back',stress:'Stress tests'};
const viewHints={
 island:'Drag to rotate. Choose a station to fly there.',
 compare:'Drag the divider to compare networks.',
 reach:'Choose a starting point and time limit to see what you can reach.',
 flows:'Compare trips by time and travel mode.',
 tour:'Play the morning commute or pick a scene.',
 ride:'Choose a train, direction and seat.',
 ferry:'Choose a crossing and watch the trip from the boat.',
 board:'Choose a line or station to plan a ride.',
 platform:'See how arrivals and departures affect waiting passengers.',
 commute:'Compare driving with transit, including walking, waiting and fares.',
 growth:'See how neighborhood changes affect nearby services.',
 race:'Start two commutes together and compare arrival times.',
 time:'Turn minutes saved on a round trip into hours and dollars per year.',
 stress:'Choose a disruption to test delays.',
 resilience:'Check which routes remain available during a disruption.',
 'fare-policies':'Compare fares and subsidies in the Fares tab.',
 'future-demand':'Test the network through 2050 in Growth.'
};
const modeNames={car:'Car',bus:'Bus',rail:'Rail',ferry:'Ferry'};
const previewFrame=window.frameElement?.dataset.walkPage==='sims'?window.frameElement:null;
let active=false,frameId,live,first=true;
const sceneLinks=[...document.querySelectorAll('#views [data-scene]')];
const sceneLink=id=>sceneLinks.find(a=>a.dataset.scene===id);
const defaultTime=query.has('time')&&Number.isFinite(+query.get('time'))?clamp(+query.get('time'),0,86399):27000;
const entries={},s={
  view:'compare',plan:'draft',entry:{},dayType:'weekday',date:'2026-12-07',now:defaultTime,
  split:.5,labels:true,playing:false,weight:[5,20,50].includes(+query.get('weight'))?+query.get('weight'):5,
  budget:30,travel:'proposal',origin:places.kapolei,arcMode:'all',arcPlace:'all',
  corridor:CORRIDORS.find(c=>c.id===query.get('corridor'))?.id||'west',weather:'clear',purpose:'all',calm:matchMedia('(prefers-reduced-motion: reduce)').matches,display:true,speak:false,express:false,ferryID:'ewaHonoluluFerry',preset:'rail',depart:defaultTime,elapsed:0,
  back:{minutes:30,days:250,people:1,daily:7,origin:'kapolei'},lens:'follow',stop:'makaha',routeID:'eastWest',reverse:false,
  event:'crash',duration:45,ferryLoad:60,volume:100,stressTime:defaultTime,stressElapsed:0
};
let data,base,map,world,clockwork,ride,extra,requested=true,drag=false;
const aboard=()=>s.view==='ride'||s.view==='ferry';
let streetGraph,nowGraph,planGraph,lastHour=-1,previousPair;
const render=()=>{requested=true};
const names=items=>Object.fromEntries(items.map(o=>[o.id,o.name]));
const allPlaces=Object.values(places).sort((a,b)=>a.name.localeCompare(b.name));
const toggle=(id,show)=>$(id).hidden=!show;
function note(value){$('scene-note').textContent=value;toggle('scene-note',!!value)}
function key(rows){$('key').innerHTML=legend(rows);toggle('key',!!rows.length)}
function listen(id,fn,event='change'){$(id).addEventListener(event,e=>fn(e.target.value,e))}
function bindGroup(id,fn){
  $(id).onclick=e=>{
    const b=e.target.closest('[data-key]');if(!b)return;
    $(id).querySelectorAll('button').forEach(el=>el.setAttribute('aria-pressed',el===b));
    fn(b.dataset.key);
  };
}
function transport(){
  const weekday=new Date(s.date+'T12:00:00Z').getUTCDay();
  s.dayType=weekday===6?'saturday':weekday===0?'sunday':'weekday';
  s.entry=entries[s.plan]||{};
  // Reuse the live calculation whenever possible. Only alternate dates and
  // saved/reference networks require a separate model run.
  const shared=s.plan==='draft'&&live.draft.busPlan.dayType===s.dayType&&live.reference;
  const study=shared ? {current:{result:live.reference},selected:{result:live.result},plan:live.draft.busPlan}
    : buildStudy(s.entry,s.dayType);
  s.reference=study.current.result;
  s.proposalsOnly=s.entry.busStudyEnabled===false;
  s.result=(s.proposalsOnly?study.coordinated:entries[s.plan]?study.selected:study[s.plan]).result;
  s.planSettings=study.plan;s.routes=timetables(s.result);
  planGraph=null;
  s.suppressed=new Set();
  for(const r of s.routes){
    if(r.l.mode==='rail'&&r.calls.some(c=>c.id==='sky10047')&&r.calls.some(c=>c.id==='sky10030'))s.suppressed.add('181');
    if(r.l.id.startsWith('connector-'))for(const id of r.l.gtfs?.routeIds||[])s.suppressed.add(String(id));
  }
  s.rideRoutes=s.routes.filter(r=>r.l.mode==='rail');
  if(!s.suppressed.has('181'))s.rideRoutes.push(...skylineRuns(s.reference,data.gt,s.date,data.stationData));
  s.pair=data.snapshot(s,true);
}
function designOptions(){
  if(first&&query.get('source')==='explorer')try{
    const item=JSON.parse(sessionStorage.getItem('oahu-motion-corridor')||'null');
    if(item?.config&&item.config.corridor===s.corridor){
      s.explorer=item;
      s.preset='explorer';
    }
  }catch{}
  for (const id of Object.keys(entries))delete entries[id];
  for(const option of [...$('plan').options])if(option.value.startsWith('saved-'))option.remove();
  entries.draft=live.draft;
  const saved=live.saved;
  const add=(id,label,entry)=>{
    if(!entry?.lines?.length)return;
    entries[id]=entry;$('plan').add(new Option(label,id));
  };

  if(Array.isArray(saved))saved.slice(0,30).forEach((it,i)=>add('saved-'+i,it.name,it));
}
function selectNetwork(){
  let message='';
  try{transport()}catch(e){
    if(!entries[s.plan])throw e;
    console.warn(e);message='This design could not be read. Showing the proposed network.';
    s.plan='coordinated';transport();
  }
  $('plan').value=s.plan;
  document.dispatchEvent(new Event('trip-design-change'));
  const blocked=s.result.lineResults.filter(l=>l.serviceBlocked);
  $('status').textContent=message||(s.proposalsOnly?'This design has bus integration off. The comparison uses the road-only baseline. ':'')+(blocked.length?'Excluded from service · '+blocked.map(l=>l.name).join(', '):'');
}
function fit(){
  const view=s.view;
  if(view==='island'&&world){world.fly();$('locate').value='all';return}
  if(view==='reach')map.fitArea(s.area,s.budget,xy(s.origin));
  else if(view==='compare')map.frame(xy({lat:21.368,lon:-157.96}),2.6);
  else if(view==='stress')map.frame(s.incident.test.center,4.6);
  else map.frame();
  render();
}
function allDayClock(title='Hawaiʻi time'){
  $('time-label').textContent=title;
  $('minute').setAttribute('aria-label',title);
  $('minute').max=86399;
  $('ticks').innerHTML=[0,6,12,18,23.999].map(t=>`<button type="button" data-t="${Math.floor(t*3600)}">${t===0?'12 am':t===6?'6 am':t===12?'Noon':t===18?'6 pm':'11:59 pm'}</button>`).join('');
}
function localClock(title,max,labels){
  $('time-label').textContent=title;$('minute').max=Math.floor(max);$('minute').setAttribute('aria-label',title);
  $('ticks').innerHTML=labels.map(([sec,title])=>`<button type="button" data-t="${Math.floor(sec)}">${esc(title)}</button>`).join('');
}
function playbackLimit(){
  if(s.localLimit!=null)return s.localLimit;
  if(s.view==='stress')return Math.min(86399-s.stressTime,(s.incident.test.every.length-1)*60);
  if(s.view==='race')return s.maxRace;
  if(aboard()&&s.journey)return s.journey.end-s.journey.begin;
  return 86399;
}
function move(value,play=false){
  const t=clamp(value,0,playbackLimit());
  clockwork.seek(t);
  if(play&&!$('toggle').disabled&&!matchMedia('(prefers-reduced-motion: reduce)').matches)clockwork.play();
  render();
}
function motionFrame({seconds,playing}){
  const previousMinute=Math.floor(s.now/60);
  const t=Math.min(playbackLimit(),seconds);
  if(s.view==='race')s.elapsed=t;
  else if(s.view==='stress'){s.stressElapsed=t;s.now=Math.min(86399,s.stressTime+t)}
  else if(aboard()&&s.journey)s.now=s.journey.start+s.journey.begin+t;
  else if(s.localLimit==null)s.now=t;
  if(playing&&seconds>=playbackLimit())clockwork.pause();
  if(Math.floor(s.now/60)!==previousMinute)document.dispatchEvent(new Event('trip-clock'));
  render();
}
// The guided tour runs in video time and keeps its own speed.
const tourRates=[.5,.75,1,1.25,1.5,2];
function speedMenu(view){
  const rates=view==='tour'?tourRates:DAY_RATES;
  $('rate').replaceChildren(...rates.map(rate=>new Option(rate+'×',String(rate))));
}
function setSpeed(rate){
  clockwork.setRate(Number(rate));
  $('rate').value=String(clockwork.rate);
}
function fillRange(el){
  const span=Number(el.max)-Number(el.min);
  el.style.setProperty('--progress',(span?100*(el.value-el.min)/span:0)+'%');
}
function initClock(){
  options.addEventListener('input',e=>{if(e.target.type==='range')fillRange(e.target)});
  clockwork=createPlaybackClock({seconds:s.now,additionalRates:tourRates,onFrame:motionFrame,onPlayingChange:playing=>{
    s.playing=playing;$('toggle').setAttribute('aria-label',playing?'Pause simulation':'Play simulation');
    $('toggle').innerHTML=playing?'Ⅱ':'<span aria-hidden="true">▶</span>';
    render();
  }});
  $('toggle').onclick=()=>{
    if(s.playing){clockwork.pause();return}
    if(clockwork.seconds>=Math.floor(playbackLimit()))move(0);
    clockwork.play();
  };
  listen('minute',v=>move(+v,true),'input');
  $('ticks').onclick=e=>{if(e.target.dataset.t)move(+e.target.dataset.t,true)};
  listen('rate',v=>{
    setSpeed(v);
    if(s.view==='tour')s.tourRate=clockwork.rate;
    else s.mapRate=clockwork.rate;
  });
}
const livery=()=>[['1 dot ≈ '+s.weight+(s.weight===1?' car':' cars'),paint.free],['Heavy',paint.heavy],['Bus',paint.bus],['Rail',s.view==='island'?'#ffda89':paint.rail],['Ferry',paint.ferry]];
function layerControls(){
  listen('weight',v=>{s.weight=+v;s.pair=data.snapshot(s,true);key(livery());render()});
}
const weightControl=()=>select('weight','Cars per dot',{1:'1 · Individual',5:'5 · Detailed',20:'20 · Balanced',50:'50 · Light'},s.weight);
function islandPanel(){
  side.innerHTML='<div class="live-values" id="island-values"></div><a href="#ride">Ride a train →</a>';
  const stops=Array.from(data.stationData.values());
  const locations={all:'Whole island',merge:'H-1 / H-2 merge',harbor:'Pearl Harbor',...names(stops)};
  options.innerHTML=`<h2>Explore the island</h2>${select('locate','Fly to',locations,'all')}
    ${weightControl()}${select('island-weather','Weather',weatherNames,s.weather)}<div id="atlas-link"></div><p>Pinch or scroll to zoom.</p>
    ${switches('lighting',{6:'Sunrise',12:'Noon',18:'Sunset',21:'Night'},-1,true)}`;
  layerControls();key(livery());listen('island-weather',v=>{s.weather=v;render()});
  bindGroup('lighting',h=>move(+h*3600,true));
  listen('locate',id=>{
    if(id==='all'){fit();$('atlas-link').replaceChildren();return}
    let p=id==='merge'?{lat:21.396,lon:-157.993}:id==='harbor'?{lat:21.355,lon:-157.961}:data.stationData.get(id)?.proposed;
    if(p)flyTo({...p,id});
  });
  const surface=!!world;
  if(world)world.fly(null,null,true);else map.frame();
  toggle('island-canvas',surface);toggle('flat',!surface);
  if(!surface){
    $('island-weather').closest('label').hidden=true;
    note('3D needs WebGL. Showing the island in 2D.');
  }
}
function flyTo(p){
  if(s.view!=='island')return;
  const st=data.stationData.get(p.id);
  if(st){
    $('locate').value=p.id;
    $('atlas-link').innerHTML=`<a class="action" href="stations.html?station=${encodeURIComponent(st.id)}&amp;view=3d&amp;spot=${st.id==='upperkalihi'?'entrance':'platform'}&amp;light=${light()}">Explore ${esc(st.name)} in 3D ↗</a>`;
  }else $('atlas-link').replaceChildren();
  if(world)world.fly(p,st?1.05:6);
  else map.frame(xy(p),6);
  render();
}
function comparePanel(){
  const areas={core:'Pearl City to town',west:'Kapolei to town',ewa:'ʻEwa to town',central:'Mililani to town',
    windward:'Windward to town',coast:'Waiʻanae to town',town:'Honolulu',all:'Whole island'};
  options.innerHTML=`<h2>Traffic comparison</h2>
   ${select('focus','Map focus',areas,s.focus)}
   ${weightControl()}`;
  function focus(v){
    s.focus=v;
    const center={west:[21.345,-158.004,2.25],ewa:[21.32,-157.971,3.3],central:[21.39,-157.96,2.55],
      coast:[21.38,-158.055,1.57],windward:[21.35,-157.835,2.9],town:[21.305,-157.855,4]}[v];
    if(v==='core')fit();
    else if(center)map.frame(xy({lat:center[0],lon:center[1]}),center[2]);
    else map.frame();
    render();
  }
  listen('focus',focus);
  layerControls();toggle('split',true);key(livery());
  $('before-title').textContent=s.proposalsOnly?'Roads only':'Current service';
  $('after-title').textContent=$('plan').selectedOptions[0].textContent;
  changeSplit(s.split);focus(s.focus);
}
function changeSplit(v){
  s.split=clamp(v,.03,.97);$('cut').style.left=s.split*100+'%';
  $('divider').value=s.split*100;render();
}
function trafficSummary(){
  const a=s.pair.baseline.summary,b=s.pair.design.summary;
  if(s.view==='compare'){
    const diff=Math.round(a.carsOnRoad)-Math.round(b.carsOnRoad);
    const delta=!diff?'No change':fmt(Math.abs(diff))+(diff>=0?' fewer':' more');
    $('quick-delta').innerHTML=`<span>Cars at this time</span><span>${fmt(a.carsOnRoad)} → ${fmt(b.carsOnRoad)}</span><strong>${delta}</strong>`;
    const left=s.proposalsOnly?'Roads only':'Current';
    const right=s.plan==='draft'?'Your design':'Selected';
    const row=(label,x,y,digits=0)=>`<tr><th scope="row">${label}</th><td>${fmt(x,digits)}</td><td>${fmt(y,digits)}</td></tr>`;
    side.innerHTML=`<span class="small-cap">Cars on roads at this time</span>
      <strong class="lead-num">${delta}</strong>
      <table class="changes"><thead><tr><td></td><th scope="col">${left}</th><th scope="col">${right}</th></tr></thead><tbody>
      ${row('Cars',a.carsOnRoad,b.carsOnRoad)}
      ${row('Slow km',a.congestedKm,b.congestedKm)}
      ${row('Avg. mph',a.avgSpeedMph,b.avgSpeedMph,1)}
      </tbody></table>${s.plan==='draft'?'<a class="compare-results" href="#results">Daily trips &amp; costs →</a>':''}`;
  }else{
    const active=data.vehicles(s,true);
    $('island-values').innerHTML=`<span class="small-cap">Modeled cars on roads</span><strong class="lead-num">${fmt(b.carsOnRoad)}</strong>${Object.entries(modeNames).slice(1).map(([m,n])=>stat(n==='Rail'?'Trains':n==='Bus'?'Buses':'Ferries',active.filter(p=>p.mode===m).length)).join('')}`;
  }
}
function calcReach(renew=true){
  if(!renew&&s.area&&Math.floor(s.area.time/120)===Math.floor(s.now/120))return;
  let raw;
  if(s.travel==='drive'){
    streetGraph??=driveGraph(data.roads);
    raw=drive(streetGraph,s.origin,s.pair.design.roads);
  }else{
    if(s.travel==='current')nowGraph??=accessGraph(data.gt);
    else planGraph??=accessGraph(data.gt,s.routes,s.result.transferLinks,s.result.config.walkSpeedKmh,s.planSettings.walkCatchmentKm,s.planSettings.stationOverrides,s.proposalsOnly);
    raw=transitReach(s.travel==='current'?nowGraph:planGraph,s.origin,s.date,s.now);
  }
  s.area={points:raw.points,walkKm:raw.walkKm,walkKmh:raw.walkKmh,mode:s.travel,since:performance.now()-(renew&&!matchMedia('(prefers-reduced-motion: reduce)').matches?0:1500),time:s.now};
  paintReach();
}
function paintReach(){
  const found=reachPlaces(s.area,allPlaces.filter(p=>p.id!==s.origin.id),s.budget,s.travel);
  const count=s.area.points.filter(p=>p[2]<=s.budget*60).length;
  side.innerHTML=`<span class="small-cap">Within ${s.budget} minutes</span><strong class="lead-num">${found.length} ${found.length===1?'place':'places'}</strong>
    <p>${fmt(count)} reachable ${s.travel==='drive'?'road points':'stops'}. ${count?found.length?'Closest sample destinations':'No other sample centers in reach.':'Try a longer trip or another starting point.'}</p>
    ${found.slice(0,6).map(p=>stat(esc(p.name),Math.ceil(p.minutes)+' min')).join('')}`;
  key([15,30,45,60].filter(n=>n<=s.budget).map((n,i)=>['≤ '+n+' min',reachColors[i]]));
  render();
}
function reachPanel(){
  options.innerHTML=`<h2>Reachable places</h2>${select('origin','Start from',{...names(allPlaces),pin:'Select on map'},s.origin.id)}
    ${select('access','Travel by',{drive:'Drive',current:'Current transit',proposal:'Selected transit network'},s.travel)}
    <span class="small-cap">Travel time · minutes</span>${switches('budget',{15:'15',30:'30',45:'45',60:'60'},s.budget)}
    <p>Click anywhere on land to move the starting point. Walking and transfers count toward the limit.</p>`;
  listen('origin',v=>{if(v==='pin'){note('Tap a starting point on the map');return}note('');s.origin=places[v];calcReach();fit()});
  listen('access',v=>{s.travel=v;calcReach();fit()});
  bindGroup('budget',v=>{s.budget=+v;s.area.since=performance.now()-(matchMedia('(prefers-reduced-motion: reduce)').matches?1500:(+v-15)*17);paintReach();fit()});
  calcReach();fit();
}
function flowData(){
  lastHour=Math.floor(s.now/3600);
  const rows=tripsByPurpose(s.result,s.now/3600,s.purpose,s.dayType==='weekday');
  s.arcs=rows.filter(r=>(s.arcMode==='all'||s.arcMode===r.mode)&&(s.arcPlace==='all'||[r.a.id,r.b.id].includes(s.arcPlace)));
  const pairs=new Map();
  for(const {a,b,n} of s.arcs){const k=a.name+' → '+b.name;pairs.set(k,(pairs.get(k)||0)+n)}
  const top=[...pairs].sort((a,b)=>b[1]-a[1]).slice(0,4);
  side.innerHTML=`<span class="small-cap">Person trips this hour</span><strong class="lead-num">${fmt(s.arcs.reduce((n,r)=>n+r.n,0))}</strong>
    ${top.map(([k,v])=>stat(esc(k),fmt(v))).join('')}
    <p>${s.purpose==='all'?'Wider streams carry more people.':'Purpose is estimated from time and destination.'} Arrows show direction between sample communities.</p>`;
  key(Object.entries(modeNames).filter(([k])=>s.arcMode==='all'||s.arcMode===k).map(([k,v])=>[v,paint[k]]));render();
}
function flowsPanel(){
  s.communities=new Map(s.result.markets.flatMap(m=>[m.origin,m.destination]).map(p=>[p.id,p]));
  const locations=names([...s.communities.values()]);
  if(!s.communities.has(s.arcPlace))s.arcPlace='all';
  options.innerHTML=`<h2>Follow the commute</h2>${select('movement','Transportation',{all:'All modes',...modeNames},s.arcMode)}
    ${select('purpose','Trip purpose',purposes,s.purpose)}${select('area','Community',{all:'All communities',...locations},s.arcPlace)}
    ${switches('direction',{5:'Dawn',7:'Work',15:'School',17:'Evening'},-1,true)}<p>Modeled travel between ${s.result.markets.length} pairs of places. Tap a community to focus on its trips. Tap again to reset.</p>`;
  listen('purpose',v=>{s.purpose=v;flowData()});
  listen('movement',v=>{s.arcMode=v;flowData()});listen('area',v=>{s.arcPlace=v;flowData()});
  bindGroup('direction',v=>move(v*3600+900,true));map.frame();flowData();
}
function backPanel(){
  const b=s.back,areas=names(s.result.markets.map(m=>m.origin));
  options.innerHTML=`<h2>Your commute</h2>${slider('minutes','Minutes saved each way',0,120,5,b.minutes)}
  ${slider('days','Days per year',1,365,1,b.days)}${slider('people','Commuters at home',1,6,1,b.people)}
  ${slider('daily','Net savings per day ($)',-20,60,1,b.daily)}${select('community','Compare your area',areas,b.origin)}`;
  const update=()=>impact(s,$('analysis'),side,esc(areas[b.origin]));
  for(const k of ['minutes','days','people','daily'])listen(k,v=>{b[k]=+v;$(k+'-value').textContent=v;update()},'input');
  listen('community',v=>{b.origin=v;update()});update();
}
function racePanel(){
  const r=CORRIDORS.find(c=>c.id===s.corridor);
  if(!r.railAvailable&&s.preset==='rail')s.preset='bus';
  const fromExplorer=s.explorer?.config.corridor===s.corridor;
  if(s.preset==='explorer'&&!fromExplorer)s.preset='balanced';
  const cases={...(fromExplorer?{explorer:'Your corridor test'}:{}),baseline:'Current setup',bus:'Better bus service',...(r.railAvailable?{rail:'Connected rail'}:{}),balanced:'Bus + rail upgrades',road:'One more lane'};
  if(!r.railAvailable)cases.balanced='More bus riders';
  options.innerHTML=`<h2>Try a trip</h2>${select('corridor','Corridor',Object.fromEntries(CORRIDORS.map(c=>[c.id,c.name.replace('→','↔')])),s.corridor)}
  ${select('preset','Corridor test',cases,s.preset)}
  <label>Leave at<input id="depart" type="time" step="60" value="${[Math.floor(s.depart/3600),Math.floor(s.depart/60)%60].map(v=>String(v).padStart(2,'0')).join(':')}"></label>`;
  const update=()=>{
    race(s,$('analysis'),side,clockwork.pause);
    localClock('Trip clock',s.maxRace,[[0,'Depart'],[s.maxRace/2,Math.round(s.maxRace/120)+' min'],[s.maxRace,'Finish']]);
    move(0);
  };
  listen('corridor',v=>{s.corridor=v;racePanel()});listen('preset',v=>{s.preset=v;update()});
  listen('depart',v=>{if(!v)return;const [h,m]=v.split(':').map(Number);s.depart=h*3600+m*60;update();if(s.raceView==='race')clockwork.play()});
  update();
}
function stressPanel(){
  options.innerHTML=`<h2>Disrupt a route</h2>${select('event','Event',Object.fromEntries(Object.entries(events).map(([id,e])=>[id,e.name])),s.event)}
    ${slider('duration','Duration',10,120,5,s.duration,' min')}
    ${events[s.event].mode==='road'?slider('volume','Traffic vs. usual',50,200,5,s.volume,'%'):''}
    ${s.event==='ferry'?slider('load','Assumed ferry load',10,100,5,s.ferryLoad,'%'):''}
    <label>Start time<input id="starts" type="time" value="${[Math.floor(s.stressTime/3600),Math.floor(s.stressTime/60)%60].map(v=>String(v).padStart(2,'0')).join(':')}"></label>
    <button class="action" id="begin">Run disruption</button>`;
  listen('event',v=>{s.event=v;stressPanel();options.querySelectorAll('input[type=range]').forEach(fillRange)});
  listen('duration',v=>{s.duration=+v;$('duration-value').textContent=v+' min';prepareTest()},'input');
  if($('volume'))listen('volume',v=>{s.volume=+v;$('volume-value').textContent=v+'%';prepareTest()},'input');
  if($('load'))listen('load',v=>{s.ferryLoad=+v;$('load-value').textContent=v+'%';prepareTest()},'input');
  listen('starts',v=>{
    if(!v)return;
    const [h,m]=v.split(':').map(Number);s.stressTime=3600*h+m*60;prepareTest();
  });
  $('begin').onclick=()=>{move(0);clockwork.play()};
  prepareTest();
}
function prepareTest(){
  clockwork.pause();s.now=s.stressTime;s.pair=data.snapshot(s,true);
  const test=testEvent(s.event,s.now,s.duration,data.roads,s.pair.design,s.result,s.dayType,s.ferryLoad,s.volume);
  s.incident={test,row:test.every[0]};s.stressElapsed=0;
  const max=playbackLimit();
  localClock('Event clock',max,[[0,'Start'],...(max>60*s.duration?[[s.duration*60,'Reopen']]:[]),[max,Math.floor(max/60)+' min']]);
  move(0);fit();note(test.e.place);
  key([['Affected route','#ff735d'],['Detour',paint.bus],['Cleared','#83e99b']]);
  updateEvent();
}
function updateEvent(){
  const trial=s.incident,{test}=trial,rows=test.every;
  const index=Math.min(rows.length-1,Math.floor(s.stressElapsed/60)),r=trial.row=rows[index];
  const max=rows.at(-1).peakQueue;
  $('begin').disabled=!test.available||!playbackLimit();
  // Do not offer a timeline with no service or demand to play.
  toggle('scrub',!$('begin').disabled);
  $('begin').setAttribute('aria-describedby','insights');
  if(!test.available){
    side.innerHTML=`<p>${test.eligible?'No active service or demand for this event. Change the network or start time.':'Choose a weekday when the zipper lane is running. Check its hours under Roads.'}</p>`;
    return;
  }
  const points=rows.map((row,i)=>(i/(rows.length-1)*210).toFixed(1)+','+(52-47*row.queue/(max||1)).toFixed(2)).join(' ');
  side.innerHTML=`<span class="small-cap">${r.active?'Disruption active':r.queue>.01?'Reopened · clearing':'Service restored'}</span>
    <strong class="lead-num">${fmt(r.queue)} ${test.unit}</strong>
    <p>Waiting now · peak of ${fmt(max)} during the test</p>
    <svg role="img" aria-label="Projected queue and current minute" viewBox="0 0 210 56" width="100%">
      <path d="M0 52H210" stroke="#b2c8be"/><polyline points="${points}" stroke="#b75737" fill="none" stroke-width="2"/>
      <path d="M${210*index/(rows.length-1)} 0v54" stroke="#145e55" stroke-width="2"/></svg>
    ${stat('Arrivals per hour',fmt(test.demand)+(test.id==='crowd'?' + event':''))}
    ${stat('Capacity per hour',fmt(test.capacity)+' → '+fmt(test.capacity*test.e.capacity))}
    ${stat('Diverted so far',fmt(r.diverted))}${stat('Queue delay',fmt(r.minutes/60,1)+' hr')}
    ${stat('Time to clear',rows.at(-1).queue>.01?'Over '+(rows.length-1)+' min':max<.01?'No queue':(rows.findIndex((row,i)=>i>0&&!row.active&&row.queue<.01))+' min')}
    <p>Alternative · ${test.e.alternative}. ${!test.road?'Bus relief capped at '+test.relief+' riders per hour.':'Blue marks the receiving corridor.'}</p>`;
}
function light(){const h=s.now/3600;return h<6.2||h>=18.7?'dusk':h<8||h>=16.5?'golden':'daylight'}
const panels={island:islandPanel,compare:comparePanel,flows:flowsPanel,ride:()=>ride.panel(),ferry:()=>ride.panel(),reach:reachPanel,time:backPanel,race:racePanel,stress:stressPanel};
function groupView(view){
  for(const link of document.querySelectorAll('[data-quick]')){
    if(link.dataset.quick===view)link.setAttribute('aria-current','page');
    else link.removeAttribute('aria-current');
  }
  const other=!document.querySelector('[data-quick][aria-current]');
  $('sim-directory').classList.toggle('other-view',other);
  $('sim-directory').firstChild.textContent=(other?sceneLink(view).textContent:'All views')+' ';
}
function show(view){
  expand(false);
  const current=$('plan').querySelector('[value="current"]');
  current.disabled=current.hidden=view==='compare';
  if(view==='compare'&&s.plan==='current'){s.plan='draft';selectNetwork()}
  $('plan-label').textContent=view==='compare'?'Compare with':'Network';
  const resume=s.playing&&['island','compare','reach','flows'].includes(s.view)&&['island','compare','reach','flows'].includes(view);
  clockwork.pause();ride.dispose();extra.reset();
  if(s.view!==view&&['ride','ferry'].includes(view)&&!s.boardRequest){
    s.lens=view==='ferry'?'deck':'window';s.stop=null;s.reverse=false;
  }
  const openingTrip=view==='commute'&&s.plannedTrip;
  if(openingTrip)s.now=openingTrip.time;
  s.view=view;groupView(view);s.startAt=Math.floor(s.now/60)*60;
  speedMenu(view);
  $('view-select').value=view;
  s.area=null;s.incident=null;s.journey=null;lastHour=-1;previousPair=null;
  const stats=view==='time'||view==='race';
  const nav=sceneLinks;
  for(const a of nav){
    if(a.dataset.scene===view){
      a.setAttribute('aria-current','page');
      const x=a.offsetLeft;
      if(x<$('views').scrollLeft||x+a.offsetWidth>$('views').scrollLeft+$('views').clientWidth)$('views').scrollLeft=Math.max(0,x-10);
    }else a.removeAttribute('aria-current');
  }
  $('heading').textContent=headings[view];$('view-hint').textContent=viewHints[view];$('workspace').dataset.view=view;
  options.replaceChildren();side.replaceChildren();delete side.dataset.ride;
  note('');key([]);
  for(const id of ['window-frame','split','flat','island-canvas','labels','analysis','station-view'])toggle(id,false);
  toggle('plan-wrap',!['race','growth'].includes(view));toggle('date-wrap',!['time','growth'].includes(view));
  toggle('scrub',view!=='time');toggle('analysis',stats);
  toggle('quick-delta',view==='compare');
  toggle('map-actions',['compare','island','flows','reach','stress'].includes(view));toggle('expand',!stats);
  if(!stats&&!aboard()&&!extra.panels[view])toggle('flat',view!=='island'||!world);
  allDayClock();
  if(!aboard()&&view!=='stress'&&view!=='race')move(s.now);
  setSpeed(view==='tour'?s.tourRate??1:s.mapRate);
  if(view==='stress')s.stressTime=Math.floor(s.now/60)*60;
  if(view==='race'&&!s.raceView)s.depart=Math.floor(s.now/60)*60;
  s.pair=data.snapshot(s,true);
  (extra.panels[view]||panels[view])();
  options.querySelectorAll('input[type=range]').forEach(fillRange);
  render();draw();if(resume)clockwork.play();
  if(openingTrip)requestAnimationFrame(()=>{
    if(s.view!=='commute'||!active)return;
    $('theater').scrollIntoView({block:'center',behavior:'instant'});
    if(!s.calm)clockwork.play();
  });
}
function draw(){
  const v=s.view;
  if(v==='time')return;
  const t=Math.min(clockwork.seconds,playbackLimit());
  const displayed=v==='race'?s.depart+s.elapsed:s.localStart!=null?s.localStart+t:s.now;
  if(v==='island'||v==='flows'){
    const id=v==='island'?'lighting':'direction';
    const focus=String(Math.floor(s.now/3600));
    const el=$(id);
    if(el&&el.dataset.hour!==focus){
      el.dataset.hour=focus;
      for(const b of el.children)b.setAttribute('aria-pressed',b.dataset.key===focus);
    }
  }
  $('minute').value=t;fillRange($('minute'));$('clock').textContent=v==='tour'?Math.floor(t/60)+':'+String(Math.floor(t%60)).padStart(2,'0'):clock(displayed,true);$('minute').setAttribute('aria-valuetext',$('clock').textContent);
  if(extra.panels[v]){extra.draw(t);return}
  if(v==='race'){progress(s);return}
  if(aboard()&&!s.journey){map.draw(s);return}
  if(v==='flows'){if(lastHour!==Math.floor(s.now/3600))flowData();map.draw(s);return}
  if(v==='stress'&&s.incident){
    if(s.incident.row.t!==Math.floor(s.stressElapsed/60))updateEvent();
  }
  s.pair=data.snapshot(s);
  if(v==='reach')calcReach(false);
  if(aboard())ride.details();
  if((v==='compare'||v==='island')&&s.pair!==previousPair){
    trafficSummary();previousPair=s.pair;
  }
  if(aboard()&&ride.local())return;
  if((v==='island'||aboard())&&world)world.draw(s,true);
  else map.draw(s);
}
function onMap(point,radius){
  if(point&&s.view==='flows'){
    let nearest=null,best=radius;
    for(const site of s.communities.values()){
      const d=dist(xy(point),xy(site));
      if(d<best){nearest=site;best=d}
    }
    s.arcPlace=nearest&&nearest.id!==s.arcPlace?nearest.id:'all';
    $('area').value=s.arcPlace;flowData();
  }
  if(point&&s.view==='reach'){
    if(base.at(...xy(point))<.0001){note('Select a starting point on land');return}
    s.origin={...point,name:'Map pin',id:'pin'};$('origin').value='pin';note('');calcReach();
  }
  render();
}
function expand(value){
  $('theater').classList.toggle('expanded',value);
  $('expand').setAttribute('aria-label',value?'Close expanded view':'Expand simulation');
  $('expand').title=$('expand').getAttribute('aria-label');
  document.body.style.overflow=value?'hidden':'';
  render();
}
function init(){
  initClock();
  for(const b of document.querySelectorAll('#comparison-view [data-group]')){
    const group=document.createElement('optgroup');group.label=b.textContent;$('view-select').append(group);
    const id=b.dataset.group;
    for(const a of document.querySelectorAll('#views a[data-section="'+id+'"]'))group.append(new Option(a.textContent,a.dataset.scene));
  }
  const directory=$('view-library');
  for(const b of document.querySelectorAll('#comparison-view [data-group]')){
    const section=document.createElement('section'),label=document.createElement('h3');
    label.textContent=b.textContent;section.append(label);
    for(const link of document.querySelectorAll('#views a[data-section="'+b.dataset.group+'"]')){
      const item=document.createElement('a'),title=document.createElement('strong'),caption=document.createElement('span');
      item.href=link.getAttribute('href');title.textContent=link.textContent;caption.textContent=viewHints[link.dataset.scene];
      item.dataset.target=link.dataset.scene;item.append(title,caption);section.append(item);
      item.onclick=()=>directory.close();
    }
    $('view-list').append(section);
  }
  $('sim-directory').onclick=()=>{
    for(const link of directory.querySelectorAll('[data-target]'))link.setAttribute('aria-current',link.dataset.target===s.view?'page':'false');
    directory.showModal();
  };
  $('view-close').onclick=()=>directory.close();
  listen('view-select',v=>{
    $('view-select').value=s.view;
    const target=sceneLink(v);
    if(target)target.click();
  });
  $('date').min=data.gt.meta.startDate;$('date').max=data.gt.meta.endDate;
  map=map2D($('flat'),base.base,data,onMap);
  toggle('island-canvas',true);
  try{world=createIsland($('island-canvas'),$('labels'),base,data,flyTo)}
  catch(err){console.warn('Island unavailable',err)}
  const context={s,$,options,side,data,world,base,map,esc,select,switches,slider,listen,bindGroup,localClock,toggle,move,clockwork,light,render,note,key,expand,fillRange};
  extra=extraPanels(context);ride=rideControls(context);
  listen('date',v=>{
    if(!$('date').checkValidity()||!v){$('date').value=s.date;return}
    s.date=v;selectNetwork();show(s.view);
  });
  listen('plan',v=>{s.plan=v;selectNetwork();show(s.view)});
  listen('divider',v=>changeSplit(+v/100),'input');
  function moveSplit(e){const rect=$('screen').getBoundingClientRect();changeSplit((e.clientX-rect.left)/rect.width)}
  $('divider').onpointerdown=e=>{e.preventDefault();$('divider').focus({preventScroll:true});$('divider').setPointerCapture(e.pointerId);drag=true;moveSplit(e)};
  $('divider').onpointermove=e=>{if(drag){e.preventDefault();moveSplit(e)}};
  $('divider').onpointerup=$('divider').onpointercancel=()=>drag=false;
  $('expand').onclick=()=>expand(!$('theater').classList.contains('expanded'));
  document.addEventListener('keydown',e=>{if(e.key==='Escape'&&$('theater').classList.contains('expanded'))expand(false)});
  $('label-toggle').onclick=()=>{s.labels=!s.labels;$('label-toggle').setAttribute('aria-pressed',s.labels);render()};
  for(const [id,f] of [['plus',1.5],['minus',1/1.5]])$(id).onclick=()=>{(s.view==='island'&&world?world:map).zoom(f);render()};
  $('home').onclick=()=>{
    if(s.view==='island'&&world){fit();$('atlas-link').replaceChildren()}
    else{
      map.frame();
      if(s.view==='compare')$('focus').value=s.focus='all';
      if(s.view==='island'){$('locate').value='all';$('atlas-link').replaceChildren()}
    }
    render();
  };

  new ResizeObserver(()=>render()).observe($('screen'));
  toggle('loading',false);$('workspace').setAttribute('aria-busy','false');
}
function tick(){
  if(!active)return;
  if(requested||(world?.moving&&(s.view==='island'||s.view==='growth'||aboard()&&!ride.local()&&s.journey))||(s.area&&performance.now()-s.area.since<1150)){
    requested=false;draw();
  }
  frameId=requestAnimationFrame(tick);
}
function enter(view,source){
  live=source;
  const {trip}=source;
  active=true;
  s.now=s.depart=s.stressTime=trip.time;
  s.weight=trip.weight;s.mapRate=trip.rate||DEFAULT_DAY_RATE;
  s.corridor=trip.corridor==='all'?'west':trip.corridor;
  if(first)s.focus=query.has('corridor')?trip.corridor:'core';
  s.date=trip.date>=$('date').min&&trip.date<=$('date').max?trip.date:data.gt.meta.defaultDate;
  $('date').value=s.date;
  designOptions();
  const choice=first&&query.get('design');
  s.plan=choice&&[...$('plan').options].some(o=>o.value===choice)?choice:'draft';
  if(view==='compare'&&s.plan==='current')s.plan='draft';
  selectNetwork();
  if(first&&view==='ride'){
    s.lens=['cabin','left','right','front','follow','window'].includes(query.get('lens'))?query.get('lens'):'window';
    if(data.stationData.has(query.get('station')))s.boardRequest={stop:query.get('station')};
    s.view='ride';
  }
  if(view==='ferry')s.lens='deck';
  first=false;
  show(view);
  tick();
  if(previewFrame){
    // Each stop uses the real view and playhead. The parent owns the clock
    // so a single pause or seek also controls every vehicle in this frame.
    let scene=null;
    previewFrame.walkScene={
      has3D:!!world,
      render(id,t){
        const target=!world&&id!=='compare'?(id==='ride'?'board':'commute'):id;
        if(target!==scene){
          scene=target;
          s.now=27000;
          if(target==='ride'){
            s.lens='cabin';s.boardRequest={stop:'makaha',id:'eastWest',reverse:false};
          }
          if(target==='ferry'){s.ferryID='ewaHonoluluFerry';s.lens='deck';s.reverse=false}
          if(target!==s.view)show(target);
        }
        if(scene==='compare'){
          move(27000+t*10);
          const phase=Math.max(0,Math.min(1,(t-1)/6));
          changeSplit(s.calm?.5:.5+.34*Math.cos(phase*Math.PI));
        }else if(scene==='ride'&&s.journey){
          const lens=t<4.7?'cabin':'front';
          if(s.lens!==lens){
            s.lens=lens;toggle('window-frame',lens==='front');
            for(const b of $('lens').children)b.setAttribute('aria-pressed',b.dataset.key===lens);
          }
          move(1+t*9);
        }else if(scene==='ferry'&&s.journey){
          move(s.journey.route.span-200+t*21);
        }else if(scene==='board')move(27000+t*37);
        else if(scene==='commute')move(playbackLimit()*(.08+t*.1));
        else throw new Error('No scheduled trip for this view');
      },
    };
  }else if(!s.calm&&['island','flows','board'].includes(s.view))clockwork.play();
}
function context(){
  if(!active)return;
  const dayClock=['compare','island','reach','flows','board'].includes(s.view);
  return {...live.trip,time:s.view==='commute'?s.startAt:dayClock?Math.min(86399,Math.floor(s.now)):live.trip.time,
    corridor:['west','ewa','central','windward','coast','all'].includes(s.focus)?s.focus:live.trip.corridor,
    date:s.date,rate:s.mapRate,weight:s.weight};
}
function leave(){
  const trip=context();
  active=false;cancelAnimationFrame(frameId);
  clockwork.pause();ride.dispose();extra.reset();expand(false);
  return trip;
}
export async function prepareViews(){
  [data,base]=await Promise.all([loadIsland(),loadSurface()]);
  init();
  return {get active(){return active}, island:data,enter, open:show, context, leave, pause:()=>clockwork.pause(),
    setJourney(journey){s.plannedTrip=journey;s.now=journey.time;s.date=journey.date},
    tripNetwork(date,time){
      clockwork.pause();
      if(s.date!==date){s.date=date;$('date').value=date;selectNetwork()}
      if(['compare','island','reach','flows','board'].includes(s.view))move(time);
      const reference=s.proposalsOnly?buildStudy({},s.dayType).current.result:s.reference;
      return {reference,result:s.result,settings:s.planSettings,proposalsOnly:s.proposalsOnly,
        projects:s.plan==='current'?null:s.entry.roadProjects,title:$('plan').selectedOptions[0].textContent};
    }
  };
}
