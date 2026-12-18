import * as THREE from './vendor/three/three.module.js';

// Deterministic placement keeps the same trees, vehicles and shadows when
// returning to a station. Road names, paths and building outlines stay intact.
function generator(key) {
  let n=47;
  for (const letter of key) n=(n*31+letter.charCodeAt(0))>>>0;
  return () => { n=(Math.imul(n,1664525)+1013904223)>>>0; return n/4294967296; };
}

function palmLeaf(){
  const xyz=[],uv=[],faces=[];
  for(let i=0;i<=10;i++){
    const t=i/10,w=.37*Math.pow(Math.sin(t*Math.PI),.68)+.012;
    for(const side of [-1,0,1]){
      xyz.push(w*side,Math.sin(t*Math.PI)*.71-.54*t-.24*Math.abs(side)*Math.sin(t*Math.PI),t*3.37);
      uv.push((side+1)/2,t);
    }
    if(i) for(const side of [0,1]){
      const k=(i-1)*3+side;
      faces.push(k,k+3,k+1,k+1,k+3,k+4);
    }
  }
  const g=new THREE.BufferGeometry();
  g.setAttribute('position',new THREE.Float32BufferAttribute(xyz,3));
  g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
  g.setIndex(faces);
  g.computeVertexNormals();
  return g;
}

function palmAlpha(){
  if(typeof document==='undefined')return null;
  const canvas=document.createElement('canvas');
  canvas.width=128;canvas.height=256;
  const c=canvas.getContext('2d');
  if(!c)return null;
  c.fillStyle='#fff';c.fillRect(61,0,6,256);
  const random=generator('palms');
  for(let i=-15;i<46;i++)for(const side of [-1,1]){
    c.beginPath();const y=i*6.33+random()*1.6;
    const tip=64+side*(38+26*random()),end=y+29+random()*45;
    c.moveTo(64,y);
    c.quadraticCurveTo(tip,y+19,tip,end);
    c.quadraticCurveTo(tip-side*4,y+21,64,y+8.4);
    c.fill();
  }
  const t=new THREE.CanvasTexture(canvas);t.anisotropy=4;
  return t;
}

function sampleGreens(image,extent){
  if(!image||typeof document==='undefined')return null;
  const canvas=document.createElement('canvas');
  canvas.width=canvas.height=512;
  const c=canvas.getContext('2d');
  if(!c)return null;
  try {
    c.drawImage(image,0,0,512,512);
    const p=c.getImageData(0,0,512,512).data;
    return (x,z)=>{
      const i=Math.floor((x/extent+.5)*512),j=Math.floor((z/extent+.5)*512);
      if(i<0||i>511||j<0||j>511)return false;
      const k=(j*512+i)*4;
      const r=p[k],g=p[k+1],b=p[k+2];
      return g>b*1.14 && g>r*1.005 && g<155 && g>28;
    };
  } catch {return null;}
}

