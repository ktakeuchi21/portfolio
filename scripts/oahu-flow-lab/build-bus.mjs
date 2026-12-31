/** Build a small, traceable bus/rail integration study from the immutable GTFS snapshot.
 * Run: node scripts/oahu-flow-lab/build-bus.mjs /path/to/October-2026/transit.json
 * This is a frequency-based study catalog, not a replacement GTFS timetable.
 */
import fs from 'node:fs';
import {PROPOSED_NETWORK} from '../../public/projects/oahu-flow-lab/rail-network.js';
import {tripsForDate,decodeTripTimes} from '../../public/projects/oahu-flow-lab/transit-engine.js';
import {distanceKm,MARKET_CENTERS} from '../../public/projects/oahu-flow-lab/rail-model.js';

// The current Island Explorer timetable may be newer than this calibration.
const data=JSON.parse(fs.readFileSync(process.argv[2],'utf8'));
if(data.meta.sha256!=='06b65f525772dcd5b18a8650ea7286c13910bb5a8f29a66c76c1d30c275bd64a')
  throw new Error('Use the October 10, 2026 schedule snapshot for this service catalog.');
const stops=new Map(data.stops.map(stop=>[stop.id,stop]));
const dates={weekday:'2026-10-13',saturday:'2026-10-17',sunday:'2026-10-18'};
const trips=Object.fromEntries(Object.entries(dates).map(([day,date])=>[day,tripsForDate(date,data)]));
const callCache=new Map();
const callsFor=trip=>{if(!callCache.has(trip.id))callCache.set(trip.id,decodeTripTimes(trip,data));return callCache.get(trip.id);};
const r3=value=>Math.round(value*1000)/1000;
const median=values=>{const sorted=values.filter(Number.isFinite).sort((a,b)=>a-b);return sorted.length?sorted[Math.floor(sorted.length/2)]:null;};
const unique=values=>[...new Set(values)];
const proposedHubs=new Map(PROPOSED_NETWORK.filter(line=>line.mode==='rail').flatMap(line=>line.stations).map(stop=>[stop.id,stop]));
const regions=[
  {id:'leeward',name:'Mākaha & Waiʻanae'},
  {id:'ewa-kapolei',name:'Kapolei, Makakilo, ʻEwa & Kalaeloa'},
  {id:'central',name:'Mililani & Wahiawā'},
  {id:'windward',name:'Kāneʻohe & Kailua'},
  {id:'urban',name:'Ala Moana, UH, Waikīkī & Mānoa'},
  {id:'east',name:'Hawaiʻi Kai'},
];
const specs=[
  {route:'40',regionId:'leeward',hubs:['makaha','waianae','nanakuli','kapolei','alamoana'],required:['makaha','alamoana']},
  {route:'42',regionId:'ewa-kapolei',hubs:['sky10043','sky10054','sky10055','alamoana'],required:['alamoana']},
  {route:'51',regionId:'central',hubs:['wahiawa','mililani','sky10053','alamoana'],required:['wahiawa','alamoana']},
  {route:'52',regionId:'central',hubs:['haleiwa','dole-plantation','wahiawa','alamoana'],required:['haleiwa','alamoana']},
  {route:'60',regionId:'windward',hubs:['haleiwa','kaneohe','alamoana'],required:['haleiwa','alamoana']},
  {route:'67',regionId:'windward',hubs:['kailua','alamoana'],required:['kailua','alamoana']},
  {route:'1L',regionId:'east',hubs:['hawaiikai','kahala','ainahaina','niu','sky10055'],required:['hawaiikai','sky10055']},
  {route:'C',regionId:'leeward',hubs:['makaha','waianae','nanakuli','sky10046','sky10030','alamoana'],required:['waianae','sky10046']},
  {route:'E',regionId:'ewa-kapolei',hubs:['downtown','alamoana'],required:['alamoana']},
  {route:'A LINE',regionId:'urban',hubs:['sky10031','downtown','alamoana','uh'],required:['uh','alamoana']},
  {route:'U LINE',regionId:'urban',hubs:['sky10031','uh'],required:['uh']},
  {route:'W LINE',regionId:'urban',hubs:['sky10032','sky10031','downtown','alamoana'],required:['alamoana']},
  {route:'401',regionId:'leeward',hubs:['waianae'],local:true,originStop:'2663',originName:'Waiʻanae Valley'},
  {route:'411',regionId:'ewa-kapolei',hubs:['kapolei'],local:true,originStop:'2577',originName:'Upper Makakilo'},
  {route:'415',regionId:'ewa-kapolei',hubs:['kapolei'],local:true,originStop:'4837',originName:'Kalaeloa · Yorktown'},
  {route:'47',regionId:'ewa-kapolei',hubs:['sky10046','sky10047'],local:true,originStop:'3722',originName:'ʻEwa Beach neighborhoods'},
  {route:'501',regionId:'central',hubs:['mililani'],local:true,originStop:'4440',originName:'Mililani Mauka'},
  {route:'512',regionId:'central',hubs:['wahiawa','whitmore'],local:true,originStop:'2795',originName:'Whitmore Village'},
  {route:'651',regionId:'windward',hubs:['kaneohe'],local:true,originStop:'1465',originName:'Kāneʻohe · Namoku'},
  {route:'673',regionId:'windward',hubs:['kailua'],local:true,originStop:'1259',originName:'Kailua · Keolu Hills'},
  {route:'6',regionId:'urban',hubs:['uh','alamoana','downtown'],local:true,originStop:'785',originName:'Mānoa · Woodlawn'},
  {route:'8',regionId:'urban',hubs:['alamoana'],local:true,originStop:'153',originName:'Waikīkī · Kūhiō'},
  {route:'23',regionId:'east',hubs:['hawaiikai','kahala','ainahaina'],local:true,originStop:'1180',originName:'Kalama Valley'},
];

