import {startDecisions} from './case-decisions.js?v=5.12.0';
import {RIDERS} from './fare-policy.js?v=5.3.0';
import {data,options,origins,household,legTime,reach,estimate,miles} from './case-impact.js?v=5.7.0';

const $=id=>document.getElementById(id);
const set=(id,value)=>{$(id).textContent=value};
const put=(id,html)=>{$(id).innerHTML=html};
const val=id=>$(id).value;
const num=id=>Number(val(id));
const n=(x,d=0)=>x.toLocaleString('en-US',{maximumFractionDigits:d});
const money=x=>{
 const v=Math.abs(x),[scale,unit]=v>=1e9?[1e9,'B']:v>=1e6?[1e6,'M']:v>=1e3?[1e3,'K']:[1,''];
 return (x<-.005?'−':'')+'$'+n(v/scale,scale===1?0:2)+unit;
};
const dollar=x=>(x<-.005?'−':'')+'$'+n(Math.abs(x),2);
const signed=(x,fn=n)=>Math.abs(x)<.00001?'0':(x>0?'+':'−')+fn(Math.abs(x));
const metric=(v,label,sub='')=>`<div><strong>${v}</strong><span>${label}</span>${sub?`<small>${sub}</small>`:''}</div>`;
const row=(title,value,cls='')=>`<div class="ledger-row ${cls}"><span>${title}</span><b>${value}</b></div>`;
const fill=(id,rows)=>$(id).replaceChildren(...rows.map(([key,label])=>new Option(label,key)));
fill('home-card',Object.entries(RIDERS).map(([k,r])=>[k,r[0]]));
const packages=Object.keys(options);
const search=new URLSearchParams(location.search);
const frame=window.frameElement?.dataset.walkPage==='study';
const oldLink=search.has('costMultiplier');
const sampleTrips={full:'kapolei-downtown',retained:'kapolei-downtown',buses:'kahuku-downtown',ewa:'ewa-downtown',hickam:'iroquois-hickam',east:'kapolei-downtown',north:'haleiwa-downtown',windward:'kaneohe-downtown'};
const marketIndex=id=>data.markets.findIndex(m=>m.id===id);
const roadOptions=[['urban','Urban roads'],['all','All U.S. locations'],['off','Exclude road impacts']];
const hours=[['day','5:30 pm'],['late','9:30 pm']];
const byName=(a,b)=>a[1].localeCompare(b[1],'en-US');
const tabs=[...$('perspectives').querySelectorAll('button')];
let view='home', routePicked=false;
fill('package',packages.map(k=>[k,options[k][0]]));
fill('route',data.markets.map((m,i)=>[i,m.from+' ↔ '+m.to]).sort(byName));
fill('origin',origins.map((m,i)=>[i,m.from]).sort(byName));
fill('workplace',data.employers.map((name,i)=>[i,name]));
for(const id of ['budget','work-budget'])fill(id,data.limits.map(l=>[l,l+' minutes']));
for(const id of ['return-hour','work-hour'])fill(id,hours);
for(const id of ['health-road','return-road'])fill(id,roadOptions);

