import {laneMatches} from './special-lanes.js?v=5.7.0';
import {STATION_LOCATIONS} from './station-locations.js?v=3.9.2';
import {createNetworkMap} from './network-map.js?v=5.11.1';
import {createDesignTrains} from './rail-trains.js?v=3.17.0';
import {lineLegPaths} from './transit-route-geometry.js?v=3.6.0';
import {vehicleGlyph} from './transit-icons.js?v=3.6.0';
import {createRoadModel} from './island-model.js?v=5.7.0';
import {createCarFlowModel} from './car-flow.js?v=5.7.0';
import {evaluateRailTraffic,networkReductionAt,railLineInService} from './rail-traffic.js?v=5.7.0';
import {ROAD_PROJECTS} from './road-projects.js?v=3.16.0';
import {normalizeRoadProjects,prepareRoadProjects} from './road-project-model.js?v=5.7.0';
export {networkReductionAt} from './rail-traffic.js?v=5.7.0';
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const lineColor=line=>/^#[0-9a-f]{6}$/i.test(line?.color||'')?line.color:'#7650a8';
const finiteStation=s=>s&&s.lat!==null&&s.lon!==null&&String(s.lat).trim()!==''&&String(s.lon).trim()!==''&&Number.isFinite(Number(s.lat))&&Number.isFinite(Number(s.lon));
const nodeKey=s=>`${s.id}|${Number(s.lat).toFixed(6)}|${Number(s.lon).toFixed(6)}`;

// Display-only distance weighting, never a trip assignment. Shared links use
// the nearest enabled line once, rather than multiplying reductions per line.
function distanceToLine(point,stations){
  const x=point[0]*103.6,y=point[1]*111.2;
  let nearest=Infinity;
  for(let i=1;i<stations.length;i++){
    const a=stations[i-1],b=stations[i],ax=a.lon*103.6,ay=a.lat*111.2,dx=b.lon*103.6-ax,dy=b.lat*111.2-ay;
    const t=Math.max(0,Math.min(1,((x-ax)*dx+(y-ay)*dy)/(dx*dx+dy*dy||1)));
    nearest=Math.min(nearest,Math.hypot(x-ax-t*dx,y-ay-t*dy));
  }
  return nearest;
}
export function networkProximityAt(point,lines,catchment=3){
  const radius=Number.isFinite(Number(catchment))&&Number(catchment)>0?Number(catchment):3;
  let nearest=Infinity;
  for(const line of lines)if(line.enabled!==false)for(const path of lineLegPaths(line))nearest=Math.min(nearest,distanceToLine(point,path));
  return Math.max(0,1-nearest/radius);
}