function routeInfo(shortName){const route=data.routes.find(route=>route.shortName===shortName);if(!route)throw new Error(`Missing route ${shortName}`);return route;}
function curb(stopId){const stop=stops.get(stopId);return {id:`bus-${stop.id}`,name:stop.name,lat:stop.lat,lon:stop.lon,gtfsStopId:stop.id,stopRole:'bus-curb'};}
function point(stopId){const stop=stops.get(stopId);return {lat:stop.lat,lon:stop.lon};}
function selectTrip(spec){
  const route=routeInfo(spec.route),candidates=trips.weekday.filter(trip=>trip.routeId===route.id);
  const groups=new Map();
  for(const trip of candidates){const calls=callsFor(trip),key=`${trip.shapeId}:${calls.map(call=>call[1]).join(',')}`;if(!groups.has(key))groups.set(key,{trip,count:0});groups.get(key).count++;}
  const ranked=[...groups.values()].map(row=>{
    const calls=callsFor(row.trip),callStops=calls.map(call=>stops.get(call[1]));
    const coverage=(spec.required||[]).filter(id=>callStops.some(stop=>distanceKm(stop,proposedHubs.get(id))<1.5)).length;
    const originCovered=!spec.originStop||callStops.some(stop=>distanceKm(stop,stops.get(spec.originStop))<0.25);
    return {...row,coverage,originCovered,km:(calls.at(-1)[2]-calls[0][2])/1000};
  }).sort((a,b)=>b.coverage-a.coverage||Number(b.originCovered)-Number(a.originCovered)||b.count-a.count||b.km-a.km);
  if(!ranked.length||ranked[0].coverage<(spec.required||[]).length)throw new Error(`No reference covers ${spec.route}`);
  return ranked[0].trip;
}
function coordinateAt(shapeId,distance){
  const distances=data.shapeDistances[shapeId],shape=data.shapes[shapeId];let i=1;
  while(i<distances.length-1&&distances[i]<distance)i++;
  const span=distances[i]-distances[i-1],fraction=span?Math.max(0,Math.min(1,(distance-distances[i-1])/span)):0;
  return {lat:r3coord(shape[i-1][1]+(shape[i][1]-shape[i-1][1])*fraction),lon:r3coord(shape[i-1][0]+(shape[i][0]-shape[i-1][0])*fraction)};
}
const r3coord=value=>Math.round(value*1e6)/1e6;
function clipPath(trip,fromCall,toCall){
  const shape=data.shapes[trip.shapeId],distances=data.shapeDistances[trip.shapeId];
  const out=[point(fromCall[1]),coordinateAt(trip.shapeId,fromCall[2])];
  shape.forEach(([lon,lat],i)=>{if(distances[i]>fromCall[2]&&distances[i]<toCall[2])out.push({lat,lon});});
  out.push(coordinateAt(trip.shapeId,toCall[2]),point(toCall[1]));
  return out.filter((p,i)=>i===0||distanceKm(p,out[i-1])>0.00001);
}
function keptIndices(trip,spec,all=false){
  const calls=callsFor(trip);if(all)return calls.map((_,i)=>i);
  const kept=new Set([0,calls.length-1]);
  const targets=[...spec.hubs.map(id=>proposedHubs.get(id)).filter(Boolean)];
  // Keep real access points for the shared study markets, especially Downtown.
  // Sparse distance-only sampling can otherwise skip a central stop and force
  // a false detour through Skyline in the present-day comparison.
  for(const market of Object.values(MARKET_CENTERS)){
    const nearest=calls.map((call,i)=>({i,km:distanceKm(point(call[1]),market)})).sort((a,b)=>a.km-b.km)[0];
    if(nearest.km<0.65)kept.add(nearest.i);
  }
  const downtown=proposedHubs.get('downtown');
  const downtownNearest=calls.map((call,i)=>({i,km:distanceKm(point(call[1]),downtown)})).sort((a,b)=>a.km-b.km)[0];
  if(downtownNearest.km<0.8)kept.add(downtownNearest.i);
  if(spec.originStop)targets.push(stops.get(spec.originStop));
  // Keep nearby interchange points, plus enough neighborhood points for a
  // representative access study. No retained geometry is redrawn as a chord.
  for(const target of targets){let best=0;calls.forEach((call,i)=>{if(distanceKm(point(call[1]),target)<distanceKm(point(calls[best][1]),target))best=i;});if(distanceKm(point(calls[best][1]),target)<1.2)kept.add(best);}
  const maxGapKm=spec.local?2:8;let last=0;
  for(let i=1;i<calls.length-1;i++)if(calls[i][2]-calls[last][2]>=maxGapKm*1000){kept.add(i);last=i;}
  const anchors=[...kept].sort((a,b)=>a-b);
  // Retain the stops on either side of long nonstop sections. Sampling at
  // the end of the gap alone previously swallowed the approach to the highway.
  for(let i=1;i<calls.length;i++){
    if(calls[i][2]-calls[i-1][2]>=8000){kept.add(i-1);kept.add(i);}
  }
  for(let j=1;j<anchors.length;j++){
    const a=anchors[j-1],b=anchors[j];
    if(calls[b][2]-calls[a][2]>10000)
      for(let i=a+1;i<b;i++)kept.add(i);
  }
  return [...kept].sort((a,b)=>a-b);
}
// The feed rounds many stop calls to a whole minute. Within a tied run,
// estimate the intermediate arrival by shape distance to the next timed
// call. The raw feed, departure lists and the bounding times stay intact.
function timeWithinMinute(calls, i) {
  const time=calls[i][0];
  let first=i, next=i+1;
  while(first>0 && calls[first-1][3]===time)first--;
  if(first===i)return time;
  while(next<calls.length && calls[next][0]===time)next++;
  if(next===calls.length){
    if(first===0)throw new Error('Trip has no timed interval');
    next--; first--;
  }
  const [start, , from]=calls[first], [end, , to]=calls[next];
  if(to<=from||end<=start)throw new Error('Invalid interpolation interval');
  return start+(end-start)*(calls[i][2]-from)/(to-from);
}

