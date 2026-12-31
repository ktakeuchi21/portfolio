// Produce a self-contained review copy without changing any portfolio files.
// node scripts/oahu-flow-lab/fare-preview.mjs [output.html]
import {readFileSync,writeFileSync} from 'node:fs';
const app=new URL('../../public/projects/oahu-flow-lab/',import.meta.url);
const read=(name,encoding='utf8')=>readFileSync(new URL(name,app),encoding);
// File-origin workers cannot consistently import separate blob URLs. Build
// a single worker from the named exports and static imports in these modules.
// The transit designer continues to load the actual ES modules.
function bundle(entry){
 const ids=new Map(),code=['const modules=[];'];
 function add(file){
  if(ids.has(file))return ids.get(file);
  const names=[];
  const source=read(file).replace(/^import\s*\{([^}]+)\}\s*from\s*['"]([^'"]+)['"];?/gm,(_,spec,dep)=>{
   const path=new URL(dep,new URL(file,app)).pathname;
   if(!path.startsWith(app.pathname))throw new Error('External dependency '+dep);
   return 'const {'+spec.replace(/\s+as\s+/g,':')+'}=modules['+add(path.slice(app.pathname.length))+'];';
  }).replace(/^export (const|function|class)\s+(\w+)/gm,(_,type,name)=>{
   names.push(name);return type+' '+name;
  }).replace(/^export \{([^}]+)\};?/gm,(_,list)=>{names.push(...list.split(','));return ''});
  if(/^(?:export|import) /m.test(source))throw new Error('Unexpected module syntax in '+file);
  const id=ids.size;
  ids.set(file,id);
  code.push('modules['+id+']=(()=>{\n'+source+'\nreturn {'+names.join(',')+'};\n})();');
  return id;
 }
 const root=add(entry);
 return (code.join('\n')+'\nconst api=modules['+root+'];\n').replace(/<\/script/gi,'<\\/script');
}
import {createRoadModel} from '../../public/projects/oahu-flow-lab/island-model.js';
// Offline review needs road midpoints and delay coefficients, not line geometry.
const segments=createRoadModel(JSON.parse(read('data/roads.geojson'))).roads
 .filter(r=>r.modeled)
 .map(({center,inboundWeight,sensitivity,km,leisure,referenceSpeed,laneLink,feature})=>({
   center,inboundWeight,sensitivity,km,leisure,referenceSpeed,modeled:true,
   ...(laneLink?{laneLink,feature:{properties:{oneway:feature.properties.oneway}}}:{})
 }));
const worker=JSON.stringify("'use strict';\nself.fareRoads="+JSON.stringify(segments)+";\n"+bundle('fare-worker.js')).replaceAll('<','\\u003c');
const icon='data:image/svg+xml;base64,'+read('oahu-icon.svg','base64');
const html=`<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Oʻahu Flow Lab · Fares &amp; funding</title><link rel="icon" href="${icon}">
<style>
*{box-sizing:border-box} [hidden]{display:none!important}
body{margin:0;background:#f5f6ef;color:#1c3532;font:15px/1.5 system-ui,-apple-system,sans-serif}
main,header>div{width:min(96%,1500px);margin:auto}
header{background:#fafbf7;border-bottom:1px solid #dae2d8}
header>div{display:flex;gap:10px;align-items:center;padding:15px 0;font-weight:700;font-size:18px;letter-spacing:-.04em}
header img{width:29px} header span{margin-left:auto;font:500 13px system-ui;letter-spacing:0;color:#51635b}
h1{font-size:clamp(24px,3.1vw,37px);letter-spacing:-.045em;margin:21px 0 4px;line-height:1.22}
main>p{color:#52635d;margin:8px 0 20px;max-width:790px}button{border:none;background:none}
@media(max-width:570px){main,header>div{width:94%}header span{font-size:11px}}
${read('growth.css')}
${read('fare.css')}
</style></head>
<body><header><div><img src="${icon}" alt="">Oʻahu Flow Lab <span>Transit designer &nbsp; / &nbsp; Fares</span></div></header>
<main><h1>Fares &amp; funding</h1>
<p>Compare seven fare policies on the same network. Follow the impact on riders, public funding and Oʻahu traffic.</p>
<div id="fare-view" class="growth fare-pane" aria-label="Fare policy comparison">Loading transit data…</div></main>
<script type="module">
${bundle('fare-view.js')}
const workerURL=URL.createObjectURL(new Blob([${worker}],{type:'text/javascript'}));
const root=document.getElementById('fare-view');
try{
 const {createFareView}=api;
 const study=createFareView(root,{standalone:true,workerURL});
 study.setVisible(true);
}catch(e){root.textContent='Open this file in a browser that supports JavaScript modules.';console.error(e)}
</script></body></html>`;
writeFileSync(process.argv[2]||new URL('../../../../outputs/Oahu-Fares.html',import.meta.url),html);
console.log((Buffer.byteLength(html)/1048576).toFixed(2)+' MB');