export async function createRailMap(container,{onAdd,onMove,onSelectLine,onSelectRoadProject,onStatus}={}){
  const view=createNetworkMap(container,{interactiveRoads:false});
  const L=window.L,map=view.map;
  map.createPane('concept-alignments');map.getPane('concept-alignments').style.zIndex=450;
  map.createPane('road-opening');map.getPane('road-opening').style.zIndex=430;
  const roadRenderer=L.svg({pane:'road-opening',padding:.3});
  const renderer=L.svg({pane:'concept-alignments',padding:.3});
  const stationGroup=L.layerGroup().addTo(map),alignmentGroup=L.layerGroup().addTo(map),catchmentGroup=L.layerGroup().addTo(map);
  const walkingGroup=L.layerGroup().addTo(map);
  const roadOpeningGroup=L.layerGroup().addTo(map);
  const controllers=new Map();
  let lines=[],activeLineId=null,catchment=3,adding=false,roadModel,flowModel,proximity=[],ready=false,destroyed=false;
  let proximityByLine=new Map(),proximityKey=null,allDayProximity=[],serviceGeometryKey=null;
  const proximityMaskCache=new Map();
  let baselineMasks=new Map(),baselineGeometryKey=null,baselineAvailabilityKey=null,baselineProximity=[];
  let proximityByHour=[],dailyProximityResult=null,dailyProximityMasks=null;
  let roadProjectsGeometry=null,roadProjectsContext=null;
  const roadProjectLayers=new Map();
  let motion=!matchMedia('(prefers-reduced-motion: reduce)').matches,externalClock=false;
  let stationNumbers=false,resizeFrame=null;
  let walkingSignature=null;
  let current={hour:8,mode:'design',markerWeight:5,result:null,roadProjects:normalizeRoadProjects(),activeRoadProjectId:ROAD_PROJECTS[0].id,comparisonScope:'network'};
  view.setCarSpeed(10);view.setCarMotion(motion);
  map.on('click',e=>{if(adding)onAdd?.({lat:e.latlng.lat,lon:e.latlng.lng});});

  function selectLine(line){onSelectLine?.(line.id);}
  function stopClick(e){if(e.originalEvent)L.DomEvent.stopPropagation(e.originalEvent);}
  function drawWalkingTransfers(){
    const coordinate=point=>finiteStation(point)&&Math.abs(Number(point.lat))<=90&&Math.abs(Number(point.lon))<=180;
    const duration=value=>value!==null&&value!==undefined&&String(value).trim()!==''&&Number.isFinite(Number(value))&&Number(value)>=0;
    const visible=current.result?.valid!==false&&(current.mode==='design'||current.comparisonScope==='road');
    const stationNames=new Map([...lines,...(current.result?.lineResults||[])].flatMap(line=>(line.stations||[]).map(station=>[String(station.id),station.name])));
    const links=(visible&&Array.isArray(current.result?.transferLinks)?current.result.transferLinks:[]).flatMap(link=>{
      if(!link||link.enabled!==true||link.available!==true||!coordinate(link.from)||!coordinate(link.to)||!duration(link.walkMinutes)||!duration(link.bufferMinutes))return [];
      const points=link.path??[link.from,link.to];
      if(!Array.isArray(points)||points.length<2||!points.every(coordinate))return [];
      const path=points.map(point=>[Number(point.lat),Number(point.lon)]);
      if(!path.some(point=>point[0]!==path[0][0]||point[1]!==path[0][1]))return [];
      return [{id:String(link.id||''),from:String(link.from.name||stationNames.get(String(link.fromStationId))||link.fromStationId||'First stop'),to:String(link.to.name||stationNames.get(String(link.toStationId))||link.toStationId||'Connecting stop'),walkMinutes:Number(link.walkMinutes),bufferMinutes:Number(link.bufferMinutes),path}];
    });
    const signature=JSON.stringify(links);
    // Minute ticks update vehicles and demand, not these static walking paths.
    if(signature===walkingSignature)return;
    walkingSignature=signature;walkingGroup.clearLayers();
    for(const link of links){
      const description=`${link.from} ↔ ${link.to}: ${link.walkMinutes} min walk + ${link.bufferMinutes} min connection buffer. Applies in both directions.`;
      const tooltip=`<strong>${esc(link.from)} ↔ ${esc(link.to)}</strong><br>${link.walkMinutes} min walk + ${link.bufferMinutes} min connection buffer<br><small>Applies in both directions.</small>`;
      const hit=L.polyline(link.path,{renderer,weight:14,opacity:0,interactive:true,bubblingMouseEvents:false}).addTo(walkingGroup);
      hit.bindTooltip(tooltip,{sticky:true});hit.on('click',stopClick);
      const path=L.polyline(link.path,{renderer,color:'#687b77',weight:2,opacity:.85,dashArray:'3 5',interactive:true,bubblingMouseEvents:false}).addTo(walkingGroup);
      path.bindTooltip(tooltip,{sticky:true});path.on('click',stopClick);
      const element=path.getElement();
      if(element){
        element.dataset.transferLinkId=link.id;element.setAttribute('tabindex','0');element.setAttribute('role','img');element.setAttribute('aria-label',description);
        element.addEventListener('focus',()=>path.openTooltip());element.addEventListener('blur',()=>path.closeTooltip());
      }
    }
  }
  function projectFeatures(id){
    const features=(roadProjectsGeometry?.features||[]).filter(feature=>feature.properties?.projectId===id);
    return features;
  }
  function featurePaths(feature){
    const geometry=feature?.geometry;
    return geometry?.type==='MultiLineString'?geometry.coordinates:geometry?.type==='LineString'?[geometry.coordinates]:[];
  }
  function displayProjectFeatures(project){
    return projectFeatures(project.id).filter(feature=>feature.properties?.role===(project.baseline?'baseline':'new'));
  }
  function selectRoadProject(id,event){stopClick(event);onSelectRoadProject?.(id);}
  function drawRoadProjects(){
    const states=normalizeRoadProjects(current.roadProjects);
    // Keep Leaflet layers stable as the day advances: changing congestion only
    // updates car packets, while route styles change with the chosen scenario.
    for(const project of ROAD_PROJECTS){
      const active=project.id===current.activeRoadProjectId;
      const config=states[project.id];
      const visible=project.baseline||config?.enabled||active;
      let entry=roadProjectLayers.get(project.id);
      if(!visible){
        if(entry){roadOpeningGroup.removeLayer(entry.group);roadProjectLayers.delete(project.id);}
        continue;
      }
      const features=displayProjectFeatures(project),paths=features.flatMap(featurePaths).filter(path=>path.length>1);
      if(!paths.length)continue;
      const enabled=project.baseline||Boolean(config?.enabled&&current.mode==='design');
      const state=project.baseline?'Current public road':enabled?(config?.accessMode==='emergency'?'Emergency access scenario':'Open in scenario'):'Closed in comparison';
      const type=project.baseline?'Current road':'New construction';
      const key=[active,enabled,state].join('|');
      if(!entry){
        const group=L.layerGroup().addTo(roadOpeningGroup),polylines=[];
        for(const points of paths){
          const latlngs=points.map(point=>[point[1],point[0]]);
          const hit=L.polyline(latlngs,{renderer:roadRenderer,weight:18,opacity:0,interactive:true,bubblingMouseEvents:false}).addTo(group);
          hit.on('click',event=>selectRoadProject(project.id,event));
          const path=L.polyline(latlngs,{renderer:roadRenderer,color:project.color,weight:4,interactive:true,bubblingMouseEvents:false}).addTo(group);
          path.on('click',event=>selectRoadProject(project.id,event));
          path.bindTooltip('',{sticky:true});polylines.push(path);
          const element=path.getElement();
          if(element){
            element.setAttribute('tabindex','0');element.setAttribute('role','button');
            element.setAttribute('aria-label',`Select ${project.name} road scenario`);
            element.addEventListener('keydown',event=>{if(event.key==='Enter'||event.key===' '){event.preventDefault();event.stopPropagation();onSelectRoadProject?.(project.id);}});
          }
        }
        const labelPath=paths.reduce((longest,path)=>path.length>longest.length?path:longest,[]),middle=labelPath[Math.floor(labelPath.length/2)];
        const icon=L.divIcon({className:'road-project-map-label',html:`<span style="display:inline-block;white-space:nowrap;background:#fffef4f2;border:1px solid ${project.color};color:${project.color};border-radius:5px;padding:4px 7px;font-size:10px;font-weight:650;line-height:1.2;box-shadow:0 1px 4px #213b271c">${esc(project.shortName||project.name)} · ${esc(type)}</span>`,iconSize:[170,24],iconAnchor:[85,-14]});
        const label=L.marker([middle[1],middle[0]],{icon,keyboard:true,bubblingMouseEvents:false,zIndexOffset:460,title:`${project.name}: ${project.status}. Select road scenario.`}).addTo(group);
        label.on('click',event=>selectRoadProject(project.id,event));
        label.getElement()?.addEventListener('keydown',event=>{if(event.key===' '){event.preventDefault();event.stopPropagation();onSelectRoadProject?.(project.id);}});
        entry={group,polylines,label,styleKey:null};roadProjectLayers.set(project.id,entry);
      }
      if(entry.styleKey===key)continue;
      entry.styleKey=key;
      const tooltip=`<strong>${esc(project.name)}</strong><br>${esc(project.status)} · ${esc(state)}<br><small>${esc(project.geometryNotes||project.description)}<br>Select to inspect this road connection.</small>`;
      for(const path of entry.polylines){
        path.setStyle({color:enabled?project.color:'#899693',weight:active?5:enabled?3.5:2.5,opacity:active?.9:enabled?.72:.55,dashArray:project.baseline?null:'6 6'});
        path.setTooltipContent(tooltip);
        path.getElement()?.setAttribute('aria-pressed',String(active));
      }
      const element=entry.label.getElement();
      if(element){element.dataset.roadProjectId=project.id;element.dataset.roadState=enabled?'open':'closed';element.setAttribute('aria-label',`${project.name}: ${state}. ${project.status}. Select road scenario.`);element.style.opacity=active||enabled?'1':'.7';}
    }
  }
  function sharedLineNames(line){
    const links=stations=>new Set(stations.slice(1).map((station,index)=>[nodeKey(stations[index]),nodeKey(station)].sort().join('~')));
    const own=links(line.stations);
    return lines.filter(other=>other.id!==line.id&&other.enabled!==false&&[...links(other.stations)].some(key=>own.has(key))).map(other=>other.name);
  }
  function drawAlignment(line){
    if(line.enabled===false||line.stations.length<2)return;
    const active=line.id===activeLineId,rail=(line.mode||'rail')==='rail',points=lineLegPaths(line).flatMap((path,i)=>(i?path.slice(1):path).map(s=>[s.lat,s.lon]));
    const routeStyle={weight:rail?(active?2.5:1.8):(active?6:4),opacity:rail?(active?.82:.62):(active?.98:.72)};
    // Wide invisible hit targets make routes selectable on touch screens.
    const hit=L.polyline(points,{renderer,color:lineColor(line),weight:18,opacity:0,interactive:true,bubblingMouseEvents:false}).addTo(alignmentGroup);
    hit.on('click',e=>{stopClick(e);selectLine(line);});
    const path=L.polyline(points,{renderer,color:lineColor(line),...routeStyle,dashArray:line.mode==='ferry'?'3 8':line.mode==='bus'?'8 4 2 4':'10 6',dashOffset:String(lines.indexOf(line)*4),interactive:true,bubblingMouseEvents:false}).addTo(alignmentGroup);
    const shared=sharedLineNames(line);
    const routeLabel=line.readOnly?(line.referenceService?'Published-service reference':'Proposed station connector'):`Proposed ${line.mode||'rail'} route`;
    path.bindTooltip(`${esc(line.name)}${active&&!line.readOnly?' · editing':''}<br><small>${esc(routeLabel)} · select to inspect${shared.length?`<br>Shared links with ${shared.map(esc).join(' · ')}`:''}</small>`,{sticky:true});
    path.on('click',e=>{stopClick(e);selectLine(line);});
    const element=path.getElement();
    if(element){
      element.setAttribute('tabindex','0');element.setAttribute('role','button');
      element.setAttribute('aria-label',`Select ${line.name} ${line.referenceService?'reference service':'proposed line'}`);
      element.setAttribute('aria-pressed',String(active));
      element.addEventListener('keydown',e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();e.stopPropagation();selectLine(line);}});
      element.addEventListener('focus',()=>path.setStyle({weight:rail?3.5:8,opacity:1}));
      element.addEventListener('blur',()=>path.setStyle(routeStyle));
    }
    // Retained bus references remain selectable paths without a wall of labels.
    if(line.readOnly&&!active&&line.mode==='bus')return;
    const end=['leeward','northShore'].includes(line.id)?line.stations[0]:line.stations.at(-1);
    const chip=L.divIcon({className:'rail-line-label',html:`<span style="display:inline-flex;align-items:center;gap:5px;white-space:nowrap;background:#fffffff2;border:1px solid ${lineColor(line)};border-radius:5px;padding:2px 6px;box-shadow:0 1px 5px #0002;color:${lineColor(line)};font-size:10px;font-weight:600;line-height:1.4;font-family:inherit"><span class="rail-route-symbol" aria-hidden="true">${vehicleGlyph(line.mode||'rail')}</span>${esc(line.name)}</span>`,iconSize:[160,24],iconAnchor:[80,-16]});
    const label=L.marker([end.lat,end.lon],{icon:chip,keyboard:true,bubblingMouseEvents:false,zIndexOffset:450,title:`Select ${line.name} proposed line`}).addTo(alignmentGroup);
    label.on('click',e=>{stopClick(e);selectLine(line);});
    label.getElement()?.addEventListener('keydown',e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();e.stopPropagation();selectLine(line);}});
  }
  function drawNetwork(){
    stationGroup.clearLayers();alignmentGroup.clearLayers();catchmentGroup.clearLayers();
    const active=lines.find(l=>l.id===activeLineId);
    if(stationNumbers&&active?.enabled!==false)for(const station of active?.stations||[]){
      L.circle([station.lat,station.lon],{renderer,radius:catchment*1000,color:lineColor(active),weight:1,opacity:.20,fillOpacity:.025,interactive:false}).addTo(catchmentGroup);
    }
    // The editable line sits above shared segments, without joining lines into
    // one polyline or creating artificial links between disconnected branches.
    for(const line of lines.filter(l=>l.id!==activeLineId))drawAlignment(line);
    if(active)drawAlignment(active);
    const nodes=new Map();
    for(const line of lines){
      if(line.enabled===false&&line.id!==activeLineId)continue;
      line.stations.forEach((station,index)=>{
        const key=nodeKey(station),node=nodes.get(key)||{station,members:[]};
        node.members.push({line,index});nodes.set(key,node);
      });
    }
    for(const {station,members} of nodes.values()){
      const selected=members.find(m=>m.line.id===activeLineId),enabled=members.filter(m=>m.line.enabled!==false);
      const transfer=enabled.length>1,primary=selected||enabled[0];
      if(!primary)continue;
      const {line,index}=primary,color=lineColor(line),dim=line.enabled===false;
      const movable=Boolean(selected)&&!line.readOnly&&(!line.editableStationIds||line.editableStationIds.includes(station.id));
      const numbered=stationNumbers&&Boolean(selected);
      const busOnly=members.every(member=>member.line.mode==='bus');
      const size=numbered?18:busOnly?(transfer?7:5):transfer?13:9,hitSize=numbered?26:24;
      const label=numbered?String(index+1):'';
      const icon=L.divIcon({className:'rail-station-icon',html:`<span aria-hidden="true">${label}</span>`,iconSize:[hitSize,hitSize],iconAnchor:[hitSize/2,hitSize/2]});
      const marker=L.marker([station.lat,station.lon],{icon,draggable:movable,keyboard:true,opacity:dim?.4:1,zIndexOffset:selected?650:transfer?580:500,bubblingMouseEvents:false,
        title:`${station.name}${transfer?'; transfer: '+enabled.map(m=>m.line.name).join(', '):'; '+line.name}${movable?'. Drag to move; coordinates are also editable in the station list.':'. Select to inspect this service.'}`}).addTo(stationGroup);
      const element=marker.getElement();
      if(element){
        element.style.cursor=movable?'grab':'pointer';
        const dot=element.querySelector('span');
        dot.style.width=dot.style.height=`${size}px`;
        dot.style.borderColor=transfer?'#344944':color;dot.style.color=color;
        dot.style.borderWidth=selected?'2px':'1.5px';
        dot.style.boxShadow=transfer?`0 0 0 1px #fff,0 0 0 2px ${color}`:'0 1px 3px #0002';
        element.dataset.lineId=line.id;element.dataset.stationId=station.id;
        element.setAttribute('aria-label',marker.options.title);
        element.addEventListener('keydown',e=>{if((e.key==='Enter'||e.key===' ')&&!selected){e.preventDefault();e.stopPropagation();selectLine(line);}});
      }
      const serving=enabled.length?enabled.map(m=>esc(m.line.name)).join(' · '):`${esc(line.name)} · disabled`;
      marker.bindTooltip(`<strong>${esc(station.name)}</strong><br>${transfer?'Transfer · ':''}${serving}${movable?`<br><small>Drag to move ${transfer?'shared ':''}station</small>`:''}`,{direction:'top',offset:[0,-size/2],opacity:1});
      if(selected&&STATION_LOCATIONS[station.id]){
        const reviewed=STATION_LOCATIONS[station.id],moved=Math.abs(station.lat-reviewed.lat)>1e-6||Math.abs(station.lon-reviewed.lon)>1e-6;
        marker.bindPopup(`<div class="rail-station-preview"><strong>${esc(station.name)}</strong><img src="station-renders/${encodeURIComponent(station.id)}.png" alt="Station rendering for ${esc(station.name)}">${moved?'<p>Your pin differs from the atlas location.</p>':''}<a href="stations.html?station=${encodeURIComponent(station.id)}">Aerial & 3D views ↗</a></div>`,{maxWidth:280,minWidth:230});
      }
      marker.on('click',e=>{stopClick(e);if(!selected)selectLine(line);});
      if(movable)marker.on('dragend',()=>{const p=marker.getLatLng();onMove?.(index,{lat:p.lat,lon:p.lng},line.id,station.id);});
    }
  }
  function synchronizeTrains(){
    const result=current.result,results=Array.isArray(result?.lineResults)?result.lineResults:lines.length===1&&result?[{...result,id:lines[0].id}]:[];
    const enabled=results.filter(service=>service.enabled!==false&&service.valid&&!service.blocked),wanted=new Set(enabled.map(service=>service.id));
    for(const [id,controller] of controllers)if(!wanted.has(id)){controller.destroy();controllers.delete(id);}
    for(const service of enabled){
      let controller=controllers.get(service.id);
      if(!controller){controller=createDesignTrains(map,{lineId:service.id,name:service.name,color:lineColor(service),shortName:service.shortName});controller.setRunning(motion);controller.setExternalClock(externalClock);controllers.set(service.id,controller);}
      // Operating services can cross more than one editable track corridor.
      // Preserve their complete route and terminal departure timing.
      controller.setScenario({...service,legPaths:service.legPaths||lines.find(line=>line.id===service.id)?.legPaths},current.hour,current.mode==='design'||current.comparisonScope==='road');
    }
  }
  function setNetwork(next,{activeLineId:nextActive=activeLineId,catchment:nextCatchment=catchment}={}){
    lines=(Array.isArray(next)?next:[]).map(line=>({...line,stations:(line.stations||[]).filter(finiteStation).map(s=>({...s,lat:Number(s.lat),lon:Number(s.lon)}))}));
    activeLineId=lines.some(l=>l.id===nextActive)?nextActive:lines[0]?.id||null;
    catchment=Number.isFinite(Number(nextCatchment))&&Number(nextCatchment)>0?Number(nextCatchment):3;
    drawNetwork();
    serviceGeometryKey=null;proximityKey=null;
    update(current);
  }
  function maskForLine(line){
    const paths=lineLegPaths(line),key=JSON.stringify([line.id,catchment,paths]);
    if(proximityMaskCache.has(key))return proximityMaskCache.get(key);
    const points=paths.flat(),xs=points.map(p=>p.lon*103.6),ys=points.map(p=>p.lat*111.2);
    const bounds=[Math.min(...xs)-catchment,Math.max(...xs)+catchment,Math.min(...ys)-catchment,Math.max(...ys)+catchment];
    const mask=roadModel.roads.map(road=>{
      const x=road.center[0]*103.6,y=road.center[1]*111.2;
      if(x<bounds[0]||x>bounds[1]||y<bounds[2]||y>bounds[3])return 0;
      let nearest=Infinity;for(const path of paths)nearest=Math.min(nearest,distanceToLine(road.center,path));
      return Math.max(0,1-nearest/catchment);
    });
    proximityMaskCache.set(key,mask);
    if(proximityMaskCache.size>96)proximityMaskCache.delete(proximityMaskCache.keys().next().value);
    return mask;
  }
  function updateBaselineProximity(){
    const baselineLines=current.baselineLines||[],geometryKey=JSON.stringify([catchment,baselineLines.filter(l=>l.enabled!==false).map(l=>[l.id,l.stations,l.legPaths])]);
    if(geometryKey!==baselineGeometryKey){
      baselineGeometryKey=geometryKey;baselineAvailabilityKey=null;
      baselineMasks=new Map(baselineLines.filter(l=>l.enabled!==false).map(line=>[line.id,maskForLine(line)]));
    }
    const eligible=(current.baselineResult?.lineResults||[]).filter(line=>railLineInService(line,current.hour)&&networkReductionAt(current.hour,line,current.baselineResult)>0);
    const key=eligible.map(line=>line.id).join('|');
    if(key===baselineAvailabilityKey)return;
    baselineAvailabilityKey=key;
    baselineProximity=roadModel.roads.map((_,index)=>eligible.reduce((weight,line)=>Math.max(weight,baselineMasks.get(line.id)?.[index]||0),0));
  }
  function updateProximity(){
    const services=current.result?.lineResults||[];
    const geometryKey=JSON.stringify([catchment,services.filter(line=>line.enabled!==false&&line.valid).map(line=>[line.id,line.stations,line.legPaths])]);
    if(geometryKey!==serviceGeometryKey){
      serviceGeometryKey=geometryKey;proximityKey=null;
      proximityByLine=new Map(services.filter(line=>line.enabled!==false&&line.valid).map(line=>[line.id,maskForLine(line)]));
      const masks=[...proximityByLine.values()];
      allDayProximity=roadModel.roads.map((_,index)=>masks.reduce((weight,values)=>Math.max(weight,values[index]||0),0));
    }
    const availableAt=hour=>services.filter(line=>railLineInService(line,hour)&&networkReductionAt(hour,line,current.result)>0);
    if(dailyProximityResult!==current.result||dailyProximityMasks!==proximityByLine){
      proximityByHour=Array.from({length:24},(_,hour)=>{
        const masks=availableAt(hour).map(line=>proximityByLine.get(line.id)||[]);
        return roadModel.roads.map((_,index)=>masks.reduce((weight,values)=>Math.max(weight,values[index]||0),0));
      });
      dailyProximityResult=current.result;dailyProximityMasks=proximityByLine;
    }
    const available=availableAt(current.hour);
    const key=available.map(line=>line.id).join('|');
    if(key===proximityKey)return;
    proximityKey=key;
    // Overlapping lines contribute only the strongest nearby coverage. A line
    // with no service or no modeled diversion cannot borrow another's benefit.
    proximity=roadModel.roads.map((_,index)=>available.reduce((weight,line)=>Math.max(weight,proximityByLine.get(line.id)?.[index]||0),0));
  }
  function update(input){
    if(destroyed)return;
    current={...current,...input};synchronizeTrains();drawRoadProjects();drawWalkingTransfers();if(!ready)return;
    const {hour,mode,markerWeight,result}=current;
    updateProximity();updateBaselineProximity();
    const comparison=evaluateRailTraffic({roadModel,flowModel,hour,markerWeight,result,proximity,allDayProximity,proximityByHour,roadProjects:current.roadProjects,roadProjectsContext,comparisonScope:current.comparisonScope,baselineResult:current.baselineResult,baselineProximity,dayType:current.dayType||'weekday'});
    const selected=mode==='design'?comparison.design:comparison.baseline;
    view.setRoadResults(selected.roads);
    const packets=selected.cars;
    view.setCarFlow(packets);
    onStatus?.({ready:true,markers:packets.markers.length,markerWeight,share:comparison.share,mode,enabledLines:lines.filter(l=>l.enabled!==false).length,catchment,
      comparison:{baseline:comparison.baseline.summary,design:comparison.design.summary,roadProjects:comparison.roadProjects}});
  }
  function fit(points){
    if(points.length>1)map.fitBounds(points.map(s=>[s.lat,s.lon]),{padding:[45,45],maxZoom:14});
    else if(points.length)map.setView([points[0].lat,points[0].lon],14);
    else view.focus('all');
  }
  const laneGroup=L.layerGroup().addTo(map);
  const api={map,setNetwork,update,
    routingData(){return {model:roadModel,flow:flowModel,context:roadProjectsContext}},
    clearLane(){laneGroup.clearLayers()},
    focusLane(id){
      laneGroup.clearLayers();
      const links=roadModel?.roads.filter(r=>laneMatches(r.laneLink,id))||[];
      if(!links.length)return false;
      const lines=links.flatMap(r=>r.lines.map(line=>line.map(([x,y])=>[y,x])));
      const trace=L.polyline(lines,{pane:'road-opening',renderer:roadRenderer,color:'#176b9e',weight:5,opacity:.48,interactive:false}).addTo(laneGroup);
      map.fitBounds(trace.getBounds(),{padding:[38,38],maxZoom:15});
      return true;
    },
    // Station labels are a viewing preference: never update demand or reset
    // vehicle controllers when switching between editing and watching.
    setStationNumbers(value){
      const visible=Boolean(value);
      if(destroyed||visible===stationNumbers)return;
      stationNumbers=visible;drawNetwork();
    },
    invalidateSize(){
      if(destroyed)return;
      if(resizeFrame!==null)cancelAnimationFrame(resizeFrame);
      resizeFrame=requestAnimationFrame(()=>{
        resizeFrame=null;
        if(!destroyed)map.invalidateSize({pan:false});
      });
    },
    setPlaybackClock(value){externalClock=Boolean(value);view.setCarExternalClock(externalClock);for(const controller of controllers.values())controller.setExternalClock(externalClock);},
    // This path only moves existing vehicles. Road and demand recalculation
    // stays in update(), which callers use for configuration and minute ticks.
    advanceTime(hour,deltaSeconds=0){
      if(destroyed)return;
      if(Number.isFinite(Number(hour)))current.hour=Math.max(0,Math.min(23.999999,Number(hour)));
      for(const controller of controllers.values())controller.setTime(current.hour);
      view.advanceCarTime(deltaSeconds);
    },
    setActiveLine(id){if(lines.some(l=>l.id===id)){activeLineId=id;drawNetwork();}},
    // Compatibility for previously saved single-line callers.
    setStations(stations,radius=3){setNetwork([{id:'concept',name:'Concept line',shortName:'R',color:'#7650a8',enabled:true,stations}],{activeLineId:'concept',catchment:radius});},
    setAdding(value){adding=Boolean(value);container.classList.toggle('is-adding-station',adding);},
    setMotion(value){motion=Boolean(value);view.setCarMotion(motion);for(const controller of controllers.values())controller.setRunning(motion);},
    fitNetwork(){fit(lines.filter(l=>l.enabled!==false).flatMap(l=>[...l.stations,...lineLegPaths(l).flat()]));},
    fitLine(id=activeLineId){const line=lines.find(l=>l.id===id);fit(line?[...line.stations,...lineLegPaths(line).flat()]:[]);},
    fitService(id=activeLineId){const service=current.result?.lineResults?.find(line=>line.id===id)||lines.find(line=>line.id===id);fit(service?[...service.stations,...lineLegPaths(service).flat()]:[]);},
    fitRoadOpening(id=current.activeRoadProjectId){
      const project=ROAD_PROJECTS.find(candidate=>candidate.id===id);
      const points=(project?displayProjectFeatures(project):[]).flatMap(featurePaths).flat();
      fit(points.map(point=>({lat:point[1],lon:point[0]})));
    },
    fitRoadProjects(){
      const states=normalizeRoadProjects(current.roadProjects);
      const points=ROAD_PROJECTS.filter(project=>project.baseline||states[project.id]?.enabled||project.id===current.activeRoadProjectId)
        .flatMap(displayProjectFeatures).flatMap(featurePaths).flat();
      fit(points.map(point=>({lat:point[1],lon:point[0]})));
    },
    fitIsland:()=>view.focus('all'),
    locate(index){const station=lines.find(l=>l.id===activeLineId)?.stations[index];if(station)map.setView([station.lat,station.lon],15,{animate:false});},
    locateStation(station){if(finiteStation(station))map.setView([Number(station.lat),Number(station.lon)],15,{animate:false});},
    destroy(){if(destroyed)return;destroyed=true;if(resizeFrame!==null)cancelAnimationFrame(resizeFrame);resizeFrame=null;for(const controller of controllers.values())controller.destroy();controllers.clear();view.destroy();},
  };
  const land=fetch('data/geography.geojson').then(r=>{if(!r.ok)throw Error('Island geometry could not load');return r.json();}).then(data=>{if(!destroyed)view.setLand(data);}).catch(()=>{});
  try{
    const response=await fetch('data/roads.geojson?v=3.8.0');if(!response.ok)throw Error('Road geometry could not load');
    const roads=await response.json();
    roadProjectsGeometry=await fetch('data/road-projects.json?v=3.14.2')
      .then(response=>response.ok?response.json():null).catch(()=>null);
    if(!destroyed){
      roadModel=createRoadModel(roads.features);flowModel=createCarFlowModel(roadModel);
      roadProjectsContext=prepareRoadProjects(roadModel,flowModel,roadProjectsGeometry);
      view.setRoads(roads);ready=true;setNetwork(lines);onStatus?.({ready:true,loaded:true,roadCount:roads.features.length});
    }
  }catch(error){onStatus?.({error:error.message});}
  await land;return api;
}