// Keep all nonzero timetable medians. Divide each unresolved interval and
// its adjoining leg as one block so that interpolation adds no running time.
function runningTimes(kept,rows,reference,indices){
  const minutes=[],estimates=[],interpolated=[];
  for(let k=0;k<kept.length-1;k++){
    const observations=[],portions=[];
    function record(calls,a,b){
      const duration=(calls[b][0]-calls[a][3])/60;
      observations.push(duration);
      if(duration===0){
        const dt=(timeWithinMinute(calls,b)-timeWithinMinute(calls,a))/60;
        if(dt>0)portions.push(dt);
      }
    }
    for(const {calls} of rows){
      const a=calls.findIndex(c=>c[1]===kept[k][1]);
      const b=a<0?-1:calls.findIndex((c,j)=>j>a&&c[1]===kept[k+1][1]);
      if(b>a)record(calls,a,b);
    }
    if(!observations.length)record(reference,indices[k],indices[k+1]);
    minutes.push(median(observations));
    estimates.push(median(portions));
  }
  for(let k=0;k<minutes.length;k++){
    if(minutes[k]!==0)continue;
    let end=k;
    while(end<minutes.length&&minutes[end]===0)end++;
    const donor=end===minutes.length?k-1:end;
    const sum=estimates.slice(k,end).reduce((x,y)=>x+y,0);
    if(!(sum>0 && minutes[donor]>sum))throw new Error('Unresolved timing at '+kept[k][1]);
    for(let i=k;i<end;i++){
      minutes[i]=r3(estimates[i]);
      minutes[donor]-=minutes[i];
      interpolated.push(i);
    }
    k=end-1;
  }
  const segmentMinutes=minutes.map(r3);
  if(segmentMinutes.some(x=>!(x>0)))throw new Error('Nonpositive leg time');
  return {segmentMinutes,...(interpolated.length?{interpolatedLegIndices:interpolated}:{})};
}
function profilesFor(trip,indices){
  const reference=callsFor(trip),kept=indices.map(i=>reference[i]),out={};
  for(const [day,date] of Object.entries(dates)){
    const compatible=trips[day].filter(candidate=>candidate.routeId===trip.routeId&&candidate.direction===trip.direction).map(candidate=>({trip:candidate,calls:callsFor(candidate)})).filter(row=>{
      const start=row.calls.findIndex(call=>call[1]===kept[0][1]);return start>=0&&row.calls.slice(start+1).some(call=>call[1]===kept.at(-1)[1]);
    });
    const departures=unique(compatible.map(row=>row.calls.find(call=>call[1]===kept[0][1])[3]).filter(seconds=>seconds>=0&&seconds<86400)).sort((a,b)=>a-b);
    const times=runningTimes(kept,compatible,reference,indices);
    if(!departures.length){out[day]={referenceDate:date,unavailable:true,headwayMinutes:null,serviceStartHour:0,serviceEndHour:0,firstDepartureHour:null,lastDepartureHour:null,...times,sampleTripCount:0,direction:trip.direction,departures:[]};continue;}
    const intervals=departures.slice(1).map((value,i)=>(value-departures[i])/60);
    const headway=intervals.length?intervals.reduce((sum,value)=>sum+value,0)/intervals.length:60;
    out[day]={referenceDate:date,headwayMinutes:r3(headway),serviceStartHour:r3(departures[0]/3600),serviceEndHour:r3(Math.min(24,(departures.at(-1)+headway*30)/3600)),firstDepartureHour:r3(departures[0]/3600),lastDepartureHour:r3(departures.at(-1)/3600),...times,sampleTripCount:departures.length,direction:trip.direction,departures:departures.map(value=>r3(value/3600)),unavailable:false};
  }
  return out;
}
function makeLine(spec){
  const route=routeInfo(spec.route),trip=selectTrip(spec),calls=callsFor(trip),indices=keptIndices(trip,spec),selected=indices.map(i=>calls[i]);
  return {id:`current-bus-${spec.route}`,name:`TheBus ${spec.route} · ${route.longName}`,shortName:spec.route,mode:'bus',vehicleId:'concept-bus',enabled:true,color:'#708777',regionId:spec.regionId,serviceStatus:'retained',
    description:'Existing corridor retained with a condensed stop set and one published direction. Frequency and running time use timetable averages.',
    config:{capacity:60,usableLoadFactor:0.8,dwellSeconds:0,speedKmh:30,headwayMinutes:30,serviceHours:18,terminalRecoveryMinutes:10},
    stations:selected.map(call=>curb(call[1])),legPaths:selected.slice(1).map((call,i)=>clipPath(trip,selected[i],call)),serviceProfiles:profilesFor(trip,indices),sourceRouteIds:[route.id],sourceRouteNames:[spec.route],
    gtfs:{routeIds:[route.id],tripIds:[trip.id],shapeIds:[trip.shapeId],stopIds:selected.map(call=>call[1]),direction:trip.direction,verifiedAt:data.meta.verifiedAt,feedVersion:data.meta.version},
    _trip:trip,_indices:indices,_spec:spec};
}

