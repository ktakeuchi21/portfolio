import {fareLedger,rideTaps,POLICIES} from './fare-policy.js?v=5.9.0';
import {previewTransitJourney} from './rail-network-model.js?v=5.9.0';
import {MARKET_CENTERS} from './rail-model.js?v=5.7.0';

const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const number=(value,digits=0)=>Number.isFinite(value)?value.toLocaleString('en-US',{maximumFractionDigits:digits}):'—';
const money=value=>!Number.isFinite(value)?'—':Math.abs(value)>=1e6?`$${number(value/1e6,1)}M`:`$${number(value)}`;
const time=value=>{if(!Number.isFinite(value))return '—';if(value===24)return 'midnight';const minutes=Math.round(value*60),hour=Math.floor(minutes/60)%24;return `${hour%12||12}:${String(minutes%60).padStart(2,'0')} ${hour>=12?'pm':'am'}`;};
const inputTime=value=>{if(!Number.isFinite(value))return '';const minutes=Math.round(value*60)%1440;return `${String(Math.floor(minutes/60)).padStart(2,'0')}:${String(minutes%60).padStart(2,'0')}`;};
const hours=(value,end=false)=>{if(!/^\d{2}:\d{2}$/.test(value))return NaN;const [h,m]=value.split(':').map(Number),result=h+m/60;return end&&result===0?24:result;};
const caseNames={current:'Current rail + buses',retained:'Proposed rail + existing buses',coordinated:'Coordinated rail + buses'};
const statusName=status=>({retained:'Keep existing route',current:'Keep existing route',adapted:'Adapted local connection',new:'Add local connection',added:'Add local connection'}[status]||'Proposed local connection');
const routeStatus=route=>route?.status||route?.line?.serviceStatus||route?.serviceStatus||'new';
const lineOf=route=>route?.line||route;
const profileFor=(route,day)=>route?.profiles?.[day]||lineOf(route)?.serviceProfiles?.[day]||{};
const stationIds=route=>route?.stationIds||route?.hubStationIds||lineOf(route)?.hubStationIds||[];
const casesOf=comparison=>Array.isArray(comparison?.cases)?comparison.cases.map(c=>c.id===comparison.selected?.id?comparison.selected:c):[];
function adultPrice(item,path,hour){
 const plan=item.result.fares?.plan||{policy:'holo'};
 const ticket=fareLedger(rideTaps(path.legs,hour*60),plan);
 return `${POLICIES[plan.policy]} · $${ticket.total.toFixed(2)} adult first trip`;
}

