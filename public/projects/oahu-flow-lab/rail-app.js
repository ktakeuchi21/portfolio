import {installTripPlanner} from './trip-planner.js?v=5.12.0';
import {normalizeLanes} from './special-lanes.js?v=5.7.0';
import {setupLanes,laneCosts} from './lane-panel.js?v=5.9.0';
import {readTrip,tripURL,serviceDay,dateForDay} from './trip-context.js?v=5.11.1';
import {createFareView} from './fare-view.js?v=5.9.0';
import {POLICIES,normalizeFare} from './fare-policy.js?v=5.9.0';
import {budget} from './fare-study.js?v=5.9.0';
import {STATION_LOCATIONS} from './station-locations.js?v=3.9.2';
import {VEHICLE_PRESETS,DESIGN_PRESETS,DEFAULT_RAIL_CONFIG,MODE_COST_DEFAULTS,TRANSIT_MODE_DEFAULTS,TRANSIT_CONFIG_BOUNDS,LINE_COST_KEYS,simulateRailDesign,distanceKm} from './rail-model.js?v=5.7.0';
import {PROPOSED_NETWORK,LINE_CONFIG_KEYS,NETWORK_SOURCES,reviewedStation} from './rail-network.js?v=5.7.0';
import {simulateRailNetwork,normalizeTransferLinks} from './rail-network-model.js?v=5.9.0';
import {EWA_FERRY_TRANSFER_LINKS} from './ewa-ferry.js?v=3.11.3';
import {createTransitConnections} from './transit-connections.js?v=5.7.0';
import {BUS_INTEGRATION_DATA} from './bus-integration-data.js?v=5.5.2';
import {normalizeBusPlan,buildBusIntegrationStudy} from './bus-integration-model.js?v=5.9.0';
import {createStationBusPanel} from './station-bus-panel.js?v=5.9.0';
import {createRailMap} from './rail-map.js?v=5.11.1';
import {createDesignerWorkspace} from './designer-workspace.js?v=5.8.0';
import {createGrowthView} from './growth-view.js?v=5.9.0';
import {createPlaybackClock,DEFAULT_DAY_RATE} from './playback-clock.js?v=5.11.1';
import {ROAD_PROJECTS} from './road-projects.js?v=3.16.0';
import {normalizeRoadProjects,ROAD_PROJECT_BOUNDS,ROAD_PROJECT_ASSUMPTIONS} from './road-project-model.js?v=5.7.0';
import {normalizeRailServicePlan} from './rail-service-model.js?v=5.7.0';
import {createRailServicePanel} from './rail-service-panel.js?v=3.17.0';
const $=id=>document.getElementById(id),esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const n=(v,d=0)=>Number.isFinite(v)?v.toLocaleString('en-US',{maximumFractionDigits:d}):'—';
const money=v=>!Number.isFinite(v)?'—':Math.abs(v)>=1e9?`$${n(v/1e9,2)}B`:Math.abs(v)>=1e6?`$${n(v/1e6,1)}M`:`$${n(v)}`;
const clone=v=>JSON.parse(JSON.stringify(v));
function clock(hour,withSeconds=false){const total=Math.max(0,Math.min(86399,Math.floor(hour*3600+1e-6))),h=Math.floor(total/3600),m=Math.floor(total/60)%60,s=total%60;return `${h%12||12}:${String(m).padStart(2,'0')}${withSeconds?':'+String(s).padStart(2,'0'):''} ${h>=12?'pm':'am'}`;}
const STORE='oahu-rail-designs-v1',SCHEMA='oahu-flow-transit-design-v8',MAX_STATIONS=32;
const initialVehicle=VEHICLE_PRESETS.find(v=>v.id==='hitachi-honolulu')||VEHICLE_PRESETS[0];
const serviceKeys=new Set(LINE_CONFIG_KEYS);
const modeOf=line=>['rail','ferry','bus'].includes(line?.mode)?line.mode:(VEHICLE_PRESETS.find(v=>v.id===line?.vehicleId)?.mode||'rail');
const modeName=mode=>({rail:'Rail',ferry:'Ferry',bus:'Bus'}[mode]||'Rail');
const stopName=mode=>mode==='ferry'?'terminal':mode==='bus'?'stop':'station';
const vehicleName=mode=>mode==='ferry'?'vessel':mode==='bus'?'bus':'train';
const lineCosts=(mode,costConfig)=>Object.fromEntries(LINE_COST_KEYS.map(key=>[key,costConfig?.[key]??MODE_COST_DEFAULTS[mode]?.[key]??DEFAULT_RAIL_CONFIG[key]]));
const globalConfig=config=>Object.fromEntries(Object.entries({...DEFAULT_RAIL_CONFIG,...config}).filter(([key])=>!serviceKeys.has(key)));
const serviceConfig=(config,vehicleId)=>{const vehicle=VEHICLE_PRESETS.find(v=>v.id===vehicleId);return {...Object.fromEntries(LINE_CONFIG_KEYS.map(key=>[key,config?.[key]??vehicle?.defaults[key]??TRANSIT_MODE_DEFAULTS[vehicle?.mode||'rail']?.[key]??DEFAULT_RAIL_CONFIG[key]])),...(vehicle?.mode&&vehicle.mode!=='rail'?{alignmentFactor:config?.alignmentFactor??1}:{})};};
const colorOf=line=>/^#[a-f\d]{3,8}$/i.test(line.color||'')?line.color:'#76549a';
const activeLine=()=>state.lines.find(line=>line.id===state.activeLineId)||state.lines[0];
function normalizedLines(lines){
  const ids=new Set();
  return lines.filter(line=>line&&Array.isArray(line.stations)).slice(0,12).map((line,i)=>{
    let id=String(line.id||`line-${i+1}`);if(ids.has(id))id=`${id}-${i}`;ids.add(id);
    const mode=modeOf(line),vehicles=VEHICLE_PRESETS.filter(v=>(v.mode||'rail')===mode);
    const vehicleId=vehicles.some(v=>v.id===line.vehicleId)?line.vehicleId:vehicles[0]?.id||initialVehicle.id;
    return {...clone(line),id,name:String(line.name||`Line ${i+1}`),shortName:String(line.shortName||line.name||`Line ${i+1}`),color:colorOf(line),enabled:line.enabled!==false,mode,vehicleId,config:serviceConfig(line.config,vehicleId),costConfig:lineCosts(mode,line.costConfig),stations:line.stations.filter(s=>s&&Number.isFinite(s.lat)&&Number.isFinite(s.lon)&&s.lat>=21.2&&s.lat<=21.8&&s.lon>=-158.35&&s.lon<=-157.6).slice(0,MAX_STATIONS).map((s,j)=>({...s,id:String(s.id||`${id}-station-${j+1}`),name:String(s.name||`Station ${j+1}`)}))};
  });
}
let state={lanePlan:{},laneCosts:laneCosts(),farePlan:null,lines:normalizedLines(PROPOSED_NETWORK),transferLinks:clone(EWA_FERRY_TRANSFER_LINKS),activeLineId:'eastWest',config:globalConfig(DEFAULT_RAIL_CONFIG),busPlan:normalizeBusPlan(),busStudyEnabled:true,railServicePlan:normalizeRailServicePlan(),hour:12,mapView:'design',markerWeight:5,roadProjects:normalizeRoadProjects(),activeRoadProjectId:ROAD_PROJECTS[0].id,comparisonScope:'network'};
if(!state.lines.some(line=>line.id===state.activeLineId))state.activeLineId=state.lines[0]?.id;
let map,result,study,adding=false,motion=false,playback,changeTimer=null,saved=[],lastRoadMinute=-1,lastClockSecond=-1,lastRoadProjects=null,roadChangeTimer=null;
const busStudyCache=new Map();
const currentCase=()=>study?.cases.find(item=>item.id==='current');
function studyFor(design){
  const plan=normalizeBusPlan(design.busPlan),key=JSON.stringify([design.lines,design.transferLinks,design.config,design.railServicePlan,design.farePlan,design.lanePlan,plan]);
  if(!busStudyCache.has(key)){
    const value=buildBusIntegrationStudy({lanePlan:design.lanePlan,farePlan:normalizeFare(design.farePlan),lines:design.lines,transferLinks:design.transferLinks,config:design.config,plan,data:BUS_INTEGRATION_DATA,railServicePlan:design.railServicePlan});
    busStudyCache.set(key,value);if(busStudyCache.size>12)busStudyCache.delete(busStudyCache.keys().next().value);
  }
  const value=busStudyCache.get(key);
  return {...value,plan,data:BUS_INTEGRATION_DATA,markets:BUS_INTEGRATION_DATA.markets};
}
function mapLines(){
  const editable=new Set(state.lines.map(line=>line.id)),reference=new Set([...(BUS_INTEGRATION_DATA.currentServices||[]),BUS_INTEGRATION_DATA.currentSkyline].filter(Boolean).map(line=>line.id));
  return (state.busStudyEnabled?study?.selected.physicalLines||study?.selected.lines||state.lines:state.lines).map(line=>({...line,readOnly:!editable.has(line.id),editableStationIds:state.lines.find(item=>item.id===line.id)?.stations.map(station=>station.id),referenceService:reference.has(line.id)}));
}
function mapStudyOptions(){return {baselineResult:state.busStudyEnabled?currentCase()?.result:null,baselineLines:state.busStudyEnabled?currentCase()?.lines:[],dayType:state.busPlan.dayType};}
function busRouteDescriptors(){return [...(BUS_INTEGRATION_DATA.currentServices||[]),...(BUS_INTEGRATION_DATA.coordinatedServices||[])].map(line=>({id:line.id,name:line.name,line,status:line.serviceStatus,region:line.regionId,currentRouteId:line.currentRouteId,stationIds:line.hubStationIds||[],profiles:line.serviceProfiles}));}
function busStations(){return [...new Map([...state.lines,...(study?.selected.lines||[])].filter(line=>modeOf(line)==='rail').flatMap(line=>line.stations).map(station=>[station.id,station])).values()];}
let initialMapFitPending=true;
function resizeDesignerMap(){map?.invalidateSize();requestAnimationFrame(()=>{if(initialMapFitPending&&map&&$('rail-map').clientWidth&&$('rail-map').clientHeight){initialMapFitPending=false;map.fitNetwork();}});}
const inTour=!!window.frameElement?.hasAttribute('data-walk-page');
const request=new URLSearchParams(location.search);
const arrival=readTrip(location.search);
const example=inTour||request.has('eastWestInterval')||request.has('example');
const draftKey='oahu-motion-draft';
let savedTrip,serviceDate=arrival.date,initialName;
if(!example)try{
  const raw=JSON.parse(sessionStorage.getItem(draftKey)||'null');
  if(raw?.lines?.length){
    const restored=adaptSaved(raw);
    if(restored.lines.length){
      for(const key of Object.keys(state))if(Object.hasOwn(restored,key))state[key]=restored[key];
      initialName=restored.name;
      savedTrip=readTrip(new URLSearchParams(raw.trip));
    }
  }
}catch{ /* Storage is optional. The editor and comparison share a live draft. */ }
if(arrival.date)state.busPlan.dayType=serviceDay(arrival.date);
serviceDate=dateForDay(serviceDate||savedTrip?.date||'2026-12-07',state.busPlan.dayType);
state.hour=(arrival.time??savedTrip?.time??27000)/3600;
state.markerWeight=arrival.weight||savedTrip?.weight||5;
const initialRate=arrival.rate||savedTrip?.rate||DEFAULT_DAY_RATE;
let corridor=arrival.corridor||savedTrip?.corridor||'all';
function trip(){
  return {time:Math.min(86399,Math.floor(state.hour*3600+1e-6)),date:dateForDay(serviceDate,state.busPlan.dayType),
    corridor,weight:state.markerWeight,rate:playback?.rate||initialRate};
}
let scene,viewer,loadingViews,pendingJourney,ready=false;
function syncComparison(){
  if(!ready)return;
  if(!scene){
    if(!viewer?.active)return;
    const context=viewer.leave();
    if(context){
      const day=serviceDay(context.date);
      if(state.busPlan.dayType!==day){
        state.busPlan.dayType=day;
        recalculate(true);
      }
      serviceDate=context.date;
      corridor=context.corridor;
      state.markerWeight=context.weight;
      $('car-weight').value=context.weight;
      playback.setRate(context.rate);$('day-speed').value=context.rate;
      setHour(context.time/3600,{autoplay:false});
      map?.update({markerWeight:state.markerWeight});
    }
    return;
  }
  if(!viewer){
    if(loadingViews)return;
    playback.pause();
    loadingViews=import('./simulations.js?v=5.12.0').then(module=>module.prepareViews()).then(api=>{
      viewer=api;
      syncComparison();
    }).catch(error=>{
      console.error(error);
      $('loading').textContent='Could not load the comparison. ';
      const retry=document.createElement('button');
      retry.textContent='Try again';
      retry.onclick=()=>{loadingViews=null;syncComparison()};
      $('loading').append(retry);
    });
    return;
  }
  if(viewer.active){viewer.open(scene);return;}
  playback.pause();
  // Use the very same calculation as Results, including unsaved service,
  // route, fare and road edits. Never reconstruct a design from a URL.
  if(changeTimer||roadChangeTimer){clearTimeout(changeTimer);clearTimeout(roadChangeTimer);changeTimer=roadChangeTimer=null;recalculate(true)}
  if(pendingJourney){viewer.setJourney(pendingJourney);pendingJourney=null}
  viewer.enter(scene,{draft:currentDesign(),result,reference:state.busStudyEnabled?currentCase()?.result:null,
    saved:saved.filter(entry=>entry.lines?.length).map(adaptSaved),trip:trip()});
}
const getDraft=()=>({lanePlan:state.lanePlan,lines:state.lines,transferLinks:state.transferLinks,config:state.config,railServicePlan:state.railServicePlan,busPlan:state.busPlan,busStudyEnabled:state.busStudyEnabled,farePlan:state.farePlan});
let impactView,impactLoad;
function syncImpact(){
  const section=document.body.dataset.designerView;
  if(section!=='impact'&&section!=='results')return;
  if(!impactView){
    if(impactLoad)return;
    const root=$('impact-view');
    root.textContent='Loading route review…';
    impactLoad=import('./impact-view.js?v=5.9.0').then(({createImpactView})=>{
      impactView=createImpactView(root,{
        getDraft:()=>({...getDraft(),roadProjects:state.roadProjects}),
        getResult:()=>result,
        apply({lines,plan}){
          clearTimeout(changeTimer);
          state.lines=normalizedLines(lines);
          state.busPlan=normalizeBusPlan(plan);
          state.busStudyEnabled=true;
          state.mapView='design';state.comparisonScope='network';
          if(!activeLine().enabled)state.activeLineId='eastWest';
          renderNetwork();updateStations();recalculate(true);
          map?.setActiveLine(state.activeLineId);
        }
      });
      syncImpact();
    }).catch(error=>{
      console.error(error);impactView?.destroy();impactView=null;impactLoad=null;
      root.innerHTML='<button type="button">Retry loading the route review</button>';
      root.querySelector('button').onclick=syncImpact;
    });
    return;
  }
  if(ready)impactView.show(section);
}
const growthView=createGrowthView($('growth-view'),{getDraft});
const fareView=createFareView($('fares-view'),{getDraft,apply:plan=>{
  state.farePlan=normalizeFare(plan);
  workspace.selectView('simulation',{scroll:true});
  state.mapView='design';state.comparisonScope='network';
  recalculate(true);
  map?.update({mode:'design'});
  notify(`${POLICIES[state.farePlan.policy]} applied. Save this design to keep the fare settings.`);
}});
if(state.farePlan)fareView.resetPlan(state.farePlan);
const lanes=setupLanes({root:$('lane-panel'),report:$('lane-report'),state,
  change:(plan,costs)=>{
    state.lanePlan=plan;state.laneCosts=costs;state.mapView='design';
    recalculate();
  },
  jump:hour=>{
    if(state.busPlan.dayType!=='weekday'){
      state.busPlan.dayType='weekday';
      serviceDate=dateForDay(serviceDate,'weekday');recalculate();
    }
    setHour(hour,{autoplay:false});
  },
  clear:()=>map?.clearLane(),
  locate:id=>workspace.showMap(()=>{
    if(!map?.focusLane(id))notify('The road map is still loading. Try again in a moment.');
  })
});
const workspace=createDesignerWorkspace({
  onScene:next=>{scene=next;syncComparison()},
  onResize:resizeDesignerMap,
  resultsDescription:()=>state.busStudyEnabled?'Compared with current service':'Compared with driving only',
  onViewChange:view=>{
    if(view!=='roads')map?.clearLane();
    fareView.setVisible(view==='fares');
    growthView.setVisible(view==='growth');
    syncImpact();
    if(view!=='transit'&&adding){
      adding=false;
      map?.setAdding(false);
      $('map-add').setAttribute('aria-pressed','false');
      $('map-add').textContent='Add stops on map';
    }
  }
});
const connections=createTransitConnections({onEditLine:id=>{selectLine(id);selectTab('service');$('tab-service').focus();},onTransferChange:(id,patch)=>{let link=state.transferLinks.find(link=>link.id===id);if(!link){const fallback=EWA_FERRY_TRANSFER_LINKS.find(link=>link.id===id);if(!fallback)return;link=clone(fallback);state.transferLinks.push(link);}Object.assign(link,patch);recalculate();}});
const busPanel=createStationBusPanel({onChange:patch=>{
  state.busPlan=normalizeBusPlan({...state.busPlan,...patch});
  state.busStudyEnabled=true;recalculate(true);
},onSelectStation:()=>{},onSelectRoute:()=>{},onShowMap:(id,stationId)=>workspace.showMap(()=>{if(id){map?.setActiveLine(id);map?.fitLine(id);}else map?.locateStation(busStations().find(station=>station.id===stationId));})});
const railServices=createRailServicePanel({onChange:next=>{
  state.railServicePlan=normalizeRailServicePlan(next);
  for(const line of state.lines){const headway=state.railServicePlan.serviceOverrides?.[line.id]?.headwayMinutes;if(Number.isFinite(headway))line.config.headwayMinutes=headway;}
  recalculate(true);
},onApplyCompatible:()=>{
  for(const line of state.lines)if(modeOf(line)==='rail'&&!state.railServicePlan.separateGuidewayLineIds?.includes(line.id)){
    line.vehicleId='hitachi-honolulu';Object.assign(line.config,{capacity:800,usableLoadFactor:0.625});
  }
  state.railServicePlan=normalizeRailServicePlan({...state.railServicePlan,trainCars:4,plannedPassengers:500});
  renderNetwork();recalculate(true);notify('Applied four-car Skyline-compatible trains to shared rail corridors.');
},onShowService:id=>{workspace.showMap(()=>{map?.setActiveLine(id);map?.fitService(id);});}});
const DISPLAY_STORE='oahu-flow-map-display-v1';
let stationNumbers=false,routeLabels=false;
try{const display=window.frameElement?.hasAttribute('data-walk-page')?{}:JSON.parse(localStorage.getItem(DISPLAY_STORE)||'{}');stationNumbers=display?.stationNumbers===true;routeLabels=display?.routeLabels===true;}catch{}
function saveMapDisplay(){try{localStorage.setItem(DISPLAY_STORE,JSON.stringify({stationNumbers,routeLabels}));}catch{}}
$('station-numbers').checked=stationNumbers;
$('station-numbers').addEventListener('change',e=>{stationNumbers=e.target.checked;map?.setStationNumbers(stationNumbers);saveMapDisplay();});
$('route-labels').checked=routeLabels;
// Hide entire label markers, including their hit targets, without rebuilding
// routes or interrupting the vehicle animation and simulation clock.
$('rail-map').classList.toggle('hide-route-labels',!routeLabels);
$('route-labels').addEventListener('change',e=>{routeLabels=e.target.checked;$('rail-map').classList.toggle('hide-route-labels',!routeLabels);saveMapDisplay();});
// Keep original v1 records intact. Adapt them only when loading or comparing.
try{const data=window.frameElement?.hasAttribute('data-walk-page')?[]:JSON.parse(localStorage.getItem(STORE)||'[]');if(Array.isArray(data))saved=data.filter(d=>d&&typeof d.name==='string'&&(Array.isArray(d.lines)||Array.isArray(d.stations))&&d.config).slice(0,30);}catch{}
const places=[...new Map([...PROPOSED_NETWORK.flatMap(line=>line.stations),...DESIGN_PRESETS.flatMap(p=>p.stations)].map(reviewedStation).map(station=>[station.id||station.name,station])).values()];
const fields=[
 ['service-controls','speedKmh','Top speed',20,105,1,'km/h','range',1,'Top speed between stations. Acceleration and stops reduce average speed.'],
 ['service-controls','headwayMinutes','Train interval',2,20,.5,'min','range',1,'Time between departures in each direction.'],
 ['service-controls','capacity','Passengers per train',100,1500,1,'people','range',1,'Reference capacity; adjust for the train configuration you want.'],
 ['service-controls','usableLoadFactor','Planned capacity use',.4,1,.05,'%','range',100,'Limits planned loading below the reference train capacity.'],
 ['service-controls','dwellSeconds','Station dwell',15,90,5,'sec','range',1,'Time spent stopped at each intermediate station.'],
 ['service-controls','serviceHours','Daily service',8,24,1,'hours','range',1,'Service centers on 1 pm. An 18-hour day runs from 4 am to 10 pm.'],
 ['demand-controls','catchmentKm','Stop access radius',.3,6,.1,'km','range',1,'Both trip ends must be within this radius of different stops. Feeder travel is included.'],
 ['demand-controls','demandTrips','Example daily travel demand',1000,300000,1000,'person trips','number',1,'One-way trips distributed across the listed markets.'],
 ['demand-controls','carOccupancy','People per car',1,4,.05,'people','number',1,'Determines car trips and the estimated share eligible for carpool lanes.'],
 ['demand-controls','carSpeedKmh','Baseline driving speed',10,80,1,'km/h','number',1,'Reference speed before directional lane adjustments. Parking time stays separate.'],
 ['demand-controls','parkingMinutes','Parking and access time',0,30,1,'min','number',1,'Added to each baseline car trip.'],
 ['demand-controls','feederSpeedKmh','Stop access / feeder speed',5,40,1,'km/h','number',1,'Access uses the faster of walking or feeder travel plus transfer time.'],
 ['demand-controls','accessPenaltyMinutes','Extra access / transfer time',0,20,1,'min','number',1,'Added stop access friction in the trip model.'],
 ['demand-controls','maxSwitchShare','Maximum willingness to switch',0,1,.05,'%','range',100,'Even an attractive transit trip will not replace every car trip.'],
 ['demand-controls','choiceSensitivityMinutes','Travel-time sensitivity',2,30,1,'min','number',1,'Controls how strongly the time difference influences mode choice.'],
 ['demand-controls','walkSpeedKmh','Walking speed to stops',2,7,.1,'km/h','number',1,'The access model chooses walking when faster than the assumed feeder.'],
 ['demand-controls','roadDetourFactor','Road distance multiplier',1,2.5,.05,'×','number',1,'Multiplies direct distances between example trip endpoints; Iroquois markets use the explicit road detours documented in the model notes.'],
 ['service-advanced-controls','accelerationMps2','Train acceleration / braking',.3,1.5,.05,'m/s²','number',1,'Uses the same rate for acceleration and braking.'],
 ['service-advanced-controls','terminalRecoveryMinutes','Round-trip recovery time',0,40,1,'min','number',1,'Total extra time per round trip used to size the operating fleet.'],
 ['service-advanced-controls','spareFleetFraction','Spare fleet allowance',0,.5,.05,'%','range',100,'Extra trains above the fleet needed for the planned interval.'],
 ['demand-controls','demandDays','Equivalent demand days / year',1,365,1,'days','number',1,'Annual savings use this many copies of the example travel day.'],
 ['cost-controls','guidewayCostPerKm','Rail guideway construction',10000000,800000000,1000000,'$M / km','number',.000001,'Construction cost per kilometer of rail guideway.'],
 ['cost-controls','stationCost','Cost per 80 m rail station',1000000,250000000,1000000,'$M','number',.000001,'New station cost scales with the selected platform length. Ferry terminals and bus stops have separate line costs.'],
 ['cost-controls','trainCost','Cost per four-car rail train',1000000,80000000,500000,'$M','number',.000001,'Includes operating and spare trains. Six-car Skyline-compatible formations cost 1.5 times this allowance.'],
 ['cost-controls','depotCost','Rail depot and systems',0,1000000000,10000000,'$M','number',.000001,'Shared by each compatible rail network; separate guideways have their own allowance.'],
 ['cost-controls','contingency','Capital contingency',0,1,.05,'%','range',100,'Added to the construction and fleet subtotal.'],
 ['cost-controls','alignmentFactor','Rail alignment length factor',1,2,.05,'×','number',1,'Multiplies rail station links for a rough length allowance. Ferry and bus routes use their own path lengths.'],
 ['cost-controls','operatingCostPerTrainKm','Variable rail operations',1,100,1,'$ / train-km','number',1,'An assumed variable cost, separate from annual maintenance.'],
 ['cost-controls','maintenanceRate','Annual rail infrastructure maintenance',0,.05,.001,'%','number',100,'Share of guideway and station construction cost per year.'],
 ['cost-controls','annualFixedOperations','Fixed annual rail operations',0,200000000,1000000,'$M / year','number',.000001,'One shared annual rail network staffing and administration allowance.'],
 ['cost-controls','operatingDays','Operating days / year',1,365,1,'days','number',1,'Service runs on this many equivalent days per year.'],
 ['cost-controls','drivingCostPerKm','Avoided variable driving cost',0,1,.01,'$ / vehicle-km','number',1,'Fuel and wear assumption; excludes car ownership, fares, parking and time value.'],
 ['cost-controls','discountRate','Capital discount rate',0,.15,.005,'%','number',100,'Used to annualize upfront public investment.'],
 ['cost-controls','assetLifeYears','Capital recovery period',10,60,1,'years','number',1,'Simplified common asset life; no financing or replacement schedule.'],
];
function getFieldValue(key){return serviceKeys.has(key)?activeLine().config[key]:state.config[key];}
function setFieldValue(key,value){if(serviceKeys.has(key)){activeLine().config[key]=value;
  if(key==='headwayMinutes'&&modeOf(activeLine())==='rail')state.railServicePlan=normalizeRailServicePlan({...state.railServicePlan,serviceOverrides:{...state.railServicePlan.serviceOverrides,[activeLine().id]:{...state.railServicePlan.serviceOverrides?.[activeLine().id],headwayMinutes:value}}});
}else state.config[key]=value;}
function formatField(f,v){return `${n(v*f[8],f[6]==='%'?1:f[6]==='$ / vehicle-km'?2:1)} ${f[6]}`;}
function fieldForMode(field){
  const f=[...field],mode=modeOf(activeLine());
  if(!serviceKeys.has(f[1]))return f;
  const bounds=TRANSIT_CONFIG_BOUNDS[mode]?.[f[1]];
  if(bounds){f[3]=bounds[0];f[4]=bounds[1];}
  const vehicle=vehicleName(mode),stop=stopName(mode);
  if(f[1]==='speedKmh')f[9]=mode==='ferry'?'Speed between terminals. Set boarding and turnaround times separately.':mode==='bus'?'Assumed operating speed between stops. This bus service does not dynamically slow with road congestion.':'Top speed between stations. Acceleration and stops reduce average speed.';
  if(f[1]==='headwayMinutes'){f[2]='Time between departures';f[5]=mode==='ferry'?1:.5;}
  if(f[1]==='capacity'){f[2]=`Passengers per ${vehicle}`;f[9]=`Adjust the reference capacity for your ${vehicle}.`;}
  if(f[1]==='usableLoadFactor')f[9]=`Limits planned loading below the reference ${vehicle} capacity.`;
  if(f[1]==='dwellSeconds'){f[2]=mode==='ferry'?'Boarding time':mode==='bus'?'Time at each stop':'Time at each station';f[9]=mode==='ferry'?'Adds boarding time to each passenger journey, plus dwell at any intermediate terminals. Round-trip recovery below sizes the fleet for terminal turnarounds.':`Time spent stopped at each intermediate ${stop}.`;f[5]=mode==='ferry'?15:5;}
  if(f[1]==='accelerationMps2'){f[2]=mode==='ferry'?'Vessel acceleration / deceleration':`${modeName(mode)} acceleration / braking`;f[5]=mode==='ferry'?.01:.05;}
  if(f[1]==='terminalRecoveryMinutes'&&mode==='ferry')f[9]='Total boarding and turnaround time across both terminals per round trip, in addition to the modeled crossing time.';
  if(f[1]==='spareFleetFraction')f[9]=`Extra ${mode==='bus'?'buses':vehicle+'s'} above the fleet needed for the planned interval.`;
  return f;
}
const lineCostFields=[
 ['guidewayCostPerKm','Route infrastructure',0,1000,.01,'$M / km',1e-6],
 ['stationCost','Cost per stop',0,500,.01,'$M',1e-6],
 ['trainCost','Cost per vehicle',0,100,.01,'$M',1e-6],
 ['depotCost','Depot / support facilities',0,2000,.1,'$M',1e-6],
 ['operatingCostPerTrainKm','Variable operations',0,100,.1,'$ / vehicle-km',1],
 ['maintenanceRate','Annual infrastructure maintenance',0,10,.1,'%',100],
 ['annualFixedOperations','Fixed annual operations',0,200,.1,'$M / year',1e-6],
];
function buildLineCostControls(){
  $('line-cost-controls').innerHTML=lineCostFields.map(([key,label,min,max,step,unit])=>`<div class="rail-field"><label for="line-cost-${key}"><span id="line-cost-label-${key}">${label}</span><output id="line-cost-out-${key}" for="line-cost-${key}"></output></label><input id="line-cost-${key}" type="number" min="${min}" max="${max}" step="${step}" aria-describedby="line-cost-note"></div>`).join('');
  for(const [key,,,,,unit,scale] of lineCostFields){const input=$(`line-cost-${key}`);
    const applyValue=()=>{activeLine().costConfig[key]=Number(input.value)/scale;$(`line-cost-out-${key}`).textContent=`${n(Number(input.value),2)} ${unit}`;};
    input.addEventListener('input',()=>{
      clearTimeout(changeTimer);
      if(input.value===''||!input.validity.valid)return;
      applyValue();changeTimer=setTimeout(()=>recalculate(),75);
    });
    input.addEventListener('change',()=>{
      clearTimeout(changeTimer);
      if(input.value===''||!input.validity.valid){input.reportValidity();updateLineCostControls();return;}
      applyValue();recalculate();
    });
  }
}
function updateLineCostControls(){
  const line=activeLine(),mode=modeOf(line),isRail=mode==='rail';
  $('line-cost-section').hidden=isRail;
  $('line-cost-heading').textContent=`${modeName(mode)} costs for this line`;
  $('line-cost-note').textContent=`${modeName(mode)} costs for ${line.name} only. ${mode==='ferry'?'Terminals include boarding infrastructure.':'Assumes use of existing roads; the route infrastructure allowance can represent new priority works.'} Shared contingency and annualization settings apply below.`;
  for(const [key,label,,,,unit,scale] of lineCostFields){
    const value=line.costConfig[key],input=$(`line-cost-${key}`);
    input.value=value*scale;
    $(`line-cost-out-${key}`).textContent=`${n(value*scale,2)} ${unit}`;
    $(`line-cost-label-${key}`).textContent=key==='stationCost'?`Cost per ${stopName(mode)}`:key==='trainCost'?`Cost per ${vehicleName(mode)}`:key==='operatingCostPerTrainKm'?`Variable ${mode} operations`:label;
  }
}
function buildControls(){
  const definitions = $('service-definitions');
  definitions.replaceChildren();
  for(const parent of ['service-controls','service-advanced-controls','demand-controls','cost-controls'])$(parent).innerHTML=fields.filter(f=>f[0]===parent).map(field=>{const f=fieldForMode(field);
    const [_,key,label,min,max,step,unit,type,scale,note]=f;
    const hintId = 'note-' + key;
    if (parent === 'service-controls') {
      const term = document.createElement('dt'), meaning = document.createElement('dd');
      term.id = 'term-' + key;
      term.textContent = label;
      meaning.id = hintId;
      meaning.textContent = note;
      definitions.append(term, meaning);
    }
    return `<div class="rail-field"><label for="cfg-${key}"><span id="label-${key}">${label}</span><output id="out-${key}" for="cfg-${key}">${formatField(f,getFieldValue(key))}</output></label><input id="cfg-${key}" data-config="${key}" type="${type}" min="${min*scale}" max="${max*scale}" step="${step*scale}" value="${getFieldValue(key)*scale}" aria-describedby="${hintId}">${parent==='service-controls'?'':`<p class="rail-field-note" id="${hintId}">${esc(note)}</p>`}</div>`;
  }).join('');
  for(const f of fields){const input=$(`cfg-${f[1]}`);input.addEventListener('input',()=>{
    if(input.value===''||!input.validity.valid)return;
    setFieldValue(f[1],Number(input.value)/f[8]);$(`out-${f[1]}`).textContent=formatField(f,getFieldValue(f[1]));clearTimeout(changeTimer);changeTimer=setTimeout(()=>recalculate(f[1]==='catchmentKm'||serviceKeys.has(f[1])),75);
  });input.addEventListener('change',()=>{clearTimeout(changeTimer);if(input.value===''||!input.validity.valid)input.value=getFieldValue(f[1])*f[8];recalculate(f[1]==='catchmentKm'||serviceKeys.has(f[1]));});}
  buildLineCostControls();updateControls();
}
function updateControls(){
  $('jump-stops').title = 'Edit stops on ' + activeLine().name;
  $('jump-service').title = 'Set frequency on ' + activeLine().name;
  for(const field of fields){
    const f=fieldForMode(field);
    const [group,key,label,min,max,step,,,scale,note]=f;
    const input=$('cfg-'+key);
    input.min=min*scale;
    input.max=max*scale;
    input.step=step*scale;
    input.value=getFieldValue(key)*scale;
    $('out-'+key).textContent=formatField(f,getFieldValue(key));
    $('label-'+key).textContent=label;
    $('note-'+key).textContent=note;
    if(group==='service-controls')$('term-'+key).textContent=label;
  }
  for(const key of ['catchmentKm','feederSpeedKmh'])$(`cfg-${key}`).disabled=state.busStudyEnabled;
  if(state.busStudyEnabled){$('note-catchmentKm').textContent='Set walking distance in Connections → Bus access to rail.';$('note-feederSpeedKmh').textContent='Bus routes and schedules set this travel time.';}
  const sharedFleet=modeOf(activeLine())==='rail'&&activeLine().vehicleId==='hitachi-honolulu';
  for(const key of ['capacity','usableLoadFactor']){
    const input=$('cfg-'+key);
    input.disabled=sharedFleet;
    input.closest('.rail-field').hidden=sharedFleet;
    $('term-'+key).hidden=sharedFleet;
    $('note-'+key).hidden=sharedFleet;
  }
  updateVehicle();updateLineCostControls();updateRoadOpeningControls();
}
function updateVehicle(){
  const mode=modeOf(activeLine()),vehicle=VEHICLE_PRESETS.find(v=>v.id===activeLine().vehicleId)||initialVehicle;
  const picker=$('vehicle-preset');
  if(picker.dataset.mode!==mode){picker.innerHTML=VEHICLE_PRESETS.filter(v=>(v.mode||'rail')===mode).map(v=>`<option value="${v.id}">${esc(v.name)}</option>`).join('');picker.dataset.mode=mode;}
  $('vehicle-preset-label').textContent=mode==='rail'?'Train model':mode==='ferry'?'Ferry model':'Bus model';
  $('vehicle-preset').value=vehicle.id;$('cfg-speedKmh').max=vehicle.maxSpeedKmh;
  $('vehicle-spec').innerHTML=`<strong>${esc(vehicle.description||vehicle.name)}</strong><p>${esc(vehicle.capacityBasis)} Top speed ${vehicle.maxSpeedKmh} km/h (${n(vehicle.maxSpeedKmh/1.609344,1)} mph).</p>${vehicle.sources?.length?`<div>${vehicle.sources.map(s=>`<a href="${esc(s.url)}" target="_blank" rel="noopener noreferrer">${esc(s.label)} ↗</a>`).join(' · ')}</div>`:''}`;
}
function notify(message){const toast=$('rail-toast');toast.textContent=message;toast.classList.add('show');setTimeout(()=>toast.classList.remove('show'),4500);}
function transferLines(stationId,currentLineId){return state.lines.filter(line=>line.id!==currentLineId&&line.stations.some(station=>station.id===stationId));}
function renderNetwork(){
  $('network-lines').innerHTML=state.lines.map(line=>`<div class="rail-network-line ${line.id===state.activeLineId?'is-selected':''} ${line.enabled?'':'is-disabled'}" style="--line-color:${colorOf(line)}"><label class="rail-enable-line" title="Include ${esc(line.name)} in the network"><input type="checkbox" data-line-enable="${esc(line.id)}" ${line.enabled?'checked':''} aria-label="Include ${esc(line.name)} in the network"><span class="sr-only">Include ${esc(line.name)}</span></label><button type="button" data-line-select="${esc(line.id)}" aria-pressed="${line.id===state.activeLineId}" aria-label="Edit ${esc(line.name)}"><span class="rail-network-line-name"><i aria-hidden="true"></i>${esc(line.shortName||line.name)} · ${esc(line.name)}</span><small><span class="transit-mode-badge">${modeName(modeOf(line))}</span> ${esc(line.stations[0]?.name||'No stops')} → ${esc(line.stations.at(-1)?.name||'Add stops')}</small></button></div>`).join('');
  const enabled=state.lines.filter(line=>line.enabled).length;
  $('network-count').textContent=`${enabled} of ${state.lines.length} lines included`;
  updateActiveLineLabels();
}
function updateActiveLineLabels(){
  const line=activeLine(),mode=modeOf(line),stop=stopName(mode),enabled=line.enabled?'Included in network':'Excluded from results. Check this line to include it.';
  $('selected-line-label').innerHTML=`<span class="rail-selected-swatch" style="background:${colorOf(line)}" aria-hidden="true"></span><strong>Editing ${esc(line.name)}</strong><span>${enabled}</span>`;
  $('route-panel').style.setProperty('--rail-purple',colorOf(line));
  const info=$('vehicle-details');
  if(info.dataset.line!==line.id)info.open=false;
  info.dataset.line=line.id;
  $('design-preset').value=mode==='rail'?(line.presetId||'custom'):'custom';
  $('design-preset').disabled=mode!=='rail';
  $('design-preset').closest('.rail-field').hidden=mode!=='rail';
  $('stop-list-heading').textContent=`${stop[0].toUpperCase()+stop.slice(1)}s, in order`;
  $('station-list').setAttribute('aria-label',`${stop}s in route order`);
  $('clear-line').setAttribute('aria-label',`Clear ${stop}s from ${line.name}`);
  $('selected-route-note').hidden=!line.description&&mode==='rail'&&line.id!=='hickamRail';
  $('selected-route-note').textContent=line.description||(line.id==='hickamRail'?'Proposed rail branch from Makalapa, the nearest East–West hub in the default network, to the Hickam ferry landing. Transfer to East–West at Makalapa and the ferry at Hickam. Public access through the base requires approval.':mode==='ferry'?'Proposed public ferry across Pearl Harbor to the Hickam area. Terminal sites, public access, harbor navigation, and security arrangements require approval.':mode==='bus'?'Proposed bus from the Hickam ferry landing to the Pearl Harbor–Hickam rail interchange. Public access through the base and the exact road alignment require approval.':'');
  const retainedStops=state.busStudyEnabled&&study?.selected.lines.find(item=>item.id===line.id)?.addedOperatingStationIds;
  if(retainedStops?.length){$('selected-route-note').hidden=false;$('selected-route-note').textContent+=' This comparison also keeps the four intermediate operating Skyline stops on the map, so the through service retains all 13 current stations.';}
}
function selectLine(id,{focus=false}={}){
  if(!state.lines.some(line=>line.id===id)){if(busRouteDescriptors().some(line=>line.id===id)){openConnections('bus');busPanel.show({routeId:id});map?.setActiveLine(id);}return;}
  if(workspace.view!=='transit')workspace.selectView('transit');
  state.activeLineId=id;renderNetwork();updateControls();updateStations();renderOperations();map?.setActiveLine(id);
  if(focus)workspace.showMap(()=>map?.fitLine());
}
function updateStations(){
  const line=activeLine(),stations=line.stations;
  $('station-list').innerHTML=stations.map((s,i)=>{const transfers=transferLines(s.id,line.id);return `<li class="rail-station-row"><div class="rail-station-top"><span class="rail-stop-number" style="color:${colorOf(line)}">${i+1}</span><input type="text" data-station-name="${i}" aria-label="Stop ${i+1} name" value="${esc(s.name)}" maxlength="70"></div>${transfers.length?`<p class="rail-transfer-note">Transfer: ${transfers.map(other=>`${esc(other.shortName||other.name)} · ${esc(other.name)}${other.enabled?'':' (excluded)'}`).join(' · ')}</p>`:''}<div class="rail-station-actions">${modeOf(line)==='rail'?`<button data-station-action="bus" data-index="${i}" aria-label="Plan bus access at ${esc(s.name)}">Bus access</button>`:''}<button data-station-action="locate" data-index="${i}" aria-label="Show ${esc(s.name)} on map">Show</button><button data-station-action="up" data-index="${i}" aria-label="Move stop ${i+1} earlier" ${i===0?'disabled':''}>↑</button><button data-station-action="down" data-index="${i}" aria-label="Move stop ${i+1} later" ${i===stations.length-1?'disabled':''}>↓</button><button data-station-action="remove" data-index="${i}" aria-label="Remove stop ${i+1} from ${esc(line.name)}">Remove</button></div>${STATION_LOCATIONS[s.id]?`<a class="rail-site-study" href="stations.html?station=${encodeURIComponent(s.id)}" aria-label="Open aerial and 3D views for ${esc(s.name)}">Aerial & 3D views ↗</a>${Math.abs(s.lat-STATION_LOCATIONS[s.id].lat)>1e-6||Math.abs(s.lon-STATION_LOCATIONS[s.id].lon)>1e-6?'<p class="rail-site-note">Your pin differs from the atlas location.</p>':''}`:''}<details class="rail-coordinate-details"><summary>Edit coordinates</summary><div class="rail-coordinate-fields"><label>Latitude<input type="number" min="21.2" max="21.8" step="0.00001" value="${s.lat.toFixed(5)}" data-coordinate="lat" data-index="${i}" aria-label="Stop ${i+1} latitude"></label><label>Longitude<input type="number" min="-158.35" max="-157.6" step="0.00001" value="${s.lon.toFixed(5)}" data-coordinate="lon" data-index="${i}" aria-label="Stop ${i+1} longitude"></label></div>${transfers.length?'<p class="rail-field-note">Moving or renaming this shared stop updates every line that uses it.</p>':''}</details></li>`;}).join('')||'<li class="rail-empty">Add at least two stops to start this line.</li>';
  $('add-place-button').disabled=stations.length>=MAX_STATIONS;
}
function syncStation(stationId,patch){for(const line of state.lines)for(const station of line.stations)if(station.id===stationId)Object.assign(station,patch);}
function changedStations(fit=false){activeLine().presetId='custom';updateStations();renderNetwork();recalculate(true);if(fit)map?.fitLine();}
function addStation(p){
  const line=activeLine();if(!p)return;
  if(line.stations.length>=MAX_STATIONS){notify(`Each line supports up to ${MAX_STATIONS} stops. Remove one to add another.`);return;}
  if(p.lat<21.2||p.lat>21.8||p.lon< -158.35||p.lon> -157.6){notify('Place the stop within the Oʻahu map area.');return;}
  if(p.id&&line.stations.some(s=>s.id===p.id)){notify('This stop is already on the selected line.');return;}
  if(line.stations.length && distanceKm(line.stations.at(-1),p)<0.001){
    notify('Choose a different location for the next stop.');
    return;
  }
  const shared=p.id?state.lines.flatMap(l=>l.stations).find(s=>s.id===p.id):null;
  line.stations.push(shared?clone(shared):{id:p.id||`custom-${crypto.randomUUID()}`,name:p.name||`New stop ${line.stations.length+1}`,lat:Number(p.lat.toFixed(5)),lon:Number(p.lon.toFixed(5))});changedStations();
}
function metric(label,value,detail){
  const term=document.createElement('dt'),meaning=document.createElement('dd');
  term.textContent=label;
  meaning.textContent=detail;
  $('metric-definitions').append(term,meaning);
  return `<article class="rail-stat"><h3 class="rail-stat-label">${label}</h3><div class="rail-stat-value">${value}</div></article>`;
}
const legDistance = km => km < 1 ? n(km*1000)+' m' : n(km,2)+' km';

