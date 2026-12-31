import {portrait} from './town-portrait.js?v=5.10.0';
import {groups,challenges} from './town-residents.js?v=5.7.0';
import {data,options,residents,sources,reference,IMPACT,byId,alignments,scenario,settings,trip,accessText,finding,decisions,record,minutesText,num,money,percent,minutes,tripChange} from './town-model.js?v=5.7.1';
import {answer,quota,limit} from './town-chat.js?v=5.7.1';

const $=id=>document.getElementById(id);
const plain=str=>String(str).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const opt=(value,label,selected)=>`<option value="${plain(value)}" ${String(value)===String(selected)?'selected':''}>${plain(label)}</option>`;
const link=(key,long=false)=>{
 const [label,url,desc]=sources[key];
 const internal=!url.startsWith('https:');
 const name=plain(label);
 const tag=internal&&location.protocol==='file:'?`<strong>${name} · in the full app</strong>`:`<a href="${plain(url)}" target="_blank" rel="noopener noreferrer">${name} ↗</a>`;
 return long?`<li>${tag}<p>${plain(desc)}</p></li>`:tag;
};
const links=(keys,long=false)=>`<${long?'ul':'div'} class="th-sources">${[...new Set(keys)].map(k=>link(k,long)).join('')}</${long?'ul':'div'}>`;
const outline=data.island.map(ring=>'M'+ring.join('L')+'Z').join('');
function island(r){
 const [x,y]=data.markets.find(m=>m.id===r.market).start;
 return `<svg class="th-island" viewBox="-15 0 680 534" role="img" aria-label="Approximate location of ${r.place} on Oʻahu">
 <defs><clipPath id="th-shore"><path d="${outline}"/></clipPath></defs>
 <path d="${outline}" stroke="#71a293" stroke-width="4" fill="#e2efca"/>
 <image href="data/island-shade.webp" width="644" height="529" clip-path="url(#th-shore)" opacity=".48"/>
 <circle cx="${x}" cy="${y}" r="45" fill="#195e56" opacity=".24"/><circle cx="${x}" cy="${y}" r="23" fill="#134940" stroke="white" stroke-width="9"/></svg>`;
}
const sessions=Object.fromEntries(residents.map(r=>[r.id,{s:settings(r),messages:[],pending:null}]));
const notes=Object.create(null);
// A link can open a resident without putting any question or notes in the URL.
let person=byId(location.hash.slice(1)),roster=residents;
const session=()=>sessions[person.id];
const chosen=()=>session().s;
const announce=text=>{$('th-status').textContent=text};
const compactLayout=()=>matchMedia('(max-width:1099px)').matches;
function drawList(){
 $('th-total').textContent=roster.length+' of '+residents.length;
 $('th-mobile').innerHTML=roster.map(r=>opt(r.id,r.name+' · '+r.place,person.id)).join('');
 $('th-list').innerHTML=roster.map(r=>`<button type="button" data-person="${r.id}" aria-pressed="${person===r}">${portrait(r)}
 <span><b>${r.name} <small>· ${r.place}</small></b><em>${r.role}</em></span>
 ${notes[r.id]?`<span class="th-dot" aria-label="${decisions[notes[r.id].decision]}">✓</span>`:''}</button>`).join('');
 const item=$('th-list').querySelector('[aria-pressed="true"]'),list=$('th-list');
 if(item&&item.offsetHeight){
  const top=item.getBoundingClientRect().top-list.getBoundingClientRect().top;
  if(top<0||top+item.offsetHeight>list.clientHeight)list.scrollTop+=top-24;
 }
}
function choose(r,move=true){
 if(!roster.includes(r)){$('th-filter').value='all';roster=residents}
 person=r;
 drawList();
 const i=roster.indexOf(r);
 $('th-person').innerHTML=`<div class="th-line"><span class="th-label">${groups[r.topic]}</span><div class="th-pager"><button type="button" data-step="-1" aria-label="Previous resident" ${roster.length<2?'disabled':''}>←</button>
 <span>${i+1} / ${roster.length}</span><button type="button" data-step="1" aria-label="Next resident" ${roster.length<2?'disabled':''}>→</button></div></div>
 <div class="th-bio">${portrait(r)}<div><h2 id="th-name">${r.name} <span>· ${r.place}</span></h2><p>${r.role}</p></div></div>
 <div class="th-quote"><div><blockquote>“${r.question}”</blockquote><p>${r.context}</p></div>${island(r)}</div>`;
 const [otherId,tension]=challenges[r.id],other=byId(otherId);
 $('th-response').innerHTML=`<div class="th-line"><h2>Our response</h2><button type="button" class="th-inline" id="th-discuss">Ask about this ↗</button></div>
 <p id="th-consequence"></p><p>${r.action}</p>
 <div id="th-alternative"></div>
 <div class="th-objection"><h3>Why this might fall short</h3><p>${r.objection}</p></div>
 <details class="flow-more"><summary>What we’d check first</summary><p>${r.test}</p>
 <h3>What’s still unknown</h3><p>${r.limit}</p></details>
 <details class="flow-more"><summary>Sources and assumptions</summary>${links(r.refs,true)}</details>
 <button type="button" data-hear="${otherId}">${portrait(other)}<span><span class="th-label">Another perspective · ${other.name}</span>${tension}</span><span>→</span></button>`;
 drawTest();drawDecision();drawChat();
 if(move){
  const floor=$('th-floor');floor.focus({preventScroll:true});
  if(floor.getBoundingClientRect().top<0||compactLayout()||floor.getBoundingClientRect().top>innerHeight/2)floor.scrollIntoView({block:'start'});
  announce(`${r.name} in ${r.place}. ${r.question}`);
 }
}
function drawTest(){
 const r=person,s=chosen(),geo=['land','capacity'].includes(r.lens);
 const labels={trip:'Test the trip',finance:'Follow the money',land:'Check the route',capacity:'Stress-test service'};
 const items=geo?alignments:Object.fromEntries(Object.entries(options).map(([k,v])=>[k,v[0]]));
 const key=geo?'alignment':'design';
 $('th-settings').innerHTML=`<div class="th-line"><h2>${labels[r.lens]}</h2><button class="th-inline" type="button" id="th-reset">Reset</button></div>
 <div class="th-picks"><label>${geo?'Network alignment':'Investment package'}<select id="th-plan" data-setting="${key}">${Object.entries(items).map(([k,v])=>opt(k,v,s[key])).join('')}</select></label>
 ${r.lens==='trip'?`<label>Departure<select id="th-way" data-setting="way">${opt(0,'7:30 am out',s.way)}${opt(1,'5:30 pm back',s.way)}</select></label>`:''}
 ${r.lens==='capacity'?`<label>Demand year<select id="th-year" data-setting="year">${[2025,2050].map(y=>opt(y,y,s.year)).join('')}</select></label>`:''}</div>
 ${r.lens==='trip'?`<label class="th-slider">Extra delay<input type="range" id="th-late" min="0" max="60" step="5" data-setting="late" value="${s.late}"><output id="th-delay" for="th-late">${s.late} min</output></label>`:''}`;
 results();
}
const stat=(value,label)=>`<div><strong>${value}</strong><span>${label}</span></div>`;
const bars=rows=>{
 const max=Math.max(1,...rows.map(([,n])=>n||0));
 return `<div class="th-bars">${rows.map(([label,n,format],i)=>`<div><span>${label}</span><div><i class="th-bar${i}" style="width:${100*(n||0)/max}%"></i></div><strong>${format(n)}</strong></div>`).join('')}</div>`;
};
function results(){
 const r=person,s=chosen(),{x,q}=scenario(s.design);
 let html='',refs=[];
 switch(r.lens){
 case 'trip':{
  const t=trip(r.market,s.design,s.way,s.late);
  $('th-delay').textContent=s.late+' min';
  $('th-late').disabled=!t.b;
  let finding=tripChange(t);
  if(t.b&&r.id==='mia'&&s.way)finding+=t.end>1080?` Still ${t.end-1080} min late for a 6 pm pickup.`:` ${1080-t.end} min left to reach pickup.`;
  const detail=t.b?`${t.b.lines} · ${num(t.b.walk)} min walking, ${num(t.b.wait)} min waiting on average. ${s.late?'Extra delay applies only to the proposal.':''}`:'A missing path in this sample cannot rule out an actual service.';
  html=`<h3>${t.from} → ${t.to}</h3>
  ${bars([['Driving',t.drive,minutes],['Transit today',t.now,minutes],['Proposal',t.after,minutes]])}
  <div class="th-finding">${t.b?`<strong>${t.arrival} arrival</strong> `:''}${finding}</div><p>${detail}</p>`;
  if(r.id==='ana')html+=`<p>${accessText(r,s.design,true)}</p>`;
  if(r.id==='mei')html+='<p>A prepaid U-Pass adds $0 per covered boarding. School fees and eligibility vary.</p>';
  if(r.id==='ed')html+='<p>The destination is the ferry connection. Public gate access remains unresolved.</p>';
  refs=['trip','simulation'];break;
 }
 case 'finance':
  html=`<div class="th-stats">${stat(money(q.capital),'New construction & fleet')}${stat(money(q.funding),'Extra support per year')}${stat(num(q.ratio,3)+'×','Social benefit / cost')}</div>
  <p>Extra operations cost ${money(q.operating)} a year. The change in annual fare revenue is ${money(q.fares)}. Capital financing is separate.</p>
  <div class="th-finding">${num(x.carTrips)} fewer car trips per weekday. ${num(x.lost)} existing rider trips lose modeled service.</div>
  <p>60,000 weekday trips against full package costs, over 30 years at 7%. This sample can’t establish an islandwide return.</p>`;
  refs=['cases','pricing'];break;
 case 'land':{
  const a=IMPACT.original,b=IMPACT[s.alignment];
  html=`<h3>Buildings on residential land within 10 m</h3>
  ${bars([['As drawn',a.res,numInt],['Selected',b.res,numInt]])}
  <p>Islandwide footprints near new rail, including possible garages. No demolition or household count is available.</p>
  <div class="th-stats">${stat(num(b.near),'Buildings within 100 m')}${stat(num(b.wet)+' m','Wetland overlap')}${stat(num(b.critical)+' m','Critical habitat overlap')}</div>
  <p>Surface overlap can miss work sites and overstate the impact of tunnels. No parcel-level conclusion follows.</p>`;
  refs=['growth','buildings','habitat','wet'];break;
 }
 case 'capacity':{
  const b=reference.travel[s.alignment][s.year];
  html=`<h3>Highest modeled load · ${s.year}</h3>
  ${bars([['HOLO',b.peak,percent],['Free fares',b.freePeak,percent]])}
  <div class="th-finding">${b.line} is busiest under HOLO. ${num(b.denied)} trips exceed capacity, compared with ${num(b.freeDenied)} with free fares.</div>
  <p>${num(b.amount)} sample trips at a county population of ${num(reference.population[s.year])}. The fare response is 0.20. A full roster is a separate constraint.</p>`;
  refs=['growth','pricing','projection'];break;
 }
 }
 $('th-results').innerHTML=html+links(refs);
 $('th-consequence').textContent=finding(r,s);
 const other=r.lens==='land'?(s.alignment==='original'?'balanced':'original'):r.lens==='capacity'?(s.year===2050?2025:2050):s.design===r.idea?'full':r.idea;
 const label=r.lens==='land'?(other==='original'?'the original route':'18 revised links'):r.lens==='capacity'?other+' demand':options[other][0];
 $('th-alternative').innerHTML=`<button type="button" data-compare="${other}">Compare with ${label} ↑</button>`;

}
function numInt(n){return num(n)}
function drawDecision(){
 const saved=notes[person.id],changed=saved&&JSON.stringify(saved.settings)!==JSON.stringify(chosen());
 $('th-count').textContent=Object.keys(notes).length;
 $('th-verdict').innerHTML=`<h2>What would you do?</h2><p>${changed?'Your earlier choice uses different settings. Choose again to replace it.':saved?'Saved for this visit. Download My notes before leaving this page.':'Save a personal decision for this response. Nothing is submitted.'}</p>
 <div class="th-decisions">${Object.entries(decisions).map(([k,v])=>`<button type="button" data-decision="${k}" aria-pressed="${!!(!changed&&saved?.decision===k)}">${v}</button>`).join('')}
 <button type="button" class="th-primary" ${roster.length>1?'data-step="1"':'id="th-everyone"'}>${roster.length>1?'Next speaker →':'All residents'}</button></div>`;
}

