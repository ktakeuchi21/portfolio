const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const n=(value,digits=0)=>Number.isFinite(value)?value.toLocaleString('en-US',{maximumFractionDigits:digits}):'—';
const money=value=>Number.isFinite(value)?Math.abs(value)>=1e6?`$${n(value/1e6,1)}M`:`$${n(value)}`:'—';
const time=hour=>{if(!Number.isFinite(hour))return '—';const h=Math.floor(hour)%24,m=Math.round((hour-Math.floor(hour))*60);return `${h%12||12}${m?`:${String(m).padStart(2,'0')}`:''} ${h>=12?'pm':'am'}`;};
const platformKey=station=>JSON.stringify([station.stationId,station.existing?'existing':[...(station.lineIds||[])].sort()]);
const patterns=[
  {id:'transfer',title:'Transfer at Pearl Highlands',short:'Transfer',route:'Haleʻiwa ↔ Pearl Highlands',note:'North Shore trains end at the hub.'},
  {id:'through-hawaii-kai',title:'Through to Hawaiʻi Kai',short:'Hawaiʻi Kai',route:'Haleʻiwa ↔ Hawaiʻi Kai',note:'Stay aboard through town to the east.'},
  {id:'through-ala-moana',title:'Through to Ala Moana',short:'Ala Moana',route:'Haleʻiwa ↔ Ala Moana',note:'Stay aboard to town; change for farther east.'}
];
const numberField=(id,label,value,min,max,step=1,help='')=>`<div class="rail-service-field"><label for="${id}">${label}</label><input id="${id}" type="number" min="${min}" max="${max}" step="${step}" value="${value}" required${help?` aria-describedby="${id}-help"`:''}>${help?`<small id="${id}-help">${help}</small>`:''}</div>`;

