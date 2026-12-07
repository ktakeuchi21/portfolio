import {createCarLayer} from './car-layer.js?v=3.16.0';
import {TRAIN_GLYPH} from './transit-icons.js?v=3.2.1';
/* Neutral road context, colored traffic dots, and scheduled transit positions. */
export const ISLAND_BOUNDS=[[21.245,-158.285],[21.725,-157.635]];
export const FOCUS_BOUNDS={
  west:[[21.27,-158.13],[21.43,-157.82]], ewa:[[21.29,-158.055],[21.43,-157.82]],
  central:[[21.29,-158.065],[21.50,-157.80]], windward:[[21.28,-157.90],[21.46,-157.735]],
  coast:[[21.28,-158.235],[21.505,-157.81]],
};
const COLORS={free:'#47a86b',slow:'#efae3d',heavy:'#e65a45',severe:'#9d2439',unknown:'#899697'};
export const normalizeRoadName=s=>String(s).normalize('NFD').replace(/[\u0300-\u036f]/g,'').toUpperCase().replace(/[^A-Z0-9]/g,'');
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const BUS_GLYPH='<svg viewBox="0 0 12 16" style="width:11px;height:14px;display:block" aria-hidden="true" focusable="false"><path d="M2.5 11v3M9.5 11v3" stroke="#166b87" stroke-width="2.2" stroke-linecap="round"/><rect x="1" y="1" width="10" height="12" rx="2" fill="#166b87" stroke="white" stroke-width=".9"/><rect x="3" y="3" width="6" height="4.5" rx=".8" fill="#e4f3f8"/><path d="M3 10h1M8 10h1" stroke="white" stroke-width="1.2" stroke-linecap="round"/></svg>';

