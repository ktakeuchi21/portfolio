import {LANES,LANE_SOURCE,normalizeLanes,laneRules,laneOpen,laneHours,eligibleShare,tripFactor,laneSnapshot} from './special-lanes.js?v=5.7.0';
import {evaluateCaseStudyROI} from './case-study-model.js?v=5.7.0';

const num=(n,d=0)=>n.toLocaleString('en-US',{maximumFractionDigits:d});
const delta=(v,d=0)=>Math.abs(v)<.5*10**(-d)?'0':(v<0?'−':'+')+num(Math.abs(v),d);
const price=n=>(n<0?'−':'')+'$'+(Math.abs(n)>=1e6?num(Math.abs(n)/1e6,2)+'M':num(Math.abs(n)));
const minute=t=>`${Math.floor(t/60)%12||12}:${String(Math.round(t%60)).padStart(2,'0')} ${t<720||t===1440?'am':'pm'}`;
const span=l=>minute(l.start)+' – '+minute(l.end);
const name=l=>l.road+' '+l.dir+' · '+l.type;
const testTrips={
  zipper:'kapolei',nimitz:'ewa',h1e:'waipahu',waiawa:'mililani',kualakai:'kapolei',
  h2s:'mililani',moanalua:'pearlcity',east:'hawaiikai',kahekili:'kahaluu',
  h1w:'kapolei',waimalu:'ewa',h2n:'mililani',farrington:'waianae'
};
const scheduleLink=`<a href="${LANE_SOURCE}" target="_blank" rel="noopener">HDOT lane schedule ↗</a>`;
function schedule(rules,hour,day){
  return LANES.map(l=>{
    const r=rules[l.id],open=laneOpen(rules,l.id,hour,day);
    return `<li><span><b>${name(l)}</b><small>${l.from} → ${l.to}</small></span>
      <span>${open?'<b>Open</b> · ':!r.enabled||l.id==='nimitz'&&!rules.zipper.enabled?'<b>Off</b> · ':''}${r.minimum===1?'All':r.minimum+'+'}<small>${span(l)}</small></span></li>`;
  }).join('');
}
export function updateToday(host,hour,day,closed){
  const rules=laneRules(closed?{zipper:{enabled:false}}:null);
  const open=LANES.filter(l=>laneOpen(rules,l.id,hour,day)).length;
  const key=day+':'+closed+':'+LANES.filter(l=>laneOpen(rules,l.id,hour,day)).map(l=>l.id);
  if(host.dataset.key===key)return;
  host.dataset.key=key;
  host.querySelector('summary').textContent=`Special-use lanes · ${open} of ${LANES.length} active`;
  host.querySelector('ul').innerHTML=schedule(rules,hour,day);
}
export function laneCosts(value){
  const cost=v=>Number.isFinite(v)&&v>=0?Math.min(v,100000):null;
  return {capital:cost(value?.capital),annual:cost(value?.annual)};
}
const sum=(rows,fn)=>rows.reduce((n,r)=>n+fn(r),0);
const rail=r=>sum(r.lineResults.filter(l=>l.mode==='rail'),l=>l.passengerBoardings);
const minutes=r=>sum(r.markets,m=>m.driverCohortMinutes);
export function laneReturns(today,normal,design,priceInputs){
  const days=design.config.demandDays;
  const expenses=laneCosts(priceInputs);
  const edited=Object.keys(design.lanePlan||{}).length>0;
  const hours=(a,b)=>(minutes(a)-minutes(b))*days/60;
  const savings=(a,b)=>(a.design.carVehicleKm-b.design.carVehicleKm)*design.config.drivingCostPerKm*days;
  const calc=(proposal,changes)=>evaluateCaseStudyROI({valueOfTime:proposal.fares?.plan.hourValue},{
    incrementalCapital:Math.max(0,proposal.costs.capexTotal-today.costs.capexTotal)+(changes?expenses.capital*1e6:0),
    incrementalAnnualOperating:proposal.costs.annualOperating-today.costs.annualOperating+(changes?expenses.annual*1e6:0),
    annualVariableDrivingSavings:savings(today,proposal),
    annualDriverHoursSaved:hours(today,proposal)
  });
  const base=calc(normal,false),next=calc(design,edited);
  return {base,next,edited,unpriced:edited&&(expenses.capital===null||expenses.annual===null),
    rail:rail(design)-rail(normal),cars:design.design.carTrips-normal.design.carTrips,
    driverHours:hours(normal,design),timeAndDriving:next.annualGrossBenefit-base.annualGrossBenefit,
    net:next.netPresentValue-base.netPresentValue};
}
const timeOptions=end=>Array.from({length:96},(_,i)=>{
  const t=(i+Number(end))*15;
  return `<option value="${t}">${minute(t)}${t===1440?' (+1)':''}</option>`;
}).join('');
const choices=LANES.map(l=>`<option value="${l.id}">${name(l)}${l.type==='Shoulder'?' · '+l.from:''}</option>`);
const option=(n,title)=>`<option value="${n}">${title}</option>`;
const timeFor=(l,rules)=>{const [start,end]=laneHours(rules,l.id)||[l.start,l.end];return Math.min(end-1,Math.max(start,l.start>=720?17*60:450))/60};
const ratio=v=>v.benefitCostRatio==null?'—':num(v.benefitCostRatio,4)+'×';

