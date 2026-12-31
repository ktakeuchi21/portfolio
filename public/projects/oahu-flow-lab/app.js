import {installTripPlanner} from './trip-planner.js?v=5.12.0';
import {updateToday} from './lane-panel.js?v=5.7.0';
import {masksFor} from './motion-model.js?v=5.7.0';
import {serviceTraffic} from './rail-traffic.js?v=5.7.0';
import {buildBusIntegrationStudy} from './bus-integration-model.js?v=5.7.0';
import {normalizeFare} from './fare-policy.js?v=5.3.0';
import {serviceDay,readTrip,tripURL} from './trip-context.js?v=5.11.1';
import {installWalkthrough} from './walkthrough.js?v=5.6.0';
import {CORRIDORS,DEFAULTS,PRESETS,METHODOLOGY,simulate} from './model.js?v=5.7.0';
import {createRoadModel,dayTypeForDate,ISLAND_METHODOLOGY} from './island-model.js?v=5.7.0';
import {activeTrips,vehiclePosition,tripsForDate,tripTimeRange,decodeTripTimes,upcomingDepartures} from './transit-engine.js';
import {createNetworkMap,normalizeRoadName} from './network-map.js?v=5.11.1';
import {createCarFlowModel,CAR_FLOW_METHODOLOGY} from './car-flow.js?v=5.7.0';
import {createPlaybackClock,DEFAULT_DAY_RATE} from './playback-clock.js?v=5.11.1';
const $=id=>document.getElementById(id),nf=new Intl.NumberFormat('en-US',{maximumFractionDigits:0});
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const presetNames={baseline:'Current setup',bus:'Better bus service',rail:'Connected rail',balanced:'A balanced network',road:'One more road lane',custom:'Custom scenario'};
const numeric=['demand','busHeadway','railHeadway','transitShift','occupancy'],booleans=['zipper','busPriority','railExtension','extraLane'];
let config={...DEFAULTS},focus='all',serviceDate=$('service-date').value,preset='baseline',capitalFactor=1,operatingFactor=1;
let roadModel,roadMeta,carFlowModel,carSnapshot,transit,routeById=new Map(),stopById=new Map(),snapshot,vehicles=[],dateTrips=[],current,baseline,selectedRoad=null,selectedStop=null,routeFilter='all',roadNames=[];
let tripConditions,playback,dayRate=DEFAULT_DAY_RATE,toastTimer,updateQueued=false,lastDate='',lastRoadKey='',lastServiceMinute=-1,lastModelMinute=-1,lastFrameSecond=-1,disposed=false;
const initialInspection=$('road-detail-content').innerHTML;
const reduced=matchMedia('(prefers-reduced-motion: reduce)');
let carPrefs={visible:true,moving:!reduced.matches,markerWeight:5,motionScale:DEFAULT_DAY_RATE,presentation:'dots'};
try{const s=JSON.parse(localStorage.getItem('oahu-flow-v2'));if(s?.version===2){focus=['all',...CORRIDORS.map(c=>c.id)].includes(s.focus)?s.focus:'all';serviceDate=/^\d{4}-\d{2}-\d{2}$/.test(s.serviceDate)?s.serviceDate:serviceDate;preset=presetNames[s.preset]?s.preset:'baseline';for(const k of numeric.concat('hour')){const e=$(k),n=Number(s.config?.[k]);if(Number.isFinite(n))config[k]=Math.max(+e.min,Math.min(k==='hour'?86399/3600:+e.max,n));}for(const k of booleans)if(typeof s.config?.[k]==='boolean')config[k]=s.config[k];config.corridor=focus==='all'?'west':focus;capitalFactor=Math.max(.5,Math.min(2,+s.capitalFactor||1));operatingFactor=Math.max(.5,Math.min(2,+s.operatingFactor||1));if(typeof s.carPrefs?.visible==='boolean')carPrefs.visible=s.carPrefs.visible;if(typeof s.carPrefs?.moving==='boolean')carPrefs.moving=s.carPrefs.moving&&!reduced.matches;if(s.carPrefs?.presentation==='dots'&&[1,5,20,50].includes(s.carPrefs?.markerWeight))carPrefs.markerWeight=s.carPrefs.markerWeight;}}catch{}
// A scenario is a separate experiment. Reopening the home map always
// starts with current service, keeping the last experiment on this device.
const arrival=readTrip(location.search);
if(arrival.corridor)focus=arrival.corridor;
if(arrival.date)serviceDate=arrival.date;
if(arrival.weight)carPrefs.markerWeight=arrival.weight;
if(arrival.rate)dayRate=arrival.rate;
let experiment=null;
try{experiment=JSON.parse(localStorage.getItem('oahu-corridor-v1'))}catch{}
if(!experiment && (preset!=='baseline'||config.demand!==100))experiment={config,preset,capitalFactor,operatingFactor};
config={...DEFAULTS,corridor:focus==='all'?'west':focus,hour:(arrival.time??config.hour*3600)/3600};
preset='baseline';capitalFactor=operatingFactor=1;
const references=new Map();
let proximity;
function referenceFor(dayType,closed){
 const key=dayType+':'+closed;
 if(!references.has(key)){
  const study=buildBusIntegrationStudy({plan:{dayType,scenario:'current'},farePlan:normalizeFare(),
   lanePlan:closed?{zipper:{enabled:false}}:undefined});
  references.set(key,study.selected.result);
 }
 return references.get(key);
}
carPrefs.moving=false;carPrefs.motionScale=dayRate;
function clock(seconds){const m=Math.floor((Math.round(seconds)+86400)%86400/60),h=Math.floor(m/60);return `${h%12||12}:${String(m%60).padStart(2,'0')} ${h<12?'AM':'PM'}`;}
function renderClock(seconds){const t=Math.min(86399,Math.max(0,Math.floor(seconds))),h=Math.floor(t/3600),m=Math.floor(t%3600/60);$('time-value').textContent=`${h%12||12}:${String(m).padStart(2,'0')}:${String(t%60).padStart(2,'0')}`;$('time-ampm').textContent=h<12?'AM':'PM';$('hour').value=Math.floor(t/60);$('hour').style.setProperty('--progress',`${t/86399*100}%`);$('hour').setAttribute('aria-valuetext',`${h%12||12}:${String(m).padStart(2,'0')}:${String(t%60).padStart(2,'0')} ${h<12?'AM':'PM'} Hawaiʻi time`);}
function dateLabel(date){return new Date(date+'T12:00:00Z').toLocaleDateString('en-US',{weekday:'long',month:'short',day:'numeric',timeZone:'UTC'});}
function money(n){const sign=n<0?'−':'';n=Math.abs(n);return sign+(n>=1000?`$${(n/1000).toFixed(1)}B`:n<.05?'$0':`$${n.toFixed(n<10?1:0)}M`);}
function toast(text){$('toast').textContent=text;$('toast').classList.add('visible');clearTimeout(toastTimer);toastTimer=setTimeout(()=>$('toast').classList.remove('visible'),4000);}
let showingWalkthrough=false;
function save(){if(showingWalkthrough)return;try{
 if(preset!=='baseline'||config.demand!==100||capitalFactor!==1||operatingFactor!==1){
  experiment={config:{...config},preset,capitalFactor,operatingFactor};
 }
 if(experiment)localStorage.setItem('oahu-corridor-v1',JSON.stringify(experiment));
 localStorage.setItem('oahu-flow-v2',JSON.stringify({version:2,config,focus,serviceDate,preset,capitalFactor,operatingFactor,carPrefs}));}catch{}}