function renderRouteChecks(model) {
  const alerts=$('model-warnings');
  const messages=[...new Set(model.warnings)];
  alerts.hidden=!messages.length;
  alerts.classList.toggle('rail-warning',!!messages.length);
  alerts.replaceChildren();
  if (messages.length) {
    const container=messages.length===1 ? alerts : document.createElement('details');
    if(container!==alerts){
      const label=document.createElement('summary');
      label.textContent=`${messages.length} service limits`;
      container.append(label);
      alerts.append(container);
    }
    for(const message of messages){
      const p=document.createElement('p');
      p.textContent=message;
      container.append(p);
    }
  }

  const panel=$('route-checks'), list=$('route-check-list');
  const checks=model.stopChecks;
  panel.hidden=!checks.length;
  list.replaceChildren();
  if(!checks.length){panel.open=false;return;}
  $('route-check-summary').textContent=checks.length===1?'Review 1 stop pair':`Review ${checks.length} stop pairs`;
  for(const check of checks){
    const item=document.createElement('li'), description=document.createElement('span');
    const reason={close:'Close together',gap:'Long gap',duplicate:'Repeated stop'}[check.code];
    description.textContent=`${check.lineName} · ${check.fromName} → ${check.toName} · ${legDistance(check.km)} · ${reason}`;
    item.append(description);
    const owner=state.lines.find(line=>line.id===check.lineId);
    if(owner){
      const edit=document.createElement('button');
      edit.type='button';
      edit.textContent='Edit stops';
      edit.setAttribute('aria-label',`Edit stops on ${owner.name}, ${check.fromName} to ${check.toName}`);
      edit.addEventListener('click',()=>{
        selectLine(owner.id);
        selectTab('route');
        const index=owner.stations.findIndex(s=>s.id===check.toId);
        const row=$('station-list').querySelector(`[data-station-name="${index}"]`)?.closest('li');
        const target=row?.querySelector('button[data-station-action="locate"]')||$('tab-route');
        target.scrollIntoView({block:'center',behavior:'instant'});
        target.focus({preventScroll:true});
      });
      item.append(edit);
    }
    list.append(item);
  }
}

