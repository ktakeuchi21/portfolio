import {CORRIDORS,corridorStudy,clamp,clock,gains,fmt,money} from './motion-model.js?v=5.7.0';
const modes={car:'Car',bus:'Bus',rail:'Rail'},colors={car:'#2a7887',bus:'#c47531',rail:'#8862b8'};
const cars={
 car:'<path d="M2 19v-5l8-2 7-7h13l8 7 6 2 2 6H2Z"/><path fill="#e5f5ed" d="M14 12l5-5h4v5Zm11 0V7h4l5 5Z"/>',
 bus:'<rect x="1" y="2" width="45" height="18" rx="4"/><path fill="#e5f5ed" d="M4 5h6v7H4Zm8 0h6v7h-6Zm8 0h6v7h-6Zm8 0h5v12h-5Zm7 0h8v7h-8Z"/>',
 rail:'<path d="M1 19V3h19v16Zm21 0V3h14q4 0 6 5l5 10q0 1-4 1Z"/><path fill="#e5f5ed" d="M4 6h6v6H4Zm8 0h6v6h-6Zm13 0h6v6h-6Zm8 0h4v10h-4Zm6 0 3 6h-3Z"/>'
};
const glyph=(id,cls)=>`<svg class="${cls}" viewBox="0 0 48 26" fill="${colors[id]}" aria-hidden="true">${cars[id]}<g fill="#213831"><circle cx="11" cy="20" r="3.5"/><circle cx="36" cy="20" r="3.5"/></g></svg>`;
export const bar=(v,max,color)=>`<div class="meter"><i style="width:${clamp(100*v/(max||1),0,100)}%;--bar:${color}"></i></div>`;
export const stat=(title,value)=>`<div class="stat"><span>${title}</span><strong>${value}</strong></div>`;
export function raceData(s){
  return corridorStudy(s.preset,s.corridor,s.depart/3600,s.explorer?.config,s.dayType==='weekday',s.result?.lanePlan);
}
// With a fixed corridor cohort, the simulator assigns new transit riders
// from the car stream. The two outside sets of bands therefore balance.
function shifts(rows,total){
  const car=rows.find(r=>r.id==='car'),leaving=Math.max(0,car.from-car.people);
  const h=235,gap=21,space=h-gap*(rows.length-1);
  let left=0,right=0,split=car.people/total*space;
  const paths=[],nodes=[];
  const ribbon=(a,b,size,color,shift=false)=>{
    if(size<.00001)return;
    paths.push(`<path d="M0 ${a} C131 ${a},119 ${b},250 ${b} v${size} C119 ${b+size},131 ${a+size},0 ${a+size}Z" fill="${color}" opacity="${shift?.92:.33}"/>`);
    if(shift)paths.push(`<path class="transfer-tick" d="M0 ${a+size/2} C131 ${a+size/2},119 ${b+size/2},250 ${b+size/2}" stroke="white" fill="none" stroke-dasharray="4 9" stroke-width="1.5"/>`);
  };
  for(const m of rows){
    const w=m.from/total*space,v=m.people/total*space,newRiders=Math.max(0,v-w);
    ribbon(left,right+newRiders,Math.min(w,v),colors[m.id]);
    if(newRiders>0){ribbon(split,right,newRiders,colors[m.id],true);split+=newRiders}
    nodes.push(`<rect x="0" y="${left}" width="6" height="${w}" fill="${colors[m.id]}"/><rect x="244" y="${right}" width="6" height="${v}" fill="${colors[m.id]}"/>`);
    left+=gap+w;right+=gap+v;
  }
  const edge=prop=>`<div class="flow-counts">${rows.map(m=>`<div style="flex:${m[prop]};color:${colors[m.id]}"><b>${modes[m.id]}</b><strong>${fmt(m[prop])}</strong></div>`).join('')}</div>`;
  return `<h3>Who switches to transit?</h3>
    <div class="note">${fmt(leaving)} of ${fmt(total)} travelers switch from driving to transit this hour.</div>
    <div class="flow-sides"><strong>Current</strong><strong>Plan</strong></div>
    <div class="mode-flow">${edge('from')}<svg viewBox="0 0 250 ${h}" preserveAspectRatio="none" aria-hidden="true">${paths.join('')+nodes.join('')}</svg>${edge('people')}</div>
    <div class="mode-deltas">${rows.map(m=>`<span><i class="swatch" style="--swatch:${colors[m.id]}"></i>${modes[m.id]} <b>${m.people-m.from>.5?'+':''}${fmt(Math.round(m.people-m.from))}</b></span>`).join('')}</div>`;
}
// Allocate fractional passengers by largest remainder, keeping the displayed
// total equal to the sum of its visible rows. Travel calculations stay exact.
export function integerCounts(rows,key,total){
  const ordered=rows.map((m,i)=>({i,part:m[key]-Math.floor(m[key])})).sort((a,b)=>b.part-a.part);
  const values=rows.map(m=>Math.floor(m[key]));
  const remainder=Math.round(total)-values.reduce((a,b)=>a+b,0);
  for(const item of ordered.slice(0,Math.max(0,remainder)))values[item.i]++;
  return values;
}
function countsFor(rows,baseline,plan){
  const counts={from:integerCounts(rows,'from',baseline.people),people:integerCounts(rows,'people',plan.people),
    queue:integerCounts(rows,'queue',plan.unservedPeople),oldQueue:integerCounts(rows,'oldQueue',baseline.unservedPeople)};
  return rows.map((row,i)=>({...row,...Object.fromEntries(Object.keys(counts).map(key=>[key,counts[key][i]]))}));
}
function queues(rows,baseline,plan){
  const scale=Math.max(10,Math.ceil(Math.max(baseline,plan)/1100)*10);
  const figures=(n,id)=>`<div class="figures" style="color:${colors[id]}" aria-hidden="true">${Array.from({length:Math.ceil(n/scale)},(_,i)=>`<svg viewBox="0 0 12 24" style="opacity:${clamp(n/scale-i,.15,1)}"><circle fill="currentColor" cx="6" cy="3.5" r="3"/><path d="M1 16V10Q1 7.5 4 7.5H8Q11 7.5 11 10V16H9V23H6.75L6 17L5.25 23H3V16Z" fill="currentColor"/></svg>`).join('')}</div>`;
  return `<h3>Who is still waiting?</h3>
    <p class="note">People above capacity for this departure hour. Each figure represents about ${scale} people.</p>
    <div class="wait-row"><span></span><b>Current</b><b>Plan</b></div>
    ${rows.map(m=>`<div class="wait-row"><b>${modes[m.id]}</b>${[m.oldQueue,m.queue].map(n=>`<div><strong>${fmt(n)}</strong>${figures(n,m.id)}</div>`).join('')}</div>`).join('')}
    <div class="wait-row"><b>Total</b><strong>${fmt(baseline)}</strong><strong>${fmt(plan)}</strong></div>`;
}
export function race(s,host,side,pauseClock){
  const {rows:raw,baseline:b,scenario:n}=s.race=raceData(s);
  const rows=countsFor(raw,b,n);
  const corridor=CORRIDORS.find(c=>c.id===s.corridor),label=corridor.name.split(' → ')[0],dir=n.direction==='inbound';
  const time=r=>clock(s.depart+Math.round(r.time)*60);
  const delta=x=>Math.abs(x)<.05?'No change':fmt(Math.abs(x),1)+' min '+(x<0?'earlier':'later');
  const chosen=s.race.chosen,imported=s.preset==='explorer'?s.explorer:null;
  const cap=Number(imported?.capitalFactor)||1,ops=Number(imported?.operatingFactor)||1;
  host.innerHTML=`<div class="line-head"><h2>${dir?label+' → Honolulu':'Honolulu → '+label}</h2><span class="note">Leaves at ${clock(s.depart)}</span></div>
    <div class="switches race-tabs" role="group" aria-label="Commute display">
      <button type="button" data-display="race">Trip race</button>
      <button type="button" data-display="shift">Mode shift</button>
      <button type="button" data-display="queue">Queues</button>
    </div>
    <section data-chart="race">
    <h3>Who gets there first?</h3><div class="note">Each vehicle shows progress through the entire trip. Gray shows the current setup.</div>
    ${rows.map(m=>`<div class="race-row"><span>${modes[m.id]}</span><div class="race-route ${m.id}"><span class="arrival"></span><div>${glyph(m.id,'old')+glyph(m.id,'new')}</div></div>
    <div class="race-result"><strong>${time(m)}</strong><small class="${m.delta>.05?'loss':''}">${delta(m.delta)}</small></div></div>`).join('')}
    <div class="note">${rows.some(r=>r.id==='rail')?(chosen.railExtension?'Rail continues into town.':'Rail includes a connecting bus at Kalihi.'):'No rail journey in this corridor at the chosen hour.'}</div>
    </section>
    <section data-chart="shift">${shifts(rows,n.people)}</section>
    <section data-chart="queue">${queues(rows,b.unservedPeople,n.unservedPeople)}</section>
    <section data-chart="race"><h3>People departing this hour</h3>
    <div class="mode-row"><b>Mode</b><b>Current → plan</b><b>Queued in plan</b></div>
    ${rows.map(m=>`<div class="mode-row"><b>${modes[m.id]}</b><div>${fmt(m.from)} → ${fmt(m.people)}${bar(m.people,n.people,colors[m.id])}</div><div>${fmt(m.queue)}${bar(m.queue,Math.max(b.unservedPeople,n.unservedPeople),'#be5739')}</div></div>`).join('')}</section>`;
  const display=k=>{
    s.raceView=k;
    for(const el of host.querySelectorAll('[data-chart]'))el.hidden=k!==el.dataset.chart;
    for(const el of host.querySelectorAll('[data-display]'))el.setAttribute('aria-pressed',k===el.dataset.display);
    document.getElementById('scrub').hidden=k!=='race';
    if(k!=='race')pauseClock();
  };
  for(const el of host.querySelectorAll('[data-display]'))el.onclick=()=>display(el.dataset.display);
  display(s.raceView||'race');
  side.innerHTML=`<span class="small-cap">Average trip</span><strong class="lead-num">${fmt(n.avgTime,1)} min</strong>
  ${stat('Current average',fmt(b.avgTime,1)+' min')+stat('People queued',fmt(b.unservedPeople)+' → '+fmt(n.unservedPeople))+stat('Added capital',money(n.cost.capitalMillions*1e6*cap))+stat('Annual operations change',money(n.cost.annualMillions*1e6*ops))}
  <p>${chosen.transitShift?fmt(Number(chosen.transitShift))+' percentage points shift from cars to transit by assumption.':'Travel choices held constant.'} Each departure hour is independent. ${n.zipperActive?'Zipper lane active.':''}</p>`;
  s.racers=rows.map((m,i)=>({now:host.querySelectorAll('.race-route .new')[i],old:host.querySelectorAll('.race-route .old')[i],time:m.time,base:m.time-m.delta}));
  s.maxRace=Math.ceil(Math.max(...rows.map(m=>Math.max(m.time,m.time-m.delta))))*60;
}
export function progress(s){
  for(const m of s.racers){
    m.now.style.left=clamp(s.elapsed/(60*m.time),0,1)*100+'%';
    m.old.style.left=clamp(s.elapsed/(60*m.base),0,1)*100+'%';
  }
}
export function impact(s,host,side,name){
  const {days,people,daily,minutes,origin}=s.back;
  const individual=minutes*2*days/60,house=individual*people;
  const forGroup=o=>gains(s.reference,s.result,o,days,s.result.config.drivingCostPerKm);
  const neighborhood=forGroup(origin),all=forGroup('all');
  const title=hours=>hours<0?'hours added':'hours saved';
  const tile=hours=>`<strong class="big">${fmt(Math.abs(hours),1)}</strong><p>${title(hours)} per year</p>`;
  const group=(label,g)=>`<div><span class="small-cap">${label}</span><strong class="lead-num">${fmt(Math.abs(g.hours))}</strong><span>${title(g.hours)} per year</span><span class="note">${money(Math.abs(g.cost))} in ${g.cost<0?'added driving costs':'driving savings'} · ${fmt(Math.abs(g.vehicles))} ${g.vehicles<0?'more':'fewer'} daily car trips</span></div>`;
  host.innerHTML=`<div class="line-head"><h2>A year of commuting</h2><span class="note">${fmt(days)} round trips per person</span></div>
    <div class="time-balance"><div class="balance"><div><span class="small-cap">One commuter</span>${tile(individual)}<p class="note">${fmt(individual/24,1)} full days</p></div>
    <div><span class="small-cap">Your household</span>${tile(house)}<p class="note">${money(Math.abs(daily*people*days))} ${daily<0?'additional travel cost':'net travel savings'}</p></div></div>
    <h3>${fmt(house/8,1)} eight-hour days</h3>
    <div class="days" aria-hidden="true">${Array.from({length:Math.max(30,Math.ceil(house/8))},(_,i)=>`<i style="background:linear-gradient(to right,#3d8066 ${clamp(house/8-i,0,1)*100}%,#dde7dc 0)"></i>`).join('')}</div>
    <p class="note">Each square represents eight household hours.</p></div>
    <div class="time-balance"><h3>Network change from ${s.proposalsOnly?'roads only':'current service'}</h3><div class="balance">${group(name,neighborhood)}${group('All study areas',all)}</div></div>`;
  side.innerHTML=`<span class="small-cap">Network investment</span>${stat('Added capital',money(all.investment))}${stat('Added annual operations',money(all.operations))}<p>Personal values use the sliders. Network totals compare modeled drivers in the same travel markets over ${days} days, including those switching to transit.</p>`;
}