export function buildStreets(data,dimensions,heightAt,buildings,image,extent){
  const random=generator(data.stationId||'station');
  const group=new THREE.Group();group.name='Street and landscape details';
  const angle=dimensions.bearing*Math.PI/180,c=Math.cos(angle),s=Math.sin(angle);
  const coordinates=(x,z)=>[x*c-z*s,x*s+z*c];
  const geometries={box:new THREE.BoxGeometry(),wheel:new THREE.CylinderGeometry(1,1,1,12),
    trunk:new THREE.CylinderGeometry(.61,1,1,9),leaf:palmLeaf(),crown:new THREE.IcosahedronGeometry(1,1)};
  const solid=new THREE.MeshStandardMaterial({roughness:.82});
  const mask=palmAlpha();
  const leafMat=new THREE.MeshStandardMaterial({roughness:.9,side:THREE.DoubleSide,map:mask,alphaTest:.32});
  const batches=new Map(),transform=new THREE.Object3D();
  const add=(type,color,x,y,z,w,h,d,yaw=0,tilt=0,lean=0)=>{
    transform.position.set(x,y,z); transform.rotation.set(tilt,yaw,lean,'YXZ');transform.scale.set(w,h,d);
    transform.updateMatrix();
    if(!batches.has(type))batches.set(type,[]);
    batches.get(type).push([transform.matrix.clone(),color]);
  };
  const pick=options=>options[Math.floor(random()*options.length)];
  const foliage=[0x46682e,0x668741,0x426844,0x496b2d,0x7b913f,0x618240];
  function palm(x,z,y,size){
    const h=size*(7.3+random()*3.2),lean=(random()-.5)*.84;
    add('trunk',0x805d43,x+lean/2,y+h/2-.13,z,.175*size,h+.35,.175*size,0,0,-lean/h);
    for(let i=0;i<14;i++){
      const scale=size*(.81+random()*.35);
      const pitch=(i/14-.53)*1.27;
      add('leaf',pick(foliage),x+lean,y+h,z,scale,scale,scale,i*2.4+random()*.5,pitch);
    }
    add('crown',0x726a36,x+lean,y+h-.21,z,.32,.51,.32);
  }
  function tree(x,z,y,size){
    const h=5.6*size,stem=2.2*size;
    add('trunk',0x65523f,x,y+h*.39-.12,z,.27*size,h*.82,.27*size);
    const count=(x*x+z*z)<10000?18:5;
    const flowering=random()>.947;
    for(let i=0;i<count;i++){
      const turn=i*2.4,d=Math.sqrt(i/count)*stem*1.12;
      const r=stem*(.41+random()*.53);
      const tint=flowering&&i%3===0?0xbf5732:pick(foliage);
      add('crown',tint,x+Math.cos(turn)*d,y+h*.87-d*.43+random()*size,z+Math.sin(turn)*d,r,r*.83,r*1.1,turn);
    }
  }
  const greens=sampleGreens(image,extent);
  const radius=235;
  const localBuildings=buildings.filter(b=>b.min[0]<radius&&b.max[0]>-radius&&b.min[2]<radius&&b.max[2]>-radius);
  const outsideBuildings=(x,z,pad)=>!localBuildings.some(b=>x>b.min[0]-pad&&x<b.max[0]+pad&&z>b.min[2]-pad&&z<b.max[2]+pad);
  const segments=[];
  function car(x,z,yaw,slope){
    const light=pick([0xc2c7c4,0xf4f1e5,0xffffff,0x457487,0x32515a,0xbc5033,0x859494]);
    const y=heightAt(x,z)+.095, sine=Math.sin(yaw),cosine=Math.cos(yaw);
    function piece(type,tint,dx,dy,dz,w,h,d,tilt=0){
      add(type,tint,x+dx*cosine+dz*sine,y+dy+slope*dz,z+dz*cosine-dx*sine,w,h,d,yaw,-slope,tilt);
    }
    piece('box',light,0,.598,0,1.78,.61,4.24);
    piece('box',0x304651,0,1.095,-.14,1.62,.53,2.48);
    piece('box',light,0,1.416,-.14,1.655,.112,2.45);
    for(const side of [-1,1]){
      piece('box',light,side*.818,1.115,.17,.053,.54,.12);
      piece('box',0xffefba,side*.635,.664,2.139,.38,.143,.061);
      piece('box',0xa52117,side*.661,.72,-2.134,.35,.16,.045);
      for(const end of [-1,1])piece('wheel',0x202c34,side*.859,.312,end*1.317,.307,.15,.307,Math.PI/2);
    }
  }
  for(const road of data.roads||[]){
    const width=road.width||6;
    for(let i=1;i<road.points.length;i++){
      const [x,z]=road.points[i-1],[x2,z2]=road.points[i];
      if(Math.min(x,x2)>radius||Math.max(x,x2)<-radius||Math.min(z,z2)>radius||Math.max(z,z2)<-radius)continue;
      const len=Math.hypot(x2-x,z2-z);if(len<.03)continue;
      const dx=(x2-x)/len,dz=(z2-z)/len;
      segments.push({x,z,dx,dz,len,r:width*.5+1.5});
      if(width<5.5)continue;
      for(let t=9+random()*17;t<len-7;t+=(width>=8?26:65)+random()*20){
        const side=random()>.5?-1:1, lane=side*Math.min(width*.25,3.1);
        const tx=x+t*dx-dz*lane,tz=z+t*dz+dx*lane;
        if(Math.hypot(tx,tz)>143||!outsideBuildings(tx,tz,.1))continue;
        const localX=tx*c+tz*s,localZ=tz*c-tx*s;
        if(Math.abs(localX)<dimensions.width*.5+3&&Math.abs(localZ)<dimensions.length*.5+4)continue;
        const slope=(heightAt(tx+dx,tz+dz)-heightAt(tx-dx,tz-dz))/2;
        car(tx,tz,Math.atan2(dx,dz)+(side<0?Math.PI:0),side*slope);
      }
    }
  }
  const onRoad=(x,z)=>segments.some(r=>{
    const t=Math.min(r.len,Math.max(0,(x-r.x)*r.dx+(z-r.z)*r.dz));
    return (x-r.x-t*r.dx)**2+(z-r.z-t*r.dz)**2<r.r*r.r;
  });
  // Sample the vegetation signal in the local aerial. Avoid placing tree
  // trunks inside mapped roofs, traffic lanes, water or the station envelope.
  let trees=0;
  if(greens)for(let i=0;i<12500&&trees<440;i++){
    const turn=random()*Math.PI*2,dist=14+random()*216;
    const x=Math.cos(turn)*dist,z=Math.sin(turn)*dist;
    if(!greens(x,z)||!outsideBuildings(x,z,1.15)||onRoad(x,z))continue;
    if(data.stationId==='makaha'&&Math.abs(x*c+z*s+15.33)<4.45&&Math.abs(z*c-x*s)<42)continue;
    if(Math.abs(x*c+z*s)<dimensions.width*.5+5&&Math.abs(z*c-x*s)<dimensions.length*.5+17)continue;
    if(data.stationId==='kaneohe'&&Math.abs(x*c+z*s-14)<8&&z*c-x*s<-34&&z*c-x*s>-61)continue;
    const y=heightAt(x,z);
    if(y<=(data.terrain?.seaLevel??-10000)+.18)continue;
    const size=.64+random()*.72;
    if(random()<.26 && dist<133)palm(x,z,y,size);else tree(x,z,y,size);
    trees++;
  }
  // New station landscaping, separate from inferred neighborhood vegetation.
  const half=dimensions.width/2,length=dimensions.length;
  for(const side of [-1,1]){
    const offset=data.stationId==='makaha'&&side===-1?16.95:half+1.82;
    for(const f of [-.39,-.205,.03,.26,.405]){
      const [x,z]=coordinates(side*offset,f*length);
      if(!outsideBuildings(x,z,.35)||onRoad(x,z)||length<20)continue;
      if(side>0&&Math.abs(f)<.21)continue;
      if(data.stationId==='kapolei'&&side>0&&Math.abs(f)<.35)continue;
      if(data.stationId==='makaha'&&side<0&&(f<-.23||f===.03))continue;
      const y=heightAt(x,z);
      if(y<=(data.terrain?.seaLevel??-10000)+.18)continue;
      if(f!==.03)palm(x,z,y,.73+random()*.25);
      for(let n=0;n<12;n++){
        const a=random()-.5,b=(random()-.5)*2.8;
        const [tx,tz]=coordinates(side*offset+a,f*length+b);
        const h=.24+random()*.33;
        add('crown',n%5===1?0xb75943:pick(foliage),tx,y+h*.6,tz,.37,h,.37,n);
      }
    }
  }
  for(const [key,items] of batches){
    const mesh=new THREE.InstancedMesh(geometries[key],key==='leaf'?leafMat:solid,items.length);
    items.forEach(([matrix,color],i)=>{mesh.setMatrixAt(i,matrix);mesh.setColorAt(i,new THREE.Color(color));});
    mesh.receiveShadow=true;mesh.castShadow=true;mesh.name=key;
    group.add(mesh);
  }
  return {group,trees,dispose(){
    group.children.forEach(mesh=>mesh.dispose());
    for(const geo of Object.values(geometries))geo.dispose();
    solid.dispose();leafMat.dispose();mask?.dispose();
  }};
}