// Distinguish the distance riders see between stops from the length used
// for time and capital estimates. Only shown in Vehicle & route details.
function renderLongestLeg(service){
  const view=$('route-distance');
  view.replaceChildren();
  if(!service.valid || !service.legKm.length)return;
  const train=service.mode==='rail';
  const lengths=train?service.spacingKm:service.legKm;
  const index=lengths.indexOf(Math.max(...lengths));
  const [a,b]=service.stations.slice(index,index+2);
  const label=document.createElement('strong');
  label.textContent=train?'Widest station spacing':service.mode==='ferry'?'Crossing':'Longest nonstop section';
  const names=document.createElement('div');
  names.textContent=`${a.name} → ${b.name}`;
  const distance=document.createElement('div');
  distance.textContent=train
    ? `${legDistance(lengths[index])} apart · ${legDistance(service.legKm[index])} modeled track`
    : `${legDistance(lengths[index])} · ${n(service.legMinutes[index],1)} min`;
  view.append(label,names,distance);
}

function recalculate(updateNetwork=false){
  impactView?.invalidate();growthView.invalidateDraft();fareView.invalidateDraft();
  document.dispatchEvent(new Event('trip-design-change'));
  study=studyFor(state);state.busPlan=study.plan;
  result=state.busStudyEnabled?study.selected.result:simulateRailNetwork({lanePlan:state.lanePlan,dayType:state.busPlan.dayType,farePlan:normalizeFare(state.farePlan),lines:state.lines,config:state.config,transferLinks:state.transferLinks,railServicePlan:state.railServicePlan});
  state.config=globalConfig(result.config);
  for(const line of state.lines){if(modeOf(line)==='rail')continue;const normalized=result.lineResults?.find(r=>r.id===line.id);if(normalized?.config)line.config=serviceConfig(normalized.config,line.vehicleId);if(normalized?.costConfig)line.costConfig=lineCosts(modeOf(line),normalized.costConfig);}
  updateControls();
  const reference=state.busStudyEnabled?currentCase()?.result:null,b=reference?reference.design:result.baseline,d=result.design,c=result.costs;
  // Keep the comparison standard independent of the edited schedule.
  const normal=!Object.keys(state.lanePlan).length?result:state.busStudyEnabled
    ?studyFor({...state,lanePlan:{}}).selected.result
    :simulateRailNetwork({...getDraft(),dayType:state.busPlan.dayType,lanePlan:{}});
  const today=reference||simulateRailNetwork({config:state.config,dayType:state.busPlan.dayType,lines:[]});
  lanes.update(today,normal,result);
  const avoided=b.carTrips-d.carTrips,reduction=b.carTrips?avoided/b.carTrips*100:0,funds=budget(result),priorFunds=reference?budget(reference):null,publicDelta=funds.publicCost-(priorFunds?.publicCost??0),operatingDelta=funds.operating-(priorFunds?.operating??0);
  const costChange=value=>`${value>0?'+':value<0?'−':''}${money(Math.abs(value))}`;
  $('design-glance').innerHTML=`<div><span>Car trips vs ${reference?'current service':'road-only baseline'}</span><strong>${reduction>0?'−':reduction<0?'+':''}${n(Math.abs(reduction),1)}%</strong><small>${n(Math.abs(avoided))} ${avoided>=0?'fewer':'more'} / day · driver trips only</small></div><div><span>Transit journeys / day</span><strong>${n(d.railPassengerTrips)}</strong><small>${POLICIES[result.fares.policy]} · ${n(d.existingTransitPassengerTrips||0)} existing rider trips</small></div><div><span>Net public cost ${reference?'change':''}</span><strong>${costChange(publicDelta)}</strong><small>${reference?'Vs current service · ':''}after sample fares</small></div>`;
  $('metric-definitions').replaceChildren();
  $('result-scope').textContent=`${n(result.config.demandTrips)} trips per day in the sample · Costs cover the full transit network`;
  $('rail-results').innerHTML=metric('Change in daily car trips',`${avoided>0?'−':avoided<0?'+':''}${n(Math.abs(avoided))}`,`${n(b.carTrips)} → ${n(d.carTrips)} · ${reference?'current service → selected case':'road-only → transit'}`)+metric('Daily transit journeys',n(d.railPassengerTrips),`${n(d.newTransitPassengerTrips??d.railPassengerTrips)} former driver trips + ${n(d.existingTransitPassengerTrips||0)} existing rider trips. Transfers count once.`)+metric('Average transit trip',`${n(d.railTravelMinutes,1)} <small>min</small>`,`Door to door, including walking and waiting. ${reference?`Current service takes ${n(reference.design.railTravelMinutes,1)} min.`:''}`)+metric('Upfront transit cost',money(c.capexTotal),'New infrastructure and vehicles only.')+metric('Operating cost change',`${costChange(operatingDelta)}<small> / yr</small>`,`Service and fare administration before fares or capital costs. ${money(priorFunds?.operating??0)} → ${money(funds.operating)} per year.`)+metric('Net public cost change',`${costChange(publicDelta)}<small> / yr</small>`,`${money(funds.operating)} operations + ${money(c.annualizedCapital)} annualized capital less ${money(funds.receipts)} sample fares and ${money(priorFunds?.publicCost??0)} baseline net cost. Road projects are separate.`)+metric(`Fare revenue · ${POLICIES[result.fares.policy]}`,`${money(funds.receipts)}<small> / yr</small>`,'Completed sample journeys after transfers and caps. Revenue offsets public costs only.')+metric('Funding gap · sample fares',`${money(funds.net)}<small> / yr</small>`,`${POLICIES[result.fares.policy]} · total operating cost less fares from sampled trips only`)+metric('Fare recovery · sample',funds.recovery==null?'—':n(100*funds.recovery,2)+'%','Sample receipts as a share of total network operating expenses.')+metric('Driving costs avoided',`${costChange(c.annualDrivingCostSaved-(reference?.costs.annualDrivingCostSaved||0))}<small> / yr</small>`,'Only drivers who switch reduce car trips. Road projects reroute remaining traffic and have separate costs.');
  $('cost-breakdown').innerHTML=`<div class="rail-cost-table">${Object.entries(c.capexBreakdown||{}).map(([key,value])=>`<div class="rail-cost-row"><span>${esc(({guideway:'Route infrastructure',stations:'Stations, terminals & stops',fleet:'Vehicles',depot:'Depots & support facilities',contingency:'Contingency'})[key]||key)}</span><strong>${money(value)}</strong></div>`).join('')}<div class="rail-cost-row rail-cost-total"><span>Upfront transit investment</span><strong>${money(c.capexTotal)}</strong></div><div class="rail-cost-row"><span>Annual operating cost</span><strong>${money(funds.operating)}</strong></div><div class="rail-cost-row"><span>Annual sample fares · ${POLICIES[result.fares.policy]}</span><strong>${money(funds.receipts)}</strong></div><div class="rail-cost-row"><span>Net transit cost vs ${reference?'current service':'road-only baseline'}</span><strong>${costChange(publicDelta)} / yr</strong></div></div><p class="rail-field-note"><a href="#fares">Compare fare policies</a> or <a href="case-study.html#investment">see project returns</a> including time and road impacts.</p>`;
  renderRouteChecks(result);
  if(ready)syncImpact();
  renderOperations();renderMarkets();renderDaily();renderTime();renderComparison();renderRailServices();
  if(updateNetwork)map?.setNetwork(mapLines(),{activeLineId:state.activeLineId,catchment:state.config.catchmentKm});
  map?.update({...mapStudyOptions(),hour:state.hour,mode:state.mapView,markerWeight:state.markerWeight,result,roadProjects:state.roadProjects,activeRoadProjectId:state.activeRoadProjectId,comparisonScope:state.comparisonScope});
}
function renderRailServices(){
  if(!result)return;
  const patterns=['transfer','through-hawaii-kai','through-ala-moana'];
  const comparisons=patterns.map(pattern=>{
    if(pattern===state.railServicePlan.pattern)return {pattern,result};
    const design={...state,railServicePlan:normalizeRailServicePlan({...state.railServicePlan,pattern})};
    const candidate=state.busStudyEnabled?studyFor(design).selected.result:simulateRailNetwork({lanePlan:design.lanePlan,dayType:design.busPlan.dayType,farePlan:normalizeFare(design.farePlan),lines:design.lines,config:design.config,transferLinks:design.transferLinks,railServicePlan:design.railServicePlan});
    return {pattern,result:candidate};
  });
  railServices.update({plan:state.railServicePlan,report:result.railService,result,comparisons,lines:state.lines,hour:state.hour});
}
function renderOperations(){
  if(!result)return;
  const line=activeLine(),mode=modeOf(line),vehicle=vehicleName(mode),vehicles=mode==='bus'?'buses':vehicle+'s',stops=stopName(mode)+'s';
  const selected=(line.enabled?result.lineResults?.find(r=>r.id===line.id):null)||simulateRailDesign({stations:line.stations,legPaths:line.legPaths,vehicleId:line.vehicleId,mode,costConfig:line.costConfig,config:{...state.config,...line.config}});
  renderLongestLeg(selected);
  const ops=selected.operations||{},network=result.operations||{},vehicleKm=ops.vehicleKmPerYear??ops.trainKmPerYear,vehicleKmLabel=vehicleKm>=1e6?`${n(vehicleKm/1e6,2)}M`:n(vehicleKm);
  $('operation-summary').innerHTML=`<div class="rail-network-operations"><span><strong>${n(result.activeLineCount)}</strong>Included lines</span><span><strong>${n(result.routeKm,1)} km</strong>Route length</span><span><strong>${n(result.stationCount)}</strong>Unique network stops</span><span><strong>${n(network.vehiclesRequired??network.trainsRequired)}</strong>Network vehicles incl. spares</span></div><h3 class="rail-selected-operation-heading"><i style="background:${colorOf(line)}" aria-hidden="true"></i>${esc(line.name)} <small>${line.enabled?'Selected line':'Excluded line · service preview'}</small></h3><div class="rail-operation-grid"><span><strong>${n(selected.routeKm,1)} km</strong>Selected line length</span><span><strong>${n(selected.stationCount)}</strong>Selected line ${stops}</span><span><strong>${n(ops.oneWayMinutes,1)} min</strong>Selected line end-to-end time</span><span><strong>${n(ops.vehiclesRequired??ops.trainsRequired)}</strong>Selected line ${vehicles} incl. spares</span><span><strong>${n(selected.design?.passengerCapacityPerHour)}</strong>Places / hour / direction on this line</span><span><strong>${vehicleKmLabel}</strong>Selected line ${vehicle}-km / year</span></div><p class="rail-field-note rail-bottom-note">Shared stops count once.</p>`;
}
function renderMarkets(){
  $('market-table').innerHTML=`<table class="rail-table"><caption>Example travel markets · one-way daily person trips</caption><thead><tr><th scope="col">Trip market</th><th scope="col">Daily demand</th><th scope="col">Transit journeys</th><th scope="col">Transit trip time</th><th scope="col">Lines used</th></tr></thead><tbody>${result.markets.map(m=>{const lineNames=(m.lineIds||[]).map(id=>result.lineResults.find(l=>l.id===id)?.name||id);return `<tr><th scope="row">${esc(`${m.origin.name} → ${m.destination.name}`)}</th><td>${n(m.demandPeople??m.demandTrips??m.people)}</td><td>${n(m.railPassengerTrips??m.railTrips)}</td><td>${m.served===false?'No usable connection':Number.isFinite(m.railMinutes)?`${n(m.railMinutes,1)} min`:'No transit journeys'}</td><td>${lineNames.length?esc(lineNames.join(' + ')):'—'}${m.transferPassengerTrips>0?`<small class="rail-market-transfer">${n(m.transferPassengerTrips)} transfer journeys</small>`:''}</td></tr>`;}).join('')}</tbody></table><p class="rail-field-note">Demand is shared across all included lines, so the same journey is never counted twice. Routes may use transfers at shared stops. Direction changes between morning and evening.</p>`;
}
function renderDaily(){
  const reference=state.busStudyEnabled?currentCase()?.result:null,hours=(result.hourly||[]).map((h,i)=>({...h,baselineCarTrips:reference?.hourly[i]?.carTrips??h.baselineCarTrips})),max=Math.max(1,...hours.flatMap(h=>[h.baselineCarTrips??h.carTrips+h.divertedCarTrips,h.carTrips]));
  $('daily-chart').innerHTML=`<div class="rail-chart-legend"><span><i class="rail-chart-baseline"></i>${reference?'Current service':'Road-only baseline'}</span><span><i class="rail-chart-design"></i>Selected transit case</span></div><svg viewBox="0 0 720 170" role="img" aria-label="Modeled hourly car trips. Daily totals: ${n(reference?.design.carTrips??result.baseline.carTrips)} in the reference case and ${n(result.design.carTrips)} in the selected case.">${hours.map((h,i)=>{const b=h.baselineCarTrips??h.carTrips+h.divertedCarTrips;return `<g><title>${clock(i)}: ${n(b)} baseline car trips; ${n(h.carTrips)} with network</title><rect x="${10+i*29}" y="${135-b/max*110}" width="11" height="${b/max*110}" fill="#ccd3ca"/><rect x="${22+i*29}" y="${135-h.carTrips/max*110}" width="11" height="${h.carTrips/max*110}" fill="#426e55"/>${i%4===0?`<text x="${20+i*29}" y="157" text-anchor="middle" font-size="11" fill="#65716b">${clock(i).replace(':00','')}</text>`:''}</g>`;}).join('')}</svg>`;
}
function renderClock(){
  const seconds=Math.floor(state.hour*3600+1e-6);
  if(seconds===lastClockSecond)return;
  lastClockSecond=seconds;$('rail-hour').value=seconds;$('hour-label').textContent=clock(state.hour,true);
  $('rail-hour').setAttribute('aria-valuetext',clock(state.hour,true)+' Hawaiʻi time');
}
function mapViewLabel(mode=state.mapView){
  if(state.comparisonScope==='road')return mode==='design'?((includedRoads().length||Object.keys(state.lanePlan).length)?'Your roads · same transit':'Current roads · same transit'):'Current roads · same transit';
  return mode==='design'?(state.busStudyEnabled?study?.selected.label||'Selected transit case':'With included proposals'):(state.busStudyEnabled?'Current service reference':'Without proposed transit or roads');
}
function renderTime(){
  renderClock();lanes.updateTime();document.dispatchEvent(new Event('trip-clock'));
  connections.update({result,lines:state.lines,transferLinks:state.transferLinks,hour:state.hour});
  busPanel.update({plan:state.busPlan,stations:busStations(),routes:busRouteDescriptors(),comparison:study,hour:state.hour});
  $('rail-time-heading').textContent=`${({weekday:'WEEKDAY',saturday:'SATURDAY',sunday:'SUNDAY'}[state.busPlan.dayType])} · HAWAIʻI TIME`;
  const roadScope=state.comparisonScope==='road';
  $('comparison-scope').value=state.comparisonScope;
  $('view-mode-label').textContent=mapViewLabel();
  $('traffic-comparison-context').textContent=roadScope?'Same transit · same time':'Current vs selected transit · same time';
  $('traffic-baseline-title').textContent=roadScope?'Current roads':state.busStudyEnabled?'Current service reference':'Without proposals';
  $('traffic-design-title').textContent=roadScope?((includedRoads().length||Object.keys(state.lanePlan).length)?'Your roads':'Current roads'):state.busStudyEnabled?study?.selected.label||'Selected transit case':'With included proposals';
  $('traffic-comparison-help').textContent=roadScope?'Transit demand stays fixed. Lane edits change speeds and road connections reroute cars.':'Driver choices respond to travel time and fares. The moving dots also reflect road speeds.';
  for(const mode of ['baseline','design'])$(`traffic-${mode}`).setAttribute('aria-pressed',String(state.mapView===mode));
  $('rail-overlay-note').textContent=roadScope?'Same proposed transit in both views':state.mapView==='design'?'Proposed transit overlay':'Proposed alignments for reference';
  for(const button of document.querySelectorAll('[data-road-hour]'))button.setAttribute('aria-pressed',String(Math.floor(state.hour)===Number(button.dataset.roadHour)));
  const h=result.hourly?.[Math.floor(state.hour)];if(!h)return;
  const baseline=(state.busStudyEnabled?currentCase()?.result.hourly?.[Math.floor(state.hour)]?.carTrips:null)??h.baselineCarTrips??h.carTrips+h.divertedCarTrips;
  $('hourly-summary').innerHTML=roadScope?`<strong>24-hour road experiment</strong><span> · transit is held the same in both map views.</span><small>Road proposals change routes, not the number of trips people make.</small>`:`<strong>${n(baseline)} → ${n(h.carTrips)}</strong> car trips this hour from transit <span>· ${n(h.railPassengerTrips)} unique transit journeys</span><small>Only drivers who switch reduce car trips.</small>`;
}
function renderTrafficComparison(comparison){
  for(const mode of ['baseline','design']){
    const summary=comparison[mode];
    $(`traffic-${mode}-cars`).textContent=n(summary.carsOnRoad);
    $(`traffic-${mode}-slow-km`).textContent=n(summary.congestedKm,1);
  }
  const before=comparison.baseline,after=comparison.design;
  const occupancyChange=before.carsOnRoad>0?(after.carsOnRoad-before.carsOnRoad)/before.carsOnRoad*100:0;
  const slowChange=after.congestedKm-before.congestedKm;
  const change=(v,unit)=>Math.abs(v)<1e-8?`no change in ${unit}`:`${Math.abs(v)<.05?'<0.1':n(Math.abs(v),1)}${unit==='cars on roads'?'%':''} ${v>0?'more':'fewer'} ${unit}`;
  const slow=Math.abs(slowChange)<1e-8?'unchanged slow-road distance':`${Math.abs(slowChange)<.05?'<0.1':n(Math.abs(slowChange),1)} km ${slowChange>0?'more':'less'} slow road`;
  $('traffic-comparison-note').textContent=`At ${clock(state.hour)}: ${change(occupancyChange,'cars on roads')} · ${slow}. Counts show cars occupying roads at this moment, not trips removed.`;
  if(comparison.roadProjects){lastRoadProjects=comparison.roadProjects;renderRoadProjectsImpact(lastRoadProjects);if(lastRoadProjects.available===false&&state.comparisonScope==='road')$('traffic-comparison-note').textContent='Road proposal data unavailable. Both views retain the existing roads; transit modeling remains available.';}
}
const roadFields=[['diversionPct','%'],['speedMph',' mph'],['capacityPerHour',' cars']];
const roadCount=value=>value>0&&value<.05?'<0.1':n(value,value>0&&Math.abs(value)<10?1:0);
const roadProject=()=>ROAD_PROJECTS.find(project=>project.id===state.activeRoadProjectId)||ROAD_PROJECTS[0];
const includedRoads=()=>ROAD_PROJECTS.filter(project=>!project.baseline&&state.roadProjects[project.id]?.enabled);
function renderRoadProjectList(){
  $('road-project-list').innerHTML=ROAD_PROJECTS.map(project=>`<div class="road-project-row ${project.id===state.activeRoadProjectId?'is-selected':''}" style="--road-color:${esc(project.color||'#566d69')}">${project.baseline?'<span class="road-baseline-check" title="Included in the current-road baseline" aria-label="Current road">✓</span>':`<label class="road-project-check"><input type="checkbox" data-road-enable="${esc(project.id)}" aria-label="Include ${esc(project.name)}" ${state.roadProjects[project.id]?.enabled?'checked':''}></label>`}<button type="button" data-road-select="${esc(project.id)}" aria-label="Explore ${esc(project.name)}" aria-pressed="${project.id===state.activeRoadProjectId}"><span>${esc(project.name)}</span><small>${esc(project.status)}</small></button></div>`).join('');
}
function updateRoadOpeningControls(){
  const project=roadProject(),config=state.roadProjects[project.id]||project.defaults;
  renderRoadProjectList();
  $('road-selected-heading').innerHTML=`<span class="road-status-badge">${esc(project.status)}</span><h3>${esc(project.name)}</h3>`;
  $('road-route-description').textContent=project.description;
  $('road-opening-controls').hidden=Boolean(project.baseline);
  $('road-opening-enabled').checked=Boolean(config.enabled);
  $('road-access-mode').value=config.accessMode||'daily';
  $('road-access-mode').disabled=!config.enabled;
  $('road-access-note').textContent=config.accessMode==='emergency'?'Emergency access activated':'Proposed public access throughout the day';
  $('road-access-help').hidden=Boolean(config.enabled||project.baseline);
  $('road-access-help').textContent='Include this road to change its settings.';
  for(const [key,unit] of roadFields){const input=$(`road-${key}`),bounds=project.bounds?.[key]||ROAD_PROJECT_BOUNDS[key];input.min=bounds[0];input.max=bounds[1];input.value=config[key]??project.defaults?.[key]??bounds[0];input.disabled=!config.enabled;$(`road-out-${key}`).textContent=n(Number(input.value))+unit;}
  $('road-opening-state').textContent=project.baseline?'Current road · included in both views.':config.enabled?'Included in your design':'Excluded from your design';
  $('road-opening-panel').classList.toggle('is-disabled',!project.baseline&&!config.enabled);
  $('road-project-evidence').innerHTML=`<p>${esc(project.geometryNotes||'')}</p><div class="road-reference-links">${(project.sources||[]).map(source=>`<a href="${esc(source.url)}" target="_blank" rel="noopener noreferrer">${esc(source.label)} ↗</a>`).join('')}</div>`;
}
function selectRoadProject(id,{focus=false,reveal=true}={}){
  if(!ROAD_PROJECTS.some(project=>project.id===id))return;
  if(reveal&&workspace.view!=='roads')workspace.selectView('roads');
  map?.clearLane();state.activeRoadProjectId=id;updateRoadOpeningControls();
  if(lastRoadProjects)renderRoadProjectsImpact(lastRoadProjects);
  map?.update({activeRoadProjectId:id});if(focus)workspace.showMap(()=>map?.fitRoadOpening(id));
}
function updateRoadOpening(){
  state.roadProjects=normalizeRoadProjects(state.roadProjects);updateRoadOpeningControls();renderTime();renderComparison();
  document.dispatchEvent(new Event('trip-design-change'));
  map?.update({roadProjects:state.roadProjects,activeRoadProjectId:state.activeRoadProjectId,comparisonScope:state.comparisonScope});
}
function renderRoadProjectsImpact(impact){
  const project=roadProject(),selectedImpact=impact.projects?.find(item=>item.id===project.id),enabled=Boolean(state.roadProjects[project.id]?.enabled),count=includedRoads().length;
  $('road-network-total').textContent=`${count} road proposal${count===1?'':'s'} included · ${roadCount(impact.divertedCarsPerHour||0)} route diversions / hour · ${roadCount(impact.dailyDivertedCars||0)} rerouted / day`;
  $('road-project-results').innerHTML=`<table class="rail-table"><caption>Road proposals at ${clock(state.hour)}</caption><thead><tr><th scope="col">Route</th><th scope="col">State</th><th scope="col">Cars / hour</th></tr></thead><tbody>${ROAD_PROJECTS.map(p=>{const item=impact.projects?.find(item=>item.id===p.id),included=state.roadProjects[p.id]?.enabled;return `<tr${p.id===project.id?' class="is-selected"':''}><th scope="row"><button type="button" data-road-result="${esc(p.id)}">${esc(p.shortName||p.name)}</button></th><td>${p.baseline?'Current road':item?.available===false?'Unavailable':!included?'Excluded':state.roadProjects[p.id]?.accessMode==='emergency'?'Emergency active':'Included'}</td><td>${p.baseline?'Baseline':item?.available===false?'—':roadCount(item?.divertedCarsPerHour||0)}</td></tr>`;}).join('')}</tbody></table>`;
  $('road-day-heading').textContent=project.name;
  if(project.baseline){$('road-day-total').textContent='Current-road baseline';$('road-current-stats').innerHTML='';$('road-route-interpretation').textContent='This existing road is included in both views.';$('road-day-profile').innerHTML='';return;}
  if(!selectedImpact||selectedImpact.available===false){$('road-day-total').textContent='Route estimate unavailable';$('road-current-stats').innerHTML='<p class="rail-field-note">No impact is estimated until this route’s data is available.</p>';$('road-route-interpretation').textContent='';$('road-day-profile').innerHTML='';return;}
  const p=selectedImpact,hours=p.hourly||[],max=Math.max(1,...hours.map(h=>h.divertedCarsPerHour||0)),hour=Math.floor(state.hour),expanded=$('road-day-profile').querySelector('details')?.open||false;
  const signed=value=>!Number.isFinite(value)?'—':Math.abs(value)>0&&Math.abs(value)<.05?`<0.1% ${value<0?'lower':'higher'}`:`${value>0?'+':value<0?'−':''}${n(Math.abs(value),1)}%`;
  $('road-day-total').textContent=enabled?`${roadCount(p.dailyDivertedCars)} rerouted trips / day`:'Proposal excluded';
  $('road-current-stats').innerHTML=`<div><strong>${roadCount(p.divertedCarsPerHour)}</strong><span>cars / hour on this connection</span></div><div><strong>${n(p.newMinutes,1)} <small>min</small></strong><span>modeled alternative journey</span></div><div><strong>${signed(p.oldRouteChangePct)}</strong><span>original-route demand change</span></div><div><strong>${signed(p.receivingChangePct)}</strong><span>receiving-road demand change</span></div>`;
  $('road-route-interpretation').textContent=!enabled?'Include this road to see its effects.':`${p.divertedCarsPerHour===0?'No drivers switch at this time with these assumptions. ':''}Original journey ${n(p.oldMinutes,1)} → alternative ${n(p.newMinutes,1)} minutes. ${n(p.routeKm,1)} km of connection. ${n(p.capacityUtilizationPct,1)}% of assumed capacity used.${state.roadProjects[project.id].accessMode==='emergency'?' Emergency access is activated.':''}`;
  if(enabled&&(p.oldUnmodeledKm||0)+(p.receivingUnmodeledKm||0)>0)$('road-route-interpretation').textContent+=` Coverage: ${n(p.oldUnmodeledKm||0,1)} km of the original route and ${n(p.receivingUnmodeledKm||0,1)} km of receiving roads lack modeled speeds. Journey times assume ${n(p.fallbackSpeedMph||25)} mph there.`;
  $('road-day-profile').innerHTML=`<div class="road-profile-scale"><span>Cars / hour · selected route</span><span>Peak ${roadCount(Math.max(0,...hours.map(h=>h.divertedCarsPerHour||0)))}</span></div><svg viewBox="0 0 720 140" role="img" aria-label="Modeled route diversions on ${esc(project.name)} over 24 hours. ${roadCount(p.dailyDivertedCars)} trips per day.">${hours.map((h,i)=>{const height=Math.max(0,(h.divertedCarsPerHour||0)/max*94),x=8+i*29.5;return `<g><title>${clock(h.hour??i)}: ${roadCount(h.divertedCarsPerHour)} cars rerouted</title><rect x="${x}" y="${106-height}" width="23" height="${height}" rx="2" fill="${i===hour?esc(project.color||'#a16b2b'):'#90aaa0'}"/>${i===hour?`<path d="M${x} 111h23" stroke="#a16b2b" stroke-width="3"/>`:''}${i%4===0?`<text x="${x+11.5}" y="134" text-anchor="middle" font-size="12" fill="#53635c">${clock(i).replace(':00','')}</text>`:''}</g>`;}).join('')}</svg><details class="road-hourly-data" ${expanded?'open':''}><summary>Hourly numbers and capacity</summary><p>Assumed total capacity: ${n(p.capacityPerHour)} cars / hour. Excess demand stays on the original route.</p><div class="rail-table-wrap"><table class="rail-table"><caption>Rerouted car trips</caption><thead><tr><th scope="col">Hour</th><th scope="col">Cars rerouted</th></tr></thead><tbody>${hours.map((h,i)=>`<tr><th scope="row">${clock(h.hour??i)}</th><td>${roadCount(h.divertedCarsPerHour)}</td></tr>`).join('')}</tbody></table></div></details>`;
}
function currentDesign(){return {schema:SCHEMA,lanePlan:normalizeLanes(state.lanePlan),laneCosts:laneCosts(state.laneCosts),farePlan:normalizeFare(state.farePlan),railServicePlan:clone(state.railServicePlan),busPlan:clone(state.busPlan),busStudyEnabled:state.busStudyEnabled,busReference:{feedSha256:BUS_INTEGRATION_DATA.meta.feedSha256,verifiedAt:BUS_INTEGRATION_DATA.meta.verifiedAt},name:($('scenario-name').value.trim()||'Untitled network').slice(0,80),lines:clone(state.lines),transferLinks:clone(state.transferLinks),activeLineId:state.activeLineId,config:{...state.config},roadProjects:clone(state.roadProjects),activeRoadProjectId:state.activeRoadProjectId,comparisonScope:state.comparisonScope,hour:state.hour,savedAt:new Date().toISOString()};}
function adaptSaved(entry){
  entry={...entry,lanePlan:normalizeLanes(entry.lanePlan),laneCosts:laneCosts(entry.laneCosts),farePlan:normalizeFare(entry.farePlan),railServicePlan:normalizeRailServicePlan(entry.railServicePlan),busPlan:normalizeBusPlan(entry.busPlan),busStudyEnabled:entry.busStudyEnabled!==false&&Boolean(entry.busPlan),transferLinks:normalizeTransferLinks(entry.transferLinks??EWA_FERRY_TRANSFER_LINKS),roadProjects:normalizeRoadProjects(entry.roadProjects),activeRoadProjectId:ROAD_PROJECTS.some(p=>p.id===entry.activeRoadProjectId)?entry.activeRoadProjectId:ROAD_PROJECTS[0].id,comparisonScope:entry.comparisonScope==='road'?'road':'network',hour:Number.isFinite(entry.hour)?Math.max(0,Math.min(86399/3600,entry.hour)):state.hour};
  if(Array.isArray(entry.lines)){const lines=normalizedLines(entry.lines);return {...entry,lines,config:globalConfig(entry.config),activeLineId:lines.some(l=>l.id===entry.activeLineId)?entry.activeLineId:lines[0]?.id};}
  const vehicleId=VEHICLE_PRESETS.some(v=>v.id===entry.vehicleId)?entry.vehicleId:initialVehicle.id;
  return {...entry,lines:normalizedLines([{id:'saved-line',name:entry.name,shortName:'Saved line',color:'#76549a',enabled:true,vehicleId,stations:entry.stations||[],config:serviceConfig(entry.config,vehicleId)}]),activeLineId:'saved-line',config:globalConfig(entry.config)};
}
function renderSaved(selected){
  const picker=$('saved-design');
  picker.disabled=!saved.length;
  picker.replaceChildren(new Option(saved.length?'Choose a saved design':'Save a design first',''));
  saved.forEach((d,i)=>picker.add(new Option(d.name+(Array.isArray(d.lines)?'':' · single line'),String(i))));
  if(selected!==undefined)picker.value=String(selected);
  renderComparison();
}
function renderComparison(){
  const index=$('saved-design').value,other=index!==''?saved[Number(index)]:null;
  $('load-design').disabled=!other;$('delete-design').disabled=!other;
  if(!other||!result){$('saved-comparison').innerHTML='<p class="rail-field-note">Save a network, change its assumptions, then choose the saved version to compare side by side. Older single-line designs remain available.</p>';return;}
  const adapted=adaptSaved(other),savedStudy=adapted.busStudyEnabled?studyFor(adapted):null,comparison=savedStudy?savedStudy.selected.result:simulateRailNetwork({lanePlan:adapted.lanePlan,dayType:adapted.busPlan.dayType,farePlan:normalizeFare(adapted.farePlan),lines:adapted.lines,config:adapted.config,transferLinks:adapted.transferLinks,railServicePlan:adapted.railServicePlan});
  $('saved-comparison').innerHTML=`<table class="rail-table"><caption>Current network compared with ${esc(other.name)}</caption><thead><tr><th>Measure</th><th>Current</th><th>Saved</th></tr></thead><tbody>${ROAD_PROJECTS.filter(p=>!p.baseline).map(p=>`<tr><th>${esc(p.name)}</th><td>${state.roadProjects[p.id]?.enabled?'Included':'Excluded'}</td><td>${adapted.roadProjects[p.id]?.enabled?'Included':'Excluded'}</td></tr>`).join('')}<tr><th>Lane rules changed</th><td>${Object.keys(state.lanePlan).length}</td><td>${Object.keys(adapted.lanePlan).length}</td></tr><tr><th>Included transit lines</th><td>${n(result.activeLineCount)}</td><td>${n(comparison.activeLineCount)}</td></tr><tr><th>Daily transit journeys</th><td>${n(result.design.railPassengerTrips)}</td><td>${n(comparison.design.railPassengerTrips)}</td></tr><tr><th>Car trips / day</th><td>${n(result.design.carTrips)}</td><td>${n(comparison.design.carTrips)}</td></tr><tr><th>Bus network</th><td>${state.busStudyEnabled?esc(study.selected.label):'Legacy road-only reference'}</td><td>${savedStudy?esc(savedStudy.selected.label):'Legacy road-only reference'}</td></tr><tr><th>Upfront transit cost</th><td>${money(result.costs.capexTotal)}</td><td>${money(comparison.costs.capexTotal)}</td></tr><tr><th>Fare policy</th><td>${POLICIES[result.fares.policy]}</td><td>${POLICIES[comparison.fares.policy]}</td></tr><tr><th>Annual sample fares</th><td>${money(budget(result).receipts)}</td><td>${money(budget(comparison).receipts)}</td></tr><tr><th>Net annual transit cost</th><td>${money(budget(result).publicCost)}</td><td>${money(budget(comparison).publicCost)}</td></tr></tbody></table><p class="rail-field-note">Each design uses its own saved assumptions and rider mix. Current and saved scenarios may have different baselines; car-trip totals are shown for comparison. Transit costs exclude road proposals.</p>`;
}
$('design-preset').innerHTML=DESIGN_PRESETS.map(p=>`<option value="${p.id}">${esc(p.name)}</option>`).join('')+'<option value="custom">Custom / proposed line layout</option>';
$('vehicle-preset').innerHTML=VEHICLE_PRESETS.map(v=>`<option value="${v.id}">${esc(v.name)}</option>`).join('');
$('add-place').innerHTML=places.map((p,i)=>`<option value="${i}">${esc(p.name)}</option>`).join('');
$('vehicle-source-links').innerHTML=VEHICLE_PRESETS.map(v=>`<li><strong>${esc(v.name)}</strong> — ${v.sources?.length?v.sources.map(s=>`<a href="${esc(s.url)}" target="_blank" rel="noopener noreferrer">${esc(s.label)} ↗</a>`).join(' · '):esc(v.description||'Custom service settings.')}</li>`).join('');
const networkSources=Array.isArray(NETWORK_SOURCES)?NETWORK_SOURCES:Object.values(NETWORK_SOURCES||{});
$('network-source-links').innerHTML=networkSources.map(source=>`<li><a href="${esc(source.url)}" target="_blank" rel="noopener noreferrer">${esc(source.label||source.title||source.name||'Network reference')} ↗</a>${source.note?` — ${esc(source.note)}`:''}</li>`).join('');
$('model-notes').innerHTML=`<p><strong>Journeys and capacity.</strong> All lines share the selected travel demand. Route choice compares access, waiting, riding and transfer time with driving and parking. Average waits use half each service’s departure interval; availability is checked when the journey starts. Transfers count once in network journeys, while each boarding uses capacity. Existing transit riders and people switching from cars are tracked separately; only the latter reduce car trips.</p>
<p><strong>Service and costs.</strong> Each line has its own vehicle, speed, interval, dwell and operating hours. Shared stops connect lines; walking links add walking time and a connection buffer. Identical rail guideway links count once. Bus and ferry lines have their own infrastructure, fleet and operating costs. Current assets have zero new capital cost. Annual costs repeat the selected day profile over the configured operating days. Net public costs subtract sample fares. <a href="#fares">Fares &amp; funding</a> compares the same network with different prices. Each journey uses capacity on every leg and generates receipts only if served.</p>
<p><strong>Traffic and roads.</strong> Transit uptake adjusts car demand near operating lines, which changes dot density, speed and color. Overlapping service areas count once. Traffic cards show cars on roads at the selected time and the length of slow roads. Road proposals shift cars between original and receiving routes, subject to capacity. The road comparison fixes transit demand. Weekday carpool lanes, shoulders and contraflows change speeds. Results shows the effect of lane edits on transit use, time and driving costs. ${esc(ROAD_PROJECT_ASSUMPTIONS.coverageBasis)}</p>
<p><strong>Bus connections.</strong> The current-service catalog includes ${BUS_INTEGRATION_DATA.currentServices.length} of the 117 published bus routes and all 13 operating Skyline stations. Route profiles use mean intervals and median running times from one direction in both directions. Adapted services replace their matching reference route; disabling an adaptation restores that route. Useful direct routes remain. Weekday, Saturday and Sunday settings are independent. The <a href="${esc(BUS_INTEGRATION_DATA.meta.source)}" target="_blank" rel="noopener">official GTFS snapshot</a> was checked ${esc(BUS_INTEGRATION_DATA.meta.verifiedAt)}. Full schedules are in the <a href="./">Oʻahu today</a>. See also <a href="https://www.honolulu.gov/dts/new-and-modified-thebus-routes-to-improve-connectivity-with-skylines-expansion-starting-october-16th/" target="_blank" rel="noopener">DTS rail connections</a> and <a href="https://www.thebus.org/Fare/FareAndPasses.asp" target="_blank" rel="noopener">HOLO fares</a>.</p>
<p><strong>Harbor connections.</strong> Iroquois trip comparisons use road distances of 32 km to Hickam, 28 km to Makalapa and 38 km to Downtown. Harbor access zones keep walking paths on the same side of the water. The proposed Makalapa–Hickam branch follows a landward route to the ferry transfer. Harbor navigation, terminal sites and public access through Pearl Harbor–Hickam require approval. The proposed ʻEwa–Honolulu ferry connects Iroquois Point with Aloha Tower, with buses at both ends.</p>
<p><strong>Station locations.</strong> The <a href="stations.html">Station Atlas</a> has aerials and 3D views for all 35 rail stops. Saved designs retain their coordinates. Upper Kalihi’s platform location remains unresolved; the Hickam marine berth and walking link need a separate layout.</p>`;

