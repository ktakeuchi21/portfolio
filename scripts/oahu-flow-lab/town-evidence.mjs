// Rebuild the bounded, quick-to-load reference cases for Town Hall.
import {writeFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import {fareStudy} from '../../public/projects/oahu-flow-lab/fare-study.js';
import {data} from '../../public/projects/oahu-flow-lab/case-impact.js';
import {POPULATION} from '../../public/projects/oahu-flow-lab/growth-inputs.js';

const ref={population:POPULATION,travel:{},pricing:{}};
for(const network of ['original','balanced','phased','inland','today']){
 for(const year of [2025,2050]){
  const {cases,service,sensitivity,amount}=fareStudy({growth:{network,year},includeExamples:false});
  const {holo,free}=cases;
  if(network==='original'&&year===2025){
   assert.ok(Math.abs(holo.budget.receipts-data.results.full.impact.designReceipts)<.01,'Refresh the case study first');
   ref.pricing={sensitivity,service,peak:holo.peak,line:free.line,freePeak:free.peak,denied:free.missed,extra:free.trips-holo.trips,avoided:free.fewerCars,benefit:free.value,need:free.budgetChange};
  }
  ref.travel[network]??={};
  ref.travel[network][year]={amount,rides:holo.trips,peak:holo.peak,denied:holo.missed,cars:holo.cars,
   line:holo.line,freeAvoided:free.fewerCars,freePeak:free.peak,freeDenied:free.missed};
 }
}
const target=new URL('../../public/projects/oahu-flow-lab/data/town-evidence.js',import.meta.url);
writeFileSync(target,'// Generated from the fare and growth models by scripts/oahu-flow-lab/town-evidence.mjs\nexport const reference='+JSON.stringify(ref,(k,v)=>typeof v==='number'?+v.toFixed(6):v,2)+';\n');
