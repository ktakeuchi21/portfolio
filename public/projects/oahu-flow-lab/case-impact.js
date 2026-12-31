import data from './data/case-comparison.js?v=5.7.0';
import {commutePrice,rideTaps} from './fare-policy.js?v=5.3.0';
import {presentValueFactor} from './case-study-model.js?v=5.7.0';

export {data};
export const options={
  full:['Full network','All proposed lines and the 12 neighborhood bus connections.'],
  buses:['Bus improvements','Two northern expresses and 12 neighborhood connections. Existing Skyline service stays in place.'],
  ewa:['ʻEwa express ferry','Iroquois Point to Aloha Tower with a feeder bus at each end.'],
  hickam:['Hickam crossing','Iroquois Point to Hickam by ferry, with a short rail link to Makalapa.'],
  east:['East–West rail','Mākaha to Hawaiʻi Kai, serving all 13 operating Skyline stations.'],
  north:['Haleʻiwa rail','Haleʻiwa via Dole Plantation and Mililani, transferring to Skyline at Pearl Highlands.'],
  windward:['Windward rail','Downtown to Kāneʻohe and Kailua through Kalihi Valley.'],
  retained:['Full network · existing local buses','All proposed lines, including express and ferry buses. Local buses keep their current routes.'],
};
export const origins=data.markets.map((m,i)=>({...m,i})).filter(m=>m.downtown);
const kmPerMile=1.609344;
const {days,perKm}=data.settings;
const {current}=data.results;
export const miles=km=>km/kmPerMile;
export const defaultInputs={hour:20.1,waiting:1,road:'urban',reuse:0,cost:1,realization:1,rate:.07,scope:'expanded',timed:false,revenue:0};

// USDOT FY 2026, table A-14. 2024 dollars per vehicle mile. Safety is
// the portion borne by others. The operating budget already includes bus fuel.
const factors={
  urban:{delay:[.147,.367],safety:[.019,.017],noise:[.0021,.0465]},
  all:{delay:[.124,.251],safety:[.043,.023],noise:[.0011,.0234]},
  off:{delay:[0,0],safety:[0,0],noise:[0,0]}
};
export function estimate(impact,settings={}){
  const o={...defaultInputs,...settings},expanded=o.scope==='expanded';
  const {drivers,riders,carKm,busKm}=impact;
  const carMiles=miles(carKm),busMiles=miles(busKm);
  const effects={};
  for (const [name,[car,bus]] of Object.entries(factors[o.road])){
    const avoided=carMiles*car*o.realization,added=busMiles*bus;
    effects[name]={avoided,added,net:avoided-added};
  }
  const hours=group=>group.hours-(expanded&&o.timed?group.cut:0);
  // Apply the waiting premium only to the minutes spent outside a vehicle.
  const value=group=>o.hour*o.realization*(hours(group)+(expanded?o.waiting-1:0)*(group.outside-(o.timed?group.cut:0)));
  const items={driving:carKm*perKm*o.realization,driverTime:value(drivers)};
  if(expanded){
    items.riderTime=value(riders);
    if(o.road!=='off')for (const [key,effect] of Object.entries(effects))items[key]=effect.net;
  }
  const benefit=Object.values(items).reduce((s,n)=>s+n,0);
  const factor=presentValueFactor(o.rate,30);
  const credit=expanded?impact.reuse*o.reuse:0;
  const capital=(impact.capital-credit)*o.cost,operating=impact.annual*o.cost;
  const pvCosts=capital+operating*factor,pvBenefits=benefit*factor;
  const annualRequired=capital/factor+operating;
  const fares=(o.useLedger?impact.receipts:impact.passengers*days*o.revenue)*o.realization;
  return {items,carMiles,busMiles,effects,capital,operating,credit,benefit,annualRequired,fares,
    funding:operating-fares,publicPV:fares*factor-pvCosts,receiptsShare:pvCosts>0?fares*factor/pvCosts:null,pvCosts,pvBenefits,npv:pvBenefits-pvCosts,
    ratio:pvCosts>0?pvBenefits/pvCosts:null,driverHours:hours(drivers),riderHours:hours(riders)};
}

export function legTime(leg,timed=false){return leg?leg.minutes-(timed?leg.cut:0):null}
export function household(key,index,{mode='drive',timed=false,days=20,parking=0,cap=90,price=3,rate=perKm,miss=0,rider='adult',policy='custom',ferry=0}={}){
  const market=data.markets[index],a=current.trips[index],b=data.results[key].trips[index];
  const byCar=mode==='drive';
  const time=legs=>legs.some(l=>!l)?null:legs.reduce((s,l)=>s+legTime(l,timed),0);
  const timeA=byCar?market.drive+market.returnDrive:time(a),timeB=time(b);
  const bill=(pair,plan)=>pair.every(Boolean)?commutePrice(rideTaps(pair[0].rides,450),rideTaps(pair[1].rides,1050),plan,rider,days):null;
  const fare=bill(b,{policy,monthCap:cap,flat:price,ferryRule:ferry?'separate':'included',ferry})?.monthly??null;
  const costA=byCar?(market.km*2*rate+parking)*days:bill(a,{policy:'holo'})?.monthly??null;
  // An optional delay stress test applies only to the chosen alternative.
  const possible=timeA!==null&&timeB!==null&&costA!==null&&fare!==null;
  const minutes=possible?(timeA-timeB-2*miss)*days:null;
  return {market,a,b,timeA,timeB,costA,fare,possible,minutes,cash:possible?costA-fare:null,
    ferry:b.some(l=>l?.ferry)};
}

export function reach(key,originIndex,employerIndex,limit,late=false,timed=false){
  const l=data.limits.indexOf(limit),p=late?1:0;
  const scan=s=>{
    const profile=s.reach[originIndex][p];
    const served=origins.filter(m=>{
      const out=legTime(s.trips[m.i][0],timed);
      return out!==null&&out<=limit;
    });
    return {jobs:profile.jobs[l],retail:profile.retail[l],schools:profile.schools[l],
      hospitals:profile.hospitals[l],workers:s.workers[employerIndex][p][l],served};
  };
  const a=scan(current),b=scan(data.results[key]);
  const subtract=(x,y)=>x.filter(m=>!y.includes(m)).map(m=>m.from);
  return {a,b,enter:subtract(b.served,a.served),exit:subtract(a.served,b.served)};
}