export function setupLanes({root,report,state,change,jump,locate,clear}){
  root.innerHTML=`<div class="lanes-head"><h2>Special-use lanes</h2><button id="lane-reset" type="button">Reset all</button></div>
    <div class="lanes-body"><div class="lane-count"><span id="lane-count"></span><span id="lane-changed"></span></div>
    <select id="lane-id" aria-label="Special-use lane"><optgroup label="Morning">${choices.slice(0,9).join('')}</optgroup><optgroup label="Afternoon">${choices.slice(9).join('')}</optgroup></select>
    <div class="lane-place" id="lane-route"></div>
    <div class="lane-label"><label><input type="checkbox" id="lane-open"> <strong id="lane-enable-text">Operate weekdays</strong></label><span id="lane-status"></span></div>
    <fieldset id="lane-rules"><legend class="sr-only">Weekday operation</legend>
      <label>Start<select id="lane-start">${timeOptions(false)}</select></label><label>End<select id="lane-end">${timeOptions(true)}</select></label>
      <label>Occupancy<select id="lane-minimum">${['All vehicles','2+ people','3+ people','4+ people'].map((a,i)=>option(i+1,a)).join('')}</select></label>
      <label>Lane count<select id="lane-units"></select></label>
    </fieldset>
    <div id="lane-hint" role="status"></div>
    <div class="lane-actions"><button id="lane-see" type="button">Show on map ↗</button><button id="lane-peak" type="button"></button></div>
    <div class="lane-preview" id="lane-preview"></div>
    <div class="lane-links"><a href="#results">Trips &amp; returns →</a><button id="lane-undo" type="button">Reset lane</button></div>
    <details class="flow-more"><summary>Changes &amp; lane costs</summary>
      <ul id="lane-edits"></ul>
      <fieldset id="lane-costs"><legend>All lane changes · $ millions</legend>
      <label>Upfront<input type="number" min="0" max="100000" step="any" placeholder="Unpriced" id="lane-capital"></label>
      <label>Per year<input type="number" min="0" max="100000" step="any" placeholder="Unpriced" id="lane-annual"></label></fieldset>
    </details>
    <details class="flow-more"><summary>Schedule &amp; assumptions</summary><p id="lane-original"></p><p id="lane-use"></p>
      <p>HOV reserves existing lanes. Turning it off lets everyone use them. A shoulder adds space. Contraflow borrows space from opposing traffic.</p>
      <p>The second zipper lane starts after the H-1/H-2 merge. The Nimitz extension uses the overlap of both schedules and the higher occupancy rule. Farrington hours can vary with demand.</p>
      <p>Capacity uses 55% of a general lane for a shoulder and up to 80% for a contraflow lane. Opposing traffic gives up 55% per borrowed lane. Route shares and capacity are estimates. Trip samples include parking. The separate corridor test on Today also models local queues.</p>
      <p>Schedules exclude holiday exceptions and temporary closures.</p>${scheduleLink}
    </details></div>`;
  const el=id=>root.querySelector('#lane-'+id);
  const active=()=>LANES.find(l=>l.id===el('id').value);
  let rules,base,design,today,pricing;
  const day=()=>state.busPlan.dayType;
  function updateTime(){
    if(!rules||!design)return;
    const hour=state.hour,l=active(),v=rules[l.id],open=laneOpen(rules,l.id,hour,day());
    const count=LANES.filter(l=>laneOpen(rules,l.id,hour,day())).length;
    el('count').textContent=`${count} of ${LANES.length} active · ${minute(Math.floor(hour*60+1e-8))}`;
    el('status').textContent=!v.enabled?(l.type==='HOV'?'General use':'Off'):open?'Active':'Inactive';
    el('status').classList.toggle('active',open);
    const weekend=day()!=='weekday';
    const upstream=l.id==='nimitz'&&v.enabled&&!laneHours(rules,l.id);
    el('hint').textContent=weekend?'Weekend service · no weekday lanes':upstream?'Nimitz needs an overlapping zipper window.':l.id==='nimitz'&&v.enabled?'Effective hours · '+laneHours(rules,l.id).map(minute).join(' – '):l.id==='farrington'?'Hours vary with traffic.':!v.enabled&&l.type==='HOV'?'The lane returns to general use.':'';
    const peak=timeFor(l,rules);
    el('peak').textContent=(weekend?'Weekday ':'At ')+minute(peak*60);
    const m=design.markets.find(m=>m.origin.id===testTrips[l.id]&&m.destination.id==='downtown');
    if(!m){el('preview').replaceChildren();return}
    const pm=l.start>=720;
    const drive=plan=>m.referenceDrive*tripFactor(m.laneSections,pm,m.roadKm,laneSnapshot(plan,hour,day(),design.config.carOccupancy))+design.config.parkingMinutes;
    const before=drive(laneRules()),after=drive(rules);
    el('preview').innerHTML=`<span>${pm?'Honolulu → '+m.origin.name:m.origin.name+' → Honolulu'}</span>
       <strong>${num(before,2)} → ${num(after,2)} min</strong><small>Today’s lanes → your lanes</small>`;
  }
  function renderReport(){
    const v=laneReturns(today,base,design,pricing);
    const unit=v.unpriced?' · missing lane costs count as $0':'';
    const drive=day();
    report.innerHTML=`<div class="lane-report-title"><h3>Travel time &amp; return</h3><a href="#roads">Edit lanes →</a></div>
      <div class="lane-summary"><div><span>Driver hours saved / year</span><strong>${num(v.next.annualTimeSavingsValue/v.next.options.valueOfTime)}</strong></div>
      <div><span>Time + driving / year</span><strong>${price(v.next.annualGrossBenefit)}</strong></div>
      <div><span>Benefit / cost · 30 years</span><strong>${ratio(v.next)}</strong></div></div>
      <p>${state.busStudyEnabled?'Current service':'Driving only'} → your design · ${drive}${unit}</p>
      ${v.edited?`<div class="lane-change"><strong>Lane changes alone</strong><small>Same transit routes and fares on both sides</small>
       <div><span>Rail boardings / day</span><b>${delta(v.rail,1)}</b></div>
       <div><span>Car trips / day</span><b>${delta(v.cars,1)}</b></div>
       <div><span>Driver hours saved / year</span><b>${delta(v.driverHours)}</b></div>
       <div><span>Time + driving / year</span><b>${price(v.timeAndDriving)}</b></div>
       <div><span>30-year change in net value</span><b>${price(v.net)}</b></div>
       <div><span>Benefit / cost · current → edited lanes</span><b>${ratio(v.base)} → ${ratio(v.next)}</b></div></div>`:''}
       <details class="flow-more"><summary>What counts toward the return</summary>
       <p>${num(design.config.demandTrips)} trips per day × ${num(design.config.demandDays)} days. Driver time includes people who keep driving and those who switch, including waits and transfers. Each hour is worth $${num(v.next.options.valueOfTime,2)}. Driving costs use ${price(design.config.drivingCostPerKm*100)} per 100 km.</p>
       <p>Benefits and operating costs are discounted at 7% over 30 years. Transit construction is charged once. Lane costs use your entries under Roads. Operating costs include any added service budget and collection savings. Other road projects and fare receipts are excluded. The case study also values existing riders’ time and wider impacts.</p>
       <p>${v.edited?'Lane effects compare your transit network with and without the lane edits. ':''}Rail boardings include transfers. Only shifts from driving remove car trips.</p>
       </details>`;
  }
  function render(){
    if(!design)return;
    rules=laneRules(state.lanePlan);
    const l=active(),v=rules[l.id],changed=Object.keys(state.lanePlan);
    el('changed').textContent=changed.length?changed.length+' edited':'HDOT schedule';
    el('reset').disabled=!changed.length;el('undo').disabled=!changed.includes(l.id);
    for(const [i,lane] of LANES.entries())el('id').options[i].textContent=(changed.includes(lane.id)?'• ':'')+name(lane)+(lane.type==='Shoulder'?' · '+lane.from:'');
    el('route').textContent=l.from+' → '+l.to;
    el('open').checked=v.enabled;el('rules').disabled=!v.enabled;
    el('enable-text').textContent=l.type==='HOV'?'Reserve weekdays':'Operate weekdays';
    el('units').innerHTML=Array.from({length:l.units+1},(_,i)=>option(i+1,(i+1)+(i?' lanes':' lane'))).join('');
    for(const k of ['start','end','units','minimum'])el(k).value=v[k];
    for(const o of el('end').options)o.disabled=+o.value<=v.start;
    for(const o of el('start').options)o.disabled=+o.value>=v.end;
    el('original').textContent=`HDOT · ${span(l)} · ${l.minimum===1?'All vehicles':l.minimum+' people or more'}`;
    const min=l.id==='nimitz'?Math.max(v.minimum,rules.zipper.minimum):v.minimum;
    el('use').textContent=`At ${num(design.config.carOccupancy,2)} people per car, about ${num(100*eligibleShare(min,design.config.carOccupancy),1)}% meet the occupancy rule. This is an estimate. Lane counts and usable capacity vary along each route.`;
    el('edits').innerHTML=changed.length?changed.map(id=>`<li><button type="button" data-lane="${id}">${name(rules[id])} · ${rules[id].from} ↗</button></li>`).join(''):'<li>Using today’s lanes</li>';
    el('costs').disabled=!changed.length;
    for(const k of ['annual','capital'])el(k).value=pricing[k]??'';
    updateTime();
  }
  function commit(plan){
    const normalized=normalizeLanes(plan);
    change(normalized,Object.keys(normalized).length?pricing:laneCosts());
  }
  for(const k of ['start','end','minimum','units','open'])el(k).onchange=()=>{
    const l=active(),draft={...rules[l.id],enabled:el('open').checked};
    for(const field of ['start','end','minimum','units'])draft[field]=Number(el(field).value);
    commit({...state.lanePlan,[l.id]:draft});
  };
  el('id').onchange=()=>{clear();render()};
  el('undo').onclick=()=>commit({...state.lanePlan,[active().id]:null});
  el('reset').onclick=()=>commit({});
  el('see').onclick=()=>locate(active().id);
  el('peak').onclick=()=>jump(timeFor(active(),rules));
  el('edits').onclick=e=>{if(e.target.dataset.lane){el('id').value=e.target.dataset.lane;clear();render()}};
  for(const k of ['annual','capital'])el(k).onchange=()=>{
    pricing=laneCosts({...pricing,[k]:el(k).valueAsNumber});
    state.laneCosts=pricing;el(k).value=pricing[k]??'';renderReport();
  };
  return {updateTime,update(current,normal,next){
    today=current;base=normal;design=next;pricing=laneCosts(state.laneCosts);render();renderReport();
  }};
}
