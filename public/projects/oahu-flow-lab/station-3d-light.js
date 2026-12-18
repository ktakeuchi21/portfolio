import * as THREE from './vendor/three/three.module.js';

// Art-directed lighting presets. Directions are in the north-up world frame.
export const SUN = {
  daylight: {label:'Daylight', sun:[-85,104,55], key:'#fff1d6', power:2.35, ambient:1.85,
    sky:'#2787c8', edge:'#e1eef1', cloud:'#ffffff', fill:'#d9ecff', ground:'#d9c3ae', haze:.00048, lit:.26},
  golden: {label:'Golden hour', sun:[-130,54,32], key:'#ffc279', power:3.45, ambient:1.45,
    sky:'#4784c0', edge:'#ffdcb4', cloud:'#fff6dc', fill:'#d8e5ff', ground:'#eeb78e', haze:.00057, lit:1.15},
  dusk: {label:'Dusk', sun:[-134,21,21], key:'#ed9b7b', power:.68, ambient:.78,
    sky:'#142757', edge:'#e59886', cloud:'#85739a', fill:'#9abcf7', ground:'#bd9693', haze:.0007, lit:3.7},
};

// Directional sky (independent of camera translation). The horizon and clouds
// stay aligned in street, platform and orbit views, including all 360 degrees.
export function buildLighting(scene, track, compact) {
  const fill = new THREE.HemisphereLight();
  const sun = new THREE.DirectionalLight();
  sun.castShadow = true;
  const size = compact ? 1024 : 2048;
  sun.shadow.mapSize.set(size,size);
  Object.assign(sun.shadow.camera, {left:-64,right:64,top:64,bottom:-64,near:2,far:286});
  sun.shadow.camera.updateProjectionMatrix();
  sun.shadow.bias = -.00014;
  sun.shadow.normalBias = .026;
  sun.shadow.radius = 2.7;
  track(sun.shadow);
  const uniforms = {
    sky:{value:new THREE.Color()}, edge:{value:new THREE.Color()}, cloud:{value:new THREE.Color()},
    sun:{value:new THREE.Vector3()}, intensity:{value:1}
  };
  const skyMaterial = track(new THREE.ShaderMaterial({
    uniforms, side:THREE.BackSide, depthWrite:false, toneMapped:false,
    vertexShader:`
    varying vec3 vDirection;
    void main() {
      vDirection=position;
      gl_Position=(projectionMatrix * vec4(mat3(viewMatrix) * position, 1.)).xyww;
    }`,
    fragmentShader:`
    varying vec3 vDirection;
    uniform vec3 sky,edge,cloud,sun;
    uniform float intensity;
    float hash(vec2 p) {
      vec3 a=fract(vec3(p.xyx)*vec3(.1031,.1030,.0973));
      a+=dot(a,a.yzx+33.33);
      return fract((a.x+a.y)*a.z);
    }
    float noise(vec2 p) {
      vec2 c=floor(p),f=fract(p);
      vec2 u=f*f*(3.-2.*f);
      return mix(mix(hash(c),hash(c+vec2(1,0)),u.x),mix(hash(c+vec2(0,1)),hash(c+vec2(1,1)),u.x),u.y);
    }
    void main() {
      vec3 d=normalize(vDirection);
      float h=max(d.y,0.);
      vec3 c=mix(edge,sky,smoothstep(.0,.68,pow(h,.62)));
      float spec=max(0.,dot(d,sun));
      c+=vec3(1.,.77,.4)*intensity*(.35*pow(spec,12.)+1.35*pow(spec,370.)+3.*smoothstep(.9998,.99995,spec));
      vec2 p=d.xz/(h+.075)*1.65;
      float n=.55*noise(p)+.24*noise(p*2.4)+.14*noise(p*5.2)+.07*noise(p*11.);
      float a=smoothstep(.46,.72,n)*smoothstep(.015,.19,h);
      c=mix(c,cloud*(.87+.25*n),a*.81);
      gl_FragColor=vec4(c,1.);
      #include <colorspace_fragment>
    }`
  }));
  const sky = new THREE.Mesh(track(new THREE.SphereGeometry(1,32,18)),skyMaterial);
  sky.frustumCulled = false;
  sky.renderOrder = -10;
  scene.add(sun,fill,sky);
  const apply = (name) => {
    const light = SUN[name] || SUN.daylight;
    sun.color.set(light.key);
    sun.position.fromArray(light.sun);
    sun.intensity=light.power;
    fill.color.set(light.fill);
    fill.groundColor.set(light.ground);
    fill.intensity=light.ambient;
    for(const key of ['sky','edge','cloud']) uniforms[key].value.set(light[key]);
    uniforms.sun.value.copy(sun.position).normalize();
    uniforms.intensity.value=light.power*.45;
    scene.fog = new THREE.FogExp2(light.edge,light.haze);
    scene.traverse(object => {
      const material = object.material;
      if (material?.userData.lamp) material.emissiveIntensity = light.lit * material.userData.lamp;
      if (object.isPointLight) object.intensity = light.lit * (object.userData.platform?10:16);
    });
  };
  return { apply };
}