// Operating Skyline is a distinct baseline service with all 13 real stations.
const skylineRoute=routeInfo('SKYLINE'),skylineTrip=trips.weekday.find(trip=>trip.routeId===skylineRoute.id&&callsFor(trip).length===13&&callsFor(trip)[0][1]==='10047');
const skyCalls=callsFor(skylineTrip);
const skylineStations=skyCalls.map(call=>{const stop=stops.get(call[1]);return {id:`sky${stop.id}`,name:stop.name,lat:stop.lat,lon:stop.lon,gtfsStopId:stop.id,stopRole:'rail-platform'};});
for(const station of skylineStations)if(!proposedHubs.has(station.id))proposedHubs.set(station.id,station);
const currentSkyline={id:'current-skyline',name:'Skyline · operating 13-station reference',shortName:'Skyline',mode:'rail',vehicleId:'hitachi-honolulu',enabled:true,color:'#777f8a',serviceStatus:'retained',
  description:'Operating 13-station Skyline reference, with published timetable-derived frequency and runtime. Existing infrastructure is a baseline, not proposed construction.',
  config:{capacity:800,usableLoadFactor:0.8,dwellSeconds:0,speedKmh:55,headwayMinutes:10,serviceHours:18.5,terminalRecoveryMinutes:5},stations:skylineStations,legPaths:skyCalls.slice(1).map((call,i)=>clipPath(skylineTrip,skyCalls[i],call)),serviceProfiles:profilesFor(skylineTrip,skyCalls.map((_,i)=>i)),sourceRouteIds:[skylineRoute.id],sourceRouteNames:['SKYLINE'],gtfs:{routeIds:[skylineRoute.id],tripIds:[skylineTrip.id],shapeIds:[skylineTrip.shapeId],stopIds:skyCalls.map(call=>call[1]),direction:skylineTrip.direction,verifiedAt:data.meta.verifiedAt,feedVersion:data.meta.version}};

