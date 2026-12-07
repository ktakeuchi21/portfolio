import * as THREE from './vendor/three/three.module.js';

// All coordinates are meters around the reviewed station point. North is -Z.
// These are navigable architectural studies, not engineering or as-built models.
const ASSUMED_BEARINGS = {
  sky10047:38,sky10045:54,sky10043:79,sky10053:108,sky10054:116,
  sky10055:29,sky10033:168,sky10032:86,sky10030:99,downtown:145,
  alamoana:115,uh:90,kaimuki:118,kahala:90,ainahaina:78,niu:75,
  hawaiikai:68,haleiwa:5,'dole-plantation':170,whitmore:70,wahiawa:170,
  mililani:174,waipio:45,kalihivalley:20,upperkalihi:45,kaneohe:0,
  kailua:105,'hickam-terminal':45,
};
const RURAL = new Set(['haleiwa','dole-plantation','whitmore','wahiawa']);
const COASTAL = new Set(['makaha','waianae','maili','nanakuli','kahe','koolina','niu','hawaiikai','kailua']);
const WINDWARD = new Set(['kalihivalley','upperkalihi','kaneohe','kailua']);
const numberOr = (value, fallback) => Number.isFinite(Number(value)) && value !== null ? Number(value) : fallback;
const clamp = (value,min,max) => Math.min(max,Math.max(min,value));

function stationDimensions(station) {
  const envelope=station.renderEnvelope||{}, dims=envelope.dimensionsConceptOnly||{};
  const pavilion=station.id==='upperkalihi'||dims.platform===null;
  const length=pavilion?numberOr(dims.accessPavilionLengthMeters,12):numberOr(envelope.platformLengthMeters,numberOr(dims.lengthMeters,station.id==='hickam-terminal'?65:['uh','downtown','alamoana'].includes(station.id)?80:76));
  const width=pavilion?numberOr(dims.accessPavilionWidthMeters,8):numberOr(envelope.overallPlatformWidthMeters,numberOr(dims.widthMeters,18));
  const deckHeight=pavilion?0:numberOr(envelope.deckHeightMeters,numberOr(dims.deckHeightMeters,10));
  const text=String(envelope.orientation||'');
  const textBearing=text.match(/(?:bearing|around)\s+(\d+(?:\.\d+)?)/i);
  const bearing=numberOr(envelope.orientationDegreesFromNorth,textBearing?Number(textBearing[1]):ASSUMED_BEARINGS[station.id]??0);
  return {length:clamp(length,8,120),width:clamp(width,5,24),deckHeight:clamp(deckHeight,0,20),bearing:((bearing%360)+360)%360,pavilion};
}

