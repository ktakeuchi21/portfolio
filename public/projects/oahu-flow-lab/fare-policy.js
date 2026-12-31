// Stored-value prices in cents. Sources and eligibility are linked in fare-view.js.
// A student here has an active prepaid U-Pass. No institutional receipts inferred.
export const RIDERS=Object.freeze({
 adult:['Adult resident',300,750,9000],
 youth:['Youth / high school',150,375,4500],
 senior:['Resident senior · 65+',125,300,2000],
 reduced:['Resident disability / Medicare',125,300,2000],
 low:['Low-income card',125,300,2000],
 student:['Student with U-Pass',0,0,0],
 visitor:['Adult visitor',300,750,9000],
 nonresident:['Visitor senior / reduced',125,300,null]
});
export const POLICIES=Object.freeze({
 holo:'Current HOLO',free:'Fare-free',distance:'By distance',zones:'Distance zones',
 premium:'Premium rail & ferry',resident:'Resident discount',custom:'Custom flat fare'
});
export const BASE_FARE=Object.freeze({
 policy:'holo',base:1.5,perKm:.10,zoneKm:10,zoneAdd:1.5,flat:3,transfer:120,dayCap:7.5,monthCap:90,
 rail:2,railLine:'eastWest',ferry:4,ferryRule:'included',resident:50,visitor:150,
 days:20,occasional:25,visitorDays:3,response:.2,collection:0,extra:0,hourValue:20.1,accessValue:0,businessValue:0,
 mix:Object.freeze({adult:65,youth:8,senior:8,reduced:3,low:5,student:5,visitor:5,nonresident:1})
});
const keys=Object.keys(RIDERS);
const limits={base:[0,12],flat:[0,15],perKm:[0,1],zoneKm:[1,50],zoneAdd:[0,10],transfer:[0,240],dayCap:[0,50],monthCap:[0,350],rail:[0,15],ferry:[0,30],resident:[0,100],visitor:[0,400],days:[1,31],visitorDays:[1,31],occasional:[0,100],response:[0,1],collection:[0,50],extra:[0,100],hourValue:[0,100],accessValue:[0,100],businessValue:[-100,100]};
const bound=(v,min,max,def)=>Number.isFinite(v)?Math.max(min,Math.min(max,v)):def;
const cents=n=>Math.round(n*100+1e-8);
const visitor=id=>id==='visitor'||id==='nonresident';
export function normalizeFare(raw={}){
 const q=raw||{},o={...BASE_FARE};
 if(Object.hasOwn(POLICIES,q.policy))o.policy=q.policy;
 for(const [k,[lo,hi]] of Object.entries(limits))o[k]=bound(q[k],lo,hi,o[k]);
 o.days=Math.round(o.days);o.visitorDays=Math.round(o.visitorDays);
 if(typeof q.railLine==='string'&&q.railLine.length<100)o.railLine=q.railLine;
 if(['included','separate'].includes(q.ferryRule))o.ferryRule=q.ferryRule;
 o.mix=Object.fromEntries(keys.map(k=>[k,bound(q.mix?.[k],0,100,o.mix[k])]));
 if(!keys.some(k=>o.mix[k]))o.mix.adult=100;
 return o;
}
export function policyFor(input,policy){
 const o=normalizeFare(input);
 return {...o,policy,...(['holo','free'].includes(policy)?{ferryRule:'included'}:{})};
}
// Normalize only once per network. Separate ferry tickets do not start, extend
// or cancel a bus/rail pass. Premium supplements stay outside both caps.
function rules(o,id){
 const [,fare,daily,monthly]=RIDERS[id];
 const free=o.policy==='free',custom=o.policy==='custom';
 const factor=o.policy==='resident'?(visitor(id)?o.visitor:o.resident)/100:1;
 const ratio=fare/300;
 const cap=(v,manual,benchmark)=>v===null?Infinity:Math.round(factor*v*(custom?manual/benchmark:1));
 return {free,ratio,factor,fare,day:cap(daily,o.dayCap,7.5),month:cap(monthly,o.monthCap,90),
  transfer:o.policy==='holo'?120:o.transfer,separate:o.policy!=='holo'&&o.ferryRule==='separate'};
}
function chargeGroup(o,r,km){
 const p=o.policy;
 const regular=p==='distance'?o.base+km*o.perKm:p==='zones'?o.base+Math.max(0,Math.ceil(km/o.zoneKm-1e-8)-1)*o.zoneAdd:p==='custom'?o.flat:3;
 return cents(regular*r.ratio*r.factor);
}
// tap.minute is elapsed time from a local midnight. A service day starts at
// 03:00 HST. Supply month IDs to represent a calendar month boundary.
function price(taps,o,r,details=false){
 let end=-Infinity,km=0,billed=0,railPaid=false,day=null,month=null;
 let daily=0,monthly=0,regular=0,unlimited=0,extras=0,windows=0,transfers=0;
 const rows=[];
 for(const tap of taps){
  const minute=tap.minute,serviceDay=Math.floor((minute-180)/1440);
  if(serviceDay!==day){daily=0;day=serviceDay}
  if(tap.month!=null&&tap.month!==month){monthly=0;month=tap.month}
  const own=r.separate&&tap.mode==='ferry';
  const next=!own&&minute>=end-1e-8;
  if(next){end=minute+r.transfer;km=0;billed=0;railPaid=false;windows++}
  else if(!own)transfers++;
  let raw=0,extra=0;
  if(!r.free){
   if(own)extra=cents(o.ferry);
   else {
    km+=Math.max(0,tap.km||0);
    const total=chargeGroup(o,r,km);
    raw=Math.max(0,total-billed);billed=total;
    if(o.policy==='premium'){
     if(tap.mode==='ferry')extra=cents(o.ferry);
     if(tap.mode==='rail'&&!railPaid&&(o.railLine==='all'||tap.lineId===o.railLine)){extra=cents(o.rail);railPaid=true}
    }
   }
  }
  const paid=Math.min(raw,Math.max(0,r.day-daily),Math.max(0,r.month-monthly));
  regular+=paid;daily+=paid;monthly+=paid;unlimited+=raw;extras+=extra;
  if(details)rows.push({...tap,paid:(paid+extra)/100,extra:extra/100,transfer:!next&&!own,separate:own,capped:paid<raw});
 }
 return {regular,unlimited,extras,windows,transfers,rows};
}
export function fareLedger(taps,input={},id='adult'){
 const o=normalizeFare(input),r=rules(o,RIDERS[id]&&Object.hasOwn(RIDERS,id)?id:'adult');
 const t=price(taps,o,r,true);
 return {total:(t.regular+t.extras)/100,base:t.regular/100,extras:t.extras/100,uncapped:(t.unlimited+t.extras)/100,
  transfers:t.transfers,windows:t.windows,taps:t.rows,dayCap:r.day/100,monthCap:Number.isFinite(r.month)?r.month/100:null};
}
export function rideTaps(legs,depart=450){
 return legs.map(l=>({minute:depart+(l.offset||0),km:l.km||0,mode:l.mode||'bus',lineId:l.lineId,label:l.label||l.lineId}));
}
export function commutePrice(out,back,input={},id='adult',days=20){
 if(!out?.length||!back?.length)return null;
 const o=normalizeFare(input),r=rules(o,Object.hasOwn(RIDERS,id)?id:'adult');
 days=Math.round(bound(days,1,31,20));
 const first=fareLedger(out,o,id),both=fareLedger([...out,...back],o,id);
 // Keep day and calendar-month discounts separate. Supplements never
 // advance the pass and can continue after the regular fare is capped.
 const base=cents(both.base),extras=cents(both.extras)*days;
 const regular=Math.min(r.month,base*days),total=(regular+extras)/100;
 const daySavings=(cents(both.uncapped)-cents(both.total))*days;
 const monthSavings=base*days-regular;
 const reached=base>0&&r.month>0&&base*days>=r.month?Math.ceil(r.month/base):null;
 return {first,daily:both.total,monthly:total,average:total/(2*days),rows:both.taps,
  beforeCaps:cents(both.uncapped)*days/100,daySavings:daySavings/100,monthSavings:monthSavings/100,
  saved:(daySavings+monthSavings)/100,capDay:reached,supplements:extras/100};
}
// Network demand is a collection of one-way movements. For an average price,
// pair each one with the same itinerary later in the day. The household
// calculator instead routes both directions independently.
function average(legs,o,r,days){
 const {regular,extras}=price(legs,o,r);
 return (Math.min(r.month,Math.min(regular*2,r.day)*days)/(days*2)+extras)/100;
}
export function fareExpenses(annualScheduled,plan){
 const free=plan?.policy==='free';
 const admin=free?Math.min(annualScheduled,(plan.collection||0)*1e6):0;
 const extra=free?(plan.extra||0)*1e6:0;
 return {annualScheduled,admin,extra,operating:annualScheduled-admin+extra};
}
export function createFareModel(input){
 const o=normalizeFare(input),base=policyFor(o,'holo'),total=keys.reduce((s,id)=>s+o.mix[id],0);
 const groups=keys.flatMap(id=>{
  const fraction=o.mix[id]/total;
  const segments=visitor(id)?[[1,o.visitorDays]]:[[1-o.occasional/100,o.days],[o.occasional/100,4]];
  return segments.filter(([share])=>fraction*share>0).map(([share,days])=>({id,days,weight:fraction*share,rate:rules(o,id),original:rules(base,id)}));
 });
 const receipts=Object.fromEntries(keys.map(k=>[k,{trips:0,fares:0,extras:0,fromCars:0,existing:0}]));
 const cache=new WeakMap();
 let receiptsDay=0,existingLost=0;
 function quote(path){
  if(cache.has(path))return cache.get(path);
  const taps=rideTaps(path.legs),mix=[];
  let driver=0,retained=0;
  for(const g of groups){
   const ref=average(taps,base,g.original,g.days),unit=average(taps,o,g.rate,g.days);
   const beta=o.response*(unit-ref);
   // Relative to the time-only HOLO benchmark. Preserve the existing
   // willingness ceiling and the same absolute catchment for every fare.
   const p=path.potentialShare,ceiling=path.ceiling;
   const share=beta===0||!ceiling?p:p/(p/ceiling+(1-p/ceiling)*Math.exp(Math.min(50,beta)));
   const newShare=g.weight*share,existingShare=g.weight*path.coverage*Math.exp(-Math.max(0,beta));
   driver+=newShare;retained+=existingShare;
   mix.push({id:g.id,unit,newShare,existingShare,extra:price(taps,o,g.rate).extras/100});
  }
  const q={mix,driver:o.policy==='holo'||!o.response?path.potentialShare:driver,retained:o.policy==='holo'||!o.response?path.coverage:retained};
  cache.set(path,q);return q;
 }
 return {
  quote,
  record(path,driverPotential,riderPotential,scale){
   const q=quote(path);
   existingLost+=Math.max(0,path.coverage-q.retained)*riderPotential;
   for(const x of q.mix){
    const row=receipts[x.id],a=x.newShare*driverPotential*scale,b=x.existingShare*riderPotential*scale,n=a+b;
    row.trips+=n;row.fares+=x.unit*n;row.extras+=x.extra*n;row.fromCars+=a;row.existing+=b;
    receiptsDay+=x.unit*n;
   }
  },
  finish(days){
   return {policy:o.policy,plan:o,cohorts:receipts,existingLost,daily:receiptsDay,annual:receiptsDay*days};
  }
 };
}