function assumptions(){
 return {hour:val('return-time')===''?20.1:Math.max(0,Math.min(100,num('return-time'))),
  realization:num('return-benefits')/100,cost:num('return-cost'),rate:num('return-discount'),scope:val('accounting'),
  reuse:num('reuse')/100,waiting:num('wait-multiple'),timed:val('investment-wait')==='timed',road:val('return-road'),useLedger:val('receipt-mode')==='ledger',revenue:num('net-fare')};
}
const line=(points,cls)=>`<polyline points="${points.join(' ')}" class="${cls}"/>`;
const coast=data.island.map(ring=>'M'+ring.join('L')+'Z').join('');
const context=data.segments.filter(s=>s.mode!=='ferry').map(s=>line(s.points,'')).join('');
function pin([x,y],name,start){
 const label=name.split(' · ')[0].replace('Downtown Honolulu','Downtown').replace(' ferry connection','').replace(' / Pearl Harbor–Hickam','');
 const dx=x>356?-15:15,dy=start?-23:34;
 const ty=y<58?y+33:y>468?y-18:y+dy;
 return `<circle cx="${x}" cy="${y}" r="11" fill="white" stroke="#214d40" stroke-width="4"/>
   <circle cx="${x}" cy="${y}" r="5" fill="${start?'#214d40':'#b1da82'}"/>
   <text x="${x+dx}" y="${ty}" text-anchor="${dx<0?'end':'start'}">${label}</text>`;
}
function routeMap(m,trip){
 const segments=(trip?.path||[]).map(i=>data.segments[i]);
 const path=segments.map(s=>line(s.points,s.mode)).join('');
 const halo=segments.map(s=>line(s.points,'under')).join('');
 const colors={rail:'Rail',bus:'Bus',ferry:'Ferry'};
 const modes=[...new Set(segments.map(s=>s.mode))];
 const labels=modes.map(s=>`<span class="${s}">${colors[s]}</span>`).join('');
 const title=trip?`${m.from} to ${m.to} via ${trip.lines}`:`No morning path from ${m.from} to ${m.to}`;
 const close=Math.hypot(m.start[0]-m.end[0],m.start[1]-m.end[1])<155;
 const all=segments.flatMap(s=>s.points).concat([m.start,m.end]);
 const xs=all.map(p=>p[0]),ys=all.map(p=>p[1]);
 const left=Math.min(...xs),top=Math.min(...ys);
 const width=Math.max(100,(Math.max(...xs)-left)*1.65,(Math.max(...ys)-top)*2.1);
 const height=width*0.78;
 const zoom=close&&width<450;
 const box=zoom?[left+(Math.max(...xs)-left-width)/2,top+(Math.max(...ys)-top-height)/2,width,height].join(' '):'-4 8 650 509';
 const city=(x,y,text)=>[m.start,m.end].every(p=>Math.hypot(x-p[0],y-p[1])>122)?`<text class="city" x="${x}" y="${y}">${text}</text>`:'';
 const pins=zoom?[m.start,m.end].map(([x,y],i)=>`<circle cx="${x}" cy="${y}" r="${width*.014}" fill="${i?'#bce17f':'white'}" stroke="#214d40" stroke-width="${width*.005}"/>`).join(''):pin(m.start,m.from,true)+pin(m.end,m.to,false);
 put('route-map',`<div class="map-label"><span>7:30 am · ${zoom?'Local view':'Oʻahu'}</span><div>${labels}</div></div>
   <svg viewBox="${box}" role="img" aria-label="${title}" preserveAspectRatio="xMidYMid meet">
    <defs><pattern id="isle-grid" width="35" height="35" patternUnits="userSpaceOnUse"><path d="M0 35V0H35" fill="none" stroke="#d5e5df" stroke-width="1"/></pattern>
    <clipPath id="coast"><path d="${coast}" clip-rule="evenodd"/></clipPath></defs>
    <rect x="-500" y="-500" width="1600" height="1600" fill="url(#isle-grid)"/>
    <path d="${coast}" fill="#f9fbf1" stroke="#adc5b2" stroke-width="1.6" fill-rule="evenodd"/>
    <g clip-path="url(#coast)" fill="none" class="context">${context}</g>
    ${zoom?'':city(182,126,'Haleʻiwa')+city(452,300,'Kāneʻohe')+city(246,276,'Mililani')+city(80,295,'Waiʻanae')+city(409,469,'Honolulu')}
    <g fill="none" class="active-path">${halo}${path}</g>${pins}
   </svg>
   <figcaption>${trip?`<b>${trip.lines}</b> <span>${m.from} → ${m.to}</span>`:'No morning connection in this design'}</figcaption>`);
}
function home(key){
 const mIndex=num('route'),days=num('commutes'),parking=num('parking'),cap=num('cap'),rate=num('mileage')/100/1.609344;
 const mode=val('travel-mode'),timed=val('home-wait')==='timed',miss=num('delay');
 const free=val('home-policy')==='free',rider=val('home-card');
 const travel=household(key,mIndex,{mode,timed,days,parking,cap,rate,miss,rider,policy:val('home-policy'),ferry:num('home-ferry')});
 $('home-cap-field').hidden=free||!RIDERS[rider][3];
 $('home-ferry-field').hidden=free||!travel.ferry;
 set('home-ferry-value',num('home-ferry')?dollar(num('home-ferry')):'Included');
 const {a,b,market,minutes,cash,costA,fare,possible}=travel;
 const cashLabel=cash<0?'more in travel costs':'less in travel costs';
 set('trips-value',days);set('parking-value',dollar(parking));set('cap-value',dollar(cap));
 set('delay-value',miss+' min');set('mileage-value',n(num('mileage'),1)+'¢');
 for(const id of ['parking','mileage']){
  $(id).disabled=mode!=='drive';$(id).parentElement.hidden=mode!=='drive';
 }
 const duration=Math.abs(minutes)<60?n(Math.abs(minutes))+' min':n(Math.abs(minutes)/60,1)+' hr';
 put('home-results',possible?metric('$'+n(Math.abs(cash)),Math.abs(cash)<.005?'change in travel costs':cashLabel)+
   metric(duration,Math.abs(minutes)<.5?'change in travel time':minutes<0?'longer in transit':'saved in travel time'):
   metric('—',!b[0]||!b[1]?'No proposed round trip':'No current transit round trip'));
 const travelRow=(title,value,walk,wait,kind)=>({title,value,walk,wait,kind});
 const tripRow=(t,label,delay=0)=>travelRow(label,t?legTime(t,timed)+delay:null,t?.walk||0,t?t.wait-(timed?t.cut:0)+delay:0,'transit');
 const rows=[travelRow('Drive alone',market.drive,0,0,'auto'),tripRow(a[0],'Current transit'),tripRow(b[0],'Proposed transit',miss)];
 const max=Math.max(...rows.map(r=>r.value||0));
 put('home-chart',`<div class="kicker">Morning travel time · one way</div>${rows.map(r=>`<div class="duration ${r.kind}">
   <div><span>${r.title}</span><b>${r.value===null?'No route':n(r.value)+' min'}</b></div>
   <div class="strip">${r.value===null?'':[[r.walk,'walk'],[r.wait,'wait'],[r.value-r.walk-r.wait,'ride']].map(([v,cls])=>`<i class="${cls}" style="width:${Math.max(0,v/max*100)}%"></i>`).join('')}</div>
   </div>`).join('')}<div class="time-key"><span class="walk">Walking</span><span class="wait">Waiting &amp; delays</span><span class="ride">Ride &amp; transfers</span></div>`);
 const timeText=(t,extra=0)=>t?n(legTime(t,timed)+extra)+' min':'unavailable';
 set('home-readout',`5:30 pm return · ${mode==='drive'?'Drive '+n(market.returnDrive)+' min':'Current transit '+timeText(a[1])} · Proposed transit ${timeText(b[1],miss)}. ${possible?`Monthly cost · ${dollar(costA)} today → ${dollar(fare)} proposed.`:'Both directions need service to calculate monthly savings.'}`);
 set('home-costs',`${n(miles(market.km),1)} miles each way by car. ${mode==='drive'?`Vehicle use and parking cost ${dollar(costA)} over ${days} days.`:'Current fares use the selected HOLO card.'} ${b[0]&&b[1]?`Proposed travel costs ${dollar(fare)} over ${days} days.`:''}`);
 if($('route-map').dataset.route!==key+mIndex){
  $('route-map').dataset.route=key+mIndex;
  routeMap(market,b[0]);
 }
 const sample=marketIndex(sampleTrips[key]);
 const m=data.markets[sample];
 $('example').hidden=sample===mIndex;
 set('example',`Try ${m.from} ↔ ${m.to} →`);
}


