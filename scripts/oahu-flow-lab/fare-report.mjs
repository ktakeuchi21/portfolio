// Run with node scripts/oahu-flow-lab/fare-report.mjs [output directory].
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs';
import {resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {fareStudy,fareCsv} from '../../public/projects/oahu-flow-lab/fare-study.js';
import {createRoadModel} from '../../public/projects/oahu-flow-lab/island-model.js';
const output=process.argv[2]||fileURLToPath(new URL('../../../../outputs/',import.meta.url));
mkdirSync(output,{recursive:true});
const roads=createRoadModel(JSON.parse(readFileSync(new URL('../../public/projects/oahu-flow-lab/data/roads.geojson',import.meta.url))));
const rows=[['Service','Year','Population','Daily demand in sample','Policy','Daily transit trips','Trips from driving','Existing transit trips','Car trips','Car trips avoided vs HOLO','Peak load %','Busiest service','Capacity shortfall','Annual receipts USD','Change in operating funding USD','Annual net social gain USD','AM congested km','PM congested km']];
for(const network of ['original','today','balanced','phased','inland'])for(const year of [2025,2050]){
 const r=fareStudy({roads,growth:{network,year},includeExamples:network==='original'&&year===2025});
 if(network==='original'&&year===2025){
  writeFileSync(resolve(output,'Oahu-Fare-Comparison.csv'),fareCsv(r,{route:'kapolei-downtown',card:'adult',people:1,commutes:20,parking:0}));
  console.log('Sensitivity',r.sensitivity.map(x=>[x.response,Math.round(x.fewerCars),Math.round(x.value)]));
  if(r.service?.free)console.log('Added departures',r.service.changes,'Net social',r.service.free.value,'Funding',r.service.free.budgetChange);
 }
 const {holo:b,free:f}=r.cases;
 console.log(network,year,'sample',r.amount,'ridership',Math.round(b.trips),Math.round(f.trips),'fewer cars',Math.round(f.fewerCars),'shift USD',Math.round(f.budgetChange),'social USD',Math.round(f.value),'peak',f.line,(100*f.peak).toFixed(2),'denied',Math.round(f.missed));
 for(const [k,x] of Object.entries(r.cases))rows.push([network,year,r.settings.population,r.amount,k,x.trips,x.fromCars,x.existing,x.cars,x.fewerCars,x.peak*100,x.line,x.missed,x.budget.receipts,x.budgetChange,x.value,...x.road.map(h=>h.congested)]);
}
const cell=x=>typeof x==='number'?x.toFixed(5).replace(/\.?0+$/,''):'"'+x.replaceAll('"','""')+'"';
writeFileSync(resolve(output,'Oahu-Fares-Growth.csv'),'\ufeff'+rows.map(r=>r.map(cell).join(',')).join('\r\n')+'\r\n');
