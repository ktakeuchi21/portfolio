import {islandLife,environment,addWindows,water,inBasin,basinShader} from './island-life.js?v=5.7.0';
import * as T from './vendor/three/three.module.js';
import {OrbitControls} from './vendor/three/OrbitControls.js';
import {clamp,xy,dist,usable,ridePosition} from './motion-model.js?v=5.7.0';
import {lineLegPaths} from './transit-route-geometry.js?v=3.13.0';
import {paint,carsAt} from './motion-traffic.js?v=5.7.0';
import {MARKET_CENTERS} from './rail-model.js?v=5.7.0';

const W=.68*103.6,D=.52*111.2,V=T.Vector3;
const picture=async url=>{const img=new Image();img.src=url;await img.decode();return img};
const material=(color,opts={})=>new T.MeshLambertMaterial({color,...opts});
export async function loadSurface(){
  const [base,img]=await Promise.all([picture('data/island-shade.webp'),picture('data/island-relief.png')]);
  const c=document.createElement('canvas');c.width=img.width;c.height=img.height;
  const g=c.getContext('2d',{willReadFrequently:true});g.drawImage(img,0,0);
  const pixels=g.getImageData(0,0,c.width,c.height).data;
  const elevation=new Float32Array(c.width*c.height);
  for(let i=0;i<elevation.length;i++)elevation[i]=pixels[i*4+2]?Math.max(.001,(pixels[i*4]*256+pixels[i*4+1]-32768)*.0001)*2.65:0;
  const at=(x,z)=>{
    const u=clamp((x/W+.5)*(c.width-1),0,c.width-1.01);
    const v=clamp((z/D+.5)*(c.height-1),0,c.height-1.01);
    const a=Math.floor(u),b=Math.floor(v),k=b*c.width+a,L=k+c.width;
    const dx=u-a,dz=v-b;
    return (elevation[k]*(1-dx)+elevation[k+1]*dx)*(1-dz)+(elevation[L]*(1-dx)+elevation[L+1]*dx)*dz;
  };
  return {base,at};
}
function dispose(root){
  const seen=new Set();
  root.traverse(o=>{
    for(const r of [o.geometry,o.material,o.isInstancedMesh&&o]){
      if(r&&!seen.has(r)){seen.add(r);r.dispose()}
    }
  });
  root.clear();
}
function stroke(parent,points,color,opacity=1){
  const mesh=new T.LineSegments(new T.BufferGeometry().setFromPoints(points),new T.LineBasicMaterial({color,transparent:true,opacity,depthWrite:false}));
  parent.add(mesh);return mesh;
}
function boxSet(parent,rows,color){
  if(!rows.length)return;
  const mesh=new T.InstancedMesh(new T.BoxGeometry(),material(color),rows.length),dummy=new T.Object3D();
  rows.forEach(([x,y,z,w,h,d,yaw=0,pitch=0],i)=>{
    dummy.position.set(x,y,z);dummy.scale.set(w,h,d);dummy.rotation.set(pitch,yaw,0,'YXZ');
    dummy.updateMatrix();mesh.setMatrixAt(i,dummy.matrix);
  });
  parent.add(mesh);return mesh;
}
function points(parent,max,pixelSize){
  const geo=new T.BufferGeometry(),coord=new T.BufferAttribute(new Float32Array(max*3),3),colors=new T.BufferAttribute(new Float32Array(max*3),3);
  geo.setAttribute('position',coord);geo.setAttribute('color',colors);geo.setDrawRange(0,0);
  const mat=new T.ShaderMaterial({
    uniforms:{size:{value:pixelSize}},vertexColors:true,transparent:true,depthWrite:false,
    vertexShader:'varying vec3 tint;uniform float size;void main(){tint=color;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);gl_PointSize=size;}',
    fragmentShader:'varying vec3 tint;void main(){float d=length(gl_PointCoord-.5);gl_FragColor=vec4(tint,1.-smoothstep(.34,.50,d));\n#include <colorspace_fragment>\n}'
  });
  const mesh=new T.Points(geo,mat);mesh.frustumCulled=false;mesh.renderOrder=5;parent.add(mesh);
  let n=0;const cache={};
  return {mesh,put(x,y,z,c,fade=1){
    if(n>=max)return;
    const col=cache[c]??=new T.Color(c);
    coord.setXYZ(n,x,y,z);colors.setXYZ(n,col.r*fade,col.g*fade,col.b*fade);n++;
  },update(size=pixelSize){
    geo.setDrawRange(0,n);coord.needsUpdate=true;colors.needsUpdate=true;n=0;mat.uniforms.size.value=size;
  }};
}
function buildTrain(scene){
  const train=new T.Group();scene.add(train);
  const bodies=[],windows=[],stripes=[],ac=[],doors=[],wheels=[];
  for(let i=0;i<4;i++){
    const z=.01955*(i-1.5);
    bodies.push([0,.002,z,.00295,.0032,.01895]);
    ac.push([0,.00374,z,.002,.00027,.012]);
    for(const side of [-1,1]){
      windows.push([side*.00149,.00235,z,.00005,.0013,.0189]);
      stripes.push([side*.0015,.00143,z,.00006,.00029,.0189]);
      for(const sign of [-1,1]){
        doors.push([side*.00153,.00191,z+sign*.0048,.00007,.0027,.00165]);
        wheels.push([0,.00028,z+sign*.006,.00245,.00064,.0027]);
      }
    }
  }
  for(const side of [-1,1]){
    windows.push([0,.00235,side*.03888,.00275,.0019,.0001]);
    stripes.push([0,.00118,side*.0389,.00273,.00032,.00013]);
  }
  boxSet(train,bodies,'#fcf9e9');boxSet(train,ac,'#b9cbd0');boxSet(train,windows,'#102c3d');
  boxSet(train,stripes,'#008c95');boxSet(train,doors,'#afc6c5');boxSet(train,wheels,'#253844');
  return train;
}
// Close zoom uses direction-aligned objects. At island scale, dots remain
// legible even when many trains or buses occupy the same screen pixel.
function makeVessel(scene){
  const group=new T.Group();scene.add(group);
  boxSet(group,[[-.003,0,0,.002,.002,.021],[.003,0,0,.002,.002,.021]],'#1b7d82');
  boxSet(group,[[0,.001,0,.0085,.001,.02],[0,.0036,0,.008,.00055,.017],[0,.005,.004,.004,.0003,.004]],'#f8faf8');
  boxSet(group,[[0,.00257,0,.0077,.0018,.016],[0,.00425,.004,.0038,.001,.0038]],'#15465a');
  boxSet(group,[[0,.005,0,.00023,.004,.00026]],'#e6ecda');
  return group;
}
function makeBus(scene){
  const group=new T.Group();scene.add(group);
  boxSet(group,[[0,.00125,0,.00258,.0024,.012],[0,.00297,0,.0026,.00029,.012]],'#e6eeed');
  boxSet(group,[[0,.00211,0,.00261,.0014,.01203]],'#163c4d');
  boxSet(group,[[0,.00112,0,.00265,.00048,.01207]],'#24b1cd');
  for(const sign of [-1,1])boxSet(group,[[0,.00028,sign*.00375,.00263,.00065,.00092]],'#092c38');
  return group;
}
function nearVehicles(scene){
  const create={rail:buildTrain,bus:makeBus,ferry:makeVessel};
  const pool={rail:[],bus:[],ferry:[]};
  const used={rail:0,bus:0,ferry:0};
  return {
    begin(){for(const type in pool)used[type]=0},
    put(p,x,y,z){
      const type=p.mode,slot=used[type]++;
      const obj=pool[type][slot]??=slot?pool[type][0].clone():create[type](scene);
      if(!obj.parent)scene.add(obj);
      obj.visible=true;
      obj.position.set(x,y,z);
      if(type==='rail'){obj.position.x-=.00165*Math.sin(p.angle);obj.position.z+=.00165*Math.cos(p.angle)}
      obj.rotation.y=Math.PI/2-p.angle;
    },
    finish(){
      for(const type in pool)for(let i=used[type];i<pool[type].length;i++)pool[type][i].visible=false;
    }
  };
}
export function createIsland(canvas,layer,surface,data,pick){
  const renderer=new T.WebGLRenderer({canvas,antialias:true,powerPreference:'high-performance',alpha:false});
  const scene=new T.Scene(),camera=new T.PerspectiveCamera(40,1,.02,300),controls=new OrbitControls(camera,canvas);
  controls.maxPolarAngle=Math.PI*.464;controls.minDistance=.18;controls.maxDistance=180;
  controls.screenSpacePanning=false;controls.zoomToCursor=true;controls.enableDamping=false;
  let dirty=true,w=0,h=0,prev=null,markers=[],ride=false,autoFrame=true,focus=null,tween=null;
  controls.addEventListener('change',()=>dirty=true);
  controls.addEventListener('start',()=>{tween=null;autoFrame=false});
  const ratio=Math.min(devicePixelRatio,1.6);
  renderer.setPixelRatio(ratio);
  const uniforms=environment();
  canvas.addEventListener("panchange",()=>dirty=true);
  const texture=new T.Texture(surface.base);
  texture.colorSpace=T.SRGBColorSpace;texture.needsUpdate=true;texture.anisotropy=4;
  const daySky=new T.Color('#8dd1e9'),nightSky=new T.Color('#081d39');
  const sun=new T.DirectionalLight('#ffedd0',1.4),hemi=new T.HemisphereLight('#eefaff','#bcd9ca',1.45);
  scene.add(sun,hemi);scene.background=daySky.clone();scene.fog=new T.Fog('#c4e7ed',35,138);
  // Continue the last row of the heightfield to the horizon, keeping the
  // shore and open water in one surface, even at high camera altitudes.
  const terrain=new T.PlaneGeometry(W,D,584,464);terrain.rotateX(-Math.PI/2);
  const coords=terrain.attributes.position;
  for(let i=0;i<coords.count;i++){
    const x=coords.getX(i),z=coords.getZ(i);
    coords.setXYZ(i,Math.abs(x)>W/2-.01?Math.sign(x)*240:x,surface.at(x,z),Math.abs(z)>D/2-.01?Math.sign(z)*240:z);
  }
  terrain.computeVertexNormals();
  // Anchor objects on the triangles actually drawn, including steep ridges.
  function at(x,z){
    const u=clamp((x/W+.5)*584,0,583.99999),v=clamp((z/D+.5)*464,0,463.99999);
    const a=Math.floor(u),b=Math.floor(v),i=b*585+a,dx=u-a,dz=v-b;
    return dx+dz<=1?coords.getY(i)*(1-dx-dz)+coords.getY(i+1)*dx+coords.getY(i+585)*dz:
      coords.getY(i+586)*(dx+dz-1)+coords.getY(i+585)*(1-dx)+coords.getY(i+1)*(1-dz);
  }
  const life=islandLife(scene,camera,at,uniforms,canvas,data.roads);
  const land=material('#ffffff',{map:texture});
  // The Atlas has an 8 km, north-up image centered at each of its 35 anchors.
  // Only keep the immediate neighborhood in GPU memory. The blend is a
  // function of ground position to avoid a moving seam when the train moves.
  const sites=Array.from(data.stationData,([id,st])=>({id,pos:xy(st.proposed)}));
  const aerials=new Map(),surfaceDetail={detailMap:{value:texture},detailMap2:{value:texture},
    centerA:{value:new T.Vector2(90,90)},centerB:{value:new T.Vector2(90,90)},detailLevel:{value:0}};
  function groundDetail(x,z,r){
    const d=surfaceDetail;d.detailLevel.value=clamp((11-r)/6,0,1);
    if(!d.detailLevel.value)return;
    const targets=sites.map(site=>({...site,d:Math.hypot(site.pos[0]-x,site.pos[1]-z)}))
      .filter(s=>s.d<6).sort((a,b)=>a.d-b.d).slice(0,2);
    for(const [i,id] of ['A','B'].entries()){
      const site=targets[i],center=d['center'+id].value;
      center.set(90,90);
      if(!site)continue;
      if(!aerials.has(site.id)){
        const entry={};
        aerials.set(site.id,entry);
        picture('data/station-context/'+site.id+'.jpg').then(img=>{
          if(aerials.get(site.id)!==entry)return;
          const t=entry.texture=new T.Texture(img);
          t.colorSpace=T.SRGBColorSpace;t.anisotropy=4;t.needsUpdate=true;
          dirty=true;
        }).catch(()=>{entry.failed=true});
      }
      const entry=aerials.get(site.id);
      aerials.delete(site.id);aerials.set(site.id,entry);
      if(entry.texture){
        d[i?'detailMap2':'detailMap'].value=entry.texture;
        center.set(...site.pos);
      }else d[i?'detailMap2':'detailMap'].value=texture;
    }
    while(aerials.size>4){
      const k=aerials.keys().next().value; aerials.get(k).texture?.dispose();aerials.delete(k);
    }
  }
  land.onBeforeCompile=shader=>{
    Object.assign(shader.uniforms,surfaceDetail,uniforms);
    shader.vertexShader='uniform float sailing; varying vec2 posXZ; varying float altitude;\n'+shader.vertexShader.replace('#include <begin_vertex>',`#include <begin_vertex>
      posXZ=position.xz;
      // Smooth coarse shoreline triangles at the three concept landings
      // in the onboard view. Terrain data and route endpoints stay intact.
      if(sailing>.5){
        float f=1.;
        ${basinShader}
        transformed.y*=smoothstep(.155,.255,f);
      }
      altitude=transformed.y;`);
    shader.fragmentShader=`varying vec2 posXZ; varying float altitude;
      uniform vec2 centerA,centerB;
      uniform sampler2D detailMap,detailMap2;
      uniform float detailLevel,seconds,dusk,rain;
      `+shader.fragmentShader.replace('#include <map_fragment>',`#include <map_fragment>
      vec2 edge=min(vMapUv,1.-vMapUv);
      diffuseColor.rgb=mix(vec3(.004025,.046665,.09306),diffuseColor.rgb,smoothstep(.003,.042,min(edge.x,edge.y)));
      if(detailLevel>0.){
        vec2 a=(posXZ-centerA)*vec2(.125,-.125);
        vec2 b=(posXZ-centerB)*vec2(.125,-.125);
        float f=1.-smoothstep(.31,.499,max(abs(a.x),abs(a.y)));
        float g=1.-smoothstep(.31,.499,max(abs(b.x),abs(b.y)));
        float k=clamp(.5+3.*(length(a)-length(b)),0.,1.);
        vec3 source=texture2D(detailMap,a+.5).rgb;
        vec3 dest=texture2D(detailMap2,b+.5).rgb;
        vec3 aerial=mix(source,dest,k);
        diffuseColor.rgb=mix(diffuseColor.rgb,aerial*1.56,detailLevel*max(f,g)*.96);
      }
      ${water}`);
  };
  const ground=new T.Mesh(terrain,land);scene.add(ground);
  const roads=new T.Group(),lines=new T.Group(),town=new T.Group();scene.add(roads,lines,town);
  const small=[],large=[],fast=[];
  const lights=points(scene,19000,1.6*ratio);
  for(const r of data.roads){
    const target=r.roadClass==='motorway'?fast:r.major?large:small;
    for(const path of r.xy){
      let last;
      for(const [x,z] of path){
        const p=new V(x,at(x,z)+.003,z);
        if(last)target.push(last,p);
        last=p;
      }
      if(r.modeled&&r.roadClass!=='motorway_link'){
        const [x,z]=path[0];lights.put(x,at(x,z)+.021,z,r.major?'#fff4ba':'#f7a94a');
      }
    }
  }
  lights.update();
  const minor=stroke(roads,small,'#e7dabb',.19),major=stroke(roads,large,'#fff2da',.34);
  stroke(roads,fast,'#fffce0',.65);
  const streetDots=points(scene,90000,3),busDots=points(scene,1600,5),trains=points(scene,1100,8);
  const focused=buildTrain(scene),fleet=nearVehicles(scene);
  let city=null;
  function addCity(rows){
    city=new Map();
    for(const row of rows){
      const k=Math.floor(row[1]/10000)*1000+Math.floor(row[2]/10000);
      if(!city.has(k))city.set(k,{x:row[1]/10000,z:row[2]/10000,rows:[]});
      city.get(k).rows.push(row);
    }
    dirty=true;
  }
  fetch('data/island-buildings.json').then(r=>r.json()).then(addCity).catch(()=>{layer.dataset.buildings='unavailable'});
  const facade=material('#e1dbca',{vertexColors:true,side:T.DoubleSide});
  const cameraClearance={value:0};
  facade.onBeforeCompile=shader=>{
    addWindows(shader,uniforms);
    shader.uniforms.clearance=cameraClearance;
    shader.fragmentShader='uniform float clearance;\n'+shader.fragmentShader.replace('#include <clipping_planes_fragment>',
       '#include <clipping_planes_fragment>\nif(length(vViewPosition)<clearance)discard;');
  };
  function buildingTile(block){
    const pos=[],col=[],apron=[];
    for(const row of block.rows){
      const polygon=[];
      for(let i=1;i<row.length;i+=2)polygon.push(new T.Vector2(row[i]/10000,row[i+1]/10000));
      const triangles=T.ShapeUtils.triangulateShape(polygon,[]);
      const ground=at(polygon[0].x,polygon[0].y);
      const y=ground+.001+row[0]/1000,base=ground-.018;
      const hue=Math.abs(row[1]*17+row[2]*13)%10;
      const tint=hue===0?[.74,.43,.29]:hue===1?[.4,.59,.64]:hue<5?[.64,.73,.75]:[.94,.96,.94];
      const atDock=ground<.0008||polygon.some(p=>inBasin(p.x,p.y));
      function v(p,h,c){apron.push(+atDock);pos.push(p.x,h,p.y);if(c===1)col.push(...tint);else col.push(c,c,c)}
      if(row[0]<=8&&polygon.length===4){
        const center=polygon.reduce((p,a)=>p.add(a),new T.Vector2()).multiplyScalar(.25);
        for(let i=0;i<4;i++){v(polygon[i],y,1);v(polygon[(i+1)%4],y,1);v(center,y+.00165,1)}
      }else for(const t of triangles)for(const i of t)v(polygon[i],y,1);
      for(let i=0;i<polygon.length;i++){
        const a=polygon[i],b=polygon[(i+1)%polygon.length];
        v(a,base,.67);v(b,base,.67);v(b,y,.81);
        v(a,base,.67);v(b,y,.81);v(a,y,.81);
      }
    }
    const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(pos,3));g.setAttribute('color',new T.Float32BufferAttribute(col,3));g.computeVertexNormals();
    g.setAttribute('atDock',new T.Uint8BufferAttribute(apron,1));
    block.mesh=new T.Mesh(g,facade);town.add(block.mesh);
  }
  function localDetails(x,z,r){
    if(!city)return;
    let count=0,installs=0;
    for(const block of city.values()){
      const skyline=ride&&block.x>8&&block.x<16&&block.z>16&&Math.hypot(block.x-x,block.z-z)<14;
      const visible=r<14&&(skyline||Math.hypot(block.x-x,block.z-z)<Math.min(5,2.2+r*.6));
      if(visible&&!block.mesh){
        if(installs++>=4){dirty=true;continue}
        buildingTile(block);
      }
      if(block.mesh)block.mesh.visible=visible;
      if(visible)count+=block.rows.length;
    }
    if(layer.dataset.buildings!==String(count))layer.dataset.buildings=count;
  }
  const cityLabels=['waianae','kapolei','haleiwa','downtown','kaneohe','hawaiikai','kahuku','mililani','ewa','kailua'];
  function routes(result){
    dispose(lines);layer.replaceChildren();markers=[];
    const beams=[],piers=[],roofs=[],strips=[],towers=[],rails=[],platforms=[],seen=new Set();
    function mark(p,place=false){
      const [x,z]=xy(p);
      const tag=document.createElement(place?'span':'button');tag.className=place?'town-name':'stop-name';
      tag.textContent=p.name;
      if(!place){tag.type='button';tag.onclick=()=>pick(p)}
      layer.append(tag);markers.push({tag,p,place,v:new V(x,at(x,z)+.042,z)});
    }
    for(const id of cityLabels)mark(MARKET_CENTERS[id],true);
    for(const line of result.lineResults.filter(usable)){
      if(line.mode==='bus')continue;
      const isRail=line.mode==='rail',segments=[];
      const alignment=lineLegPaths(line);
      for(const leg of alignment){
        let from;
        for(let i=1;i<leg.length;i++){
          const a=xy(leg[i-1]),b=xy(leg[i]),length=Math.ceil(dist(a,b)/.059);
          for(let j=0;j<=length;j++){
            const x=a[0]+(b[0]-a[0])*j/length,z=a[1]+(b[1]-a[1])*j/length;
            const y=isRail?at(x,z)+.017:.005;
            const p=new V(x,y,z);
            if(from&&p.distanceTo(from)>.00001){
              const d=p.clone().sub(from),length=d.length(),yaw=Math.atan2(d.x,d.z),pitch=-Math.asin(d.y/length);
              segments.push(from,p);
              if(isRail){
                beams.push([(from.x+x)/2,(from.y+y)/2-.0015,(from.z+z)/2,.007,.002,length+.0003,yaw,pitch]);
                piers.push([x,y-.011,z,.0018,.018,.0018]);
                for(const sign of [-1,1])strips.push([(from.x+x)/2+.00165*sign*Math.cos(yaw),(from.y+y)/2-.0002,(from.z+z)/2-.00165*sign*Math.sin(yaw),.00265,.00023,length,yaw,pitch]);
                for(const side of [-1,1])for(const gauge of [-1,1]){
                  const dx=side*.00165+gauge*.00072;
                  rails.push([(from.x+x)/2+dx*Math.cos(yaw),(from.y+y)/2+.00006,(from.z+z)/2-dx*Math.sin(yaw),.00011,.00011,length,yaw,pitch]);
                }
              }
            }
            from=p;
          }
        }
      }
      const alignmentPath=stroke(lines,segments,isRail?'#ffda89':'#48ffff',.95);alignmentPath.userData.route=true;
      if(isRail)for(let i=0;i<line.stations.length;i++){
        const st=line.stations[i];
        if(seen.has(st.id))continue;seen.add(st.id);
        if(st.id==='upperkalihi')continue;
        const [x,z]=xy(st),y=at(x,z);
        const near=points=>points?.map(xy).find(p=>dist(p,[x,z])>.04);
        const a=near(alignment[i-1]?.slice().reverse())||[x,z],b=near(alignment[i])||[x,z];
        const yaw=Math.atan2(b[0]-a[0],b[1]-a[1]);
        mark(st);platforms.push({st,yaw,x,z,y});
        towers.push([x,y+.014,z,.018,.004,.083,yaw]);
        for(const side of [-1,1]){
          const u=x+.0065*side*Math.cos(yaw),v=z-.0065*side*Math.sin(yaw);
          roofs.push([u,y+.022,v,.0068,.0006,.079,yaw]);
          for(const delta of [-.03,0,.03])towers.push([u+delta*Math.sin(yaw),y+.010,v+delta*Math.cos(yaw),.001,.023,.001,yaw]);
        }
      }
    }
    life.syncStations(platforms);
    boxSet(lines,rails,'#c9ccca');
    boxSet(lines,beams,'#cdc6b4');boxSet(lines,piers,'#b3b8ad');boxSet(lines,roofs,'#fff3c3');boxSet(lines,towers,'#e7dccd');boxSet(lines,strips,'#33413d');
  }
  function resize(){
    const a=canvas.clientWidth,b=canvas.clientHeight;
    if(a===w&&b===h||!a||!b)return;
    w=a;h=b;renderer.setSize(w,h,false);camera.aspect=w/h;camera.updateProjectionMatrix();dirty=true;
  }
  function fly(p=null,distance,instant=false){
    if(ride){ride=false;controls.enabled=true;camera.fov=40;camera.near=.014;camera.updateProjectionMatrix()}
    resize();const [x,z]=p?xy(p):[.7,5.15];
    const r=distance||Math.max(75,94/camera.aspect);autoFrame=!p;
    const target=new V(x,at(x,z),z),end=target.clone().add(new V(.095,.77,.64).normalize().multiplyScalar(r));
    focus=p;
    if(instant||matchMedia('(prefers-reduced-motion: reduce)').matches){
      controls.target.copy(target);camera.position.copy(end);controls.update();tween=null;
    }else tween={from:camera.position.clone(),start:controls.target.clone(),target,end,at:performance.now()};
    dirty=true;
  }
  function storyboard(state){
    const a=state.journey,t=a.route,sec=clamp(state.now-a.start,0,t.span);
    const ferry=t.l.mode==='ferry';
    const clock=age=>ferry?clamp((age-18)/(t.span-36)*t.span,0,t.span):age;
    const p=ridePosition(t,clock(sec)),[x,z]=xy(p);
    const ahead=xy(ridePosition(t,clock(Math.min(t.span,sec+2))));
    const behind=xy(ridePosition(t,clock(Math.max(0,sec-2))));
    let dir=dist(ahead,behind)>.002?Math.atan2(ahead[1]-behind[1],ahead[0]-behind[0]):p.angle;
    const call=t.calls[p.i];
    if(p.stopped&&p.i>0&&sec<t.span&&call.depart>call.arrive){
      const from=xy(ridePosition(t,Math.max(0,call.arrive-8)));
      const to=xy(ridePosition(t,Math.min(t.span,call.depart+8)));
      const initial=Math.atan2(z-from[1],x-from[0]),angle=Math.atan2(to[1]-z,to[0]-x)-initial;
      const f=clamp((sec-call.arrive)/(call.depart-call.arrive),0,1);
      dir=initial+Math.atan2(Math.sin(angle),Math.cos(angle))*f*f*(3-2*f);
    }
    const forward=new V(Math.cos(dir),0,Math.sin(dir)),side=new V(-forward.z,0,forward.x);
    const pt=new V(x,ferry?.0001:at(x,z)+.017,z).addScaledVector(side,ferry?0:.0016);
    const follow=state.lens==='follow'||state.lens==='pier';
    camera.fov=follow?(camera.aspect<1?64:48):state.lens==='cabin'?80:71;
    camera.near=.00009;camera.updateProjectionMatrix();
    focused.visible=follow&&!ferry;focused.position.copy(pt);
    const slope=!ferry&&dist(ahead,behind)>.002?clamp(Math.atan((at(...ahead)-at(...behind))/dist(ahead,behind)),-.08,.08):0;
    focused.rotation.set(-slope,Math.PI/2-dir,0,'YXZ');
    life.position(state,p,pt,forward,side,dir,slope,ferry);
    return {x,z,r:.22};
  }
  function draw(state,force=false){
    if(!canvas.clientWidth)return;
    const resized=w!==canvas.clientWidth||h!==canvas.clientHeight;
    resize();
    if(resized&&autoFrame&&!ride)fly(null,null,true);
    const riding=['ride','ferry'].includes(state.view);
    if(riding!==ride){ride=riding;controls.enabled=!ride;tween=null;if(!ride){camera.fov=40;camera.near=.014;camera.updateProjectionMatrix();fly(focus,focus?3:null,true)}dirty=true}
    if(prev!==state.result){routes(state.result);prev=state.result;dirty=true}
    if(!force&&!dirty&&!tween&&!state.playing)return;
    dirty=false;
    if(tween){
      const v=clamp((performance.now()-tween.at)/950,0,1),k=v*v*(3-2*v);
      camera.position.lerpVectors(tween.from,tween.end,k);controls.target.lerpVectors(tween.start,tween.target,k);controls.update();if(v>=1)tween=null;
    }
    const r=camera.position.distanceTo(controls.target);
    life.reset();
    for(const m of lines.children)if(m.userData.route)m.visible=!ride;
    focused.visible=false;
    cameraClearance.value=ride?(state.lens==='follow'?.117:.029):0;
    const here=ride&&state.journey?storyboard(state):{x:controls.target.x,z:controls.target.z,r};
    const daylight=Math.sin((state.now/3600-6.1)*Math.PI/12);
    const power=clamp(daylight*2.9+.31,.08,1),twilight=Math.max(0,1-Math.abs(daylight)*3.8);
    sun.position.set(15*Math.cos((state.now/3600-6)*Math.PI/12),Math.max(1,21*daylight),12);
    sun.color.set('#fff6d9').lerp(new T.Color('#ff955b'),twilight);
    sun.intensity=1.34*power;hemi.intensity=.29+1.43*power;
    scene.background.copy(nightSky).lerp(daySky,power).lerp(new T.Color('#ffc186'),twilight*.85);
    scene.fog.color.copy(scene.background);scene.fog.near=ride?2:Math.max(4,r*.83);scene.fog.far=ride?28:Math.max(62,r*2.6);

    if(state.weather==='rain'){
      sun.intensity*=.38;scene.fog.far=ride?5:Math.max(6,r*1.6);
      scene.fog.near=ride?.2:Math.max(.7,r*.75);
      scene.fog.color.set('#85a0ab').multiplyScalar(.25+power*.67);
    }
    life.tick(state,here,power,twilight);
    lights.mesh.visible=power<.6;minor.material.opacity=here.r<10?.085:.16;major.material.opacity=here.r<10?.22:.4;
    groundDetail(here.x,here.z,here.r);localDetails(here.x,here.z,here.r);
    carsAt(state.pair.design,state.now,(p,level,a)=>{
      const [x,z]=xy(p);
      if(here.r<10&&Math.hypot(x-here.x,z-here.z)>here.r+5)return;
      if(uniforms.sailing.value&&inBasin(x,z))return;
      if(here.r<2.4&&Math.hypot(x-here.x,z-here.z)<1.4){life.car(p,x,z,a);return}
      if(ride)return;
      streetDots.put(x,at(x,z)+(here.r<8?.003:.026),z,paint[level],.32+.68*a);
    });
    life.carsDone();
    streetDots.update(ratio*clamp(5.2-Math.log10(here.r+1)*1.22,2.65,5.2));
    fleet.begin();
    for(const p of data.vehicles(state,true)){
      const [x,z]=xy(p),train=p.mode!=='bus';
      if(ride&&((p.route?.l.id===state.journey.route.l.id&&p.route?.reverse===state.journey.route.reverse&&p.start===state.journey.start)||(p.tripId&&p.tripId===state.journey.route.run?.trip.id)))continue;
      if(uniforms.sailing.value&&(p.mode==='bus'&&inBasin(x,z)||p.mode==='ferry'&&Math.hypot(x-here.x,z-here.z)<.065))continue;
      const close=here.r<5&&Math.hypot(x-here.x,z-here.z)<Math.min(3,here.r+1.2);
      const y=p.mode==='ferry'?.001:at(x,z)+(p.mode==='rail'?.017:.002);
      if(close)fleet.put(p,x,y,z);
      if(!ride&&(!close||here.r>(train?2.2:1.45))){
        (train?trains:busDots).put(x,y+(here.r<5?.006:.025),z,p.mode==='rail'?'#fff4ce':paint[p.mode]);
      }
    }
    fleet.finish();
    busDots.update(4.75*ratio);trains.update(8.6*ratio);
    renderer.render(scene,camera);
    layer.hidden=ride||!state.labels||state.view==='growth';
    if(!layer.hidden){
      const placed=[];
      for(const {tag,v,place} of markers){
        const p=v.clone().project(camera),u=(p.x+1)*w/2,b=(1-p.y)*h/2;
        const show=place?r>=26:r<26;
        tag.hidden=!show||p.z>1||p.z< -1||u<45||u>w-45||b<40||b>h-42||placed.some(([a,z])=>Math.abs(u-a)<100&&Math.abs(b-z)<30);
        if(!tag.hidden){tag.style.left=u+'px';tag.style.top=b+'px';placed.push([u,b])}
      }
    }
  }
  function zoom(factor){
    autoFrame=false;tween=null;
    const off=camera.position.clone().sub(controls.target);
    camera.position.copy(controls.target).addScaledVector(off,1/factor);controls.update();dirty=true;
  }
  function nearestStation(u,v){
    let best=Infinity,p;
    for(const m of markers)if(!m.place){
      const k=m.v.clone().project(camera);
      const d=Math.hypot((k.x+1)*w/2-u,(1-k.y)*h/2-v);
      if(k.z<1&&d<best){p=m.p;best=d}
    }
    return best<42?p:null;
  }
  let lastDown;
  canvas.addEventListener('pointerdown',e=>lastDown=[e.offsetX,e.offsetY]);
  canvas.addEventListener('pointerup',e=>{
    if(ride||!lastDown||dist(lastDown,[e.offsetX,e.offsetY])>5)return;
    const stop=nearestStation(e.offsetX,e.offsetY);if(stop)pick(stop);
  });
  fly(null,null,true);
  function aerial(p,radius,angle,tilt){
    const [x,z]=xy(p),target=new V(x,at(x,z),z);
    controls.target.copy(target);
    camera.position.copy(target).add(new V(Math.sin(angle)*Math.cos(tilt),Math.sin(tilt),Math.cos(angle)*Math.cos(tilt)).multiplyScalar(radius));
    camera.lookAt(target);controls.update();autoFrame=false;tween=null;dirty=true;
  }
  return {draw,fly,zoom,aerial,get moving(){return !!tween||dirty},dispose(){controls.dispose();dispose(scene);for(const e of aerials.values())e.texture?.dispose();aerials.clear();texture.dispose();renderer.dispose()}};
}