function compareRows(rows){
 return `<table class="number-compare"><thead><tr><th>Within ${val('budget')} min</th><th>Today</th><th>Proposed</th><th>Change</th></tr></thead><tbody>${rows.map(([label,a,b])=>`<tr><th>${label}</th><td>${n(a)}</td><td>${n(b)}</td><td class="${b<a?'loss':'gain'}">${signed(b-a)}</td></tr>`).join('')}</tbody></table>`;
}
function accessGraphic(label,a,b,suffix,place){
 const max=Math.max(...a,...b,1),i=data.limits.indexOf(num('budget'));
 return `<div class="catchment">
  <div><span class="kicker">${label}</span>
   <h3>${place}</h3>
   <div class="access-value">${n(b[i])}</div>
   <p>${signed(b[i]-a[i])} ${suffix} within ${data.limits[i]} minutes each way</p>
  </div>
  <div class="access-graph"><div class="chart-legend"><span>Current service</span><span>${options[val('package')][0]}</span></div>
   ${data.limits.map((t,j)=>`<div class="access-pair ${j===i?'picked':''}">
    <b>${t} min</b><div><div><i style="width:${100*a[j]/max}%"></i><span>${n(a[j])}</span></div>
    <div><i style="width:${100*b[j]/max}%"></i><span>${n(b[j])}</span></div></div></div>`).join('')}
  </div></div>`;
}
function access(key){
 const o=num('origin'),i=num('workplace'),late=val('return-hour')==='late',limit=num('budget');
 const {a,b,enter,exit}=reach(key,o,i,limit,late,val('town-wait')==='timed');
 const {current}=data.results,selected=data.results[key],index=late?1:0;
 put('community-result',accessGraphic('Jobs within reach',current.reach[o][index].jobs,selected.reach[o][index].jobs,'jobs',`From ${origins[o].from}`)+
   compareRows([['All jobs',a.jobs,b.jobs],['Retail jobs',a.retail,b.retail],['Public schools',a.schools,b.schools],['Hospitals',a.hospitals,b.hospitals]]));
 put('business-result',accessGraphic('Workers within reach',current.workers[i][index],selected.workers[i][index],'workers',`To ${data.employers[i]}`)+
 `<p class="fine">From home to this workplace and back. Counts use the home blocks of workers with a primary job in the 2024 Census employment data. They measure potential access, regardless of job openings or availability to work. <a href="#source-census">Census source</a></p>`);
 put('town-results',`<h4>Downtown Honolulu · morning only</h4><strong>${a.served.length} → ${b.served.length} of ${origins.length} origins</strong>
  <p>Within ${limit} minutes at 7:30 am. Each starting point counts once, regardless of population.</p>
  ${enter.length?`<p><b>Newly in reach</b> · ${enter.join(', ')}</p>`:''}
  ${exit.length?`<p class="loss"><b>Outside the limit now</b> · ${exit.join(', ')}</p>`:''}`);
}
const names={driverTime:'Time for people with a driving option',driving:'Avoided driving costs',riderTime:'Existing transit riders’ time',
  delay:'Delay for other road users',safety:'Crash risk borne by others',noise:'Road noise'};
