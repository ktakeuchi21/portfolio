import {runGrowth, testService, scaleCheck} from './growth-model.js?v=5.9.0';

// Hold only the latest complete network and a few scalar comparisons. A new
// request can terminate this thread without interrupting the designer's clock.
let active,design,token;
const cache=new Map();
self.onmessage=({data})=>{
 const {id,kind,settings,draft,manual}=data;
 try {
  if(kind==='run'){
   token=id;design=draft;
   active=runGrowth(settings,design);
   self.postMessage({id,kind,report:active});
  }else if(id===token&&kind==='scale'){
   const analysis=scaleCheck(active.settings,design,data.expanded);
   self.postMessage({id,kind,analysis});
  }else if(id===token&&kind==='service'){
   const reply=testService(active,design,manual);
   self.postMessage({id,kind,reply});
  }else if(id===token&&kind==='compare'){
   const stamp=JSON.stringify(settings);
   let summary=cache.get(stamp);
   if(!summary){
    const {model:m,current,impact}=runGrowth(settings,{},false);
    summary={cars:current.cars-m.cars,peak:m.worst,denied:m.denied,riders:m.riders,impact,first:m.lines[0]?.name};
    if(cache.size>=24)cache.delete(cache.keys().next().value);
    cache.set(stamp,summary);
   }
   self.postMessage({id,kind,network:settings.network,summary});
  }
 }catch(e){self.postMessage({kind:'error',id,scope:kind,message:e.message})}
};
