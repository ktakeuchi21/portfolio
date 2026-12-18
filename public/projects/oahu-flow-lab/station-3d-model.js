import { surfaceTexture } from './station-3d-light.js?v=4.0.0';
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

export function buildStationModel(station = {},options={}) {
  const dimensions=stationDimensions(station), {length:L,width:W,deckHeight:H,bearing,pavilion}=dimensions;
  const rural=RURAL.has(station.id), coastal=COASTAL.has(station.id), windward=WINDWARD.has(station.id);
  const existing=station.kind==='existing';
  const kapolei=station.id==='kapolei', hickam=station.id==='hickam-terminal';
  const signName=hickam?'Hickam':kapolei?'Kapolei':station.id==='sky10033'?'Makalapa':station.name||'Station';
  const accent=existing?0x237c86:rural?0x446957:windward?0x216f6a:coastal?0x2f8992:0x3a7188;
  const group=new THREE.Group();
  group.name=`${station.name||'Station'} · interactive architectural study`;
  group.rotation.y=-THREE.MathUtils.degToRad(bearing);
  group.userData={stationId:station.id,units:'meters',north:'-z',illustrative:true,reviewStatus:station.reviewStatus||'Concept screening'};
  const geometries=new Set(), materials=new Set(), textures=new Set(), instancedMeshes=new Set();
  const geometryCache=new Map();
  const material=(color,options={})=>{const m=new THREE.MeshStandardMaterial({color,roughness:.62,metalness:.04,...options});materials.add(m);return m;};
  function texture(type, repeat) {
    const t=surfaceTexture(type,repeat);
    if(t) textures.add(t);
    return t;
  }
  const concreteMap=texture('concrete',[1,2]);
  const mat={
    concrete:material(0xe4e2da,{roughness:.91,map:concreteMap}),pier:material(0xcdc9c2,{roughness:.88,map:concreteMap}),
    paving:material(0xf5f3ec,{roughness:.93,map:texture('pavers',[1,3])}),floor:material(0xfffefc,{roughness:.85,map:texture('pavers',[Math.max(.8,(W/2-3.67)/3),L/3])}),
    roof:material(rural?0xd9ddce:0xf1f0e5,{roughness:.42,metalness:.22}),
    soffit:material(rural?0x975225:0xba7640,{roughness:.8}),
    frame:material(rural?0x77482c:0x24494c,{metalness:.45,roughness:.4}),
    accent:material(accent,{metalness:.25,roughness:.45}),
    rail:material(0xb7bfc2,{metalness:.39,roughness:.38}),
    dark:material(0x243b43,{roughness:.42,metalness:.18}),
    glass:material(0xa2c9c7,{transparent:true,opacity:.29,depthWrite:false,side:THREE.DoubleSide,roughness:.15,metalness:.08}),
    screen:material(0x366984,{transparent:true,opacity:.55,depthWrite:false,side:THREE.DoubleSide,roughness:.23}),
    tactile:material(0xf5b527,{roughness:.78}),white:material(0xf9f7ed,{roughness:.4}),
    tire:material(0x253136,{roughness:.95}),leaf:material(rural?0x65814f:0x547d62,{roughness:1}),
    light:material(0xffefd0,{emissive:0xffeac2,emissiveIntensity:.65,userData:{lamp:1.7}}),
    planks:material(0xffffff,{map:texture('slats',[1.8,L/6])||null,roughness:.88}),
    window:material(0xffffff,{map:texture('glass'),metalness:.16,roughness:.25}),
    hair:material(0x302423),bark:material(0x694e37),skin:material(0xad6a46),
    cream:material(0xf6dfbd),denim:material(0x465665),ochre:material(0xdc9d44),
    seat:material(rural?0xb07547:0xb9784b),blue:material(0x7c9dac),shirt:material(0xd88c6a),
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
  function label(parent,text,w,h,x,y,z,rotation=0,bg='#123c42'){
    const sign=new THREE.Group();sign.position.set(x,y,z);sign.rotation.y=rotation;parent.add(sign);
    box(sign,w+.14,h+.14,.1,mat.frame);
    if(typeof document==='undefined')return box(sign,w,h,.012,mat.accent,0,0,.059);
    const canvas=document.createElement('canvas');canvas.width=1024;canvas.height=Math.round(1024*h/w);const c=canvas.getContext('2d');
    if(!c)return box(sign,w,h,.012,mat.accent,0,0,.059);
    c.fillStyle=bg;c.fillRect(0,0,canvas.width,canvas.height);c.fillStyle='#ffffff';c.textAlign='center';c.textBaseline='middle';
    let font=Math.min(canvas.height*.63,294);c.font=`600 ${font}px system-ui, sans-serif`;while(c.measureText(text).width>canvas.width*.91&&font>22){font-=2;c.font=`600 ${font}px system-ui, sans-serif`;}c.fillText(text,canvas.width/2,canvas.height*.51);
    const texture=new THREE.CanvasTexture(canvas);texture.colorSpace=THREE.SRGBColorSpace;textures.add(texture);
    const m=new THREE.MeshBasicMaterial({map:texture,toneMapped:false});materials.add(m);return mesh(sign,cached(`sign:${w}:${h}`,()=>new THREE.PlaneGeometry(w,h)),m,0,0,.059);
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
  let passengerIndex=0;
  function person(parent,x,y,z,color=mat.blue,angle=0){
    const g=new THREE.Group();g.position.set(x,y,z);parent.add(g);
    const n=passengerIndex++,look=n%2?1:-1;
    g.rotation.y=parent.name==='walker'?0:angle+look*.28;g.scale.setScalar([1,.955,1.065,.92,1.025][n%5]);
    const skin=[mat.skin,mat.soffit,mat.cream,mat.skin][n%4], pants=n%2?mat.denim:mat.dark;
    function oval(a,b,c,rx,ry,rz,m){
      const o=mesh(g,cached('ellipsoid',()=>new THREE.SphereGeometry(1,12,10)),m,a,b,c);
      o.scale.set(rx,ry,rz);return o;
    }
    oval(0,1.12,0,.209,.325,.145,color);
    oval(0,.913,.006,.185,.157,.127,pants);
    cylinder(g,.07,.087,.17,skin,0,1.443,0);
    oval(0,1.605,-.023,.116,.154,.129,skin);
    oval(0,1.676,.011,.125,.108,.137,mat.hair);
    if(n%3===1) oval(0,1.58,.075,.136,.2,.089,mat.hair);
    if(n%3===2) {oval(0,1.717,-.025,.132,.074,.143,color);oval(0,1.703,-.134,.107,.014,.108,color);}
    for(const side of [-1,1]){
      const moving=parent.name==='walker';
      const joint=(start,y,name)=>{
        const pivot=new THREE.Group();
        pivot.name=name+(side<0?'L':'R');
        pivot.position.y=y;
        for(const child of g.children.slice(start)){child.position.y-=y;pivot.add(child)}
        g.add(pivot);
      };
      const thigh=side*.093, foot=moving?0:side*look*.115,hip=g.children.length;
      beam(g,[thigh,.92,0],[thigh,.5,foot*.53-.035],.083,pants);
      beam(g,[thigh,.52,foot*.53-.035],[thigh,.12,foot],.065,pants);
      oval(thigh,.075,foot-.05,.077,.074,.143,n%2?mat.cream:mat.dark);
      if(moving)joint(hip,.912,'leg');
      const shoulder=g.children.length;
      oval(side*.181,1.305,0,.085,.105,.105,color);
      beam(g,[side*.195,1.31,0],[side*.242,1.09,foot*.27],.074,color);
      beam(g,[side*.242,1.105,foot*.27],[side*.222,.83,-foot*.6-.078],.05,skin);
      oval(side*.222,.817,-foot*.6-.078,.055,.08,.046,skin);
      if(moving)joint(shoulder,1.313,'arm');
    }
    if(n%2===0) {
      oval(0,1.17,.175,.173,.242,.087,mat.dark);
      for(const side of [-1,1])beam(g,[side*.128,1.4,.04],[side*.119,1.16,-.14],.027,mat.dark);
    }
  }
  function planter(parent,x,z,size=1.25){box(parent,size,.52,size,mat.pier,x,.28,z);const leaves=cached(`leaves:${size}`,()=>new THREE.IcosahedronGeometry(size*.49,1));const m=mesh(parent,leaves,mat.leaf,x,.78,z);m.scale.y=.65;}
  function canopy(parent,centerX,width,z0,z1,baseY){
    const length=z1-z0,mid=(z0+z1)/2, y=baseY+(baseY?3.98:3.12);
    const rise=width*(rural?.178:existing?.085:windward?.16:.105);
    const wing=Math.hypot(width/2,rise), slope=Math.atan2(rise,width/2);
    // Paired sheet-metal roof planes, fascia, standing seams and lined soffits.
    for(const side of [-1,1]){
      const trim=new THREE.Group();
      trim.position.set(centerX+side*width/4,y+rise*.5,mid);
      trim.rotation.z=-side*slope;parent.add(trim);
      box(trim,wing,.135,length,mat.roof);
      box(trim,wing-.08,.055,length-.08,mat.planks,0,-.094,0);
      box(trim,.108,.206,length,mat.white,side*(wing/2-.04),-.025,0);
      box(trim,.065,.077,length,mat.accent,side*(wing/2-.04),-.144,0);
      const ribs=[];
      for(let x=-wing/2+.21;x<wing/2;x+=.43)ribs.push([x,.08,0]);
      instances(trim,ribs,.03,.04,length,mat.roof);
      for(const end of [-1,1])box(trim,wing,.22,.08,mat.white,0,-.019,end*length/2);
    }
    box(parent,.15,.1,length,mat.white,centerX,y+rise+.05,mid);
    if(baseY && (rural||windward||hickam||kapolei)){
      // A timber gable on the plateau, deeper rain screen on the windward line,
      // and light metal fins along the two transfer platforms.
      const edge=centerX+Math.sign(centerX)*(width/2-.162);
      const spacing=rural?.19:windward?.26:.31;
      const fins=[];
      for(let z=z0+.3;z<z1;z+=spacing){
        if(Math.abs(z-mid)<length*(windward?.26:.35))continue;
        fins.push([edge,y-.59,z]);
      }
      instances(parent,fins,.079,.96,.067,hickam?mat.rail:mat.soffit);
      for(const end of [-1,1])box(parent,.084,.077,length*.151,mat.frame,edge,y-1.074,mid+end*length*.423);
    }
    const side=Math.sign(centerX), postX=centerX+side*Math.min(1.15,width*.24);
    const bays=Math.max(1,Math.round((length-3.6)/7.4));
    for(let bay=0;bay<=bays;bay++){
      const z=z0+1.8+bay*(length-3.6)/bays;
      if(baseY && centerX && (Math.abs(z-side*L*.264)<3.1 ||
          Math.abs(z+side*L*.175)<2.6 || Math.sign(z)===side && Math.abs(z)>L/2-8))continue;
      box(parent,.37,.48,.37,mat.concrete,postX,baseY+.24,z);
      box(parent,.18,y-baseY-.44,.21,mat.frame,postX,(y+baseY)/2-.12,z);
      for(const dx of [-width*.45,width*.45]){
        const end=centerX+dx,dy=y-.24-(baseY+2.44);
        const m=box(parent,.145,Math.hypot(end-postX,dy),.19,mat.frame,(end+postX)/2,(y-.24+baseY+2.44)/2,z);
        m.rotation.z=-Math.atan2(end-postX,dy);
      }
      box(parent,width-.06,.14,.22,mat.frame,centerX,y-.15,z);
      if(bay<bays)box(parent,Math.min(width*.65,2.65),.055,.088,mat.light,centerX,y-.159,z+2.05);
    }
    return y;
  }
  function hangingName(parent,x,y,z,width){
    const w=Math.min(width-.18,4.7), height=Math.min(.58,w*.235);
    for(const side of [-1,1]){
      box(parent,.04,1.18,.04,mat.frame,x+side*w*.405,y+3.45,z);
      label(parent,signName,w,height,x,y+2.77,z+side*.028,side<0?Math.PI:0,rural?'#1c4937':'#103940');
    }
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
  function train(parent,x,deck){
    // Architectural rolling stock. Short consists leave the platform ends
    // clear on short studies; service feasibility lives in the designer.
    const count=existing||L>=78?4:L>=64?3:2;
    const span=existing?78.2:Math.min(count*19.55,L-6);
    const carLength=span/count-.37, w=2.82, base=deck-.28;
    // Keep the cab in view from the west-side platform on shorter studies.
    const first=-span/2+(existing?0:Math.min(6,(L-span)/2-1.25));
    for(let i=0;i<count;i++){
      const cz=first+(i+.5)*span/count;
      roundedBox(parent,w,3.25,carLength,.52,mat.white,x,base+1.625,cz);
      box(parent,w-.24,.26,carLength-.66,mat.dark,x,base+.03,cz);
      for(const side of [-1,1]){
        const wall=x+side*(w/2+.012);
        box(parent,.038,.19,carLength-.04,mat.accent,wall,base+.928,cz);
        box(parent,.039,.05,carLength-.04,mat.frame,wall,base+.778,cz);
        box(parent,.035,1.38,carLength-.1,mat.dark,wall,base+1.99,cz);
        for(let j=-3;j<=3;j++){
          const z=cz+j*(carLength-.14)/7, len=(carLength-.14)/7;
          if(Math.abs(j)===2){
            box(parent,.047,2.24,1.65,mat.rail,wall+side*.01,base+1.483,z);
            for(const leaf of [-1,1]){
              box(parent,.053,2.15,.782,mat.white,wall+side*.022,base+1.484,z+leaf*.405);
              box(parent,.056,1.12,.65,mat.window,wall+side*.027,base+1.896,z+leaf*.405);
              box(parent,.06,.19,.78,mat.accent,wall+side*.027,base+.928,z+leaf*.405);
            }
          }else box(parent,.05,1.21,len-.16,mat.window,wall,base+1.99,z);
        }
      }
      box(parent,1.88,.21,carLength*.73,mat.concrete,x,base+3.315,cz);
      for(const end of [-1,1]){
        const z=cz+end*carLength/2;
        const ventZ=cz+end*carLength*.271;
        box(parent,1.71,.07,1.5,mat.frame,x,base+3.45,ventZ);
        const vents=Array.from({length:9},(_,k)=>[x,base+3.497,ventZ-.64+k*.16]);
        instances(parent,vents,1.7,.04,.042,mat.rail);
        if((!i&&end===-1)||(i===count-1&&end===1)){
          roundedBox(parent,2.57,2.29,.097,.41,mat.dark,x,base+1.883,z+end*.045);
          roundedBox(parent,2.32,1.75,.086,.36,mat.window,x,base+2.01,z+end*.11);
          roundedBox(parent,2.31,.202,.078,.08,mat.accent,x,base+.684,z+end*.074);
          for(const dx of [-.88,.88])box(parent,.378,.09,.05,mat.light,x+dx,base+.95,z+end*.122);
          box(parent,.89,.125,.05,mat.dark,x,base+2.57,z+end*.182);
          roundedBox(parent,1.54,.19,.083,.085,mat.frame,x,base+.132,z+end*.061);
          for(const dx of [-.88,.88])box(parent,.51,.063,.061,mat.rail,x+dx,base+.863,z+end*.114);
          beam(parent,[x-.6,base+1.19,z+end*.173],[x+.27,base+1.7,z+end*.173],.021,mat.frame);
        }else box(parent,2.36,2.75,.21,mat.dark,x,base+1.5,z+end*.088);
      }
      for(const side of [-1,1])for(const end of [-1,1]){
        const axle=cz+end*(carLength/2-2.33);
        box(parent,2.34,.42,2.6,mat.dark,x,base-.174,axle);
        for(const delta of [-.93,.93]){
          const wheel=cylinder(parent,.32,.32,.12,mat.tire,x+side*.72,deck-.527,axle+delta,16);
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
    box(g,W,.1,L,mat.planks,0,roofY-.14,0);
    for(const x of[-W/2+.4,W/2-.4])for(const z of[-L/2+.45,0,L/2-.45])cylinder(g,.1,.13,roofY,mat.frame,x,roofY/2,z);
    for(const z of[-L/2+.3,L/2-.3])box(g,W,.24,.12,mat.accent,0,roofY,z);
    // Open access pavilion: no implied station deck, tracks, train, or tunnel.
    box(g,.2,2.65,4.1,mat.concrete,-W/2+.5,1.52,1);
    for(let z=-1;z<3;z+=.3)box(g,.16,2.9,.065,mat.soffit,W/2-.45,1.66,z);
    label(g,station.name||'Upper Kalihi',5.6,.6,0,3.13,-L/2+.28,Math.PI);
    label(g,'Station access',2.5,.42,-W/2+.62,1.9,.8,Math.PI/2);
    bench(g,-2.2,.22,2);bench(g,1.9,.22,2);
    box(g,.85,1.65,.28,mat.dark,-2.9,1.02,-1.2);
    box(g,.67,.78,.04,mat.screen,-2.9,1.26,-1.37);
    person(g,.85,.22,-1.7);person(g,1.6,.22,.2,mat.shirt);
    planter(g,-W/2+.85,-L/2+.9,.9);planter(g,W/2-.85,L/2-.9,.9);
    view('overview','Overview',[-9,5,-10],[0,1.2,0]);
    view('entrance','Entrance',[0,1.7,-L/2-2.5],[0,1.7,1]);
    view('opposite','Inside pavilion',[1.8,1.7,L/2-1.5],[-1.3,1.7,-3]);
  }else{
    const supports=part('structure'),platform=part('platform'),guideway=part('guideway'),roof=part('canopy'),access=part('access'),furniture=part('furniture');
    const trackX=2.12,innerEdge=3.67,platformWidth=W/2-innerEdge;
    const island=station.id==='alamoana';
    const railCenters=island?[-W/2+2,W/2-2]:[-trackX,trackX];
    const guideLength=L+(options.embedded?620:34);
    // Twin rails match the connected network's metro rather than the early
    // study renderings. Ends stay cut away beyond the study boundary.
    for(const x of railCenters){
      box(guideway,3.45,.65,guideLength,mat.concrete,x,H-1.44,0);
      box(guideway,2.71,.09,guideLength-.09,mat.dark,x,H-1.08,0);
      const sleepers=[];
      for(let z=-guideLength/2;z<guideLength/2;z+=.7)sleepers.push([x,H-.994,z]);
      instances(guideway,sleepers,2.29,.134,.21,mat.pier);
      for(const dx of [-.72,.72])box(guideway,.087,.143,guideLength,mat.rail,x+dx,H-.898,0);
      for(const dx of [-1.61,1.61])box(guideway,.2,.39,guideLength,mat.pier,x+dx,H-1.01,0);
    }
    for(const side of [-1,1]){
      const z=side*(L/2+12);
      cylinder(supports,.76,.87,H-2,mat.pier,0,(H-2)/2,z,20);
      box(supports,Math.abs(railCenters[0])*2+3,.68,1.8,mat.concrete,0,H-1.985,z);
    }
    for(let z=-L/2+7;z<L/2;z+=16){
      cylinder(supports,.68,.89,H-1.5,mat.pier,0,(H-1.5)/2,z,16);
      box(supports,W-.7,.75,1.45,mat.concrete,0,H-1.59,z);
      for(const side of[-1,1])beam(supports,[0,H-3.8,z],[side*(W/2-1.2),H-1.4,z],.2,mat.pier);
    }
    if(island){
      box(platform,W-8,.58,L,mat.concrete,0,H-.29,0);box(platform,W-8,.055,L,mat.floor,0,H+.028,0);
      for(const x of[-(W-8)/2+.22,(W-8)/2-.22])box(platform,.3,.025,L-1,mat.tactile,x,H+.07,0);
      canopy(roof,0,W-7.3,-L/2+3,L/2-3,H);
      hangingName(furniture,-2.43,H,-L*.22,4.3);
      bench(furniture,0,H+.06,5,Math.PI/2);
      bench(furniture,0,H+.06,-5,-Math.PI/2);
    }else{
      for(const side of[-1,1]){
        const x=side*(innerEdge+platformWidth/2),outer=side*(W/2-.07);
        box(platform,platformWidth,.58,L,mat.concrete,x,H-.29,0);
        box(platform,platformWidth,.055,L,mat.floor,x,H+.028,0);
        box(platform,.3,.025,L-1,mat.tactile,side*(innerEdge+.23),H+.07,0);
        const tactile=[];
        for(let z=-L/2+.6;z<L/2-.5;z+=.105)tactile.push([side*(innerEdge+.23),H+.09,z]);
        instances(platform,tactile,.211,.012,.03,mat.tactile);
        if(station.id==='makaha' && side<0){
          railings(platform,outer,H,-L/2,-L/2+4.21);
          railings(platform,outer,H,-L/2+7.79,L/2);
        }else railings(platform,outer,H,-L/2,L/2);
        canopy(roof,x,platformWidth+.75,-L/2+2,L/2-2,H);
        for(const z of [-L*.12,L*.103]){
          bench(furniture,outer-side*.565,H+.06,z,side*Math.PI/2);
        }
        hangingName(furniture,x,H,side*L*.264,platformWidth);
        hangingName(furniture,x,H,-side*L*.175,platformWidth);
        // Ventilated timber screens and fascia signage on the street side.
        const fins=[],frameLength=Math.min(L*.305,19.25);
        for(let t=-frameLength/2;t<frameLength/2;t+=.184)fins.push([outer+side*.17,H-1.08,t]);
        instances(platform,fins,.15,2.16,.094,mat.soffit);
        box(platform,.18,.11,frameLength,mat.frame,outer+side*.15,H-2.16,0);
        label(platform,signName,Math.min(11,Math.max(4.6,station.name.length*.54)),1.18,outer+side*.32,H-1.04,0,side*Math.PI/2);
        for(const end of [-1,1]){
          const z=end*(L/2-2.1), screens=[];
          for(let i=0;i<15;i++)screens.push([x+(i/14-.5)*(platformWidth-.12),H+1.89,z]);
          instances(roof,screens,.071,3.8,.091,mat.soffit);
          label(roof,signName,platformWidth-.12,.52,x,H+2.26,z+end*.121,end>0?0:Math.PI);
        }
      }
    }
    const entryX=island?0:station.id==='makaha'?-15.33:-(innerEdge+platformWidth/2);
    // Paired, open stairs and transparent lift shafts keep the access leg visible.
    for(const [side,z]of[[-1,-L/2+6],[1,L/2-6]]){
      const x=island?0:side<0?entryX:side*(innerEdge+platformWidth/2);
      if(station.id==='makaha'&&side<0){
        // Cross Farrington above traffic to keep this entrance clear of lanes.
        const linkLength=-x-W/2+.15;
        const mid=x+linkLength*.5;
        box(access,linkLength,.5,3.75,mat.concrete,mid,H-.25,z);
        box(access,3.53,.42,6.56,mat.concrete,x,H-.211,z+1.12);
        box(access,1.16,.33,5.48,mat.concrete,x+1.716,H-.175,z+1.78);
        // Leave the east side open where the landing meets the bridge.
        box(access,.09,1.12,6.45,mat.glass,x-1.72,H+.56,z+1.12);
        box(access,.085,.085,6.45,mat.frame,x-1.72,H+1.12,z+1.12);
        box(access,.09,1.12,2.55,mat.glass,x+2.25,H+.56,z+3.08);
        box(access,.085,.085,2.55,mat.frame,x+2.25,H+1.12,z+3.08);
        box(access,linkLength,.167,3.94,mat.roof,mid,H+3.15,z);
        box(access,linkLength,.061,3.86,mat.planks,mid,H+3.044,z);
        for(const end of [-1,1]){
          const edge=z+end*1.807;
          const inset=end>0 ? 2.25 : 0;
          const run=linkLength-inset;
          box(access,run,1.09,.051,mat.glass,mid+inset/2,H+.56,edge);
          box(access,run,.084,.075,mat.frame,mid+inset/2,H+1.123,edge);
          for(let i=0;i<=3;i++)box(access,.117,3.1,.108,mat.frame,x+inset+run*i/3,H+1.55,edge);
        }
      }
      // Rotate the far portal about the lift so both entrances face outward.
      const portal=new THREE.Group();
      access.add(portal);
      if(side>0){
        portal.rotation.y=Math.PI;
        portal.position.set(2*x,0,2*z);
      }
      lift(portal,x,z,H);
      stairs(portal,x,z+4.6,H);
      // Entrance portals bear both a station name and a sheltered lift landing.
      const landing=z-3.45;
      box(portal,3.7,.15,5.5,mat.paving,x,.128,landing);
      box(portal,3.65,.14,4.2,mat.frame,x,3.52,landing);
      box(portal,3.6,.07,4.17,mat.planks,x,3.413,landing);
      box(portal,1.59,.06,.081,mat.light,x,3.35,landing-.86);
      for(const dx of [-1.666,1.666]){
        box(portal,.141,3.5,.148,mat.frame,x+dx,1.75,landing-1.88);
        box(portal,.24,.32,.27,mat.concrete,x+dx,.36,landing-1.88);
      }
      label(portal,signName,3.35,.63,x,3.075,landing-1.938,Math.PI);
      for(let y=3.7;y<H-.43;y+=.35)for(const sign of [-1,1])
        box(portal,.115,.119,2.82,mat.soffit,x+sign*1.208,y,z);
      box(portal,.62,1.36,.36,mat.frame,x+1.195,.88,landing-.8);
      box(portal,.47,.53,.042,mat.window,x+1.195,1.125,landing-.997);
      box(portal,.12,.05,.043,mat.tactile,x+1.195,.675,landing-1);
      const light=new THREE.PointLight(0xffbb70,3,10,2);
      light.position.set(x,2.9,landing);portal.add(light);
    }
    const trainGroup=part('train');train(trainGroup,railCenters[0],H);
    // Pools of warm light on each platform are strongest at dusk.
    for(const side of [-1,1]){
      const lamp=new THREE.PointLight(0xffc284,1,14,2);
      lamp.position.set(island?side*2.1:side*(innerEdge+platformWidth*.44),H+3.44,side*L*.225);
      lamp.userData.platform=true;roof.add(lamp);
    }
    const waitingX=island?-1.51:-innerEdge-platformWidth*.67;
    for(const [i,z] of [L*.065,-1.1,-L*.248,L*.22].entries()){
      person(furniture,waitingX+(i===1?.34:0),H+.06,z,[mat.shirt,mat.cream,mat.blue,mat.ochre][i],-Math.PI/2);
    }
    for(const [i,z] of [-L*.208,L*.071,-.4].entries()){
      person(furniture,island?1.5:innerEdge+platformWidth*.46,H+.06,z,[mat.ochre,mat.blue,mat.cream][i],Math.PI/2);
    }

    if(options.embedded){
      const walk=part('walker');
      walk.position.set(entryX-1.67,.205,-L/2+2.1);
      person(walk,0,0,0,mat.shirt,0);
    }else person(furniture,entryX-.97,.205,-L/2+2.1,mat.shirt,Math.PI);
    // A compact walking link is a design element; aerial imagery supplies actual context.
    const walking=part('walking-path');
    for(const x of [entryX,island?0:kapolei?6.78:innerEdge+platformWidth/2]){
      if(island && walking.children.length)continue;
      const direction=x<0?-1:1;
      if(station.id==='makaha' && x<0){
        // Leave the Moua Street junction open below the proposed access.
        box(walking,3.92,.111,20.26,mat.concrete,x,.073,-23.87);
        box(walking,3.92,.111,40.8,mat.concrete,x,.073,13.6);
      }else box(walking,3.91,.108,L+8,mat.concrete,x,.073,0);
      const lines=[];
      for(let z=-(L+8)*.5;z<(L+8)*.5;z+=1.85)if(!(station.id==='makaha'&&x<0&&z>-13.8&&z<-6.75))lines.push([x,.13,z]);
      instances(walking,lines,3.9,.01,.017,mat.rail);
      const edge=x+direction*1.87;
      if(station.id!=='makaha'||x>0)box(walking,.135,.167,L+8,mat.pier,edge,.103,0);
      for(const z of [-L*.28,0,L*.27]){
        if(kapolei&&x>0&&z===0)continue;
        cylinder(walking,.06,.095,4.6,mat.frame,edge,2.4,z,10);
        box(walking,.82,.16,.27,mat.frame,edge-direction*.29,4.71,z);
        box(walking,.69,.055,.2,mat.light,edge-direction*.29,4.61,z);
      }
    }
    box(walking,2.5,.07,Math.min(L*.65,38),mat.paving,W/2+1.35,.06,0);
    const pathMarks=[];for(let z=-L*.25;z<=L*.25;z+=4)pathMarks.push([W/2+1.35,.104,z]);
    instances(walking,pathMarks,.05,.01,1.4,mat.tactile);
    const hasBus=/bus|feeder|drop-off|drop off/i.test(`${station.renderNotes||''} ${station.renderEnvelope?.context||''}`)&&station.id!=='hickam-terminal';
    if(hasBus){
      const bus=part('bus-interface'),x=kapolei?9.43:W/2+2.1,bayZ=6;
      box(bus,2.7,.13,12,mat.paving,x,.095,bayZ);
      canopy(bus,x,2.75,bayZ-4.5,bayZ+4.5,0);
      bench(bus,x,.12,bayZ,Math.PI/2);
      cylinder(bus,.055,.055,3,mat.frame,x-1,.0+1.5,bayZ-5.3,8);
      label(bus,'Bus stop',1.32,.455,x-1,2.5,bayZ-5.3,Math.PI);
      if(kapolei){
        // On the Haumea Street side of the transfer, paired with the shelter.
        const vehicle=options.embedded?part('transfer-bus'):new THREE.Group();
        if(!options.embedded)bus.add(vehicle);
        vehicle.position.set(3.39,.093,4.64);vehicle.rotation.y=.065;
        const ochre=material(0xe6a32e), bumper=material(0x344149);
        roundedBox(vehicle,2.5,2.75,11.6,.21,mat.white,0,1.72,0);
        box(vehicle,1.94,.22,5.15,mat.concrete,0,3.171,.85);
        for(const side of [-1,1]){
          box(vehicle,.048,.329,11.45,ochre,1.25*side,.675,0);
          box(vehicle,.047,.096,11.45,bumper,1.25*side,.925,0);
          box(vehicle,.058,1.286,11.4,bumper,1.25*side,2.154,0);
          for(let i=0;i<8;i++){
            const z=i*1.395-4.87;
            if(side>0 && (i===0||i===4)){
              box(vehicle,.067,2.44,1.344,mat.frame,1.26,.5+1.095,z);
              for(const leaf of [-1,1]){
                box(vehicle,.07,1.98,.575,mat.window,1.29,1.68,z+.324*leaf);
                box(vehicle,.077,.087,.578,ochre,1.29,1.234,z+.324*leaf);
              }
            }else box(vehicle,.073,1.195,1.297,mat.window,side*1.25,2.154,z);
          }
          for(const z of [-3.34,3.185]){
            const tire=cylinder(vehicle,.487,.487,.213,mat.tire,side*1.21,.484,z,20);
            tire.rotation.z=Math.PI/2;
            const hub=cylinder(vehicle,.275,.275,.236,mat.rail,side*1.21,.484,z,16);
            hub.rotation.z=Math.PI/2;
          }
          box(vehicle,.27,.49,.147,bumper,side*1.438,2.18,-5.931);
          box(vehicle,.37,.055,.072,mat.frame,side*1.361,2.434,-5.814);
          box(vehicle,.35,.23,.089,mat.light,side*.912,.889,-5.832);
        }
        roundedBox(vehicle,2.365,1.83,.043,.14,bumper,0,2.086,-5.809);
        box(vehicle,2.215,1.165,.043,mat.window,0,1.827,-5.85);
        label(vehicle,'Kapolei',1.93,.328,0,2.696,-5.854,Math.PI,'#192429');
        box(vehicle,2.38,.24,.125,ochre,0,.556,-5.804);
        box(vehicle,2.477,.14,.165,bumper,0,.394,-5.813);
        for(const z of [1,8.5,12.5]){
          person(bus,5.47,.145,z,z===1?mat.ochre:z===8.5?mat.denim:mat.cream,Math.PI/2);
        }
        box(bus,2.2,.11,22,mat.concrete,11.82,.086,4);
        for(const z of [-5.5,-3.84,13.5,15.2])planter(bus,11.95,z,1.26);
      }
      person(bus,x+.5,.12,bayZ+2.4);
      // Just the curb and waiting area; no invented bus loop or road widening.
      box(bus,.18,.19,12,mat.concrete,x+1.45,.12,bayZ);
    }
    if(rural||coastal||windward){planter(furniture,W/2+1.4,-L*.23,1.05);planter(furniture,W/2+1.4,L*.24,1.05);}
    if(station.id==='hickam-terminal'){
      const link=part('ferry-connection');box(link,2.6,.09,13,mat.paving,W/2+1.45,.075,8);
      label(link,'Ferry connection  →',3.5,.48,W/2+1.45,2.6,2,Math.PI/2);
      for(const end of [-1,1])box(link,.07,2.6,.07,mat.frame,W/2+1.45,1.3,2+end*1.52);
      // This is a landward access study, never an invented dock or security gate.
    }
    const overviewSide=['kapolei','kaneohe','alamoana','wahiawa'].includes(station.id)?1:-1;
    const overviewPitch=station.id==='kapolei'?.48:coastal?.36:.38;
    view('overview','Overview',[overviewSide*L*.68,H+L*overviewPitch,-L*.535],[0,H*.806,0]);
    view('entrance','Entrance',[entryX+1.68,1.77,-L/2-5.41],[entryX-.72,3.48,-L/2+3.35]);
    const walkingX=island?-3.94:-(innerEdge+platformWidth*.443);
    const platformZ=-L*.339;
    view('platform','Platform',[walkingX,H+1.73,platformZ],[walkingX+(island?-1:.91),H+1.68,platformZ+11.45]);
    if(station.id==='kaneohe'){
      view('opposite','Street',[18.9,1.75,-L/2-15],[W/2-1,8.8,-L/2+2]);
    }else{
      view('opposite','Street',[station.id==='makaha'?-12.9:W/2+3.4,1.78,L/2+1],[station.id==='makaha'?-4:W/2-1.6,6.9,L/2-15]);
    }
    view('train','Trackside',[island?3.9:innerEdge+.895,H+1.68,-L*.396],[-2.35,H+1.45,-L*.212]);
    if(hasBus)view('bus','Bus stop',kapolei?[6.81,1.7,-6.89]:[W/2+3.08,1.7,-5.25],kapolei?[5.95,2.77,5.1]:[W/2+1.5,2.14,8]);
  }
  // Batch repeated rigid details by material and geometry (in the parent's
  // frame) so rails, trim and passengers do not each require a draw call.
  group.updateMatrixWorld(true);
  for(const root of group.children){
    if(root.name==='walker')continue;
    const buckets=new Map();
    root.traverse(obj=>{
      if(!obj.isMesh||obj.isInstancedMesh||obj.material.transparent)return;
      const key=obj.material.id+':'+obj.geometry.id;
      if(!buckets.has(key))buckets.set(key,[]);
      buckets.get(key).push(obj);
    });
    const inverse=root.matrixWorld.clone().invert();
    for(const nodes of buckets.values()){
      if(nodes.length<2)continue;
      const batch=new THREE.InstancedMesh(nodes[0].geometry,nodes[0].material,nodes.length);
      nodes.forEach((obj,i)=>{batch.setMatrixAt(i,new THREE.Matrix4().multiplyMatrices(inverse,obj.matrixWorld));obj.removeFromParent();});
      batch.castShadow=batch.receiveShadow=true;
      instancedMeshes.add(batch);root.add(batch);
    }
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