function wellbeing(impact,o){
 const q=estimate(impact,{...o,scope:'expanded',realization:1});
 const amount=v=>Math.abs(v)>1e6?n(Math.abs(v)/1e6,2)+'M':n(Math.abs(v));
 put('miles',metric(amount(q.carMiles),q.carMiles<0?'added car-miles':'fewer car-miles')+
   metric(amount(q.busMiles),q.busMiles<0?'fewer bus-miles':'added bus-miles')+
   metric(n(impact.gained),'newly served trips / weekday')+metric(n(impact.lost),'trips losing service / weekday'));
 const total=f=>Object.values(q.effects).reduce((s,x)=>s+x[f],0);
 const line=(title,x)=>`<tr><th>${title}</th><td>${signed(x.avoided,money)}</td><td>${signed(-x.added,money)}</td><td class="${x.net<0?'loss':'gain'}">${signed(x.net,money)}</td></tr>`;
 put('road-table',o.road==='off'?'<p class="scope-warning">Road impacts are excluded. Choose a road setting to price changes in delay, risk and noise.</p>':
  `<table class="number-compare"><thead><tr><th>Annual value</th><th>Cars</th><th>Buses</th><th>Net effect</th></tr></thead><tbody>${Object.entries(q.effects).map(([k,x])=>line(names[k],x)).join('')}
  ${line('Combined',{avoided:total('avoided'),added:total('added'),net:total('net')})}</tbody></table>`);
 put('well-summary',`<div><h4>Who spends more time traveling?</h4><p>${impact.slower} of 54 travel pairs show longer total trips for the group with a driving option. Service gains and losses above compare existing riders in the same direction and time window.</p></div>
  <div><h4>What about walking?</h4><p>${n(Math.abs(impact.drivers.walk+impact.riders.walk))} ${impact.drivers.walk+impact.riders.walk>0?'fewer':'more'} hours on foot a year for the two groups combined. Safe crossings and shade matter. These hours don’t automatically translate into health savings.</p></div>
  <div><h4>What else runs?</h4><p>The plan changes annual train mileage by ${signed(miles(impact.railKm))} and ferry mileage by ${signed(miles(impact.ferryKm))}. Their noise and emissions still need estimates.</p></div>`);
}
function investment(impact,o){
 const q=estimate(impact,o),basic=o.scope==='original';
 $('extra-costs').hidden=basic;
 $('reuse-field').hidden=!impact.reuse;
 set('credit-value',n(o.reuse*100)+'%');
 set('reuse-note',impact.reuse?`${money(q.credit)} of ${money(impact.reuse)} removed before cost adjustments. Full reuse assumes no upgrades.`:'This design leaves the existing Skyline corridor in place at no new capital cost.');
 set('return-cost-value',n(o.cost,1)+'×');set('return-benefits-value',n(o.realization*100)+'%');
 set('return-ratio',q.ratio===null?'—':q.ratio.toFixed(3)+'×');
 const duration=h=>`${n(Math.abs(h)*o.realization)} hours ${h<0?'lost':'saved'}`+(!basic&&o.waiting>1?' · time outside vehicles valued at 2×':'');
 const labels={
   driverTime:duration(q.driverHours),
   driving:`${n(q.carMiles*o.realization)} fewer vehicle-miles`,
   riderTime:duration(q.riderHours)+` · ${n(impact.matched)} comparable trips per weekday`
 };
 put('benefit-detail',`<div class="kicker">Counted each year</div><h3>${money(Math.abs(q.benefit))} in annual ${q.benefit<0?'net losses':'benefits'}</h3>
   ${Object.entries(q.items).map(([k,v])=>row(names[k]+(labels[k]?`<small>${labels[k]}</small>`:''),signed(v,money),v<0?'loss':'')).join('')}
   ${row('Upfront construction &amp; fleet',money(q.capital),'spending')}${row('Added annual operations',money(q.operating))}`);
 set('return-verdict',q.ratio<1?'The savings counted for this sample fall short of the full design cost.':'The benefits counted here cover the design cost.');
 const max=Math.max(q.pvCosts,q.pvBenefits,1);
 put('return-bars',[['Benefits',q.pvBenefits],['Costs',q.pvCosts]].map(([label,v],i)=>`<div class="return-bar"><span>${label}</span><div class="bar-track"><div class="bar-fill ${i?'cost':''}" style="width:${Math.max(0,v)/max*100}%"></div></div></div>`).join(''));
 set('return-benefit-total',money(q.pvBenefits));set('return-cost-total',money(q.pvCosts));set('return-npv',money(q.npv));
 set('return-break-even',`At ${n(o.rate*100,1)}% over 30 years, breaking even takes ${money(q.annualRequired)} a year. ${q.annualRequired>q.benefit?money(q.annualRequired-q.benefit)+' in annual benefits remains uncovered.':''}`);
 set('fare-value',dollar(o.revenue));$('manual-receipts').hidden=o.useLedger;
 put('funding',row('Additional weekday journeys',n(impact.passengers*o.realization))+(o.useLedger?row('Current annual receipts · sample',money(impact.baseReceipts))+row('Design annual receipts · sample',money(impact.baseReceipts+q.fares)):'')+row('Annual change in fare receipts',money(q.fares))+row('Change in annual operating funding',money(q.funding))+
  row('Added fares as a share of project costs',q.receiptsShare===null?'—':n(q.receiptsShare*100,2)+'%')+
  row('Net public cash flow · 30-year present value',money(q.publicPV)));
}
function comparisons(o){
 const k=val('package'),sort=val('order');
 const scores=packages.map(id=>{
   const x=data.results[id].impact;
   return {id, ...estimate(x,o),cars:x.carTrips};
 }).sort((a,b)=>(['capital','operating'].includes(sort)?1:-1)*(a[sort]-b[sort]));
 const max=Math.max(...scores.map(r=>r.cars),1);
 put('compare-body',scores.map(r=>`<tr class="${k===r.id?'selected':''}"><th scope="row"><button type="button" data-package="${r.id}" aria-pressed="${k===r.id}">${options[r.id][0]} <span aria-hidden="true">${k===r.id?'✓':'→'}</span></button></th>
 <td data-col="Fewer trips / day"><div>${n(r.cars)}<i style="width:${100*r.cars/max}%"></i></div></td>
 <td data-col="Upfront">${money(r.capital)}</td><td data-col="Added cost / yr">${money(r.operating)}</td><td data-col="Benefit / yr" class="${r.benefit<0?'loss':''}">${money(r.benefit)}</td><td data-col="Per dollar">${r.ratio.toFixed(3)}×</td></tr>`).join(''));
 const delta=estimate(data.connectorChange,o);
 put('increment',`<b>What do the neighborhood connections add?</b> Compared with the full network retaining local buses, the redesign removes another ${n(data.connectorChange.carTrips)} car trips per weekday. It adds ${money(delta.capital)} upfront and ${money(delta.operating)} a year to run. The extra annual benefit is ${money(delta.benefit)}. Each comparison matches its own riders, so this value can differ from subtracting the two rows.`);
}


