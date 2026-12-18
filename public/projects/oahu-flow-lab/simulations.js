import {buildStudy,clamp,fmt,clock,xy,dist,timetables,skylineRuns,scheduleTrip,movement,ridePosition,CORRIDORS,nextRun} from './motion-model.js';
import {loadIsland,paint} from './motion-traffic.js';
import {map2D,reachColors} from './motion-map.js';
import {loadSurface,createIsland} from './motion-island.js';
import {createStation3DViewer} from './station-3d-viewer.js?v=4.1.0';
import {createPlaybackClock} from './playback-clock.js?v=3.13.2';
import {accessGraph,driveGraph,transitReach,drive,reachPlaces} from './motion-routing.js';
import {MARKET_CENTERS as places} from './rail-model.js?v=3.17.0';
import {events,testEvent} from './motion-stress.js';
import {impact,progress,race,stat,bar} from './motion-analysis.js';

const $=id=>document.getElementById(id), options=$('options'), side=$('insights'), query=new URLSearchParams(location.search);
const esc=x=>String(x??'').replace(/[<>&"']/g,ch=>({'<':'&lt;','>':'&gt;','&':'&amp;','"':'&quot;',"'":'&#39;'}[ch]));
const get=(obj,k,d)=>Object.hasOwn(obj,k)?k:d;
const opt=(id,name,sel)=>`<option value="${esc(id)}" ${sel===id?'selected':''}>${esc(name)}</option>`;
const select=(id,title,items,value)=>`<label>${title}<select id="${id}">${Object.entries(items).map(([k,v])=>opt(k,v,String(value))).join('')}</select></label>`;
const slider=(id,title,min,max,step,value,unit='')=>`<label><span class="row"><span>${title}</span><strong id="${id}-value">${value}${unit}</strong></span><input type="range" id="${id}" min="${min}" max="${max}" step="${step}" value="${value}"></label>`;
const switches=(id,items,sel,duo=false)=>`<div id="${id}" class="switches ${duo?'duo':''}">${Object.entries(items).map(([key,label])=>`<button type="button" data-key="${esc(key)}" aria-pressed="${key===String(sel)}">${esc(label)}</button>`).join('')}</div>`;
const legend=items=>items.map(([name,color])=>`<span><i class="swatch" style="--swatch:${color}"></i>${esc(name)}</span>`).join('');
const headings={island:'Oʻahu in motion',compare:'Before & after',race:'Race your commute',reach:'How far can you go?',flows:'Where people travel',ride:'Ride along',time:'Time back',stress:'Stress tests'};
const modeNames={car:'Car',bus:'Bus',rail:'Rail',ferry:'Ferry'};
const selectedView=()=>get(headings,location.hash.slice(1),'island');
const defaultTime=query.has('time')&&Number.isFinite(+query.get('time'))?clamp(+query.get('time'),0,86399):27000;
const entries={},s={
  view:selectedView(),plan:'coordinated',entry:{},dayType:'weekday',date:'2026-12-07',now:defaultTime,
  split:.5,labels:true,playing:false,weight:[5,20,50].includes(+query.get('weight'))?+query.get('weight'):5,
  budget:30,travel:'proposal',origin:places.kapolei,arcMode:'all',arcPlace:'all',
  corridor:CORRIDORS.find(c=>c.id===query.get('corridor'))?.id||'west',preset:'rail',depart:defaultTime,elapsed:0,
  back:{minutes:30,days:250,people:1,daily:7,origin:'kapolei'},lens:'follow',stop:'makaha',routeID:'eastWest',reverse:false,
  event:'crash',duration:45,ferryLoad:60,volume:100,stressTime:defaultTime,stressElapsed:0
};
let data,base,map,world,clockwork,station,requested=true,drag=false,rideReady=false;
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
  const study=buildStudy(s.entry,s.dayType);
  s.reference=study.current.result;
  s.proposalsOnly=s.entry.busStudyEnabled===false;
  s.result=study[s.proposalsOnly?'coordinated':entries[s.plan]?study.selected.id:s.plan].result;
  s.planSettings=study.plan;s.routes=timetables(s.result);
  planGraph=null;rideReady=false;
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
  if(query.get('source')==='explorer'){
    const item=JSON.parse(sessionStorage.getItem('oahu-motion-corridor')||'null');
    if(item?.config&&item.config.corridor===s.corridor){
      s.explorer=item;
      s.preset='explorer';
    }
  }
  const draft=JSON.parse(sessionStorage.getItem('oahu-motion-draft')||'null');
  const saved=JSON.parse(localStorage.getItem('oahu-rail-designs-v1')||'[]');
  const add=(id,label,entry)=>{
    if(!entry?.lines?.length)return;
    entries[id]=entry;$('plan').add(new Option(label,id));
  };
  add('draft','From Transit Designer',draft);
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
  if(s.view==='stress')return Math.min(86399-s.stressTime,(s.incident.test.every.length-1)*60);
  if(s.view==='race')return s.maxRace;
  if(s.view==='ride'&&s.journey)return s.journey.end-s.journey.begin;
  return 86399;
}
function move(value,play=false){
  const t=clamp(value,0,playbackLimit());
  clockwork.seek(t);
  if(play&&!$('toggle').disabled&&!matchMedia('(prefers-reduced-motion: reduce)').matches)clockwork.play();
  render();
}
function motionFrame({seconds,playing}){
  const t=Math.min(playbackLimit(),seconds);
  if(s.view==='race')s.elapsed=t;
  else if(s.view==='stress'){s.stressElapsed=t;s.now=Math.min(86399,s.stressTime+t)}
  else if(s.view==='ride'&&s.journey)s.now=s.journey.start+s.journey.begin+t;
  else s.now=t;
  if(playing&&seconds>=playbackLimit())clockwork.pause();
  render();
}
function setSpeed(rate){clockwork.setRate(+rate);$('rate').value=String(rate)}
function fillRange(el){
  const span=Number(el.max)-Number(el.min);
  el.style.setProperty('--progress',(span?100*(el.value-el.min)/span:0)+'%');
}
function initClock(){
  options.addEventListener('input',e=>{if(e.target.type==='range')fillRange(e.target)});
  clockwork=createPlaybackClock({seconds:s.now,onFrame:motionFrame,onPlayingChange:playing=>{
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
  listen('rate',v=>{setSpeed(v);if(!['ride','stress','race'].includes(s.view))s.mapRate=+v});
}
const livery=()=>[['1 dot ≈ '+s.weight+' cars',paint.free],['Heavy',paint.heavy],['Bus',paint.bus],['Rail',s.view==='island'?'#ffda89':paint.rail],['Ferry',paint.ferry]];
function layerControls(){
  listen('weight',v=>{s.weight=+v;s.pair=data.snapshot(s,true);key(livery());render()});
}
const weightControl=()=>select('weight','Cars per dot',{5:'5 · Detailed',20:'20 · Balanced',50:'50 · Light'},s.weight);
function islandPanel(){
  const stops=Array.from(data.stationData.values());
  const locations={all:'Whole island',merge:'H-1 / H-2 merge',harbor:'Pearl Harbor',...names(stops)};
  options.innerHTML=`<h2>Explore the island</h2>${select('locate','Fly to',locations,'all')}
    ${weightControl()}<div id="atlas-link"></div><p>Drag to orbit. Pinch or scroll to zoom. Select a station to move closer.</p>
    ${switches('lighting',{6:'Sunrise',12:'Noon',18:'Sunset',21:'Night'},-1,true)}`;
  layerControls();key(livery());
  bindGroup('lighting',h=>move(+h*3600,true));
  listen('locate',id=>{
    if(id==='all'){fit();$('atlas-link').replaceChildren();return}
    let p=id==='merge'?{lat:21.396,lon:-157.993}:id==='harbor'?{lat:21.355,lon:-157.961}:data.stationData.get(id)?.proposed;
    if(p)flyTo({...p,id});
  });
  const surface=!!world;
  if(world)world.fly(null,null,true);else map.frame();
  toggle('island-canvas',surface);toggle('flat',!surface);
  if(!surface)note('3D needs WebGL. Showing the island in 2D.');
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
  $('plan-wrap').hidden=false;
  options.innerHTML=`<h2>Same place, same time</h2>
   ${select('focus','Map focus',{core:'Pearl City to town',west:'Kapolei',wind:'Windward',town:'Honolulu',all:'Whole island'},'core')}
   ${weightControl()}<p>Drag the divider to compare ${s.proposalsOnly?'roads alone':'current service'} on the left with the chosen network on the right.</p>`;
  listen('focus',v=>{
    const p={core:null,west:places.kapolei,wind:places.kaneohe,town:places.downtown}[v];
    if(v==='core')fit();else map.frame(p?xy(p):null,p?4:1);render();
  });
  layerControls();toggle('split',true);key(livery());
  $('before-title').textContent=s.proposalsOnly?'Roads only':'Current';
  $('after-title').textContent=$('plan').selectedOptions[0].textContent;
  changeSplit(s.split);fit();
}
function changeSplit(v){
  s.split=clamp(v,.03,.97);$('cut').style.left=s.split*100+'%';
  $('divider').value=s.split*100;render();
}
function trafficSummary(){
  const a=s.pair.baseline.summary,b=s.pair.design.summary;
  if(s.view==='compare'){
    const diff=a.carsOnRoad-b.carsOnRoad;
    side.innerHTML=`<span class="small-cap">Modeled cars on roads</span><strong class="lead-num">${Math.abs(diff)<.5?'No change':fmt(Math.abs(diff))+(diff>=0?' fewer':' more')}</strong>
      ${stat(s.proposalsOnly?'Roads only':'Current',fmt(a.carsOnRoad))}${stat('Selected network',fmt(b.carsOnRoad))}
      ${stat('Slow roads · km',fmt(a.congestedKm)+' → '+fmt(b.congestedKm))}${stat('Mean road speed',fmt(a.avgSpeedMph,1)+' → '+fmt(b.avgSpeedMph,1)+' mph')}
      <p>Islandwide estimates. The divider changes how much of each map you see.</p>`;
  }else{
    const active=data.vehicles(s,true);
    side.innerHTML=`<span class="small-cap">Modeled cars on roads</span><strong class="lead-num">${fmt(b.carsOnRoad)}</strong>${Object.entries(modeNames).slice(1).map(([m,n])=>stat(n==='Rail'?'Trains':n==='Bus'?'Buses':'Ferries',active.filter(p=>p.mode===m).length)).join('')}<a href="#ride">Ride a train →</a>`;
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
  const rows=movement(s.result,s.now/3600);
  s.arcs=rows.filter(r=>(s.arcMode==='all'||s.arcMode===r.mode)&&(s.arcPlace==='all'||[r.a.id,r.b.id].includes(s.arcPlace)));
  const pairs=new Map();
  for(const {a,b,n} of s.arcs){const k=a.name+' → '+b.name;pairs.set(k,(pairs.get(k)||0)+n)}
  const top=[...pairs].sort((a,b)=>b[1]-a[1]).slice(0,4);
  side.innerHTML=`<span class="small-cap">Person trips this hour</span><strong class="lead-num">${fmt(s.arcs.reduce((n,r)=>n+r.n,0))}</strong>
    ${top.map(([k,v])=>stat(esc(k),fmt(v))).join('')}
    <p>Wider streams carry more people. Arrows show direction between sample communities.</p>`;
  key(Object.entries(modeNames).filter(([k])=>s.arcMode==='all'||s.arcMode===k).map(([k,v])=>[v,paint[k]]));render();
}
function flowsPanel(){
  s.communities=new Map(s.result.markets.flatMap(m=>[m.origin,m.destination]).map(p=>[p.id,p]));
  const locations=names([...s.communities.values()]);
  if(!s.communities.has(s.arcPlace))s.arcPlace='all';
  options.innerHTML=`<h2>Follow the commute</h2>${select('movement','Transportation',{all:'All modes',...modeNames},s.arcMode)}
    ${select('area','Community',{all:'All communities',...locations},s.arcPlace)}
    ${switches('direction',{7:'Morning',17:'Evening'},-1)}<p>Modeled travel between ${s.result.markets.length} pairs of places. Tap a community to focus on its trips. Tap again to reset.</p>`;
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
  const cases={...(fromExplorer?{explorer:'From Island Explorer'}:{}),baseline:'Current setup',bus:'Better bus service',...(r.railAvailable?{rail:'Connected rail'}:{}),balanced:'Bus + rail upgrades',road:'One more lane'};
  if(!r.railAvailable)cases.balanced='More bus riders';
  options.innerHTML=`<h2>Try a trip</h2>${select('corridor','Corridor',Object.fromEntries(CORRIDORS.map(c=>[c.id,c.name.replace('→','↔')])),s.corridor)}
  ${select('preset','Island Explorer scenario',cases,s.preset)}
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
  $('toggle').disabled=$('begin').disabled;
  $('minute').disabled=$('begin').disabled;
  if(!test.available){
    side.innerHTML=`<p>${test.eligible?'No active service or demand for this event. Change the network or start time.':'Choose a weekday from 5:30 am to 8:59 am to test the zipper lane.'}</p>`;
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
const localLens=()=>s.lens==='platform'||s.lens==='street';
function clearStation(){
  if(station){station.destroy();station=null}
  toggle('station-view',false);$('station-view').replaceChildren();
}
function ridePanel(reset=false){
  const runs=s.rideRoutes;
  const service=runs.find(r=>r.l.id===s.routeID&&r.reverse===s.reverse)||runs.find(r=>r.reverse===s.reverse)||runs[0];
  clearStation();
  if(!service||!world){
    s.journey=null;options.innerHTML='<h2>Ride along</h2><p>Choose a network with operating trains and a WebGL-enabled browser.</p>';
    toggle('flat',true);toggle('island-canvas',false);toggle('scrub',false);map.frame();return;
  }
  s.routeID=service.l.id;s.reverse=service.reverse;
  const old=s.journey;
  let start=old&&old.service===service?old.start:nextRun(service,s.now);
  if(start===null||(!service.timetable&&start+service.span>86399))start=service.start;
  const route=scheduleTrip(service,start);
  const calls=route.calls.filter(c=>data.stationData.has(c.id)&&c.id!=='upperkalihi');
  if(!calls.length&&localLens())s.lens='follow';
  if(!calls.find(c=>c.id===s.stop))s.stop=calls[0]?.id;
  const stationIndex=route.calls.findIndex(c=>c.id===s.stop);
  const call=route.calls[stationIndex]||route.calls[0];
  const begin=localLens()?Math.max(0,call.arrive-18):0;
  const end=localLens()?Math.min(route.span,call.depart+20):Math.min(route.span,86399-start);
  s.journey={route,service,start,call,stationIndex,begin,end};
  const lineList=Object.fromEntries(runs.map(r=>[r.l.id,r.l.name]));
  options.innerHTML=`<h2>Choose a train</h2>${select('ride-line','Rail service',lineList,s.routeID)}
    ${select('travel-dir','Destination',Object.fromEntries(runs.filter(r=>r.l===route.l).map(r=>[r.reverse?'back':'out',r.calls.at(-1).name])),s.reverse?'back':'out')}
    <label>Departure<select id="run-start"></select></label>
    ${switches('lens',{follow:'Follow train',window:'Passenger',...(calls.length?{platform:'Platform',street:'Street'}:{})},s.lens,true)}
    ${calls.length?select('station','Go to a station',names(calls),s.stop):''}
    <p>${localLens()?'Drag for a 360° view. Playback follows this stop.':route.timetable?'Full-length Skyline departures from the selected service date.':'Follow a planned run from the first stop through its last arrival.'}</p>`;
  const starts=route.timetable?Array.from(route.timetable.keys()):[];
  if(!route.timetable)for(let t=route.start;t<route.end&&t+route.span<=86399;t+=route.interval)starts.push(t);
  for(const t of starts){
    const o=new Option(clock(t),String(t));o.selected=Math.abs(t-start)<.1;$('run-start').add(o);
  }
  listen('run-start',v=>{s.journey.start=+v;ridePanel(true)});
  listen('ride-line',v=>{s.routeID=v;s.reverse=false;s.stop=null;ridePanel(true)});
  listen('travel-dir',v=>{s.reverse=v==='back';s.stop=null;ridePanel(true)});
  bindGroup('lens',v=>{
    const wasLocal=localLens();s.lens=v;
    if(localLens()&&!wasLocal){
      const closest=calls.slice().sort((a,b)=>Math.abs(a.arrive-(s.now-start))-Math.abs(b.arrive-(s.now-start)))[0];
      s.stop=closest.id;
    }
    ridePanel(localLens());
  });
  if($('station'))listen('station',v=>{s.stop=v;ridePanel(true)});
  toggle('station-view',localLens());toggle('island-canvas',!localLens());toggle('flat',false);toggle('labels',false);toggle('window-frame',s.lens==='window');
  let t=reset||!rideReady||old?.service!==service?call.arrive:clamp(s.now-start,0,route.span);
  if(!reset&&!rideReady&&!localLens())t=0;
  if(localLens()){
    const label=stationIndex===0?'Depart':stationIndex===route.calls.length-1?'Arrive':'At station';
    localClock('Station clock',end-begin,[[0,clock(start+begin,true)],...(call.arrive>begin&&call.arrive<end?[[call.arrive-begin,label]]:[]),[end-begin,clock(start+end,true)]]);
    t=begin;
  }else localClock('Trip clock',route.span,[[0,'Departure'],[route.span/2,Math.floor(route.span/120)+' min'],[route.span,'Arrival']]);
  rideReady=true;
  if(localLens()){
    setSpeed(1);const st=data.stationData.get(call.id);
    const spot=s.lens==='platform'?'platform':st.id==='kapolei'?'bus':'opposite';
    station=createStation3DViewer($('station-view'),st,{embedded:true,spot,light:light()});
  }else if(clockwork.rate===1)setSpeed(60);
  move(t-begin);rideDetails();
}
function rideDetails(){
  if(!s.journey)return;
  const {route,start,call}=s.journey,t=clamp(s.now-start,0,route.span),p=ridePosition(route,t);
  const next=route.calls[p.i+1];
  const here=t>=route.span?next:p.stopped?route.calls[p.i]:next;
  const label=t>=route.span?'Arrived':p.stopped?'At station':'Next stop';
  const msg=localLens()?call.name+' · '+(t<call.arrive?'Approaching':t>call.depart?'Departing':'At platform'):label+' · '+here.name;
  if($('scene-note').textContent!==msg)note(msg);
  if(localLens()&&station){
    const offset=t<call.arrive?t-call.arrive:Math.max(0,t-call.depart);
    station.animate(offset,light(),t-call.arrive);
  }
  const sig=[route.l.id,route.reverse,p.i,label,call.id,Math.floor(t/5),s.lens,start].join();
  if(side.dataset.ride===sig)return;side.dataset.ride=sig;
  side.innerHTML=`<span class="small-cap">${label}</span><strong>${esc(here.name)}</strong>${bar(t,route.span,'#398465')}
  ${localLens()?stat('Station',esc(call.name))+stat(call.arrive===0?'Departure':'Arrival',clock(start+call.arrive,true)):stat('Trip duration',fmt(route.span/60,1)+' min')+stat('End of run',clock(start+route.span))}
  ${data.stationData.has(call.id)?`<a href="stations.html?station=${encodeURIComponent(call.id)}&amp;view=3d&amp;spot=${s.lens==='street'?(call.id==='kapolei'?'bus':'opposite'):'platform'}&amp;light=${light()}">Explore ${esc(call.name)} in the atlas ↗</a>`:''}
  ${localLens()?`<button class="action" id="return-stop">${call.arrive===0?'Watch this departure':'Watch this arrival'}</button>`:''}`;
  if($('return-stop'))$('return-stop').onclick=()=>{move(0);clockwork.play()};
}
const panels={island:islandPanel,compare:comparePanel,flows:flowsPanel,ride:ridePanel,reach:reachPanel,time:backPanel,race:racePanel,stress:stressPanel};
function show(view){
  const resume=s.playing&&['island','compare','reach','flows'].includes(s.view)&&['island','compare','reach','flows'].includes(view);
  clockwork.pause();clearStation();s.view=view;
  $('view-select').value=view;
  $('toggle').disabled=false;$('minute').disabled=false;
  s.area=null;s.incident=null;s.journey=null;lastHour=-1;previousPair=null;
  const stats=view==='time'||view==='race';
  const nav=document.querySelectorAll('#views a');
  for(const a of nav){
    if(a.hash==='#'+view){
      a.setAttribute('aria-current','page');
      const x=a.offsetLeft;
      if(x<$('views').scrollLeft||x+a.offsetWidth>$('views').scrollLeft+$('views').clientWidth)$('views').scrollLeft=Math.max(0,x-10);
    }else a.removeAttribute('aria-current');
  }
  $('heading').textContent=headings[view];$('workspace').dataset.view=view;
  options.replaceChildren();side.replaceChildren();delete side.dataset.ride;
  note('');key([]);
  for(const id of ['window-frame','split','flat','island-canvas','labels','analysis','station-view'])toggle(id,false);
  toggle('plan-wrap',view!=='race');toggle('date-wrap',view!=='time');
  toggle('scrub',view!=='time');toggle('analysis',stats);
  toggle('map-actions',!stats&&view!=='ride');toggle('expand',!stats);
  if(!stats&&view!=='ride')toggle('flat',view!=='island'||!world);
  allDayClock();
  if(view!=='ride'&&view!=='stress'&&view!=='race')move(s.now);
  if(view==='ride'||view==='race'||view==='stress')setSpeed(view==='ride'?60:150);
  else setSpeed(s.mapRate||60);
  if(view==='stress')s.stressTime=Math.floor(s.now/60)*60;
  if(view==='race'&&!s.raceView)s.depart=Math.floor(s.now/60)*60;
  s.pair=data.snapshot(s,true);
  rideReady=false;panels[view]();
  options.querySelectorAll('input[type=range]').forEach(fillRange);
  render();draw();if(resume)clockwork.play();
}
function draw(){
  const v=s.view;
  if(v==='time')return;
  const t=clockwork.seconds;
  const displayed=v==='race'?s.depart+s.elapsed:s.now;
  if(v==='island'||v==='flows'){
    const id=v==='island'?'lighting':'direction';
    const focus=String(Math.floor(s.now/3600));
    const el=$(id);
    if(el&&el.dataset.hour!==focus){
      el.dataset.hour=focus;
      for(const b of el.children)b.setAttribute('aria-pressed',b.dataset.key===focus);
    }
  }
  $('minute').value=t;fillRange($('minute'));$('clock').textContent=clock(displayed,true);$('minute').setAttribute('aria-valuetext',clock(displayed,true));
  if(v==='race'){progress(s);return}
  if(v==='ride'&&!s.journey){map.draw(s);return}
  if(v==='flows'){if(lastHour!==Math.floor(s.now/3600))flowData();map.draw(s);return}
  if(v==='stress'&&s.incident){
    if(s.incident.row.t!==Math.floor(s.stressElapsed/60))updateEvent();
  }
  s.pair=data.snapshot(s);
  if(v==='reach')calcReach(false);
  if(v==='ride')rideDetails();
  if((v==='compare'||v==='island')&&s.pair!==previousPair){
    trafficSummary();previousPair=s.pair;
  }
  if(v==='ride'&&localLens())return;
  if((v==='island'||v==='ride')&&world)world.draw(s,true);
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
  for(const a of document.querySelectorAll('#views a'))$('view-select').add(new Option(a.textContent,a.hash.slice(1)));
  listen('view-select',v=>location.hash=v);
  try{designOptions()}catch{}
  s.plan=[...$('plan').options].some(o=>o.value===query.get('design'))?query.get('design'):'coordinated';
  $('date').min=data.gt.meta.startDate;$('date').max=data.gt.meta.endDate;
  const date=query.get('date');
  s.date=date&&date>=$('date').min&&date<=$('date').max?date:data.gt.meta.defaultDate;
  function matchDay(){
    const type=entries[s.plan]?.busPlan?.dayType;
    if(!['saturday','sunday','weekday'].includes(type)||entries[s.plan].busStudyEnabled===false)return;
    const weekday=new Date(s.date+'T12:00:00Z').getUTCDay();
    if(type===(weekday===0?'sunday':weekday===6?'saturday':'weekday'))return;
    const start=new Date(data.gt.meta.defaultDate+'T12:00:00Z');
    const wanted={weekday:1,saturday:6,sunday:0}[type];
    start.setUTCDate(start.getUTCDate()+(wanted-start.getUTCDay()+7)%7);
    s.date=start.toISOString().slice(0,10);$('date').value=s.date;
  }
  if(!date)matchDay();
  $('date').value=s.date;
  selectNetwork();
  map=map2D($('flat'),base.base,data,onMap);
  toggle('island-canvas',true);
  try{world=createIsland($('island-canvas'),$('labels'),base,data,flyTo)}
  catch(err){console.warn('Island unavailable',err)}
  listen('date',v=>{
    if(!$('date').checkValidity()||!v){$('date').value=s.date;return}
    s.date=v;selectNetwork();show(s.view);
  });
  listen('plan',v=>{s.plan=v;matchDay();selectNetwork();show(s.view)});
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
    else map.frame();
    render();
  };
  window.addEventListener('hashchange',()=>{expand(false);show(selectedView())});
  new ResizeObserver(()=>render()).observe($('screen'));
  toggle('loading',false);$('workspace').setAttribute('aria-busy','false');
  show(s.view);
  function tick(){
    if(requested||(world?.moving&&(s.view==='island'||s.view==='ride'&&!localLens()&&s.journey))||(s.area&&performance.now()-s.area.since<1150)){
      requested=false;draw();
    }
    requestAnimationFrame(tick);
  }
  tick();
  if(!matchMedia('(prefers-reduced-motion: reduce)').matches&&['island','compare','flows'].includes(s.view))clockwork.play();
}
Promise.all([loadIsland(),loadSurface()]).then(([assets,surface])=>{data=assets;base=surface;init()}).catch(error=>{
  console.error(error);
  toggle('loading',true);$('loading').textContent='Could not prepare the simulations. '+error.message;
  const retry=document.createElement('button');retry.textContent='Reload';retry.className='solid';retry.onclick=()=>location.reload();$('loading').append(retry);
});