const currentServices=specs.map(makeLine),coordinatedServices=[],servicePairs=[];
for(const current of currentServices){
  const spec=current._spec;
  if(!spec.local){servicePairs.push({id:`pair-${spec.route}`,regionId:spec.regionId,currentId:current.id,coordinatedId:null,status:'retained',sourceRouteIds:current.sourceRouteIds,note:'Keep this direct bus corridor in every comparison; riding rail is optional.'});continue;}
  const local=structuredClone(current);local.id=`connector-${spec.route}`;local.name=`${spec.originName} · coordinated bus (${spec.route} study)`;local.shortName=`F${spec.route}`;local.serviceStatus='adapted';local.color='#12836b';
  local.description=`Adapted frequency and rail connections for Route ${spec.route}. This service replaces its current counterpart in the coordinated comparison.`;
  const interval=spec.regionId==='urban'?10:20;
  local.serviceProfiles=Object.fromEntries(Object.entries(current.serviceProfiles).map(([day,profile])=>[day,{...profile,segmentMinutes:[...profile.segmentMinutes],referenceDate:null,headwayMinutes:interval,serviceStartHour:5,serviceEndHour:23,firstDepartureHour:null,lastDepartureHour:null,sampleTripCount:null,departures:[],unavailable:false,assumed:true}]));
  local.config={...local.config,headwayMinutes:interval,serviceHours:18,terminalRecoveryMinutes:5};
  coordinatedServices.push(local);servicePairs.push({id:`pair-${spec.route}`,regionId:spec.regionId,currentId:current.id,coordinatedId:local.id,status:'adapted',sourceRouteIds:current.sourceRouteIds,note:'Retain the corridor and direct local trip; test more frequent, longer-span connections. Running times keep the GTFS reference, with no automatic congestion bypass.'});
}

