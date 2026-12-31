// Oʻahu rows in HDOT's Special Use Lanes table (updated September 26, 2024).
// Weekday schedule, local minutes, [start,end). The bounds, usable capacity and
// market paths below are modeling inputs, not surveyed lanes or vehicle counts.
export const LANE_SOURCE='https://hidot.hawaii.gov/highways/special-use-lanes/';
const row=(id,road,dir,type,from,to,start,end,minimum,units=1)=>
  Object.freeze({id,road,dir,type,from,to,start,end,minimum,units,enabled:true});
export const LANES=Object.freeze([
  row('zipper','H-1','E','Zipper','Managers Drive','Keʻehi',330,540,2,2),
  row('nimitz','Nimitz Hwy','E','Zipper extension','Keʻehi','Industrial Parkway',330,540,2),
  row('h1e','H-1','E','HOV','Waiawa','Keʻehi',330,540,2),
  row('waiawa','H-1','E','Shoulder','Waiawa','Hālawa',300,540,1),
  row('kualakai','H-1','E','Shoulder','Kualakaʻi Parkway','Kunia exit 5',300,540,1),
  row('h2s','H-2','S','HOV','Mililani','Waiawa',330,540,2),
  row('moanalua','H-201','E','HOV','Hālawa','Puʻuloa Road',360,480,2),
  row('east','Kalanianaʻole Hwy','W','HOV contraflow','West Halemaʻumaʻu','ʻĀinakoa',300,480,2),
  row('kahekili','Kahekili Hwy','S','Contraflow','West Hui ʻIwa','Haʻikū Road',270,510,1),
  row('h1w','H-1','W','HOV','Keʻehi','Lehua Avenue',900,1140,2),
  row('waimalu','H-1','W','Shoulder','Hālawa','Waimalu',900,1140,1),
  row('h2n','H-2','N','HOV','Waiawa','Mililani',930,1080,2),
  row('farrington','Farrington Hwy','W','Contraflow','Laumania Avenue','Haleakalā Avenue',930,1110,1)
]);
const bounded=(v,f,a,b)=>Number.isFinite(v)?Math.min(b,Math.max(a,Math.round(v))):f;
// Store overrides only. Older saves and resets pick up the current schedule.
export function normalizeLanes(input){
  const plan={};
  for(const l of LANES){
    const v=input?.[l.id];
    if(!v||typeof v!=='object')continue;
    let start=bounded(v.start,l.start,0,1439),end=bounded(v.end,l.end,1,1440);
    if(start>=end){start=l.start;end=l.end}
    const draft={enabled:v.enabled!==false,start,end,minimum:bounded(v.minimum,l.minimum,1,4),
      units:bounded(v.units,l.units,1,l.units+1)};
    if(Object.keys(draft).some(k=>draft[k]!==l[k]))plan[l.id]=draft;
  }
  return plan;
}
export function laneRules(input){
  const changes=normalizeLanes(input);
  return Object.fromEntries(LANES.map(l=>[l.id,changes[l.id]?{...l,...changes[l.id]}:l]));
}
export function laneOpen(rules,id,hour,dayType='weekday'){
  const l=rules[id],t=hour*60+1e-8;
  return dayType==='weekday'&&l.enabled&&t>=l.start&&t<l.end&&
    (id!=='nimitz'||laneOpen(rules,'zipper',hour,dayType));
}
export function laneHours(rules,id,dayType='weekday'){
  const lane=rules[id];
  if(dayType!=='weekday'||!lane.enabled)return null;
  if(id!=='nimitz')return [lane.start,lane.end];
  const z=rules.zipper,a=Math.max(z.start,lane.start),b=Math.min(z.end,lane.end);
  return z.enabled&&a<b?[a,b]:null;
}
// Lane sections are disjoint on each road. Positive means toward town.
// Bounds are along the indicated longitude/latitude axis, in decimal degrees.
// km is the approximate portion used in trip comparisons.
const sections={
  kualakai:[2.6,3,['kualakai'],[]],
  managers:[2.6,4,['zipper'],[]],
  waiawa:[1.7,4,['zipper','h1e','waiawa'],[]],
  lehua:[1.2,4,['zipper','h1e','waiawa'],['h1w']],
  waimalu:[3.6,4,['zipper','h1e','waiawa'],['h1w','waimalu']],
  airport:[8.1,4,['zipper','h1e'],['h1w']],
  nimitz:[2.8,3,['nimitz'],[]],
  h2:[7,3,['h2s'],['h2n']],
  mililani:[1.75,3,['h2s'],[]],
  moanalua:[3.86,3,['moanalua'],[]],
  east:[4.26,3,['east'],[]],
  kahekili:[2.82,2,['kahekili'],[]],
  farrington:[1.18,2,[],['farrington']]
};
export function laneLink(name,[x,y],lines){
  let key,sign,axis=0,orientation=1;
  const route=String(name).replace(/[‘ʻ’']/g,'');
  if(/^[EW] H1 FWY$/.test(route)){
    sign=route[0]==='E'?1:-1;
    if(x>=-158.054&&x< -158.028)key='kualakai';
    if(x>=-158.0135&&x< -157.89){
      key=x< -157.986?'managers':x< -157.971?'waiawa':x< -157.96?'lehua':
        x< -157.928&&y>21.375?'waimalu':'airport';
    }
  }else if(/^[NS] H2 FWY$/.test(route)&&y>=21.396&&y<21.462){
    key=y>21.453?'mililani':'h2';sign=route[0]==='S'?1:-1;
  }else if(/^[EW] MOANALUA FWY$/.test(route)&&x< -157.895){
    key='moanalua';sign=route[0]==='E'?1:-1;
  }else if(route==='N NIMITZ HWY'&&x>=-157.898&&x<=-157.878&&y>=21.32){
    key='nimitz';axis=1;orientation=-1;
  }else if(route==='KALANIANAOLE HWY'&&y<21.3&&x>=-157.78&&x<=-157.737){
    key='east';orientation=-1;
  }else if(route==='KAHEKILI HWY'&&y>=21.412&&y<=21.4375){
    key='kahekili';axis=1;orientation=-1;
  }else if(route==='FARRINGTON HWY'&&y>=21.375&&y<=21.3831&&x< -158.13){
    key='farrington';axis=1;orientation=-1;
  }
  if(!key||!lines?.[0]?.length)return null;
  const line=lines[0],a=line[0],b=line.at(-1);
  const delta=key==='nimitz'?b[0]-a[0]+a[1]-b[1]:(b[axis]-a[axis])*orientation;
  return {key,sign,forward:delta>=0?1:-1};
}
export function laneMatches(link,id){
  if(!link)return false;
  const [,,inbound,outbound]=sections[link.key];
  return (link.sign!==-1&&inbound.includes(id))||(link.sign!==1&&outbound.includes(id));
}
// The existing two-person heuristic uses mean vehicle occupancy. Each higher
// threshold retains 30% of the preceding eligible group at the default load.
export function eligibleShare(minimum,occupancy=1.25){
  if(minimum===1)return 1;
  const two=Math.max(0,Math.min(.95,(occupancy-1)*.72));
  return two*Math.min(.9,.30*Math.max(1,occupancy/1.25))**(minimum-2);
}
function units(l,key){
  // Second zipper lane is downstream of the H-1/H-2 merge.
  return key==='managers'&&l.id==='zipper'?Math.max(1,l.units-1):l.units;
}
function capacity(key,dir,active,occupancy){
  const [,base,inbound,outbound]=sections[key];
  const own=dir===1?inbound:outbound,opposite=dir===1?outbound:inbound;
  let general=base,restricted=0,priority=0;
  for(const id of opposite){
    const lane=active[id];
    if(lane&&lane.type!=='HOV'&&lane.type!=='Shoulder')general-=units(lane,key)*.55;
  }
  for(const id of own){
    const l=active[id];if(!l)continue;
    const count=units(l,key);
    // A designated HOV lane already exists. Ending its restriction returns
    // pavement to general use. A shoulder adds less capacity than a full lane.
    if(l.type==='HOV')general-=count;
    const slots=count*(l.type==='Shoulder'?.55:l.type==='HOV'?1:.8);
    const min=id==='nimitz'?Math.max(l.minimum,active.zipper.minimum):l.minimum;
    if(min===1){general+=slots;continue}
    const share=eligibleShare(min,occupancy);
    // Diminishing use of parallel restricted lanes drawing on the same pool.
    restricted+=slots;
    priority+=slots*share;
  }
  const eligible=restricted?priority/restricted:0;
  const used=restricted*(1-Math.exp(-eligible*base*2.1/Math.max(.01,restricted)));
  return Math.max(.38,(general+used)/base);
}
export function laneSnapshot(rules,hour,dayType='weekday',occupancy=1.25){
  const active={};
  for(const l of LANES)if(laneOpen(rules,l.id,hour,dayType))active[l.id]=rules[l.id];
  const factors={};
  for(const key of Object.keys(sections)){
    factors[key]=[capacity(key,1,active,occupancy),capacity(key,-1,active,occupancy)];
  }
  return {active,factors,hour};
}

// Approximate paths for the simulator's named origin–destination markets.
// Overlapping operations share one section. Branches via H-201 and the airport
// are a split of the same trips, and the segments end at the relevant exit.
const approaches={
  west:['kapolei','neighborhood-411','neighborhood-415'],
  coast:['waianae','makaha','neighborhood-401','neighborhood-makaha'],
  ewa:['ewa','eastKapolei','iroquois','neighborhood-47'],
  central:['mililani','wahiawa','haleiwa','waimea','sunset','neighborhood-501','neighborhood-512'],
  east:['hawaiikai','neighborhood-23'],
  north:['kahuku','laie','hauula','kaaawa','kahaluu']
};
const groups=new Map(Object.entries(approaches).flatMap(([k,a])=>a.map(id=>[id,k])));
export function marketSections(origin,destination){
  const o=origin?.id,d=destination?.id,area=groups.get(o)||o;
  if(area==='east')return {east:1};
  if(area==='north')return {kahekili:1};
  if(!['west','coast','ewa','central','waipahu','pearlcity','aiea'].includes(area))return {};
  const a={};
  if(area==='coast')a.farrington=1;
  if(d==='kapolei')return a;
  if(['west','coast'].includes(area))a.kualakai=1;
  if(['west','coast','ewa','waipahu'].includes(area))a.managers=area==='waipahu'?.4:1;
  if(area==='central'){a.h2=1;a.mililani=1}
  if(!['pearlcity','aiea'].includes(area))a.waiawa=1;
  if(area!=='aiea')a.lehua=1;
  a.waimalu=area==='aiea'?.45:1;
  const branch=['pearlharbor','hickam','makalapa','airport'].includes(d);
  a.airport=branch?(d==='airport'?.75:.4):.65;
  if(!branch){a.moanalua=.35;a.nimitz=.45}
  return a;
}
export function corridorSections(id){
  return marketSections({id:({central:'mililani',west:'kapolei',coast:'waianae',ewa:'ewa'})[id]},{id:'downtown'});
}
// Only the congestion-sensitive fraction of drive time responds to capacity.
// Account for the lighter reverse flow and retain a small off-peak response.
export function tripFactor(path,reverse,km,snapshot){
  let distance=0,delta=0;
  const hour=snapshot.hour;
  for(const [key,fraction] of Object.entries(path)){
    const length=sections[key][0]*fraction;
    distance+=length;
    delta+=length*(1/snapshot.factors[key][reverse?1:0]-1);
  }
  const peak=Math.exp(-.5*((hour-(reverse?17:7.5))/2.1)**2);
  return 1+(.1+.6*peak)*delta/Math.max(1,distance,km);
}
export function laneCalendar(plan,dayType='weekday',occupancy=1.25){
  const rules=laneRules(plan);
  const cuts=LANES.flatMap(l=>laneHours(rules,l.id,dayType)||[]).map(t=>t/60);
  const times=new Map();
  const at=hour=>{
    if(!times.has(hour))times.set(hour,laneSnapshot(rules,hour,dayType,occupancy));
    return times.get(hour);
  };
  return {cuts,at,rules};
}
