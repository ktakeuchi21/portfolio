import {data,options,estimate,origins,reach} from './case-impact.js?v=5.7.0';
import {IMPACT} from './data/growth-corridors.js?v=5.2.0';
import {reference} from './data/town-evidence.js?v=5.7.0';
import {NETWORKS} from './growth-inputs.js?v=5.2.0';
import {residents,sources} from './town-residents.js?v=5.7.0';

export {data,options,residents,sources,reference,IMPACT};
export const num=(n,d=0)=>Number.isFinite(n)?n.toLocaleString('en-US',{minimumFractionDigits:d,maximumFractionDigits:d}):'—';
export const minutes=n=>n==null?'No path':num(n)+' min';
export function money(n){
 if(!Number.isFinite(n))return '—';
 const m=Math.abs(n),[scale,suffix]=m>=1e9?[1e9,'B']:m>=1e6?[1e6,'M']:m>=10000?[1e3,'k']:[1,''];
 return (n<0?'−':'')+'$'+num(m/scale,scale===1?(m%1?2:0):2)+suffix;
}
export const percent=n=>num(100*n,1)+'%';
export const byId=id=>residents.find(r=>r.id===id)||residents[0];
export const alignments={original:'As drawn',balanced:'18 revised links',phased:'Defer Windward & Hickam',inland:'Also defer both ferries'};
export function scenario(key){
 const id=Object.hasOwn(options,key)?key:'full',x=data.results[id].impact;
 return {id,title:options[id][0],description:options[id][1],x,q:estimate(x,{useLedger:true})};
}
export function settings(r){
 return {design:'full',alignment:'balanced',year:2025,late:0,way:r.id==='mia'?1:0,market:r.market};
}
export function trip(id,design='full',way=0,delay=0){
 const index=data.markets.findIndex(m=>m.id===id);
 if(index<0||!Object.hasOwn(options,design))return null;
 const m=data.markets[index],reverse=way===1;
 const a=data.results.current.trips[index][+reverse],b=data.results[design].trips[index][+reverse];
 const start=reverse?1050:450,added=b?Math.max(0,Math.min(60,Number(delay)||0)):0;
 const end=b?Math.ceil(start+b.minutes+added):null;
 const arrival=end===null?'—':((Math.floor(end/60)+11)%12+1)+':'+String(end%60).padStart(2,'0')+(end>=720?' pm':' am');
 return {m,a,b,added,end,arrival,way:+reverse,design,from:reverse?m.to:m.from,to:reverse?m.from:m.to,
  drive:reverse?m.returnDrive:m.drive,now:a?.minutes??null,after:b?b.minutes+added:null,legs:b?.rides||[],
  departure:reverse?'5:30 pm':'7:30 am',path:b?.path};
}
export function routeText(t){
 if(!t)return 'Choose one of the modeled trips in the case study.';
 const name=options[t.design][0];
 const base=`${t.from} → ${t.to} at ${t.departure} · driving ${minutes(t.drive)}. Today’s transit ${t.a?'takes '+minutes(t.now):'has no modeled path'}.`;
 if(!t.b)return base+` ${name} has no complete path here in this model. That does not rule out other real services.`;
 return base+` With ${name}, the trip takes ${minutes(t.after)}${t.added?' including '+num(t.added)+' min of extra delay':''} via ${t.b.lines}. ${Math.abs(t.after-t.drive)<.5?'About the same as driving.':num(Math.abs(t.after-t.drive))+' min '+(t.after>t.drive?'slower':'faster')+' than driving.'} These are average, one-way estimates.`;
}
// Share the trip panel's rounding and missing-path rules with the chat.
export function tripChange(t){
 if(!t.b)return 'No complete transit path in this package.';
 if(!t.a)return 'This package adds a path where the sample had none.';
 const diff=t.now-t.after;
 return Math.abs(diff)<.5?'About the same as today’s transit.':`${num(Math.abs(diff))} min ${diff>0?'faster':'slower'} than today’s transit.`;
}