const transitTabs=['route','service','connections'];
function selectTab(name){for(const tab of transitTabs){$(`tab-${tab}`).setAttribute('aria-selected',String(tab===name));$(`tab-${tab}`).tabIndex=tab===name?0:-1;$(`${tab}-panel`).hidden=tab!==name;}}
for(const [index,tab] of transitTabs.entries()){$(`tab-${tab}`).addEventListener('click',()=>selectTab(tab));$(`tab-${tab}`).addEventListener('keydown',e=>{if(['ArrowLeft','ArrowRight','Home','End'].includes(e.key)){e.preventDefault();const next=e.key==='Home'?0:e.key==='End'?transitTabs.length-1:(index+(e.key==='ArrowRight'?1:-1)+transitTabs.length)%transitTabs.length;selectTab(transitTabs[next]);$(`tab-${transitTabs[next]}`).focus();}});}
function openConnections(kind){workspace.selectView('transit');selectTab('connections');if(kind==='north'){connections.showNorthernJourney();$('station-bus-panel').open=false;}else if(kind==='ferry'){connections.showFerryJourney();$('station-bus-panel').open=false;}else if(kind==='bus'){if(!state.busStudyEnabled){state.busStudyEnabled=true;recalculate(true);}busPanel.show({});}$('tab-connections').focus({preventScroll:true});const panel=$('connections-panel'),controls=$('rail-controls');if(matchMedia('(min-width:941px)').matches){const tabs=$('tab-connections').closest('[role=tablist]');controls.scrollTop+=panel.getBoundingClientRect().top-controls.getBoundingClientRect().top-tabs.offsetHeight-12;}else panel.scrollIntoView({block:'start'});}
$('open-connections').addEventListener('click',()=>openConnections('ferry'));
$('open-north-connections').addEventListener('click',()=>openConnections('north'));
$('open-station-buses').addEventListener('click',()=>openConnections('bus'));
function openRailServices(){
  workspace.selectView('transit');$('rail-service-panel').open=true;
  $('rail-service-panel').scrollIntoView({block:'start',behavior:'instant'});
}
// Shortcuts to the selected route's settings, past the full network list.
function openLineSetting(tab,control) {
  selectTab(tab);
  const target = $(control);
  if(tab==='service'&&!$('vehicle-details').open){
    $('selected-line-label').scrollIntoView({block:'start',behavior:'instant'});
  }else target.scrollIntoView({block:'center',behavior:'instant'});
  target.focus({preventScroll:true});
}
$('jump-service').addEventListener('click',()=>openLineSetting('service','cfg-headwayMinutes'));
$('jump-stops').addEventListener('click',()=>openLineSetting('route','tab-route'));
$('open-rail-services').addEventListener('click',openRailServices);
$('edit-rail-services').addEventListener('click',openRailServices);
$('scenario-name').value=initialName||'My Oʻahu network';
$('car-weight').value=state.markerWeight;
$('day-speed').value=initialRate;
playback=createPlaybackClock({seconds:state.hour*3600,rate:initialRate,onFrame:({seconds,deltaSeconds})=>{
  state.hour=seconds/3600;renderClock();
  // Vehicle movement uses fractional time; the heavier road model updates once
  // per simulated minute without resetting surviving vehicle positions.
  const minute=Math.floor(seconds/60);
  map?.advanceTime(state.hour,deltaSeconds);
  if(minute!==lastRoadMinute||deltaSeconds===0){lastRoadMinute=minute;renderTime();map?.update({hour:state.hour});}
},onPlayingChange:playing=>{
  motion=playing;map?.setMotion(playing);motionLabel();renderPlaybackState();
}});
// Reopen a walkthrough example without modifying any stored design.
const exampleInterval=new URLSearchParams(location.search).get('eastWestInterval');
if(['5','10'].includes(exampleInterval)){
  setFieldValue('headwayMinutes',Number(exampleInterval));
  selectTab('service');
}
buildControls();renderNetwork();updateStations();renderSaved();recalculate();renderPlaybackState();
ready=true;
syncImpact();syncComparison();
$('network-lines').addEventListener('click',e=>{const button=e.target.closest('[data-line-select]');if(button)selectLine(button.dataset.lineSelect);});
$('network-lines').addEventListener('change',e=>{const id=e.target.dataset.lineEnable;if(!id)return;const line=state.lines.find(l=>l.id===id);if(!line)return;line.enabled=e.target.checked;renderNetwork();updateStations();recalculate(true);});
$('reset-network').addEventListener('click',()=>{state.lines=normalizedLines(PROPOSED_NETWORK);state.transferLinks=clone(EWA_FERRY_TRANSFER_LINKS);state.busPlan=normalizeBusPlan();state.busStudyEnabled=true;state.railServicePlan=normalizeRailServicePlan();state.activeLineId=state.lines.find(l=>l.id==='eastWest')?.id||state.lines[0].id;$('scenario-name').value='Proposed island network';renderNetwork();updateStations();recalculate(true);workspace.showMap(()=>map?.fitNetwork());notify('Restored proposed lines, neighborhood bus integration, walking connections and service settings. Shared travel and cost assumptions stay as edited.');});
$('design-preset').addEventListener('change',e=>{const preset=DESIGN_PRESETS.find(p=>p.id===e.target.value);if(!preset)return;const line=activeLine();line.stations=clone(preset.stations).map(reviewedStation).map(station=>clone(state.lines.filter(l=>l.id!==line.id).flatMap(l=>l.stations).find(s=>s.id===station.id)||station));line.presetId=preset.id;updateStations();renderNetwork();recalculate(true);workspace.showMap(()=>map?.fitLine());notify(`Changed the stop layout for ${line.name}. Other lines are unchanged.`);});
$('vehicle-preset').addEventListener('change',e=>{
  const vehicle=VEHICLE_PRESETS.find(v=>v.id===e.target.value);if(!vehicle)return;
  const line=activeLine();line.vehicleId=vehicle.id;Object.assign(line.config,vehicle.defaults);
  if(modeOf(line)==='rail')state.railServicePlan=normalizeRailServicePlan({...state.railServicePlan,serviceOverrides:{...state.railServicePlan.serviceOverrides,[line.id]:{...state.railServicePlan.serviceOverrides?.[line.id],headwayMinutes:line.config.headwayMinutes}}});
  updateControls();recalculate(true);
});
$('station-list').addEventListener('click',e=>{const button=e.target.closest('[data-station-action]');if(!button)return;const i=Number(button.dataset.index),action=button.dataset.stationAction,stations=activeLine().stations;if(action==='bus'){openConnections('bus');busPanel.show({stationId:stations[i].id});return;}if(action==='locate'){workspace.showMap(()=>map?.locateStation(stations[i]));return;}if(action==='remove')stations.splice(i,1);if(action==='up'&&i>0)[stations[i],stations[i-1]]=[stations[i-1],stations[i]];if(action==='down'&&i<stations.length-1)[stations[i],stations[i+1]]=[stations[i+1],stations[i]];changedStations();});
$('station-list').addEventListener('change',e=>{const input=e.target;if(input.hasAttribute('data-station-name')){const station=activeLine().stations[Number(input.dataset.stationName)];syncStation(station.id,{name:input.value.trim()||'Unnamed stop'});renderNetwork();recalculate(true);return;}if(input.dataset.coordinate){const i=Number(input.dataset.index),key=input.dataset.coordinate,station=activeLine().stations[i];if(input.value===''||!input.validity.valid){input.reportValidity();input.value=station[key];return;}syncStation(station.id,{[key]:Number(input.value)});activeLine().presetId='custom';renderNetwork();recalculate(true);}});
$('map-add').addEventListener('click',()=>{adding=!adding;map?.setAdding(adding);$('map-add').setAttribute('aria-pressed',String(adding));$('map-add').textContent=adding?'Done placing stops':'Add stops on map';if(adding)workspace.showMap();});
$('add-place-button').addEventListener('click',()=>addStation(places[Number($('add-place').value)]));
$('clear-line').addEventListener('click',()=>{activeLine().stations=[];changedStations();});
$('fit-network').addEventListener('click',()=>map?.fitNetwork());$('fit-line').addEventListener('click',()=>map?.fitLine());$('fit-island').addEventListener('click',()=>map?.fitIsland());
$('road-project-list').addEventListener('click',e=>{const button=e.target.closest('[data-road-select]');if(button)selectRoadProject(button.dataset.roadSelect,{focus:true});});
$('road-project-list').addEventListener('change',e=>{const id=e.target.dataset.roadEnable;if(!id)return;state.roadProjects[id].enabled=e.target.checked;state.activeRoadProjectId=id;updateRoadOpening();});
$('road-project-results').addEventListener('click',e=>{const button=e.target.closest('[data-road-result]');if(button)selectRoadProject(button.dataset.roadResult,{reveal:false});});
$('road-opening-enabled').addEventListener('change',e=>{state.roadProjects[state.activeRoadProjectId].enabled=e.target.checked;updateRoadOpening();});
$('road-access-mode').addEventListener('change',e=>{state.roadProjects[state.activeRoadProjectId].accessMode=e.target.value;updateRoadOpening();});
for(const [key] of roadFields){const input=$(`road-${key}`);input.addEventListener('input',()=>{state.roadProjects[state.activeRoadProjectId][key]=Number(input.value);$(`road-out-${key}`).textContent=n(Number(input.value))+roadFields.find(f=>f[0]===key)[1];clearTimeout(roadChangeTimer);roadChangeTimer=setTimeout(updateRoadOpening,75);});input.addEventListener('change',()=>{clearTimeout(roadChangeTimer);updateRoadOpening();});}
$('roads-enable-all').addEventListener('click',()=>{for(const p of ROAD_PROJECTS.filter(p=>!p.baseline))state.roadProjects[p.id].enabled=true;updateRoadOpening();workspace.showMap(()=>map?.fitRoadProjects());});
$('roads-disable-all').addEventListener('click',()=>{for(const p of ROAD_PROJECTS.filter(p=>!p.baseline))state.roadProjects[p.id].enabled=false;updateRoadOpening();});
$('fit-road-opening').addEventListener('click',()=>workspace.showMap(()=>{map?.clearLane();map?.fitRoadOpening(state.activeRoadProjectId)}));
$('fit-road-projects').addEventListener('click',()=>workspace.showMap(()=>map?.fitRoadProjects()));
$('comparison-scope').addEventListener('change',e=>{state.comparisonScope=e.target.value==='road'?'road':'network';renderTime();map?.update({comparisonScope:state.comparisonScope});});
for(const button of document.querySelectorAll('[data-road-hour]'))button.addEventListener('click',()=>setHour(Number(button.dataset.roadHour)));
for(const mode of ['baseline','design'])$(`traffic-${mode}`).addEventListener('click',()=>{state.mapView=mode;renderTime();map?.update({mode});});
$('car-weight').addEventListener('change',e=>{state.markerWeight=Number(e.target.value);map?.update({markerWeight:state.markerWeight});});
function setHour(h,{autoplay=true}={}){playback.pause();playback.seek(h*3600);if(autoplay&&workspace.view==='simulation')playback.play();renderPlaybackState();}
function renderPlaybackState(){
  const playing=playback?.playing||false,rate=playback?.rate||DEFAULT_DAY_RATE;
  $('play-day').textContent=playing?'Pause day':'Play day';$('play-day').setAttribute('aria-pressed',String(playing));
  $('day-playback-note').textContent=(playback?.seconds>=86399?'End of day. Play again to restart. ':'')+`One continuous clock for transit and traffic · ${rate}× speed (${rate===300?'5 minutes':rate===100?'1 minute 40 seconds':'10 seconds'} per real second). Pause freezes the animation. Choosing a time in Simulation starts playback from there.`;
}
function togglePlayback(){if(playback.playing){playback.pause();return;}if(playback.seconds>=86399)playback.seek(0);playback.play();}
// Preview the chosen time while scrubbing; resume once the slider is released.
$('rail-hour').addEventListener('input',e=>setHour(Number(e.target.value)/3600,{autoplay:false}));
$('rail-hour').addEventListener('change',e=>setHour(Number(e.target.value)/3600));
$('play-day').addEventListener('click',togglePlayback);
$('day-speed').addEventListener('change',e=>{playback.setRate(Number(e.target.value));renderPlaybackState();});
function motionLabel(){$('car-motion').textContent=motion?'Pause animation':'Play animation';$('car-motion').setAttribute('aria-pressed',String(motion));$('car-motion').setAttribute('aria-label',motion?'Pause clock, traffic and transit':'Play clock, traffic and transit');}
motionLabel();$('car-motion').addEventListener('click',togglePlayback);
matchMedia('(prefers-reduced-motion: reduce)').addEventListener('change',e=>{if(e.matches)playback.pause();});
$('save-design').addEventListener('click',()=>{const entry=currentDesign();if(saved.length>=30){notify('You have 30 saved designs. Remove an old saved design before adding another.');return;}saved.push(entry);try{localStorage.setItem(STORE,JSON.stringify(saved));renderSaved(saved.length-1);notify(`Saved “${entry.name}” with ${entry.lines.length} lines and road settings in this browser.`);}catch{saved.pop();notify('Browser storage is unavailable. Use Export JSON to keep a copy.');}});
$('saved-design').addEventListener('change',renderComparison);
$('load-design').addEventListener('click',()=>{const index=$('saved-design').value;if(index==='')return;const original=saved[Number(index)];if(!original)return;const entry=adaptSaved(original);if(!entry.lines.length){notify('This saved design has no usable lines.');return;}state.farePlan=entry.farePlan;fareView.resetPlan(entry.farePlan);state.lines=entry.lines;state.transferLinks=entry.transferLinks;state.busPlan=entry.busPlan;state.railServicePlan=entry.railServicePlan;state.busStudyEnabled=entry.busStudyEnabled;state.activeLineId=entry.activeLineId;state.config=entry.config;state.lanePlan=entry.lanePlan;state.laneCosts=entry.laneCosts;state.roadProjects=entry.roadProjects;state.activeRoadProjectId=entry.activeRoadProjectId;state.comparisonScope=entry.comparisonScope;playback.pause();playback.seek(entry.hour*3600);$('scenario-name').value=entry.name;renderNetwork();updateStations();recalculate(true);workspace.selectView('simulation');workspace.showMap(()=>state.comparisonScope==='road'?map?.fitRoadOpening():map?.fitNetwork());notify(`Loaded “${entry.name}”. ${Array.isArray(original.lines)?'All saved lines restored.':'Original single-line save is preserved.'}`);});
$('delete-design').addEventListener('click',()=>{const index=$('saved-design').value;if(index==='')return;const removed=saved.splice(Number(index),1)[0];try{localStorage.setItem(STORE,JSON.stringify(saved));renderSaved();notify(`Removed saved copy of “${removed.name}”. The current network is still on screen.`);}catch{saved.splice(Number(index),0,removed);notify('Could not change browser storage.');}});
$('export-design').addEventListener('click',()=>{const file={...currentDesign(),modelResult:result};const url=URL.createObjectURL(new Blob([JSON.stringify(file,null,2)],{type:'application/json'}));const a=document.createElement('a');a.href=url;a.download='oahu-transit-network.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);});
const mapReady=createRailMap($('rail-map'),{onAdd:addStation,onSelectRoadProject:id=>selectRoadProject(id),onSelectLine:id=>selectLine(id),onMove:(index,position,lineId,stationId)=>{const line=state.lines.find(l=>l.id===lineId);if(!line)return;if(position.lat<21.2||position.lat>21.8||position.lon< -158.35||position.lon> -157.6){map?.setNetwork(mapLines(),{activeLineId:state.activeLineId,catchment:state.config.catchmentKm});notify('Keep the stop within the Oʻahu map area.');return;}const station=stationId?line.stations.find(item=>item.id===stationId):line.stations[index];if(!station)return;syncStation(station.id,position);line.presetId='custom';state.activeLineId=line.id;renderNetwork();updateStations();recalculate(true);},onStatus:data=>{if(data.error){$('map-load-note').textContent=`${data.error}. Scenario controls still work. Reload to retry the map.`;return;}if(data.loaded)$('map-load-note').textContent=`${n(data.roadCount)} official mapped road segments · included lines remain visible together · shared stops allow transfers.`;if(data.markers!==undefined)$('map-summary').textContent=`${mapViewLabel(data.mode)} · ${n(data.markers)} dots islandwide · 1 dot = ${data.markerWeight} ${data.markerWeight===1?'car':'cars'}. Play day moves cars, ferries, buses, and trains together.`;
  if(data.comparison)renderTrafficComparison(data.comparison);}}).then(view=>{map=view;map.setStationNumbers(stationNumbers);map.setPlaybackClock(true);map.setNetwork(mapLines(),{activeLineId:state.activeLineId,catchment:state.config.catchmentKm});map.update({...mapStudyOptions(),hour:state.hour,mode:state.mapView,markerWeight:state.markerWeight,result,roadProjects:state.roadProjects,activeRoadProjectId:state.activeRoadProjectId,comparisonScope:state.comparisonScope});map.setAdding(adding);map.setMotion(motion);map.advanceTime(state.hour,0);const stationId=new URLSearchParams(location.search).get('station');const target=state.lines.find(line=>line.mode==='rail'&&line.stations.some(s=>s.id===stationId));if(target&&workspace.view!=='compare'){initialMapFitPending=false;selectLine(target.id);selectTab('route');workspace.showMap(()=>map.locateStation(target.stations.find(s=>s.id===stationId)));}else{resizeDesignerMap();}
  if(window.frameElement?.dataset.walkPage==='design'){
    initialMapFitPending=false;
    selectTab('service');
    setHour(7.5,{autoplay:false});
    const input=$('cfg-headwayMinutes');
    const initial=Number(input.value);
    let current,lastTime;
    const fit=()=>{
      map.map.invalidateSize({pan:false});
      map.map.fitBounds([[21.261,-158.223],[21.49,-157.69]],{padding:[18,18],animate:false});
    };
    window.frameElement.walkScene={
      resize:fit,
      render(id,t){
        if(current!==id){
          current=id;
          workspace.selectView(id==='service'?'transit':'results',{history:false,preserveScroll:false,pane:'map'});
          if(id==='service')fit();
        }
        const minutes=id==='service'&&t<3?initial:5;
        if(Number(input.value)!==minutes){
          input.value=minutes;
          input.dispatchEvent(new Event('input',{bubbles:true}));
          input.dispatchEvent(new Event('change',{bubbles:true}));
        }
        if(id==='service'){
          const now=27000+t*12;
          state.hour=now/3600;
          map.advanceTime(state.hour,lastTime==null?0:Math.max(0,Math.min(3,now-lastTime)));
          lastTime=now;
        }
      },
    };
  }
}).catch(error=>{$('map-load-note').textContent=`Map unavailable: ${error.message}. Scenario calculations remain available.`;});
function activeTrip(){return viewer?.context()||trip()}
installTripPlanner({
  designer:true,clock:activeTrip,
  pause:()=>{playback.pause();viewer?.pause()},
  async data(){
    await mapReady;
    return {...map?.routingData(),gt:viewer?.island.gt};
  },
  async prepare({date,time}){
    if(loadingViews&&scene)await loadingViews;
    if(viewer?.active)return viewer.tripNetwork(date,time);
    if(changeTimer||roadChangeTimer){
      clearTimeout(changeTimer);clearTimeout(roadChangeTimer);
      changeTimer=roadChangeTimer=null;
      recalculate(true);
    }
    serviceDate=date;
    const day=serviceDay(date);
    if(state.busPlan.dayType!==day){state.busPlan.dayType=day;recalculate(true)}
    if(Math.abs(state.hour*3600-time)>.01)setHour(time/3600,{autoplay:false});
    return {result,reference:currentCase().result,settings:study.plan,
      proposalsOnly:!state.busStudyEnabled,projects:state.roadProjects,
      title:state.busStudyEnabled?'Your design':'Proposals only'};
  },
  async animate(journey){
    if(loadingViews&&scene)await loadingViews;
    if(viewer?.active)viewer.setJourney(journey);
    else pendingJourney=journey;
    if(location.hash!=='#commute')location.hash='commute';
    else viewer?.open('commute');
  }
});
function rememberDraft(){
  if(example)return;
  try{sessionStorage.setItem(draftKey,JSON.stringify({...currentDesign(),trip:activeTrip()}))}catch{}
}
document.querySelector('.site-header a.nav-active').addEventListener('click',event=>{
  if(event.metaKey||event.ctrlKey||event.shiftKey||event.altKey)return;
  event.preventDefault();workspace.selectView('transit',{scroll:true,focus:true});
});
for(const a of document.querySelectorAll('.site-header a[href="./"]')){
  a.addEventListener('click',()=>{a.href=tripURL('./','',activeTrip())});
}
window.addEventListener('pagehide',event=>{
  rememberDraft();
  playback.pause();viewer?.pause();
  if(event.persisted)return;
  impactView?.destroy();growthView.destroy();fareView.destroy();workspace.destroy();playback.destroy();
  clearTimeout(changeTimer);clearTimeout(roadChangeTimer);map?.destroy();
});