/** The parent owns state, model runs and map selection; controls emit complete plans. */
export function createRailServicePanel({onChange=()=>{},onApplyCompatible=()=>{},onShowService=()=>{}}={}){
  const $=id=>document.getElementById(id),panel=$('rail-service-panel'),content=$('rail-service-content'),results=$('rail-service-results-content');
  if(!panel||!content||!results)return {update(){},open(){}};
  content.innerHTML=`
    <p class="rail-service-intro">Keep one compatible train family. Set where trains go and how often they run.</p>
    <fieldset class="rail-service-patterns"><legend>North Shore service</legend>${patterns.map(pattern=>`<label><input type="radio" name="rail-service-pattern" value="${pattern.id}"><span><strong>${pattern.title}</strong><small>${pattern.note}</small></span></label>`).join('')}</fieldset>
    <div class="rail-service-two-fields">${numberField('rail-service-east-headway','East–West · every (min)',10,2,30,.5)}${numberField('rail-service-north-headway','North Shore · every (min)',10,2,30,.5)}</div>
    <p class="rail-service-note" id="rail-service-combined"></p>
    <p id="rail-service-input-error" class="rail-service-error" role="alert" hidden></p>
    <div id="rail-service-check-summary" class="rail-service-check-summary" role="status" aria-live="polite"></div>
    <details class="rail-service-details"><summary>Train family & capacity</summary>
      <div class="rail-service-family"><strong>Skyline-compatible family</strong><span>4 cars · 78.2 m · up to 800 passengers</span><button id="rail-service-use-compatible" type="button">Use on connected rail lines</button></div>
      <div class="rail-service-field"><label for="rail-service-cars">Connected train formation</label><select id="rail-service-cars"><option value="4">4 cars · existing Skyline length</option><option value="6">6 cars · longer train proposal</option></select></div>
      ${numberField('rail-service-passengers','Planning capacity · passengers/train',500,50,800,10,'Use a comfortable operating allowance within the train’s maximum capacity.')}
      <p class="rail-service-note" id="rail-service-capacity-note"></p>
      <details class="rail-service-subdetails"><summary>Separate rail technology</summary><p class="rail-service-note">A different vehicle model can use independent tracks. Through trains need compatible tracks on every part of their route.</p><div id="rail-service-separate-lines"></div><p class="rail-service-note" id="rail-service-dedicated-note"></p></details>
    </details>
    <details class="rail-service-details"><summary>Platforms & train length</summary>
      ${numberField('rail-service-platform','New station platform length · m',80,20,200,.1)}
      <p class="rail-service-note">Existing Skyline supports a four-car, 78.2 m train. A longer train needs station upgrades.</p>
      <div class="rail-service-field"><label for="rail-service-station">Check a station</label><select id="rail-service-station"></select></div>
      ${numberField('rail-service-station-platform','This station’s platform · m',80,20,200,.1)}
      <p class="rail-service-note" id="rail-service-station-note"></p><div id="rail-service-platform-atlas" class="rail-service-platform-atlas"></div><button id="rail-service-station-reset" type="button" class="rail-service-text-button">Use default platform length</button>
    </details>
    <details class="rail-service-details"><summary>Shared tracks & Pearl Highlands junction</summary>
      <label class="rail-service-check"><input id="rail-service-junction" type="checkbox"><span>Build the track connection at Pearl Highlands</span></label>
      <label class="rail-service-check"><input id="rail-service-coordinate" type="checkbox"><span>Stagger departures on the shared section</span></label>
      <div class="rail-service-two-fields">${numberField('rail-service-track-limit','Track spacing · min',3,1,15,.5)}${numberField('rail-service-junction-limit','Junction spacing · min',3,1,15,.5)}</div>
      <p class="rail-service-note">Two 10-minute services can give a 5-minute interval through town when departures are evenly spaced.</p>
    </details>
    <a class="rail-service-results-link" href="#rail-service-results">Compare service patterns ↗</a>`;

  let current={plan:{},report:null,result:null,comparisons:[],lines:[],hour:12},selectedStationKey=null,stationSignature='',separateSignature='';
  const sync=(id,value)=>{const input=$(id);if(document.activeElement!==input&&input.value!==String(value??''))input.value=value??'';};
  const setHTML=(element,value)=>{if(element.innerHTML!==value)element.innerHTML=value;};
  const selectedPlatform=()=>current.report?.platforms?.find(station=>platformKey(station)===selectedStationKey);
  const commit=patch=>{
    const plan={...current.plan,...patch};
    if(patch.serviceOverrides)plan.serviceOverrides={...current.plan.serviceOverrides,...patch.serviceOverrides};
    $('rail-service-input-error').hidden=true;onChange(plan);
  };
  function numeric(id,key,transform=value=>value){
    $(id).addEventListener('change',event=>{const input=event.currentTarget;if(!input.checkValidity()){$('rail-service-input-error').textContent=`${input.labels?.[0]?.textContent||'Value'} must be between ${input.min} and ${input.max}.`;$('rail-service-input-error').hidden=false;input.setAttribute('aria-invalid','true');return;}input.removeAttribute('aria-invalid');commit(transform(Number(input.value),key));});
  }
  for(const radio of content.querySelectorAll('[name=rail-service-pattern]'))radio.addEventListener('change',()=>{if(radio.checked)commit({pattern:radio.value});});
  numeric('rail-service-east-headway','eastWest',value=>({serviceOverrides:{eastWest:{...current.plan.serviceOverrides?.eastWest,headwayMinutes:value}}}));
  numeric('rail-service-north-headway','northShore',value=>({serviceOverrides:{northShore:{...current.plan.serviceOverrides?.northShore,headwayMinutes:value}}}));
  numeric('rail-service-passengers','plannedPassengers',(value,key)=>({[key]:value}));
  numeric('rail-service-platform','proposedPlatformMeters',(value,key)=>({[key]:value}));
  numeric('rail-service-track-limit','sharedMinHeadwayMinutes',(value,key)=>({[key]:value}));
  numeric('rail-service-junction-limit','junctionMinHeadwayMinutes',(value,key)=>({[key]:value}));
  numeric('rail-service-station-platform',null,value=>({stationPlatformMeters:{...current.plan.stationPlatformMeters,[selectedPlatform()?.stationId]:value}}));
  $('rail-service-cars').addEventListener('change',event=>commit({trainCars:Number(event.target.value)}));
  $('rail-service-junction').addEventListener('change',event=>commit({junctionEnabled:event.target.checked}));
  $('rail-service-coordinate').addEventListener('change',event=>commit({coordinated:event.target.checked}));
  $('rail-service-use-compatible').addEventListener('click',()=>onApplyCompatible());
  $('rail-service-station').addEventListener('change',event=>{selectedStationKey=event.target.value;renderStation();});
  $('rail-service-station-reset').addEventListener('click',()=>{const stationPlatformMeters={...current.plan.stationPlatformMeters};delete stationPlatformMeters[selectedPlatform()?.stationId];commit({stationPlatformMeters});});
  $('rail-service-separate-lines').addEventListener('change',event=>{const id=event.target.dataset.separateRail;if(!id)return;const values=new Set(current.plan.separateGuidewayLineIds||[]);event.target.checked?values.add(id):values.delete(id);commit({separateGuidewayLineIds:[...values]});});
  results.addEventListener('click',event=>{if(event.target.closest('.rail-service-current-notice a'))document.getElementById('open-station-buses')?.click();if(event.target.closest('a[href="#rail-service-platform-details"]')){const details=$('rail-service-platform-details');if(details)details.open=true;}const patternButton=event.target.closest('[data-rail-pattern]'),serviceButton=event.target.closest('[data-rail-show-service]');if(patternButton){const id=patternButton.dataset.railPattern;commit({pattern:id});results.querySelector(`[data-rail-pattern="${id}"]`)?.focus({preventScroll:true});}if(serviceButton)onShowService(serviceButton.dataset.railShowService);});

  function renderStation(){
    const station=selectedPlatform();
    sync('rail-service-station-platform',station?.meters??current.plan.proposedPlatformMeters??80);
    $('rail-service-station-platform').disabled=!station||station.existing;
    $('rail-service-station-reset').disabled=!station||station.existing||!Object.hasOwn(current.plan.stationPlatformMeters||{},station?.stationId);
    $('rail-service-station-note').textContent=station?`${station.existing?'Existing Skyline train accommodation. ':''}Required for this service: ${n(station.requiredMeters,1)} m.${station.passes?' Fits the selected train.':' Increase the platform length or use a shorter train.'}`:'Select an included rail station to check its platform.';
    setHTML($('rail-service-platform-atlas'),station&&!station.existing?`<span>${station.platformUnresolved?'Platform location still needed.':Number.isFinite(station.atlasLengthMeters)?`Current atlas: ${n(station.atlasLengthMeters,1)} m · planned: ${n(station.meters,1)} m.${station.extensionMeters>0?` Add ${n(station.extensionMeters,1)} m to the station layout.`:''}`:'No platform dimension in the atlas.'}</span><a href="stations.html?station=${encodeURIComponent(station.stationId)}">Open this station’s atlas ↗</a>`:'');
  }
  function renderControls(){
    const {plan,report,lines}=current;
    for(const radio of content.querySelectorAll('[name=rail-service-pattern]'))radio.checked=radio.value===(plan.pattern||'transfer');
    sync('rail-service-east-headway',plan.serviceOverrides?.eastWest?.headwayMinutes??lines.find(line=>line.id==='eastWest')?.config?.headwayMinutes??10);
    sync('rail-service-north-headway',plan.serviceOverrides?.northShore?.headwayMinutes??lines.find(line=>line.id==='northShore')?.config?.headwayMinutes??10);
    sync('rail-service-cars',plan.trainCars??4);sync('rail-service-passengers',plan.plannedPassengers??500);
    $('rail-service-passengers').max=String((plan.trainCars??4)/4*800);
    sync('rail-service-platform',plan.proposedPlatformMeters??80);sync('rail-service-track-limit',plan.sharedMinHeadwayMinutes??3);sync('rail-service-junction-limit',plan.junctionMinHeadwayMinutes??3);
    $('rail-service-junction').checked=plan.junctionEnabled!==false;$('rail-service-coordinate').checked=plan.coordinated!==false;
    $('rail-service-capacity-note').textContent=`${n(plan.plannedPassengers??500)} passengers × ${n(60/Number($('rail-service-east-headway').value),1)} trains/hour = ${n((plan.plannedPassengers??500)*60/Number($('rail-service-east-headway').value))} passengers/hour/direction on East–West.`;
    const shared=report?.sharedTrack;
    $('rail-service-combined').textContent=shared&&plan.pattern!=='transfer'?`Through town when both services run: ${n(shared.combinedHeadwayMinutes,1)} min combined interval · ${n(shared.capacityPerHour)} passengers/hour/direction.`:'East–West continues Mākaha ↔ Hawaiʻi Kai.';
    const checks=(report?.checks||[]).filter(check=>check.status==='blocked');
    setHTML($('rail-service-check-summary'),report?checks.length?`<strong>${n(checks.length)} service ${checks.length===1?'limit':'limits'} to resolve</strong><ul>${checks.map(check=>`<li>${esc(check.message)}</li>`).join('')}</ul>`:'<span class="rail-service-pass-mark" aria-hidden="true">✓</span> Train, platform and shared-track checks pass.':current.result?'Current service is selected. Choose a proposed network in Bus access to rail for these results.':'Calculating rail service…');
    $('rail-service-check-summary').classList.toggle('has-blockers',checks.length>0);
    const platforms=report?.platforms||[],signature=JSON.stringify(platforms.map(station=>[platformKey(station),station.name]));
    if(signature!==stationSignature){stationSignature=signature;$('rail-service-station').innerHTML=platforms.map(station=>`<option value="${esc(platformKey(station))}">${esc(station.name)}${station.existing?' · existing Skyline':station.lineIds?.includes('windward')?' · Windward platform':' · proposed'}</option>`).join('')||'<option value="">No included stations</option>';}
    if(!platforms.some(station=>platformKey(station)===selectedStationKey))selectedStationKey=platforms.length?platformKey(platforms[0]):null;
    $('rail-service-station').value=selectedStationKey||'';renderStation();
    const separate=lines.filter(line=>(!line.mode||line.mode==='rail')&&line.enabled!==false),separateKey=JSON.stringify(separate.map(line=>[line.id,line.name]));
    if(separateKey!==separateSignature){separateSignature=separateKey;setHTML($('rail-service-separate-lines'),separate.map(line=>`<label class="rail-service-check"><input type="checkbox" data-separate-rail="${esc(line.id)}"><span>${esc(line.name)}<small>${line.id==='windward'?'Dedicated tracks and platforms':'eastWest'===line.id?'Build a separate corridor alongside Skyline':'Use independent tracks'}</small></span></label>`).join('')||'<p class="rail-service-note">No other rail lines are included.</p>');}
    for(const input of content.querySelectorAll('[data-separate-rail]')){const dedicated=input.dataset.separateRail==='windward';input.checked=dedicated||(plan.separateGuidewayLineIds||[]).includes(input.dataset.separateRail);input.disabled=dedicated;}
    $('rail-service-dedicated-note').textContent=separate.some(line=>line.id==='windward')?'Windward uses dedicated tracks and platforms between Kalihi and Downtown, with transfers to East–West. Its construction is counted separately.':'';
  }
  const metric=(label,value,note='')=>`<div><dt>${label}</dt><dd>${value}</dd>${note?`<small>${note}</small>`:''}</div>`;
  function busiest(segment){return segment?`${esc(segment.fromName||'')} → ${esc(segment.toName||'')}<small>${time(segment.hour)} · ${segment.direction==='reverse'?'reverse':'forward'} direction · ${n(segment.passengers)} passengers carried/hour</small>`:'—';}
  function renderResults(){
    const {plan,report}=current;if(!report){results.innerHTML=current.result?'<p class="rail-service-current-notice">Current bus and rail service is selected. Choose a proposed network in <a href="#transit" data-view-link="transit">Bus access to rail</a> to compare these service patterns.</p>':'<p class="rail-service-note">Rail service results are loading…</p>';return;}
    const summary=report.summary||{},services=(report.services||[]).filter(service=>service.enabled!==false||service.blocked),extended=[...new Map((report.platforms||[]).filter(station=>!station.existing&&station.extensionMeters>0).map(station=>[station.stationId,station])).values()],blocked=(report.checks||[]).filter(check=>check.status==='blocked'),pattern=patterns.find(item=>item.id===plan.pattern)||patterns[0];
    const comparisons=Array.isArray(current.comparisons)?current.comparisons:Object.entries(current.comparisons||{}).map(([key,value])=>({pattern:key,...value}));
    const serviceRows=services.map(service=>`<tr><th scope="row"><button type="button" data-rail-show-service="${esc(service.id)}">${esc(service.name)} <span aria-hidden="true">↗</span></button><small>${service.trainCars?`${n(service.trainCars)} cars · ${n(service.trainLengthMeters,1)} m`:'Separate train family'}${service.blocked?' · blocked':''}</small></th><td>${n(service.headwayMinutes,1)} min</td><td>${n(service.passengerCapacityPerHour??service.plannedPassengers*60/service.headwayMinutes)}</td><td>${n((service.peakPotentialUtilization??service.peakUtilization)*100)}%</td><td>${n(service.trainsRequired)}</td><td>${money(service.annualOperating)}</td></tr>`).join('');
    const compareRows=patterns.map(item=>{
      const entry=comparisons.find(value=>(value.pattern||value.id)===item.id),comparison=entry?.report||entry?.result?.railService||entry?.railService||entry?.result||null,stats=comparison?.summary||{},trip=comparison?.journeys?.find?.(journey=>journey.destinationId==='hawaiikai')||comparison?.journeys?.[0],limit=comparison?.valid===false;
      const wait=trip?trip.waitMinutes:stats.averageWaitMinutes,transfers=trip?trip.transfers:stats.averageTransfers,travel=trip?trip.totalMinutes:stats.railTravelMinutes,peak=stats.busiestSegment;
      const peakLoad=peak?.potentialUtilization??peak?.utilization;
      return `<tr${item.id===plan.pattern?' class="is-active"':''}><th scope="row"><button type="button" data-rail-pattern="${item.id}" aria-pressed="${item.id===plan.pattern}">${item.title}</button><small>${item.route}${limit?' · resolve service limits':''}</small></th><td>${n(transfers,1)}<small>transfers</small></td><td>${n(wait,1)} min<small>waiting</small></td><td>${n(travel,1)} min<small>${trip?'station-to-station':'average transit trip'}</small></td><td>${Number.isFinite(peakLoad)?n(peakLoad*100)+'%':'—'}<small>peak demand / capacity</small>${peak?`<small class="rail-service-peak-detail">${esc(peak.fromName)} → ${esc(peak.toName)}<br>${time(peak.hour)} · ${peak.direction==='reverse'?'reverse':'forward'}</small>`:''}</td><td>${n(stats.trainsRequired)}<small>trains</small></td><td>${money(stats.annualOperating)}<small>per year</small></td></tr>`;
    }).join('');
    const shared=report.sharedTrack;
    const openDetails=[...results.querySelectorAll('details[open][id]')].map(element=>element.id);
    setHTML(results,`<div class="rail-service-selected"><span>Selected service pattern</span><strong>${pattern.title}</strong><span class="rail-service-state ${blocked.length?'is-blocked':''}">${blocked.length?`${n(blocked.length)} limits to resolve`:'Service checks pass'}</span></div>
      <dl class="rail-service-metrics">${metric('Average transit wait',`${n(summary.averageWaitMinutes,1)} <span>min</span>`)}${metric('Trains required',n(summary.trainsRequired),'Includes spare fleet')}${metric('Annual rail operation',money(summary.annualOperating))}${metric('Shared section interval',plan.pattern==='transfer'?'Separate services':`${n(shared?.combinedHeadwayMinutes,1)} <span>min</span>`,plan.pattern==='transfer'?'Change at Pearl Highlands':shared?.coordinated?'Staggered departures':'Uncoordinated departures')}</dl>
      ${extended.length?`<p class="rail-service-atlas-summary">${n(extended.length)} proposed stations need longer platform layouts for this train family. <a href="#rail-service-platform-details">See platform changes ↓</a></p>`:''}
      ${blocked.length?`<div class="rail-service-results-errors"><strong>Resolve these limits before running this service</strong><ul>${blocked.map(check=>`<li>${esc(check.message)}</li>`).join('')}</ul></div>`:''}
      <div class="rail-service-busiest"><span>Busiest rail section</span><strong>${busiest(summary.busiestSegment)}</strong><b>${Number.isFinite(summary.busiestSegment?.potentialUtilization??summary.busiestSegment?.utilization)?n((summary.busiestSegment.potentialUtilization??summary.busiestSegment.utilization)*100)+'%':'—'}<small>demand / planning capacity</small></b></div>
      <h3>Three ways to connect the North Shore</h3><p class="rail-service-note">${comparisons.some(entry=>(entry.report||entry.result?.railService||entry.railService)?.journeys?.length)?'Haleʻiwa → Hawaiʻi Kai by rail at noon. Trip time includes riding, waiting and transfers.':'Waiting, transfers and travel time average across transit journeys.'} Fleet and cost cover all included rail services.</p>
      <div class="rail-service-table-wrap" role="region" aria-label="Rail service pattern comparison" tabindex="0"><table class="rail-service-table"><thead><tr><th scope="col">North Shore service</th><th scope="col">Changes</th><th scope="col">Wait</th><th scope="col">Trip</th><th scope="col">Busiest section</th><th scope="col">Fleet</th><th scope="col">Operating cost</th></tr></thead><tbody>${compareRows}</tbody></table></div>
      <details id="rail-service-operation-details" class="rail-service-details rail-service-operation-details"><summary>Each service’s capacity & operating needs</summary><div class="rail-service-table-wrap" role="region" aria-label="Rail service operating requirements" tabindex="0"><table class="rail-service-table"><thead><tr><th scope="col">Train destination</th><th scope="col">Interval</th><th scope="col">Passengers/h/direction</th><th scope="col">Peak demand / capacity</th><th scope="col">Fleet</th><th scope="col">Annual operation</th></tr></thead><tbody>${serviceRows}</tbody></table></div></details>
      ${extended.length?`<details class="rail-service-details" id="rail-service-platform-details"><summary>Platform changes at ${n(extended.length)} proposed stations</summary><div class="rail-service-table-wrap" role="region" aria-label="Station platform changes" tabindex="0"><table class="rail-service-table"><thead><tr><th scope="col">Station</th><th scope="col">Atlas length</th><th scope="col">Planned length</th><th scope="col">Extension</th></tr></thead><tbody>${extended.map(station=>`<tr><th scope="row"><a href="stations.html?station=${encodeURIComponent(station.stationId)}">${esc(station.name)} ↗</a></th><td>${n(station.atlasLengthMeters,1)} m</td><td>${n(station.meters,1)} m</td><td>+${n(station.extensionMeters,1)} m</td></tr>`).join('')}</tbody></table></div></details>`:''}
      <details id="rail-service-source-details" class="rail-service-details rail-service-sources"><summary>Fleet references & capacity calculations</summary><p>Capacity per hour per direction = passengers per train × 60 ÷ interval in minutes. Shared-track capacity combines services; branch riders still need a train to their destination. Journey waits use the selected service’s interval; parallel services are not pooled.</p><p>Skyline uses permanently coupled four-car trains, 78.2 metres long, advertised for up to 800 passengers. The planning allowance is editable. Current stations are sized for four-car trains.</p><p>New station costs scale with the planned platform length relative to an 80 m reference. A six-car train multiplies train purchase and variable operating costs by 1.5; fixed operating costs stay the same. Windward’s dedicated Kalihi–Downtown tracks and platforms are counted separately.</p><ul><li><a href="https://www.hitachirail.com/products-and-solutions/rolling-stock/driverless-trains/honolulu/" target="_blank" rel="noopener">Hitachi Rail · Honolulu train specifications</a></li><li><a href="https://honolulutransit.org/the-honolulu-rail-systems-20th-train-delivered-20240424/" target="_blank" rel="noopener">HART · four-car train capacity</a></li><li><a href="https://hnldoc.ehawaii.gov/hnldoc/document-download?id=21184" target="_blank" rel="noopener">DTS · rail safety plan and station dimensions</a></li></ul></details>`);
    for(const id of openDetails){const element=$(id);if(element)element.open=true;}
  }
  return {
    update(values={}){current={...current,...values};current.report=Object.hasOwn(values,'report')?values.report:Object.hasOwn(values,'result')?values.result?.railService||null:current.report;current.plan=values.plan||current.report?.plan||current.plan;renderControls();renderResults();},
    open(){panel.open=true;panel.querySelector('summary')?.focus({preventScroll:true});panel.scrollIntoView({block:'nearest',behavior:'auto'});}
  };
}