function sync(){numeric.forEach(k=>$(k).value=config[k]);booleans.forEach(k=>$(k).checked=config[k]);$('corridor').value=focus;$('preset').value=preset;$('service-date').value=serviceDate;$('hour').value=Math.round(config.hour*60);$('capitalFactor').value=capitalFactor;$('operatingFactor').value=operatingFactor;syncCars();}
function requestUpdate(){if(updateQueued||disposed)return;updateQueued=true;requestAnimationFrame(()=>{updateQueued=false;if(!disposed)update();});}
let geo;
try{geo=createNetworkMap($('map-container'),{onRoad:(feature,result)=>{selectedRoad=feature;showRoad(feature,result);},onStop:stop=>selectStop(stop,true),onVehicle:record=>showVehicle(record)});}catch(error){$('map-loading').innerHTML='<b>The map could not start.</b><small>Reload this page to retry.</small>';console.error(error);}

function syncCars(){
 $('layer-cars').checked=carPrefs.visible;$('car-weight').value=carPrefs.markerWeight;$('car-speed').value=carPrefs.motionScale;
 const moving=Boolean(playback?.playing);
 $('car-motion-text').textContent=moving?'Pause day':'Resume day';$('car-motion-icon').textContent=moving?'Ⅱ':'▷';
 $('car-motion').setAttribute('aria-pressed',String(moving));
 $('car-motion').disabled=false;
 const action=moving?'Pause all vehicle motion':'Resume day playback';$('car-motion').setAttribute('aria-label',action);$('car-motion').title=action;
 $('car-speed').disabled=false;$('car-speed').title='Playback speed for traffic dots, buses, and trains.';$('day-speed').value=dayRate;
 $('car-weight-label').textContent=carPrefs.visible?`1 dot = ${carPrefs.markerWeight} ${carPrefs.markerWeight===1?'car':'cars'}`:'Traffic dots off';
 $('car-motion-label').textContent=moving?'Playing':'Paused';
 geo?.setCarVisibility(carPrefs.visible);geo?.setCarSpeed(carPrefs.motionScale);geo?.setCarMotion(moving&&carPrefs.visible);
}
function updateCars(){
 if(!carSnapshot)return;
 geo?.setCarFlow(carSnapshot);renderCarSummary();
}
function renderCarSummary(){
 const s=carSnapshot?.summary;
 $('car-equivalent-count').textContent=s?nf.format(s.carsOnRoad):'—';
 $('car-packet-count').textContent=s?`${nf.format(s.markerCount)} dots across the island`:'Loading car flow…';
}