const defaults={
 package:'full',route:marketIndex('kapolei-downtown'),'travel-mode':'drive','home-wait':'normal',
 'home-card':'adult','home-ferry':0,'home-policy':'custom','receipt-mode':'ledger',commutes:20,parking:0,mileage:38.624256,cap:90,delay:0,origin:origins.findIndex(m=>m.id==='kapolei-downtown'),
 budget:60,'work-budget':60,'work-hour':'day','return-hour':'day',workplace:0,'town-wait':'normal',
 order:'cars','return-road':'urban','health-road':'urban',accounting:'expanded','wait-multiple':1,'investment-wait':'normal',
 'return-cost':1,'return-discount':.07,'return-time':20.1,'return-benefits':100,reuse:0,'net-fare':0
};
function setValues(values){for(const [id,v] of Object.entries(values))$(id).value=v}
function render(){
 const key=val('package'),o=assumptions(),impact=data.results[key].impact;
 set('package-description',options[key][1]);
 if(view==='home')home(key);
 if(view==='community'||view==='business')access(key);
 if(view==='health')wellbeing(impact,o);
 investment(impact,o);
 if(!$('all-options').hidden)comparisons(o);
 const notes={
  home:'This comparison uses typical waits or the first wait you select. The trip planner checks scheduled departures, so times can differ.',
  community:'2024 Census jobs and state facility locations. Retail is part of the job total.',
  business:'Workplace and neighborhood comparisons share the same time limit and return departure.',
  health:'Annual road effects use full travel volumes. Changes in journey coverage are shown per weekday.',
  investment:'These settings also apply to Compare all 8. Saved designs stay separate.'
 };
 set('view-note',notes[view]);
 for(const input of $('impact').querySelectorAll('[type="range"]')){
   input.style.setProperty('--progress',(Number(input.value)-Number(input.min))/(Number(input.max)-Number(input.min))*100+'%');
 }
}
function selectView(id,focus=false){
 if(!tabs.some(tab=>tab.id==='tab-'+id))return;
 view=id;
 for(const tab of tabs){
   const active=tab.id==='tab-'+view;
   tab.setAttribute('aria-selected',String(active));
   tab.tabIndex=active?0:-1;
   $(tab.getAttribute('aria-controls')).hidden=!active;
 }
 render();
 if(focus)$('tab-'+id).focus({preventScroll:true});
}
function comparisonOpen(open){
 $('all-options').hidden=!open;
 $('compare-all').setAttribute('aria-expanded',String(open));
 put('compare-all',open?'Close comparison <span aria-hidden="true">↑</span>':'Compare all 8 <span aria-hidden="true">↓</span>');
 if(open)comparisons(assumptions());
}
function revealPanel(){
 const target=$('impact');
 if(target.getBoundingClientRect().top<0)target.scrollIntoView({block:'start',behavior:'instant'});
}
for(const [i,tab] of tabs.entries()){
 const change=j=>{
   const id=tabs[(j+tabs.length)%tabs.length].getAttribute('aria-controls');
   selectView(id,true);
   if($('perspectives').getBoundingClientRect().top<0)$('perspectives').scrollIntoView({block:'start',behavior:'instant'});
 };
 tab.onclick=()=>change(i);
 tab.onkeydown=e=>{
   const key={ArrowLeft:i-1,ArrowRight:i+1,Home:0,End:tabs.length-1}[e.key];
   if(key!==undefined){e.preventDefault();change(key)}
 };
}
$('compare-all').onclick=()=>comparisonOpen($('all-options').hidden);
$('compare-body').onclick=event=>{
 const btn=event.target.closest('tr')?.querySelector('[data-package]');
 if(!btn)return;
 setPackage(btn.dataset.package);
 comparisonOpen(false);
 selectView(view,true);revealPanel();
};
$('compare-settings').onclick=()=>{
 comparisonOpen(false);selectView('investment',true);revealPanel();
};
function setPackage(id){
 $('package').value=id;
 if(!routePicked)$('route').value=marketIndex(sampleTrips[id]);
}
$('example').onclick=()=>{routePicked=false;setPackage(val('package'));render()};
$('reset-impact').onclick=()=>{routePicked=false;setValues(defaults);comparisonOpen(false);render();revealPanel()};
$('reset-return').onclick=()=>{
 for (const el of $('investment').querySelectorAll('input,select'))el.value=defaults[el.id];
 $('health-road').value=defaults['health-road'];render();
};
const sync=[['health-road','return-road'],['work-budget','budget'],['work-hour','return-hour']];
$('impact').addEventListener('input',e=>{
 const input=e.target;
 if(!input.matches('input,select'))return;
 if(input.id==='route')routePicked=true;
 if(input.id==='package')setPackage(input.value);
 for(const pair of sync)if(pair.includes(input.id))$(pair.find(k=>k!==input.id)).value=input.value;
 render();
});
$('return-time').onchange=()=>{$('return-time').value=assumptions().hour;render()};
$('export-compare').onclick=()=>{
 const o=assumptions();
 const rows=[['Investment','Compared with','Fewer weekday car trips','Additional trips served','Trips losing service','Construction USD','Operating USD per year','Driver time USD','Driving costs USD','Existing transit time USD','Congestion USD','External crash risk USD','Noise USD','Annual benefit USD','Discounted benefits USD','Discounted costs USD','NPV USD','Sample benefit per dollar','Annual change in fare receipts USD','Annual change in operating funding USD','Scope','Value USD per hour','Benefits realized','Cost factor','Discount rate','Years','Wait multiplier','First wait ceiling (minutes)','Road rates','Reuse credit applied before cost factor USD','Receipt basis or manual USD per additional journey','Net public PV USD','Added fare receipts as a share of project costs']];
 for(const k of [...packages,'connectors']){
   const incremental=k==='connectors',x=incremental?data.connectorChange:data.results[k].impact;
   const q=estimate(x,o),v=q.items,expanded=o.scope==='expanded';
   rows.push([incremental?'Neighborhood connections':options[k][0],incremental?options.retained[0]:'Current service',x.carTrips,x.gained,x.lost,q.capital,q.operating,v.driverTime,v.driving,v.riderTime,v.delay,v.safety,v.noise,q.benefit,q.pvBenefits,q.pvCosts,q.npv,q.ratio,q.fares,q.funding,o.scope,o.hour,o.realization,o.cost,o.rate,30,expanded?o.waiting:1,expanded&&o.timed?5:'',expanded?o.road:'off',q.credit,o.useLedger?'HOLO by trip and rider group':o.revenue,q.publicPV,q.receiptsShare]);
 }
 const csv=rows.map(r=>r.map(v=>typeof v==='number'?+v.toFixed(6):'"'+String(v??'').replaceAll('"','""')+'"').join(',')).join('\r\n');
 const link=document.createElement('a');link.download='oahu-investments.csv';
 link.href=URL.createObjectURL(new Blob(['\uFEFF'+csv],{type:'text/csv;charset=utf-8'}));
 link.click();setTimeout(()=>URL.revokeObjectURL(link.href),30000);
};
setValues(defaults);
if(frame||oldLink)$('accounting').value='original';
const param=Number(search.get('costMultiplier'));
if(param>=.5&&param<=2)$('return-cost').value=param;
const preset=search.get('design');
if(packages.includes(preset))setPackage(preset);
const tab=search.get('view');
selectView(frame||oldLink?'investment':tabs.some(t=>t.id==='tab-'+tab)?tab:'home');
if(search.get('compare')==='all')comparisonOpen(true);

// The resident examples use the same route index and wait assumption as the
// household panel. Keep any custom investment settings when opening a package.
startDecisions((key,market,delay,mode)=>{
  if(market){
    routePicked=true;
    setValues({route:marketIndex(market),'travel-mode':mode,'home-wait':'normal',delay});
  }
  setPackage(key);
  comparisonOpen(false);
  selectView(market?'home':'investment',true);
  $('impact').scrollIntoView({block:'start'});
});

// Keep citations and direct source links usable when the bibliography is folded.
function revealCitation() {
 const target = document.getElementById(location.hash.slice(1));
 const sources = target?.closest("#case-sources");
 if (!sources || sources.open) return;
 sources.open = true;
 target.scrollIntoView({block:"start"});
}
window.addEventListener("hashchange",revealCitation);
revealCitation();
