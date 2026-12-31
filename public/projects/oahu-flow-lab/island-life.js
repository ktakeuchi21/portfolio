import * as T from './vendor/three/three.module.js';
import {xy,clamp} from './motion-model.js?v=5.7.0';
const V=T.Vector3,pi=Math.PI;
const rand=i=>{const a=Math.sin(i*172.34+3.7)*40950.13;return a-Math.floor(a)};
export const environment=()=>({sunlight:{value:1},dusk:{value:0},seconds:{value:0},rain:{value:0},clouds:{value:.15},sailing:{value:0}});
// Ferry landings fall inside coarse shore cells. Suppress whole footprints in
// the modeled basins, including the narrow channel between the western piers.
const landings=[[-157.971847,21.328477],[-157.966,21.33052],[-157.8666,21.3064]];
const basins=[...landings.map(([lon,lat])=>xy({lon,lat})),[-.91,16.74]];
export const inBasin=(x,z)=>basins.some(([u,v])=>(x-u)**2+(z-v)**2<.215**2);
export const basinShader=basins.map(([x,z])=>`f=min(f,distance(posXZ,vec2(${x.toFixed(6)},${z.toFixed(6)})));`).join('\n');
export const water=`
  if(altitude<.0008){
    vec2 axis=vec2(.69,.72);
    float distanceKm=length(vViewPosition);
    vec2 uv=posXZ*vec2(190.,470.);
    float fine=sin(uv.x+sin(uv.y*1.8+seconds*.25)+seconds*.6)*sin(uv.y-seconds*.42+sin(uv.x*.9));
    float chop=sin(uv.x*.24+uv.y*.45+seconds*.24)*cos(uv.x*.21+seconds*.18);
    float surface=(fine*.6+chop*.4)*(1.-smoothstep(.25,3.,distanceKm));
    float highlight=pow(max(0.,dot(normalize(posXZ-cameraPosition.xz+vec2(.00001)),axis)),16.);
    vec3 light=mix(vec3(.006,.09,.145),vec3(.055,.45,.51),.38+.23*chop+.19*surface);
    light+=vec3(.55,.88,.94)*smoothstep(.67,.95,surface)*.58;
    light+=vec3(1.,.53,.21)*dusk*highlight*(1.+surface);
    light+=vec3(.09,.12,.14)*smoothstep(.4,.96,surface);
    diffuseColor.rgb=mix(light*(1.-.31*rain),diffuseColor.rgb,smoothstep(1.5,8.,distanceKm));
  }
`;
export function addWindows(shader,uniforms){
  Object.assign(shader.uniforms,uniforms);
  shader.vertexShader='attribute float atDock; uniform float sailing; varying vec3 site,wall;\n'+shader.vertexShader.replace('#include <begin_vertex>',`#include <begin_vertex>
    site=position;wall=normal;
    if(sailing>.5 && atDock>.5)transformed=vec3(0.,-500.,0.);`);
  shader.fragmentShader='varying vec3 site,wall;\nuniform float sunlight,dusk;\n'+shader.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>
    {
      vec3 n=normalize(wall);
      if(abs(n.y)<.33){
        float along=dot(site.xz,vec2(-n.z,n.x));
        vec2 cell=vec2(along*295.,site.y*300.);
        vec2 tile=fract(cell);
        float seed=fract(sin(dot(floor(cell),vec2(25.37,7.891)))*5432.36);
        float fade=(1.-smoothstep(.38,2.0,length(vViewPosition)))*(1.-smoothstep(.22,.83,length(fwidth(cell))));
        float glass=step(.16,tile.x)*step(.24,tile.y)*step(tile.y,.84)*fade;
        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.075,.185,.22)+vec3(.18,.24,.22)*seed,glass);
        diffuseColor.rgb*=1.-.23*step(.94,tile.y)*fade;
        totalEmissiveRadiance+=vec3(1.,.61,.23)*glass*step(.61,seed)*(1.-sunlight);
      }
    }`);
}
const cache=new Map();
function shape(key){
  if(!cache.has(key))cache.set(key,key==='rod'?new T.CylinderGeometry(.5,.5,1,10):key==='ball'?new T.SphereGeometry(.5,12,8):key==='loop'?new T.TorusGeometry(.42,.066,6,18):new T.BoxGeometry());
  return cache.get(key);
}
function collection(parent){
  const group=new T.Group();parent.add(group);
  const colors=new Map(),obj=new T.Object3D();
  function part(tint,x,y,z,w,h,d,kind='box',rx=0,ry=0,rz=0){
    const key=kind+(tint[0]==='!'?'!':'');
    if(!colors.has(key))colors.set(key,[]);
    obj.position.set(x,y,z);obj.rotation.set(rx,ry,rz,'YXZ');obj.scale.set(w,h,d);obj.updateMatrix();
    colors.get(key).push([obj.matrix.clone(),new T.Color(tint.replace('!',''))]);
  }
  function build(){
    for(const [key,rows] of colors){
      const mat=key.endsWith('!')?new T.MeshBasicMaterial():new T.MeshLambertMaterial();
      const mesh=new T.InstancedMesh(shape(key.replace('!','')),mat,rows.length);
      rows.forEach(([matrix,c],i)=>{mesh.setMatrixAt(i,matrix);mesh.setColorAt(i,c)});
      group.add(mesh);
    }
    group.scale.setScalar(.001);
    return group;
  }
  return {part,build};
}
function clear(group){
  for(const m of group.children){m.material.dispose();m.dispose()}
  group.removeFromParent();
}
function person(part,x,y,z,index,k=1,seated=false){
  const shirt=['#ae5239','#e8ac4c','#348386','#315c8b','#f8edcc','#72906b'][index%6],tone=['#da9266','#955a40','#ffc192','#ae7653'][index%4],h=seated?.52:.8;
  for(const s of [-1,1]){
    part('#304559',x+s*.108*k,y+h/2*k,z,.17*k,h*k,.19*k,'rod');
    part('#263e41',x+s*.108*k,y+.055*k,z,.18*k,.105*k,.3*k);
    part(tone,x+s*.215*k,y+(h+.26)*k,z,.09*k,.44*k,.09*k,'rod',0,0,s*.18);
  }
  part(shirt,x,y+(h+.30)*k,z,.48*k,.73*k,.32*k,'ball');
  part(tone,x,y+(h+.8)*k,z,.32*k,.4*k,.32*k,'ball');
  part('#332e28',x,y+(h+.90)*k,z,.343*k,.26*k,.35*k,'ball');
}
function carriage(scene){
  const {part:p,build}=collection(scene);
  const steel='#c5d8d6',dark='#224450',mint='#088c83',wood='#bd8957';
  p('#4c646d',0,.85,0,3.05,.12,18.5);
  p('#dce1d7',0,3.28,0,3.08,.1,18.5);
  for(const z of [-9.1,9.1]){
    p('#f6f3de',0,1.28,z,3,.78,.2);p(dark,0,1.66,z,2.9,.09,.28);
    p('#f4f3e9',0,3.05,z,3.04,.39,.22);
    for(const s of [-1,1])p(steel,s*1.4,2.2,z,.19,1.9,.2);
  }
  for(const s of [-1,1]){
    p('#e8e8db',s*1.47,1.37,0,.095,.99,18.3);
    p('#e8e8db',s*1.47,3.02,0,.095,.43,18.3);
    p(wood,s*1.38,1.87,0,.12,.055,18.34);
    p(dark,s*1.417,2.78,0,.09,.052,18.25);
    p('!#fff7d5',s*1.05,3.213,0,.18,.03,18.3);
    p(steel,s*.82,2.98,0,.045,.045,18.1);
    p('#0b716c',s*1.09,.914,0,.065,.007,18.2);
    for(let j=-4;j<=4;j++){
      const z=j*2.05;
      p('#fffdf0',s*1.436,2.34,z,.1,1.02,.152);
      p(dark,s*1.385,2.34,z,.021,1.01,.19);
      if(j%2===0)p(steel,s*.79,2.01,z,.047,2.13,.047,'rod');
      if(Math.abs(j)!==2){
        p('#165768',s*1.27,1.12,z,.4,.39,1.92);
        for(let i=0;i<4;i++){
          const v=z+(i-1.5)*.47;
          p(mint,s*1.18,1.37,v,.52,.12,.455);
          p(mint,s*1.385,1.65,v,.11,.44,.45,'box',0,0,-s*.09);
          if(Math.abs(z)>1&&rand(j*17+i+s)>.51)person(p,s*1.085,.925,v,19+4*j+i,.97,true);
        }
      }else{
        for(const d of [-1,0,1])p(steel,s*1.35,2.01,z+d*.73,.085,2.2,.048);
        p('#e1ad45',s*1.29,.93,z,.18,.02,1.51);
      }
    }
    for(let i=-16;i<=16;i++){
      const z=i*.518;
      p('#233d44',s*.82,2.88,z,.034,.2,.035);
      p('!#f7bc66',s*.82,2.72,z,.175,.175,.175,'loop',0,pi/2);
    }
  }
  for(const z of [-5.1,5.1]){
    p(dark,0,2.996,z,1.25,.39,.12);
    for(let i=0;i<6;i++)p(i<2?'!#f4dc91':'!#6fe7d5',(i-2.5)*.18,2.989,z,.122,.044,.13);
    person(p,.48,.92,z,7);
  }
  return build();
}
function vessel(scene){
  const {part:p,build}=collection(scene);
  for(const s of [-1,1]){
    p('#126978',s*2.91,.14,0,2,1.75,20);
    p('#faf3db',s*2.91,.97,0,2,.49,20);
    for(let z=-9;z<=9;z++)p('#f9f8e7',s*4,1.93,z,.07,1.13,.07,'rod');
    for(const y of [1.69,2.42])p('#f9f8e7',s*4,y,0,.073,.073,19.9);
  }
  p('#c38d59',0,1.25,0,8.24,.23,20.12);
  p('#fffbec',0,2.66,-1,6.68,2.61,12);
  p('#24536a',0,3,-1,6.83,1.48,12.15);
  p('#08948b',0,2.02,-1,6.86,.24,12.16);
  p('#ffffee',0,4,-1,7.54,.27,12.83);
  p('#e9ebde',0,4.86,1,3.98,1.62,4.06);
  p('#1b4155',0,5.06,1,4.05,.94,4.12);
  p('#ffffe6',0,6,1,4.66,.18,4.65);
  for(let x=-4;x<=4;x++)p('#e8edda',x,1.95,9.8,.06,1.16,.06,'rod');
  for(const y of [1.74,2.4])p('#f6faf8',0,y,9.8,8,.06,.06);
  for(let i=0;i<7;i++)person(p,i%2?3.36:-3.47,1.36,8-i*1.92,i);
  return build();
}
function palm(p,x,y,z,i){
  const h=6+rand(i)*6;
  p('#936c49',x,y+h/2,z,.28,h,.28,'rod',0,0,.046);
  for(let j=0;j<7;j++){
    const a=j*.897+i,d=1.3+rand(i+j)*.55;
    p(j%2?'#398149':'#709343',x-.022*h+Math.sin(a)*d,y+h+(j%3)*.23,z+Math.cos(a)*d,.83,.21,3.9,'ball',.19,a);
  }
}
function airplane(scene){
  const {part:p,build}=collection(scene);
  p('#fffbef',0,0,0,4.1,4.8,37,'ball');p('#2f8597',0,-.15,0,4.16,2,33,'ball');
  for(const s of [-1,1]){
    p('#c8d1cf',s*8,.03,-3,20,.8,4,'box',0,-s*.29);
    p('#d6e0dc',s*3,1,-14,7,.46,2,'box',0,-s*.2);
    p('#446079',s*6,-1.44,1,2.1,2,4.3,'ball');
  }
  p('#08685d',0,3.02,-14,1,5,4,'box',-.41);
  return build();
}

export function islandLife(scene,camera,at,uniforms,canvas,roads){
  const cabin=carriage(scene),boat=vessel(scene),plane=airplane(scene);
  const scenery=landmarks(scene,at),platforms=new Map();
  const boarding=new T.Group();scene.add(boarding);
  const boarders=Array.from({length:8},(_,i)=>{
    const body=collection(boarding);person(body.part,0,0,0,i);return body.build();
  });
  const gangway=collection(boarding);
  gangway.part('#ceac80',0,0,0,8.6,.22,2.5);
  for(const s of [-1,1]){
    gangway.part('#f6eaca',0,.91,s*1.14,8.6,.055,.065);
    for(let i=-4;i<=4;i++)gangway.part('#f6eaca',i,.47,s*1.14,.05,.9,.05,'rod');
  }
  const ramp=gangway.build();
  let stations=[];
  function syncStations(list){
    for(const item of platforms.values())item.dispose();
    platforms.clear();stations=list;
  }
  function installNear(view){
    scenery.visible=view.r<17;
    const visible=new Set();
    for(const stop of stations){
      if(view.r>=2.5||Math.hypot(stop.x-view.x,stop.z-view.z)>.52)continue;
      visible.add(stop.st.id);
      if(!platforms.has(stop.st.id)){
        platforms.set(stop.st.id,platformKit(scene,stop.st,stop.yaw,stop.x,stop.z,stop.y));
      }
    }
    for(const [id,item] of platforms)if(!visible.has(id)){item.dispose();platforms.delete(id)}
  }
  const sky=new T.Mesh(new T.SphereGeometry(185,32,20),new T.ShaderMaterial({
    uniforms,side:T.BackSide,depthWrite:false,
    vertexShader:`varying vec3 ray;void main(){ray=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader:`varying vec3 ray;uniform float seconds,sunlight,dusk,rain,clouds;
      float hash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.23);}
      float noise(vec2 x){vec2 i=floor(x),f=fract(x);f=f*f*(3.-2.*f);return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y);}
      void main(){
        vec3 v=normalize(ray);float y=clamp(v.y,0.,1.);
        vec3 sun=normalize(vec3(cos((seconds/3600.-6.)*.2618),max(.07,sin((seconds/3600.-6.)*.2618)),.42));
        float glare=pow(max(0.,dot(sun,v)),18.);
        vec3 horizon=mix(vec3(.68,.83,.89),vec3(1.,.52,.25),dusk);
        vec3 top=mix(vec3(.047,.29,.57),vec3(.18,.23,.43),dusk);
        vec3 c=mix(horizon,top,smoothstep(.0,.84,sqrt(y)));
        vec2 p=v.xz/(max(y,.0001)+.08)*1.7+vec2(seconds*.0013,0.);
        float a=.53*noise(p)+.27*noise(p*2.13)+.13*noise(p*4.61)+.07*noise(p*9.7);
        float coverage=smoothstep(.62-clouds*.39,.76-clouds*.39,a)*smoothstep(.005,.14,y);
        c=mix(c,vec3(.94,.96,.99)*(.64+.45*a-rain*.44),coverage);
        c=mix(c,vec3(.23,.34,.42),rain*.54);
        c+=(1.-rain)*vec3(1.,.76,.5)*(glare*.74+smoothstep(.9995,.9998,dot(sun,v))*2.);
        c=mix(vec3(.002,.01,.032)+vec3(.011,.024,.043)*(1.-y),c,sunlight);
        gl_FragColor=vec4(c,1.);
        #include <colorspace_fragment>
      }`
  }));
  scene.add(sky);sky.renderOrder=-5;
  const wake=new T.Group();scene.add(wake);
  for(const s of [-1,1]){
    const shape=new T.PlaneGeometry(.004,.061);shape.rotateX(-pi/2);
    const foam=new T.Mesh(shape,new T.MeshBasicMaterial({color:'#d7fffd',transparent:true,opacity:.67}));
    foam.position.set(s*.010,.00067,-.037);foam.rotation.y=-s*.225;wake.add(foam);
  }
  const ring=new T.Mesh(new T.CylinderGeometry(.0056,.0056,.23,26,1,true),new T.MeshBasicMaterial({color:'#162227',side:T.DoubleSide}));
  ring.geometry.rotateX(pi/2);scene.add(ring);
  const lamps=collection(scene);
  for(let i=0;i<18;i++)for(const s of [-1,1])lamps.part('!#ffd694',s*3.5,3.45,12*i-108,.22,.32,1.8);
  const tunnel=lamps.build();
  const veil=new T.BufferGeometry(),drops=[];
  for(let i=0;i<1500;i++){
    const x=rand(i)*.063-.0315,y=rand(i+80)*.045-.02,z=rand(i+150)*.063-.0315;
    drops.push(x,y,z,x+.00025,y-.0011,z);
  }
  veil.setAttribute('position',new T.Float32BufferAttribute(drops,3));
  const rain=new T.LineSegments(veil,new T.LineBasicMaterial({color:'#e3eef5',transparent:true,opacity:.37}));scene.add(rain);
  const auto=new T.InstancedMesh(shape('box'),new T.MeshLambertMaterial(),1350);
  const signals=new T.InstancedMesh(shape('box'),new T.MeshBasicMaterial(),1350);
  scene.add(auto,signals);auto.frustumCulled=signals.frustumCulled=false;
  const dummy=new T.Object3D();
  let cars=0,night=false;
  function car(p,x,z,ease){
    if(cars>=450||ease<.1)return;
    const y=at(x,z)+.0016,a=pi-p.bearing*pi/180;
    dummy.rotation.set(0,a,0);
    function add(mesh,i,dx,dy,dz,w,h,l,color){
      dummy.position.set(x+dx*Math.cos(a)+dz*Math.sin(a),y+dy,z+dz*Math.cos(a)-dx*Math.sin(a));
      dummy.scale.set(w,h,l);dummy.updateMatrix();mesh.setMatrixAt(i,dummy.matrix);mesh.setColorAt(i,new T.Color(color));
    }
    add(auto,3*cars,0,0,0,.00186,.00093,.0046,['#faf1dc','#bd643f','#83a2b1','#577679','#ebf3f3'][cars%5]);
    add(auto,3*cars+1,0,.00069,-.0002,.00163,.00065,.00242,'#365367');
    add(auto,3*cars+2,0,.001,-.0002,.00167,.00009,.00148,'#e3dcca');
    add(signals,3*cars,0,.0001,-.00232,.00154,.00022,.00008,'#ff463f');
    for(const n of [-1,1])add(signals,3*cars+(n===1?1:2),n*.00065,.0001,.00232,night?.00062:.00042,.00024,.00008,'#fff4c9');
    cars++;
  }
  function carsDone(){
    for(const mesh of [auto,signals]){mesh.count=cars*3;mesh.instanceMatrix.needsUpdate=true;if(mesh.instanceColor)mesh.instanceColor.needsUpdate=true}
    cars=0;
  }
  const bins=new Map();
  for(const road of roads){
    if(!road.modeled||road.roadClass.startsWith('motorway'))continue;
    const [x,z]=road.pt,key=Math.floor(x)*1000+Math.floor(z);
    if(!bins.has(key))bins.set(key,[]);
    bins.get(key).push(road);
  }
  let detail=null,districtKey='',growthBlock=null,growthKey='',crowd=[];
  function district(x,z){
    const sailing=uniforms.sailing.value>0;
    const k=Math.round(x*2)+','+Math.round(z*2)+','+sailing;
    if(k===districtKey)return;
    districtKey=k;if(detail)clear(detail);
    for(const p of crowd)clear(p.mesh);crowd=[];
    const {part:p,build}=collection(scene);
    let count=0;
    for(let ix=Math.floor(x)-1;ix<=Math.floor(x)+1;ix++)for(let iz=Math.floor(z)-1;iz<=Math.floor(z)+1;iz++){
      for(const road of bins.get(ix*1000+iz)||[]){
        if(count>225||Math.hypot(road.pt[0]-x,road.pt[1]-z)>1.04)continue;
        const line=road.xy[0],a=line[0],b=line.at(-1);
        const angle=Math.atan2(b[0]-a[0],b[1]-a[1]),seed=a[0]*332+a[1]*671;
        const w=road.major?.013:.008;
        for(const side of [-1,1]){
          const u=a[0]+side*w*Math.cos(angle),v=a[1]-side*w*Math.sin(angle),ground=at(u,v);
          if(ground<.001||rand(seed+side)<.34||sailing&&inBasin(u,v))continue;
          if(rand(seed)>.48)palm(p,u*1000,ground*1000,v*1000,seed);
          else{
            p('#735735',u*1000,ground*1000+2.5,v*1000,.6,5,.55,'rod');
            p(rand(seed+5)>.5?'#619049':'#33754f',u*1000,ground*1000+6,v*1000,9,7,8,'ball');
          }
          count++;
        }
        if(crowd.length<12&&(!sailing||!inBasin(...a))&&Math.hypot(x-a[0],z-a[1])<.39&&Math.hypot(a[0]-b[0],a[1]-b[1])>.03){
          const body=collection(scene),bike=crowd.length%3===0;
          person(body.part,0,0,0,crowd.length,1,bike);
          if(bike){
            for(const dz of [-.59,.59])body.part('#1b252b',0,.34,dz,.7,.7,.7,'loop',0,pi/2);
            body.part('#b34d29',0,.45,0,.06,.1,1.1);
          }
          crowd.push({mesh:body.build(),a,b,angle,seed,w,bike});
        }
      }
    }
    // Low trees between buildings, with density keyed to the hillshade.
    for(let i=0;i<360;i++){
      const u=Math.round(x*2)*.5+rand(i*49)*1.6-.8,v=Math.round(z*2)*.5+rand(i*27+4)*1.6-.8;
      const h=at(u,v)*1000;
      if(h<3||h>700||sailing&&inBasin(u,v))continue;
      const r=rand(i+3);
      if(i%9===0)palm(p,u*1000,h,v*1000,i);
      else {
        p('#766349',u*1000,h+3,v*1000,.58,6,.58,'rod');
        p(r>.6?'#4b8942':r>.2?'#3f6949':'#6f994b',u*1000,h+5+r*4,v*1000,8+r*5,7+r*4,8+r*5,'ball');
      }
    }
    detail=build();
  }
  function blocks(state){
    const g=state.growth;if(!g)return;
    const id=g.id+g.blocks;if(id===growthKey)return;
    growthKey=id;
    if(growthBlock)clear(growthBlock);
    const {part:p,build}=collection(scene);
    const [ox,oz]=xy(g.point);
    for(let i=0,j=0;i<g.blocks&&j<120;j++){
      const a=j*2.4,d=.092+.033*Math.sqrt(j),x=ox+Math.sin(a)*d,z=oz+Math.cos(a)*d;
      const y=at(x,z)*1000;if(y<1)continue;
      i++;
      const col=['#ead3a0','#edd3b4','#bee1c9'][i%3],h=13+i%4*3;
      p(col,x*1000,y+h/2,z*1000,22,h,22);
      p('#4d9072',x*1000,y+h,z*1000,23,.67,23);
      for(let j=3;j<h;j+=3)p('#41807f',x*1000,y+j,z*1000,22.4,1.42,22.4);
      p('#fff7e6',x*1000,y+3,z*1000,24,.35,24);
      p('#81ac70',x*1000-18,y+.13,z*1000,10,.5,25);
      for(let j=0;j<5;j++)palm(p,x*1000-17,y,z*1000-9+j*4,i+j);
      p('#2bb6ae',x*1000+15,y+.16,z*1000,2,.27,32);
    }
    growthBlock=build();
  }
  function tick(state,view,power,twilight){
    const time=state.now,r=view.r,weather=state.weather,close=r<3.3;
    uniforms.sunlight.value=power;uniforms.dusk.value=twilight;uniforms.seconds.value=time;
    uniforms.clouds.value=weather==='clear'?.19:weather==='cloud'?.8:1;
    uniforms.rain.value=weather==='rain'?1:0;
    sky.position.copy(camera.position);rain.visible=weather==='rain'&&close&&!ring.visible;
    rain.position.copy(camera.position);rain.position.y-=time* .007% .004;
    night=power<.46;
    const phase=time%125/125,air=xy({lat:21.315,lon:-157.92});
    plane.position.set(air[0]+(phase-.74)*9,Math.max(.012,(.77-phase)*.62),air[1]-(phase-.74)*1.45);
    plane.rotation.set(0,1.74,.04);
    installNear(view);
    if(close)district(view.x,view.z);
    if(detail)detail.visible=close;
    for(const p of crowd){
      p.mesh.visible=close;
      if(!close)continue;
      const f=(rand(p.seed)+time*(p.bike?.004:.0013)/Math.hypot(p.b[0]-p.a[0],p.b[1]-p.a[1]))%2;
      const t=1-Math.abs(1-f);
      const x=p.a[0]+(p.b[0]-p.a[0])*t+p.w*.63*Math.cos(p.angle),z=p.a[1]+(p.b[1]-p.a[1])*t-p.w*.63*Math.sin(p.angle);
      p.mesh.position.set(x,at(x,z)+.0005,z);p.mesh.rotation.y=p.angle+(f>1?pi:0);
    }
    if(state.view==='growth')blocks(state);
    if(growthBlock)growthBlock.visible=state.view==='growth';
  }
  let yaw=0,pitch=0,down=null,last='',canPan=false;
  canvas.addEventListener('pointerdown',e=>{
    if(canPan){canvas.setPointerCapture(e.pointerId);down=[e.clientX,e.clientY,yaw,pitch]}
  });
  canvas.addEventListener('pointermove',e=>{
    if(!down)return;
    yaw=down[2]-(e.clientX-down[0])*.007;
    pitch=clamp(down[3]+(e.clientY-down[1])*.006,-1.17,1.17);
    canvas.dispatchEvent(new Event('panchange'));
  });
  for(const k of ['pointerup','pointercancel','lostpointercapture'])canvas.addEventListener(k,()=>down=null);
  function reset(){
    uniforms.sailing.value=0;boarding.visible=false;
    canPan=false;boat.visible=cabin.visible=ring.visible=wake.visible=tunnel.visible=false;
  }
  function position(state,p,pt,forward,side,dir,slope,boatTrip){
    const lens=state.lens,time=state.now;
    if(lens!==last){yaw=pitch=0;last=lens;down=null}
    const follow=lens==='follow';
    let angle=pi/2-dir,underway=1;
    const sway=state.calm?0:Math.sin(time*1.92)*(boatTrip?.00014:.000018)*(state.weather==='rain'?1.6:1);
    canPan=!follow;
    const isTunnel=!boatTrip&&state.journey.route.calls.slice(p.i,p.i+2).every(c=>['upperkalihi','kaneohe'].includes(c.id))&&p.t>.048&&p.t<.93;
    if(isTunnel){
      ring.visible=tunnel.visible=true;
      ring.position.copy(pt).add(new V(0,.0016,0));ring.rotation.set(-slope,angle,0,'YXZ');
      tunnel.position.copy(pt).addScaledVector(forward,-time*.015%.012);tunnel.rotation.set(-slope,angle,0,'YXZ');
    }
    if(boatTrip){
      uniforms.sailing.value=1;
      boat.visible=wake.visible=true;

      const {start,route}=state.journey;
      const age=time-start,remaining=start+route.span-time,leave=age<remaining;
      const terminal=leave?route.calls[0]:route.calls.at(-1);
      const [u,v]=xy(terminal);
      const portTime=leave?age:remaining,berth=portTime<18;
      // Both directions moor parallel to the apron. Ease the bow, deck and
      // chase cameras together between the mooring and the navigation leg.
      const k=clamp((portTime-18)/14,0,1);
      underway=k*k*(3-2*k);
      angle=Math.atan2(Math.sin(angle),Math.cos(angle))*underway;
      dir=pi/2-angle;
      forward.set(Math.cos(dir),0,Math.sin(dir));side.set(-forward.z,0,forward.x);
      boat.position.copy(pt);boat.position.y+=sway;
      boat.rotation.set(.008*Math.sin(time*1.3),angle,sway*60,'YXZ');
      wake.position.copy(pt);wake.rotation.y=angle;wake.visible=!p.stopped&&underway>.45;
      if(berth){
        boarding.visible=true;
        boarding.position.set(u,0,v);
        // Keep the boat at the berth while people cross the gangway.
        boat.position.set(u,sway,v);boat.rotation.y=0;
        ramp.position.set(-.0061,.00143,.0061);
        for(const [j,h] of boarders.entries()){
          const f=clamp((portTime-j*1.4)/6,0,1);
          h.position.set(-.0109+.00779*f,.00153,.00603+(j%2?.00041:-.00041));
          h.rotation.y=leave?pi/2:-pi/2;
        }
      }
      if(lens==='pier'||follow&&underway<1){
        canPan=false;
        const from=pt.clone().add(new V(.018,.0149,.026));
        const chase=pt.clone().addScaledVector(forward,-.052).addScaledVector(side,.052*.54);
        chase.y=Math.max(pt.y+.052*.41,at(chase.x,chase.z)+.025);
        camera.position.copy(from).lerp(chase,underway);
        camera.lookAt(pt.clone().add(new V(-.004,.0019,0)).lerp(pt.clone().addScaledVector(forward,.02),underway));
        return;
      }
    }
    if(lens==='cabin'&&!boatTrip){
      cabin.visible=true;cabin.position.copy(pt);cabin.rotation.set(-slope,angle,0,'YXZ');
    }
    if(follow){
      const range=boatTrip?.052:.098;
      camera.position.copy(pt).addScaledVector(forward,-range).addScaledVector(side,range*.54);
      camera.position.y+=range*.41;
      camera.position.y=Math.max(camera.position.y,at(camera.position.x,camera.position.z)+.025);
      camera.lookAt(pt.clone().addScaledVector(forward,.02));
      if(isTunnel){camera.position.copy(pt).addScaledVector(forward,-.045);camera.position.y+=.002;camera.lookAt(pt.clone().addScaledVector(forward,.04))}
      return;
    }
    const a=({left:-1.33,right:1.33,front:0,window:.61,cabin:0,deck:0,port:-1.38,starboard:1.38})[lens]||0;
    const h=lens==='cabin'?.00244:boatTrip?.00298:.00235;
    camera.position.copy(pt).addScaledVector(side,lens==='left'?-.00128:lens==='right'?.00128:lens==='window'?.0014:0);
    if(boatTrip)camera.position.addScaledVector(forward,.00748);
    camera.position.y+=h+sway;
    const dirLook=dir+a+yaw,tilt=pitch+(boatTrip?-.068:lens==='cabin'?-.075:-.105)+Math.cos(a+yaw)*slope;
    camera.lookAt(camera.position.clone().add(new V(Math.cos(dirLook)*Math.cos(tilt),Math.sin(tilt),Math.sin(dirLook)*Math.cos(tilt))));
    if(!state.calm)camera.rotateZ(sway*49);
  }
  reset();
  return {car,carsDone,reset,position,tick,syncStations};
}