function transfers(t){
 const count=n=>n===0?'no transfers':n===1?'one transfer':n+' transfers';
 const a=t.a.rides.length-1,b=t.legs.length-1;
 return a===b?(a===0?'Both are direct rides.':`Both trips require ${count(a)}.`):`Today’s trip requires ${count(a)}. The proposal requires ${count(b)}.`;
}
function tripCaution(r,t){
 if(t.m.id!==r.market)return '';
 switch(r.id){
  case 'joel':return 'This example can’t confirm a seat or a pre-dawn departure for Joel.';
  case 'mia':return t.way?(t.end>1080?`Arrival at ${t.arrival} misses Mia’s 6 pm pickup by ${t.end-1080} min, even before the final walk.`:`Arrival at ${t.arrival} leaves ${1080-t.end} min for the walk to pickup.`):'Check the return trip against Mia’s 6 pm pickup.';
  case 'sam':return 'Sam still needs a step-free route and a backup if the elevator fails.';
  case 'hana':return 'Hana’s clinic stop and a flexible return trip still need checking.';
  case 'ed':return 'Civilian access at Hickam and onward travel remain unresolved.';
  case 'mei':return 'Mei’s campus pass fee and eligibility still matter.';
  case 'tess':return 'This trip leaves the school crossing untested.';
  case 'isaac':return 'Traffic near the station could still increase, especially at drop-off.';
  case 'ana':return 'Neither sample departure confirms a ride home after Ana’s 11 pm shift.';
  default:return '';
 }
}
export function tripComparison(r,t,detail=false){
 const title=options[t.design][0],route=`${t.from} → ${t.to} at ${t.departure}`;
 const extra=t.added?` including ${num(t.added)} min of extra delay`:'';
 if(!t.a||!t.b){
  const before=t.a?`Today’s trip takes ${minutes(t.now)}.`:'Today’s sample has no complete transit path.';
  const after=t.b?`With ${title}, the trip takes ${minutes(t.after)} via ${t.b.lines}${extra}.`:`There’s no complete path with ${title}.`;
  return `${route}. ${before} ${after}\n\nThere’s no basis for a time saving here. ${tripCaution(r,t)}`.trim();
 }
 const heading=`${tripChange(t)}\n${route} takes ${minutes(t.now)} today and ${minutes(t.after)} with ${title==='Full network'?'the full network':title}${extra}.`;
 const routes=t.a.lines===t.b.lines?`Both use ${t.a.lines}.`:`Today’s route is ${t.a.lines}. The proposed route uses ${t.b.lines}.`;
 const waits=`The average wait ${Math.abs(t.a.wait-t.b.wait)<.5?'stays around '+minutes(t.a.wait):'goes from '+minutes(t.a.wait)+' to '+minutes(t.b.wait)}.`;
 if(detail){
  const walk=`Walking and access take ${minutes(t.a.walk)} today and ${minutes(t.b.walk)} with the proposal.`;
  return `${routes} ${transfers(t)}\n\n${waits} ${walk} ${t.added?'The extra '+minutes(t.added)+' applies only to the proposed trip. ':''}The rest of the time covers riding and making connections.`;
 }
 return `${heading}\n\n${waits} ${transfers(t)} ${tripCaution(r,t)}`.trim();
}

// Compare only compatible baselines. The route review has its own network
// variants and year, independent of the investment package calculator.
export function residentComparison(r,s){
 if(r.lens==='finance'){
  const {title,x,q}=scenario(s.design);
  const risk=r.id==='bea'?'The study cannot price lost deliveries or sales during construction.':'The trip sample covers part of Oʻahu, while costs cover the whole package.';
  return `Compared with current service, ${title} cuts about ${num(x.carTrips)} car trips in the ${num(data.settings.demand)}-trip weekday sample. It needs ${money(q.capital)} upfront and ${money(q.funding)} more operating support per year.\n\nThe modeled benefits cover $${num(q.ratio,3)} per dollar of cost over 30 years. ${risk}`;
 }
 const {alignment,year}=s,chosen=reference.travel[alignment][year],today=reference.travel.today[year];
 const travel=`In the ${year} sample of ${num(chosen.amount)} weekday trips, the “${alignments[alignment]}” option cuts about ${num(today.cars-chosen.cars)} car trips compared with today’s routes.`;
 if(r.lens==='capacity')return `With ${num(chosen.amount)} weekday trips in ${year}, trips over capacity fall from ${num(today.denied)} on today’s routes to ${num(chosen.denied)} with ${alignments[alignment]} under HOLO.\n\nPeak load goes from ${percent(today.peak)} on ${today.line} to ${percent(chosen.peak)} on ${chosen.line}. Luis still needs enough operators to run that schedule.`;
 const site=IMPACT[alignment],original=IMPACT.original;
 const water=r.id==='noa'||r.id==='ruth';
 const impact=b=>water?`${num(b.wet)} m of wetland or surface water overlap`:`${num(b.res)} buildings on residential land within 10 m`;
 const compare=alignment==='original'?'':` The original proposal has ${impact(original)}.`;
 const limit={noa:'This cannot tell us how a tunnel would affect groundwater.',leila:'The count includes garages and tells us nothing about rents or evictions.',kai:'Moving the route still requires consultation with descendants.',ruth:'This does not measure flooding on the way to a station.'};
 return `${travel}\n\nKeeping today’s service avoids this new construction. The selected rail route has ${impact(site)}.${compare} ${limit[r.id]||r.limit}`;
}

