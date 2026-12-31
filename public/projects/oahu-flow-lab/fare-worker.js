import {fareStudy} from './fare-study.js?v=5.9.0';
import {createRoadModel} from './island-model.js?v=5.7.0';

let roads;
self.onmessage=async({data})=>{
 try{
  if(!roads){
   if(self.fareRoads)roads={roads:self.fareRoads};
   else {
    const file=await fetch('data/roads.geojson');
    if(!file.ok)throw Error('Could not load the road network. Try again.');
    roads=createRoadModel(await file.json());
   }
  }
  self.postMessage({id:data.id,report:fareStudy({...data,roads})});
 }catch(error){self.postMessage({id:data.id,error:error.message})}
};