// A station kit is reused at the nearest calls only. Local dimensions
// below are in meters. The island scene uses kilometers.
function platformKit(parent,st,yaw,x,z,y){
  const {part:p,build}=collection(parent);
  const coastal=['makaha','waianae','maili','nanakuli','kahe','koolina','hawaiikai'].includes(st.id);
  const inland=['haleiwa','dole-plantation','whitmore','wahiawa','mililani','waipio'].includes(st.id);
  const trim=coastal?'#148991':inland?'#367141':'#166377';
  const timber=coastal||inland?'#ab7742':'#879b9c';
  for(const s of [-1,1]){
    p('#fac245',s*3.49,16.08,0,.47,.075,81);
    p('#d9d6bf',s*5.91,16.54,0,4.96,1.11,81);
    p('#ffc348',s*3.82,17.118,0,.42,.048,81);
    p(trim,s*3.68,21.97,0,.32,.31,79);
    p(timber,s*5.78,21.61,0,4.41,.11,78.6);
    for(let i=-19;i<=19;i++){
      p(timber,s*5.86,21.49,i*2,4.8,.115,.15);
      p('#b2c4bf',s*8.31,17.77,i*2,.075,1.38,.08);
    }
    for(const dx of [4.55,7.25])p('!#fff0c4',s*dx,21.39,0,.065,.044,75);
    for(const altitude of [17.56,18.44])p('#c5d9d5',s*8.31,altitude,0,.075,.09,81);
    for(let i=-3;i<=3;i++){
      const k=i*11;
      p('#e9d6ad',s*7.85,19.26,k,.26,4.42,.28);
      p('#f1ead3',s*6.17,20.59,k,4.1,.25,.23,'box',0,0,-s*.39);
      p(timber,s*7.7,17.57,k+3,.7,.135,3.7);
      p('#3b6667',s*7.7,17.38,k+3,.36,.35,3.34);
      p(trim,s*6.45,20.41,k,1.68,.53,.09);
      if(i%2===0)person(p,5.0*s,17.08,k+2,5+i);
      if(i!==0)person(p,6.32*s,17.08,k-.8,i+9);
    }
    for(let j=0;j<6;j++){
      const dz=(j-2.5)*13;
      p('#425c62',s*4.26,17.122,dz,.25,.04,2);
      for(const side of [-1,1])p('#f4eee1',s*4.22,17.15,dz+side*1.15,.56,.045,.11);
    }
    for(let j=0;j<8;j++)palm(p,s*(16+j%2*8),-.7,j*14-52,j*3+s);
    p(trim,s*8.9,12.5,19,4,15,4.32);
    p('#a5cdd3',s*9,12.5,19,4.07,14.87,3.8);
  }
  const group=build();group.position.set(x,y,z);group.rotation.y=yaw;
  const surface=document.createElement('canvas');surface.width=768;surface.height=128;
  const g=surface.getContext('2d');
  g.fillStyle='#09494e';g.fillRect(0,0,768,128);g.fillStyle='#ffba57';g.fillRect(0,116,768,12);
  g.fillStyle='#fff8e2';g.textAlign='center';g.font='600 63px system-ui';g.fillText(st.name,384,82,722);
  const map=new T.CanvasTexture(surface);map.colorSpace=T.SRGBColorSpace;map.anisotropy=4;
  const geo=new T.PlaneGeometry(5,.83);
  const material=new T.MeshBasicMaterial({map});
  for(const side of [-1,1])for(const k of [-26,-5,3.2,17,31]){
    const sign=new T.Mesh(geo,material);
    sign.position.set(6.9*side,19.08,k);sign.rotation.y=-side*pi/2;group.add(sign);
  }
  return {group,dispose(){
    map.dispose();geo.dispose();material.dispose();
    for(const o of [...group.children])if(!o.isInstancedMesh)group.remove(o);
    clear(group);
  }};
}
function landmarks(scene,at){
  const {part:p,build}=collection(scene);
  const anchor=(lon,lat)=>{
    const [x,z]=xy({lat,lon});return [x*1000,z*1000,at(x,z)*1000];
  };
  // Honolulu waterfront clock tower, port cranes and airport operations area.
  const [x,z,y]=anchor(-157.8659,21.30685);
  p('#f0d4a5',x,y+23,z,12.8,46,12.8);
  p('#a67639',x,y+44,z,15.6,2,15.6);
  p('#dec298',x,y+50,z,10,12,10);
  p('#599284',x,y+58,z,11,6,11);
  p('#6f947c',x,y+65,z,2,10,2,'rod');
  for(const s of [-1,1]){
    p('!#fff4c9',x,y+39,z+s*6.5,6,1,6,'rod',pi/2);
    p('!#fff4c9',x+s*6.5,y+39,z,6,1,6,'rod',0,0,pi/2);
  }
  for(let i=0;i<6;i++){
    const [u,v,h]=anchor(-157.88+i*.00125,21.309-i*.0004);
    for(const s of [-1,1])p('#dd5943',u+9*s,h+28,v,3,60,4);
    p('#fb8150',u,h+48,v,6,4,96,'box',-.2);
    p('#c84934',u,h+60,v,22,2,4);
  }
  const [a,b,c]=anchor(-157.922,21.3254);
  p('#dfd7bf',a,c+23,b,9,46,9,'rod');
  p('#456876',a,c+47,b,16,7,16,'rod');
  p('#e9e7cc',a,c+51,b,18,1,18,'rod');
  for(let i=0;i<12;i++)for(const s of [-1,1]){
    const [u,v,h]=anchor(-157.938+.002*i,21.315+.00048*i+.00055*s);
    p('!#ffffc3',u,h+1,v,2,1,2);
  }
  // Shade canopies, a boarding apron and fenders for the two planned services.
  for(const [lon,lat] of landings){
    const [u,v]=anchor(lon,lat);
    p('#ad8662',u-13,1,v,9,1,45);
    for(let j=-2;j<=2;j++){
      p('#e9eee5',u-9,2,v+10*j,.5,4,.5,'rod');
      p('#3e6372',u-9,1,v+10*j,.69,1.4,.69,'rod');
    }
    p('#e7e7d5',u-14,5,v,8,.35,22);
    for(const s of [-1,1])for(const t of [-1,1])p('#9e8c75',u-14+3*s,3,v+9*t,.19,4,.19);
    for(let i=0;i<11;i++)person(p,u-10-rand(i)*3,1.5,v+16*rand(i+4)-8,i);
  }
  return build();
}