// Small repeating material swatches are built locally. No texture requests
// on station change. Node-only geometry checks need no browser canvas.
export function surfaceTexture(type, repeats = [1,1]) {
  if (typeof document === 'undefined') return null;
  const canvas=document.createElement('canvas');
  canvas.width=canvas.height=512;
  const c=canvas.getContext('2d');
  if (!c) return null;
  let seed=44;
  function rand(){seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;}
  const rect=(x,y,w,h,color)=>{c.fillStyle=color;c.fillRect(x,y,w,h);};
  if(type==='windows'){
    rect(0,0,512,512,'#ffffff');
    for(let i=0;i<4;i++){
      const x=i*128;
      rect(x+14,151,100,196,'#a5a097');
      rect(x+21,159,87,181,'#eee8d9');
      const gradient=c.createLinearGradient(x,160,x,334);
      gradient.addColorStop(0,'#435760');gradient.addColorStop(.55,'#99b8c3');gradient.addColorStop(1,'#61665c');
      rect(x+25,166,79,167,gradient);
      rect(x+61,166,5,167,'#edeeeb');
      rect(x+11,132,106,24,'#bbb3a3');
      rect(x,485,128,27,'#d3d0c7');
    }
  }else if(type==='pavers'){
    rect(0,0,512,512,'#99968e');
    for(let i=0;i<4;i++) for(let j=0;j<4;j++){
      const v=202+rand()*22;
      rect(128*i+1,128*j+1,126.4,126.4,'rgb('+v+','+(v-4)+','+(v-12)+')');
    }
  }else if(type==='slats'){
    rect(0,0,512,512,'#51311c');
    for(let i=0;i<16;i++){
      rect(i*32+3,0,26,512,['#d19b65','#bd7b47','#cd9056','#e2ad6e'][i%4]);
      rect(i*32+3,0,2,512,'#f2b67d');
      for(let j=0;j<20;j++)rect(i*32+4+rand()*22,rand()*512,1,rand()*195,'#50240625');
    }
  }else if(type==='glass'){
    const g=c.createLinearGradient(0,0,0,512);
    for(const [p,color] of [[0,'#143444'],[.46,'#7199ae'],[.52,'#394a41'],[.7,'#0c2330'],[1,'#213944']])g.addColorStop(p,color);
    rect(0,0,512,512,g);
    for(let i=0;i<12;i++)rect(rand()*512,0,rand()*14,512,'#aff4ff10');
  }else{
    rect(0,0,512,512,'#f5f4ef');
  }
  const amount=type==='glass'?0:38000;
  for(let i=0;i<amount;i++)rect(512*rand(),512*rand(),1+rand()*1.35,1+rand(),rand()<.5?'#60493616':'#ffffff17');
  const t=new THREE.CanvasTexture(canvas);
  t.wrapS=t.wrapT=THREE.RepeatWrapping;
  t.repeat.set(...repeats);
  t.colorSpace=THREE.SRGBColorSpace;
  t.anisotropy=4;
  return t;
}
