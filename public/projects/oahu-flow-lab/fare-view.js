import {RIDERS,POLICIES,normalizeFare,policyFor} from './fare-policy.js?v=5.9.0';
import {NETWORKS,POPULATION} from './growth-inputs.js?v=5.2.0';
import {householdQuote,fareCsv} from './fare-study.js?v=5.9.0';

const esc=v=>String(v??'').replace(/[&<>"']/g,k=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[k]));
const fmt=(n,d=0)=>n==null||!Number.isFinite(n)?'—':n.toLocaleString('en-US',{minimumFractionDigits:d,maximumFractionDigits:d});
const sign=n=>n<0?'−':n>0?'+':'';
const delta=n=>n==null?'—':sign(Math.round(n))+fmt(Math.abs(n));
const pct=(n,d=1)=>n==null?'—':fmt(n*100,d)+'%';
const cash=(n,plus=false,full=false)=>{
 if(n==null||!Number.isFinite(n))return '—';
 const a=Math.abs(n),[factor,symbol]=full?[1,'']:a>=1e9?[1e9,'B']:a>=1e6?[1e6,'M']:a>=10000?[1e3,'k']:[1,''];
 return (Math.round(a*100)?n<0?'−':plus?'+':'':'')+'$'+fmt(a/factor,symbol?(a/factor<100?2:1):full||a<100?2:0)+symbol;
};
const line=(label,value,em=false)=>`<div class="f-item${em?' f-sum':''}"><span>${label}</span><b>${value}</b></div>`;
const options=(values,sel)=>Object.entries(values).map(([id,label])=>`<option value="${esc(id)}"${String(sel)===id?' selected':''}>${esc(label)}</option>`).join('');
const choice=(id,label,values,value)=>`<label>${label}<select id="f-${id}">${options(values,value)}</select></label>`;
const field=(id,label,value,min,max,step=1)=>`<label>${label}<input type="number" id="f-${id}" value="${value}" min="${min}" max="${max}" step="${step}"></label>`;
const cards=Object.fromEntries(Object.entries(RIDERS).map(([id,r])=>[id,r[0]]));
const title=(kicker,text)=>`<div class="f-kicker">${kicker}</div><h3>${text}</h3>`;
const note=text=>`<p class="g-note">${text}</p>`;
const fareDetail=(label,text)=>`<details class="f-detail"><summary>${label}</summary>${note(text)}</details>`;
const explain={
 holo:'A $3 adult tap starts a two-hour pass. Adult fares cap at $7.50 per service day and $90 per month. Proposed ferries share the pass in this benchmark.',
 free:'Every bus, train and ferry ride costs $0. Test extra service costs and collection savings under Demand &amp; funding.',
 premium:'Charge one rail supplement per transfer window on the chosen service and a fee on each ferry boarding. Timetables stay the same.',
 distance:'Charge once per window plus distance traveled across connecting legs. The regular HOLO caps still apply.',
 zones:'The base covers the first distance band. Each additional band adds a charge. A transfer keeps the distance meter running.',
 resident:'Scale the fare and caps by cardholder residency. A visitor rate of 150% means 1.5 times the standard price.',
 custom:'Set the adult price and caps. Eligible reduced fares and caps scale proportionally. A $0 cap means no base charge.'
};
const metric=(label,value,hint)=>`<div><span>${label}</span><strong>${value}</strong><small>${hint}</small></div>`;
function hourly(row,ref){
 const max=Math.max(1,...[row,ref].flatMap(x=>x.hours.map(h=>h.trips)));
 const label=(a,h)=>`${h}:00 · HOLO ${fmt(ref.hours[h].trips)} · selected ${fmt(a.trips)} transit journeys · ${fmt(a.cars)} car trips`;
 return `<div class="f-bars" role="img" aria-label="Hourly transit trips, from midnight to 11 pm">${row.hours.map((a,h)=>`<div title="${label(a,h)}"><i style="height:${100*ref.hours[h].trips/max}%"></i><b style="height:${100*a.trips/max}%"></b>${h%4?'':`<span>${['12a','4a','8a','12p','4p','8p'][h/4]}</span>`}</div>`).join('')}</div>
 <details class="f-detail"><summary>Hourly counts</summary><div class="f-scroll"><table><thead><tr><th>Hour</th><th>HOLO rides</th><th>Rides</th><th>HOLO cars</th><th>Cars</th><th>Over capacity</th></tr></thead><tbody>${row.hours.map((a,h)=>`<tr><th>${h}:00</th>${[ref.hours[h].trips,a.trips,ref.hours[h].cars,a.cars,a.missed].map(n=>`<td>${fmt(n)}</td>`).join('')}</tr>`).join('')}</tbody></table></div></details>`;
}

export function createFareView(root,{getDraft=()=>({}),apply,standalone=false,workerURL}={}){
 const $=id=>root.querySelector('#f-'+id);
 let visible=false,dirty=true,timer,worker,token=0,report=null;
 const initial=()=>normalizeFare(getDraft().farePlan||{policy:'free'});
 let o=initial(),network=standalone?'original':'draft',year=2025;
 const home={route:'',card:'adult',commutes:20,parking:0,people:1};
 const num=(id,label,min,max,step=1)=>field(id,label,o[id],min,max,step);
 const networks=Object.fromEntries(Object.entries({today:'Today’s routes',...NETWORKS}).filter(([id])=>!standalone||id!=='draft'));
 function mount(){
  root.innerHTML=`<div class="f-grid">
   <aside class="g-card f-controls">
    ${title('Pricing','Test a fare')}
    ${choice('network','Network',networks,network)}
    ${choice('year','Demand year',Object.fromEntries(Object.entries(POPULATION).map(([y,p])=>[y,y+' · '+fmt(p)+' residents'])),year)}
    ${choice('policy','Fare policy',POLICIES,o.policy)}
    <div id="f-terms"></div>
    <details class="f-detail"><summary>Rider mix &amp; travel</summary>
     ${note('Relative weights for existing riders and potential switchers. Both use the same mix.')}
     <div id="f-weights">${Object.entries(cards).map(([k,label])=>field('mix-'+k,label,o.mix[k],0,100)).join('')}</div>
     <div class="f-pair">${num('days','Regular days / mo',1,31)}${num('visitorDays','Visitor days / mo',1,31)}</div>
     ${num('occasional','Occasional residents (%)',0,100)}
     ${note('Each day includes a return trip. Occasional riders travel four days per month. U-Pass assumes an active prepaid card.')}
    </details>
    <details class="f-detail"><summary>Demand &amp; funding</summary>
     ${num('response','Fare response per $1',0,1,.01)}
     ${note('0 holds demand fixed. At 0.20, a $1 saving raises the odds of switching within the willing group by 22%.')}
     ${num('hourValue','Value of time ($ / hour)',0,100,.01)}
     ${num('accessValue','Cost per lost existing ride ($)',0,100,.25)}
     ${num('businessValue','Net business effect / added ride ($)',-100,100,.05)}
     ${note('Leave at $0 unless you have evidence of gains or losses beyond time savings, fares and spending shifted from another neighborhood.')}
     <h4>Fare-free only</h4>
     ${num('collection','Collection savings ($M / yr)',0,50,.01)}
     ${num('extra','Extra service budget ($M / yr)',0,100,.01)}
     ${note('The frequency test spends this allowance on added departures first.')}
    </details>
    <div class="f-actions">${apply?'<button class="g-primary" id="f-apply" disabled>Use in simulation</button>':''}
    <button class="g-secondary" id="f-reset">Reset</button></div>
    <small id="f-reason"></small>
    <button class="g-link" id="f-download" disabled>Download comparison CSV ↓</button>
   </aside>
   <div class="f-results">
    <p id="f-status" role="status"></p>
    <div id="f-data"></div>
   </div></div>`;
  terms();
 }
 function terms(){
  const p=o.policy,mod=!['holo','free'].includes(p);
  const lines=Object.fromEntries(report?.railLines||[['eastWest','East–West']]);
  if(!(Object.hasOwn(lines,o.railLine))&&o.railLine!=='all')lines[o.railLine]='Selected service unavailable';
  $('terms').innerHTML=
   (p==='premium'?choice('railLine','Premium rail service',{all:'All rail services',...lines},o.railLine)+num('rail','Rail supplement ($)',0,15,.25):'')+
   (p==='resident'?`<div class="f-pair">${num('resident','Residents (%)',0,100)}${num('visitor','Visitors (%)',0,400)}</div>`:'')+
   (['distance','zones'].includes(p)?num('base','Starting fare ($)',0,12,.25):'')+
   (p==='distance'?num('perKm','Price / km ($)',0,1,.01):'')+
   (p==='zones'?`<div class="f-pair">${num('zoneKm','Band (km)',1,50)}${num('zoneAdd','Per band ($)',0,10,.25)}</div>`:'')+
   (p==='custom'?num('flat','Base adult fare ($)',0,15,.25)+`<div class="f-pair">${num('dayCap','Day cap ($)',0,50,.25)}${num('monthCap','Month cap ($)',0,350,.25)}</div>`:'')+
   (mod?num('transfer','Transfer window (minutes)',0,240)+choice('ferryRule','Ferry ticket',{included:p==='premium'?'Pass + supplement':'Use same pass',separate:'Separate ticket'},o.ferryRule)+
    (p==='premium'||o.ferryRule==='separate'?num('ferry','Per ferry boarding ($)',0,30,.25)+note('Supplements and separate tickets are outside both caps, including on prepaid cards.'):'')+note('Window and ferry settings apply across alternative paid policies.'):'')+fareDetail('How this fare works',explain[p]);
 }
 function render(){
  const k=o.policy,r=report.cases[k],b=report.cases.holo;
  const same=k==='holo';
  const crowded=r.peak>1;
  const label=same?'Current HOLO':POLICIES[k]+' vs. HOLO';
  const opened=[...root.querySelectorAll('#f-data details[open]')].map(x=>x.id||x.querySelector('summary').textContent);
  const held=$('household')?.open??true;
  const congestion=(x,i)=>metric((i?'5 pm':'7:30 am')+' congestion',fmt(x.congested,1)+' km',deltaDecimal(x.congested-b.road[i].congested)+' km vs. HOLO');
  $('data').innerHTML=`<section class="g-card f-summary">
    ${title(esc(network==='draft'?report.context:networks[network])+' · '+year,label)}
    ${note(`${fmt(report.amount)} sample trips · ${report.examples.length} travel markets · fixed timetable`)}
    <div class="f-metrics">
      ${metric('Transit trips / day',fmt(r.trips),delta(r.trips-b.trips)+' vs. HOLO')}
      ${metric('Car trips / day',fmt(r.cars),delta(r.cars-b.cars)+' vs. HOLO')}
      ${(r.road||[]).map(congestion).join('')}
    </div>
    <div class="f-returns">
      ${receiptLink('household','Household','Saved vs. driving / month','—','')}
      ${receiptLink('government','Government','Fiscal change / year',cash(-r.budgetChange,true),
       r.budgetChange>0?'More funding needed':r.budgetChange<0?'Less funding needed':'No funding change')}
      ${receiptLink('society','Society','Net benefit / year',cash(r.value,true),
       r.socialPerDollar!=null?cash(r.socialPerDollar,true,true)+' per $1 of extra funding':'Time, driving and road impacts')}
    </div>
    <div class="f-warning ${crowded?'hot':''}"><b>${esc(r.line)} · ${pct(r.peak)} peak load</b>
     ${crowded?`${r.missed<.5?'Under 1':fmt(r.missed)} ${Math.round(r.missed)===1||r.missed<.5?'trip':'trips'} over capacity per day.`:'Within capacity.'}
     ${k==='free'&&report.service?'<button class="g-link" id="f-service-link" data-jump="question">Check extra service ↓</button>':''}</div>
   </section>
   ${freeComparison(report)}
   <section class="g-card">
    ${title('Same routes and timetable','Compare fare policies')}
    ${note('Select a fare to see its effects. Changes are relative to HOLO.')}
    <div class="f-scroll" role="region" aria-label="Fare policy comparison" tabindex="0"><table class="f-compare"><thead><tr><th>Policy</th><th>Transit / day</th><th>Cars / day</th><th>Peak load</th><th>Fares / yr</th><th>Δ funding / yr</th><th>Δ social / yr</th></tr></thead><tbody>
    ${Object.entries(report.cases).map(([id,x])=>`<tr class="${k===id?'picked':''}"><th><button data-price="${id}" aria-pressed="${k===id}">${POLICIES[id]}</button></th><td>${fmt(x.trips)}</td><td>${fmt(x.cars)}</td><td class="${x.peak>1?'over':''}">${pct(x.peak)}</td><td>${cash(x.budget.receipts)}</td><td>${cash(x.budgetChange,true)}</td><td>${cash(x.value,true)}</td></tr>`).join('')}
    </tbody></table></div>
    ${fareDetail('Reading the comparison',`${fmt(report.days)} demand days a year · response ${fmt(o.response,2)} per $1. More funding means a larger public expense. Higher social gain means a larger net benefit. ${report.current&&network!=='today'?`For context, today’s service with HOLO and this demand carries ${fmt(report.current.trips)} transit trips a day.`:''}`)}
   </section>
   <div class="f-columns">
    <section class="g-card">${title('Boardings grouped by journey','When riders travel')}
     <p class="f-key"><i></i> HOLO <i></i> Selected</p>${hourly(r,b)}
    </section>
    <section class="g-card">${title('Traffic','Where the change comes from')}
     ${line('Trips shifting from driving',fmt(r.fromCars)+' ('+delta(r.fromCars-b.fromCars)+')')}
     ${line('Existing transit trips served',fmt(r.existing)+' ('+delta(r.existing-b.existing)+')')}
     ${line('Existing trips lost to price',fmt(r.fareLoss))}
     ${(r.road||[]).map((x,i)=>line((i?'5 pm':'7:30 am')+' congested road km',fmt(b.road[i].congested,1)+' → '+fmt(x.congested,1))).join('')}
     ${fareDetail('Traffic assumptions','Only travelers switching from driving remove cars. The road estimate uses modeled route proximity and excludes optional road projects.')}
    </section>
   </div>
   <details class="g-card f-ledger" id="f-household" ${held?'open':''}>
    <summary>Household <span>Monthly commute</span></summary>
    <div id="f-house-form"></div><div id="f-house"></div>
    ${fareDetail('Household assumptions','7:30 am outbound and 5:30 pm return. Each traveler uses a separate card. Everyone shares one car in the driving comparison. Driving includes distance costs and parking. Return on fares divides savings versus driving by fares paid. A quote assumes room to board and excludes fixed car costs and prepaid card fees.')}
   </details>
   <details class="g-card f-ledger" id="f-government">
    <summary>Government <span>Fares &amp; operating subsidy</span></summary>
    <div class="f-columns">
     <div>
      ${line('Annual operations before policy',cash(b.budget.operating))}
      ${r.budget.extra?line('Extra service budget',cash(r.budget.extra)):''}
      ${r.budget.admin?line('Collection savings',cash(-r.budget.admin)):''}
      ${r.budget.extra||r.budget.admin?line('Operations after policy',cash(r.budget.operating)):''}
      ${line('Fare receipts · sample',cash(r.budget.receipts))}
      ${line('Funding gap / year · sample',cash(r.budget.subsidy),true)}
      ${r.budget.net<0?line('Operating surplus',cash(-r.budget.net)):''}
      ${line('Share covered by sample fares',pct(r.budget.recovery,2))}
     </div>
     <div>
      ${line('Average fare / journey',cash(r.price,false,true))}
      ${line('HOLO receipts · sample',cash(b.budget.receipts))}
      ${line('Change in receipts',cash(r.receiptsChange,true))}
      ${line('HOLO funding gap',cash(b.budget.net))}
      ${line('Net fiscal change / year',cash(-r.budgetChange,true),true)}
      ${line('Present value · '+report.years+' yr',cash(r.publicPV,true))}
      ${r.netPerAddedRide==null?'':line('Funding change / added ride',cash(r.netPerAddedRide,true))}
      ${r.publicReturn===null?'':line('Net return on added service cost',pct(r.publicReturn))}
     </div>
    </div>
    ${note(`The gap subtracts sample fares from full operating costs. Compare the changes, since actual subsidies depend on systemwide ridership.`)}
    ${fareDetail('What the gap includes',`${report.operatingDays} service days and ${report.days} demand days per year. Construction and prepaid pass settlements are excluded. Fare-free service leaves the full operating bill with public funding.`)}
   </details>
   <details class="g-card f-ledger" id="f-society">
    <summary>Society <span>Time, safety &amp; driving costs</span></summary>
    <div class="f-columns">
     <div>
      ${Object.entries({driving:'Driving costs avoided',time:'Traveler time',congestion:'Delay to other drivers',crashes:'External crash costs',noise:'Noise',access:'Access for existing riders',business:'Net business effect'}).map(([key,label])=>line(label,cash(r.items[key],true))).join('')}
     </div>
     <div>
      ${line('Fare collection savings',cash(r.items.collection,true))}
      ${line('Extra service budget',cash(r.items.extra,true))}
      ${line('Net benefit / year',cash(r.value,true),true)}
      ${r.socialPerDollar==null?'':line('Net gain per extra public dollar',cash(r.socialPerDollar,true,true))}
      ${line('Present value · '+report.years+' yr',cash(r.netPresentValue,true))}
      ${r.socialReturn===null?'':line('Net return on added service cost',pct(r.socialReturn))}
     </div>
    </div>
    ${note(`${delta(r.hoursSaved)} hours and ${delta(r.kmAvoided)} vehicle km saved per year. Fare payments transfer money between riders and government, so they add no social benefit.`)}
    ${fareDetail('How benefits are counted',`Both present values use ${pct(report.discount)} real discounting and constant demand. The time calculation includes drivers who switch to transit. The service test also counts time changes for existing riders served in both cases. The optional business value applies to the change in completed transit journeys. Lost journeys reverse the effect. Gross sales are excluded.`)}
   </details>
   ${background(report,r,standalone)}
  `;
  renderHome();

  for(const d of root.querySelectorAll('#f-data details'))if(opened.includes(d.id||d.querySelector('summary').textContent))d.open=true;
 }

 function renderHome(){
  const examples=report.examples;
  if(!examples.some(e=>e.id===home.route))home.route=(examples.find(e=>e.name.match(/Kapolei → Downtown/)&&e.legs.every(Boolean))||examples.find(e=>e.legs.every(Boolean))||examples[0])?.id;
  $('house-form').innerHTML=choice('route','Journey',Object.fromEntries(examples.map(e=>[e.id,e.name+(!e.legs.every(Boolean)?' · no return pair':'')])),home.route)+
   choice('card','Rider card',cards,home.card)+field('commutes','Days / month',home.commutes,1,31)+field('people','Travelers',home.people,1,6)+field('parking','Parking / day ($)',home.parking,0,100,.25);
  bill();
 }
 function updateSavings(h,ex){
  const card=root.querySelector('[data-jump="household"]');
  card.querySelector('strong').textContent=cash(h?.savings,true,true);
  card.querySelector('small').textContent=h?.offered?ex.name+' · '+home.commutes+' days':'Choose a round trip';
 }
 function bill(){
  const ex=report.examples.find(e=>String(e.id)===String(home.route));
  const h=householdQuote(report,home,o.policy);
  updateSavings(h,ex);
  if(!h?.offered){$('house').innerHTML=note('No complete outbound and return pair at these times. Try another journey.');return}
  const a=h.offered,g=home.people;
  const time=t=>String(Math.floor(t/60)).padStart(2,'0')+':'+String(Math.floor(t%60)).padStart(2,'0');
  $('house').innerHTML=`<div class="f-bill">
   <div><span>Before caps</span><b>${cash(a.beforeCaps*g,false,true)}</b></div>
   <div><span>Day caps</span><b>${cash(-a.daySavings*g,false,true)}</b></div>
   <div><span>Month cap</span><b>${cash(-a.monthSavings*g,false,true)}</b></div>
   <div><span>Month total</span><b>${cash(a.monthly*g,false,true)}</b></div>
  </div>
  ${a.capDay?note(`Monthly cap reached on travel day ${a.capDay}.`):''}
  ${a.supplements?note(`Includes ${cash(a.supplements*g,false,true)} in separate tickets or supplements outside the caps.`):''}
  <div class="f-columns">
   <div><h4>7:30 am out · 5:30 pm back · one rider</h4>
    ${a.rows.map(t=>line(`<small>${time(t.minute)}</small> · ${esc(t.mode)} · ${esc(t.label)}<small>${t.separate?' · separate ticket':t.transfer?' · transfer':o.policy==='free'?'':' · new pass'}${t.capped?' · capped':''}${t.extra&&!t.separate?' · supplement':''} · ${fmt(t.km,1)} km</small>`,cash(t.paid,false,true))).join('')}
    ${line('Round trip',cash(a.daily,false,true),true)}
   </div>
   <div><h4>Monthly household costs</h4>
    ${line('One car with parking',cash(h.car,false,true))}
    ${line('Today’s routes · HOLO',h.today?cash(h.today.monthly*g,false,true):'No return pair')}
    ${line('Same routes · HOLO',cash(h.same.monthly*g,false,true))}
    ${line(POLICIES[o.policy],cash(a.monthly*g,false,true),true)}
    ${line('Saved by caps',cash(a.saved*g,false,true))}
    ${line('Saved vs. HOLO here',cash(h.vsHolo,true,true))}
    ${line('Saved vs. driving',cash(h.savings,true,true),true)}
    ${line('Net return on fares',h.roi===null?'No fare paid':pct(h.roi,0))}
   </div></div>`;
 }
 function ready(yes,msg=''){
  $('status').textContent=msg;
  $('status').hidden=!msg;
  $('data').hidden=!yes&&!report;
  $('data').inert=!yes;
  $('data').setAttribute('aria-busy',String(!yes));
  $('download').disabled=!yes;
  if(apply){
   const eligible=network==='draft'&&year===2025;
   $('apply').disabled=!yes||!eligible;
   $('reason').textContent=eligible?'Applies pricing only. Save the design to keep it.':'Choose Your current design and 2025 to apply a fare to the simulation.';
  }
 }
 function cancel(){
  token++;clearTimeout(timer);
  if(busy){worker?.terminate();worker=null;busy=false}
 }
 let busy=false;
 function run(delay=0){
  cancel();
  dirty=true;
  if(!visible)return;
  const invalid=[...root.querySelectorAll('.f-controls input')].find(el=>el.value===''||!el.validity.valid);
  if(invalid||!Object.values(o.mix).some(Boolean)){
   ready(false,invalid?'Check the value for '+invalid.parentElement.textContent+'.':'Include at least one rider group.');return;
  }
  o=normalizeFare(o);
  ready(false,'Comparing fares across all 24 hours…');
  const id=token;
  timer=setTimeout(()=>{
   const fail=message=>{
    if(id!==token)return;
    busy=false;worker?.terminate();worker=null;
    report=null;ready(false,message||'Could not compare the network.');
    $('status').insertAdjacentHTML('beforeend',' <button id="f-retry" class="g-link">Try again</button>');
   };
   try{
    if(!worker)worker=new Worker(workerURL||new URL('fare-worker.js?v=5.9.0',import.meta.url),{type:standalone?'classic':'module'});
    busy=true;
    worker.onerror=e=>fail(e.message);
    worker.onmessage=({data})=>{
     if(data.id!==token)return;
     busy=false;
     if(data.error){fail(data.error);return}
     report=data.report;dirty=false;
     if(o.policy==='premium'&&!$('terms').contains(document.activeElement))terms();
     render();ready(true);
    };
    worker.postMessage({id,plan:o,growth:{year,network},draft:network==='draft'?getDraft():{}});
   }catch(e){fail(e.message)}
  },delay);
 }
 function pick(key){
  o.policy=key;$('policy').value=key;terms();
  if(report&&!dirty){render();ready(true)}else run();
 }
 root.addEventListener('input',({target:t})=>{
  if(!t.matches('select,input'))return;
  const key=t.id.slice(2),v=t.tagName==='SELECT'?t.value:Number(t.value);
  if(Object.hasOwn(home,key)){
   if(t.value===''||!t.validity.valid){
    updateSavings(null);$('download').disabled=true;
    $('house').textContent='Check the highlighted household value.';return;
   }
   home[key]=v;
   if([...$('house-form').querySelectorAll('input')].every(el=>el.validity.valid&&el.value!=='')){bill();$('download').disabled=dirty}
   return;
  }
  if(key==='policy'){pick(v);return}
  if(key==='network')network=v;
  else if(key==='year')year=Number(v);
  else if(key.startsWith('mix-'))o.mix[key.slice(4)]=v;
  else o[key]=v;
  if(key==='ferryRule')terms();
  run(t.tagName==='SELECT'?0:320);
 });
 root.addEventListener('click',e=>{
  const button=e.target.closest('button');if(!button||button.disabled)return;
  if(button.dataset.jump){
   const section=$(button.dataset.jump);
   section.open=true;
   section.querySelector('summary').focus({preventScroll:true});
   section.scrollIntoView({block:'start'});
   return;
  }
  if(button.dataset.response){
   if(o.response===Number(button.dataset.response))return;
   o.response=Number(button.dataset.response);$('response').value=o.response;
   run();
  }
  if(button.dataset.price){
   const top=button.getBoundingClientRect().top,key=button.dataset.price;
   pick(key);
   const next=root.querySelector(`[data-price="${key}"]`);
   if(next){next.focus({preventScroll:true});window.scrollBy(0,next.getBoundingClientRect().top-top)}
  }
  if(button.id==='f-apply'&&!dirty)apply(policyFor(o,o.policy));
  if(button.id==='f-retry')run();
  if(button.id==='f-reset'){
   o=normalizeFare({policy:'free'});year=2025;network=standalone?'original':'draft';
   Object.assign(home,{route:'',card:'adult',commutes:20,people:1,parking:0});
   mount();run();
  }
  if(button.id==='f-download'&&!dirty){
   const url=URL.createObjectURL(new Blob([fareCsv({...report,plan:o},home)],{type:'text/csv;charset=utf-8'}));
   const el=document.createElement('a');el.href=url;el.download=`Oahu-fares-${year}-${network}.csv`;
   el.click();setTimeout(()=>URL.revokeObjectURL(url),15000);
  }
 });
 return {
  setVisible(v){
   visible=v;
   if(!v){cancel();return}
   if(!$('policy'))mount();
   if(dirty)run();
  },
  invalidateDraft(){if(network==='draft')run(160)},
  resetPlan(plan){o=normalizeFare(plan);network='draft';year=2025;mount();run()},
  destroy(){cancel();worker?.terminate()}
 };
}

const deltaDecimal=n=>(Math.abs(n)<.05?'':sign(n))+fmt(Math.abs(n),1);
const receiptLink=(key,name,description,value,hint)=>`<button type="button" data-jump="${key}" aria-controls="f-${key}">
 <b>${name}<span aria-hidden="true">↘</span></b><span>${description}</span><strong>${value}</strong><small>${hint}</small></button>`;
function freeComparison(report){
 const {free:f,holo:b}=report.cases,t=report.service,o=report.plan;
 const paired=t?.free;
 const result=paired||f;
 const compared=paired?'With extra departures':'On this timetable';
 const social=Math.abs(result.value)<.005?'no change in social value':cash(Math.abs(result.value))+(result.value>0?' net gain':' net loss');
 const fiscal=result.budgetChange===0?'no funding change':cash(Math.abs(result.budgetChange))+(result.budgetChange>0?' more funding':' less funding');
 const row=(title,x)=>`<tr><th>${title}</th><td>${fmt(x.trips)}</td><td>${delta(x.cars-b.cars)}</td><td>${pct(x.peak,2)}</td><td>${fmt(x.missed,1)}</td><td>${cash(x.budgetChange,true)}</td><td>${cash(x.value,true)}</td></tr>`;
 return `<details id="f-question" class="g-card f-ledger f-question">
  <summary>Is fare-free worth it?<span>${compared} · ${social} · ${fiscal} / year</span></summary>
  <div class="f-scroll" tabindex="0" role="region" aria-label="Free and paid service compared with HOLO on the original timetable">
   <table><thead><tr><th>Service</th><th>Rides / day</th><th>Δ cars / day</th><th>Peak load</th><th>Missed / day</th><th>Δ funding / yr</th><th>Δ social / yr</th></tr></thead>
   <tbody>${row('HOLO',b)}${row('Fare-free',f)}${paired?row('HOLO + service',t.holo)+row('Free + service',paired):''}</tbody></table>
  </div>
  ${note('Changes are relative to HOLO on the original timetable. Higher funding means more public spending.')}
  ${paired?`<div id="f-service">
   <h4>With the same extra departures, how does free compare with paid?</h4>
   <div class="f-columns">
    <div>
     ${line('Net social benefit / year',cash(paired.value-t.holo.value,true),true)}
     ${line('Additional funding / year',cash(paired.budgetChange-t.holo.budgetChange,true))}
     ${line('Change in daily car trips',delta(paired.cars-t.holo.cars))}
    </div>
    <div>
     ${line('Extra operations / year',cash(t.extraCost))}
     ${line('Added vehicles',fmt(t.vehicleChange))}
     ${line('Fleet cost / year',cash(t.annualFleet))}
    </div>
   </div>
   ${t.changes.map(l=>line(esc(l.name)+' · minutes between trips',fmt(l.before,1)+' → '+fmt(l.after))).join('')}
   ${fareDetail('How the service test works',`The test shortens intervals on overloaded routes, then recalculates journeys and costs under both prices. A 100% load leaves no spare capacity. The ${cash(t.fleet)} fleet purchase is spread over ${report.years} years at ${pct(report.discount)}. Your extra service budget covers added operations first. Applying a fare keeps your original timetable.`)}
  </div>`:''}
  ${t?.warnings.length?note(esc(t.warnings.join(' '))):''}
  ${note(result.value>0?`Another ${cash(result.value)} in annual costs would erase the gain over the original HOLO service.`:result.value<0?`Breaking even would require ${cash(-result.value)} more in annual benefits.`:'These prices have the same modeled net benefit.')}
    <details class="f-detail"><summary>What if fewer drivers switch?</summary>
     ${note('Each row tests fare-free service on the original timetable. Zero holds travel choices fixed. Select a response to run it across every policy.')}
     <div class="f-scroll"><table><thead><tr><th>Response / $</th><th>Free trips / day</th><th>Fewer cars / day</th><th>Peak load</th><th>Social gain / yr</th></tr></thead>
     <tbody>${report.sensitivity.map(x=>`<tr class="${x.response===o.response?'picked':''}"><th><button data-response="${x.response}" aria-pressed="${x.response===o.response}">${fmt(x.response,2)}</button></th><td>${fmt(x.trips)}</td><td>${fmt(x.fewerCars)}</td><td>${pct(x.peak)}</td><td>${cash(x.value,true)}</td></tr>`).join('')}</tbody></table></div>
    ${note('Collection savings, extra service budgets and the response coefficient are editable under Demand & funding. Percentage returns appear only when spending increases on service.')}</details>
  </details>`;
}

function background(report,r,standalone){
 return `<details class="g-card f-detail f-method"><summary>Rider groups, assumptions &amp; sources</summary>
  <div class="f-scroll"><table><thead><tr><th>Card</th><th>Weight</th><th>Daily trips</th><th>From drivers</th><th>Receipts / yr</th><th>Of which extras</th></tr></thead><tbody>
  ${Object.entries(r.cohorts).map(([k,g])=>`<tr><th>${cards[k]}</th><td>${report.plan.mix[k]}</td><td>${fmt(g.trips)}</td><td>${fmt(g.fromCars)}</td><td>${cash(g.fares*report.days)}</td><td>${cash(g.extras*report.days)}</td></tr>`).join('')}
  </tbody></table></div>
  <h4>What a rider pays</h4>
  <p><a href="https://www.thebus.org/Fare/FareAndPasses.asp">TheBus &amp; Skyline</a> stored value · adult $3 / $7.50 daily / $90 monthly, youth $1.50 / $3.75 / $45, eligible senior and disability or Medicare $1.25 / $3 / $20. Visiting reduced cards have no monthly cap. The <a href="https://climate.hawaii.gov/rebate-finder/low-income-transit-fare-program/">low-income card</a> uses the resident reduced rate. Active <a href="https://manoa.hawaii.edu/commuter/u-pass-and-holo-card/">UH Mānoa U-Pass</a> riders pay no additional base fare.</p>
  <p>Transfers run for 120 minutes from the first paid tap. The <a href="https://www.holocard.net/help/">HOLO service day</a> starts at 3 am. Journeys repeat within one month. The proposed ferry’s participation and all alternative pricing are design choices. Distance bands use cumulative travel within the window. Discounts scale by card type.</p>
  <h4>Who changes modes?</h4>
  <p>All policies use the same travel markets and routes chosen by travel time and access. Prices affect whether people ride. They do not reroute to a cheaper alternative. The network pairs each trip with a similar return to estimate average fares after caps. Household quotes route each direction independently. Only served journeys generate receipts.</p>
  <p>The response coefficient is a planning assumption, uncalibrated to Oʻahu ridership. A $1 increase multiplies the odds of switching by exp(−response) within the model’s willingness limit. Existing riders can opt out if prices rise. A lost trip does not automatically become a car trip. The social cost of lost access defaults to $0. New trips, crowding discomfort and changes in travel by visitors beyond the sample are unpriced.</p>
  <h4>How to read the returns</h4>
  <p>Public returns include the sample’s fare receipts and service expenses. Local demand and rider mix are adjustable assumptions, so this exercise cannot establish actual tax needs. Social returns count changes in driving costs, door-to-door time for potential drivers and marginal road impacts. <a href="https://www.transportation.gov/sites/dot.gov/files/2025-12/Benefit%20Cost%20Analysis%20Guidance%202026%20Update%20%28Final%29.pdf#page=37">USDOT guidance</a> supplies urban congestion, crash and noise factors. No business multiplier is added. A positive social gain can coexist with a larger operating gap.</p>
  ${standalone?'':'<p>For construction and full project benefits, open the <a href="case-study.html#investment">Case study</a>. For the population assumptions, see <a href="#growth">Growth</a>.</p>'}
 </details>`;
}
