import {DAY_RATES,DEFAULT_DAY_RATE} from './playback-clock.js?v=5.11.1';
/* Weighted traffic dots follow real centerlines. Animation is local to each segment. */
const DOT_COLORS={free:'#47a86b',slow:'#efae3d',heavy:'#e65a45',severe:'#9d2439'};
const wrap=(value,length)=>((value%length)+length)%length;
const smoothstep=value=>{const t=Math.max(0,Math.min(1,value));return t*t*(3-2*t);};
function retainPhases(previous,incoming){
  if(!previous?.length)return [...incoming];
  const phases=previous.slice(0,incoming.length);
  if(phases.length===incoming.length)return phases;
  // Keep every surviving dot in place. Fill the largest gaps when a snapshot
  // adds cars; a heap avoids quadratic work on long, densely occupied roads.
  const ordered=[...phases].sort((a,b)=>a-b),gaps=[];
  const push=gap=>{
    gaps.push(gap);let index=gaps.length-1;
    while(index>0){const parent=(index-1)>>1;if(gaps[parent].size>=gap.size)break;gaps[index]=gaps[parent];index=parent;}gaps[index]=gap;
  };
  const pop=()=>{
    const first=gaps[0],last=gaps.pop();
    if(gaps.length){let index=0;while(index*2+1<gaps.length){let child=index*2+1;if(child+1<gaps.length&&gaps[child+1].size>gaps[child].size)child++;if(gaps[child].size<=last.size)break;gaps[index]=gaps[child];index=child;}gaps[index]=last;}
    return first;
  };
  for(let index=0;index<ordered.length;index++)push({start:ordered[index],size:(index+1<ordered.length?ordered[index+1]:ordered[0]+1)-ordered[index]});
  while(phases.length<incoming.length){const gap=pop(),half=gap.size/2,phase=wrap(gap.start+half,1);phases.push(phase);push({start:gap.start,size:half});push({start:phase,size:half});}
  return phases;
}
export function createCarLayer(map) {
  const L=window.L;
  if(!map.getPane('carFlow')) {map.createPane('carFlow');map.getPane('carFlow').style.zIndex=450;map.getPane('carFlow').style.pointerEvents='none';}
  const canvas=L.DomUtil.create('canvas','car-flow-canvas',map.getPane('carFlow'));
  canvas.style.pointerEvents='none';canvas.style.position='absolute';
  canvas.setAttribute('role','img');canvas.setAttribute('aria-label','Loading modeled traffic dots');
  const context=canvas.getContext('2d');
  let data=null,visible=true,running=!matchMedia('(prefers-reduced-motion: reduce)').matches,speed=DEFAULT_DAY_RATE;
  let frame=0,lastTick=null,lastDraw=0,zooming=false,projectionVersion=0,packets=[],externalClock=false;
  let streamMotion=new Map();
  let width=0,height=0,dpr=1;
  const projected=new WeakMap();
  function project(stream){
    let cached=projected.get(stream.line);
    if(!cached||cached.version!==projectionVersion){
      // Leaflet's marker projection rounds every vertex to whole pixels. Keep
      // subpixels here so small neighborhood bends never collapse or zigzag.
      const origin=map.getPixelOrigin(),paneOffset=map.layerPointToContainerPoint([0,0]);
      const points=stream.line.map(p=>{const world=map.project([p[1],p[0]]);return {x:world.x-origin.x+paneOffset.x,y:world.y-origin.y+paneOffset.y};});
      const normals=[],edges=[];let pixels=0;
      for(let i=1;i<points.length;i++){
        const dx=points[i].x-points[i-1].x,dy=points[i].y-points[i-1].y,length=Math.hypot(dx,dy);
        pixels+=length;edges.push(length>0?{x:-dy/length,y:dx/length}:null);
      }
      const first=edges.find(Boolean)||{x:0,y:0};
      for(let i=0;i<points.length;i++){
        const before=edges[i-1]||edges[i]||first,after=edges[i]||before;
        // Shared vertex offsets make lane separation continuous at corners.
        normals.push({x:(before.x+after.x)/2,y:(before.y+after.y)/2});
      }
      const closed=Math.hypot((stream.line[0][0]-stream.line.at(-1)[0])*103600,(stream.line[0][1]-stream.line.at(-1)[1])*111200)<.5;
      if(closed){const before=edges.at(-1)||first,after=first;normals[0]=normals[normals.length-1]={x:(before.x+after.x)/2,y:(before.y+after.y)/2};}
      cached={version:projectionVersion,points,normals,pixels,closed,minX:Math.min(...points.map(p=>p.x)),maxX:Math.max(...points.map(p=>p.x)),minY:Math.min(...points.map(p=>p.y)),maxY:Math.max(...points.map(p=>p.y))};
      projected.set(stream.line,cached);
    }
    return cached;
  }
  function selectVisible(){
    packets=[];
    if(!data)return;
    const streams=data.streams.map(s=>({stream:s,motion:streamMotion.get(s.id),geometry:project(s),color:DOT_COLORS[s.congestionLevel]||'#899697',packetIndex:0}));
    for(const marker of data.markers){
      const record=streams[marker.streamIndex];if(!record)continue;
      const phase=record.motion.phases[record.packetIndex++];
      const b=record.geometry;
      if(b.maxX < -12||b.minX > width+12||b.maxY < -12||b.minY > height+12)continue;
      packets.push({phase,...record});
    }
    canvas.setAttribute('aria-label',`${running?'Moving':'Paused'} traffic dots. One dot represents ${data.markerWeight} cars. Green means flowing, amber slowing, and red congested. ${data.summary.markerCount.toLocaleString()} dots islandwide; ${packets.length.toLocaleString()} on roads in this view.`);
  }
  function resize(){
    if(zooming)return;
    const size=map.getSize();width=size.x;height=size.y;dpr=Math.min(window.devicePixelRatio||1,2);
    canvas.width=Math.round(width*dpr);canvas.height=Math.round(height*dpr);canvas.style.width=width+'px';canvas.style.height=height+'px';
    L.DomUtil.setPosition(canvas,map.containerPointToLayerPoint([0,0]));
    projectionVersion++;selectVisible();draw();
  }
  function position(packet){
    const s=packet.stream,distances=s.cumulativeKm;
    const travel=packet.phase*s.lengthKm+packet.motion.travelKm;
    const distance=((travel%s.lengthKm)+s.lengthKm)%s.lengthKm;
    let lo=0,hi=distances.length-1;
    while(lo+1<hi){const mid=(lo+hi)>>1;if(distances[mid]<=distance)lo=mid;else hi=mid;}
    const a=packet.geometry.points[lo],b=packet.geometry.points[Math.min(lo+1,packet.geometry.points.length-1)];
    const span=distances[lo+1]-distances[lo],t=span>0?(distance-distances[lo])/span:0;
    const dx=b.x-a.x,dy=b.y-a.y;
    const na=packet.geometry.normals[lo],nb=packet.geometry.normals[Math.min(lo+1,packet.geometry.normals.length-1)];
    // These are representative segment-local packets. Fade at the ends rather
    // than showing a fully visible dot teleport back across a short street.
    const edgeFraction=Math.min(.18,8/Math.max(1,packet.geometry.pixels));
    const alpha=packet.geometry.closed?1:smoothstep(Math.min(distance,s.lengthKm-distance)/(s.lengthKm*edgeFraction));
    return {x:a.x+dx*t,y:a.y+dy*t,nx:(na.x+(nb.x-na.x)*t)*s.direction,ny:(na.y+(nb.y-na.y)*t)*s.direction,alpha};
  }
  let symbolZoom=null,symbol=null;
  function dotSymbol(z){
    if(symbolZoom===z)return symbol;
    symbolZoom=z;
    const radius=Math.max(1.1,Math.min(2.8,1.4+(z-11)*.3));
    const path=new Path2D();path.arc(0,0,radius,0,Math.PI*2);
    symbol={path,radius};return symbol;
  }
  function draw(){
    context.setTransform(dpr,0,0,dpr,0,0);context.clearRect(0,0,width,height);
    if(!visible||zooming||!data)return;
    const dot=dotSymbol(map.getZoom()),offset=dot.radius+.35;
    context.strokeStyle='#ffffff';context.lineWidth=.6;
    for(const packet of packets){
      const p=position(packet);if(p.x < -14||p.x > width+14||p.y < -14||p.y > height+14)continue;
      // A display offset separates opposing streams; it does not imply lanes.
      const separation=offset*Math.min(1,packet.geometry.pixels/12);
      const x=p.x+p.nx*separation,y=p.y+p.ny*separation;
      context.setTransform(dpr,0,0,dpr,dpr*x,dpr*y);
      context.globalAlpha=p.alpha;
      context.fillStyle=packet.color;context.fill(dot.path);context.stroke(dot.path);
    }
    context.globalAlpha=1;
    context.setTransform(dpr,0,0,dpr,0,0);
  }
  function animate(now){
    frame=0;
    if(externalClock||!visible||!running||document.hidden)return;
    if(lastTick!==null)integrate(Math.min(Math.max(0,(now-lastTick)/1000),.1)*speed);
    lastTick=now;
    // 30 fps leaves room for the road layer, transit markers, and map interaction.
    if(now-lastDraw>=32){draw();lastDraw=now;}
    frame=requestAnimationFrame(animate);
  }
  function integrate(deltaSeconds){
    if(!data||!Number.isFinite(deltaSeconds)||deltaSeconds<=0)return;
    for(const stream of data.streams){
      const motion=streamMotion.get(stream.id);
      if(motion&&stream.lengthKm>0)motion.travelKm=wrap(motion.travelKm+deltaSeconds/3600*stream.speedKph*stream.direction,stream.lengthKm);
    }
  }
  function advanceTime(value){integrate(Number(value));draw();}
  function schedule(){cancelAnimationFrame(frame);frame=0;lastTick=null;if(!externalClock&&visible&&running&&!document.hidden)frame=requestAnimationFrame(animate);else draw();}
  function setData(value){
    data=value;
    const incoming=data?.streams.map(()=>[])??[];
    for(const marker of data?.markers??[])incoming[marker.streamIndex]?.push(marker.phase);
    const nextMotion=new Map();
    for(const [index,stream] of (data?.streams??[]).entries()){
      const previous=streamMotion.get(stream.id);
      nextMotion.set(stream.id,{travelKm:previous?.travelKm??0,phases:retainPhases(previous?.phases,incoming[index])});
    }
    streamMotion=nextMotion;
    selectVisible();draw();schedule();
  }
  function setRunning(value){running=Boolean(value);selectVisible();schedule();}
  function setVisible(value){visible=Boolean(value);canvas.style.display=visible?'':'none';schedule();}
  function setSpeed(value){speed=DAY_RATES.includes(Number(value))?Number(value):DEFAULT_DAY_RATE;}
  function setExternalClock(value){externalClock=Boolean(value);schedule();}
  const startZoom=()=>{zooming=true;canvas.style.visibility='hidden';};
  const endZoom=()=>{zooming=false;canvas.style.visibility='';resize();};
  const pageVisibility=()=>schedule();
  map.on('moveend resize',resize);map.on('zoomstart',startZoom);map.on('zoomend',endZoom);document.addEventListener('visibilitychange',pageVisibility);
  resize();schedule();
  return {setData,setRunning,setVisible,setSpeed,setExternalClock,advanceTime,destroy(){cancelAnimationFrame(frame);map.off('moveend resize',resize);map.off('zoomstart',startZoom);map.off('zoomend',endZoom);document.removeEventListener('visibilitychange',pageVisibility);canvas.remove();}};
}