// The proposed Mililani rail anchor is west of today's transit center. Extend
// the 501 study along the existing 503 road approach, rather than pretending
// its current terminal is the rail platform. The original 501 remains intact.
const mililani=coordinatedServices.find(line=>line.id==='connector-501');
const route503=routeInfo('503'),mililaniTrip=trips.weekday.find(trip=>trip.routeId===route503.id&&callsFor(trip).some(call=>call[1]==='3418')&&callsFor(trip).at(-1)[1]==='4419');
const mililaniCalls=callsFor(mililaniTrip),mililaniFrom=mililaniCalls.findIndex(call=>call[1]==='3418'),mililaniTo=mililaniCalls.length-1;
if(mililani.stations.at(-1).gtfsStopId!=='4419')throw new Error('Mililani 501 reference must end at transit center');
mililani.stations.push(curb('3418'));
mililani.legPaths.push(clipPath(mililaniTrip,mililaniCalls[mililaniFrom],mililaniCalls[mililaniTo]).reverse());
const mililaniProfiles=profilesFor(mililaniTrip,[mililaniFrom,mililaniTo]);
for(const day of Object.keys(dates))mililani.serviceProfiles[day].segmentMinutes.push(mililaniProfiles[day].segmentMinutes[0]);
mililani.sourceRouteIds.push(route503.id);mililani.sourceRouteNames.push('503');
mililani.gtfs.routeIds.push(route503.id);mililani.gtfs.tripIds.push(mililaniTrip.id);mililani.gtfs.shapeIds.push(mililaniTrip.shapeId);mililani.gtfs.stopIds.push('3418');
mililani.description+=' The proposed extension follows Route 503 from Mililani Transit Center to Kīpapa Drive near the rail station.';

// New Mākaha shuttle uses an existing Route 40 branch; Route 40 itself remains.
const makahaRoute=routeInfo('40');
const makahaTrip=trips.weekday.find(trip=>trip.routeId===makahaRoute.id&&callsFor(trip).some(call=>call[1]==='576')&&callsFor(trip).some(call=>call[1]==='553'&&call[2]>callsFor(trip).find(call=>call[1]==='576')[2]));
if(!makahaTrip)throw new Error('Missing Mākaha branch reference');
const makahaCalls=callsFor(makahaTrip),ma=makahaCalls.findIndex(call=>call[1]==='576'),mb=makahaCalls.findIndex((call,i)=>i>ma&&call[1]==='553');
const makahaIndices=[ma,...makahaCalls.map((call,i)=>i>ma&&i<mb&&['732','548'].includes(call[1])?i:-1).filter(i=>i>=0),mb];
const makahaSelected=makahaIndices.map(i=>makahaCalls[i]),makahaSourceProfiles=profilesFor(makahaTrip,makahaIndices);
coordinatedServices.push({id:'connector-makaha',name:'Mākaha Valley · new neighborhood shuttle',shortName:'FM',mode:'bus',vehicleId:'concept-bus',enabled:true,color:'#12836b',regionId:'leeward',serviceStatus:'new',description:'Added shuttle from Mākaha Valley along the Route 40 branch to the proposed Mākaha rail stop. Route 40 is retained. Default service runs every 20 minutes, 05:00–23:00.',config:{capacity:30,usableLoadFactor:0.8,dwellSeconds:0,speedKmh:25,headwayMinutes:20,serviceHours:18,terminalRecoveryMinutes:5},stations:makahaSelected.map(call=>curb(call[1])),legPaths:makahaSelected.slice(1).map((call,i)=>clipPath(makahaTrip,makahaSelected[i],call)),serviceProfiles:Object.fromEntries(Object.entries(makahaSourceProfiles).map(([day,profile])=>[day,{...profile,referenceDate:null,headwayMinutes:20,serviceStartHour:5,serviceEndHour:23,firstDepartureHour:null,lastDepartureHour:null,sampleTripCount:null,departures:[],unavailable:false,assumed:true}])),sourceRouteIds:[makahaRoute.id],sourceRouteNames:['40'],gtfs:{routeIds:[makahaRoute.id],tripIds:[makahaTrip.id],shapeIds:[makahaTrip.shapeId],stopIds:makahaSelected.map(call=>call[1]),direction:makahaTrip.direction,verifiedAt:data.meta.verifiedAt,feedVersion:data.meta.version}});
servicePairs.push({id:'pair-makaha',regionId:'leeward',currentId:null,coordinatedId:'connector-makaha',status:'new',sourceRouteIds:[makahaRoute.id],note:'Add a local shuttle using the Route 40 branch while retaining the through Route 40 service.'});

