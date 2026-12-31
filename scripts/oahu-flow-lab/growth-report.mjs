// node scripts/oahu-flow-lab/growth-report.mjs [output.csv]
import {writeFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {NETWORKS, runGrowth, scaleCheck} from '../../public/projects/oahu-flow-lab/growth-model.js';
const rows=[['Scenario','Schedule basis','Used to set schedule','Test','Year','Residents','Origin weights','Per capita trip index','Peak weighting increase %','Daily sample person trips','Target %',
 'Existing service car trips','Proposed car trips','Car trips avoided vs existing','Transit trips','Existing rider trips unserved (all reasons)','Busiest route','Highest requested load %','Highest rail load %','Person trips over capacity',
 'Common schedule for this scenario (minutes apart)','Added buses','Added trains','Added vessels','Added annual operations USD','Revised busiest route','Revised highest requested load %','Revised person trips over capacity','Revised car trips avoided vs existing','Revised transit trips','Revised existing rider trips unserved (all reasons)','Meets target for all cases used to set schedule','Residential parcel buildings within 10 m','Wetlands m','Critical habitat m']];
const detail=[['Scenario','Schedule basis','Year','Home area','Existing rider demand','Trips unserved with existing service','Trips unserved with original intervals','Trips unserved with revised intervals','Change vs existing service']];
for(const network of ['balanced','phased','inland','original'])for(const expanded of [false,true]){
 const {rows:cases,sensitivity,access,lines,op,achieved,target,impact}=scaleCheck({network},{},expanded);
 for(const a of access)detail.push([NETWORKS[network],expanded?'Expanded':'Core',2050,a.name,a.demand,a.current,a.before,a.after,a.change]);
 const fleet=mode=>lines.reduce((t,l)=>t+(l.mode===mode?l.added:0),0);
 const adjustments=lines.map(l=>l.name+' '+Number(l.before.toFixed(2))+' → '+l.after).join(' / ');
 console.log(network,expanded?'expanded':'core',adjustments,fleet('bus'),Math.round(op),achieved);
 for(const r of [...cases,...sensitivity]){
  const {year,population,pattern,trips,peak}=r.options;
  const {current}=runGrowth(r.options,{},false);
  console.log(r.name,r.trips,r.first,(r.peak*100).toFixed(2),Math.round(r.denied),(r.rail*100).toFixed(1),r.afterFirst,(r.after*100).toFixed(2),Math.round(r.afterDenied),Math.round(current.cars-r.carTrips),Math.round(current.cars-r.afterCarTrips),Math.round(r.unserved),Math.round(r.afterUnserved));
  rows.push([NETWORKS[network],expanded?'Expanded':'Core',cases.includes(r)?'Yes':'No',r.name,year,population,pattern,trips,peak,r.trips,target,current.cars,r.carTrips,current.cars-r.carTrips,r.riders,r.unserved,r.first,100*r.peak,100*r.rail,r.denied,adjustments,
   fleet('bus'),fleet('rail'),fleet('ferry'),op,r.afterFirst,100*r.after,r.afterDenied,current.cars-r.afterCarTrips,r.afterRiders,r.afterUnserved,achieved?'Yes':'No',impact.res,impact.wet,impact.critical]);
 }
}
const cell=v=>typeof v==='number'?Number(v.toFixed(4)):'"'+v.replaceAll('"','""')+'"';
const result=process.argv[2]?pathToFileURL(resolve(process.argv[2])):new URL('../../../../outputs/Oahu-Growth-Scenarios.csv',import.meta.url);
for(const [url,table] of [[result,rows],[new URL('Oahu-Growth-Access.csv',result),detail]]){
 writeFileSync(url,'\ufeff'+table.map(row=>row.map(cell).join(',')).join('\r\n')+'\r\n');
}
