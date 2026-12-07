const $=id=>document.getElementById(id);
const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const lineNames={eastWest:'East–West',northShore:'Haleʻiwa–Pearl Highlands',windward:'Town–Kalihi Valley–Kailua',hickamRail:'Makalapa–Hickam'};
const stationStatus=s=>s.reviewStatus==='Concept screening'?'Proposed station':s.reviewStatus;
const colors={eastWest:'#7650a8',northShore:'#b46d13',windward:'#286ca5',hickamRail:'#bc6033'};
const plain=value=>String(value).normalize('NFD').replace(/\p{M}/gu,'').replace(/[ʻ’']/g,'').toLowerCase();
const date=value=>new Date(value+'T12:00:00Z').toLocaleDateString('en-US',{month:'short',day:'numeric',year:'numeric',timeZone:'UTC'});
const coords=p=>`${Number(p.lat).toFixed(6)}, ${Number(p.lon).toFixed(6)}`;
const dates=im=>im.acquisitionDates.map(date).join(' / ');
const requestedView=value=>value==='3d'||value==='interactive'?'interactive':value==='render'?'render':'aerial';
let catalog,records=[],selected=null,mode=requestedView(new URLSearchParams(location.search).get('view')),aerialMode='proposed',filtered=[];
let stationViewer=null,viewerRevision=0,viewerModule=null;
function disposeViewer(){viewerRevision++;stationViewer?.destroy();stationViewer=null;}
async function mountViewer(station){
 const revision=viewerRevision,mount=$('station-3d-mount');if(!mount)return;
 try{viewerModule??=import('./station-3d-viewer.js?v=3.16.0');const module=await viewerModule;
  if(revision!==viewerRevision||!mount.isConnected)return;
  stationViewer=module.createStation3DViewer(mount,station);
 }catch(error){if(revision!==viewerRevision||!mount.isConnected)return;viewerModule=null;mount.innerHTML='<div class="atlas-loading"><strong>The interactive view could not start.</strong><p>Your browser may not support this 3D view. The concept image and aerial remain available.</p><button type="button" data-view="render">View concept image</button></div>';}
}
function interactiveVisual(s){return `<section class="station-interactive" aria-label="Interactive 3D model of ${esc(s.name)}"><div id="station-3d-mount"><div class="atlas-loading" role="status">Preparing the 3D station…</div></div></section>`;}

function currentAerial(){return aerialMode==='original'?selected.originalImagery:selected.imagery;}
function updateList(){
 const q=plain($('station-search').value),line=$('line-filter').value;
 filtered=records.filter(s=>(line==='all'||s.lines.includes(line))&&(!q||plain([s.name,...(s.aliases||[]),s.anchor,s.reviewStatus,...s.lines.map(l=>lineNames[l])].join(' ')).includes(q)));
 $('station-count').textContent=`${filtered.length} of ${records.length} stations`;
 $('station-list').innerHTML=filtered.length?filtered.map(s=>`<button type="button" class="station-pick" data-station="${esc(s.id)}" aria-current="${s.id===selected?.id}" style="--atlas-line:${colors[s.lines[0]]}"><strong><i aria-hidden="true"></i>${esc(s.name)}</strong><small>${s.kind==='existing'?'Existing Skyline':s.reviewStatus==='Platform unresolved'?'Access pavilion · platform unresolved':s.shiftMeters?`Location moved ${s.shiftMeters.toLocaleString()} m`:stationStatus(s)}</small></button>`).join(''):'<p class="atlas-empty">No matching stations. Try another name or rail line.</p>';
}
function choose(id,{focus=false}={}){
 const next=records.find(s=>s.id===id)||records.find(s=>s.id==='makaha')||records[0];if(!next)return;
 id=next.id;
 selected=next;aerialMode='proposed';const url=new URL(location.href);url.searchParams.set('station',id);history.replaceState(null,'',url);updateList();render();
 if(focus){$('station-study').focus({preventScroll:true});$('station-study').scrollIntoView({block:'start',behavior:'instant'});}
}
function visual(kind){
 const s=selected,isAerial=kind==='aerial',im=currentAerial();
 const title=isAerial?'Aerial reference':'3D concept rendering';
 const caption=isAerial?`${dates(im)} · ${im.widthMeters.toLocaleString()} m across. Orange pin marks the ${aerialMode==='original'?'original':'station'} location. ${im.attribution}.`:s.renderCaption;
 return `<figure class="${isAerial?'aerial':'render'}-figure"><div class="visual-topline"><strong>${title}</strong><span>${isAerial?esc(dates(im)):s.kind==='existing'?'Existing Skyline':s.id==='upperkalihi'?'Access pavilion':'Proposed architecture'}</span></div><button type="button" class="visual-frame" data-image="${kind}" aria-label="Enlarge ${esc(s.name)} ${isAerial?'aerial reference':'3D rendering'}"><img src="${esc(isAerial?im.path:s.renderPath)}" alt="${esc(isAerial?`Overhead aerial of ${s.name}, captured ${dates(im)}; the station location is at image center.`:`AI-generated architectural concept of ${s.name}. ${s.renderCaption}`)}" ${isAerial?'':'fetchpriority="high"'}>${isAerial?'<span class="aerial-pin" aria-hidden="true"></span><span class="north-arrow" aria-hidden="true">↑<br>N</span>':''}<span class="image-expand" aria-hidden="true">Enlarge ↗</span></button><figcaption class="visual-caption"${caption?'':' hidden'}>${esc(caption)}${isAerial&&s.id==='sky10055'?'<p class="imagery-warning">Official August 2026 photographs show stadium dismantling after this January 2025 aerial.</p>':''}${isAerial&&s.shiftMeters?`<div class="aerial-switch" role="group" aria-label="Choose aerial location"><button type="button" data-aerial="proposed" aria-pressed="${aerialMode==='proposed'}">Station location</button><button type="button" data-aerial="original" aria-pressed="${aerialMode==='original'}">Original pin</button></div>`:''}</figcaption></figure>`;
}
function envelopeText(s){
 const e=s.renderEnvelope||{};
 if(s.officialFootprint?.boundingRectangleMeters){const r=s.officialFootprint.boundingRectangleMeters;return `Published ground-footprint envelope: about ${r.long} × ${r.short} m, including access structures.`;}
 if(e.dimensionsConceptOnly?.lengthMeters){const d=e.dimensionsConceptOnly;return `Station dimensions: about ${d.lengthMeters} × ${d.widthMeters} m, with a ${d.deckHeightMeters} m deck.`;}
 if(e.platformLengthMeters)return `Station dimensions: about ${e.platformLengthMeters} × ${e.overallPlatformWidthMeters} m, with a ${e.deckHeightMeters} m deck.`;
 if(e.dimensionsConceptOnly?.accessPavilionLengthMeters){const d=e.dimensionsConceptOnly;return `${d.accessPavilionLengthMeters} × ${d.accessPavilionWidthMeters} m access pavilion.`;}
 return e.footprint||'';
}
function render(){
 const s=selected;if(!s)return;disposeViewer();
 const index=records.findIndex(r=>r.id===s.id),conditional=['Platform unresolved','Controlled access','High constraint'].includes(s.reviewStatus);
 $('station-study').innerHTML=`<div class="study-header"><div><p class="study-lines">${esc(s.lines.map(l=>lineNames[l]).join(' · '))}</p><h2 id="study-title">${esc(s.name)}</h2><span class="study-status ${s.kind==='existing'?'is-existing':conditional?'is-conditional':''}">${esc(stationStatus(s))}</span></div><div class="study-controls" aria-label="Browse stations"><button type="button" data-step="-1" aria-label="Previous station">←</button><button type="button" data-step="1" aria-label="Next station">→</button></div></div><div class="study-toolbar"><div class="image-mode" role="group" aria-label="Station view">${[['aerial','Aerial'],['interactive','Explore 3D'],['render','Concept image']].map(([id,label])=>`<button type="button" data-view="${id}" aria-pressed="${mode===id}">${label}</button>`).join('')}</div><a class="atlas-button" href="transit.html?station=${encodeURIComponent(s.id)}">View in designer ↗</a></div>${mode==='interactive'?interactiveVisual(s):`<div class="study-visuals single">${visual(mode)}</div>`}<p class="visual-perspective-note"><a class="atlas-text-link" href="${esc(s.renderPath)}" download="${esc(s.id)}-station-concept.png">Download rendering ↗</a> · <a class="atlas-text-link" href="https://www.google.com/maps/@?api=1&amp;map_action=pano&amp;viewpoint=${encodeURIComponent(s.proposed.lat+','+s.proposed.lon)}" target="_blank" rel="noopener noreferrer">Nearby Google Street View ↗</a></p><div class="review-grid"><article class="review-card"><h3>${s.shiftMeters?'Updated location':'Location'}</h3><div class="review-shift"><strong>${s.shiftMeters?s.shiftMeters.toLocaleString()+' m':'Same location'}</strong>${s.shiftMeters?'<span>from the original pin</span>':''}</div>${s.anchor?`<p><strong>${esc(s.anchor)}</strong></p>`:''}<p>${esc(s.rationale)}</p>${s.observations?`<p>${esc(s.observations)}</p>`:''}<dl class="study-location">${s.shiftMeters?`<div><dt>Original pin</dt><dd>${coords(s.original)}</dd></div>`:''}<div><dt>${s.kind==='existing'?'Operating station':'Station location'}</dt><dd>${coords(s.proposed)}</dd></div></dl></article><article class="review-card"><h3>Site details</h3><ul>${s.constraints.map(c=>`<li>${esc(c)}</li>`).join('')}</ul>${envelopeText(s)?`<p>${esc(envelopeText(s))}</p>`:''}</article></div><details class="study-sources"><summary>Sources and imagery dates</summary><ul>${s.sources.filter(source=>source.url.startsWith('https://')).map(source=>`<li><a href="${esc(source.url)}" target="_blank" rel="noopener noreferrer">${esc(source.label)} ↗</a></li>`).join('')}</ul><p><a href="${esc(s.promptPath)}" download>Download this rendering’s prompt ↗</a></p><p>Updated ${date(s.reviewedOn)}. Aerial captured ${dates(s.imagery)}; retrieved ${date(s.imagery.retrievedAt.slice(0,10))}.</p></details><p class="visual-perspective-note">Station ${index+1} of ${records.length}</p>`;
 if(mode==='interactive')mountViewer(s);
}
$('station-search').addEventListener('input',updateList);$('line-filter').addEventListener('change',updateList);
$('station-list').addEventListener('click',e=>{const button=e.target.closest('[data-station]');if(button)choose(button.dataset.station,{focus:matchMedia('(max-width:800px)').matches});});
$('station-study').addEventListener('click',e=>{
 const view=e.target.closest('[data-view]');if(view){mode=view.dataset.view;const url=new URL(location.href);url.searchParams.set('view',mode==='interactive'?'3d':mode);history.replaceState(null,'',url);render();$('station-study').querySelector(`[data-view="${mode}"]`)?.focus({preventScroll:true});return;}
 const aerial=e.target.closest('[data-aerial]');if(aerial){aerialMode=aerial.dataset.aerial;render();return;}
 const step=e.target.closest('[data-step]');if(step){const candidates=filtered.length?filtered:records,index=candidates.findIndex(s=>s.id===selected.id),next=(Math.max(0,index)+Number(step.dataset.step)+candidates.length)%candidates.length;choose(candidates[next].id);return;}
 const image=e.target.closest('[data-image]');if(image){const isAerial=image.dataset.image==='aerial',im=currentAerial();$('image-dialog-title').textContent=`${selected.name} · ${isAerial?'aerial reference':'3D concept'}`;$('enlarged-image').src=isAerial?im.path:selected.renderPath;$('enlarged-image').alt=isAerial?`${selected.name} aerial, ${dates(im)}. Station location at image center.`:`${selected.name} architectural concept rendering`;$('enlarged-caption').textContent=isAerial?`${dates(im)} · ${im.widthMeters} m across · ${im.attribution}. Station location at image center.`:selected.renderCaption;$('enlarged-caption').hidden=!$('enlarged-caption').textContent;$('image-dialog').showModal();}
});
$('close-image').addEventListener('click',()=>$('image-dialog').close());
window.addEventListener('pagehide',disposeViewer);
window.addEventListener('pageshow',event=>{if(event.persisted&&selected&&mode==='interactive')render();});
window.addEventListener('popstate',()=>{const params=new URLSearchParams(location.search);mode=requestedView(params.get('view'));choose(params.get('station')||'makaha');});
try{const response=await fetch('data/station-studies.json?v=3.16.0');if(!response.ok)throw new Error('Station data unavailable');catalog=await response.json();records=catalog.stations;choose(new URLSearchParams(location.search).get('station')||'makaha');}catch(error){$('station-count').textContent='Stations could not load';$('station-study').innerHTML='<div class="atlas-loading"><h2 id="study-title">The atlas could not load.</h2><p>Reload to retry, or return to the <a href="transit.html">transit designer</a>.</p></div>';}