/** Station-scoped controls; the parent owns scenario state and calculations. */
export function createStationBusPanel({onChange=()=>{},onSelectStation=()=>{},onSelectRoute=()=>{},onShowMap=()=>{}}={}){
  const $=id=>document.getElementById(id),panel=$('station-bus-panel'),content=$('station-bus-content');
  content.innerHTML=`
    <p class="station-bus-scope">Connect local routes to rail stations while keeping useful direct services.</p>
    <div class="station-bus-field"><label for="station-bus-station">Rail station</label><select id="station-bus-station"></select></div>
    <div class="station-bus-day-row"><div class="station-bus-field"><label for="station-bus-day">Service day</label><select id="station-bus-day"><option value="weekday">Weekday</option><option value="saturday">Saturday</option><option value="sunday">Sunday</option></select></div><button id="station-bus-show-map" type="button">Show on map ↗</button></div>
    <p id="station-bus-source-note" class="station-bus-note"></p>
    <fieldset class="station-bus-cases"><legend>Compare three networks</legend>${Object.entries(caseNames).map(([id,label])=>`<label class="station-bus-case"><input type="radio" name="station-bus-scenario" value="${id}"><span><strong>${label}</strong><small id="station-bus-case-${id}">Waiting for results</small></span></label>`).join('')}</fieldset>
    <section class="station-bus-route-section" aria-labelledby="station-bus-routes-heading"><h4 id="station-bus-routes-heading">Routes at this station</h4>
      <div class="station-bus-field"><label for="station-bus-route">Connecting route</label><select id="station-bus-route"></select></div>
      <p id="station-bus-route-note" class="station-bus-note"></p>
      <div id="station-bus-route-editor">
        <span id="station-bus-route-status" class="station-bus-badge"></span>
        <label class="station-bus-check" id="station-bus-enable-label"><input id="station-bus-route-enabled" type="checkbox"><span>Include in coordinated network</span></label>
        <p id="station-bus-profile" class="station-bus-profile"></p>
        <div id="station-bus-proposed-fields">
          <div class="station-bus-field"><label for="station-bus-headway">Departure interval <span>minutes</span></label><input id="station-bus-headway" type="number" min="2" max="60" step="0.5" required></div>
          <div class="station-bus-presets" role="group" aria-label="Set bus departure interval"><button type="button" data-bus-headway="10">Every 10 min</button><button type="button" data-bus-headway="15">15 min</button><button type="button" data-bus-headway="30">30 min</button></div>
          <div class="station-bus-two-fields"><div class="station-bus-field"><label for="station-bus-start">Service starts</label><input id="station-bus-start" type="time" step="60" required></div><div class="station-bus-field"><label for="station-bus-end">Service ends</label><input id="station-bus-end" type="time" step="60" required></div></div>
          <div class="station-bus-field"><label for="station-bus-capacity">Bus capacity <span>passengers</span></label><input id="station-bus-capacity" type="number" min="10" max="150" step="1" required></div>
          <p class="station-bus-note">Edits apply to the coordinated case for the selected service day. Midnight as the end means the end of the day.</p>
          <p id="station-bus-route-error" class="station-bus-error" role="alert" hidden></p>
          <button id="station-bus-reset-route" class="station-bus-text-button" type="button">Use this day’s default profile</button>
        </div>
      </div>
    </section>
    <details class="station-bus-details"><summary>Walking & station transfer</summary><div class="station-bus-two-fields"><div class="station-bus-field"><label for="station-bus-walk">Curb to rail <span>minutes</span></label><input id="station-bus-walk" type="number" min="0" max="60" step="0.5" required></div><div class="station-bus-field"><label for="station-bus-buffer">Extra buffer <span>minutes</span></label><input id="station-bus-buffer" type="number" min="0" max="30" step="0.5" required></div></div><p id="station-bus-walk-note" class="station-bus-note"></p><p id="station-bus-transfer-error" class="station-bus-error" role="alert" hidden>Use 0–60 minutes for walking and 0–30 minutes for the buffer.</p></details>
    <section class="station-bus-trip-section" aria-labelledby="station-bus-trip-heading"><h4 id="station-bus-trip-heading">Compare a whole trip</h4><div class="station-bus-field"><label for="station-bus-origin">Start near this route</label><select id="station-bus-origin"></select></div><div class="station-bus-field"><label for="station-bus-destination">Destination</label><select id="station-bus-destination"></select></div><button id="station-bus-example" class="station-bus-text-button" type="button">Try Makakilo → Keolu Hills</button><p id="station-bus-trip-time" class="station-bus-note"></p><div id="station-bus-trip-results"></div><p class="station-bus-note">Door-to-door time includes access, waiting, transfers and riding. Waits use mean frequency; service availability is checked at departure.</p></section>
    <details class="station-bus-details"><summary>Coverage, crowding & operating needs</summary><div id="station-bus-metrics"></div><p class="station-bus-note">Fleet and costs cover included services. Annual costs repeat the selected day profile.</p></details>
    <details class="station-bus-details"><summary>Demand & access settings</summary><div class="station-bus-field"><label for="station-bus-existing-share">Already uses transit <span>% of sample trips</span></label><input id="station-bus-existing-share" type="number" min="0" max="100" step="1" required></div><div class="station-bus-field"><label for="station-bus-walk-radius">Walk access distance <span>km</span></label><input id="station-bus-walk-radius" type="number" min="0.1" max="2" step="0.1" required></div><p class="station-bus-note">Existing transit riders and people switching from cars are separate groups. Moving a bus rider onto rail does not count as removing a car.</p><p id="station-bus-assumption-error" class="station-bus-error" role="alert" hidden>Check the allowed range before applying this assumption.</p></details>`;

  let current={plan:{},stations:[],routes:[],comparison:null,hour:12},selectedStationId=null,selectedRouteId=null,selectedOriginId=null,stationWasChosen=false;
  let stationsSignature=null,routesSignature=null,originsSignature=null,destinationsSignature=null,journeySignature=null,journeyStudy=null,metricsSignature=null;
  const stationSelect=$('station-bus-station'),routeSelect=$('station-bus-route'),daySelect=$('station-bus-day'),originSelect=$('station-bus-origin'),destinationSelect=$('station-bus-destination');
  const scenarioInputs=[...content.querySelectorAll('input[name=station-bus-scenario]')];
  const headway=$('station-bus-headway'),start=$('station-bus-start'),end=$('station-bus-end'),capacity=$('station-bus-capacity'),enabled=$('station-bus-route-enabled'),walk=$('station-bus-walk'),buffer=$('station-bus-buffer'),share=$('station-bus-existing-share'),radius=$('station-bus-walk-radius');
  let originOptions=[];
  let destinationOptions=new Map();
  const route=()=>current.routes.find(item=>item.id===selectedRouteId);
  const selectedCase=()=>casesOf(current.comparison).find(item=>item.id===(current.plan.scenario||'coordinated'));
  const servingRoutes=()=>current.routes.filter(item=>stationIds(item).includes(selectedStationId)||(lineOf(item)?.stations||[]).some(station=>station.id===selectedStationId));
  const syncValue=(input,value)=>{if(document.activeElement!==input&&String(input.value)!==String(value??''))input.value=value??'';};
  const commit=patch=>onChange(patch);

  function renderStations(){
    const values=current.stations.map(station=>({id:String(station.id),name:station.name||station.id}));
    if(!stationWasChosen||!values.some(station=>station.id===selectedStationId)){
      const candidates=[current.routes.find(item=>item.id==='connector-411'),...current.routes.filter(item=>!['retained','current'].includes(routeStatus(item))),...current.routes].filter(Boolean);
      selectedStationId=candidates.flatMap(stationIds).find(id=>values.some(station=>station.id===id))||values[0]?.id||null;
    }
    const signature=JSON.stringify(values);
    if(signature!==stationsSignature){stationsSignature=signature;stationSelect.innerHTML=values.map(station=>`<option value="${esc(station.id)}">${esc(station.name)}</option>`).join('')||'<option value="">No rail stations in this design</option>';}
    stationSelect.value=selectedStationId||'';stationSelect.disabled=!values.length;$('station-bus-show-map').disabled=!selectedStationId;
  }
  function renderRoutes(){
    const routes=servingRoutes();
    if(!routes.some(item=>item.id===selectedRouteId))selectedRouteId=routes.find(item=>!['retained','current'].includes(routeStatus(item)))?.id||routes[0]?.id||null;
    const signature=JSON.stringify([selectedStationId,routes.map(item=>[item.id,item.name,routeStatus(item)])]);
    if(signature!==routesSignature){routesSignature=signature;routeSelect.innerHTML=routes.map(item=>`<option value="${esc(item.id)}">${esc(item.name||lineOf(item)?.name||item.id)} · ${esc(statusName(routeStatus(item)))}</option>`).join('')||'<option value="">No studied route at this station</option>';}
    routeSelect.value=selectedRouteId||'';routeSelect.disabled=!routes.length;
    $('station-bus-route-editor').hidden=!routes.length;
    $('station-bus-route-note').textContent=routes.length?'Existing routes stay available. Edit an adapted or added service to test a coordinated network.':'No connecting route is included here yet. See Oʻahu today for the full bus network.';
    const selected=route();if(!selected)return;
    const status=routeStatus(selected),retained=['retained','current'].includes(status),day=current.plan.dayType||'weekday',profile=profileFor(selected,day),line=lineOf(selected),stored=current.plan.routeOverrides?.[selected.id]||{},override={...stored,...stored.dayProfiles?.[day]};
    $('station-bus-route-status').textContent=statusName(status);
    $('station-bus-enable-label').hidden=retained;$('station-bus-proposed-fields').hidden=retained;
    if(document.activeElement!==enabled)enabled.checked=override.enabled??true;
    const interval=override.headwayMinutes??profile.headwayMinutes??line?.config?.headwayMinutes;
    const first=override.serviceStartHour??profile.serviceStartHour??profile.startHour,last=override.serviceEndHour??profile.serviceEndHour??profile.endHour;
    syncValue(headway,interval);syncValue(start,inputTime(first));syncValue(end,inputTime(last));
    syncValue(capacity,override.capacity??line?.config?.capacity??60);
    const baseStart=profile.serviceStartHour??profile.startHour,baseEnd=profile.serviceEndHour??profile.endHour;
    const sampled=retained&&Number.isFinite(profile.firstDepartureHour)&&Number.isFinite(profile.lastDepartureHour);
    $('station-bus-profile').textContent=profile.unavailable?'No default service in this day’s profile.':sampled?`Sampled departures: ${time(profile.firstDepartureHour)}–${time(profile.lastDepartureHour)}. Mean interval ${number(profile.headwayMinutes,1)} min.`:`${retained?'Timetable-derived mean interval':'Default proposal'}: every ${number(profile.headwayMinutes,1)} min · ${time(baseStart)}–${time(baseEnd)}.`;
    for(const button of content.querySelectorAll('[data-bus-headway]'))button.setAttribute('aria-pressed',String(Number(button.dataset.busHeadway)===Number(interval)));
  }
  function renderTransfer(){
    const override=current.plan.stationOverrides?.[selectedStationId]||{},links=selectedCase()?.transferLinks||current.comparison?.data?.transferLinks||[];
    const curbIds=new Set((lineOf(route())?.stations||[]).map(station=>station.id));
    const atStation=links.filter(item=>item.toStationId===selectedStationId||item.fromStationId===selectedStationId);
    const link=atStation.find(item=>curbIds.has(item.fromStationId)||curbIds.has(item.toStationId))||atStation[0];
    syncValue(walk,override.walkMinutes??link?.walkMinutes??3);syncValue(buffer,override.bufferMinutes??link?.bufferMinutes??3);
    walk.disabled=buffer.disabled=!selectedStationId;
    $('station-bus-walk-note').textContent=link?'Edits apply to all bus–rail links at this station in the coordinated case, in both directions.':'No bus–rail link is included at this station in this case.';
  }
  function renderCases(){
    for(const input of scenarioInputs){input.checked=input.value===(current.plan.scenario||'coordinated');const item=casesOf(current.comparison).find(entry=>entry.id===input.value),design=item?.result?.design,coverage=item?.coverage;
      $(`station-bus-case-${input.value}`).textContent=item?`${number(design?.carTrips)} car trips/day · ${number(coverage?.servedMarketCount)}/${number(coverage?.marketCount)} sample trip pairs connected`:'Results are loading';
    }
    const meta=current.comparison?.meta||current.comparison?.data?.meta||{};
    const sourceDate=meta.verifiedAt||meta.sourceDate||meta.generatedAt;
    $('station-bus-source-note').textContent=`${current.plan.dayType==='saturday'?'Saturday':current.plan.dayType==='sunday'?'Sunday':'Weekday'} service · representative routes${sourceDate?` · source checked ${String(sourceDate).slice(0,10)}`:''}. Current schedules and proposed profiles are shown separately.`;
  }
  function renderOrigins(){
    const selected=route(),stops=lineOf(selected)?.stations||[],station=current.stations.find(item=>item.id===selectedStationId);
    const markets=current.comparison?.markets||current.comparison?.data?.markets||[],region=selected?.region||selected?.regionId||lineOf(selected)?.regionId;
    const routeKey=String(selected?.id||'').replace(/^(connector-|current-bus-)/,'');
    const nearby=markets.filter(market=>market.origin&&(market.origin.id===`neighborhood-${routeKey}`||market.regionId===region));
    nearby.sort((a,b)=>Number(b.origin.id===`neighborhood-${routeKey}`)-Number(a.origin.id===`neighborhood-${routeKey}`));
    originOptions=[...new Map([...nearby.map(market=>market.origin),...stops].map(stop=>[String(stop.id),{...stop,id:String(stop.id)}])).values()];
    if(!originOptions.length&&station)originOptions=[{...station,id:String(station.id)}];
    if(!originOptions.some(item=>item.id===selectedOriginId))selectedOriginId=originOptions.find(item=>item.id!==selectedStationId)?.id||originOptions[0]?.id||null;
    const signature=JSON.stringify(originOptions.map(item=>[item.id,item.name,item.lat,item.lon]));
    if(signature!==originsSignature){originsSignature=signature;originSelect.innerHTML=originOptions.map(item=>`<option value="${esc(item.id)}">${esc(item.name||item.id)}</option>`).join('')||'<option value="">Select a studied route</option>';}
    originSelect.value=selectedOriginId||'';originSelect.disabled=!originOptions.length;
  }
  function renderDestinations(){
    const neighborhoods=(current.comparison?.data?.markets||[]).map(market=>market.origin).filter(Boolean);
    const centers=['downtown','alamoana','uh','waikiki','kaneohe','pearlHighlands','kapolei'].filter(key=>MARKET_CENTERS[key]).map(key=>({...MARKET_CENTERS[key],id:key}));
    destinationOptions=new Map([...centers,...neighborhoods].map(place=>[String(place.id),place]));
    const signature=JSON.stringify([...destinationOptions.values()].map(place=>[place.id,place.name,place.lat,place.lon]));
    if(signature!==destinationsSignature){const selected=destinationSelect.value;destinationsSignature=signature;destinationSelect.innerHTML=`<optgroup label="Town & rail centers">${centers.map(place=>`<option value="${esc(place.id)}">${esc(place.name)}</option>`).join('')}</optgroup>${neighborhoods.length?`<optgroup label="Neighborhoods">${[...new Map(neighborhoods.map(place=>[place.id,place])).values()].map(place=>`<option value="${esc(place.id)}">${esc(place.name)}</option>`).join('')}</optgroup>`:''}`;destinationSelect.value=destinationOptions.has(selected)?selected:'downtown';}
    $('station-bus-example').hidden=!current.routes.some(item=>item.id==='connector-411')||!destinationOptions.has('neighborhood-673');
  }
  function renderJourneys(force=false){
    const origin=originOptions.find(item=>item.id===selectedOriginId),destination=destinationOptions.get(destinationSelect.value),key=JSON.stringify([selectedOriginId,origin?.lat,origin?.lon,destinationSelect.value,Math.floor(current.hour*60),current.plan.scenario]);
    if(!force&&key===journeySignature&&journeyStudy===current.comparison)return;
    journeySignature=key;journeyStudy=current.comparison;
    $('station-bus-trip-time').textContent=`Departing ${time(current.hour)} Hawaiʻi time · ${current.plan.dayType==='saturday'?'Saturday':current.plan.dayType==='sunday'?'Sunday':'weekday'}`;
    const previews=casesOf(current.comparison).map(item=>({item,path:origin&&destination?previewTransitJourney({result:item.result,origin,destination,hour:current.hour}):null}));
    const selected=previews.find(entry=>entry.item.id===(current.plan.scenario||'coordinated'));
    $('station-bus-trip-results').innerHTML=previews.map(({item,path})=>`<div class="station-bus-trip-case${item.id===current.plan.scenario?' is-selected':''}"><span>${esc(caseNames[item.id]||item.label)}</span><strong>${path?`${number(path.railMinutes,1)} min`:'No connection'}</strong><small>${path?`${path.transfers} ${path.transfers===1?'transfer':'transfers'} · ${path.lineIds.map(id=>item.lines?.find(line=>line.id===id)?.shortName||id).map(esc).join(' → ')}`:'No usable transit path within this day, time and walk radius.'}</small>${path?`<small>${adultPrice(item,path,current.hour)}</small>`:''}</div>`).join('')||'<p class="station-bus-note">Preparing the three network comparisons…</p>';
    if(selected?.path){const path=selected.path,breakdown=path.breakdown,parts=[['Walk access',breakdown.accessMinutes],['Riding & stops',breakdown.rideMinutes],['Transfer walking',breakdown.walkMinutes],['Average waiting',breakdown.waitMinutes],['Boarding',breakdown.boardingMinutes],['Transfer buffers',breakdown.transferBufferMinutes]];
      $('station-bus-trip-results').insertAdjacentHTML('beforeend',`<div class="station-bus-selected-journey"><h5>${esc(caseNames[selected.item.id])}</h5><ol>${path.legs.map(leg=>`<li><strong>${esc(selected.item.lines?.find(line=>line.id===leg.lineId)?.name||leg.lineId)}</strong><span>${esc(leg.fromName)} → ${esc(leg.toName)}</span></li>`).join('')}</ol><dl class="station-bus-breakdown">${parts.map(([label,value])=>`<div><dt>${label}</dt><dd>${number(value,1)} min</dd></div>`).join('')}</dl></div>`);
    }
  }
  function renderMetrics(){
    const item=selectedCase(),result=item?.result,design=result?.design||{},coverage=item?.coverage||{},base=current.comparison.current?.result||casesOf(current.comparison).find(entry=>entry.id==='current')?.result;
    const busLines=result?.lineResults?.filter(line=>line.mode==='bus'&&line.enabled!==false)||[];
    const fleet=busLines.length?busLines.reduce((total,line)=>total+(line.operations?.vehiclesRequired??line.operations?.trainsRequired??0),0):result?0:null;
    const values={id:item?.id,policy:result?.fares?.policy||'holo',receipts:result?.fares?.annual,drivers:design.newTransitPassengerTrips,existing:design.existingTransitPassengerTrips,unserved:design.existingTransitUnservedPeople,cars:design.carTrips,baseCars:base?.design?.carTrips,coverage,crowding:result?Math.max(0,...busLines.map(line=>line.operations?.peakPotentialUtilization||0)):null,fleet,operating:result?.costs?.annualOperating,busOperating:result?busLines.reduce((total,line)=>total+(line.costs?.annualOperating||0),0):null,operatingChange:item?.deltaVsCurrent?.annualOperating};
    const signature=JSON.stringify(values);if(signature===metricsSignature)return;metricsSignature=signature;
    const difference=Number.isFinite(values.baseCars)&&Number.isFinite(values.cars)?values.baseCars-values.cars:null;
    $('station-bus-metrics').innerHTML=`<p class="station-bus-note">${esc(caseNames[item?.id]||'Selected network')} · ${POLICIES[values.policy]} · daily sample demand</p><div class="station-bus-metric-grid"><div><strong>${number(values.drivers)}</strong><span>Trips by people switching from cars</span></div><div><strong>${number(values.existing)}</strong><span>Existing transit trips carried</span></div><div><strong>${difference===null?'—':`${difference<0?'−':''}${number(Math.abs(difference))}`}</strong><span>Fewer car trips vs current network</span></div><div><strong>${number(values.unserved)}</strong><span>Existing transit trips unserved</span></div><div><strong>${number(coverage.servedMarketCount)} / ${number(coverage.marketCount)}</strong><span>Sample trip pairs connected</span></div><div><strong>${Number.isFinite(values.crowding)?`${number(values.crowding*100)}%`:'—'}</strong><span>Peak bus demand / planned capacity</span></div><div><strong>${number(fleet)}</strong><span>Buses needed, including spares</span></div><div><strong>${money(values.busOperating)}</strong><span>Bus operating cost / year</span></div><div><strong>${money(values.operating)}</strong><span>Network operations / year</span></div><div><strong>${Number.isFinite(values.operatingChange)?`${values.operatingChange>=0?'+':'−'}${money(Math.abs(values.operatingChange))}`:'—'}</strong><span>Annual operating change vs current</span></div></div><p class="station-bus-note">Above 100% requested capacity, some modeled demand cannot board. Unserved existing transit riders are not counted as new car trips.</p>`;
  }
  function render(){renderStations();renderRoutes();renderTransfer();renderCases();renderOrigins();renderDestinations();renderJourneys();renderMetrics();syncValue(daySelect,current.plan.dayType||'weekday');syncValue(share,(current.plan.existingTransitShare??0.2)*100);syncValue(radius,current.plan.walkCatchmentKm??current.plan.walkRadiusKm??0.8);}
  stationSelect.addEventListener('change',()=>{selectedStationId=stationSelect.value;stationWasChosen=true;selectedRouteId=null;selectedOriginId=null;render();onSelectStation(selectedStationId);});
  routeSelect.addEventListener('change',()=>{selectedRouteId=routeSelect.value;selectedOriginId=null;renderRoutes();renderTransfer();renderOrigins();renderJourneys(true);onSelectRoute(selectedRouteId);});
  daySelect.addEventListener('change',()=>commit({dayType:daySelect.value}));
  for(const input of scenarioInputs)input.addEventListener('change',()=>{if(input.checked)commit({scenario:input.value});});
  $('station-bus-show-map').addEventListener('click',()=>{
    const available=new Set((selectedCase()?.lines||[]).filter(line=>line.enabled!==false&&line.stations?.length).map(line=>line.id));
    const pair=current.comparison?.data?.servicePairs?.find(item=>item.currentId===selectedRouteId||item.coordinatedId===selectedRouteId);
    const candidates=[selectedRouteId,pair?.currentId,pair?.coordinatedId,...servingRoutes().map(item=>item.id)].filter(Boolean);
    onShowMap(candidates.find(id=>available.has(id))||null,selectedStationId);
  });
  function changeRoute(){
    if(!selectedRouteId)return;
    const invalid=[headway,start,end,capacity].find(input=>!input.validity.valid),first=hours(start.value),last=hours(end.value,true),error=$('station-bus-route-error');
    if(invalid||!Number.isFinite(first)||!Number.isFinite(last)||last<=first){error.textContent='Use a valid departure interval and an end time after the start time.';error.hidden=false;invalid?.reportValidity();return;}
    const day=current.plan.dayType||'weekday',old=current.plan.routeOverrides?.[selectedRouteId]||{};
    error.hidden=true;commit({routeOverrides:{...current.plan.routeOverrides,[selectedRouteId]:{...old,dayProfiles:{...old.dayProfiles,[day]:{...old.dayProfiles?.[day],enabled:enabled.checked,headwayMinutes:Number(headway.value),serviceStartHour:first,serviceEndHour:last,capacity:Number(capacity.value)}}}}});
  }
  for(const input of [headway,start,end,capacity,enabled])input.addEventListener('change',changeRoute);
  for(const button of content.querySelectorAll('[data-bus-headway]'))button.addEventListener('click',()=>{headway.value=button.dataset.busHeadway;changeRoute();});
  $('station-bus-reset-route').addEventListener('click',()=>{if(!selectedRouteId)return;const overrides={...current.plan.routeOverrides},old=overrides[selectedRouteId]||{},day=current.plan.dayType||'weekday',flat=Object.fromEntries(['enabled','headwayMinutes','serviceStartHour','serviceEndHour','capacity'].filter(key=>old[key]!==undefined).map(key=>[key,old[key]]));const dayProfiles=Object.fromEntries(['weekday','saturday','sunday'].filter(key=>key!==day).map(key=>[key,{...flat,...old.dayProfiles?.[key]}]).filter(([,value])=>Object.keys(value).length));if(Object.keys(dayProfiles).length)overrides[selectedRouteId]={dayProfiles};else delete overrides[selectedRouteId];commit({routeOverrides:overrides});});
  function changeTransfer(){const invalid=[walk,buffer].find(input=>!input.validity.valid);$('station-bus-transfer-error').hidden=!invalid;if(invalid){invalid.reportValidity();return;}if(selectedStationId)commit({stationOverrides:{...current.plan.stationOverrides,[selectedStationId]:{...current.plan.stationOverrides?.[selectedStationId],walkMinutes:Number(walk.value),bufferMinutes:Number(buffer.value)}}});}
  walk.addEventListener('change',changeTransfer);buffer.addEventListener('change',changeTransfer);
  function changeAssumptions(){const invalid=[share,radius].find(input=>!input.validity.valid);$('station-bus-assumption-error').hidden=!invalid;if(invalid){invalid.reportValidity();return;}commit({existingTransitShare:Number(share.value)/100,walkCatchmentKm:Number(radius.value)});}
  share.addEventListener('change',changeAssumptions);radius.addEventListener('change',changeAssumptions);
  originSelect.addEventListener('change',()=>{selectedOriginId=originSelect.value;renderJourneys(true);});destinationSelect.addEventListener('change',()=>renderJourneys(true));
  $('station-bus-example').addEventListener('click',()=>{const target=current.routes.find(item=>item.id==='connector-411');if(!target)return;selectedRouteId=target.id;selectedStationId=stationIds(target)[0]||selectedStationId;stationWasChosen=true;selectedOriginId='neighborhood-411';destinationSelect.value='neighborhood-673';render();onSelectStation(selectedStationId);onSelectRoute(selectedRouteId);});
  function update({plan={},stations=[],routes=[],comparison=null,hour=12}={}){current={plan,stations:Array.isArray(stations)?stations:[],routes:Array.isArray(routes)?routes:[],comparison,hour:Number.isFinite(hour)?hour:12};render();}
  function show({stationId,routeId}={}){if(stationId){selectedStationId=stationId;stationWasChosen=true;}if(routeId){const target=current.routes.find(item=>item.id===routeId);if(!stationId&&target&&!stationIds(target).includes(selectedStationId))selectedStationId=stationIds(target)[0]||selectedStationId;selectedRouteId=routeId;stationWasChosen=true;}selectedOriginId=null;panel.open=true;render();}
  return {update,show,get stationId(){return selectedStationId;},get routeId(){return selectedRouteId;}};
}