const meterKey='flow-town-times-v1';
let times=[];
try{times=JSON.parse(sessionStorage.getItem(meterKey)||'[]')}catch{}
let countdown;
function refreshLimit(){
 clearTimeout(countdown);
 const {recent,left,retry}=quota(times);
 times=recent;
 $('th-left').textContent=left?`${left} of ${limit} left · 10 min`:`Try again in ${Math.floor(retry/60)}:${String(retry%60).padStart(2,'0')}`;
 $('th-send').disabled=!!session().pending||!left||!$('th-input').value.trim();
 for(const b of $('th-suggestions').querySelectorAll('button'))b.disabled=!left;
 if(times.length)countdown=setTimeout(refreshLimit,left?15000:1000);
 return left;
}
function suggestions(){
 const {messages,pending}=session(),last=messages.at(-1);
 const host=$('th-suggestions');
 host.hidden=!!pending;
 const list=last?.follow.length?last.follow:person.prompts.filter(p=>p!==last?.question);
 host.innerHTML=pending?'':`<div class="th-label">${session().messages.length?'Follow up':'Try asking'}</div>`+
 list.map(q=>`<button type="button" data-query="${plain(q)}">${plain(q)} <span>↗</span></button>`).join('');
 refreshLimit();
}
const avatar='<svg class="th-avatar" width="28" height="28" viewBox="0 0 48 48" aria-hidden="true"><use href="#th-rail-face"/></svg>';
function typing(){
 const el=document.createElement('div');
 el.className='th-typing';
 el.innerHTML=avatar+'<span class="th-sr">Flow Lab is preparing a reply.</span><span class="th-dots" aria-hidden="true"><i></i><i></i><i></i></span>';
 return el;
}
function reply(m){
 const el=document.createElement('div');
 el.className='th-reply';
 const labels={answer:'Flow Lab',outside:'Outside this project',unknown:'Evidence limit',clarify:'Which comparison?'};
 const body=m.answer.split(/\n\n/).map(paragraph=>{
  const [lead,detail]=paragraph.split('\n');
  return detail?`<p><strong>${plain(lead)}</strong><br>${plain(detail)}</p>`:`<p>${plain(lead)}</p>`;
 }).join('');
 const refs=m.refs.length?`<details><summary>Sources (${m.refs.length})</summary>${links(m.refs)}</details>`:'';
 el.innerHTML=`<div class="th-author">${avatar}<span class="th-label">${labels[m.status]}</span></div>${body}${refs}`;
 return el;
}
function bubble(m){
 const el=document.createElement('div');el.className='th-thread';
 const question=document.createElement('div');question.className='th-mine';
 question.textContent=m.question;
 el.append(question,session().pending?.message===m?typing():reply(m));
 $('th-messages').append(el);
}
function showLatest(){
 const latest=$('th-messages').lastElementChild;
 $('th-stream').scrollTop=session().messages.length?latest.offsetTop-12:0;
}
function drawChat(){
 $('th-chatwho').textContent=person.name+' · '+person.place;
 $('th-input').value='';
 const messages=session().messages;
 $('th-clear').disabled=!messages.length;
 $('th-messages').innerHTML=messages.length?'':`<p class="th-greeting">Questions about ${person.name}’s concerns</p><p class="th-tip">Replies draw on the project’s sources and calculations.</p>`;
 messages.forEach(bubble);
 suggestions();showLatest();
}
function reveal(state,message){
 if(state.pending?.message!==message)return;
 state.pending=null;
 // An answer can finish while another speaker's thread is visible.
 if(state!==session())return;
 const area=$('th-stream'),atEnd=area.scrollTop+area.clientHeight>=area.scrollHeight-12;
 const el=reply(message);
 el.classList.add('th-new');
 $('th-messages').querySelector('.th-typing').replaceWith(el);
 suggestions();
 if(atEnd)showLatest();
}
function send(question){
 question=question.trim();
 const state=session(),log=state.messages;
 if(!question||state.pending||!refreshLimit())return;
 // Snapshot the trip settings on send. Only presentation is delayed.
 const m={question,...answer(question,person,chosen(),log.at(-1))};
 times.push(Date.now());
 try{sessionStorage.setItem(meterKey,JSON.stringify(times))}catch{}
 if(!log.length)$('th-messages').replaceChildren();
 if(log.length>=limit){log.shift();$('th-messages').firstElementChild.remove()}
 if(!matchMedia('(prefers-reduced-motion: reduce)').matches){
  const delay=Math.min(1450,800+m.answer.length*1.6);
  state.pending={message:m,timer:setTimeout(()=>reveal(state,m),delay)};
 }
 log.push(m);bubble(m);
 $('th-input').value='';$('th-clear').disabled=false;
 suggestions();showLatest();
 $('th-input').focus({preventScroll:true});
}
function ask(){
 $('town-chat').scrollIntoView({block:compactLayout()?'center':'nearest'});
 $('th-input').focus({preventScroll:true});
}
function modal(title,html){
 $('th-dialog-title').textContent=title;
 $('th-dialog-content').innerHTML=html;
 $('town-notes').showModal();
 $('town-notes').scrollTop=0;
}
function info(){
 modal('How town hall works',`<h3>Hear a concern</h3><p>Choose one of 16 fictional residents. Their words are invented to explore difficult trade-offs. The public planning record below is separate. These stories cannot measure support or represent a neighborhood.</p>
 <h3>Test a response</h3><p>Each speaker has a trip, cost, land or capacity comparison. Changes stay with that speaker. The eight investment packages use 60,000 one-way weekday trips and default HOLO fares. Alignment and growth tests use separate networks. Your Designer edits do not change these reference cases.</p>
 <h3>Ask a question</h3><p>Flow Lab uses written answers and local calculations. The dots are a short animation before each reply. For trip comparisons, name both stops. Earlier replies keep the settings you used when asking.</p>
 <p>Each tab allows ${limit} questions in a rolling 10-minute window. Only timestamps are saved in session storage. The last ${limit} exchanges per speaker stay in page memory. Clear removes those messages for the current speaker, without resetting the counter. No API calls or chat submissions. Keep personal details and sensitive locations private.</p>
 <h3>Make your own decision</h3><p>Test, revise or hold each proposed response. Download your notes before leaving. Nothing is sent to a public agency and no transcript is included.</p>
 ${links(['outreach','plan','story','model','cases','growth','pricing'],true)}`);
}
function review(){
 const saved=residents.filter(r=>notes[r.id]);
 modal('My notes',`<p>${saved.length} of ${residents.length} speakers reviewed. Your decisions stay here until you leave or reload. Downloads include the evidence and objections, without your chat.</p>
 ${saved.length?`<button id="th-export" type="button" class="th-primary">Download notes ↓</button>`:'<p>Choose Test it, Revise or Hold under a response to save it here.</p>'}
 ${saved.map(r=>{const z=notes[r.id];return `<section class="th-note"><h3>${r.name} · ${r.place} · ${decisions[z.decision]}</h3><p>${z.evidence}</p><p>${z.condition}</p>
 <button type="button" data-revisit="${r.id}">Review saved settings</button> <button type="button" data-remove="${r.id}">Remove</button></section>`}).join('')}`);
}
function download(){
 const file=URL.createObjectURL(new Blob([minutesText(notes)],{type:'text/plain;charset=utf-8'}));
 const a=document.createElement('a');a.href=file;a.download='Oahu-town-hall-notes.txt';a.click();setTimeout(()=>URL.revokeObjectURL(file),10000);
}
$('th-filter').insertAdjacentHTML('beforeend',groups.map((g,i)=>opt(i,g,'all')).join(''));
$('th-filter').onchange=e=>{
 roster=residents.filter(r=>e.target.value==='all'||r.topic===Number(e.target.value));
 choose(roster.includes(person)?person:roster[0],false);
};
$('th-mobile').onchange=e=>choose(byId(e.target.value),false);
$('th-list').onclick=e=>{
 const id=e.target.closest('[data-person]')?.dataset.person;
 if(id)choose(byId(id));
};
$('th-floor').onclick=e=>{
 const b=e.target.closest('button');if(!b)return;
 const {step,decision,compare,hear}=b.dataset;
 if(hear)choose(byId(hear));
 if(compare){
  const s=chosen();
  if(person.lens==='land')s.alignment=compare;
  else if(person.lens==='capacity')s.year=Number(compare);
  else s.design=compare;
  drawTest();drawDecision();
  $('th-plan').focus({preventScroll:true});$('th-test').scrollIntoView({block:'nearest'});
 }
 if(step)choose(roster[(roster.indexOf(person)+roster.length+Number(step))%roster.length]);
 if(b.id==='th-everyone'){$('th-filter').value='all';roster=residents;choose(person)}
 if(b.id==='th-discuss')ask();
 if(b.id==='th-reset'){session().s=settings(person);drawTest();drawDecision();$('th-reset').focus({preventScroll:true})}
 if(decision){
  if(b.getAttribute('aria-pressed')==='true')delete notes[person.id];
  else notes[person.id]=record(person,chosen(),decision);
  drawDecision();drawList();$('th-verdict').querySelector(`[data-decision="${decision}"]`).focus({preventScroll:true});
  announce(notes[person.id]?decisions[decision]+' saved for '+person.name:'Decision removed');
 }
};
$('th-settings').oninput=e=>{
 const key=e.target.dataset.setting;if(!key)return;
 const s=chosen();s[key]=typeof s[key]==='number'?Number(e.target.value):e.target.value;
 results();drawDecision();
};
$('th-review').onclick=review;
$('th-how').onclick=$('th-private').onclick=info;
$('th-ask').onclick=ask;
$('th-back').onclick=()=>{$('th-floor').focus({preventScroll:true});$('th-floor').scrollIntoView({block:'start'})};
$('th-close').onclick=()=>$('town-notes').close();
$('th-dialog-content').onclick=e=>{
 const {remove,revisit}=e.target.dataset;
 if(e.target.id==='th-export')download();
 if(remove){delete notes[remove];drawList();drawDecision();review()}
 if(revisit){$('town-notes').close();sessions[revisit].s={...notes[revisit].settings};choose(byId(revisit))}
};
$('th-form').onsubmit=e=>{e.preventDefault();send($('th-input').value)};
$('th-input').oninput=refreshLimit;
$('th-input').onkeydown=e=>{if(e.key==='Enter'&&!e.shiftKey&&!e.isComposing){e.preventDefault();send(e.target.value)}};
$('th-suggestions').onclick=e=>{
 const question=e.target.closest('[data-query]')?.dataset.query;if(question)send(question);
};
$('th-clear').onclick=()=>{
 const state=session();
 if(state.pending)clearTimeout(state.pending.timer);
 state.pending=null;state.messages=[];
 drawChat();$('th-input').focus({preventScroll:true});announce('Chat cleared for '+person.name);
};
choose(person,false);
