import {previewTransitJourney} from './rail-network-model.js?v=3.17.0';
import {MARKET_CENTERS} from './rail-model.js?v=3.17.0';
import {EWA_FERRY_LINE_IDS,EWA_FERRY_BUS_STATIONS,EWA_FERRY_TRANSFER_LINKS} from './ewa-ferry.js?v=3.12.1';
import {NORTH_EXPRESS_LINE_IDS} from './north-express.js?v=3.12.1';

const esc=value=>String(value??'').replace(/[&<>"']/g,character=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[character]));
const number=value=>Number.isFinite(value)?value.toLocaleString('en-US',{maximumFractionDigits:1}):'—';
const time=hour=>{
  if(!Number.isFinite(hour))return '—';
  if(hour===24)return 'midnight';
  const total=Math.max(0,Math.min(1439,Math.floor(hour*60))),hours=Math.floor(total/60),minutes=total%60;
  return `${hours%12||12}:${String(minutes).padStart(2,'0')} ${hours>=12?'pm':'am'}`;
};
const modeName=mode=>({rail:'Rail',ferry:'Ferry',bus:'Bus'}[mode]||'Transit');
const transferLabels={'aloha-ferry-bus':'Dock → connecting bus','aloha-ferry-rail':'Dock → proposed Downtown rail'};
const northernOrigins=new Set(['kahuku','laie','hauula','kaaawa','kahaluu','sunset','waimea','haleiwa']);
const originPlaces={...MARKET_CENTERS,hoopili:EWA_FERRY_BUS_STATIONS[0]};
const serviceIds=[...NORTH_EXPRESS_LINE_IDS,...EWA_FERRY_LINE_IDS];
const serviceNames={northShoreExpress:'North Shore express · NX',koolauloaExpress:'Koʻolauloa express · KX',ewaHonoluluFerry:'ʻEwa–Honolulu express ferry',ewaFerryBus:'ʻEwa ferry feeder bus',honoluluFerryBus:'Honolulu ferry connector bus'};
const directChoices={northShoreExpress:'Direct North Shore express',koolauloaExpress:'Direct Koʻolauloa express'};

/** A view of the shared model. Selecting a sample journey never adds demand. */
export function createTransitConnections({onEditLine=()=>{},onTransferChange=()=>{}}={}){
  const $=id=>document.getElementById(id),services=$('connection-services'),northernServices=$('connection-north-services'),transfers=$('connection-transfers'),journey=$('connection-journey');
  const origin=$('connection-origin'),destination=$('connection-destination'),routeChoice=$('connection-route-choice');
  journey.innerHTML='<p class="connection-journey-time"></p><div class="connection-journey-body"></div>';
  const journeyTime=journey.querySelector('.connection-journey-time'),journeyBody=journey.querySelector('.connection-journey-body');
  let current={result:null,lines:[],transferLinks:[],hour:12};
  let serviceSignature=null,transferSignature=null,journeyKey=null,journeyResult=null,journeySignature=null;
  const serviceRows=new Map(),transferRows=new Map();

  // Inputs and action buttons stay mounted while playback refreshes the model.
  for(const id of serviceIds){
    const row=document.createElement('article');row.className='connection-service';
    row.dataset.connectionLineId=id;
    row.innerHTML='<div><span class="connection-mode"></span><h4></h4><p class="connection-service-frequency"></p><p class="connection-service-state"></p></div><button type="button">Edit service</button>';
    const button=row.querySelector('button');button.addEventListener('click',()=>onEditLine(id));
    (NORTH_EXPRESS_LINE_IDS.includes(id)?northernServices:services).append(row);serviceRows.set(id,{row,button,name:row.querySelector('h4'),mode:row.querySelector('.connection-mode'),frequency:row.querySelector('.connection-service-frequency'),status:row.querySelector('.connection-service-state')});
  }
  for(const defaults of EWA_FERRY_TRANSFER_LINKS){
    const id=defaults.id,row=document.createElement('fieldset');row.className='connection-transfer';
    row.innerHTML=`<legend>${esc(transferLabels[id]||id)}</legend><label class="connection-enable" for="${esc(id)}-enabled"><input id="${esc(id)}-enabled" type="checkbox"><span>Include walking connection</span></label><div class="connection-transfer-fields"><div><label for="${esc(id)}-walk">Walk <span>min</span></label><input id="${esc(id)}-walk" type="number" min="0" max="60" step="0.5" required aria-describedby="${esc(id)}-error"></div><div><label for="${esc(id)}-buffer">Buffer <span>min</span></label><input id="${esc(id)}-buffer" type="number" min="0" max="30" step="0.5" required aria-describedby="${esc(id)}-error"></div></div><p id="${esc(id)}-error" class="connection-input-error" role="alert" hidden>Use 0–60 minutes for walking and 0–30 minutes for the buffer.</p><p class="connection-transfer-state"></p>`;
    const enabled=row.querySelector('input[type=checkbox]'),walk=$From(row,`${id}-walk`),buffer=$From(row,`${id}-buffer`),error=$From(row,`${id}-error`),status=row.querySelector('.connection-transfer-state');
    walk.value=defaults.walkMinutes;buffer.value=defaults.bufferMinutes;
    const change=()=>{
      const invalid=[walk,buffer].find(input=>!input.validity.valid);
      error.hidden=!invalid;
      if(invalid){invalid.reportValidity();return;}
      onTransferChange(id,{enabled:enabled.checked,walkMinutes:Number(walk.value),bufferMinutes:Number(buffer.value)});
    };
    for(const input of [enabled,walk,buffer])input.addEventListener('change',change);
    for(const input of [walk,buffer])input.addEventListener('input',()=>{if(walk.validity.valid&&buffer.validity.valid)error.hidden=true;});
    transfers.append(row);transferRows.set(id,{defaults,row,enabled,walk,buffer,error,status});
  }

  function renderServices(){
    const modelLines=new Map((current.result?.lineResults||[]).map(line=>[line.id,line]));
    const values=serviceIds.map(id=>{
      const line=current.lines.find(item=>item.id===id),modeled=modelLines.get(id);
      return {id,present:Boolean(line),name:line?.name||serviceNames[id]||id,mode:line?.mode||(id===EWA_FERRY_LINE_IDS[0]?'ferry':'bus'),enabled:line?.enabled!==false,valid:modeled?.valid,headway:modeled?.config?.headwayMinutes??line?.config?.headwayMinutes,start:modeled?.operations?.serviceStartHour,end:modeled?.operations?.serviceEndHour,hours:modeled?.config?.serviceHours??line?.config?.serviceHours};
    });
    const signature=JSON.stringify(values);if(signature===serviceSignature)return;serviceSignature=signature;
    for(const item of values){
      const refs=serviceRows.get(item.id);refs.name.textContent=item.name;refs.mode.textContent=modeName(item.mode);
      refs.frequency.textContent=item.present?`${time(item.start)}–${time(item.end)} · every ${number(item.headway)} min`:'Not present in this design';
      refs.status.textContent=!item.present?'Restore the proposed network to add this service.':!item.enabled?'Excluded from this scenario':item.valid===false?'Add at least two usable stops.':item.hours===0?'No service hours': 'Proposed service · include or exclude it in the network above.';
      refs.button.disabled=!item.present;refs.button.setAttribute('aria-label',`Edit service for ${item.name}`);
      refs.row.classList.toggle('is-excluded',!item.present||!item.enabled||item.hours===0);
    }
  }

  function renderTransfers(){
    const modelLinks=new Map((current.result?.transferLinks||[]).map(link=>[link.id,link]));
    const values=EWA_FERRY_TRANSFER_LINKS.map(defaults=>{
      const link=current.transferLinks.find(item=>item.id===defaults.id),model=modelLinks.get(defaults.id);
      return {id:defaults.id,enabled:Boolean(link&&link.enabled!==false),walkMinutes:link?.walkMinutes??defaults.walkMinutes,bufferMinutes:link?.bufferMinutes??defaults.bufferMinutes,available:model?.available===true,reason:model?.reason||null};
    });
    const signature=JSON.stringify(values);if(signature===transferSignature)return;transferSignature=signature;
    for(const item of values){
      const refs=transferRows.get(item.id);
      if(document.activeElement!==refs.enabled)refs.enabled.checked=item.enabled;
      if(document.activeElement!==refs.walk)refs.walk.value=item.walkMinutes;
      if(document.activeElement!==refs.buffer)refs.buffer.value=item.bufferMinutes;
      refs.status.textContent=!item.enabled?'Excluded from journey choices':item.available?'Included · walking and buffer time apply both ways.':item.reason||'Enable both connecting services to use this link.';
      refs.row.classList.toggle('is-excluded',!item.enabled);
    }
  }

  function renderJourney(force=false){
    const minute=Math.floor(current.hour*60),key=`${origin.value}|${destination.value}|${routeChoice.value}|${minute}`;
    if(!force&&key===journeyKey&&current.result===journeyResult)return;
    journeyKey=key;journeyResult=current.result;
    const options={result:current.result,origin:originPlaces[origin.value],destination:MARKET_CENTERS[destination.value],hour:current.hour};
    const fastest=previewTransitJourney(options),viaExpress=routeChoice.value==='express',directLineId=NORTH_EXPRESS_LINE_IDS.includes(routeChoice.value)?routeChoice.value:null;
    const preview=viaExpress?previewTransitJourney({...options,viaLineId:EWA_FERRY_LINE_IDS[0]}):directLineId?previewTransitJourney({...options,directLineId}):fastest;
    journeyTime.textContent=`At ${time(current.hour)} Hawaiʻi time`;
    const lines=new Map((current.result?.lineResults||[]).map(line=>[line.id,line]));
    const signature=JSON.stringify([origin.value,destination.value,routeChoice.value,preview,fastest,[...lines.values()].map(line=>[line.id,line.name,line.mode])]);
    if(signature===journeySignature)return;journeySignature=signature;
    const breakdownOpen=journeyBody.querySelector('.connection-breakdown')?.open||false;
    const fastestUsesRail=fastest?.lineIds.some(id=>lines.get(id)?.mode==='rail'),railIsFaster=directLineId&&preview&&fastestUsesRail&&fastest.railMinutes+0.1<preview.railMinutes;
    const comparison=fastest?`<p class="connection-fastest-note">Fastest network option: <strong>${number(fastest.railMinutes)} min</strong>. ${railIsFaster?'A rail connection is faster in this scenario; the direct bus remains an option. ':''}</p>`:'';
    if(!preview){
      journeyBody.innerHTML=`<p class="connection-no-journey"><strong>No ${viaExpress?'express ferry':directLineId?'direct express bus':'connected'} journey at this time.</strong>Try another time or route choice, include the connecting services, or review stop access in Network travel settings.</p>${comparison}`;return;
    }
    const ferryUsed=preview.lineIds.some(id=>lines.get(id)?.mode==='ferry');
    const expressUsed=preview.lineIds.includes(EWA_FERRY_LINE_IDS[0]);
    const northernTrip=northernOrigins.has(origin.value),usesRail=preview.lineIds.some(id=>lines.get(id)?.mode==='rail');
    const routeNote=directLineId?'Stay on this express bus between the listed stops. No rail transfer is required.':expressUsed?'Uses the proposed ʻEwa–Honolulu express ferry.':northernTrip?(usesRail?'This fastest option includes rail. Choose a direct express bus to compare staying aboard.':'This fastest option has no rail leg. Direct express choices are also available.'):ferryUsed?'The fastest modeled route uses another ferry connection.':'The fastest modeled route bypasses the ferry.';
    const parts=[['Access / onward travel',preview.breakdown.accessMinutes],['Ride & stops',preview.breakdown.rideMinutes],['Walking connections',preview.breakdown.walkMinutes],['Average waiting',preview.breakdown.waitMinutes],['Ferry boarding',preview.breakdown.boardingMinutes],['Connection buffers',preview.breakdown.transferBufferMinutes]];
    journeyBody.innerHTML=`<div class="connection-journey-total"><strong>${number(preview.railMinutes)} <span>min</span></strong><span>${viaExpress?'Via express ferry':directLineId?directChoices[directLineId]:'Fastest modeled journey'}<br>${preview.transfers} ${preview.transfers===1?'transfer':'transfers'}</span></div><p class="connection-route-note">${routeNote}</p><ol class="connection-journey-legs">${preview.legs.map(leg=>{const line=lines.get(leg.lineId);return `<li><div class="connection-leg-heading"><span class="connection-mode">${modeName(line?.mode)}</span><strong>${esc(line?.name||leg.lineId)}</strong></div><p>${esc(leg.fromName)} → ${esc(leg.toName)}</p><span>${number(leg.minutes)} min aboard</span></li>`;}).join('')}</ol><details class="connection-breakdown" ${breakdownOpen?'open':''}><summary>Where the time goes</summary><dl>${parts.map(([label,value])=>`<div><dt>${label}</dt><dd>${number(value)} min</dd></div>`).join('')}</dl><p>Access / onward travel assumes walking or a generic feeder at both ends; it may use an unlisted feeder instead of a mapped bus. Waiting uses half each boarded service’s interval.</p></details>${comparison}`;
  }
  const changeJourney=()=>renderJourney(true);
  let previousOrigin=origin.value;
  origin.addEventListener('change',()=>{if(northernOrigins.has(origin.value)&&!northernOrigins.has(previousOrigin))routeChoice.value='fastest';previousOrigin=origin.value;changeJourney();});destination.addEventListener('change',changeJourney);routeChoice.addEventListener('change',changeJourney);
  function update({result=null,lines=[],transferLinks=[],hour=12}={}){
    current={result,lines:Array.isArray(lines)?lines:[],transferLinks:Array.isArray(transferLinks)?transferLinks:[],hour:Number.isFinite(hour)?hour:12};
    renderServices();renderTransfers();renderJourney();
  }
  function showNorthernJourney(){origin.value='kahuku';previousOrigin=origin.value;destination.value='downtown';routeChoice.value='fastest';$('connection-north-services-details').open=true;$('connection-ferry-services-details').open=false;renderJourney(true);}
  function showFerryJourney(){origin.value='iroquois';previousOrigin=origin.value;destination.value='downtown';routeChoice.value='express';$('connection-north-services-details').open=false;$('connection-ferry-services-details').open=true;renderJourney(true);}
  return {update,showNorthernJourney,showFerryJourney};
}

function $From(element,id){return element.querySelector(`[id="${id}"]`);}