export function buildStationModel(station = {}) {
  const dimensions=stationDimensions(station), {length:L,width:W,deckHeight:H,bearing,pavilion}=dimensions;
  const rural=RURAL.has(station.id), coastal=COASTAL.has(station.id), windward=WINDWARD.has(station.id);
  const existing=station.kind==='existing';
  const accent=existing?0x237c86:rural?0x446957:windward?0x216f6a:coastal?0x2f8992:0x3a7188;
  const group=new THREE.Group();
  group.name=`${station.name||'Station'} · interactive architectural study`;
  group.rotation.y=-THREE.MathUtils.degToRad(bearing);
  group.userData={stationId:station.id,units:'meters',north:'-z',illustrative:true,reviewStatus:station.reviewStatus||'Concept screening'};
  const geometries=new Set(), materials=new Set(), textures=new Set(), instancedMeshes=new Set();
  const geometryCache=new Map();
  const material=(color,options={})=>{const m=new THREE.MeshStandardMaterial({color,roughness:.62,metalness:.04,...options});materials.add(m);return m;};
  const mat={
    concrete:material(0xd6d5ca,{roughness:.91}),pier:material(0xc0c2bb,{roughness:.88}),
    paving:material(0xe3dfce,{roughness:.93}),floor:material(0xd0d4cc,{roughness:.85}),
    roof:material(rural?0xd9ddce:0xf1f0e5,{roughness:.42,metalness:.22}),
    soffit:material(rural?0x99704c:0xbca27c,{roughness:.8}),
    frame:material(rural?0x7b6048:0x4c6063,{metalness:.45,roughness:.4}),
    accent:material(accent,{metalness:.25,roughness:.45}),
    rail:material(0x7e8989,{metalness:.82,roughness:.28}),
    dark:material(0x243b43,{roughness:.42,metalness:.18}),
    glass:material(0xa2c9c7,{transparent:true,opacity:.29,depthWrite:false,side:THREE.DoubleSide,roughness:.15,metalness:.08}),
    screen:material(0x759c9d,{transparent:true,opacity:.46,depthWrite:false,side:THREE.DoubleSide,roughness:.23}),
    tactile:material(0xe7bd55,{roughness:.78}),white:material(0xf9f7ed,{roughness:.4}),
    tire:material(0x253136,{roughness:.95}),leaf:material(rural?0x65814f:0x547d62,{roughness:1}),
    light:material(0xffefd0,{emissive:0xffeac2,emissiveIntensity:.65}),
    seat:material(rural?0x977758:0x6d7774),blue:material(0x7c9dac),shirt:material(0xd88c6a),
  };
  const cached=(key,make)=>{if(!geometryCache.has(key)){const g=make();geometryCache.set(key,g);geometries.add(g);}return geometryCache.get(key);};
  const boxGeometry=(w,h,d)=>cached(`box:${w}:${h}:${d}`,()=>new THREE.BoxGeometry(w,h,d));
  const mesh=(parent,geo,material,x=0,y=0,z=0)=>{geometries.add(geo);const m=new THREE.Mesh(geo,material);m.position.set(x,y,z);m.castShadow=true;m.receiveShadow=true;parent.add(m);return m;};
  const box=(parent,w,h,d,material,x=0,y=0,z=0)=>mesh(parent,boxGeometry(w,h,d),material,x,y,z);
  const cylinder=(parent,r1,r2,h,material,x=0,y=0,z=0,segments=12)=>mesh(parent,cached(`cyl:${r1}:${r2}:${h}:${segments}`,()=>new THREE.CylinderGeometry(r1,r2,h,segments)),material,x,y,z);
  const part=(name)=>{const g=new THREE.Group();g.name=name;g.userData.partType=name;group.add(g);return g;};
  function beam(parent,a,b,r,material){const av=new THREE.Vector3(...a),bv=new THREE.Vector3(...b),delta=bv.clone().sub(av);const m=cylinder(parent,r,r,delta.length(),material,...av.clone().add(bv).multiplyScalar(.5).toArray(),8);m.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),delta.normalize());return m;}
  function instances(parent,positions,w,h,d,material){if(!positions.length)return;const inst=new THREE.InstancedMesh(boxGeometry(w,h,d),material,positions.length),matrix=new THREE.Matrix4();positions.forEach((p,i)=>{matrix.makeTranslation(...p);inst.setMatrixAt(i,matrix);});inst.castShadow=true;inst.receiveShadow=true;instancedMeshes.add(inst);parent.add(inst);return inst;}
  function roundedBox(parent,w,h,d,r,material,x,y,z){
    r=Math.min(r,w/2-.001,h/2-.001);
    const key=`round:${w}:${h}:${d}:${r}`;
    const geo=cached(key,()=>{const s=new THREE.Shape(),a=-w/2,b=-h/2;s.moveTo(a+r,b);s.lineTo(a+w-r,b);s.quadraticCurveTo(a+w,b,a+w,b+r);s.lineTo(a+w,b+h-r);s.quadraticCurveTo(a+w,b+h,a+w-r,b+h);s.lineTo(a+r,b+h);s.quadraticCurveTo(a,b+h,a,b+h-r);s.lineTo(a,b+r);s.quadraticCurveTo(a,b,a+r,b);const g=new THREE.ExtrudeGeometry(s,{depth:d,bevelEnabled:false,curveSegments:5});g.translate(0,0,-d/2);g.computeVertexNormals();return g;});
    return mesh(parent,geo,material,x,y,z);
  }
  function label(parent,text,w,h,x,y,z,rotation=0,bg='#245861'){
    const sign=new THREE.Group();sign.position.set(x,y,z);sign.rotation.y=rotation;parent.add(sign);
    box(sign,w+.14,h+.14,.1,mat.frame);
    if(typeof document==='undefined')return box(sign,w,h,.012,mat.accent,0,0,.059);
    const canvas=document.createElement('canvas');canvas.width=1024;canvas.height=Math.round(1024*h/w);const c=canvas.getContext('2d');
    if(!c)return box(sign,w,h,.012,mat.accent,0,0,.059);
    c.fillStyle=bg;c.fillRect(0,0,canvas.width,canvas.height);c.fillStyle='#ffffff';c.textAlign='center';c.textBaseline='middle';
    let font=Math.min(canvas.height*.59,108);c.font=`600 ${font}px system-ui, sans-serif`;while(c.measureText(text).width>canvas.width*.91&&font>22){font-=2;c.font=`600 ${font}px system-ui, sans-serif`;}c.fillText(text,canvas.width/2,canvas.height*.51);
    const texture=new THREE.CanvasTexture(canvas);texture.colorSpace=THREE.SRGBColorSpace;textures.add(texture);
    const m=new THREE.MeshBasicMaterial({map:texture,side:THREE.DoubleSide});materials.add(m);return mesh(sign,cached(`sign:${w}:${h}`,()=>new THREE.PlaneGeometry(w,h)),m,0,0,.059);
  }
  function railings(parent,x,y,z0,z1,{glass=true}={}){
    const len=z1-z0;if(len<=0)return;
    box(parent,.065,.065,len,mat.frame,x,y+1.12,(z0+z1)/2);
    box(parent,.04,.04,len,mat.frame,x,y+.23,(z0+z1)/2);
    if(glass)box(parent,.025,.8,len,mat.glass,x,y+.67,(z0+z1)/2);
    const posts=[];for(let z=z0;z<=z1+.05;z+=Math.min(4,len))posts.push([x,y+.58,z]);
    posts.push([x,y+.58,z1]);instances(parent,posts,.075,1.16,.075,mat.frame);
  }
  function bench(parent,x,y,z,rotation=0){const g=new THREE.Group();g.position.set(x,y,z);g.rotation.y=rotation;parent.add(g);for(let i=0;i<4;i++)box(g,1.75,.06,.11,mat.seat,0,.5,-.17+i*.12);box(g,1.75,.12,.09,mat.seat,0,.86,.25);box(g,1.75,.12,.09,mat.seat,0,1.04,.27);for(const side of[-.62,.62]){box(g,.07,.45,.4,mat.frame,side,.24,0);box(g,.06,.63,.06,mat.frame,side,.73,.25);}}
  function person(parent,x,y,z,color=mat.blue){const g=new THREE.Group();g.position.set(x,y,z);parent.add(g);cylinder(g,.18,.2,.61,color,0,1.08,0,8);mesh(g,cached('person-head',()=>new THREE.SphereGeometry(.145,10,8)),mat.soffit,0,1.56,0);for(const side of[-.1,.1]){cylinder(g,.068,.075,.63,mat.dark,side,.45,0,7);box(g,.13,.09,.25,mat.dark,side,.1,-.03);}for(const side of[-.24,.24]){const arm=cylinder(g,.054,.063,.54,color,side,1.01,0,7);arm.rotation.z=side*.8;}}
  function planter(parent,x,z,size=1.25){box(parent,size,.52,size,mat.pier,x,.28,z);const leaves=cached(`leaves:${size}`,()=>new THREE.IcosahedronGeometry(size*.49,1));const m=mesh(parent,leaves,mat.leaf,x,.78,z);m.scale.y=.65;}
  function canopy(parent,centerX,width,z0,z1,baseY){
    const len=z1-z0,roofY=baseY+3.8;
    const shape=new THREE.Shape();shape.moveTo(-width/2,0);shape.lineTo(0,rural?.7:.42);shape.lineTo(width/2,0);shape.lineTo(width/2,-.16);shape.lineTo(0,(rural?.7:.42)-.16);shape.lineTo(-width/2,-.16);shape.closePath();
    const roofGeo=new THREE.ExtrudeGeometry(shape,{depth:len,bevelEnabled:false});
    mesh(parent,roofGeo,mat.roof,centerX,roofY,z0);
    for(const x of[-width/2,width/2])box(parent,.12,.22,len,mat.accent,centerX+x,roofY-.08,(z0+z1)/2);
    for(let z=z0+1.5;z<z1;z+=7){
      const cx=centerX+(centerX>0?1:-1)*Math.min(.7,width*.18);
      cylinder(parent,.11,.14,3.5,mat.frame,cx,baseY+1.75,z);
      beam(parent,[cx,baseY+2.8,z],[centerX-width*.42,roofY-.16,z],.055,mat.frame);
      beam(parent,[cx,baseY+2.8,z],[centerX+width*.42,roofY-.16,z],.055,mat.frame);
      box(parent,width-.25,.13,.13,mat.soffit,centerX,roofY-.2,z);
      box(parent,.1,.055,1.7,mat.light,centerX,roofY-.28,z);
    }
    const slats=[];for(let z=z0+.4;z<z1-.2;z+=1.4)slats.push([centerX,roofY-.11,z]);
    instances(parent,slats,width-.3,.075,.075,mat.soffit);
    // Raised standing seams catch light without a flat solid slab appearance.
    for(let x=-width/2+.5;x<width/2;x+=.75){const y=roofY+(rural?.7:.42)*(1-Math.abs(x)/(width/2))+.025;box(parent,.024,.035,len-.1,mat.roof,centerX+x,y,(z0+z1)/2);}
    return roofY;
  }
  function lift(parent,x,z,height){
    const w=2.35,d=2.75;
    box(parent,w,.22,d,mat.concrete,x,.13,z);box(parent,w,.24,d,mat.roof,x,height+2.75,z);
    box(parent,w,.12,d,mat.pier,x,height+.01,z);
    for(const side of[-1,1]){
      box(parent,.045,height+2.6,d,mat.glass,x+side*w/2,(height+2.6)/2,z);
      box(parent,w,height+2.6,.045,mat.glass,x,(height+2.6)/2,z+side*d/2);
      for(const end of[-1,1])box(parent,.12,height+2.7,.12,mat.frame,x+side*w/2,(height+2.7)/2,z+end*d/2);
    }
    for(let y=3;y<height+2.5;y+=3)box(parent,w,.08,d,mat.frame,x,y,z);
    box(parent,w-1,.04,.06,mat.rail,x,height+2,z+.4);
    // Car and doors remain visible behind the glass shaft.
    box(parent,1.7,2.2,1.9,mat.screen,x,1.25,z);
    for(const base of[0,height]){
      box(parent,1.25,2.16,.05,mat.rail,x,base+1.08,z-d/2-.04);
      box(parent,.018,2.08,.06,mat.dark,x,base+1.08,z-d/2-.074);
      box(parent,.18,.24,.06,mat.dark,x+.8,base+1.05,z-d/2-.08);
    }
    label(parent,'LIFT',1.32,.38,x,height+2.31,z-d/2-.09,Math.PI);
  }
  function stairs(parent,x,z,height,sign=1){
    const flightRun=7.35,halfHeight=height/2,steps=Math.ceil(halfHeight/.18),run=flightRun/steps,flightWidth=1.45;
    const treads=[];
    for(let i=0;i<steps;i++){
      const y=(i+1)*halfHeight/steps;
      treads.push([x-.8,y-.085,z+sign*(i*run)]);
      const y2=halfHeight+(i+1)*halfHeight/steps;
      treads.push([x+.8,y2-.085,z+sign*(flightRun-i*run)]);
    }
    instances(parent,treads,flightWidth,.17,run+.015,mat.concrete);
    for(const sx of[-1.36,-.23])beam(parent,[x+sx,-.03,z],[x+sx,halfHeight-.13,z+sign*flightRun],.1,mat.pier);
    box(parent,3.1,.25,1.7,mat.concrete,x,halfHeight-.125,z+sign*(flightRun+.7));
    box(parent,3.1,.25,1.7,mat.concrete,x,height-.125,z-sign*.7);
    for(const sx of[-1.55,-.06])beam(parent,[x+sx,1.03,z],[x+sx,halfHeight+1.03,z+sign*flightRun],.045,mat.frame);
    for(const sx of[.06,1.55])beam(parent,[x+sx,halfHeight+1.03,z+sign*flightRun],[x+sx,height+1.03,z],.045,mat.frame);
    for(let i=0;i<=4;i++)for(const sx of[-1.55,1.55]){
      const zy=z+sign*flightRun*i/4,yy=sx<0?halfHeight*i/4:height-halfHeight*i/4;
      cylinder(parent,.032,.032,1,mat.frame,x+sx,yy+.5,zy,6);
    }
    // Sloping stringer beneath the upper return flight.
    beam(parent,[x+.8,halfHeight-.13,z+sign*flightRun],[x+.8,height-.13,z],.11,mat.pier);
  }
  function train(parent,x,z,deck,carCount=3){
    const carLength=9.7,carWidth=2.75,base=deck+.5;
    for(let i=0;i<carCount;i++){
      const cz=z+(i-(carCount-1)/2)*(carLength+.42);
      roundedBox(parent,carWidth,2.7,carLength,.52,mat.white,x,base+1.35,cz);
      roundedBox(parent,carWidth+.02,.22,carLength-.55,.1,mat.accent,x,base+.77,cz);
      box(parent,carWidth-.42,.28,carLength-1.3,mat.roof,x,base+2.77,cz);
      for(const side of[-1,1]){
        for(let j=-3;j<=3;j++){
          if(j===-1||j===2)continue;
          roundedBox(parent,1.0,.89,.035,.1,mat.dark,0,0,0).rotation.y=side*Math.PI/2;
          const window=parent.children[parent.children.length-1];window.position.set(x+side*(carWidth/2+.014),base+1.72,cz+j*1.13);
        }
        for(const dz of[-1.13,2.26]){
          box(parent,.027,1.98,1.03,mat.screen,x+side*(carWidth/2+.025),base+1.18,cz+dz);
          box(parent,.04,1.94,.025,mat.frame,x+side*(carWidth/2+.05),base+1.18,cz+dz);
          box(parent,.045,.08,.98,mat.accent,x+side*(carWidth/2+.035),base+2.2,cz+dz);
        }
      }
      for(const end of[-1,1]){
        const endz=cz+end*(carLength/2+.01);
        roundedBox(parent,2.06,1.12,.04,.25,mat.dark,x,base+1.76,endz);
        if((i===0&&end===-1)||(i===carCount-1&&end===1)){
          for(const dx of[-.84,.84])box(parent,.32,.12,.055,mat.light,x+dx,base+.77,endz+end*.03);
          box(parent,1.1,.13,.06,mat.accent,x,base+2.47,endz+end*.03);
        }else box(parent,1.45,1.9,.28,mat.dark,x,base+1.1,endz+end*.13);
      }
      for(const axle of[-3,3]){
        box(parent,2.24,.24,.58,mat.dark,x,base-.12,cz+axle);
        if(existing)for(const side of[-1,1]){
          const wheel=cylinder(parent,.32,.32,.12,mat.tire,x+side*.72,deck+.13,cz+axle,12);
          wheel.rotation.z=Math.PI/2;
        }
      }
    }
  }
  const viewpoints=[];
  const world=(v)=>new THREE.Vector3(...v).applyAxisAngle(new THREE.Vector3(0,1,0),group.rotation.y).toArray();
  const view=(id,label,position,target)=>viewpoints.push({id,label,position:world(position),target:world(target)});

  if(pavilion){
    const g=part('access-pavilion');
    box(g,W,.2,L,mat.paving,0,.12,0);
    const roofY=3.65;
    box(g,W+.0,.2,L,mat.roof,0,roofY,0);
    box(g,W,.1,L,mat.soffit,0,roofY-.14,0);
    for(const x of[-W/2+.4,W/2-.4])for(const z of[-L/2+.45,0,L/2-.45])cylinder(g,.1,.13,roofY,mat.frame,x,roofY/2,z);
    for(const z of[-L/2+.3,L/2-.3])box(g,W,.24,.12,mat.accent,0,roofY,z);
    // Open access pavilion: no implied station deck, tracks, train, or tunnel.
    box(g,.2,2.65,4.1,mat.concrete,-W/2+.5,1.52,1);
    for(let z=-1;z<3;z+=.3)box(g,.16,2.9,.065,mat.soffit,W/2-.45,1.66,z);
    label(g,station.name||'Upper Kalihi',5.6,.6,0,3.13,-L/2+.28,Math.PI);
    label(g,'ACCESS STUDY',2.5,.42,-W/2+.62,1.9,.8,Math.PI/2);
    bench(g,-2.2,.22,2);bench(g,1.9,.22,2);
    box(g,.85,1.65,.28,mat.dark,-2.9,1.02,-1.2);
    box(g,.67,.78,.04,mat.screen,-2.9,1.26,-1.37);
    person(g,.85,.22,-1.7);person(g,1.6,.22,.2,mat.shirt);
    planter(g,-W/2+.85,-L/2+.9,.9);planter(g,W/2-.85,L/2-.9,.9);
    view('overview','Overview',[18,13,20],[0,1.2,0]);
    view('entrance','Entrance',[0,1.7,-L/2-2.5],[0,1.7,1]);
    view('opposite','Inside pavilion',[1.8,1.7,L/2-1.5],[-1.3,1.7,-3]);
  }else{
    const supports=part('structure'),platform=part('platform'),guideway=part('guideway'),roof=part('canopy'),access=part('access'),furniture=part('furniture');
    const trackX=2.12,innerEdge=3.67,platformWidth=W/2-innerEdge;
    const island=station.id==='alamoana';
    const railCenters=island?[-W/2+2,W/2-2]:[-trackX,trackX];
    const guideLength=L+34;
    // Both rail ends are short cutaway sections, not claims about the onward alignment.
    for(const x of railCenters){
      if(existing){
        box(guideway,2.88,.63,guideLength,mat.concrete,x,H-.69,0);
        const sleepers=[];for(let z=-guideLength/2;z<guideLength/2;z+=.72)sleepers.push([x,H-.31,z]);
        instances(guideway,sleepers,2.18,.15,.18,mat.pier);
        for(const dx of[-.72,.72])box(guideway,.08,.14,guideLength,mat.rail,x+dx,H-.17,0);
      }else{
        box(guideway,.88,1.18,guideLength,mat.concrete,x,H-.32,0);
        box(guideway,.97,.07,guideLength,mat.rail,x,H+.31,0);
        for(const dx of[-.48,.48])box(guideway,.035,.11,guideLength,mat.rail,x+dx,H-.08,0);
      }
    }
    for(let z=-L/2+7;z<L/2;z+=16){
      cylinder(supports,.68,.89,H-1.5,mat.pier,0,(H-1.5)/2,z,16);
      box(supports,W-.7,.75,1.45,mat.concrete,0,H-1.24,z);
      for(const side of[-1,1])beam(supports,[0,H-3.8,z],[side*(W/2-1.2),H-1.4,z],.2,mat.pier);
    }
    if(island){
      box(platform,W-8,.58,L,mat.concrete,0,H-.29,0);box(platform,W-8,.055,L,mat.floor,0,H+.028,0);
      for(const x of[-(W-8)/2+.22,(W-8)/2-.22])box(platform,.3,.025,L-1,mat.tactile,x,H+.07,0);
      canopy(roof,0,W-7.3,-L/2+3,L/2-3,H);
    }else{
      for(const side of[-1,1]){
        const x=side*(innerEdge+platformWidth/2),outer=side*(W/2-.07);
        box(platform,platformWidth,.58,L,mat.concrete,x,H-.29,0);
        box(platform,platformWidth,.055,L,mat.floor,x,H+.028,0);
        box(platform,.3,.025,L-1,mat.tactile,side*(innerEdge+.23),H+.07,0);
        const tactile=[];for(let z=-L/2+.6;z<L/2-.5;z+=.55)tactile.push([side*(innerEdge+.23),H+.092,z]);
        instances(platform,tactile,.19,.018,.035,mat.tactile);
        railings(platform,outer,H,-L/2,L/2);
        canopy(roof,x,platformWidth+.55,-L/2+3,L/2-3,H);
        for(const z of[-L*.22,L*.17]){
          bench(furniture,x+side*.1,H+.06,z,side*Math.PI/2);
          label(furniture,station.name||'Station',Math.min(5.2,L/10),.52,x,H+2.75,z,side*Math.PI/2);
        }
      }
    }
    // Paired, open stairs and transparent lift shafts keep the access leg visible.
    for(const [side,z]of[[-1,-L/2+6],[1,L/2-6]]){
      const x=island?0:side*(innerEdge+platformWidth/2);
      lift(access,x,z,H);
      const stairX=island?0:x;
      stairs(access,stairX,z-side*4.6,H,side<0?1:-1);
      box(access,3.3,.12,5,mat.paving,x,.075,z-2.5);
      label(access,'ENTRANCE  ↑',2.4,.43,x,2.9,z-3.8,Math.PI);
    }
    // The platforms stay separate across the tracks; no walkway obstructs trains.
    // Lift/stair openings are schematic access elements, not engineered clearances.
    const trainGroup=part('train');train(trainGroup,railCenters[0],-L*.06,H,3);
    for(const [i,z] of [-L*.3,-4,L*.22].entries()){
      const x=island?1.5:innerEdge+Math.max(.72,platformWidth*.62);
      person(furniture,x,H+.06,z,i%2?mat.shirt:mat.blue);
    }
    person(furniture,island?-1.3:-innerEdge-Math.max(.72,platformWidth*.6),H+.06,L*.12,mat.shirt);
    const entryX=island?0:-(innerEdge+platformWidth/2);
    person(furniture,entryX+1,.08,-L/2+1.4,mat.shirt);
    // A compact walking link is a design element; aerial imagery supplies actual context.
    const walking=part('walking-path');
    box(walking,2.5,.07,Math.min(L*.65,38),mat.paving,W/2+1.35,.06,0);
    const pathMarks=[];for(let z=-L*.25;z<=L*.25;z+=4)pathMarks.push([W/2+1.35,.104,z]);
    instances(walking,pathMarks,.05,.01,1.4,mat.tactile);
    const hasBus=/bus|feeder|drop-off|drop off/i.test(`${station.renderNotes||''} ${station.renderEnvelope?.context||''}`)&&station.id!=='hickam-terminal';
    if(hasBus){
      const bus=part('bus-interface'),x=W/2+2.1,bayZ=6;
      box(bus,2.7,.13,12,mat.paving,x,.095,bayZ);
      canopy(bus,x,2.75,bayZ-4.5,bayZ+4.5,0);
      bench(bus,x,.12,bayZ,Math.PI/2);
      cylinder(bus,.055,.055,3,mat.frame,x-1,.0+1.5,bayZ-5.3,8);
      label(bus,'BUS',.82,.56,x-1,2.5,bayZ-5.3,Math.PI/2);
      person(bus,x+.5,.12,bayZ+2.4);
      // Just the curb and waiting area; no invented bus loop or road widening.
      box(bus,.18,.19,12,mat.concrete,x+1.45,.12,bayZ);
    }
    if(rural||coastal||windward){planter(furniture,W/2+1.4,-L*.23,1.05);planter(furniture,W/2+1.4,L*.24,1.05);}
    if(station.id==='hickam-terminal'){
      const link=part('ferry-connection');box(link,2.6,.09,13,mat.paving,W/2+1.45,.075,8);
      label(link,'FERRY CONNECTION',3.5,.48,W/2+1.45,2.6,2,Math.PI/2);
      // This is a landward access study, never an invented dock or security gate.
    }
    view('overview','Overview',[W*2.35,H+L*.53,L*.61],[0,H*.62,0]);
    view('entrance','Street entrance',[entryX-4,1.7,-L/2-5],[entryX,1.7,-L/2+7]);
    const walkingX=island?1.2:innerEdge+Math.min(.85,platformWidth*.4);
    view('platform','On the platform',[walkingX,H+1.7,L*.28],[walkingX-.08,H+1.55,-L*.28]);
    view('opposite','Opposite entrance',[W/2+5.6,1.7,L/2+2],[W/2-1,2.8,L/2-8]);
    if(hasBus)view('bus','Bus connection',[W/2+5.7,1.7,-3],[W/2+1.9,1.7,8]);
  }
  group.updateMatrixWorld(true);
  const summary=pavilion
    ? '12 × 8 m open access pavilion. Platform and mountain alignment unresolved.'
    : `${L} × ${W} m platform, ${H} m deck, approximately ${bearing}° alignment.${rural?' Open timber-toned canopy with visitor and feeder access.':''}`;
  let disposed=false;
  return {
    group,dimensions:{length:L,width:W,deckHeight:H,bearing},viewpoints,summary,
    dispose(){if(disposed)return;disposed=true;for(const m of instancedMeshes)m.dispose();for(const g of geometries)g.dispose();for(const m of materials)m.dispose();for(const t of textures)t.dispose();},
  };
}