export function netText(id){
 const {title,x,q}=scenario(id);
 return `With ${title}, the model estimates ${num(x.carTrips)} fewer car trips and ${num(x.passengers)} additional transit journeys per weekday. Among existing riders, about ${num(x.gained)} trips gain service and ${num(x.lost)} lose it. New capital is ${money(q.capital)}. Annual operations increase by ${money(q.operating)}. The reference is today’s service for 60,000 one-way trips.`;
}
export function fiscalText(id){
 const {title,x,q}=scenario(id);
 return `For ${title}, the model estimates ${money(q.capital)} upfront plus ${money(q.operating)} in extra operations per year. The change in modeled fare receipts is ${money(q.fares)} a year. That leaves ${money(q.funding)} in added annual operating support before financing construction. The sample covers only part of Oʻahu travel. Flow Lab has no approved tax or funding plan.`;
}
export function valueText(id){
 const {title,q}=scenario(id);
 return `For ${title}, Flow Lab counts ${money(q.benefit)} in annual social benefits. At 7% over 30 years that is $${num(q.ratio,3)} per dollar of cost, or ${money(q.npv)} in present value after costs. This sample falls short. It pairs a 60,000-trip weekday sample with whole-project costs, so it cannot settle an islandwide return. The calculation excludes fare payments from social benefits.`;
}
export function landText(key){
 const a=IMPACT.original,b=IMPACT[key];
 return `The ${alignments[key]} option has ${num(b.res)} mapped footprints on residential-class land within 10 m of new rail and ${num(b.near)} within 100 m. As drawn, those counts are ${num(a.res)} and ${num(a.near)}. These include structures such as garages. The counts cannot identify residents, property purchases or demolitions.`;
}
export function growthText(key,year=2050){
 const x=reference.travel[key][year],b=reference.travel.today[year];
 return `${year} · ${key==='today'?'Current network':NETWORKS[key]} · ${num(x.amount)} sample trips from a county population input of ${num(reference.population[year])}. Under HOLO, the peak is ${percent(x.peak)} on ${x.line}. The sample has ${num(x.cars)} car trips. About ${num(x.denied)} trips exceed capacity and ${num(b.cars-x.cars)} car trips are avoided versus same-year current service. This holds the destinations fixed.`;
}
export function accessText(r,design,late=false){
 const i=origins.findIndex(m=>m.id===r.market);
 if(i<0)return 'There is no round-trip accessibility grid for this origin. Choose a downtown-bound origin in Community access. Counting nearby jobs does not measure hiring.';
 const {a,b}=reach(design,i,0,60,late);
 return `From ${origins[i].from}, the number of mapped jobs within 60 minutes each way changes from ${num(a.jobs)} to ${num(b.jobs)} under ${options[design][0]}. This pairs a 7:30 am trip with a ${late?'9:30':'5:30'} pm return. These are job locations, not job openings or income gains.`;
}
export function summary(r,s){
 const {design,alignment,year,late,way}=s;
 if(r.lens==='finance')return fiscalText(design);
 if(r.lens==='land')return landText(alignment);
 if(r.lens==='capacity')return growthText(alignment,year);
 return routeText(trip(r.market,design,way,late));
}
// A change in service is observable. A resident’s endorsement is not.
export function finding(r,s){
 const t=trip(r.market,s.design,s.way,s.late),{title,x,q}=scenario(s.design);
 const a=IMPACT[s.alignment],g=reference.travel[s.alignment][s.year];
 if(r.lens==='trip'&&!t.b)return `${title} leaves this sample without a complete path. Keep a working alternative until both directions have been checked.`;
 switch(r.id){
  case 'mia':
   if(!s.way)return 'The morning trip cannot answer the pickup question. Switch to the 5:30 pm return to check it.';
   return t.end>1080?`Before the final walk, this option misses pickup by ${t.end-1080} min. The return would need to start at least that much earlier, if service were equally frequent.`:'Check the remaining walk and a missed departure before relying on this trip.';
  case 'joel':case 'hana':case 'ana':{
   const transfers=t.legs.length-1;
   const fact=transfers?`${t.b.lines} requires ${transfers} ${transfers===1?'change':'changes'}.`:`${t.b.lines} is a one-seat trip in this example.`;
   if(r.id==='hana')return fact+(transfers?' Try the bus improvements package to check a direct ride.':' A seat and a flexible return from the clinic are still open questions.');
   if(r.id==='ana')return fact+' The late shift still needs a confirmed trip home after 11 pm.';
   return fact+' Check a pre-dawn departure before replacing the through bus.';
  }
  case 'leila':return `${num(a.res)} nearby footprints across Oʻahu give no estimate of evictions in Kalihi. Renters can face displacement even beyond the ${num(a.near)} buildings in the wider screen.`;
  case 'sam':return `${t.b.lines} assumes ${num(t.b.walk)} minutes of walking. Test the same path by wheelchair${t.b.ferry?', including the boarding ramp at different tides':''} before counting any time savings.`;
  case 'noa':return a.remove.includes('windward')?'Deferral avoids the modeled mountain segment. The shorter Kāneʻohe rail trip also drops out. Check whether a direct bus can cover the gap.':`The Windward link stays. The ${num(a.critical)} m of islandwide habitat overlap still requires a separate check of the tunnel and its portals.`;
  case 'ren':return `With ${money(q.funding)} more operating support a year, the ${title} package falls short of breaking even in the sample. Compare the trips that lose service as well as the price.`;
  case 'ed':return `The ${minutes(t.after)} estimate ends at the ferry connection. Without written permission and a public onward path, leave this option out of a civilian commute recommendation.`;
  case 'bea':return `The ${money(q.capital)} estimate for ${title} gives no guarantee of a loading route or compensation. Price those separately before comparing construction plans.`;
  case 'kai':return 'Changing the centerline changes the building count. It cannot establish cultural clearance, even where the map appears empty.';
  case 'mei':return `${t.b.lines} requires ${t.legs.length} ${t.legs.length===1?'boarding':'boardings'}. Compare the actual campus charge against individual HOLO fares before calling the ride free.`;
  case 'luis':return g.freePeak>=1?`At ${percent(g.freePeak)}, the busiest service would reach or exceed capacity with free fares. Extra runs need an available operator and vehicle.`:`The busiest service stays under capacity with free fares at ${percent(g.freePeak)}. That result assumes every scheduled run can be staffed.`;
  case 'tess':return `The ${minutes(t.after)} downtown trip assumes ${num(t.b.walk)} minutes of walking. It does not test a child’s crossing at school arrival time.`;
  case 'ruth':return `${num(a.wet)} m of mapped wetland overlap cannot tell us whether water would cut off an approach road or power supply. Test both before choosing a site.`;
  case 'isaac':return `The selected package removes ${num(x.carTrips)} sample car trips islandwide. ${['full','retained','north'].includes(s.design)?'It adds a Haleʻiwa station, where traffic could still rise locally.':'It leaves out the proposed Haleʻiwa station. Check access to the bus stops instead.'}`;
 }
}
export const decisions={study:'Test it',revise:'Revise',hold:'Hold'};
export function record(r,s,decision){
 if(!Object.hasOwn(decisions,decision))throw Error('Unknown decision');
 const evidence=summary(r,s);
 const a=IMPACT[s.alignment],g=reference.travel[s.alignment][s.year];
 const extra=r.lens==='land'?`Surface overlap is ${num(a.wet)} m for mapped wetlands and ${num(a.critical)} m for critical habitat.`:
 r.lens==='capacity'?`Free fares peak at ${percent(g.freePeak)}, with ${num(g.freeDenied)} trips over capacity.`:
 r.lens==='finance'?valueText(s.design):
 r.id==='mia'&&s.way&&trip(r.market,s.design,s.way,s.late).b?`Arrival around ${trip(r.market,s.design,s.way,s.late).arrival} for 6 pm pickup.`:
 r.id==='ana'?accessText(r,s.design,true):'';
 return {name:r.name,place:r.place,decision,question:r.question,evidence:[evidence,extra,finding(r,s)].filter(Boolean).join(' '),why:r.objection,condition:r.test,
  limit:r.limit,refs:[...new Set([...r.refs,...(r.lens==='trip'?['trip','simulation']:r.lens==='finance'?['cases','pricing']:r.lens==='land'?['buildings','growth','habitat','wet']:['projection','population','growth','pricing'])])],settings:{...s}};
}
export function minutesText(records){
 const rows=['Oʻahu Flow Lab · Town hall','Personal review of fictional residents. This is not testimony or a measure of public opinion.',
  'Trip comparisons use 60,000 one-way weekday trips and default HOLO pricing. The alignment and capacity screens are separate tests. Costs cover the full selected package.',
  'No chat transcript is included.',''];
 for(const r of residents){
  const z=records[r.id];if(!z)continue;
  rows.push(`${r.name} · ${r.place} — ${decisions[z.decision]}`,r.question,z.evidence,'Proposed response — '+r.action,'Objection — '+z.why,
   'Before proceeding — '+z.condition,'Limit — '+z.limit,...z.refs.map(k=>sources[k].join(' · ')),'');
 }
 return rows.join('\n');
}