function showRoad(feature,result){$('road-detail-content').innerHTML=`<span class="popup-kicker">${esc(feature.properties.class)} · ${esc(feature.properties.owner||'ownership not specified')}</span><h3>${esc(feature.properties.name||'Unnamed road')}</h3><div class="inspection-value">${result?.speed==null?'No estimate':Math.round(result.speed)+'<small>mph</small>'}</div><p>${esc(result?.label||'No estimate')}${result?.ratio!=null?` · ${Math.round(result.ratio*100)}% of the ${result.referenceSpeed} mph reference`:''}.</p><p class="inspection-note">${esc(result?.directionBasis||'No direction estimate')}.</p>`;}
function selectStop(stop,locate=false){selectedStop=String(stop.id);if(routeFilter==='all'||!stop.routes.map(String).includes(routeFilter)){const first=stop.routes.find(id=>routeById.has(String(id)));if(first){routeFilter=String(first);$('transit-route').value=routeFilter;geo?.selectRoute(routeFilter,false);renderStops();}}$('transit-stop').value=selectedStop;renderDepartures();if(locate)geo?.locateStop(stop);}
function showVehicle(record){if(!record)return;selectedRoad=null;const trip=record.trip,route=routeById.get(String(trip.routeId)),pos=record.position;const next=stopById.get(String(pos?.nextStopId));routeFilter=String(trip.routeId);$('transit-route').value=routeFilter;geo?.selectRoute(routeFilter,false);renderStops();if(next){selectedStop=String(next.id);$('transit-stop').value=selectedStop;renderDepartures();}const times=decodeTripTimes(trip,transit),range=tripTimeRange(trip,transit),nextCall=times.find(t=>String(t[1])===String(pos.nextStopId)&&t[0]>=record.seconds);$('road-detail-content').innerHTML=`<span class="popup-kicker">OFFICIAL SCHEDULE · ${esc(record.serviceDate)}</span><h3>${Number(route.type)===3?'TheBus '+esc(route.shortName):'Skyline'} → ${esc(trip.headsign)}</h3><p class="vehicle-next">Next: <strong>${esc(next?.name||'End of trip')}</strong>${nextCall?'<br>'+clock(nextCall[0]):''}</p><p>Trip ${esc(trip.id)} · ${clock(range[0])}–${clock(range[1])}${range[1]>=86400?' next day':''}</p>`;}
function renderStops(){if(!transit)return;const route=routeById.get(routeFilter),stops=transit.stops.filter(s=>s.routes.map(String).includes(routeFilter)).sort((a,b)=>a.name.localeCompare(b.name));const placeholder=stops.length?'Choose a stop or station':route?'No stops for this route':'Select a route to see stops';$('transit-stop').innerHTML=`<option value="">${placeholder}</option>`+stops.map(s=>`<option value="${esc(s.id)}">${esc(s.name)} · ${esc(s.id)}</option>`).join('');$('transit-stop').disabled=!stops.length;$('route-description').textContent=route?route.longName:'All scheduled routes across the island';if(!stops.some(s=>String(s.id)===selectedStop))selectedStop=null;if(selectedStop)$('transit-stop').value=selectedStop;renderDepartures();}
function renderDepartures(){
 if(!transit)return;
 if(!selectedStop){const route=routeById.get(routeFilter),trips=dateTrips.filter(t=>String(t.routeId)===routeFilter);$('departures').innerHTML=route?`<p><strong>${nf.format(trips.length)} scheduled trips</strong> on ${esc(dateLabel(serviceDate))}.</p><p>Choose a stop for departures.</p>`:'<p>Choose a route for departures.</p>';return;}
 const stop=stopById.get(selectedStop);const departures=upcomingDepartures(selectedStop,Math.round(config.hour*3600),serviceDate,transit,Infinity).filter(d=>routeFilter==='all'||String(d.routeId)===routeFilter).slice(0,5);
 $('departures').innerHTML=`<div class="departures-heading">Next scheduled departures</div><p class="stop-name">${esc(stop?.name)}</p>`+(departures.length?departures.map(d=>`<div class="departure-row"><span><b>${esc(routeById.get(String(d.routeId))?.shortName||d.routeId)}</b>${esc(d.headsign)}</span><strong>${clock(d.departureSeconds)}<small>${d.waitSeconds<60?'Now':Math.ceil(d.waitSeconds/60)+' min'}${d.serviceDate!==serviceDate?' · service '+esc(d.serviceDate):''}</small></strong></div>`).join(''):'<p>No further scheduled departures were found in the supported next-day window.</p>');
}