export function createNetworkMap(container,{onRoad,onStop,onVehicle,onViewChange,interactiveRoads=true}={}) {
  const L=window.L;
  if(!L)throw new Error('The local map library did not load.');
  const map=L.map(container,{zoomControl:false,preferCanvas:true,minZoom:9,maxZoom:19,maxBounds:[[20.95,-158.6],[21.98,-157.3]],maxBoundsViscosity:.7,zoomSnap:.25,wheelPxPerZoomLevel:100}).fitBounds(ISLAND_BOUNDS,{padding:[25,25]});
  L.control.zoom({position:'topright'}).addTo(map);
  L.control.scale({imperial:true,metric:true,position:'bottomleft'}).addTo(map);
  map.getPane('tilePane').classList.add('traffic-basemap');
  map.attributionControl.setPrefix(false);
  // Keep live layer credits attached to the map without covering its content.
  const credits=document.createElement('div');
  credits.className='map-attribution';
  credits.setAttribute('role','group');credits.setAttribute('aria-label','Map data credits');
  const frame=container.closest('.geographic-map-wrap,.rail-map-frame')||container;
  frame.insertAdjacentElement('afterend',credits);
  credits.append(map.attributionControl.getContainer());
  map.on('unload',()=>credits.remove());
  map.attributionControl.addAttribution('Roads: Honolulu / HOLIS · Schedules: OTS');
  const tiles=L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png',{maxZoom:19,minZoom:9,attribution:'© <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap contributors</a>',keepBuffer:1,updateWhenIdle:true}).addTo(map);
  map.createPane('fallback');map.getPane('fallback').style.zIndex=150;
  let tileErrors=0;
  tiles.on('tileerror',()=>{if(++tileErrors===5)document.getElementById('map-load-note').textContent='Some basemap tiles are unavailable. Local road and transit geometry is still shown.';});
  const carLayer=createCarLayer(map);
  const roadRenderer=L.canvas({padding:.35});
  const transitRenderer=L.canvas({padding:.35});
  const stopsRenderer=L.canvas({padding:.35});
  let roads=[],roadLayers=[],results=[],roadGroup=L.layerGroup().addTo(map),landLayer;
  let busLines=L.layerGroup(),railLines=L.layerGroup().addTo(map),stopGroup=L.layerGroup(),vehicleGroup=L.layerGroup().addTo(map),highlight=L.layerGroup().addTo(map);
  let serviceTrips=[],transitData=null,routeFilter='all',layerState={roads:true,buses:true,rail:true,stops:false,busRoutes:false},lastVehicles=[];
  let byRoute=new Map(),byStop=new Map(),vehicleLayers=new Map();
  function weight(road){const z=map.getZoom(),cls=road.properties.highway;const major=['motorway','trunk','primary'].includes(cls);return major?Math.max(1,Math.min(3,1.2+(z-11)*.25)):cls==='motorway_link'?Math.max(.7,Math.min(2,(z-8)*.2)):['secondary','tertiary'].includes(cls)?Math.max(.65,Math.min(2.2,(z-8)*.2)):Math.max(.4,Math.min(1.5,(z-9)*.16));}
  function style(feature){const minor=['residential','unclassified','service'].includes(feature.properties.highway);return {color:minor?'#aeb7b5':'#8c9996',weight:weight(feature),opacity:minor&&map.getZoom()<12?.35:.65,renderer:roadRenderer,lineCap:'round',lineJoin:'round'};}
  const resize=new ResizeObserver(()=>map.invalidateSize({pan:false}));resize.observe(container);
  const updateBusLabels=()=>container.classList.toggle('show-bus-numbers',map.getZoom()>=14);
  updateBusLabels();
  map.on('zoomend',()=>{updateBusLabels();roadLayers.forEach((layer,i)=>layer.setStyle(style(roads[i],i)));drawStops();onViewChange?.(map.getZoom());});
  map.on('moveend',()=>{drawStops();onViewChange?.(map.getZoom());});
  function setRoads(geojson){
    roads=geojson.features;roadGroup.clearLayers();roadLayers=[];
    for(let i=0;i<roads.length;i++){
      const feature=roads[i];
      const layer=L.geoJSON(feature,{interactive:interactiveRoads,style:()=>style(feature,i)}).getLayers()[0];
      if(!layer)continue;
      layer.on('click',e=>{L.DomEvent.stopPropagation(e);selectRoad(i,e.latlng);});roadLayers[i]=layer;roadGroup.addLayer(layer);
    }
  }
  function selectRoad(index,latlng){
    const feature=roads[index],result=results[index];if(!feature)return;
    highlight.clearLayers();L.geoJSON(feature,{style:{color:'#182f36',weight:9,opacity:.6,renderer:roadRenderer,interactive:false}}).addTo(highlight);
    const pos=latlng||roadLayers[index].getBounds().getCenter();
    const speed=result?.speed==null?'No estimate':`${Math.round(result.speed)} mph`;
    L.popup({maxWidth:260}).setLatLng(pos).setContent(`<div class="road-popup"><span class="popup-kicker">${esc(feature.properties.class)}</span><b>${esc(feature.properties.name||'Unnamed road')}</b><span class="road-status" style="color:${COLORS[result?.level||'unknown']}">${esc(result?.label||'No estimate')} · ${speed}</span></div>`).openOn(map);
    onRoad?.(feature,result);
  }
  function setRoadResults(data){results=data.segments;roadLayers.forEach((layer,i)=>layer.setStyle(style(roads[i],i)));}
  function setLand(geojson){if(landLayer)map.removeLayer(landLayer);landLayer=L.geoJSON(geojson,{pane:'fallback',interactive:false,style:{color:'#b1c9b1',weight:1,fillColor:'#e0ebcf',fillOpacity:1}});landLayer.addTo(map);map.attributionControl.addAttribution('Outline: Hawaiʻi GIS');}
  function setTransit(data){transitData=data;byRoute=new Map(data.routes.map(r=>[String(r.id),r]));byStop=new Map(data.stops.map(s=>[String(s.id),s]));drawRoutes();drawStops();}
  function setServiceTrips(trips){serviceTrips=trips;drawRoutes();}
  function drawRoutes(){
    busLines.clearLayers();railLines.clearLayers();if(!transitData)return;
    const unique=new Map();for(const trip of serviceTrips){const route=byRoute.get(String(trip.routeId));if(!route)continue;const rail=Number(route.type)!==3;if(rail||routeFilter===String(route.id)||layerState.busRoutes)unique.set(`${trip.routeId}|${trip.shapeId}`,{shapeId:trip.shapeId,rail,route});}
    for(const {shapeId,rail,route} of unique.values()){
      const shape=transitData.shapes[shapeId];if(!shape)continue;
      L.polyline(shape.map(p=>[p[1],p[0]]),{renderer:transitRenderer,color:rail?'#7950ad':'#267c9c',weight:rail?2:routeFilter===String(route.id)?3:1.1,opacity:rail?.8:routeFilter===String(route.id)?.8:.28,interactive:false}).addTo(rail?railLines:busLines);
    }
    setVisibility();
  }
  function drawStops(){
    stopGroup.clearLayers();if(!transitData||(!layerState.stops&&map.getZoom()<14))return;
    const bounds=map.getBounds().pad(.03);
    for(const stop of transitData.stops){
      if(!bounds.contains([stop.lat,stop.lon]))continue;
      const rail=stop.routes?.some(id=>Number(byRoute.get(String(id))?.type)!==3&&byRoute.has(String(id)));
      if(!layerState.stops&&!rail)continue;
      if(routeFilter!=='all'&&!stop.routes?.map(String).includes(routeFilter)&&!rail)continue;
      L.circleMarker([stop.lat,stop.lon],{renderer:stopsRenderer,radius:rail?4:3,color:rail?'#7650a8':'#2d8195',fillColor:'#fff',fillOpacity:1,weight:1.7}).addTo(stopGroup).on('click',()=>{onStop?.(stop);});
    }
    if(layerState.stops||map.getZoom()>=14){if(!map.hasLayer(stopGroup))map.addLayer(stopGroup);}else map.removeLayer(stopGroup);
  }
  function setVehicles(records){
    lastVehicles=records;
    const seen=new Set();
    for(const record of records){
      const route=byRoute.get(String(record.trip.routeId));if(!route||!record.position)continue;
      const rail=Number(route.type)!==3;if(rail?!layerState.rail:!layerState.buses)continue;
      const id=`${record.serviceDate}-${record.trip.id}`,selected=routeFilter==='all'||routeFilter===String(route.id);seen.add(id);
      const name=rail?'Skyline':`Bus ${route.shortName}`;
      let marker=vehicleLayers.get(id);
      if(!marker){
        const label=`Scheduled ${name}: ${record.trip.headsign}`;
        const icon=L.divIcon({className:`vehicle-icon ${rail?'train':'bus'}`,html:rail?TRAIN_GLYPH:`<span class="bus-symbol" aria-hidden="true">${BUS_GLYPH}</span><span class="bus-route-number" aria-hidden="true">${esc(route.shortName)}</span>`,iconSize:[24,24],iconAnchor:[12,12]});
        marker=L.marker([record.position.lat,record.position.lon],{icon,title:label,keyboard:true,zIndexOffset:rail?400:200});
        marker.addTo(vehicleGroup);vehicleLayers.set(id,marker);
        marker.getElement()?.setAttribute('aria-label',`${label}. View scheduled trip.`);
        marker.bindTooltip(`<strong>${rail?'Skyline train':`TheBus ${esc(route.shortName)}`}</strong><br>${esc(record.trip.headsign)}<small>Scheduled position · tap to inspect</small>`,{direction:'top',offset:[0,-8],opacity:1,className:rail?'train-route-tooltip':'bus-route-tooltip'});
        marker.getElement()?.addEventListener('keydown',event=>{if(event.key==='Enter'||event.key===' '){event.preventDefault();event.stopPropagation();marker.fire('click');}});
        marker.on('click',()=>{marker.openTooltip();onVehicle?.(marker._flowRecord);});
      }
      marker._flowRecord=record;marker.setLatLng([record.position.lat,record.position.lon]);marker.setOpacity(selected?1:.27);
      if(!rail)marker.getElement()?.classList.toggle('is-active-route',routeFilter!=='all'&&routeFilter===String(route.id));
    }
    for(const [id,marker]of vehicleLayers){if(!seen.has(id)){vehicleGroup.removeLayer(marker);vehicleLayers.delete(id);}}
  }
  function setVisibility(){
    [[roadGroup,layerState.roads],[busLines,layerState.busRoutes||routeFilter!=='all'],[railLines,layerState.rail]].forEach(([layer,show])=>{if(show&&!map.hasLayer(layer))map.addLayer(layer);else if(!show&&map.hasLayer(layer))map.removeLayer(layer);});
  }
  function toggleLayer(key,value){layerState[key]=value;if(key==='busRoutes')drawRoutes();setVisibility();drawStops();setVehicles(lastVehicles);}
  function selectRoute(id,fit=true){routeFilter=String(id);drawRoutes();drawStops();setVehicles(lastVehicles);if(id!=='all'&&fit){const points=[];for(const t of serviceTrips){if(String(t.routeId)===String(id)){const s=transitData.shapes[t.shapeId];if(s)points.push(...s.map(p=>[p[1],p[0]]));}}if(points.length)map.fitBounds(points,{padding:[55,55],maxZoom:15});}}
  function focus(id){map.fitBounds(id==='all'?ISLAND_BOUNDS:FOCUS_BOUNDS[id]||ISLAND_BOUNDS,{padding:[30,30],maxZoom:id==='all'?11:13});}
  function locateStop(stop){map.setView([stop.lat,stop.lon],16);L.popup().setLatLng([stop.lat,stop.lon]).setContent(`<b>${esc(stop.name)}</b><br>Stop ${esc(stop.id)} · scheduled departures in the timetable panel`).openOn(map);}
  function search(query){
    const q=normalizeRoadName(query);if(!q)return false;
    const found=roads.map((r,i)=>({r,i})).filter(({r})=>normalizeRoadName(r.properties.name||'').includes(q));
    if(!found.length)return false;
    const bounds=L.latLngBounds([]);for(const {i}of found)bounds.extend(roadLayers[i].getBounds());map.fitBounds(bounds,{padding:[55,55],maxZoom:16});selectRoad(found[0].i);return true;
  }
  return {map,setCarFlow:data=>carLayer.setData(data),setCarMotion:value=>carLayer.setRunning(value),setCarExternalClock:value=>carLayer.setExternalClock(value),advanceCarTime:deltaSeconds=>carLayer.advanceTime(deltaSeconds),setCarVisibility:value=>carLayer.setVisible(value),setCarSpeed:value=>carLayer.setSpeed(value),setRoads,setRoadResults,setTransit,setServiceTrips,setVehicles,setLand,toggleLayer,selectRoute,focus,locateStop,search,clearSelection:()=>{map.closePopup();highlight.clearLayers();},zoomIn:()=>map.zoomIn(),zoomOut:()=>map.zoomOut(),destroy:()=>{carLayer.destroy();resize.disconnect();map.remove();},getRoadNames:()=>[...new Set(roads.map(r=>r.properties.name).filter(Boolean))].sort()};
}
