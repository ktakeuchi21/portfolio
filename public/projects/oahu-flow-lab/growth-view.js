import {POLICIES} from './fare-policy.js?v=5.9.0';
import {NETWORKS,OPTIONS,POPULATION} from './growth-inputs.js?v=5.2.0';
const esc=v=>String(v??'').replace(/[&<>"']/g,k=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[k]));
const num=(v,d=0)=>Number.isFinite(v)?v.toLocaleString('en-US',{maximumFractionDigits:d}):'—';
const pct=v=>num(v*100,1)+'%';
const missing=n=>n>1e-7&&n<1?'&lt;1':num(n);
const signed=(n,d=0)=>n>0?'+'+num(n,d):num(n,d);
const money=x=>(x<0?'−':'')+'$'+(Math.abs(x)>=1e6?num(Math.abs(x)/1e6,2)+'M':num(Math.abs(x)));
const hour=h=>{const m=Math.round(h*60),n=Math.floor(m/60);return (n%12||12)+':'+String(m%60).padStart(2,'0')+(n%24<12?' am':' pm')};
const interval=l=>l.start===null?'No assigned demand':hour(l.start)+' – '+hour(l.end);
const pressure=(v,t)=>v>1+1e-7?'over':v>t/100+1e-7?'watch':'room';
const hues={over:'#bf4427',watch:'#b16a01',room:'#137468'};
const tone=(v,t)=>hues[pressure(v,t)];
const changes=(v,t)=>v>1+1e-7?'Over capacity':v>t/100+1e-7?'Above target':'Within target';
const short=s=>s&&s===s.toUpperCase()?s.toLowerCase().replace(/\b[a-z]/g,x=>x.toUpperCase()):s;
const options=obj=>Object.entries(obj).map(([k,v])=>`<option value="${esc(k)}">${esc(v)}</option>`).join('');
const types={bus:'Bus',rail:'Rail',ferry:'Ferry'};
const names={original:'Full network as drawn, with coordinated buses.',balanced:'All stations retained. Eighteen rail segments follow road or city guideway corridors.',phased:'Revised routes without Windward rail, the Hickam branch or its short ferry.',inland:'Smaller phase without either ferry or their dedicated bus connections.',draft:'Uses the routes, fares, schedule, demand and bus case selected in Transit. Changes here stay in Growth.'};
const patterns={regional:'Regional plan',uniform:'Even growth',west:'More growth in ʻEwa'};
const compareKeys=['original','balanced','phased','inland'];
const marker=(value,target)=>`<b style="color:${tone(value,target)}">${pct(value)}</b>`;
const simpleTable=(cols,rows,cls='')=>`<div class="g-scroll"><table class="${cls}"><thead><tr>${cols.map(c=>'<th scope="col">'+c+'</th>').join('')}</tr></thead><tbody>${rows.map(row=>'<tr>'+row.map((c,i)=>i?'<td>'+c+'</td>':'<th scope="row">'+c+'</th>').join('')+'</tr>').join('')}</tbody></table></div>`;
const methods=`<details class="g-card g-info"><summary>Assumptions & sources</summary>
<div class="g-methods">
<div><h4>Residents and trips</h4><p>The <a target="_blank" rel="noopener" href="https://files.hawaii.gov/dbedt/census/popestimate/2025/subcounty-pop/2025_dbedt_subcounty_highlights.pdf#page=2">July 2025 county estimate</a> is 988,703. The <a target="_blank" rel="noopener" href="https://files.hawaii.gov/dbedt/economic/databook/2024-individual/01/012324.pdf">state’s 2024 projections</a> use an earlier Census vintage. Use their 2030, 2040 and 2050 totals as test cases. Recent population declines could continue. Visitors are excluded.</p><p>Each test scales the design’s one-way daily person trips by population relative to 2025 and travel per resident. The presets start with 60,000 trips across 54 origin–destination markets. Existing transit riders account for 20%, and only switches from driving reduce car trips. Changing vehicles counts as one journey.</p></div>
<div><h4>Where growth happens</h4><p>The <a href="https://oahumpo.org/?wpfb_dl=3630#page=19" target="_blank" rel="noopener">regional plan</a> gives 2022–2050 population changes for eight areas. Flow Lab assigns each origin to an area, interpolates a straight trend from 2022 and applies its change since 2025. It normalizes the resulting origin weights to the same islandwide sample total. Return trips follow the same markets.</p><p>Even growth keeps market shares fixed. The extra ʻEwa test raises its origin weight by 75% by 2050 before rescaling. This is a stress test. Jobs, destinations and new housing sites are held fixed.</p></div>
<div><h4>How crowding is measured</h4><p>Peak weighting raises the share of travel at 6–9 am and 3–7 pm, then rescales the day to keep total trips constant. The model checks each direction and service section, splitting hours at opening and closing times. Load is requested passengers divided by usable capacity before passengers are turned away. Hourly values show the most crowded interval. The line map uses the current service pattern for each test.</p><p>The target is an adjustable planning margin. A value above 100% signals unmet demand. Other trips can lack a connection or fall outside service hours. Scheduled service uses average intervals. At a fixed travel pattern, demand scales linearly until the first service fills. Treat the results as comparisons within this sample. The model holds road speeds fixed. It cannot validate real-world loads or forecast traffic delays.</p></div>
<div><h4>Testing a service change</h4><p>The automated test shortens intervals on services above the target, then rechecks demand, transfers and capacity for up to eight rounds. It retains an improvement without increasing capacity shortfalls. Test floors are 3 minutes for rail or bus and 5 minutes for ferries. A changed interval applies across the entire service window. Trains must pass the designer’s platform and shared-track checks.</p><p>Fleet includes the model’s spare allowance. Annual operating changes use each service’s operating days and exclude vehicle purchase, extra land, staffing constraints, terminal limits and construction. The tested intervals are one possible plan. Other combinations may cost less. Verify with route-level passenger counts, actual peak timetables and fleet availability before committing resources.</p></div>
<div><h4>Land and water</h4><p>The fixed options use the December 2026 route review. A building counts if its footprint is within 10 m of a new rail centerline and linked to a residential-class parcel. This can include garages or apartment buildings. Demolitions are unknown. Wetland and critical habitat figures measure surface overlap. Impacts remain unverified for edited designs.</p><p><a target="_blank" rel="noopener" href="https://services.arcgis.com/tNJpAOha4mODLkXz/arcgis/rest/services/Structures_Facilities/FeatureServer/0">City buildings</a> · <a target="_blank" rel="noopener" href="https://geodata.hawaii.gov/arcgis/rest/services/Terrestrial/MapServer/39">Wetlands</a> · <a target="_blank" rel="noopener" href="https://geodata.hawaii.gov/arcgis/rest/services/Terrestrial/MapServer/25">Critical habitat</a>. The city guideway is a reference beyond <a target="_blank" rel="noopener" href="https://honolulutransit.org/about/the-project/">Civic Center</a>. As in the route review, the simulator applies a 15% allowance to new rail distance, including traced corridors.</p></div>
<div><h4>Reading the scenarios</h4><p>All preset networks use the same weekday trip markets and existing bus and rail reference. The smaller phase keeps the ʻEwa express ferry. The final option also removes the ʻEwa express and both dedicated bus connectors. The road extension is outside these comparisons.</p><p>Each run compares current service with the selected network under the same demand. A design with bus integration turned off uses its own road-only baseline. The fixed comparisons use the original weekday settings. Map outline from USGS and Hawaiʻi Statewide GIS.</p></div></div></details>`;

export function createGrowthView(root,{getDraft=()=>({}),standalone=false,workerURL,geo,shadeURL}={}){
 let ready=false,visible=false,dirty=true,worker=null,version=0,runTimer=null,report,service,focus=null,h=7,zoom=false,mode='all',draft,rows={},cachedInputs,comparing=false,working=false;
 let settings={...OPTIONS},longRun=null,plans={};
 const $=name=>root.querySelector('#g-'+name);
 const listen=(id,fn)=>$(id).addEventListener('click',fn);
 let shore,terrain,observer,redrawFrame,clock=null;
 function stopClock(){
  clearInterval(clock);clock=null;
  if(ready)$('play').textContent='▶ Play hours';
 }
 function toggleClock(){
  if(clock!==null){stopClock();return}
  if(!visible||!focus||dirty)return;
  $('play').textContent='Ⅱ Pause';
  clock=setInterval(()=>{
   if(document.hidden||!visible||!focus||dirty){stopClock();return}
   h=(h+1)%24;updateHour();
  },950);
 }
 function load(){
  const networks={...NETWORKS};if(standalone)delete networks.draft;
  root.innerHTML=`<div class="g-main"><aside class="g-card g-controls">
   <div class="g-between"><h3>Growth scenario</h3><button type="button" class="g-link" id="g-reset">Reset</button></div>
   <label class="g-field">Transit network<select id="g-net">${options(networks)}</select></label><p class="g-note" id="g-description"></p>
   <fieldset><legend>Planning year</legend><div class="g-years">${Object.keys(POPULATION).map(k=>`<button type="button" data-year="${k}">${k}</button>`).join('')}</div></fieldset>
   <label class="g-range"><span>Residents <output id="g-people"></output></span><input type="range" min="800000" max="1500000" step="1" id="g-pop"></label>
   <div class="g-between"><small id="g-base"></small><button type="button" class="g-link" id="g-official">Use projection</button></div>
   <label class="g-field">Where growth occurs<select id="g-pattern">${options(patterns)}</select></label>
   <label class="g-range"><span>Trips per resident <output id="g-tripnum"></output></span><input type="range" min="75" max="150" step="5" id="g-trips"></label>
   <label class="g-range"><span>Peak weighting <output id="g-burst"></output></span><input type="range" min="0" max="60" step="5" id="g-peak"></label>
   <label class="g-range"><span>Load target <output id="g-fraction"></output></span><input type="range" min="70" max="100" step="5" id="g-target"></label>
   <button type="button" class="g-secondary" id="g-stress">Test a busier commute ↗</button>
   <small>Sets travel per resident to +20% and adds 35% peak weighting.</small>
  </aside>
  <div class="g-display"><div class="g-between g-live"><span id="g-status" role="status"></span><button type="button" class="g-link" id="g-export" disabled>Download CSV ↓</button></div>
  <div id="g-summary" class="g-stats"></div>
  <section class="g-card g-atlas">
   <div class="g-atlas-head"><h3>Where demand peaks</h3><div class="g-modes">${Object.entries({all:'All',...types}).map(([k,t])=>`<button type="button" data-mode="${k}">${t}</button>`).join('')}</div></div>
   <div class="g-visual"><div class="g-island"><canvas id="g-canvas" aria-label="Transit links colored by requested passenger load at the chosen hour"></canvas>
   <button type="button" class="g-fit" id="g-fit">Focus route</button>
   <div class="g-key"><span><i></i>Within target</span><span><i></i>Above target</span><span><i></i>Over 100%</span><span><i></i>No load</span></div></div>
   <div class="g-routes"><div class="g-between"><b>Peak by route</b><button type="button" id="g-worst" class="g-link">Busiest</button></div><div id="g-ranking"></div></div></div>
   <div class="g-focus" id="g-focus"></div>
   <div class="g-chart"><div class="g-between"><div class="g-time"><button type="button" class="g-play" id="g-play">▶ Play hours</button><b id="g-clock"></b></div><span id="g-hvalue"></span></div><div id="g-bars"></div><div class="g-ticks"><span>12 am</span><span>6 am</span><span>Noon</span><span>6 pm</span><span>11 pm</span></div></div>
  </section></div></div>
  <div id="g-analysis">
  <section class="g-card g-forecast">
    <div class="g-between"><h3>Will one schedule last through 2050?</h3><div class="g-plan-buttons"><button type="button" class="g-primary" id="g-check">Test all years</button><button type="button" class="g-primary" id="g-strong" hidden>Include extra stress tests</button></div></div>
    <p class="g-note">Compare four years and test a busier commute at 1.2 million residents.</p>
    <div id="g-horizon" aria-live="polite"></div>
  </section>
  <section class="g-card g-service"><div class="g-between"><h3>How often should service run?</h3><button type="button" class="g-primary" id="g-auto">Test more frequent service</button></div><div id="g-advice"></div>
  <div class="g-tune"><label>Service<select id="g-service"></select></label><label>Minutes apart<input id="g-interval" type="number" step="any" min="3" max="120"></label><button type="button" class="g-secondary" id="g-try">Test interval</button><button id="g-undo" type="button" class="g-link">Clear test</button></div>
  <div id="g-trial" aria-live="polite"></div></section>
  <section class="g-card g-options"><div class="g-between"><h3>Compare routes under this demand</h3><button class="g-link" id="g-compare" type="button">Run comparison →</button></div><p class="g-note">60,000 weekday trips per network. Land impacts cover new rail only.</p><div id="g-comparison"></div></section>
  <div class="g-pair"><section class="g-card"><h3>Where trips start</h3><p class="g-note">Both directions by home area.</p><div id="g-areas"></div></section>
  <section class="g-card"><h3>Does everyone have a ride?</h3><div id="g-coverage"></div></section></div></div>${methods}`;
  ready=true;
  root.addEventListener('click',event=>{
   const b=event.target.closest('button');if(!b)return;
   const {year,mode:nextMode,line,hr,preset}=b.dataset;
   if(year){settings.year=Number(year);settings.population=POPULATION[year];sync();schedule()}
   if(nextMode){mode=nextMode;choose('',true)}
   if(line!==undefined&&report)choose(report.model.lines[Number(line)]?.id);
   if(hr!==undefined&&report){stopClock();h=+hr;updateHour()}
   if(preset){settings.network=preset;sync();schedule();root.scrollIntoView({block:'start'})}
  });
  for(const [id,k]of Object.entries({pop:'population',trips:'trips',peak:'peak',target:'target'})){
   $(id).oninput=()=>{settings[k]=Number($(id).value);sync();schedule(195)};
  }
  $('net').onchange=()=>{settings.network=$('net').value;sync();schedule()};
  $('pattern').onchange=()=>{settings.pattern=$('pattern').value;sync();schedule()};
  listen('official',()=>{settings.population=POPULATION[settings.year];sync();schedule()});
  listen('stress',()=>{settings.trips=120;settings.peak=35;sync();schedule()});
  listen('reset',()=>{settings={...OPTIONS};mode='all';zoom=false;sync();schedule()});
  listen('play',toggleClock);
  listen('fit',()=>{zoom=!zoom;updateHour()});
  listen('worst',()=>choose('',true));
  listen('compare',()=>{if(!report||working)return;rows={};compareMore()});
  function testYears(expanded){
   if(!report||working||!report.model.valid)return;
   if(plans[expanded]){longRun=plans[expanded];showYears();return}
   setBusy(true);$('horizon').innerHTML='<div class="g-running" role="status">Comparing years and retesting route choices, capacity and service costs…</div>';
   worker.postMessage({id:version,kind:'scale',expanded});
  }
  listen('check',()=>testYears(false));
  listen('strong',()=>testYears(true));
  listen('auto',()=>test(null));
  listen('undo',()=>{if(!report)return;service=null;trialView()});
  $('service').onchange=()=>intervalDefault();
  listen('try',()=>{
   const s=$('interval');if(!s.reportValidity())return;
   test({[$('service').value]:Number(s.value)});
  });
  listen('export',download);
  $('canvas').onclick=mapSelect;
  observer=new ResizeObserver(draw);observer.observe($('canvas').parentElement);
  terrain=new Image();terrain.onload=draw;terrain.src=shadeURL||new URL('data/island-shade.webp',import.meta.url).href;
  if(geo)shore=geo;
  else fetch(new URL('data/geography.geojson',import.meta.url)).then(r=>r.json()).then(v=>{shore=v;draw()}).catch(()=>{});
  sync();
 }
 function sync(){
  const o=settings,official=o.population===POPULATION[o.year];
  $('net').value=o.network;$('pattern').value=o.pattern;$('description').textContent=names[o.network];
  root.querySelectorAll('[data-year]').forEach(b=>b.setAttribute('aria-pressed',String(+b.dataset.year===o.year)));
  for(const [id,v]of Object.entries({pop:o.population,trips:o.trips,peak:o.peak,target:o.target}))$(id).value=v;
  $('people').value=num(o.population);$('tripnum').value=o.trips===100?'Unchanged':signed(o.trips-100)+'%';
  $('burst').value=signed(o.peak)+'%';$('fraction').value=o.target+'%';
  $('base').textContent=(!official?'Custom':o.year===2025?'Census estimate':'DBEDT projection')+' · '+signed(100*(o.population/POPULATION[2025]-1),1)+'% vs 2025';
  $('official').hidden=official;$('official').textContent=o.year===2025?'Use estimate':'Use projection';
  $('pop').setAttribute('aria-valuetext',num(o.population)+' residents');
 }
 function setBusy(b){
  working=b;
  for(const id of ['auto','try','undo','export','compare','check','strong'])$(id).disabled=b;
  if(report&&!b){
   $('auto').disabled=!report.model.valid||report.model.worst<=settings.target/100;
   $('try').disabled=!report.model.valid||!$('service').value;
   $('compare').disabled=comparing;$('check').disabled=!report.model.valid||!report.model.worst;$('export').disabled=comparing;
  }
  $('undo').hidden=!service;
 }
 function schedule(ms=0){
  stopClock();dirty=true;clearTimeout(runTimer);
  if(!visible||!ready){
   if(working||comparing){version++;worker?.terminate();worker=null;working=false;comparing=false}
   return;
  }
  const restart=working||comparing;
  if(restart&&worker){worker.terminate();worker=null}
  const id=++version;
  comparing=false;service=null;rows={};longRun=null;plans={};$('horizon').innerHTML='';$('check').hidden=false;$('check').textContent='Test all years';$('strong').hidden=true;
  setBusy(true);root.setAttribute('aria-busy','true');
  $('status').textContent='Testing travel demand and available service…';
  $('analysis').hidden=true;
  runTimer=setTimeout(()=>{
   if(!visible)return;
   draft=settings.network==='draft'?getDraft():{};
   cachedInputs={...settings};
   if(!worker){
    worker=new Worker(workerURL||new URL('growth-worker.js?v=5.9.0',import.meta.url),{type:standalone?'classic':'module'});
    worker.onmessage=e=>receive(e.data);
    worker.onerror=()=>failure('The network model could not load. Reload the page to retry.');
   }
   worker.postMessage({kind:'run',id,settings:cachedInputs,draft});
  },ms);
 }
 function failure(message){
  root.removeAttribute('aria-busy');$('status').textContent=message;setBusy(false);$('export').disabled=true;
  $('analysis').hidden=true;$('summary').innerHTML='';root.querySelector('.g-atlas').hidden=true;
  worker?.terminate();worker=null;report=null;dirty=true;comparing=false;
 }
 function receive(data){
  if(data.id!==version)return;
  if(data.kind==='error'){
   if(data.scope==='scale'||data.scope==='service'){
    $(data.scope==='scale'?'horizon':'trial').textContent=data.message;setBusy(false);
   }else failure(data.message);
   return;
  }
  if(data.kind==='run'){
   report=data.report;dirty=false;root.removeAttribute('aria-busy');$('analysis').hidden=false;root.querySelector('.g-atlas').hidden=false;
   render();setBusy(false);
   if(settings.network!=='draft')compareMore();
  }else if(data.kind==='scale'){longRun=data.analysis;if(longRun.rows)plans[longRun.expanded]=longRun;showYears();setBusy(false)}
  else if(data.kind==='service'){service=data.reply;trialView();setBusy(false)}
  else if(data.kind==='compare'){rows[data.network]=data.summary;compareMore()}
 }
 function compareMore(){
  if(settings.network!=='draft'){
   let m=report.model;rows[settings.network]={cars:report.current.cars-m.cars,peak:m.worst,denied:m.denied,impact:report.impact,first:m.lines[0]?.name,riders:m.riders};
  }
  const k=compareKeys.find(key=>!rows[key]);
  comparing=!!k;$('compare').disabled=working||comparing;$('export').disabled=working||comparing;
  $('compare').textContent=comparing?'Comparing…':k?'Run comparison →':'Run again';
  $('compare').hidden=!k;
  $('comparison').innerHTML=simpleTable(['Weekday network','Peak load','Trips over capacity','Fewer car trips','Buildings¹','Wetlands'],compareKeys.map(id=>{
   const a=rows[id];
   return [`<button class="g-link" data-preset="${id}" type="button">${esc(NETWORKS[id])}${id===settings.network?' ✓':''}</button>`,...(a?[marker(a.peak,settings.target),missing(a.denied),num(a.cars),num(a.impact.res),num(a.impact.wet)+' m']:Array(5).fill('…'))];
  }))+`<p class="g-note">¹ Buildings on residential-class parcels within 10 m. Counts flag possible conflicts. The comparison uses the original service intervals.</p>`;
  if(k)worker.postMessage({id:version,kind:'compare',settings:{...cachedInputs,network:k}});
 }
 function render(){
  const {model:m,current:c,amount,groups,baseline,settings:o,impact,peakShare,context}=report;
  $('status').textContent=`${o.year} · ${context} · ${POLICIES[draft.farePlan?.policy]||POLICIES.holo} · ${num(amount)} sample trips / day`;
  const status=m.valid?changes(m.worst,o.target):'Design needs review';
  const stat=(title,n,sub)=>`<div><small>${title}</small><strong>${n}</strong><span>${sub}</span></div>`;
  $('summary').innerHTML=stat('Highest load',m.valid?marker(m.worst,o.target):'—',status)+stat('Capacity gap',m.valid?missing(m.denied):'—','Unserved trips / day')+stat('Car trips avoided',m.valid?num(c.cars-m.cars):'—','vs '+(c.lines.length?'existing service':'driving only'))+stat('Transit journeys',m.valid?num(m.riders):'—','Transfers counted once');
  const ewa=groups[0];
  $('areas').innerHTML=`<p class="g-note">${o.pattern==='regional'?'Regional weights include the plan’s 42% growth in ʻEwa from 2022 to 2050.':o.pattern==='west'?'ʻEwa origins receive extra weight as the horizon advances.':'Each origin keeps its 2025 share.'} ${num(ewa.future)} trips in the ${o.year} sample start in the ʻEwa area.</p>`+
   simpleTable(['Home area','Base',String(o.year)+' test','Change'],groups.map(a=>[esc(a.name),num(a.base),num(a.future),a.base?signed((a.future/a.base-1)*100,1)+'%':'—']));
  const countRows=[['People switching from cars',num(m.switches)],['Sample trips at peak times',pct(peakShare)],['Existing rider trips unserved',num(m.unservedExisting)],['Potential driver switches lost outside service hours',num(m.closed)],['Capacity shortfall',missing(m.denied)]];
  $('coverage').innerHTML=`<p class="g-note">Some trips have multiple gaps.</p>${simpleTable(['Daily measure','Sample'],countRows)}<p class="g-note">Baseline of ${num(baseline)} one-way person trips. This sample covers part of Oʻahu.</p>`+(impact?`<p class="g-note">New rail · ${num(impact.res)} residential buildings within 10 m, ${num(impact.near)} within 100 m and ${num(impact.critical)} m of critical habitat. ${standalone?'':'<a href="#impact">Review route impacts →</a>'}</p>`:'');
  mode='all';zoom=false;choose('',true);
  const first=m.lines[0];
  const offline=!m.valid?m.blocked.join(' ')||'No operating routes. Check enabled lines and hours.':'';
  $('advice').innerHTML=offline?`<p class="g-alert">${esc(offline)}</p>`:m.worst<=0?'<p class="g-alert">No trips were assigned to transit. Check the travel demand, coverage and operating hours before sizing service.</p>':m.worst>o.target/100?`<p><strong>${esc(first.name)}</strong> is the first service to check. At the busiest point, requests reach ${num(first.demand)} passengers per hour against ${num(first.capacity)} usable spaces. Test shorter intervals across the network or try one service below.</p>`:`<p>All modeled services stay within the ${o.target}% target. With this geographic mix, frequencies and time profile, the first section fills at about <strong>${m.worst?num(amount/m.worst):'an unknown number of'} trips per day</strong> in the sample. Try a busier commute to see how the margin changes.</p>`;
  const lines=m.lines.filter(l=>l.headway>(l.mode==='ferry'?5:3));
  $('service').innerHTML=lines.map(l=>`<option value="${esc(l.id)}">${esc(l.name)} · ${num(l.headway,1)} min</option>`).join('');
  $('auto').hidden=m.worst<=o.target/100||!m.valid;root.querySelector('.g-tune').hidden=!lines.length||!m.valid;
  intervalDefault();trialView();
  $('comparison').innerHTML='';$('compare').hidden=false;$('compare').textContent='Run comparison →';
 }
 function showYears(){
  const {rows:years,lines,achieved,op,target,warning}=longRun;
  const alert=warning?`<p class="g-alert">${esc(warning)}</p>`:'';
  if(!years){$('horizon').innerHTML=alert;return}
  const {sensitivity,expanded,access}=longRun;
  $('check').hidden=!expanded;
  $('check').textContent=expanded?'Show first plan':'Test all years';
  $('strong').hidden=expanded;
  $('strong').textContent=plans[true]?'Show expanded plan':'Include extra stress tests';
  const max=runs=>Math.max(...runs);
  const before=max(years.map(r=>r.peak)),after=max(years.map(r=>r.after));
  const fleet=Object.keys(types).map(mode=>{
   const n=lines.reduce((total,l)=>total+(l.mode===mode?l.added:0),0);
   if(!n)return '';
   const label=n===1?{bus:'bus',rail:'train',ferry:'vessel'}:{bus:'buses',rail:'trains',ferry:'vessels'};
   return signed(n)+' '+label[mode];
  }).filter(Boolean).join(' · ');
  const headline=achieved?`${lines.length?'One schedule meets':'Original intervals meet'} the ${target}% target in ${years.length} ${expanded?'combined':'initial'} tests`:`Some loads still exceed the ${target}% target`;
  const cases=simpleTable(['Demand case','Daily trips','Busiest service','Peak load','Rail peak','Revised peak','Revised gap¹'],years.map(r=>[esc(r.name),num(r.trips),esc(r.first),marker(r.peak,target),r.rail===null?'—':marker(r.rail,target),marker(r.after,target),missing(r.afterDenied)]));
  const beyond=sensitivity.filter(r=>r.after>target/100+1e-7);
  const extra=sensitivity.length?`<div class="g-extra"><h4>${beyond.length?`The same schedule exceeds ${target}% in ${beyond.length} extra ${beyond.length===1?'test':'tests'}`:'The schedule also meets the target in these extra tests'}</h4>
   <p class="g-note">1.2 million exceeds the state projection. Choose “${$('strong').textContent}” to include this case.</p>
   ${simpleTable(['Extra stress test','Daily trips','Revised busiest service','Revised peak','Revised gap¹'],sensitivity.map(r=>[esc(r.name),num(r.trips),esc(r.afterFirst),marker(r.after,target),missing(r.afterDenied)]))}</div>`:'';
  const normal=years.find(r=>r.name==='2050');
  const coverage=normal&&normal.afterUnserved>0?`For 2050, the model still leaves ${num(normal.afterUnserved)} existing rider trips unserved after accounting for walking distance, coverage and hours.`:'';
  const losses=access.filter(a=>a.change>=.5).sort((a,b)=>b.change-a.change);
  const local=access.length?`<div class="g-local"><h4>Where are the remaining gaps in 2050?</h4>
   <p>${normal.afterUnserved<.5?'The model covers every sampled trip by existing riders.':`${esc(access[0].name)} has the most existing rider trips without a usable connection (${num(access[0].after)} of ${num(access[0].demand)}).`}
   ${losses.length?`The largest increases in unserved trips compared with existing service are in ${losses.slice(0,3).map(a=>esc(a.name)+' (+'+num(a.change)+')').join(', ')}.`:'No home area loses a full trip compared with existing service.'}</p>
   <details><summary>Compare unserved trips by home area</summary>
    <p class="g-note">Standard 2050 case. Each column uses the same existing riders. Unserved trips include hours, walking distance, missing connections and crowding. A positive change means a larger gap.</p>
    ${simpleTable(['Home area','Rider trips','Existing service','Original intervals','Revised intervals','Change vs existing'],access.map(a=>[esc(a.name),num(a.demand),num(a.current),num(a.before),num(a.after),`<b style="color:${a.change>=.5?'#a04121':'#254e43'}">${signed(Math.round(a.change))}</b>`]))}
   </details></div>`:'';
  const difference=expanded&&plans[false]?`<p class="g-note">${signed(lines.reduce((n,l)=>n+l.added,0)-plans[false].lines.reduce((n,l)=>n+l.added,0))} vehicles and ${money(op-plans[false].op)} per year relative to the first plan.</p>`:'';
  const plan=lines.length?simpleTable(['Common service plan','Mode','Original interval','Revised interval','Extra vehicles'],lines.map(l=>[esc(l.name),types[l.mode],num(l.before,1)+' min',num(l.after,1)+' min',signed(l.added)])):'';
  $('horizon').innerHTML=`<div class="g-trial"><h4>${headline}</h4>
   <p>Highest load ${marker(before,target)} → ${marker(after,target)} · ${fleet||'Same fleet'} · ${op>0?'+':''}${money(op)} / year</p>${difference}${alert}</div>
   ${cases}<p class="g-note">¹ Daily trips unserved due to crowding after the change. ${coverage} A busier commute adds 20% more travel per resident and raises peak weighting by 35%. The 1.2 million case uses regional growth.</p>
   ${extra}${plan}${lines.length?'<p class="g-note">The test changes average intervals for the full operating day. Vehicle totals include spares. The map and individual service tests start from the original schedule.</p>':''}${local}`;
 }
 function intervalDefault(){
  const l=report.model.lines.find(l=>l.id===$('service').value);if(!l)return;
  const inp=$('interval');inp.required=true;inp.min=l.mode==='ferry'?5:3;
  inp.max=Math.min(l.mode==='rail'?30:l.mode==='bus'?60:120,l.headway-.001);
  inp.value=Math.max(+inp.min,Math.min(+inp.max,Math.floor(l.headway*.75)));
 }
 function test(manual){
  if(working||!report)return;setBusy(true);$('trial').textContent='Rechecking transfers, loads and fleet needs…';
  worker.postMessage({id:version,kind:'service',manual});
 }
 function trialView(){
  $('undo').hidden=!service;
  if(!service){$('trial').innerHTML='';return}
  const {changes:proposals,warnings,trial:t}=service,initial=report.model;
  const alert=warnings.map(text=>`<p class="g-alert">${esc(text)}</p>`).join('');
  if(!t){$('trial').innerHTML=alert;return}
  const delta=t.cost-initial.cost;
  const fleet=Object.keys(types).filter(k=>t.fleet[k]!==initial.fleet[k]).map(k=>signed(t.fleet[k]-initial.fleet[k])+' '+({bus:'buses',rail:'trains',ferry:'vessels'}[k])).join(' · ');
  $('trial').innerHTML=`<div class="g-trial"><h4>${t.worst>initial.worst+1e-7||t.denied>initial.denied+.01?'Crowding increased after riders changed routes':t.worst<=settings.target/100+1e-7?'Within the load target':'Service test results'}</h4>
  <p>Peak load ${pct(initial.worst)} → <strong>${pct(t.worst)}</strong> · Trips over capacity ${missing(initial.denied)} → <strong>${missing(t.denied)}</strong> · ${fleet||'Same fleet'} · ${delta>0?'+':''}${money(delta)} / year</p>
  ${proposals.length?simpleTable(['Adjusted service','Before','Test','New peak','Extra vehicles'],proposals.map(l=>[esc(l.name),num(l.before,1)+' min',num(l.after,1)+' min',marker(l.ratio,settings.target),signed(l.vehicles)])):''}
  ${alert}<p class="g-note">${esc(t.lines[0]?.name)} has the highest load after the test. Operating cost covers the full service window. The map and saved designs keep the original intervals.</p></div>`;
 }

 let targets=[];
 function choose(id='',reset=false){
  stopClock();
  const lines=report?.model.lines||[],shown=lines.filter(l=>mode==='all'||l.mode===mode);
  focus=shown.find(l=>l.id===id)||shown[0]||null;
  h=focus&&focus.start!==null?Math.floor(focus.start):7;
  if(reset)zoom=false;
  root.querySelectorAll('[data-mode]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.mode===mode)));
  const keepFocus=$('ranking').contains(document.activeElement);
  $('ranking').innerHTML=shown.length?shown.map(l=>`<button data-line="${lines.indexOf(l)}" type="button" aria-pressed="${l===focus}"><span>${esc(l.name)}</span>${marker(l.ratio,settings.target)}<i><em style="background:${tone(l.ratio,settings.target)};width:${Math.min(l.ratio*100,100)}%"></em></i></button>`).join(''):'<p class="g-note">No active routes for this mode.</p>';
  const selected=$('ranking').querySelector('[aria-pressed="true"]');
  if(keepFocus)selected?.focus({preventScroll:true});
  if(selected&&!keepFocus)$('ranking').scrollTop=selected.offsetTop-$('ranking').offsetTop;
  $('focus').innerHTML=focus?`<div><strong>${esc(focus.name)}</strong><span>${focus.start===null?'No assigned demand':esc(short(focus.from))+' → '+esc(short(focus.to))}</span></div><div><strong>${marker(focus.ratio,settings.target)} peak</strong><span>${interval(focus)} HST</span></div>`:'';
  $('bars').innerHTML=focus?focus.hours.map((v,i)=>`<button type="button" data-hr="${i}" title="${hour(i)} · ${pct(v)}" aria-label="${hour(i)} · ${pct(v)} load"><i style="height:${Math.max(3,100*v/Math.max(1,focus.ratio))}%;background:${v?tone(v,settings.target):'#c8d7ce'}"></i></button>`).join(''):'';
  root.querySelector('.g-chart').hidden=!focus;$('fit').hidden=!focus;
  if(focus&&$('service').querySelector('option')&&Array.from($('service').options).some(o=>o.value===focus.id)){
   $('service').value=focus.id;intervalDefault();
  }
  updateHour();
 }
 function updateHour(){
  $('clock').textContent=hour(h)+' HST';
  const load=focus?.hours[h]||0;
  $('hvalue').textContent=focus?short(focus.name)+' · '+pct(load)+' load':'';
  root.querySelectorAll('[data-hr]').forEach(b=>b.setAttribute('aria-pressed',String(+b.dataset.hr===h)));
  $('fit').textContent=zoom?'Show island':'Focus route';draw();
 }
 function draw(){
  cancelAnimationFrame(redrawFrame);redrawFrame=requestAnimationFrame(paint);
 }
 function paint(){
  if(!visible||!ready||!report)return;
  const canvas=$('canvas'),ctx=canvas.getContext('2d'),w=canvas.offsetWidth,height=canvas.offsetHeight;
  if(!w||!height)return;
  const dpr=Math.min(2,window.devicePixelRatio||1);
  canvas.width=Math.round(w*dpr);canvas.height=Math.round(height*dpr);ctx.scale(dpr,dpr);
  const xy=([lon,lat])=>[(lon+158.30)*103.6,(21.74-lat)*111.2];
  let x=35.22,y=28.9,dx=68,dy=53;
  if(zoom&&focus?.path.length){
   const pts=focus.path.flat().map(xy),xs=pts.map(p=>p[0]),ys=pts.map(p=>p[1]);
   const x2=Math.max(...xs),y2=Math.max(...ys),x1=Math.min(...xs),y1=Math.min(...ys);
   x=(x1+x2)/2;y=(y1+y2)/2;dx=Math.max(3,(x2-x1)*1.18);dy=Math.max(3,(y2-y1)*1.25);
  }
  const scale=Math.min((w-18)/dx,(height-47)/dy),ox=w/2-scale*x,oy=(height-23)/2-scale*y;
  const project=ll=>{const [a,b]=xy(ll);return [a*scale+ox,b*scale+oy]};
  function path(points){
   const p=new Path2D();points.forEach((pt,i)=>i?p.lineTo(...project(pt)):p.moveTo(...project(pt)));return p;
  }
  ctx.lineCap='round';ctx.lineJoin='round';ctx.fillStyle='#d9ebed';ctx.fillRect(0,0,w,height);
  if(shore){
   const island=new Path2D();
   for(const {geometry:g} of shore.features){
    for(const poly of g.type==='Polygon'?[g.coordinates]:g.coordinates)for(const ring of poly)island.addPath(path(ring));
   }
   ctx.fillStyle='#f1f2e7';ctx.fill(island,'evenodd');
   ctx.save();ctx.clip(island,'evenodd');
   if(terrain.complete&&terrain.naturalWidth){
    ctx.globalAlpha=zoom?.15:.28;ctx.drawImage(terrain,ox,oy,.68*103.6*scale,.52*111.2*scale);
   }
   ctx.restore();ctx.strokeStyle='#96b9b8';ctx.lineWidth=1;ctx.stroke(island);
  }
  targets=[];
  const routes=report.model.lines.filter(l=>mode==='all'||l.mode===mode);
  const layers=routes.flatMap(l=>l.path.map((leg,i)=>({l,leg,load:l.sections?.[i]?.[h]||0}))).sort((a,b)=>Number(a.l===focus)-Number(b.l===focus)||a.load-b.load);
  for(const {l,leg,load}of layers){
   const p=path(leg),hi=l===focus;
   targets.push({p,id:l.id});
   ctx.save();ctx.lineWidth=hi?6:3.4;ctx.strokeStyle='#fffc';ctx.stroke(p);
   if(l.mode==='ferry')ctx.setLineDash([4,4]);
   ctx.strokeStyle=load?tone(load,settings.target):'#849b9a';ctx.lineWidth=hi?3.6:1.95;ctx.globalAlpha=hi?1:.78;ctx.stroke(p);ctx.restore();
  }
  if(focus)for(const ll of [focus.path[0][0],focus.path.at(-1).at(-1)]){
   ctx.beginPath();ctx.arc(...project(ll),3.8,0,2*Math.PI);ctx.fillStyle='#fff';ctx.fill();ctx.strokeStyle='#254d47';ctx.lineWidth=1.9;ctx.stroke();
  }
  const boxes=[[w-120,0,w,51],[0,height-42,w,height]];
  const cities=[['Haleʻiwa',-158.1,21.595],['Kapolei',-158.08,21.324],['Honolulu',-157.852,21.295],['Kailua',-157.738,21.405],['Mākaha',-158.216,21.477],['Mililani',-158.014,21.459],['Kahuku',-157.94,21.68],['Kāneʻohe',-157.8,21.417],['Hawaiʻi Kai',-157.7,21.293],['Waiʻanae',-158.206,21.423],['Wahiawā',-158.02,21.509],['Pearl City',-157.97,21.391],['ʻEwa',-158.002,21.31]];
  ctx.font='600 11px system-ui,sans-serif';ctx.textAlign='center';
  for(const [name,lon,lat]of cities){
   const [px,py]=project([lon,lat]),m=ctx.measureText(name).width/2+3;
   if(px-m<3||px+m>w-2||py<16||py>height-31||boxes.some(([a,b,c,d])=>a<px+m&&c>px-m&&b<py+5&&d>py-13))continue;
   ctx.strokeStyle='#fbfcf6f0';ctx.lineWidth=3;ctx.strokeText(name,px,py);ctx.fillStyle='#294e49';ctx.fillText(name,px,py);boxes.push([px-m,py-13,px+m,py+5]);
  }
 }
 function mapSelect(e){
  const canvas=$('canvas'),ctx=canvas.getContext('2d'),box=canvas.getBoundingClientRect();
  ctx.save();ctx.setTransform(1,0,0,1,0,0);ctx.lineWidth=11;
  const match=[...targets].reverse().find(t=>ctx.isPointInStroke(t.p,e.clientX-box.x,e.clientY-box.y));
  ctx.restore();if(match)choose(match.id);
 }
 function download(){
  if(!report||working)return;
  const {amount,settings:s,baseline,context,model:m,current:c}=report;
  const values=[['Horizon',s.year],['Honolulu residents',s.population],['Network',NETWORKS[s.network]],['Service basis',context],['Fares',POLICIES[draft.farePlan?.policy]||POLICIES.holo],['Population distribution',patterns[s.pattern]],['Trips per resident index (100 = base)',s.trips],['Peak weighting percent',s.peak],['Target load percent',s.target],['Baseline sample person trips',baseline],['Modeled sample person trips',amount],['Reference car trips',c.cars],['Design car trips',m.cars],['Sample car trips avoided',c.cars-m.cars],['Unserved for capacity',m.denied],['Unserved existing rider journeys (all reasons)',m.unservedExisting],['Potential driver switches lost outside service hours',m.closed],['Unique transit journeys',m.riders],['Model checks',m.blocked.join(' ')|| (m.valid?'Operable in model':'No active service')],[],['Route','Mode','Peak start HST','Peak end HST','From','To','Highest load %','Requested / h','Capacity / h','Fleet','Interval min',...Array.from({length:24},(_,h)=>hour(h)+' load %')]];
  for(const l of m.lines)values.push([l.name,l.mode,l.start===null?'':hour(l.start),l.end===null?'':hour(l.end),l.start===null?'':l.from,l.start===null?'':l.to,l.ratio*100,l.demand,l.capacity,l.vehicles,l.headway,...l.hours.map(q=>q*100)]);
  values.push([],['Home market','Base person trips','Test person trips'],...report.groups.map(q=>[q.name,q.base,q.future]));
  if(Object.keys(rows).length){
   values.push([],['Reference design','Peak %','Over capacity','Fewer car trips','Buildings on residential parcels within 10 m','Wetlands m'],...Object.entries(rows).map(([k,r])=>[NETWORKS[k],r.peak*100,r.denied,r.cars,r.impact.res,r.impact.wet]));
  }
  if(service?.trial){const t=service.trial;
   values.push([],['Service test peak %',t.worst*100],['Service test capacity shortfall',t.denied],['Annual operating cost change USD',t.cost-m.cost],['Service','Original min','Test min','Extra vehicles','Revised peak %'],...service.changes.map(l=>[l.name,l.before,l.after,l.vehicles,100*l.ratio]));
  }
  if(longRun?.rows){
   values.push([],['Multi-year plan',longRun.expanded?'Expanded':'Core'],['Multi-year target met for cases used to size service',longRun.achieved?'Yes':'No'],['Multi-year annual operating cost change USD',longRun.op],['Test','Used to set schedule','Residents','Origin weights','Trips per resident index','Extra peak weighting %','Daily sample','Busiest route','Peak %','Rail peak %','Capacity gap','Revised busiest route','Revised peak %','Revised capacity gap','Revised car trips','Revised existing rider trips unserved (all reasons)'],
    ...[...longRun.rows,...longRun.sensitivity].map(r=>[r.name,longRun.rows.includes(r)?'Yes':'No',r.options.population,r.options.pattern,r.options.trips,r.options.peak,r.trips,r.first,100*r.peak,r.rail===null?'':100*r.rail,r.denied,r.afterFirst,100*r.after,r.afterDenied,r.afterCarTrips,r.afterUnserved]),
    [],['Common service plan','Mode','Original interval min','Revised interval min','Extra vehicles'],...longRun.lines.map(l=>[l.name,l.mode,l.before,l.after,l.added]));
   if(longRun.access.length)values.push([],['2050 home area','Existing rider demand','Trips unserved under existing service','Trips unserved with original intervals','Trips unserved with revised intervals','Change vs existing service'],...longRun.access.map(a=>[a.name,a.demand,a.current,a.before,a.after,a.change]));
  }
  const encode=v=>typeof v==='number'?Number(v.toFixed(4)):'"'+String(v).replace(/^\s*[=+\-@]/,"'$&").replaceAll('"','""')+'"';
  const data=values.map(row=>row.map(encode).join(',')).join('\r\n');
  const u=URL.createObjectURL(new Blob(['\ufeff',data],{type:'text/csv;charset=utf-8'})),a=document.createElement('a');
  a.href=u;a.download=`Oahu-growth-${s.year}-${s.network}.csv`;a.click();setTimeout(()=>URL.revokeObjectURL(u),5000);
 }
 return {
  setVisible(value){
   visible=value;
   if(!visible){stopClock();return}
   if(!ready)load();
   if(dirty)schedule();else draw();
  },
  invalidateDraft(){if(settings.network==='draft')schedule(160)},
  destroy(){stopClock();clearTimeout(runTimer);cancelAnimationFrame(redrawFrame);observer?.disconnect();worker?.terminate()}
 };
}