function updateTransitPositions(seconds){
 if(!transit)return;
 // activeTrips refreshes each record's own (possibly overnight) service-day seconds.
 // vehiclePosition reads that value rather than its second argument for records.
 vehicles=activeTrips(serviceDate,seconds,transit).map(v=>({...v,position:vehiclePosition(v,seconds,transit)}));
 geo?.setVehicles(vehicles);
}
function update({persist=true,positions=true}={}){
 const weekday=dayTypeForDate(serviceDate)==='weekday';
 const corridor=CORRIDORS.find(c=>c.id===config.corridor);
 const dayType=serviceDay(serviceDate);
 current=simulate({...config,dayType});baseline=simulate({...DEFAULTS,corridor:config.corridor,demand:config.demand,hour:config.hour,dayType});
 const seconds=config.hour*3600;renderClock(seconds);document.dispatchEvent(new Event('trip-clock'));lastModelMinute=Math.floor(seconds/60);
 $('time-heading').textContent=`${dateLabel(serviceDate).toUpperCase()} · HAWAIʻI TIME`;
 $('period-tag').textContent=weekday?(config.hour>=5&&config.hour<10?'Morning commute':config.hour>=15&&config.hour<19.5?'Evening commute':'Off-peak'):'Weekend service';
 $('direction-note').textContent=focus==='all'?'Both directions · all mapped roads':'Focused view · islandwide service stays active';
 $('map-focus-label').textContent=focus==='all'?'Whole island':corridor.name.replace(' → ',' ↔ ');
 updateToday($('today-lanes'),config.hour,dayType,!config.zipper&&['west','ewa','coast','central'].includes(focus));
 const testing=preset!=='baseline'||config.demand!==100||capitalFactor!==1||operatingFactor!==1;
 $('map-scenario-label').textContent=testing?'Corridor test':'Current service';
 $('title').textContent=testing?'Corridor test':'Current traffic & transit';
 $('restore-current').hidden=!testing;
 $('resume-test').hidden=testing||!experiment;
 const corridorResults=$('corridor-results-section');
 corridorResults.hidden=focus==='all';
 if(corridorResults.classList.contains('testing')!==testing){
   corridorResults.classList.toggle('testing',testing);
   corridorResults.open=testing;
 }
 $('scenario-scope').textContent=focus==='all'?'Choose a corridor under Map focus to test changes. Demand applies islandwide.':`${corridor.name.replace(' → ',' ↔ ')} · settings apply to this corridor.`;
 $('demand-value').textContent=config.demand+'%';$('busHeadway-value').textContent=config.busHeadway+' min';$('railHeadway-value').textContent=config.railHeadway+' min';$('transitShift-value').textContent=config.transitShift+' pp';$('occupancy-value').textContent=config.occupancy.toFixed(2);$('capitalFactor-value').textContent=capitalFactor.toFixed(1)+'×';$('operatingFactor-value').textContent=operatingFactor.toFixed(1)+'×';
 for(const key of numeric.concat(booleans))$(key).disabled=focus==='all'&&key!=='demand';
 $('preset').disabled=focus==='all';$('railHeadway').disabled=focus==='all'||!corridor.railAvailable;$('railExtension').disabled=focus==='all'||!corridor.railAvailable;$('zipper').disabled=focus==='all'||!weekday||!['west','ewa','coast','central'].includes(focus);
 $('preset').querySelector('option[value="rail"]').disabled=!corridor.railAvailable;
 $('rail-availability').textContent=focus==='all'?'Choose a corridor to test rail service.':!corridor.railAvailable?'No rail option modeled for this corridor.':'Set the interval for this corridor.';
 document.querySelectorAll('main input[type=range]').forEach(e=>e.style.setProperty('--progress',`${(+e.value-+e.min)/(+e.max-+e.min)*100}%`));
 $('corridor-result-title').textContent=corridor.name.replace(' → ',' ↔ ')+(testing?' · Test results':' · Travel time and capacity');
 $('corridor-drive').textContent=current.direction==='inbound'?'Driving to Honolulu':'Driving from Honolulu';
 $('corridor-drive-time').textContent=(testing?baseline.roadTime.toFixed(1)+' → ':'')+current.roadTime.toFixed(1)+' min';
 $('avg-time').textContent=current.avgTime.toFixed(1);$('baseline-time').textContent=baseline.avgTime.toFixed(1);const diff=baseline.avgTime-current.avgTime;$('time-delta').textContent=Math.abs(diff)<.05?'No change':`${Math.abs(diff).toFixed(1)} min ${diff>0?'less':'more'}`;$('time-delta').className='delta'+(Math.abs(diff)<.05?'':diff>0?' positive':' negative');$('served').textContent=nf.format(current.servedPeople);$('served-ratio').textContent='/ '+nf.format(current.people);$('queued').textContent=nf.format(current.unservedPeople);$('capital').textContent=money(current.cost.capitalMillions*capitalFactor);$('annual').textContent=money(current.cost.annualMillions*operatingFactor);
 if(roadModel){const rc={hour:Math.floor(seconds/60)/60,demand:config.demand,dayType:serviceDay(serviceDate),markerWeight:carPrefs.markerWeight,
   corridor:focus,scenarioFactor:1};
 if(testing){
   // Apply zipper changes directly to the affected links. Compare any other
   // corridor tests against that same lane state to avoid counting it twice.
   const closed=!config.zipper&&['west','ewa','coast','central'].includes(focus);
   if(closed)rc.lanePlan={zipper:{enabled:false}};
   rc.occupancy=config.occupancy;
   if(focus!=='all')rc.scenarioFactor=current.roadTime/simulate({...DEFAULTS,corridor:config.corridor,demand:config.demand,hour:config.hour,dayType,zipper:!closed,occupancy:DEFAULTS.occupancy}).roadTime;
 }
 const conditions=JSON.stringify([testing,rc.demand,rc.lanePlan,rc.occupancy,testing?config.corridor:null,preset]);
 if(!showingWalkthrough&&conditions!==tripConditions){
   tripConditions=conditions;document.dispatchEvent(new Event('trip-design-change'));
 }
 const key=JSON.stringify(rc);if(key!==lastRoadKey){lastRoadKey=key;
 const service=referenceFor(rc.dayType,!!rc.lanePlan);
 proximity??=masksFor(roadModel.roads,service.config.catchmentKm);
 ({roads:snapshot,cars:carSnapshot}=serviceTraffic(roadModel,carFlowModel,rc,service,proximity(service,rc.hour)));
 geo?.setRoadResults(snapshot);updateCars();const s=snapshot.summary;$('road-count').textContent=nf.format(s.modeledCount+s.unmodeledCount);$('congested-length').textContent=nf.format(s.heavyKm+s.severeKm)+' km';$('congestion-detail').textContent=`${((s.heavyKm+s.severeKm)/s.modeledKm*100).toFixed(1)}% of modeled centerline length`;if(selectedRoad){const i=roadModel.roads.findIndex(r=>r.feature===selectedRoad);if(i>=0)showRoad(selectedRoad,snapshot.segments[i]);}}}
 if(transit){
  if(lastDate!==serviceDate){lastDate=serviceDate;dateTrips=tripsForDate(serviceDate,transit);geo?.setServiceTrips?.(dateTrips);renderServiceSummary();renderDepartures();}
  if(positions)updateTransitPositions(seconds);
  const minute=Math.floor(seconds/60);if(lastServiceMinute!==minute||lastServiceMinuteDate!==serviceDate){lastServiceMinute=minute;lastServiceMinuteDate=serviceDate;let buses=0,trains=0;for(const v of vehicles){if(Number(routeById.get(String(v.trip.routeId))?.type)===3)buses++;else trains++;}$('bus-count').textContent=nf.format(buses);$('rail-count').textContent=nf.format(trains);renderDepartures();}
 }
 if(persist)save();
}
let lastServiceMinuteDate='';
function renderServiceSummary(){const counts={bus:0,rail:0};const routes=new Set();for(const t of dateTrips){routes.add(t.routeId);counts[Number(routeById.get(String(t.routeId))?.type)===3?'bus':'rail']++;}const railTrips=dateTrips.filter(t=>Number(routeById.get(String(t.routeId))?.type)!==3),ranges=railTrips.map(t=>tripTimeRange(t,transit)),start=ranges.length?Math.min(...ranges.map(r=>r[0])):0,end=ranges.length?Math.max(...ranges.map(r=>r[1])):0;$('service-summary-content').innerHTML=`<p class="service-date-label">${esc(dateLabel(serviceDate))}</p><div class="service-grid"><div><b>${nf.format(counts.bus)}</b><span>scheduled bus trips</span></div><div><b>${nf.format(counts.rail)}</b><span>scheduled rail trips</span></div></div><p>${routes.size} active routes</p><p>Skyline trips: <strong>${ranges.length?clock(start)+'–'+clock(end):'No service'}</strong></p><details class="flow-more" id="late-service"><summary>Late trips</summary><p>Full-length terminal departures generally end at 10 pm. Later trips may turn back early. Overnight trips follow their original service date.</p></details>`;}
function stopPlay(){playback?.pause();}
function startPlay(){
 if(!playback)return;
 if(playback.seconds>=86399)playback.seek(0);
 playback.play();syncCars();renderClock(playback.seconds);
}
function playbackChanged(){
 if(playback)config.hour=playback.seconds/3600;
 const playing=Boolean(playback?.playing);$('play-text').textContent=playing?'Pause day':'Play day';$('play-button').setAttribute('aria-pressed',String(playing));
 carPrefs.moving=playing;
 syncCars();save();
}
function playbackFrame({seconds,deltaSeconds,ended}){
 if(disposed)return;
 config.hour=seconds/3600;
 if(deltaSeconds>0)geo?.advanceCarTime(deltaSeconds);
 updateTransitPositions(seconds);
 const second=Math.floor(seconds);if(second!==lastFrameSecond){lastFrameSecond=second;renderClock(seconds);}
 if(Math.floor(seconds/60)!==lastModelMinute)update({persist:false,positions:false});
 if(ended)toast('End of day. Select Play day to restart.');
}
function chooseFocus(id,fit=true){focus=id;config.corridor=id==='all'?'west':id;if(preset==='rail'&&!CORRIDORS.find(c=>c.id===config.corridor).railAvailable){config={...DEFAULTS,corridor:config.corridor,hour:config.hour,demand:config.demand};preset='baseline';toast('Rail is not modeled for this corridor; reset to the baseline.');}sync();if(fit)geo?.focus(id);update();}
$('corridor').addEventListener('change',e=>chooseFocus(e.target.value));
$('fit-island').addEventListener('click',()=>chooseFocus('all'));
$('service-date').addEventListener('change',e=>{if(!e.target.value||!e.target.checkValidity()){toast('Choose a date within the bundled official timetable.');e.target.value=serviceDate;return;}serviceDate=e.target.value;stopPlay();update();});
$('map-filters').onclick=()=>{$('controls').scrollIntoView({block:'start'});$('corridor').focus({preventScroll:true})};
$('back-to-map').onclick=()=>{const panel=document.querySelector('.geographic-panel');panel.scrollIntoView({block:'start'});$('play-button').focus({preventScroll:true})};
$('hour').addEventListener('change',()=>{if(!reduced.matches)startPlay()});
$('hour').addEventListener('input',e=>{const seconds=+e.target.value*60;stopPlay();playback.seek(seconds);requestUpdate();});
function setHour(h){stopPlay();playback.seek(h*3600);update();if(!reduced.matches)startPlay();}
for(const b of document.querySelectorAll('[data-hour]'))b.addEventListener('click',()=>setHour(+b.dataset.hour));$('morning-button').addEventListener('click',()=>setHour(7.5));$('evening-button').addEventListener('click',()=>setHour(17));
$('play-button').addEventListener('click',()=>{if(playback.playing)stopPlay();else startPlay();});
function changePlaybackRate(value){playback.setRate(Number(value));dayRate=playback.rate;carPrefs.motionScale=dayRate;syncCars();save();}
$('day-speed').addEventListener('change',e=>changePlaybackRate(e.target.value));
const onReducedChange=e=>{if(e.matches){stopPlay();carPrefs.moving=false;syncCars();save();}};reduced.addEventListener('change',onReducedChange);
for(const k of numeric)$(k).addEventListener('input',e=>{config[k]=+e.target.value;if(k!=='demand'){preset='custom';$('preset').value=preset;}requestUpdate();});
for(const k of booleans)$(k).addEventListener('change',e=>{config[k]=e.target.checked;preset='custom';$('preset').value=preset;update();});
$('preset').addEventListener('change',e=>{const p=PRESETS[e.target.value];if(!p)return;const {hour,corridor,demand}=config;config={...p,hour,corridor,demand};preset=e.target.value;sync();update();});
for(const k of ['capitalFactor','operatingFactor'])$(k).addEventListener('input',e=>{if(k==='capitalFactor')capitalFactor=+e.target.value;else operatingFactor=+e.target.value;requestUpdate();});
$('reset-button').addEventListener('click',()=>{stopPlay();config={...DEFAULTS};focus='all';preset='baseline';serviceDate=transit?.meta.defaultDate||'2026-10-10';capitalFactor=operatingFactor=1;carPrefs={visible:true,moving:false,markerWeight:5,motionScale:DEFAULT_DAY_RATE,presentation:'dots'};dayRate=DEFAULT_DAY_RATE;lastRoadKey='';routeFilter='all';selectedStop=null;selectedRoad=null;$('road-detail-content').innerHTML=initialInspection;geo?.clearSelection();if(transit){$('transit-route').value='all';geo?.selectRoute('all',false);renderStops();}playback.setRate(dayRate);playback.seek(config.hour*3600);sync();geo?.focus('all');update();});
$('layer-cars').addEventListener('change',e=>{carPrefs.visible=e.target.checked;syncCars();save();});
$('car-weight').addEventListener('change',e=>{carPrefs.markerWeight=+e.target.value;syncCars();update();});
$('car-speed').addEventListener('change',e=>changePlaybackRate(e.target.value));
$('car-motion').addEventListener('click',()=>{if(playback.playing)stopPlay();else startPlay();});
for(const key of ['roads','buses','rail','stops','busRoutes'])$('layer-'+key).addEventListener('change',e=>geo?.toggleLayer(key,e.target.checked));
$('road-search').addEventListener('input',e=>{const q=normalizeRoadName(e.target.value);$('road-suggestions').innerHTML=q.length<2?'':roadNames.filter(n=>normalizeRoadName(n).includes(q)).slice(0,12).map(n=>`<option value="${esc(n)}"></option>`).join('');});
$('road-search-form').addEventListener('submit',e=>{e.preventDefault();if(!geo?.search($('road-search').value))toast('No matching street name found. Try a shorter name.');});
$('transit-route').addEventListener('change',e=>{routeFilter=e.target.value;selectedStop=null;selectedRoad=null;geo?.selectRoute(routeFilter);renderStops();});
$('transit-stop').addEventListener('change',e=>{const stop=stopById.get(e.target.value);if(stop)selectStop(stop,true);});
$('fullscreen-map').addEventListener('click',()=>{const expanded=$('geographic-fullscreen')!==null;const panel=document.querySelector('.geographic-panel');if(expanded){panel.removeAttribute('id');$('fullscreen-map').setAttribute('aria-label','Expand map');}else{panel.id='geographic-fullscreen';$('fullscreen-map').setAttribute('aria-label','Close expanded map');}setTimeout(()=>geo?.map.invalidateSize(),50);});
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&$('geographic-fullscreen')){$('geographic-fullscreen').removeAttribute('id');$('fullscreen-map').setAttribute('aria-label','Expand map');geo?.map.invalidateSize();}});