// Explicit curb-to-platform links, with nonzero allowance even where a study
// rail anchor was reviewed at the same coordinate as an existing bus stop.
const transferLinks=[],linked=new Set();
for(const line of [...currentServices,...coordinatedServices]){
  const spec=line._spec;
  const requested=spec?.hubs||['makaha'];
  const hubCandidates=unique([...requested,...skylineStations.map(stop=>stop.id)]).map(id=>proposedHubs.get(id)).filter(Boolean);
  for(const hub of hubCandidates){
    const candidates=line.stations.map(stop=>({stop,km:distanceKm(stop,hub)})).sort((a,b)=>a.km-b.km),nearest=candidates[0];
    const maxDistance=requested.includes(hub.id)?1.05:0.4;
    if(!nearest||nearest.km>maxDistance)continue;
    const id=`walk-${nearest.stop.id}-${hub.id}`;if(linked.has(id))continue;linked.add(id);
    transferLinks.push({id,hubStationId:hub.id,fromStationId:nearest.stop.id,toStationId:hub.id,from:{lat:nearest.stop.lat,lon:nearest.stop.lon},to:{lat:hub.lat,lon:hub.lon},walkMinutes:Math.max(3,Math.ceil(nearest.km*1.3/4.8*60+2)),bufferMinutes:3,enabled:true,description:'Curb-to-platform walk with a separate boarding buffer.',sourceRouteNames:line.sourceRouteNames,regionId:line.regionId});
  }
}
// Current bus connections also need explicit walks between nearby physical
// curbs; a future rail platform cannot be the bridge in the current baseline.
const allCurbs=new Map([...currentServices,...coordinatedServices].flatMap(line=>line.stations).map(stop=>[stop.id,stop]));
const curbValues=[...allCurbs.values()];
for(let i=0;i<curbValues.length;i++)for(let j=i+1;j<curbValues.length;j++){
  const a=curbValues[i],b=curbValues[j],km=distanceKm(a,b);if(km>0.18)continue;
  // Same-line nearby stops are already connected by that bus; only add a
  // interchange when distinct catalog services use the respective curbs.
  const servingA=currentServices.filter(line=>line.stations.some(stop=>stop.id===a.id));
  const servingB=currentServices.filter(line=>line.stations.some(stop=>stop.id===b.id));
  if(!servingA.some(line=>servingB.some(other=>other.id!==line.id)))continue;
  const nearest=[...proposedHubs.values()].map(hub=>({hub,km:Math.min(distanceKm(hub,a),distanceKm(hub,b))})).sort((a,b)=>a.km-b.km)[0];
  transferLinks.push({id:`walk-${a.id}-${b.id}`,kind:'bus-interchange',hubStationId:nearest.km<1.05?nearest.hub.id:null,fromStationId:a.id,toStationId:b.id,from:{lat:a.lat,lon:a.lon},to:{lat:b.lat,lon:b.lon},walkMinutes:Math.max(2,Math.ceil(km*1.35/4.8*60+1)),bufferMinutes:2,enabled:true,description:'Short walk between existing bus curbs.',sourceRouteNames:unique([...servingA,...servingB].flatMap(line=>line.sourceRouteNames)),regionId:servingA[0]?.regionId||servingB[0]?.regionId});
}
const markets=specs.filter(spec=>spec.local).map(spec=>{const stop=stops.get(spec.originStop);return {id:`firstmile-${spec.route}-downtown`,origin:{id:`neighborhood-${spec.route}`,name:spec.originName,lat:stop.lat,lon:stop.lon},destination:{id:'downtown',name:'Downtown Honolulu',lat:21.306523,lon:-157.863335},weight:0.35,regionId:spec.regionId};});
const makahaOrigin=stops.get('576');markets.push({id:'firstmile-makaha-downtown',origin:{id:'neighborhood-makaha',name:'Mākaha Valley',lat:makahaOrigin.lat,lon:makahaOrigin.lon},destination:{id:'downtown',name:'Downtown Honolulu',lat:21.306523,lon:-157.863335},weight:0.35,regionId:'leeward'});
for(const line of [...currentServices,...coordinatedServices]){
  const stopIds=new Set(line.stations.map(stop=>stop.id));
  line.hubStationIds=unique(transferLinks.filter(link=>link.kind!=='bus-interchange'&&stopIds.has(link.fromStationId)).map(link=>link.hubStationId));
  line.currentRouteId=line.sourceRouteIds[0];
  line.currentServiceId=servicePairs.find(pair=>pair.currentId===line.id||pair.coordinatedId===line.id)?.currentId||null;
  delete line._trip;delete line._indices;delete line._spec;
}
currentSkyline.hubStationIds=skylineStations.map(stop=>stop.id);currentSkyline.currentRouteId=skylineRoute.id;currentSkyline.currentServiceId=currentSkyline.id;currentSkyline.regionId='island';
const result={meta:{title:'Representative bus/rail integration study',verifiedAt:data.meta.verifiedAt,builtAt:'2026-12-26',source:data.meta.source,feedVersion:data.meta.version,feedSha256:data.meta.sha256,startDate:data.meta.startDate,endDate:data.meta.endDate,timeZone:data.meta.timeZone,referenceDates:dates,coverage:`${currentServices.length} existing bus corridors, 11 adapted neighborhood services, one added Mākaha shuttle, and all 13 operating Skyline stations. The full 117-route schedule snapshot is available separately.`,scheduleBasis:'Current profiles use mean spacing between compatible published departures and median running times on the selected direction, including omitted stops. Tied minutes are interpolated by distance between timed calls. Short-turn trips that do not reach both representative terminals do not inflate full-corridor frequency. End of service is the final sampled departure plus half its average interval, capped at midnight; it is a frequency-model window, not the published last arrival. Previous-day overnight trips remain in the original schedule playback but are outside these representative-day profiles. Profiles apply the same reference geometry and times in both directions. Actual route variants, opposing-road geometry, exact transfers, service reliability and crowding are not reproduced.',geometryBasis:'Every line leg clips an actual GTFS shape between its source stop distances; short stop-to-shape approaches retain the official coordinates. Proposed terminal placement, crossings and reverse-direction operations need review.',demandBasis:'Neighborhood markets share the fixed demand total using the selected weights.',departuresUnit:'decimal hours in Pacific/Honolulu on the reference service day; display only',sources:[{label:'Official combined TheBus/Skyline GTFS snapshot',url:data.meta.source},{label:'TheBus route directory and current schedules',url:'https://www.thebus.org/Route/Routes.asp?l=eng'},{label:'DTS bus and Skyline integration, October 2025',url:'https://www.honolulu.gov/dts/new-and-modified-thebus-routes-to-improve-connectivity-with-skylines-expansion-starting-october-16th/'},{label:'TheBus / Skyline fares and HOLO transfer rules',url:'https://www.thebus.org/Fare/FareAndPasses.asp'}],fareReference:{adultHoloUsd:3,transferWindowMinutes:120,adultCashBusUsd:3.25,cashTransfers:false,verifiedAt:'2026-10-11',note:'Current TheBus and Skyline fares. Proposed ferry fares are separate.'}},regions,currentServices,coordinatedServices,currentSkyline,transferLinks,servicePairs,markets};
const output=process.argv[3]||new URL('../../public/projects/oahu-flow-lab/bus-integration-data.js',import.meta.url);
fs.writeFileSync(output,'// Generated by scripts/oahu-flow-lab/build-bus.mjs from the immutable official GTFS snapshot.\nexport const BUS_INTEGRATION_DATA = '+JSON.stringify(result)+';\n');
console.log(`Wrote ${currentServices.length} current bus references, ${coordinatedServices.length} coordinated concepts, ${transferLinks.length} explicit transfer links.`);
for(const line of currentServices)console.log(line.shortName,line.stations.length,Object.entries(line.serviceProfiles).map(([day,p])=>`${day}:${p.unavailable?'none':p.headwayMinutes+'m/'+p.sampleTripCount}`).join(' '));