function renderMethod(){const rm=roadMeta,tm=transit?.meta;$('method-content').innerHTML=`<h3>Current traffic</h3><p>Road estimates account for existing transit using the same service model as Compare. Vehicle locations follow the timetable for the selected date. Corridor tests stay separate from your network design.</p><h3>Road coverage</h3><p>${rm?nf.format(rm.segmentCount):'Loading'} road segments from Honolulu / HOLIS, including freeways, highways, ramps, arterials, collectors and local streets. Traffic dots cover supported public roads.</p><p>Source last edited: ${esc(rm?.sourceLastEdit?.slice(0,10)||'loading')}. Retrieved: October 10, 2026.</p><p><a href="${esc(rm?.sourceUrl||'https://www.honolulu.gov')}" target="_blank" rel="noopener">City road dataset ↗</a> · <a href="https://geodata.hawaii.gov/arcgis/rest/services/Terrestrial/MapServer/3" target="_blank" rel="noopener">Island outline ↗</a></p><h3>Bus and rail schedules</h3><p>${tm?.busRouteCount||117} bus routes and Skyline. ${tm?`Schedule snapshot retrieved ${esc(tm.verifiedAt)}. Selectable dates: ${esc(tm.startDate)}–${esc(tm.endDate)}, including previous-day overnight trips.`:'Schedule dates are available when the published feed loads.'}</p><p>Service calendars determine each date’s trips. Vehicle positions follow GTFS route shapes between scheduled stops, including station dwell.</p><p>${esc(tm?.skylineServiceNote||'')}</p>${(tm?.sourceLinks||[]).map(s=>`<p><a href="${esc(s.url)}" target="_blank" rel="noopener">${esc(s.title)} ↗</a></p>`).join('')}<details><summary>Traffic and congestion calculations</summary><ul>${ISLAND_METHODOLOGY.map(s=>`<li>${esc(s)}</li>`).join('')}</ul><h3>Moving traffic dots</h3><ul>${CAR_FLOW_METHODOLOGY.map(s=>`<li>${esc(s)}</li>`).join('')}</ul></details><h3>Playback</h3><p>Cars, buses, and trains share one clock. At 100×, each real second advances the clock by 1 minute 40 seconds. At 300×, it advances by 5 minutes. Pause freezes all vehicles. Playback pauses when the tab is hidden and stops at 11:59:59 pm.</p><details><summary>Corridor calculations</summary><p>Corridor controls adjust road delay within the selected area. Zipper capacity is active on weekdays.</p><ul>${METHODOLOGY.map(s=>`<li>${esc(s)}</li>`).join('')}</ul></details><h3>Map attribution</h3><p>Road geometry: City & County of Honolulu / HOLIS. Base map © OpenStreetMap contributors. Map interaction: Leaflet. Transit schedules: Oʻahu Transit Services / TheBus.</p><p>Your preferences stay in this browser.</p>`;}

function openMethod(){renderMethod();$('method-dialog').showModal();stopPlay();}
for(const id of ['method-button','assumptions-button','footer-sources','method-footer'])$(id).addEventListener('click',openMethod);$('close-dialog').addEventListener('click',()=>$('method-dialog').close());
async function getJSON(path){const url=new URL(path,document.baseURI);if(!url.searchParams.has('v'))url.searchParams.set('v','2.0');const r=await fetch(url);if(!r.ok)throw new Error(`${path}: ${r.status}`);return r.json();}
async function loadRoads(){try{const [roads,meta]=await Promise.all([getJSON('./data/roads.geojson?v=3.8.0'),getJSON('./data/roads-meta.json')]);roadMeta=meta;roadModel=createRoadModel(roads.features);carFlowModel=createCarFlowModel(roadModel);geo?.setRoads(roads);roadNames=geo?.getRoadNames()||[];$('map-loading').hidden=true;$('map-load-note').textContent=`${nf.format(meta.segmentCount)} segments · ${nf.format(roadModel.roads.filter(r=>r.modeled).length)} with speed estimates`;lastRoadKey='';update();const land=await getJSON('./data/geography.geojson');geo?.setLand(land);}catch(error){console.error(error);$('map-loading').innerHTML='<b>Road data could not load.</b><small>Reload to retry. The basemap may still be available.</small>';$('map-load-note').textContent='Road data unavailable.';}}
async function loadTransit(){try{transit=await getJSON('./data/transit.json?v=2026-12-07');routeById=new Map(transit.routes.map(r=>[String(r.id),r]));stopById=new Map(transit.stops.map(s=>[String(s.id),s]));$('service-date').min=transit.meta.startDate;$('service-date').max=transit.meta.endDate;if(serviceDate<transit.meta.startDate||serviceDate>transit.meta.endDate){serviceDate=transit.meta.defaultDate;$('service-date').value=serviceDate;}$('feed-validity').textContent=`Published schedule through ${new Intl.DateTimeFormat('en-US',{month:'short',day:'numeric',year:'numeric',timeZone:'UTC'}).format(new Date(transit.meta.endDate+'T12:00:00Z'))}`;const sorted=[...transit.routes].sort((a,b)=>Number(a.type)-Number(b.type)||a.shortName.localeCompare(b.shortName,undefined,{numeric:true}));$('transit-route').innerHTML='<option value="all">All routes · whole island</option>'+sorted.map(r=>`<option value="${esc(r.id)}">${Number(r.type)===3?esc(r.shortName):'Skyline'} · ${esc(r.longName)}</option>`).join('');$('transit-route').disabled=false;geo?.setTransit(transit);lastDate='';lastServiceMinute=-1;update();}catch(error){console.error(error);$('feed-validity').textContent='Transit data failed to load. Reload to retry.';$('departures').innerHTML='<p>Schedule data is unavailable.</p>';$('service-summary-content').textContent='Schedule data is unavailable.';}}
geo?.setCarExternalClock(true);
playback=createPlaybackClock({seconds:config.hour*3600,rate:dayRate,onFrame:playbackFrame,onPlayingChange:playbackChanged});
sync();update();if(focus!=='all')geo?.focus(focus);
const explorerReady=Promise.all([loadRoads(),loadTransit()]);
installTripPlanner({
  clock:()=>({time:config.hour*3600,date:serviceDate,rate:dayRate}),
  pause:stopPlay,
  async data(){
    await explorerReady;
    return {model:roadModel,gt:transit};
  },
  prepare({date,time}){
    stopPlay();
    serviceDate=date;
    $('service-date').value=date;
    playback.seek(time);
    update();
    return {current:snapshot,testing:!$('restore-current').hidden};
  }
});

for(const link of document.querySelectorAll('a[href^="transit.html"]')){
 const hash=link.hash;
 link.addEventListener('click',()=>{
  link.href=tripURL('transit.html',hash,{time:config.hour*3600,date:serviceDate,corridor:focus,weight:carPrefs.markerWeight,rate:dayRate});
  if(hash==='#race')try{
    sessionStorage.setItem('oahu-motion-corridor',JSON.stringify({config,capitalFactor,operatingFactor}));
    const url=new URL(link.href);url.searchParams.set('source','explorer');link.href=url.href;
  }catch{}
 });
}
$('restore-current').onclick=()=>{
 config={...DEFAULTS,hour:config.hour,corridor:config.corridor};capitalFactor=operatingFactor=1;preset='baseline';
 sync();update();$('play-button').focus({preventScroll:true});
};
$('resume-test').onclick=()=>{
 if(!experiment?.config)return;
 const prev=experiment.config;
 if(!CORRIDORS.some(c=>c.id===prev.corridor))return;
 config={...DEFAULTS,...prev,hour:config.hour};preset=experiment.preset;
 capitalFactor=experiment.capitalFactor;operatingFactor=experiment.operatingFactor;
 chooseFocus(config.corridor);$('preset').focus({preventScroll:true});
};

// Lend the mounted map to the player. Keep the current trip, clock and map
// extent in memory. A preview must never become a visitor's saved scenario.
function borrowExplorer(host){
  const panel=document.querySelector('.geographic-panel');
  const mark=document.createComment('Island Explorer map');
  const map=geo?.map;
  const old={config,focus,preset,serviceDate,dayRate,carPrefs,playing:playback.playing,seconds:playback.seconds,
    center:map?.getCenter(),zoom:map?.getZoom(),x:scrollX,y:scrollY};
  showingWalkthrough=true;
  stopPlay();
  panel.before(mark);host.append(panel);
  config={...DEFAULTS,corridor:'west',hour:7.5};focus='all';preset='baseline';dayRate=10;
  carPrefs={...old.carPrefs,visible:true,motionScale:10,markerWeight:5};
  for(const id of ['roads','buses','rail','busRoutes','stops'])geo?.toggleLayer(id,['roads','buses','rail'].includes(id));
  if(routeFilter!=='all')geo?.selectRoute('all',false);
  let last,zone;
  function frame(id,t){
    if(!map||!roadModel)return;
    if(zone!==id){
      zone=id;last=null;
      serviceDate=transit?.meta.defaultDate||old.serviceDate;
      focus=id==='island'?'all':'west';
      map.stop();map.invalidateSize({pan:false});
      if(focus==='all')map.fitBounds([[21.235,-158.285],[21.72,-157.63]],{padding:[8,8],animate:false});
      else map.fitBounds([[21.345,-158.074],[21.413,-157.922]],{padding:[8,8],maxZoom:13.5,animate:false});
      playback.setRate(dayRate);sync();lastRoadKey='';
    }
    const seconds=(id==='island'?6:7.5)*3600+10*t;
    if(last!==null&&seconds>last)geo.advanceCarTime(Math.min(3,seconds-last));
    playback.seek(seconds);
    if(!lastRoadKey)update({persist:false});
    $('car-motion-label').textContent='Walkthrough · 10× speed';
    last=seconds;
  }
  return {
    ready:explorerReady.then(()=>!!map&&!!roadModel),
    render:frame,
    resize(){zone=null},
    restore(){
      if(!showingWalkthrough)return;
      mark.replaceWith(panel);
      ({config,focus,preset,serviceDate,dayRate,carPrefs}=old);
      if(map){
        map.stop();map.invalidateSize({pan:false});
        map.setView(old.center,old.zoom,{animate:false});
        for(const id of ['roads','buses','rail','busRoutes','stops'])geo.toggleLayer(id,$('layer-'+id).checked);
        if(routeFilter!=='all')geo.selectRoute(routeFilter,false);
      }
      lastRoadKey='';playback.setRate(dayRate);playback.seek(old.seconds);sync();update({persist:false});
      showingWalkthrough=false;
      if(old.playing&&!document.hidden)startPlay();
      window.scrollTo({left:old.x,top:old.y,behavior:'instant'});
    },
  };
}
const closeWalkthrough=installWalkthrough(borrowExplorer);
window.addEventListener('pagehide',event=>{
  closeWalkthrough?.();
  stopPlay();save();
  if(event.persisted)return;
  disposed=true;playback.destroy();clearTimeout(toastTimer);
  reduced.removeEventListener('change',onReducedChange);geo?.destroy();
},{capture:true});
